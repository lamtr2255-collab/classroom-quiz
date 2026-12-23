import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { isSupabaseConfigured } from '@/lib/env';
import { getCurrentProfile } from '@/modules/auth';
import { LoginClient } from '@/components/auth/LoginClient';
import { ClassroomQuizLogo } from '@/components/brand/ClassroomQuizLogo';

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
    <div className="min-h-screen bg-[var(--bg-desk)] px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-4xl">
        <div className="mb-5 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Trang chủ</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
            <ShieldCheck
              className="h-3.5 w-3.5 text-[var(--accent-cobalt)]"
              aria-hidden="true"
            />
            Phân quyền 2 không gian
          </span>
        </div>

        {/* Screen 02 Unified Split Card: Left Brand + T07 Campus, Right Auth Form */}
        <div className="ds-view-enter grid overflow-hidden rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-md lg:grid-cols-[380px_1fr]">
          {/* Left Deep Brand Panel */}
          <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#1D4ED8] p-8 text-white lg:flex">
            <div className="relative z-10 flex flex-col items-center pt-6 text-center">
              <ClassroomQuizLogo
                variant="stacked"
                theme="dark"
                size="lg"
                subtitle="HỆ THỐNG HỌC TẬP & KIỂM TRA ĐÁNH GIÁ"
              />
              <span className="mt-4 inline-flex items-center rounded-full border border-white/30 bg-[#1E3A8A]/70 px-3 py-1 text-[11px] font-semibold text-white">
                Học viện Kỹ thuật &amp; Công nghệ An ninh · T07
              </span>
            </div>

            <div className="relative z-10 mt-8 overflow-hidden rounded-xl border border-white/25 bg-[#1E3A8A]/60 shadow-sm">
              <div className="relative h-44 w-full">
                <Image
                  src="/images/t07-campus-hero.jpg"
                  alt="Minh họa khuôn viên trường Học viện Kỹ thuật và Công nghệ An ninh T07"
                  fill
                  sizes="340px"
                  className="object-cover object-center"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#1E3A8A]/75 via-transparent to-transparent"
                />
              </div>
              <p className="px-3.5 py-2.5 text-center text-xs font-medium text-white">
                Học tập · Kỷ luật · Rèn luyện · Phát triển
              </p>
            </div>
          </aside>

          {/* Right Auth Column (Full-width on Mobile, Right Pane on Desktop) */}
          <div className="p-4 sm:p-6 lg:p-8">
            <div className="mb-4 lg:hidden">
              <div className="relative mb-4 h-32 w-full overflow-hidden rounded-xl border border-[var(--border-line)]">
                <Image
                  src="/images/t07-campus-hero.jpg"
                  alt="Minh họa khuôn viên trường Học viện Kỹ thuật và Công nghệ An ninh T07"
                  fill
                  sizes="100vw"
                  className="object-cover object-right"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-r from-[#1D4ED8]/90 via-[#1D4ED8]/65 to-transparent"
                />
                <div className="relative z-10 flex h-full flex-col justify-center px-4 text-white">
                  <ClassroomQuizLogo
                    variant="horizontal"
                    theme="dark"
                    size="sm"
                    subtitle="Học viện T07"
                  />
                </div>
              </div>
            </div>

            <LoginClient
              supabaseConfigured={supabaseConfigured}
              initialError={params.error ?? null}
              nextPath={params.next ?? null}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
