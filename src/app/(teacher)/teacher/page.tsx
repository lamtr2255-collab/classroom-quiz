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
      <section className="rounded-[4px] border border-[var(--border-line)] border-t-[3px] border-t-[var(--ink-primary)] bg-[var(--bg-surface)] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--accent-cobalt-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-cobalt)]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Giảng viên đã xác thực
            </span>
            <h1 className="mt-2 font-serif text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
              Xin chào, {profile.fullName}
            </h1>
            <p className="mt-1 max-w-[66ch] text-sm text-[var(--ink-secondary)]">
              Quản lý kho câu hỏi 4 dạng chuẩn hóa, xây dựng lớp học bằng mã QR và
              theo dõi tiến độ làm bài của học viên tại một nơi duy nhất.
            </p>
          </div>
          <Link
            href="/teacher/questions"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)]"
          >
            <Database className="h-4 w-4" aria-hidden="true" />
            <span>Mở Kho câu hỏi</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section
        aria-label="Các phân hệ Teacher Studio"
        className="grid gap-4 sm:grid-cols-2"
      >
        <div className="flex flex-col justify-between rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-cobalt)]">
                <Layers className="h-4 w-4" aria-hidden="true" />
                Kho câu hỏi 4 dạng
              </span>
              <span className="rounded-[4px] border border-[var(--state-correct)] bg-[var(--state-correct-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--state-correct)]">
                Sẵn sàng
              </span>
            </div>
            <p className="mt-2 text-sm text-[var(--ink-secondary)]">
              Tạo, lọc và tái sử dụng Trắc nghiệm 4 đáp án, Đúng/Sai, Điền từ tiếng
              Việt và Flashcard ghi nhớ.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-[var(--border-line)]">
            <Link
              href="/teacher/questions"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt-dark)]"
            >
              <span>Đi tới Kho câu hỏi</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
                <Users className="h-4 w-4 text-[var(--accent-cobalt)]" aria-hidden="true" />
                Lớp học &amp; Giao bài Snapshot
              </span>
              <span className="rounded-[4px] border border-[var(--state-correct)] bg-[var(--state-correct-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--state-correct)]">
                Sẵn sàng
              </span>
            </div>
            <p className="mt-2 text-sm text-[var(--ink-secondary)]">
              Tạo lớp học với mã 6 ký tự + mã QR, giao bài luyện tập, kiểm tra giới
              hạn giờ và bộ Flashcard.
            </p>
          </div>
          <div className="mt-4 border-t border-[var(--border-line)] pt-3">
            <Link
              href="/teacher/classes"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt-dark)]"
            >
              <span>Quản lý lớp &amp; giao bài</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
                <BarChart3 className="h-4 w-4 text-[var(--accent-cobalt)]" aria-hidden="true" />
                Ma trận tiến độ &amp; Phân tích câu sai
              </span>
              <span className="rounded-[4px] border border-[var(--state-correct)] bg-[var(--state-correct-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--state-correct)]">
                Sẵn sàng
              </span>
            </div>
            <p className="mt-2 text-sm text-[var(--ink-secondary)]">
              Quét nhanh tình trạng nộp bài của 100 học viên, xem tỷ lệ đúng từng câu
              và các từ điền sai phổ biến.
            </p>
          </div>
          <div className="mt-4 border-t border-[var(--border-line)] pt-3">
            <Link
              href="/teacher/classes"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt-dark)]"
            >
              <span>Chọn lớp để xem Ma trận tiến độ</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
                <FileSpreadsheet
                  className="h-4 w-4 text-[var(--accent-cobalt)]"
                  aria-hidden="true"
                />
                Xuất báo cáo Excel &amp; PDF
              </span>
              <span className="rounded-[4px] border border-[var(--state-correct)] bg-[var(--state-correct-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--state-correct)]">
                Sẵn sàng
              </span>
            </div>
            <p className="mt-2 text-sm text-[var(--ink-secondary)]">
              Xuất bảng điểm nhiều sheet (.xlsx) và phiếu báo cáo PDF nhúng font tiếng
              Việt Unicode chuẩn in ấn.
            </p>
          </div>
          <div className="mt-4 border-t border-[var(--border-line)] pt-3">
            <Link
              href="/teacher/classes"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt-dark)]"
            >
              <span>Chọn lớp để xuất Excel / PDF</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-5">
        <h2 className="font-serif text-base font-bold text-[var(--ink-primary)]">
          Thông tin phiên làm việc
        </h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
          <div className="rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-3.5 py-2.5">
            <dt className="text-xs text-[var(--ink-muted)]">Họ và tên</dt>
            <dd className="mt-0.5 font-semibold text-[var(--ink-primary)]">
              {profile.fullName}
            </dd>
          </div>
          <div className="rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-3.5 py-2.5">
            <dt className="text-xs text-[var(--ink-muted)]">Email đăng nhập</dt>
            <dd className="mt-0.5 truncate font-semibold text-[var(--ink-primary)]">
              {profile.email}
            </dd>
          </div>
          <div className="rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-3.5 py-2.5">
            <dt className="text-xs text-[var(--ink-muted)]">Quyền truy cập</dt>
            <dd className="mt-0.5 font-semibold text-[var(--state-correct)]">
              Teacher Studio
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
