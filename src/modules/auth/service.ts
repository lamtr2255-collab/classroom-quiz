import 'server-only';
import { cache } from 'react';
import { NextResponse } from 'next/server';
import { isSupabaseConfigured, parseServerEnv } from '@/lib/env';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { verifyTeacherInviteCode } from './invite';
import type { LoginInput, RegisterInput } from './schemas';
import {
  AuthError,
  RegistrationConflictError,
  type AuthProfile,
  type UserRole,
} from './types';

interface ProfileSelectRow {
  id: string;
  role: UserRole;
  full_name: string;
  student_code: string | null;
  email: string;
}

function mapProfileRow(row: ProfileSelectRow): AuthProfile {
  return {
    id: row.id,
    role: row.role,
    fullName: row.full_name,
    studentCode: row.student_code,
    email: row.email,
  };
}

export function mapAuthErrorToResponse(error: unknown): NextResponse | null {
  if (error instanceof AuthError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.status }
    );
  }
  return null;
}

const loadCurrentProfile = cache(async (): Promise<AuthProfile | null> => {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, role, full_name, student_code, email')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError || !profile) {
    return null;
  }

  return mapProfileRow(profile);
});

export async function getCurrentProfile(): Promise<AuthProfile | null> {
  return loadCurrentProfile();
}

export async function requireAuthenticated(): Promise<AuthProfile> {
  const profile = await getCurrentProfile();
  if (!profile) {
    throw new AuthError(
      'UNAUTHENTICATED',
      'Bạn cần đăng nhập để truy cập chức năng này.',
      401
    );
  }
  return profile;
}

export async function requireTeacher(): Promise<AuthProfile> {
  const profile = await requireAuthenticated();
  if (profile.role !== 'teacher') {
    throw new AuthError(
      'FORBIDDEN',
      'Chức năng này chỉ dành cho Giảng viên.',
      403
    );
  }
  return profile;
}

export async function requireStudent(): Promise<AuthProfile> {
  const profile = await requireAuthenticated();
  if (profile.role !== 'student') {
    throw new AuthError(
      'FORBIDDEN',
      'Chức năng này chỉ dành cho Học viên.',
      403
    );
  }
  return profile;
}

export async function registerUser(input: RegisterInput): Promise<AuthProfile> {
  const env = parseServerEnv();

  let verifiedRole: UserRole = 'student';
  if (input.role === 'teacher') {
    const isValidInvite = verifyTeacherInviteCode(
      input.teacherInviteCode ?? '',
      env.TEACHER_INVITE_CODE
    );
    if (!isValidInvite) {
      throw new AuthError(
        'INVALID_INVITE_CODE',
        'Mã mời Giảng viên không chính xác.',
        403
      );
    }
    verifiedRole = 'teacher';
  }

  const admin = createSupabaseAdminClient();
  const { data: created, error: createError } =
    await admin.auth.admin.createUser({
      email: input.email,
      password: input.password,
      email_confirm: true,
      user_metadata: {
        full_name: input.fullName,
      },
    });

  if (createError || !created.user) {
    const errMsg = createError?.message.toLowerCase() ?? '';
    const isConflict =
      createError?.status === 422 ||
      errMsg.includes('already') ||
      errMsg.includes('registered') ||
      errMsg.includes('exists');

    if (isConflict) {
      throw new RegistrationConflictError('Email này đã được đăng ký.');
    }

    throw new Error('Không thể khởi tạo tài khoản. Vui lòng thử lại sau.');
  }

  const studentCode =
    verifiedRole === 'student' ? (input.studentCode ?? null) : null;

  const { data: insertedProfile, error: profileError } = await admin
    .from('profiles')
    .insert({
      id: created.user.id,
      role: verifiedRole,
      full_name: input.fullName,
      student_code: studentCode,
      email: input.email,
    })
    .select('id, role, full_name, student_code, email')
    .single();

  if (profileError || !insertedProfile) {
    await admin.auth.admin.deleteUser(created.user.id).catch(() => undefined);
    throw new Error('Không thể lưu hồ sơ người dùng. Vui lòng thử lại.');
  }

  const serverClient = await createSupabaseServerClient();
  const { error: signInError } = await serverClient.auth.signInWithPassword({
    email: input.email,
    password: input.password,
  });

  if (signInError) {
    throw new Error(
      'Tài khoản đã được tạo nhưng chưa thể tự đăng nhập. Vui lòng đăng nhập lại.'
    );
  }

  return mapProfileRow(insertedProfile);
}

export async function loginUser(input: LoginInput): Promise<AuthProfile> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: input.email,
    password: input.password,
  });

  if (error || !data.user) {
    throw new AuthError(
      'UNAUTHENTICATED',
      'Email hoặc mật khẩu không đúng.',
      401
    );
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, role, full_name, student_code, email')
    .eq('id', data.user.id)
    .maybeSingle();

  if (profileError || !profile) {
    await supabase.auth.signOut().catch(() => undefined);
    throw new AuthError(
      'PROFILE_NOT_FOUND',
      'Không tìm thấy hồ sơ người dùng cho tài khoản này.',
      404
    );
  }

  return mapProfileRow(profile);
}

export async function logoutUser(): Promise<void> {
  if (!isSupabaseConfigured()) {
    return;
  }

  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
}

export async function exchangeOAuthCodeAndEnsureProfile(
  code: string
): Promise<AuthProfile> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    throw new AuthError(
      'UNAUTHENTICATED',
      'Xác thực OAuth thất bại hoặc phiên đăng nhập đã hết hạn.',
      401
    );
  }

  const { data: existingProfile } = await supabase
    .from('profiles')
    .select('id, role, full_name, student_code, email')
    .eq('id', data.user.id)
    .maybeSingle();

  if (existingProfile) {
    return mapProfileRow(existingProfile);
  }

  const meta = data.user.user_metadata as Record<string, unknown> | undefined;
  const fullNameCandidate =
    (typeof meta?.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta?.name === 'string' && meta.name.trim()) ||
    (data.user.email ? data.user.email.split('@')[0]?.trim() : '') ||
    'Học viên';

  const email = data.user.email ?? `${data.user.id}@oauth.local`;

  // OAuth self-registration ALWAYS defaults to 'student' (enforced both here and by RLS).
  const { data: createdProfile, error: insertError } = await supabase
    .from('profiles')
    .insert({
      id: data.user.id,
      role: 'student',
      full_name: fullNameCandidate,
      student_code: null,
      email,
    })
    .select('id, role, full_name, student_code, email')
    .single();

  if (!insertError && createdProfile) {
    return mapProfileRow(createdProfile);
  }

  // Handle race condition if profile was inserted concurrently
  const { data: retryProfile } = await supabase
    .from('profiles')
    .select('id, role, full_name, student_code, email')
    .eq('id', data.user.id)
    .maybeSingle();

  if (retryProfile) {
    return mapProfileRow(retryProfile);
  }

  throw new AuthError(
    'PROFILE_NOT_FOUND',
    'Không thể khởi tạo hồ sơ Học viên sau khi đăng nhập OAuth.',
    404
  );
}
