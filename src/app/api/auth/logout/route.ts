import { NextResponse } from 'next/server';
import { logoutUser } from '@/modules/auth';

export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    await logoutUser();
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: 'Không thể đăng xuất lúc này.', code: 'LOGOUT_FAILED' },
      { status: 500 }
    );
  }
}
