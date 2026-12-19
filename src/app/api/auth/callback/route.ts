import { NextResponse, type NextRequest } from 'next/server';
import { isSupabaseConfigured } from '@/lib/env';
import {
  exchangeOAuthCodeAndEnsureProfile,
  type UserRole,
} from '@/modules/auth';

export const dynamic = 'force-dynamic';

function resolveSafeRedirect(nextParam: string | null, role: UserRole): string {
  const defaultPath = role === 'teacher' ? '/teacher' : '/student';
  if (!nextParam || !nextParam.startsWith('/') || nextParam.startsWith('//')) {
    return defaultPath;
  }

  const allowedPrefix = role === 'teacher' ? '/teacher' : '/student';
  if (nextParam === allowedPrefix || nextParam.startsWith(`${allowedPrefix}/`)) {
    return nextParam;
  }

  return defaultPath;
}

export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(new URL('/login?error=env_missing', request.url));
  }

  const code = request.nextUrl.searchParams.get('code');
  const nextParam = request.nextUrl.searchParams.get('next');

  if (!code) {
    return NextResponse.redirect(new URL('/login?error=oauth_failed', request.url));
  }

  try {
    const profile = await exchangeOAuthCodeAndEnsureProfile(code);
    const destination = resolveSafeRedirect(nextParam, profile.role);
    return NextResponse.redirect(new URL(destination, request.url));
  } catch {
    return NextResponse.redirect(new URL('/login?error=oauth_failed', request.url));
  }
}
