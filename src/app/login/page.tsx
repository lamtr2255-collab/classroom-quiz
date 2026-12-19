import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { isSupabaseConfigured } from '@/lib/env';
import { getCurrentProfile } from '@/modules/auth';
import { LoginClient } from '@/components/auth/LoginClient';

export const dynamic = 'force-dynamic';

interface LoginPageProps {
  searchParams: Promise<{
    next?: string;
    error?: string;
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const supabaseConfigured = isSupabaseConfigured();

  if (supabaseConfigured && !params.error) {
    const profile = await getCurrentProfile();
    if (profile) {
      redirect(profile.role === 'teacher' ? '/teacher' : '/student');
    }
  }

  return (
    <div className="min-h-screen px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-md">
        <div className="mb-6 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Trang chủ</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)]">
            <ShieldCheck
              className="h-3.5 w-3.5 text-[var(--accent-cobalt)]"
              aria-hidden="true"
            />
            Phân quyền 2 không gian
          </span>
        </div>

        <div className="mb-5">
          <h1 className="font-serif text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
            Classroom Quiz
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Đăng nhập hoặc tạo tài khoản để truy cập Teacher Studio hoặc Student
            Portal.
          </p>
        </div>

        <LoginClient
          supabaseConfigured={supabaseConfigured}
          initialError={params.error ?? null}
          nextPath={params.next ?? null}
        />
      </div>
    </div>
  );
}
