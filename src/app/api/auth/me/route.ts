import { NextResponse } from 'next/server';
import { mapAuthErrorToResponse, requireAuthenticated } from '@/modules/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const profile = await requireAuthenticated();
    return NextResponse.json({ profile }, { status: 200 });
  } catch (error) {
    const authResponse = mapAuthErrorToResponse(error);
    if (authResponse) {
      return authResponse;
    }

    return NextResponse.json(
      { error: 'Không thể kiểm tra phiên đăng nhập.', code: 'ME_FAILED' },
      { status: 500 }
    );
  }
}
