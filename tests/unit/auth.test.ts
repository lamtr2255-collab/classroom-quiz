import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  isSupabaseConfigured: vi.fn<() => boolean>(() => true),
  parseServerEnv: vi.fn(() => ({
    NEXT_PUBLIC_SUPABASE_URL: 'https://demo.supabase.co',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-12345678901234567890',
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-key-12345678901234567890',
    TEACHER_INVITE_CODE: 'TEACHER-SECRET-2026',
  })),
  createSupabaseServerClient: vi.fn(),
  createSupabaseAdminClient: vi.fn(),
}));

vi.mock('server-only', () => ({}));

vi.mock('@/lib/env', () => ({
  isSupabaseConfigured: mocks.isSupabaseConfigured,
  parseServerEnv: mocks.parseServerEnv,
}));

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: mocks.createSupabaseServerClient,
}));

vi.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdminClient: mocks.createSupabaseAdminClient,
}));

import {
  AuthError,
  exchangeOAuthCodeAndEnsureProfile,
  getCurrentProfile,
  loginSchema,
  loginUser,
  mapAuthErrorToResponse,
  registerSchema,
  registerUser,
  requireAuthenticated,
  requireStudent,
  requireTeacher,
  verifyTeacherInviteCode,
} from '@/modules/auth';

function createMockServerSupabase(options: {
  user?: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null;
  profileRow?: {
    id: string;
    role: 'teacher' | 'student';
    full_name: string;
    student_code: string | null;
    email: string;
  } | null;
  signInError?: { message: string } | null;
  insertProfileRow?: {
    id: string;
    role: 'teacher' | 'student';
    full_name: string;
    student_code: string | null;
    email: string;
  } | null;
}) {
  const maybeSingle = vi.fn().mockResolvedValue({
    data: options.profileRow ?? null,
    error: null,
  });
  const eq = vi.fn().mockReturnValue({ maybeSingle });
  const select = vi.fn().mockReturnValue({ eq });

  const insertSingle = vi.fn().mockResolvedValue({
    data: options.insertProfileRow ?? null,
    error: options.insertProfileRow ? null : { message: 'insert failed' },
  });
  const insertSelect = vi.fn().mockReturnValue({ single: insertSingle });
  const insert = vi.fn().mockReturnValue({ select: insertSelect });

  const from = vi.fn().mockReturnValue({ select, insert });

  return {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: options.user ?? null },
        error: null,
      }),
      signInWithPassword: vi.fn().mockResolvedValue({
        data: { user: options.signInError ? null : (options.user ?? null) },
        error: options.signInError ?? null,
      }),
      signOut: vi.fn().mockResolvedValue({ error: null }),
      exchangeCodeForSession: vi.fn().mockResolvedValue({
        data: { user: options.user ?? null },
        error: options.user ? null : { message: 'invalid code' },
      }),
    },
    from,
    _spies: { from, select, insert },
  };
}

