import Image from 'next/image';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileEdit,
  Layers,
  ListChecks,
  LogIn,
} from 'lucide-react';
import { isSupabaseConfigured } from '@/lib/env';
import { ClassroomQuizLogo } from '@/components/brand/ClassroomQuizLogo';

const FORMAT_CARDS = [
  {
    name: 'Trắc nghiệm 4 đáp án',
    detail: 'Chấm tự động phía server, kèm lời giải thích sau công bố.',
    icon: ListChecks,
    iconBg: 'bg-[#1D4ED8] text-white',
  },
  {
    name: 'Đúng / Sai',
    detail: 'Mệnh đề ngắn gọn, trả kết quả Đúng / Sai trực tiếp.',
    icon: CheckCircle2,
    iconBg: 'bg-[#FBBF24] text-[#0B1F3A]',
  },
  {
    name: 'Điền từ',
    detail: 'Chuẩn hóa tiếng Việt Unicode NFC, hỗ trợ nhiều từ đồng nghĩa.',
    icon: FileEdit,
    iconBg: 'bg-[#047857] text-white',
  },
  {
    name: 'Flashcard',
    detail: 'Thẻ lật 2 mặt ôn tập ngắt quãng theo 5 hộp Leitner.',
    icon: Layers,
    iconBg: 'bg-[#0EA5E9] text-white',
  },
] as const;

