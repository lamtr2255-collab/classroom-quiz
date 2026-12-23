import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, BookOpen, CheckCircle2, ShieldCheck } from 'lucide-react';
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
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--color-mint)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Trang chủ</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-sage)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
            <ShieldCheck
              className="h-3.5 w-3.5 text-[var(--color-slate)]"
              aria-hidden="true"
            />
            Phân quyền 2 không gian
          </span>
        </div>

        <div className="ds-view-enter grid items-start gap-6 lg:grid-cols-[1fr_440px] lg:gap-8">
          {/* Desktop Split Panel */}
          <aside className="hidden lg:block">
            <div className="ds-card p-8">
              <ClassroomQuizLogo
                variant="horizontal"
                theme="light"
                size="lg"
                subtitle="Modern Academy Platform"
              />

              <h1 className="mt-6 text-3xl font-bold tracking-tight text-[var(--ink-primary)]">
                Chào mừng trở lại với lớp học của bạn
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
                Đăng nhập hoặc tạo tài khoản mới để truy cập Teacher Studio dành cho
                giảng viên hoặc Student Portal dành cho học viên.
              </p>

              <div className="mt-6 space-y-3">
                <div className="ds-info-card flex items-start gap-3 p-4">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-surface)] text-[var(--color-slate)]">
                    <BookOpen className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[var(--ink-primary)]">
                      Học liệu 4 dạng chuẩn hóa
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                      Trắc nghiệm 4 đáp án, Đúng/Sai, Điền từ tiếng Việt NFC và
                      Flashcard 5 hộp Leitner.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-[14px] border border-[var(--color-sage)] bg-[var(--color-mint)]/55 p-4">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-surface)] text-[var(--state-correct)]">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[var(--ink-primary)]">
                      Chấm điểm &amp; theo dõi minh bạch
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                      Chấm điểm nguyên tử phía máy chủ, bảo vệ đáp án theo chính sách
                      công bố của từng bài giao.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </aside>

          {/* Auth Card Column (Mobile + Desktop) */}
          <div className="mx-auto w-full max-w-md lg:max-w-none">
            <div className="mb-5 lg:hidden">
              <ClassroomQuizLogo
                variant="horizontal"
                theme="light"
                size="md"
                subtitle="Teacher Studio & Student Portal"
              />
              <p className="mt-2.5 text-sm text-[var(--ink-secondary)]">
                Đăng nhập hoặc tạo tài khoản để bắt đầu học tập và giảng dạy.
              </p>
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