describe('verifyTeacherInviteCode (timingSafeEqual)', () => {
  it('returns true for an exact match', () => {
    expect(
      verifyTeacherInviteCode('TEACHER-SECRET-2026', 'TEACHER-SECRET-2026')
    ).toBe(true);
  });

  it('returns false for a wrong code of the same length', () => {
    expect(
      verifyTeacherInviteCode('TEACHER-SECRET-2025', 'TEACHER-SECRET-2026')
    ).toBe(false);
  });

  it('returns false safely for codes of different lengths without throwing', () => {
    expect(verifyTeacherInviteCode('short', 'TEACHER-SECRET-2026')).toBe(false);
    expect(
      verifyTeacherInviteCode(
        'TEACHER-SECRET-2026-EXTRA-LONG',
        'TEACHER-SECRET-2026'
      )
    ).toBe(false);
  });

  it('rejects empty input, empty expected, or both empty', () => {
    expect(verifyTeacherInviteCode('', 'TEACHER-SECRET-2026')).toBe(false);
    expect(verifyTeacherInviteCode('TEACHER-SECRET-2026', '')).toBe(false);
    expect(verifyTeacherInviteCode('', '')).toBe(false);
  });

  it('handles whitespace safely: trims outer spaces, rejects blank-only and altered inner spaces', () => {
    expect(
      verifyTeacherInviteCode('  TEACHER-SECRET-2026  ', 'TEACHER-SECRET-2026')
    ).toBe(true);
    expect(
      verifyTeacherInviteCode('TEACHER-SECRET-2026', '\tTEACHER-SECRET-2026\n')
    ).toBe(true);
    expect(verifyTeacherInviteCode('   ', '   ')).toBe(false);
    expect(verifyTeacherInviteCode('   ', 'TEACHER-SECRET-2026')).toBe(false);
    expect(
      verifyTeacherInviteCode('TEACHER SECRET 2026', 'TEACHER-SECRET-2026')
    ).toBe(false);
  });

  it('is case-sensitive', () => {
    expect(
      verifyTeacherInviteCode('teacher-secret-2026', 'TEACHER-SECRET-2026')
    ).toBe(false);
  });
});

