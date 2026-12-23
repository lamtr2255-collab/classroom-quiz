import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  ArrowRight,
  BarChart3,
  BookMarked,
  ClipboardCheck,
  Clock,
  QrCode,
} from 'lucide-react';
import { getCurrentProfile } from '@/modules/auth';
import { listStudentClasses, type StudentEnrolledClass } from '@/modules/classes';

export const dynamic = 'force-dynamic';

const MODE_LABELS: Record<string, string> = {
  practice: 'Luyện tập',
  exam: 'Kiểm tra',
  flashcard_deck: 'Flashcard',
  mixed: 'Tổng hợp',
};

export default async function StudentHomePage() {
  const profile = await getCurrentProfile();

  if (!profile) {
    redirect('/login?next=/student');
  }

  let enrolledClasses: StudentEnrolledClass[] = [];
  try {
    enrolledClasses = await listStudentClasses(profile.id);
  } catch {
    // Graceful fallback
  }

  const openAssignments = enrolledClasses.flatMap((cls) =>
    cls.assignments
      .filter((a) => a.isPublished)
      .map((assignment) => ({
        ...assignment,
        className: cls.name,
        classSubject: cls.subject,
      }))
  );

  return (
    <div className="space-y-5">
      {/* Screen 08 Compact Student Greeting Card */}
      <section className="ds-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex items-center gap-3.5">
          <div className="relative h-13 w-13 shrink-0 overflow-hidden rounded-full border-2 border-[var(--accent-cobalt)]/35 bg-[var(--bg-subtle)] shadow-xs sm:h-14 sm:w-14">
            <Image
              src="/images/avatar-student-3d.webp"
              alt={profile.fullName}
              fill
              sizes="56px"
              className="object-cover object-top"
            />
          </div>
          <div>
            <p className="text-xs font-semibold text-[var(--ink-muted)]">
              Xin chào học viên,
            </p>
            <h1 className="text-xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-2xl">
              {profile.fullName}
            </h1>
            <p className="text-xs text-[var(--ink-secondary)]">
              {profile.studentCode ? `MSV: ${profile.studentCode} · ` : ''}
              {profile.email}
            </p>
          </div>
        </div>

        <span className="rounded-full border border-[var(--state-correct)]/30 bg-[var(--state-correct-soft)] px-3 py-1 text-xs font-semibold text-[var(--state-correct)] tabular-nums">
          {enrolledClasses.length} lớp đã tham gia
        </span>
      </section>

      {/* Screen 08 3-Column Quick Action Icon Row */}
      <section
        aria-label="Lối tắt nhanh Học viên"
        className="grid grid-cols-3 gap-3 sm:gap-4"
      >
        <Link
          href="/student/join"
          className="ds-card-interactive flex flex-col items-center justify-center p-4 text-center sm:p-5"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
            <QrCode className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="mt-2.5 text-xs font-bold text-[var(--ink-primary)] sm:text-sm">
            Vào lớp
          </span>
        </Link>

        <Link
          href="/student/progress"
          className="ds-card-interactive flex flex-col items-center justify-center p-4 text-center sm:p-5"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--state-correct-soft)] text-[var(--state-correct)]">
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="mt-2.5 text-xs font-bold text-[var(--ink-primary)] sm:text-sm">
            Tiến độ cá nhân
          </span>
        </Link>

        <Link
          href="/student/mistakes"
          className="ds-card-interactive flex flex-col items-center justify-center p-4 text-center sm:p-5"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--color-peach)] text-[var(--state-warn)]">
            <BookMarked className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="mt-2.5 text-xs font-bold text-[var(--ink-primary)] sm:text-sm">
            Sổ lỗi sai
          </span>
        </Link>
      </section>

      {/* Screen 08 Open Assignments List */}
      <section className="ds-card p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[var(--ink-primary)]">
            Bài giao đang mở
          </h2>
          <Link
            href="/student/join"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-cobalt)] hover:underline"
          >
            <span>Danh sách lớp</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {openAssignments.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] p-6 text-center">
            <p className="text-sm font-medium text-[var(--ink-secondary)]">
              Hiện chưa có bài giao đang mở trong các lớp của bạn.
            </p>
            <Link
              href="/student/join"
              className="mt-3 inline-flex min-h-[42px] items-center gap-1.5 rounded-[10px] bg-[var(--color-slate)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-cobalt-dark)]"
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              <span>Nhập mã lớp để tham gia</span>
            </Link>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {openAssignments.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-line)] bg-[var(--bg-subtle)]/70 p-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[var(--accent-cobalt-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-cobalt)]">
                      {MODE_LABELS[item.mode] ?? item.mode}
                    </span>
                    <span className="text-xs font-medium text-[var(--ink-muted)]">
                      {item.className}
                    </span>
                  </div>
                  <h3 className="mt-1 font-bold text-[var(--ink-primary)]">
                    {item.title}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--ink-secondary)] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.itemCount} câu
                    </span>
                    {item.timeLimitMin && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        {item.timeLimitMin} phút
                      </span>
                    )}
                  </div>
                </div>
                <Link
                  href={`/student/assignments/${item.id}`}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[10px] bg-[var(--color-slate)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-cobalt-dark)]"
                >
                  <span>Vào làm bài</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
