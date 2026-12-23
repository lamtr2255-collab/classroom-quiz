import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  ArrowRight,
  BarChart3,
  Database,
  FileSpreadsheet,
  Layers,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { getCurrentProfile } from '@/modules/auth';

export const dynamic = 'force-dynamic';

export default async function TeacherDashboardPage() {
  const profile = await getCurrentProfile();

  if (!profile) {
    redirect('/login?next=/teacher');
  }

  return (
    <div className="space-y-6">
      <section className="ds-card p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-sage)] bg-[var(--color-mint)] px-3 py-1 text-xs font-semibold text-[var(--ink-primary)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--state-correct)]" aria-hidden="true" />
              Giảng viên đã xác thực
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
              Xin chào, {profile.fullName}
            </h1>
            <p className="mt-1.5 max-w-[64ch] text-sm text-[var(--ink-secondary)]">
              Quản lý kho câu hỏi 4 dạng chuẩn hóa, xây dựng lớp học bằng mã QR và
              theo dõi tiến độ làm bài của học viên tại một nơi duy nhất.
            </p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
            <Link
              href="/teacher/questions"
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[10px] bg-[var(--color-slate)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)] sm:flex-initial"
            >
              <Database className="h-4 w-4" aria-hidden="true" />
              <span>Mở Kho câu hỏi</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/teacher/classes"
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[10px] bg-[var(--color-sky)] px-4 py-2.5 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--accent-sky-dark)] sm:flex-initial"
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              <span>Quản lý lớp học</span>
            </Link>
          </div>
        </div>
      </section>

      <section
        aria-label="Các phân hệ Teacher Studio"
        className="grid gap-4 sm:grid-cols-2"
      >
        <div className="ds-card-interactive flex flex-col justify-between p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2.5 text-base font-semibold text-[var(--ink-primary)]">
                <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--color-mint)] text-[var(--ink-primary)]">
                  <Layers className="h-4 w-4" aria-hidden="true" />
                </span>
                Kho câu hỏi 4 dạng
              </span>
              <span className="rounded-full border border-[var(--color-sage)] bg-[var(--color-mint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--state-correct)]">
                Sẵn sàng
              </span>
            </div>
            <p className="mt-3 text-sm text-[var(--ink-secondary)]">
              Tạo, lọc và tái sử dụng Trắc nghiệm 4 đáp án, Đúng/Sai, Điền từ tiếng
              Việt và Flashcard ghi nhớ.
            </p>
          </div>
          <div className="mt-4 border-t border-[var(--border-line)] pt-3">
            <Link
              href="/teacher/questions"
              className="inline-flex min-h-[42px] items-center gap-1.5 text-sm font-semibold text-[var(--color-slate)] hover:text-[var(--ink-primary)]"
            >
              <span>Đi tới Kho câu hỏi</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="ds-card-interactive flex flex-col justify-between p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2.5 text-base font-semibold text-[var(--ink-primary)]">
                <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--color-sky)]/45 text-[var(--ink-primary)]">
                  <Users className="h-4 w-4" aria-hidden="true" />
                </span>
                Lớp học &amp; Giao bài Snapshot
              </span>
              <span className="rounded-full border border-[var(--color-sage)] bg-[var(--color-mint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--state-correct)]">
                Sẵn sàng
              </span>
            </div>
            <p className="mt-3 text-sm text-[var(--ink-secondary)]">
              Tạo lớp học với mã 6 ký tự + mã QR, giao bài luyện tập, kiểm tra giới
              hạn giờ và bộ Flashcard.
            </p>
          </div>
          <div className="mt-4 border-t border-[var(--border-line)] pt-3">
            <Link
              href="/teacher/classes"
              className="inline-flex min-h-[42px] items-center gap-1.5 text-sm font-semibold text-[var(--color-slate)] hover:text-[var(--ink-primary)]"
            >
              <span>Quản lý lớp &amp; giao bài</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="ds-card-interactive flex flex-col justify-between p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2.5 text-base font-semibold text-[var(--ink-primary)]">
                <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--color-peach)] text-[var(--ink-primary)]">
                  <BarChart3 className="h-4 w-4" aria-hidden="true" />
                </span>
                Ma trận tiến độ &amp; Phân tích câu sai
              </span>
              <span className="rounded-full border border-[var(--color-sage)] bg-[var(--color-mint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--state-correct)]">
                Sẵn sàng
              </span>
            </div>
            <p className="mt-3 text-sm text-[var(--ink-secondary)]">
              Quét nhanh tình trạng nộp bài của 100 học viên, xem tỷ lệ đúng từng câu
              và các từ điền sai phổ biến.
            </p>
          </div>
          <div className="mt-4 border-t border-[var(--border-line)] pt-3">
            <Link
              href="/teacher/classes"
              className="inline-flex min-h-[42px] items-center gap-1.5 text-sm font-semibold text-[var(--color-slate)] hover:text-[var(--ink-primary)]"
            >
              <span>Chọn lớp để xem Ma trận tiến độ</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="ds-card-interactive flex flex-col justify-between p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2.5 text-base font-semibold text-[var(--ink-primary)]">
                <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--color-dusty)]/50 text-[var(--ink-primary)]">
                  <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                </span>
                Xuất báo cáo Excel &amp; PDF
              </span>
              <span className="rounded-full border border-[var(--color-sage)] bg-[var(--color-mint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--state-correct)]">
                Sẵn sàng
              </span>
            </div>
            <p className="mt-3 text-sm text-[var(--ink-secondary)]">
              Xuất bảng điểm nhiều sheet (.xlsx) và phiếu báo cáo PDF nhúng font tiếng
              Việt Unicode chuẩn in ấn.
            </p>
          </div>
          <div className="mt-4 border-t border-[var(--border-line)] pt-3">
            <Link
              href="/teacher/classes"
              className="inline-flex min-h-[42px] items-center gap-1.5 text-sm font-semibold text-[var(--color-slate)] hover:text-[var(--ink-primary)]"
            >
              <span>Chọn lớp để xuất Excel / PDF</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section className="ds-info-card p-5">
        <h2 className="text-base font-semibold text-[var(--ink-primary)]">
          Thông tin phiên làm việc
        </h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
          <div className="rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2.5">
            <dt className="text-xs font-medium text-[var(--ink-muted)]">Họ và tên</dt>
            <dd className="mt-0.5 font-semibold text-[var(--ink-primary)]">
              {profile.fullName}
            </dd>
          </div>
          <div className="rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2.5">
            <dt className="text-xs font-medium text-[var(--ink-muted)]">Email đăng nhập</dt>
            <dd className="mt-0.5 truncate font-semibold text-[var(--ink-primary)]">
              {profile.email}
            </dd>
          </div>
          <div className="rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2.5">
            <dt className="text-xs font-medium text-[var(--ink-muted)]">Quyền truy cập</dt>
            <dd className="mt-0.5 font-semibold text-[var(--state-correct)]">
              Teacher Studio
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