describe('auth Zod schemas (loginSchema & registerSchema)', () => {
  it('validates and normalizes a valid login payload', () => {
    const result = loginSchema.safeParse({
      email: '  Student@School.EDU.VN ',
      password: 'Password123',
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe('student@school.edu.vn');
      expect(result.data.password).toBe('Password123');
    }
  });

  it('rejects short password on loginSchema and registerSchema', () => {
    expect(
      loginSchema.safeParse({
        email: 'user@example.com',
        password: '1234567',
      }).success
    ).toBe(false);

    expect(
      registerSchema.safeParse({
        email: 'user@example.com',
        password: '1234567',
        fullName: 'Nguyễn Văn A',
        role: 'student',
      }).success
    ).toBe(false);
  });

  it('accepts a valid student registration without teacherInviteCode', () => {
    const result = registerSchema.safeParse({
      email: 'hocvien@example.com',
      password: 'StrongPassword99',
      fullName: 'Trần Minh Anh',
      role: 'student',
      studentCode: '  ',
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.role).toBe('student');
      expect(result.data.studentCode).toBeNull();
      expect(result.data.teacherInviteCode).toBeUndefined();
    }
  });

  it('requires teacherInviteCode when role is teacher', () => {
    const missingCode = registerSchema.safeParse({
      email: 'gv@example.com',
      password: 'StrongPassword99',
      fullName: 'Lê Hoàng Nam',
      role: 'teacher',
    });
    expect(missingCode.success).toBe(false);

    const blankCode = registerSchema.safeParse({
      email: 'gv@example.com',
      password: 'StrongPassword99',
      fullName: 'Lê Hoàng Nam',
      role: 'teacher',
      teacherInviteCode: '   ',
    });
    expect(blankCode.success).toBe(false);

    const withCode = registerSchema.safeParse({
      email: 'gv@example.com',
      password: 'StrongPassword99',
      fullName: 'Lê Hoàng Nam',
      role: 'teacher',
      teacherInviteCode: 'TEACHER-SECRET-2026',
    });
    expect(withCode.success).toBe(true);
  });
});

describe('AuthError & mapAuthErrorToResponse', () => {
  it('maps 401 UNAUTHENTICATED AuthError to JSON NextResponse', async () => {
    const error = new AuthError('UNAUTHENTICATED', 'Cần đăng nhập', 401);
    const response = mapAuthErrorToResponse(error);

    expect(response).not.toBeNull();
    expect(response?.status).toBe(401);
    expect(await response?.json()).toEqual({
      error: 'Cần đăng nhập',
      code: 'UNAUTHENTICATED',
    });
  });

  it('maps 403 FORBIDDEN and INVALID_INVITE_CODE AuthErrors accurately', async () => {
    const forbidden = mapAuthErrorToResponse(
      new AuthError('FORBIDDEN', 'Chỉ dành cho Giảng viên', 403)
    );
    expect(forbidden?.status).toBe(403);
    expect(await forbidden?.json()).toEqual({
      error: 'Chỉ dành cho Giảng viên',
      code: 'FORBIDDEN',
    });

    const invalidInvite = mapAuthErrorToResponse(
      new AuthError('INVALID_INVITE_CODE', 'Mã mời sai', 403)
    );
    expect(invalidInvite?.status).toBe(403);
    expect(await invalidInvite?.json()).toEqual({
      error: 'Mã mời sai',
      code: 'INVALID_INVITE_CODE',
    });
  });

  it('returns null for non-AuthError values', () => {
    expect(mapAuthErrorToResponse(new Error('boom'))).toBeNull();
    expect(mapAuthErrorToResponse('plain-string')).toBeNull();
    expect(mapAuthErrorToResponse(null)).toBeNull();
  });
});

describe('role guards & registration/login security invariants', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isSupabaseConfigured.mockReturnValue(true);
  });

  it('returns null from getCurrentProfile when Supabase env is not configured', async () => {
    mocks.isSupabaseConfigured.mockReturnValue(false);
    await expect(getCurrentProfile()).resolves.toBeNull();
    expect(mocks.createSupabaseServerClient).not.toHaveBeenCalled();
  });

  it('throws 401 UNAUTHENTICATED from requireAuthenticated & requireTeacher when logged out', async () => {
    mocks.createSupabaseServerClient.mockResolvedValue(
      createMockServerSupabase({ user: null })
    );

    await expect(requireAuthenticated()).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
      status: 401,
    });
    await expect(requireTeacher()).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
      status: 401,
    });
  });

  it('blocks student from requireTeacher with 403 FORBIDDEN and allows requireStudent', async () => {
    mocks.createSupabaseServerClient.mockResolvedValue(
      createMockServerSupabase({
        user: { id: 'student-1' },
        profileRow: {
          id: 'student-1',
          role: 'student',
          full_name: 'Học Viên A',
          student_code: 'SV001',
          email: 'sv1@example.com',
        },
      })
    );

    await expect(requireTeacher()).rejects.toMatchObject({
      code: 'FORBIDDEN',
      status: 403,
    });

    const studentProfile = await requireStudent();
    expect(studentProfile).toEqual({
      id: 'student-1',
      role: 'student',
      fullName: 'Học Viên A',
      studentCode: 'SV001',
      email: 'sv1@example.com',
    });
  });

  it('allows teacher on requireTeacher and blocks teacher from requireStudent with 403', async () => {
    mocks.createSupabaseServerClient.mockResolvedValue(
      createMockServerSupabase({
        user: { id: 'teacher-1' },
        profileRow: {
          id: 'teacher-1',
          role: 'teacher',
          full_name: 'Giảng Viên B',
          student_code: null,
          email: 'gv@example.com',
        },
      })
    );

    const teacherProfile = await requireTeacher();
    expect(teacherProfile.role).toBe('teacher');

    await expect(requireStudent()).rejects.toMatchObject({
      code: 'FORBIDDEN',
      status: 403,
    });
  });

  it('rejects teacher registration with wrong invite code BEFORE creating any auth user', async () => {
    const createUser = vi.fn();
    mocks.createSupabaseAdminClient.mockReturnValue({
      auth: { admin: { createUser, deleteUser: vi.fn() } },
    });

    await expect(
      registerUser({
        email: 'hacker@example.com',
        password: 'Password123',
        fullName: 'Fake Teacher',
        role: 'teacher',
        studentCode: null,
        teacherInviteCode: 'WRONG-CODE',
      })
    ).rejects.toMatchObject({
      code: 'INVALID_INVITE_CODE',
      status: 403,
    });

    expect(createUser).not.toHaveBeenCalled();
    expect(mocks.createSupabaseAdminClient).not.toHaveBeenCalled();
  });

  it('creates teacher account with email_confirm=true and signs in when invite code matches', async () => {
    const createdRow = {
      id: 'teacher-new-1',
      role: 'teacher' as const,
      full_name: 'Cô Lan',
      student_code: null,
      email: 'lan@school.edu.vn',
    };

    const createUser = vi.fn().mockResolvedValue({
      data: { user: { id: 'teacher-new-1' } },
      error: null,
    });
    const deleteUser = vi.fn();
    const single = vi.fn().mockResolvedValue({ data: createdRow, error: null });
    const select = vi.fn().mockReturnValue({ single });
    const insert = vi.fn().mockReturnValue({ select });

    mocks.createSupabaseAdminClient.mockReturnValue({
      auth: { admin: { createUser, deleteUser } },
      from: vi.fn().mockReturnValue({ insert }),
    });

    const serverSupabase = createMockServerSupabase({
      user: { id: 'teacher-new-1' },
      profileRow: createdRow,
    });
    mocks.createSupabaseServerClient.mockResolvedValue(serverSupabase);

    const profile = await registerUser({
      email: 'lan@school.edu.vn',
      password: 'Password123',
      fullName: 'Cô Lan',
      role: 'teacher',
      studentCode: 'IGNORED-FOR-TEACHER',
      teacherInviteCode: 'TEACHER-SECRET-2026',
    });

    expect(createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'lan@school.edu.vn',
        email_confirm: true,
      })
    );
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'teacher-new-1',
        role: 'teacher',
        student_code: null,
      })
    );
    expect(serverSupabase.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'lan@school.edu.vn',
      password: 'Password123',
    });
    expect(profile.role).toBe('teacher');
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it('rolls back auth user when profile insert fails during registration', async () => {
    const createUser = vi.fn().mockResolvedValue({
      data: { user: { id: 'orphan-user-1' } },
      error: null,
    });
    const deleteUser = vi.fn().mockResolvedValue({ data: {}, error: null });
    const single = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'db error' },
    });
    const select = vi.fn().mockReturnValue({ single });
    const insert = vi.fn().mockReturnValue({ select });

    mocks.createSupabaseAdminClient.mockReturnValue({
      auth: { admin: { createUser, deleteUser } },
      from: vi.fn().mockReturnValue({ insert }),
    });

    await expect(
      registerUser({
        email: 'sv@school.edu.vn',
        password: 'Password123',
        fullName: 'Sinh Viên X',
        role: 'student',
        studentCode: 'SV999',
        teacherInviteCode: undefined,
      })
    ).rejects.toThrow();

    expect(deleteUser).toHaveBeenCalledWith('orphan-user-1');
  });

  it('returns generic 401 message on invalid login credentials', async () => {
    mocks.createSupabaseServerClient.mockResolvedValue(
      createMockServerSupabase({
        user: null,
        signInError: { message: 'Invalid login credentials' },
      })
    );

    await expect(
      loginUser({ email: 'nobody@example.com', password: 'WrongPassword123' })
    ).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
      status: 401,
      message: 'Email hoặc mật khẩu không đúng.',
    });
  });

  it('creates default student profile on OAuth callback when profile is missing', async () => {
    const serverSupabase = createMockServerSupabase({
      user: {
        id: 'oauth-user-1',
        email: 'google.student@gmail.com',
        user_metadata: { full_name: 'Google Student' },
      },
      profileRow: null,
      insertProfileRow: {
        id: 'oauth-user-1',
        role: 'student',
        full_name: 'Google Student',
        student_code: null,
        email: 'google.student@gmail.com',
      },
    });
    mocks.createSupabaseServerClient.mockResolvedValue(serverSupabase);

    const profile = await exchangeOAuthCodeAndEnsureProfile('pkce-code-123');

    expect(serverSupabase._spies.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'oauth-user-1',
        role: 'student',
        full_name: 'Google Student',
      })
    );
    expect(profile.role).toBe('student');
  });
});
