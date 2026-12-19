import { NextResponse, type NextRequest } from 'next/server';
import { ZodError } from 'zod';
import { isSupabaseConfigured } from '@/lib/env';
import {
  RegistrationConflictError,
  mapAuthErrorToResponse,
  registerSchema,
  registerUser,
} from '@/modules/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        error: 'Hệ thống chưa được cấu hình kết nối Supabase.',
        code: 'ENV_NOT_CONFIGURED',
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Dữ liệu gửi lên không phải JSON hợp lệ.', code: 'INVALID_JSON' },
      { status: 400 }
    );
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    const rawRole =
      typeof body === 'object' && body !== null
        ? (body as Record<string, unknown>).role
        : undefined;
    const onlyInviteCodeError =
      rawRole === 'teacher' &&
      parsed.error.issues.length > 0 &&
      parsed.error.issues.every((issue) => issue.path[0] === 'teacherInviteCode');

    if (onlyInviteCodeError) {
      return NextResponse.json(
        {
          error: 'Mã mời Giảng viên không được để trống hoặc không chính xác.',
          code: 'INVALID_INVITE_CODE',
        },
        { status: 403 }
      );
    }

    const firstMessage =
      parsed.error.issues[0]?.message ?? 'Thông tin đăng ký không hợp lệ.';
    return NextResponse.json(
      {
        error: firstMessage,
        code: 'VALIDATION_ERROR',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  try {
    const profile = await registerUser(parsed.data);
    return NextResponse.json({ profile }, { status: 201 });
  } catch (error) {
    const authResponse = mapAuthErrorToResponse(error);
    if (authResponse) {
      return authResponse;
    }

    if (error instanceof RegistrationConflictError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }

    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error: 'Máy chủ chưa cấu hình đầy đủ biến môi trường bảo mật.',
          code: 'SERVER_ENV_MISSING',
        },
        { status: 503 }
      );
    }

    return NextResponse.json(
      {
        error: 'Đăng ký thất bại. Vui lòng thử lại sau.',
        code: 'REGISTER_FAILED',
      },
      { status: 500 }
    );
  }
}
