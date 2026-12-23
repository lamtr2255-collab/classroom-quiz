import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  ArrowRight,
  BarChart3,
  ClipboardList,
  Database,
  FileSpreadsheet,
  Layers,
  Plus,
  Users,
} from 'lucide-react';
import { getCurrentProfile } from '@/modules/auth';
import { listQuestions } from '@/modules/question-bank';
import { listTeacherClasses, type TeacherClassSummary } from '@/modules/classes';

export const dynamic = 'force-dynamic';

export default async function TeacherDashboardPage() {
  const profile = await getCurrentProfile();

  if (!profile) {
    redirect('/login?next=/teacher');
  }

  let totalQuestions = 0;
  let mcqCount = 0;
  let tfCount = 0;
  let fillCount = 0;
  let flashcardCount = 0;
  let classes: TeacherClassSummary[] = [];

  try {
    const [questionResult, teacherClasses] = await Promise.all([
      listQuestions(profile.id, {}),
      listTeacherClasses(profile.id),
    ]);
    totalQuestions = questionResult.counts.total;
    mcqCount = questionResult.counts.mcq;
    tfCount = questionResult.counts.true_false;
    fillCount = questionResult.counts.fill_blank;
    flashcardCount = questionResult.counts.flashcard;
    classes = teacherClasses;
  } catch {
    // Graceful fallback if DB is temporarily unavailable
  }

  const activeClasses = classes.filter((c) => !c.isArchived);
  const totalAssignments = classes.reduce((sum, c) => sum + c.assignmentCount, 0);
  const totalStudents = classes.reduce((sum, c) => sum + c.activeMemberCount, 0);
  const recentClasses = activeClasses.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Screen 03 Top Welcome Header */}
      <section className="ds-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="flex items-center gap-3.5">
          <div className="relative h-13 w-13 shrink-0 overflow-hidden rounded-full border-2 border-[var(--accent-cobalt)]/35 bg-[var(--bg-subtle)] shadow-xs sm:h-14 sm:w-14">
            <Image
              src="/images/avatar-teacher-3d.webp"
              alt={profile.fullName}
              fill
              sizes="56px"
              className="object-cover object-top"
            />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
              Xin chào, {profile.fullName}!
            </h1>
            <p className="mt-0.5 text-sm text-[var(--ink-secondary)]">
              Chúc bạn một ngày làm việc hiệu quả tại Teacher Studio.
            </p>
          </div>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
          <Link
            href="/teacher/questions"
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[10px] bg-[var(--color-slate)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--accent-cobalt-dark)] sm:flex-initial"
          >
            <Database className="h-4 w-4" aria-hidden="true" />
            <span>Mở Kho câu hỏi</span>
          </Link>
          <Link
            href="/teacher/classes"
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[10px] bg-[var(--color-sky)] px-4 py-2.5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--accent-sky-dark)] sm:flex-initial"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Quản lý lớp</span>
          </Link>
        </div>
      </section>

      {/* Screen 03 4-Column Live KPI Row */}
      <section
        aria-label="Chỉ số tổng quan Giảng viên"
        className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4"
      >
        <div className="ds-card p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--ink-secondary)]">
              Tổng câu hỏi
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-[var(--ink-primary)] tabular-nums sm:text-3xl">
            {totalQuestions}
          </p>
          <p className="mt-1 text-[11px] font-medium text-[var(--ink-muted)] tabular-nums">
            TN: {mcqCount} · Đ/S: {tfCount} · ĐT: {fillCount} · Thẻ: {flashcardCount}
          </p>
        </div>

        <div className="ds-card p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--ink-secondary)]">
              Lớp học
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--state-correct-soft)] text-[var(--state-correct)]">
              <Users className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-[var(--ink-primary)] tabular-nums sm:text-3xl">
            {activeClasses.length}
          </p>
          <p className="mt-1 text-[11px] font-medium text-[var(--ink-muted)] tabular-nums">
            Đang hoạt động ({classes.length} tổng)
          </p>
        </div>

        <div className="ds-card p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--ink-secondary)]">
              Bài giao
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-peach)] text-[var(--state-warn)]">
              <ClipboardList className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-[var(--ink-primary)] tabular-nums sm:text-3xl">
            {totalAssignments}
          </p>
          <p className="mt-1 text-[11px] font-medium text-[var(--ink-muted)]">
            Luyện tập, Đề thi &amp; Flashcard
          </p>
        </div>

        <div className="ds-card p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--ink-secondary)]">
              Học viên
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-sky)]/30 text-[var(--ink-primary)]">
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-[var(--ink-primary)] tabular-nums sm:text-3xl">
            {totalStudents}
          </p>
          <p className="mt-1 text-[11px] font-medium text-[var(--ink-muted)]">
            Lượt ghi danh đang học
          </p>
        </div>
      </section>

      {/* Screen 03 Recent Classes Table + Quick Modules */}
      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <section className="ds-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-line)] px-5 py-4">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">
              Lớp học gần đây
            </h2>
            <Link
              href="/teacher/classes"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-cobalt)] hover:underline"
            >
              <span>Xem tất cả</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {recentClasses.length === 0 ? (
            <div className="p-6 text-center">
              <p className="text-sm text-[var(--ink-secondary)]">
                Chưa có lớp học nào. Tạo lớp đầu tiên để nhận mã mời 6 ký tự và mã QR.
              </p>
              <Link
                href="/teacher/classes"
                className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] bg-[var(--color-slate)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-cobalt-dark)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tạo lớp học mới</span>
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--border-line)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--ink-secondary)]">
                  <tr>
                    <th className="px-4 py-2.5">Tên lớp</th>
                    <th className="px-4 py-2.5">Mã lớp</th>
                    <th className="px-4 py-2.5 text-right">Học viên</th>
                    <th className="px-4 py-2.5 text-right">Bài giao</th>
                    <th className="px-4 py-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-line)]">
                  {recentClasses.map((cls) => (
                    <tr key={cls.id} className="hover:bg-[var(--bg-subtle)]/60">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[var(--ink-primary)]">
                          {cls.name}
                        </p>
                        {cls.subject && (
                          <p className="text-xs text-[var(--ink-muted)]">
                            {cls.subject}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="tabular-nums rounded-md border border-[var(--border-line)] bg-[var(--bg-subtle)] px-2 py-0.5 text-xs font-bold text-[var(--ink-primary)]">
                          {cls.joinCode}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-[var(--ink-primary)]">
                        {cls.activeMemberCount}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-[var(--ink-primary)]">
                        {cls.assignmentCount}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link
                            href={`/teacher/classes/${cls.id}`}
                            className="text-xs font-semibold text-[var(--accent-cobalt)] hover:underline"
                          >
                            Mở lớp
                          </Link>
                          <Link
                            href={`/teacher/classes/${cls.id}/progress`}
                            className="text-xs font-semibold text-[var(--state-correct)] hover:underline"
                          >
                            Tiến độ
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right Quick Modules Column */}
        <div className="space-y-4">
          <div className="ds-card-interactive p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
                <Database className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-base font-bold text-[var(--ink-primary)]">
                Kho câu hỏi 4 dạng
              </h2>
            </div>
            <p className="mt-2 text-sm text-[var(--ink-secondary)]">
              Soạn mới, nhập hàng loạt JSON/CSV/Text và tái sử dụng cho nhiều lớp học.
            </p>
            <Link
              href="/teacher/questions"
              className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-cobalt)] hover:underline"
            >
              <span>Đi tới Kho câu hỏi</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="ds-info-card p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--bg-surface)] text-[var(--state-warn)]">
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-base font-bold text-[var(--ink-primary)]">
                Ma trận tiến độ &amp; Excel/PDF
              </h2>
            </div>
            <p className="mt-2 text-sm text-[var(--ink-secondary)]">
              Xem bảng điểm cả lớp, phân tích câu sai nhiều nhất và xuất báo cáo chuẩn
              tiếng Việt Unicode.
            </p>
            <Link
              href="/teacher/classes"
              className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ink-primary)] hover:underline"
            >
              <span>Chọn lớp để xem báo cáo</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
