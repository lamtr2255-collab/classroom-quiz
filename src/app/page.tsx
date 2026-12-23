import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Database,
  GraduationCap,
  Layers,
  LogIn,
} from 'lucide-react';
import { isSupabaseConfigured } from '@/lib/env';
import { ClassroomQuizLogo } from '@/components/brand/ClassroomQuizLogo';

const FEATURES = [
  {
    name: 'Ngân hàng câu hỏi',
    detail:
      'Quản lý 4 dạng học liệu (Trắc nghiệm 4 đáp án, Đúng/Sai, Điền từ tiếng Việt NFC, Flashcard) tái sử dụng cho nhiều lớp.',
    icon: Database,
    tint: 'bg-[var(--color-mint)] text-[var(--ink-primary)]',
  },
  {
    name: 'Kiểm tra trực tuyến',
    detail:
      'Giao đề luyện tập hoặc kiểm tra tính giờ với bản chụp câu hỏi bất biến, phiếu OMR trực quan và chấm điểm nguyên tử phía server.',
    icon: ClipboardCheck,
    tint: 'bg-[var(--color-peach)] text-[var(--ink-primary)]',
  },
  {
    name: 'Flashcard thông minh',
    detail:
      'Thẻ lật hai mặt áp dụng thuật toán lặp ngắt quãng 5 hộp Leitner giúp học viên ghi nhớ kiến thức bền vững.',
    icon: Layers,
    tint: 'bg-[var(--color-sky)]/35 text-[var(--ink-primary)]',
  },
  {
    name: 'Phân tích kết quả',
    detail:
      'Ma trận tiến độ lớp học, thống kê câu sai nhiều nhất, sổ lỗi sai cá nhân và xuất báo cáo Excel/PDF tiếng Việt.',
    icon: BarChart3,
    tint: 'bg-[var(--color-dusty)]/45 text-[var(--ink-primary)]',
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Giảng viên tạo câu hỏi',
    detail:
      'Soạn hoặc nhập hàng loạt câu hỏi 4 dạng vào kho học liệu dùng chung theo từng chủ đề và môn học.',
  },
  {
    step: '02',
    title: 'Giảng viên giao bài',
    detail:
      'Tạo lớp có mã mời 6 ký tự kèm mã QR, chọn câu hỏi để giao bài luyện tập, đề thi hoặc bộ Flashcard.',
  },
  {
    step: '03',
    title: 'Học viên làm bài và theo dõi kết quả',
    detail:
      'Học viên làm bài trên điện thoại hoặc máy tính, xem điểm ngay theo chính sách công bố và ôn lại câu sai.',
  },
] as const;

