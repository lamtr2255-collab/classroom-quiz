import Link from 'next/link';
import {
  ArrowRight,
  BookOpenCheck,
  ClipboardCheck,
  Layers,
  LogIn,
  Users,
} from 'lucide-react';
import { isSupabaseConfigured } from '@/lib/env';

const QUESTION_TYPES = [
  {
    name: 'Trắc nghiệm 4 đáp án',
    detail: 'Chấm tự động phía server, kèm giải thích chi tiết sau khi công bố.',
  },
  {
    name: 'Đúng / Sai',
    detail: 'Mệnh đề ngắn gọn, chỉ hiển thị kết quả Đúng / Sai trực tiếp.',
  },
  {
    name: 'Điền từ vào chỗ trống',
    detail: 'Hỗ trợ nhiều chỗ trống, từ đồng nghĩa và chuẩn hóa Unicode tiếng Việt NFC.',
  },
  {
    name: 'Flashcard ghi nhớ',
    detail: 'Thẻ lật hai mặt theo chu kỳ lặp ngắt quãng (Chưa nhớ / Nhớ mờ / Đã thuộc).',
  },
] as const;

export default function HomePage() {
  const supabaseReady = isSupabaseConfigured();

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <header className="rounded-[4px] border border-[var(--border-line)] border-t-[3px] border-t-[var(--ink-primary)] bg-[var(--bg-surface)] px-6 py-6 sm:px-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-serif text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
              Classroom Quiz
            </h1>
            <p className="mt-1 max-w-[62ch] text-sm text-[var(--ink-secondary)] sm:text-base">
              Hệ thống quản lý ngân hàng câu hỏi 4 dạng và theo dõi tiến độ học tập cho
              Giảng viên và Học viên.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-2 rounded-[6px] border px-3 py-1.5 text-xs font-semibold ${
                supabaseReady
                  ? 'border-[var(--state-correct)] bg-[var(--state-correct-soft)] text-[var(--state-correct)]'
                  : 'border-[var(--state-warn)] bg-[var(--state-warn-soft)] text-[var(--state-warn)]'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  supabaseReady ? 'bg-[var(--state-correct)]' : 'bg-[var(--state-warn)]'
                }`}
              />
              {supabaseReady ? 'Supabase đã cấu hình' : 'Chưa cấu hình biến môi trường Supabase'}
            </span>
            <Link
              href="/login"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)]"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Đăng nhập</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mt-6 grid gap-5 md:grid-cols-2">
        <section className="flex flex-col justify-between rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-6">
          <div>
            <div className="flex items-center gap-2.5 text-[var(--accent-cobalt)]">
              <Users className="h-5 w-5" aria-hidden="true" />
              <h2 className="font-serif text-xl font-bold text-[var(--ink-primary)]">
                Không gian Giảng viên
              </h2>
            </div>
            <p className="mt-2 text-sm text-[var(--ink-secondary)]">
              Quản lý kho câu hỏi tái sử dụng, tạo lớp có mã mời QR, giao bài kiểm tra/bộ
              thẻ và theo dõi ma trận tiến độ cả lớp theo thời gian thực.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link
              href="/teacher"
              prefetch={false}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-[var(--ink-primary)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt)]"
            >
              <span>Vào Teacher Studio</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/login"
              className="inline-flex min-h-[44px] items-center rounded-[6px] border border-[var(--border-line)] px-3.5 py-2 text-sm font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
            >
              Đăng ký bằng mã mời
            </Link>
          </div>
        </section>

        <section className="flex flex-col justify-between rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-6">
          <div>
            <div className="flex items-center gap-2.5 text-[var(--accent-cobalt)]">
              <BookOpenCheck className="h-5 w-5" aria-hidden="true" />
              <h2 className="font-serif text-xl font-bold text-[var(--ink-primary)]">
                Không gian Học viên
              </h2>
            </div>
            <p className="mt-2 text-sm text-[var(--ink-secondary)]">
              Tham gia lớp trên điện thoại hoặc máy tính, làm bài 4 dạng, lật Flashcard ôn
              tập và tự theo dõi điểm số cùng sổ lỗi sai cá nhân.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link
              href="/student"
              prefetch={false}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)]"
            >
              <span>Vào Student Portal</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/login"
              className="inline-flex min-h-[44px] items-center rounded-[6px] border border-[var(--border-line)] px-3.5 py-2 text-sm font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
            >
              Đăng nhập / Đăng ký
            </Link>
          </div>
        </section>
      </main>

      <section className="mt-6 rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-6">
        <div className="flex items-center gap-2.5">
          <Layers className="h-5 w-5 text-[var(--accent-cobalt)]" aria-hidden="true" />
          <h2 className="font-serif text-lg font-bold text-[var(--ink-primary)]">
            4 dạng học liệu tiêu chuẩn
          </h2>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {QUESTION_TYPES.map((item) => (
            <div
              key={item.name}
              className="rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-4"
            >
              <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                {item.name}
              </h3>
              <p className="mt-1 text-sm text-[var(--ink-secondary)]">{item.detail}</p>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-line)] pt-4 text-xs text-[var(--ink-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <ClipboardCheck className="h-4 w-4 text-[var(--state-correct)]" aria-hidden="true" />
            Classroom Quiz — M0–M10 hoàn chỉnh &amp; sẵn sàng kết nối Supabase
          </span>
          <span className="tabular-nums">Health endpoint: /api/health</span>
        </div>
      </section>
    </div>
  );
}
