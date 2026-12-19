import { NextResponse, type NextRequest } from 'next/server';
import { isSupabaseConfigured } from '@/lib/env';
import {
  loginSchema,
  loginUser,
  mapAuthErrorToResponse,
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

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? 'Email hoặc mật khẩu không hợp lệ.',
        code: 'VALIDATION_ERROR',
      },
      { status: 400 }
    );
  }

  try {
    const profile = await loginUser(parsed.data);
    return NextResponse.json({ profile }, { status: 200 });
  } catch (error) {
    const authResponse = mapAuthErrorToResponse(error);
    if (authResponse) {
      return authResponse;
    }

    return NextResponse.json(
      {
        error: 'Đăng nhập thất bại. Vui lòng thử lại sau.',
        code: 'LOGIN_FAILED',
      },
      { status: 500 }
    );
  }
}