export default function HomePage() {
  const supabaseReady = isSupabaseConfigured();

  return (
    <div className="min-h-screen bg-[var(--bg-desk)]">
      {/* Top Navigation Bar (Screen 01 Header) */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-line)] bg-[var(--bg-surface)]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="shrink-0">
            <ClassroomQuizLogo variant="horizontal" theme="light" size="md" />
          </Link>

          <nav
            aria-label="Điều hướng trang chủ"
            className="hidden items-center gap-6 text-sm font-semibold text-[var(--ink-secondary)] md:flex"
          >
            <a href="#hero" className="hover:text-[var(--accent-cobalt)]">
              Giới thiệu
            </a>
            <a href="#roles" className="hover:text-[var(--accent-cobalt)]">
              Không gian
            </a>
            <a href="#formats" className="hover:text-[var(--accent-cobalt)]">
              Học liệu
            </a>
            <a href="#footer" className="hover:text-[var(--accent-cobalt)]">
              Liên hệ
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[10px] bg-[var(--color-slate)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-cobalt-dark)]"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Đăng nhập</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 py-5 sm:px-6 sm:py-8">
        {/* Hero Banner with 3D Academy Square Asset */}
        <section
          id="hero"
          className="relative overflow-hidden rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-sm"
        >
          <div className="relative min-h-[340px] sm:min-h-[400px] lg:min-h-[440px]">
            <Image
              src="/images/hero-academy-3d.webp"
              alt="Quảng trường Học viện Kỹ thuật và Công nghệ An ninh T07 với Giảng viên và Học viên"
              fill
              priority
              sizes="(max-width: 1200px) 100vw, 1200px"
              className="object-cover object-[72%_center]"
            />
            {/* Clean bright daylight scrim on left so headline & copy pass WCAG AAA while keeping 3D characters clear on right */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#F4F7FB] via-[#F4F7FB]/90 to-transparent sm:via-[#F4F7FB]/78 lg:via-[#F4F7FB]/62"
            />

            <div className="relative z-10 flex max-w-xl flex-col justify-center px-5 py-8 pb-16 sm:px-10 sm:py-12 sm:pb-24">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                    supabaseReady
                      ? 'border-[var(--state-correct)]/35 bg-[var(--state-correct-soft)] text-[var(--state-correct)]'
                      : 'border-[var(--state-warn)]/40 bg-[var(--state-warn-soft)] text-[var(--state-warn)]'
                  }`}
                >
                  {supabaseReady ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {supabaseReady
                      ? 'Hệ thống sẵn sàng'
                      : 'Chưa cấu hình biến môi trường Supabase'}
                  </span>
                </span>
                <span className="rounded-full border border-[var(--color-dusty)] bg-[var(--color-peach)] px-3 py-1 text-xs font-bold text-[var(--ink-primary)]">
                  T07 · Academy Edition
                </span>
              </div>

              <h1 className="mt-4 text-[28px] font-bold leading-[1.18] tracking-tight text-[var(--ink-primary)] sm:text-4xl lg:text-[40px]">
                Nền tảng học tập hiện đại cho môi trường đào tạo chuyên nghiệp
              </h1>

              <p className="mt-3 max-w-[46ch] text-sm font-medium leading-relaxed text-[var(--ink-secondary)] sm:text-base">
                Quản lý học liệu · Giao bài · Kiểm tra đánh giá · Theo dõi tiến độ ·
                Phân tích kết quả cho Giảng viên và Học viên.
              </p>
            </div>
          </div>
        </section>

        {/* Overlapping 2-Column Role Cards with 3D Instructor & Student Portraits */}
        <section
          id="roles"
          className="relative z-20 mx-auto -mt-10 grid max-w-4xl gap-4 px-2 sm:-mt-14 sm:grid-cols-2 sm:gap-6 sm:px-6"
        >
          <div className="ds-card-interactive flex flex-col justify-between p-5 sm:p-6">
            <div className="flex items-start gap-4">
              <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded-xl border-2 border-[var(--accent-cobalt)]/25 bg-[var(--bg-subtle)] shadow-xs sm:h-24 sm:w-20">
                <Image
                  src="/images/card-teacher-3d.webp"
                  alt="Chân dung 3D Giảng viên Học viện"
                  fill
                  sizes="96px"
                  className="object-cover object-top"
                />
              </div>
              <div className="min-w-0">
                <span className="inline-block rounded-md bg-[var(--accent-cobalt-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--accent-cobalt)]">
                  Teacher Studio
                </span>
                <h2 className="mt-1 text-lg font-bold text-[var(--ink-primary)]">
                  Không gian Giảng viên
                </h2>
                <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
                  Quản lý lớp học, kho câu hỏi 4 dạng, giao bài snapshot và theo dõi ma
                  trận tiến độ cả lớp.
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <Link
                href="/teacher"
                prefetch={false}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[10px] bg-[var(--color-slate)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-cobalt-dark)]"
              >
                <span>Vào Teacher Studio</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/login"
                className="inline-flex min-h-[42px] items-center rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              >
                Đăng ký bằng mã mời
              </Link>
            </div>
          </div>

          <div className="ds-card-interactive flex flex-col justify-between p-5 sm:p-6">
            <div className="flex items-start gap-4">
              <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded-xl border-2 border-[var(--accent-sky-dark)]/30 bg-[var(--bg-subtle)] shadow-xs sm:h-24 sm:w-20">
                <Image
                  src="/images/card-student-3d.webp"
                  alt="Chân dung 3D Học viên Học viện"
                  fill
                  sizes="96px"
                  className="object-cover object-top"
                />
              </div>
              <div className="min-w-0">
                <span className="inline-block rounded-md bg-[var(--state-correct-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--state-correct)]">
                  Student Portal
                </span>
                <h2 className="mt-1 text-lg font-bold text-[var(--ink-primary)]">
                  Không gian Học viên
                </h2>
                <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
                  Tham gia lớp học bằng mã mời/QR, làm bài kiểm tra 4 dạng, lật Flashcard
                  và theo dõi tiến độ.
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <Link
                href="/student"
                prefetch={false}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[10px] bg-[var(--color-slate)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-cobalt-dark)]"
              >
                <span>Vào Student Portal</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/login"
                className="inline-flex min-h-[42px] items-center rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              >
                Đăng nhập / Đăng ký
              </Link>
            </div>
          </div>
        </section>

        {/* 4 Dạng Học Liệu — Centered 4-Column Section (Matching Screen 01 Bottom) */}
        <section id="formats" className="mt-10 sm:mt-12">
          <div className="text-center">
            <h2 className="text-sm font-bold tracking-wider text-[var(--ink-secondary)] uppercase">
              4 dạng học liệu
            </h2>
            <p className="mt-1 text-xl font-bold text-[var(--ink-primary)] sm:text-2xl">
              Thiết kế chuyên biệt cho giảng dạy &amp; kiểm tra trực tuyến
            </p>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3.5 sm:gap-5 lg:grid-cols-4">
            {FORMAT_CARDS.map((item, index) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.name}
                  className={`ds-card ds-hero-stagger ds-hero-stagger-${index + 1} flex flex-col items-center p-5 text-center`}
                >
                  <span
                    className={`flex h-12 w-12 items-center justify-center rounded-xl shadow-xs ${item.iconBg}`}
                  >
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <h3 className="mt-3.5 text-sm font-bold text-[var(--ink-primary)] sm:text-base">
                    {item.name}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)] sm:text-sm">
                    {item.detail}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer
        id="footer"
        className="mt-12 border-t border-[var(--border-line)] bg-[var(--bg-surface)]"
      >
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 py-6 sm:px-6">
          <ClassroomQuizLogo
            variant="horizontal"
            theme="light"
            size="sm"
            subtitle="Học viện Kỹ thuật và Công nghệ An ninh · T07"
          />
          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[var(--ink-secondary)]">
            <span className="inline-flex items-center gap-1.5 text-[var(--ink-primary)]">
              <CheckCircle2 className="h-4 w-4 text-[var(--state-correct)]" aria-hidden="true" />
              Classroom Quiz
            </span>
            <Link
              href="/login"
              className="underline-offset-2 hover:text-[var(--accent-cobalt)] hover:underline"
            >
              Đăng nhập
            </Link>
            <span className="inline-flex items-center gap-1.5 tabular-nums text-[var(--ink-secondary)]">
              <ClipboardCheck className="h-3.5 w-3.5 text-[var(--state-correct)]" aria-hidden="true" />
              Health: /api/health
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
