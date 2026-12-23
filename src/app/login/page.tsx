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

        {/* Screen 02 Unified Split Card: Left 3D Monument Panel (3:4), Right Auth Form */}
        <div className="ds-view-enter grid overflow-hidden rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-md lg:grid-cols-[380px_1fr]">
          {/* Left 3D Shield Monument Brand Panel */}
          <aside className="relative hidden min-h-[540px] flex-col justify-between overflow-hidden bg-[#173F32] p-7 text-white lg:flex">
            <Image
              src="/images/auth-panel-3d.webp"
              alt="Biểu tượng Khiên Sao Vàng 3D trước tòa nhà Học viện"
              fill
              sizes="380px"
              className="object-cover object-center"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-b from-[#0B1F3A]/80 via-transparent to-[#0B1F3A]/92"
            />

            <div className="relative z-10 flex items-center justify-between gap-2">
              <ClassroomQuizLogo
                variant="horizontal"
                theme="dark"
                size="sm"
                subtitle="ACADEMY EDITION"
              />
            </div>

            <div className="relative z-10 space-y-2">
              <span className="inline-flex items-center rounded-full border border-[#FBBF24]/50 bg-[#0B1F3A]/80 px-3 py-1 text-[11px] font-bold text-[#FEF3C7]">
                Học viện Kỹ thuật &amp; Công nghệ An ninh · T07
              </span>
              <h1 className="text-xl font-bold leading-snug text-white">
                Hệ thống Học tập &amp; Kiểm tra Đánh giá
              </h1>
              <p className="text-xs font-medium text-white/90">
                Học tập · Kỷ luật · Rèn luyện · Phát triển
              </p>
            </div>
          </aside>

          {/* Right Auth Column (Full-width on Mobile, Right Pane on Desktop) */}
          <div className="p-4 sm:p-6 lg:p-8">
            <div className="mb-4 lg:hidden">
              <div className="relative mb-4 h-36 w-full overflow-hidden rounded-xl border border-[var(--border-line)]">
                <Image
                  src="/images/auth-panel-3d.webp"
                  alt="Biểu tượng Khiên Sao Vàng 3D trước tòa nhà Học viện"
                  fill
                  sizes="100vw"
                  className="object-cover object-center"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-r from-[#0B1F3A]/90 via-[#0B1F3A]/65 to-transparent"
                />
                <div className="relative z-10 flex h-full flex-col justify-center px-4 text-white">
                  <ClassroomQuizLogo
                    variant="horizontal"
                    theme="dark"
                    size="sm"
                    subtitle="Học viện T07 · Academy Edition"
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
