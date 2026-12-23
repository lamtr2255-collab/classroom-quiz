import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  ArrowRight,
  BarChart3,
  BookMarked,
  CheckCircle2,
  QrCode,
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
      <section className="ds-card p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-sage)] bg-[var(--color-mint)] px-3 py-1 text-xs font-semibold text-[var(--state-correct)]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Học viên đã đăng nhập
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
              Chào mừng, {profile.fullName}
            </h1>
            <p className="mt-1.5 max-w-[64ch] text-sm text-[var(--ink-secondary)]">
              Tham gia lớp bằng mã mời từ Giảng viên, làm bài 4 dạng câu hỏi và
              ôn tập Flashcard SRS ngay trên điện thoại hoặc máy tính.
            </p>
          </div>
          {profile.studentCode && (
            <span className="rounded-[10px] border border-[var(--color-dusty)] bg-[var(--color-peach)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-primary)] tabular-nums">
              Mã SV: {profile.studentCode}
            </span>
          )}
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section
          id="join-class"
          className="ds-card-interactive flex scroll-mt-20 flex-col justify-between p-5"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2.5 text-lg font-semibold text-[var(--ink-primary)]">
                <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--color-sky)]/45 text-[var(--ink-primary)]">
                  <QrCode className="h-5 w-5" aria-hidden="true" />
                </span>
                <span>Vào lớp học</span>
              </h2>
              <span className="rounded-full border border-[var(--color-sage)] bg-[var(--color-mint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--state-correct)]">
                Sẵn sàng
              </span>
            </div>
            <p className="mt-3 text-sm text-[var(--ink-secondary)]">
              Nhập mã lớp 6 ký tự hoặc quét mã QR trên bảng để nhận danh sách bài
              luyện tập, đề kiểm tra và bộ thẻ ghi nhớ.
            </p>
          </div>
          <div className="mt-4 border-t border-[var(--border-line)] pt-3">
            <Link
              href="/student/join"
              className="inline-flex min-h-[42px] items-center gap-1.5 text-sm font-semibold text-[var(--color-slate)] hover:text-[var(--ink-primary)]"
            >
              <span>Mở danh sách lớp &amp; nhập mã</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section
          id="progress"
          className="ds-card-interactive flex scroll-mt-20 flex-col justify-between p-5"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2.5 text-lg font-semibold text-[var(--ink-primary)]">
                <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--color-mint)] text-[var(--ink-primary)]">
                  <BarChart3 className="h-5 w-5" aria-hidden="true" />
                </span>
                <span>Tiến độ cá nhân</span>
              </h2>
              <span className="rounded-full border border-[var(--color-sage)] bg-[var(--color-mint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--state-correct)]">
                Sẵn sàng
              </span>
            </div>
            <p className="mt-3 text-sm text-[var(--ink-secondary)]">
              Theo dõi điểm thang 10 từng bài đã nộp, độ thành thạo theo chủ đề và
              lịch ôn tập Flashcard theo 5 hộp Leitner.
            </p>
          </div>
          <div className="mt-4 border-t border-[var(--border-line)] pt-3">
            <Link
              href="/student/progress"
              className="inline-flex min-h-[42px] items-center gap-1.5 text-sm font-semibold text-[var(--color-slate)] hover:text-[var(--ink-primary)]"
            >
              <span>Xem bảng tiến độ của tôi</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>

      <section
        id="mistakes"
        className="ds-info-card scroll-mt-20 p-5"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2.5 text-lg font-semibold text-[var(--ink-primary)]">
            <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--bg-surface)] text-[var(--ink-primary)]">
              <BookMarked className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>Sổ lỗi sai cá nhân</span>
          </h2>
          <span className="rounded-full border border-[var(--color-dusty)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-xs font-semibold text-[var(--ink-primary)]">
            Ôn tập trọng tâm
          </span>
        </div>
        <p className="mt-3 max-w-[66ch] text-sm text-[var(--ink-secondary)]">
          Tự động tổng hợp các câu làm sai sau khi giảng viên công bố đáp án để bạn
          luyện lại có trọng tâm trước mỗi kỳ kiểm tra.
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-dusty)]/60 pt-3">
          <Link
            href="/student/mistakes"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[10px] bg-[var(--color-slate)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)]"
          >
            <span>Mở Sổ lỗi sai để ôn lại</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <span className="rounded-full border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)]">
            {profile.email}
          </span>
        </div>
      </section>
    </div>
  );
}
