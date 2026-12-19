import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { isSupabaseConfigured, parsePublicSupabaseEnv } from '@/lib/env';
import type { Database } from '@/lib/supabase/database.types';

function isPathUnder(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isTeacherRoute = isPathUnder(pathname, '/teacher');
  const isStudentRoute = isPathUnder(pathname, '/student');
  const isProtectedRoute = isTeacherRoute || isStudentRoute;

  if (!isSupabaseConfigured()) {
    if (isProtectedRoute) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('error', 'env_missing');
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });
  const env = parsePublicSupabaseEnv();

  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  const redirectWithCookies = (targetUrl: URL): NextResponse => {
    const redirectResponse = NextResponse.redirect(targetUrl);
    response.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });
    return redirectResponse;
  };

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (isProtectedRoute) {
    if (!user) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('next', `${pathname}${search}`);
      return redirectWithCookies(loginUrl);
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    if (!profile) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('error', 'profile_missing');
      return redirectWithCookies(loginUrl);
    }

    if (isTeacherRoute && profile.role !== 'teacher') {
      return redirectWithCookies(new URL('/student', request.url));
    }

    if (isStudentRoute && profile.role !== 'student') {
      return redirectWithCookies(new URL('/teacher', request.url));
    }
  }

  if (pathname === '/login' && user && !request.nextUrl.searchParams.has('error')) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    if (profile) {
      const destination = profile.role === 'teacher' ? '/teacher' : '/student';
      return redirectWithCookies(new URL(destination, request.url));
    }
  }

  return response;
}

export const config = {
  matcher: ['/teacher/:path*', '/student/:path*', '/login'],
};
