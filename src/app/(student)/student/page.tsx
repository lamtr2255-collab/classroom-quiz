import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  ArrowRight,
  BarChart3,
  BookMarked,
  CheckCircle2,
  QrCode,
  Sparkles,
} from 'lucide-react';
import { getCurrentProfile } from '@/modules/auth';

export const dynamic = 'force-dynamic';

export default async function StudentHomePage() {
  const profile = await getCurrentProfile();

  if (!profile) {
    redirect('/login?next=/student');
  }

  return (
    <div className="space-y-5">
      <section className="rounded-[4px] border border-[var(--border-line)] border-t-[3px] border-t-[var(--accent-cobalt)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--state-correct-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--state-correct)]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Học viên đã đăng nhập
            </span>
            <h1 className="mt-2 font-serif text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
              Chào mừng, {profile.fullName}
            </h1>
            <p className="mt-1 max-w-[66ch] text-sm text-[var(--ink-secondary)]">
              Tham gia lớp bằng mã mời từ Giảng viên, làm bài 4 dạng câu hỏi và
              ôn tập Flashcard SRS ngay trên điện thoại hoặc máy tính.
            </p>
          </div>
          {profile.studentCode && (
            <span className="rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] tabular-nums">
              Mã SV: {profile.studentCode}
            </span>
          )}
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section
          id="join-class"
          className="flex scroll-mt-20 flex-col justify-between rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-5"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-[var(--ink-primary)]">
                <QrCode
                  className="h-5 w-5 text-[var(--accent-cobalt)]"
                  aria-hidden="true"
                />
                <span>Vào lớp học</span>
              </h2>
              <span className="rounded-[4px] border border-[var(--state-correct)] bg-[var(--state-correct-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--state-correct)]">
                Sẵn sàng
              </span>
            </div>
            <p className="mt-2 text-sm text-[var(--ink-secondary)]">
              Nhập mã lớp 6 ký tự hoặc quét mã QR trên bảng để nhận danh sách bài
              luyện tập, đề kiểm tra và bộ thẻ ghi nhớ.
            </p>
          </div>
          <div className="mt-4 border-t border-[var(--border-line)] pt-3">
            <Link
              href="/student/join"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt-dark)]"
            >
              <span>Mở danh sách lớp &amp; nhập mã</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section
          id="progress"
          className="flex scroll-mt-20 flex-col justify-between rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-5"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-[var(--ink-primary)]">
                <BarChart3
                  className="h-5 w-5 text-[var(--accent-cobalt)]"
                  aria-hidden="true"
                />
                <span>Tiến độ cá nhân</span>
              </h2>
              <span className="rounded-[4px] border border-[var(--state-correct)] bg-[var(--state-correct-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--state-correct)]">
                Sẵn sàng
              </span>
            </div>
            <p className="mt-2 text-sm text-[var(--ink-secondary)]">
              Theo dõi điểm thang 10 từng bài đã nộp, độ thành thạo theo chủ đề và
              lịch ôn tập Flashcard theo 5 hộp Leitner.
            </p>
          </div>
          <div className="mt-4 border-t border-[var(--border-line)] pt-3">
            <Link
              href="/student/progress"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt-dark)]"
            >
              <span>Xem bảng tiến độ của tôi</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>

      <section
        id="mistakes"
        className="scroll-mt-20 rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-5"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-[var(--ink-primary)]">
            <BookMarked
              className="h-5 w-5 text-[var(--state-warn)]"
              aria-hidden="true"
            />
            <span>Sổ lỗi sai cá nhân</span>
          </h2>
          <span className="rounded-[4px] border border-[var(--state-correct)] bg-[var(--state-correct-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--state-correct)]">
            Sẵn sàng
          </span>
        </div>
        <p className="mt-2 max-w-[66ch] text-sm text-[var(--ink-secondary)]">
          Tự động tổng hợp các câu làm sai sau khi giảng viên công bố đáp án để bạn
          luyện lại có trọng tâm trước mỗi kỳ kiểm tra.
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-line)] pt-3">
          <Link
            href="/student/mistakes"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt-dark)]"
          >
            <span>Mở Sổ lỗi sai để ôn lại</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <div className="flex items-center gap-2 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs text-[var(--ink-secondary)]">
            <Sparkles
              className="h-3.5 w-3.5 shrink-0 text-[var(--accent-cobalt)]"
              aria-hidden="true"
            />
            <span>{profile.email}</span>
          </div>
        </div>
      </section>
    </div>
  );
}