export default function HomePage() {
  const supabaseReady = isSupabaseConfigured();

  return (
    <div className="min-h-screen bg-[var(--bg-desk)]">
      {/* Public Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-line)] bg-[var(--bg-surface)]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="shrink-0">
            <ClassroomQuizLogo variant="horizontal" theme="light" size="md" />
          </Link>

          <nav
            aria-label="Điều hướng trang chủ"
            className="hidden items-center gap-6 text-sm font-medium text-[var(--ink-secondary)] md:flex"
          >
            <a href="#hero" className="transition-colors hover:text-[var(--ink-primary)]">
              Trang chủ
            </a>
            <a href="#roles" className="transition-colors hover:text-[var(--ink-primary)]">
              Không gian
            </a>
            <a href="#features" className="transition-colors hover:text-[var(--ink-primary)]">
              Tính năng
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-[var(--ink-primary)]">
              Quy trình
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="inline-flex min-h-[42px] items-center justify-center rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--color-mint)]"
            >
              Đăng nhập
            </Link>
            <Link
              href="/login"
              className="hidden min-h-[42px] items-center justify-center gap-1.5 rounded-[10px] bg-[var(--color-slate)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)] sm:inline-flex"
            >
              <span>Bắt đầu sử dụng</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] space-y-10 px-4 py-6 sm:space-y-12 sm:px-6 sm:py-12">
        {/* Hero Section */}
        <section
          id="hero"
          className="ds-card grid items-center gap-6 p-5 sm:gap-8 sm:p-10 lg:grid-cols-[1.2fr_1fr]"
        >
          <div>
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${
                supabaseReady
                  ? 'border-[var(--state-correct)]/35 bg-[var(--state-correct-soft)] text-[var(--state-correct)]'
                  : 'border-[var(--state-warn)]/40 bg-[var(--state-warn-soft)] text-[var(--state-warn)]'
              }`}
            >
              {supabaseReady ? (
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0 text-[var(--state-correct)]"
                  aria-hidden="true"
                />
              ) : (
                <AlertTriangle
                  className="h-3.5 w-3.5 shrink-0 text-[var(--state-warn)]"
                  aria-hidden="true"
                />
              )}
              <span>
                {supabaseReady
                  ? 'Nền tảng học thuật sẵn sàng'
                  : 'Chưa cấu hình biến môi trường Supabase'}
              </span>
            </span>

            <h1 className="mt-4 text-[28px] font-bold leading-[1.2] tracking-tight text-[var(--ink-primary)] sm:text-4xl lg:text-[42px] lg:leading-[1.15]">
              Nâng cao chất lượng học tập cùng Classroom Quiz
            </h1>
            <p className="mt-4 max-w-[58ch] text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-base">
              Nền tảng quản lý lớp học, kiểm tra trực tuyến và theo dõi tiến độ học
              tập dành cho giảng viên và học viên.
            </p>

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
              <a
                href="#roles"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[10px] bg-[var(--color-slate)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--accent-cobalt-dark)]"
              >
                <span>Khám phá nền tảng</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <Link
                href="/login"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[10px] bg-[var(--color-sky)] px-5 py-2.5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--accent-sky-dark)]"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Đăng nhập</span>
              </Link>
            </div>
          </div>

          {/* Motion Layer 2: Restrained Academic Focal Preview */}
          <div className="ds-hero-stagger rounded-2xl border border-[var(--color-dusty)] bg-[var(--color-peach)] p-4 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[var(--ink-secondary)]">
                  Cấu trúc học liệu chuẩn hóa
                </p>
                <h2 className="mt-0.5 text-base font-semibold text-[var(--ink-primary)] sm:text-lg">
                  4 dạng câu hỏi trong một hệ thống
                </h2>
              </div>
              <span className="tabular-nums rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)]">
                04 FORMATS
              </span>
            </div>
            <ul className="mt-4 space-y-2.5 text-sm text-[var(--ink-primary)]">
              <li className="ds-hero-stagger ds-hero-stagger-1 flex items-center justify-between gap-2 rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-2xs">
                <span className="font-medium">Trắc nghiệm 4 đáp án</span>
                <span className="shrink-0 rounded-full bg-[var(--color-mint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--ink-primary)]">
                  Có giải thích
                </span>
              </li>
              <li className="ds-hero-stagger ds-hero-stagger-2 flex items-center justify-between gap-2 rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-2xs">
                <span className="font-medium">Câu hỏi Đúng / Sai</span>
                <span className="shrink-0 rounded-full bg-[var(--color-sky)] px-2.5 py-0.5 text-xs font-semibold text-[var(--ink-primary)]">
                  Chấm trực tiếp
                </span>
              </li>
              <li className="ds-hero-stagger ds-hero-stagger-3 flex items-center justify-between gap-2 rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-2xs">
                <span className="font-medium">Điền từ chỗ trống</span>
                <span className="shrink-0 rounded-full bg-[var(--color-dusty)] px-2.5 py-0.5 text-xs font-semibold text-[var(--ink-primary)]">
                  Tiếng Việt NFC
                </span>
              </li>
              <li className="ds-hero-stagger ds-hero-stagger-4 flex items-center justify-between gap-2 rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-2xs">
                <span className="font-medium">Thẻ ghi nhớ Flashcard</span>
                <span className="shrink-0 rounded-full bg-[var(--color-sage)] px-2.5 py-0.5 text-xs font-semibold text-[var(--ink-primary)]">
                  5 hộp Leitner
                </span>
              </li>
            </ul>
          </div>
        </section>

        {/* Role Selection */}
        <section id="roles" className="grid gap-5 md:grid-cols-2">
          <div className="ds-card-interactive flex flex-col justify-between p-6 sm:p-7">
            <div>
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-slate)] text-white">
                  <GraduationCap className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-xl font-semibold text-[var(--ink-primary)]">
                    Không gian Giảng viên
                  </h2>
                  <p className="text-xs font-medium text-[var(--ink-muted)]">
                    Teacher Studio
                  </p>
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
                Quản lý câu hỏi, lớp học, bài kiểm tra, ma trận tiến độ và xuất báo cáo
                Excel/PDF tiếng Việt cho cả lớp.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/teacher"
                prefetch={false}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] bg-[var(--color-slate)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)]"
              >
                <span>Truy cập Teacher Studio</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/login"
                className="inline-flex min-h-[44px] items-center rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--color-mint)]"
              >
                Đăng ký bằng mã mời
              </Link>
            </div>
          </div>

          <div className="ds-card-interactive flex flex-col justify-between p-6 sm:p-7">
            <div>
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-sky)] text-[var(--ink-primary)]">
                  <BookOpen className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-xl font-semibold text-[var(--ink-primary)]">
                    Không gian Học viên
                  </h2>
                  <p className="text-xs font-medium text-[var(--ink-muted)]">
                    Student Portal
                  </p>
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
                Tham gia lớp bằng mã mời hoặc QR, làm bài kiểm tra trực tuyến, ôn
                Flashcard và theo dõi tiến độ cùng sổ lỗi sai cá nhân.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/student"
                prefetch={false}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] bg-[var(--color-sky)] px-4 py-2.5 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--accent-sky-dark)]"
              >
                <span>Truy cập Student Portal</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/login"
                className="inline-flex min-h-[44px] items-center rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--color-mint)]"
              >
                Đăng nhập / Đăng ký
              </Link>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="ds-card p-6 sm:p-8">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
              Tính năng cốt lõi
            </h2>
            <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
              Thiết kế chuyên biệt cho quy trình giảng dạy, kiểm tra và đánh giá kết
              quả học tập.
            </p>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.name}
                  className="rounded-xl border border-[var(--border-line)] bg-[var(--bg-subtle)] p-5"
                >
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-[10px] ${item.tint}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-3.5 text-base font-semibold text-[var(--ink-primary)]">
                    {item.name}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
                    {item.detail}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="ds-card p-6 sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
            Quy trình vận hành 3 bước
          </h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {WORKFLOW_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-[var(--color-sage)] bg-[var(--bg-surface)] p-5"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-peach)] text-xs font-bold text-[var(--ink-primary)] tabular-nums">
                  {item.step}
                </span>
                <h3 className="mt-3 text-base font-semibold text-[var(--ink-primary)]">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="mt-8 border-t border-[var(--border-strong)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 py-6 sm:px-6">
          <ClassroomQuizLogo
            variant="horizontal"
            theme="light"
            size="sm"
            subtitle="Nền tảng học tập & đánh giá học thuật"
          />
          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[var(--ink-secondary)]">
            <span className="inline-flex items-center gap-1.5 text-[var(--ink-primary)]">
              <CheckCircle2 className="h-4 w-4 text-[var(--state-correct)]" aria-hidden="true" />
              Classroom Quiz
            </span>
            <Link href="/login" className="underline-offset-2 hover:text-[var(--ink-primary)] hover:underline">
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
