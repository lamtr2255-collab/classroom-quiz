'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  GraduationCap,
  Layers,
  Loader2,
  QrCode,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  ClassAssignmentMode,
  ClassSummary,
  StudentEnrolledClass,
} from '@/modules/classes';

export interface StudentJoinClassClientProps {
  initialClasses: StudentEnrolledClass[];
  initialJoinCode: string;
  studentName: string;
}

const MODE_META: Record<
  ClassAssignmentMode,
  { label: string; cta: string; badgeClass: string }
> = {
  practice: {
    label: 'Luyện tập',
    cta: 'Vào luyện tập',
    badgeClass:
      'border-[var(--accent-cobalt)]/30 bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt-dark)]',
  },
  exam: {
    label: 'Đề kiểm tra',
    cta: 'Vào làm bài thi',
    badgeClass:
      'border-[var(--state-wrong)]/30 bg-[var(--state-wrong-soft)] text-[var(--state-wrong)]',
  },
  flashcard_deck: {
    label: 'Bộ Flashcard',
    cta: 'Học Flashcard',
    badgeClass:
      'border-[var(--state-warn)]/30 bg-[var(--state-warn-soft)] text-[var(--state-warn)]',
  },
  mixed: {
    label: 'Hỗn hợp',
    cta: 'Vào làm bài',
    badgeClass:
      'border-[var(--state-correct)]/30 bg-[var(--state-correct-soft)] text-[var(--state-correct)]',
  },
};

function formatDateTimeVi(iso: string | null): string {
  if (!iso) return 'Không giới hạn';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function sanitizeCodeInput(raw: string): string {
  return raw
    .replace(/\s+/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export function StudentJoinClassClient({
  initialClasses,
  initialJoinCode,
  studentName,
}: StudentJoinClassClientProps) {
  const [enrolledClasses, setEnrolledClasses] =
    useState<StudentEnrolledClass[]>(initialClasses);
  const [joinCode, setJoinCode] = useState(sanitizeCodeInput(initialJoinCode));
  const [isJoining, setIsJoining] = useState(false);
  const [highlightedClassId, setHighlightedClassId] = useState<string | null>(
    null
  );
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const hasPrefilledQrCode = initialJoinCode.trim().length > 0;

  async function refreshEnrolledClasses() {
    const res = await fetch('/api/classes', { cache: 'no-store' });
    if (!res.ok) return;
    const data = (await res.json()) as {
      role?: string;
      classes?: StudentEnrolledClass[];
    };
    if (data.role === 'student' && Array.isArray(data.classes)) {
      setEnrolledClasses(data.classes);
    }
  }

  async function handleJoinSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBanner(null);

    const normalized = sanitizeCodeInput(joinCode);
    if (normalized.length !== 6) {
      setBanner({
        type: 'error',
        message: 'Vui lòng nhập đủ 6 ký tự mã lớp do Giảng viên cung cấp.',
      });
      return;
    }

    setIsJoining(true);
    try {
      const response = await fetch('/api/classes/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ joinCode: normalized }),
      });

      const payload = (await response.json()) as {
        classInfo?: ClassSummary;
        alreadyMember?: boolean;
        error?: string;
      };

      if (!response.ok || !payload.classInfo) {
        setBanner({
          type: 'error',
          message:
            payload.error ??
            'Không thể tham gia lớp học. Vui lòng kiểm tra lại mã lớp.',
        });
        return;
      }

      const joinedClass = payload.classInfo;
      setHighlightedClassId(joinedClass.id);
      setJoinCode('');
      await refreshEnrolledClasses();

      setBanner({
        type: 'success',
        message: payload.alreadyMember
          ? `Bạn đã là thành viên của lớp "${joinedClass.name}". Danh sách bài giao ở ngay bên dưới.`
          : `Tham gia thành công lớp "${joinedClass.name}"! Bạn có thể bắt đầu làm các bài tập đã phát hành.`,
      });
    } catch {
      setBanner({
        type: 'error',
        message: 'Lỗi kết nối mạng. Vui lòng thử lại.',
      });
    } finally {
      setIsJoining(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Join Class Card (Mobile-First) */}
      <section className="rounded-[4px] border border-[var(--border-line)] border-t-[3px] border-t-[var(--accent-cobalt)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--accent-cobalt-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-cobalt-dark)]">
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              Tham gia lớp bằng Mã / QR
            </span>
            <h1 className="mt-2 font-serif text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
              Vào lớp học của bạn
            </h1>
            <p className="mt-1 max-w-[66ch] text-sm text-[var(--ink-secondary)]">
              Xin chào{' '}
              <strong className="text-[var(--ink-primary)]">{studentName}</strong>.
              Nhập mã lớp 6 ký tự trên bảng hoặc quét mã QR để nhận danh sách bài
              tập và bộ thẻ Flashcard.
            </p>
          </div>
        </div>

        {hasPrefilledQrCode && joinCode.length > 0 && !banner && (
          <div className="mt-4 flex items-start gap-2 rounded-[6px] border border-[var(--accent-cobalt)]/30 bg-[var(--accent-cobalt-soft)] px-3.5 py-2.5 text-xs text-[var(--accent-cobalt-dark)]">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Mã lớp <strong>{joinCode}</strong> đã được điền sẵn từ mã QR. Nhấn{' '}
              <strong>Tham gia lớp</strong> bên dưới để xác nhận ghi danh.
            </span>
          </div>
        )}

        <form onSubmit={handleJoinSubmit} className="mt-5">
          <label
            htmlFor="student-join-code-input"
            className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]"
          >
            Mã lớp học (6 ký tự, không phân biệt hoa thường)
          </label>

          <div className="mt-2 flex flex-col gap-3 sm:flex-row">
            <input
              id="student-join-code-input"
              type="text"
              inputMode="text"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={6}
              value={joinCode}
              onChange={(e) => setJoinCode(sanitizeCodeInput(e.target.value))}
              placeholder="VD: K7M4P9"
              className="min-h-[52px] flex-1 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 text-center font-mono text-2xl font-bold tracking-[0.28em] text-[var(--ink-primary)] uppercase tabular-nums placeholder:tracking-normal placeholder:text-base placeholder:font-normal placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:bg-[var(--bg-surface)]"
            />
            <button
              type="submit"
              disabled={isJoining || joinCode.length !== 6}
              className="inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-[6px] bg-[var(--accent-cobalt)] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isJoining ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <GraduationCap className="h-5 w-5" aria-hidden="true" />
              )}
              <span>Tham gia lớp</span>
            </button>
          </div>
        </form>

        {banner && (
          <div
            role={banner.type === 'error' ? 'alert' : 'status'}
            className={`mt-4 flex items-start justify-between gap-3 rounded-[6px] border px-4 py-3 text-sm ${
              banner.type === 'success'
                ? 'border-[var(--state-correct)]/30 bg-[var(--state-correct-soft)] text-[var(--state-correct)]'
                : 'border-[var(--state-wrong)]/30 bg-[var(--state-wrong-soft)] text-[var(--state-wrong)]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {banner.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{banner.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="Đóng thông báo"
              className="shrink-0 cursor-pointer rounded p-1 hover:bg-black/5"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </section>

      {/* Enrolled Classes & Published Assignments */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-xl font-bold text-[var(--ink-primary)]">
            Lớp học đã tham gia ({enrolledClasses.length})
          </h2>
        </div>

        {enrolledClasses.length === 0 ? (
          <div className="rounded-[4px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center">
            <BookOpen
              className="mx-auto h-9 w-9 text-[var(--ink-muted)]"
              aria-hidden="true"
            />
            <h3 className="mt-3 font-serif text-base font-bold text-[var(--ink-primary)]">
              Bạn chưa tham gia lớp học nào
            </h3>
            <p className="mx-auto mt-1 max-w-md text-sm text-[var(--ink-secondary)]">
              Nhập mã lớp 6 ký tự từ Giảng viên ở ô phía trên để bắt đầu nhận bài
              luyện tập và kiểm tra.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {enrolledClasses.map((cls) => {
              const isHighlighted = highlightedClassId === cls.id;
              return (
                <article
                  key={cls.id}
                  className={`rounded-[4px] border bg-[var(--bg-surface)] p-5 transition-colors ${
                    isHighlighted
                      ? 'border-[var(--state-correct)] ring-2 ring-[var(--state-correct)]/20'
                      : 'border-[var(--border-line)]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-line)] pb-3.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {cls.subject && (
                          <span className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--accent-cobalt-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--accent-cobalt-dark)]">
                            <BookOpen className="h-3 w-3" aria-hidden="true" />
                            {cls.subject}
                          </span>
                        )}
                        <span className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--ink-secondary)] tabular-nums">
                          Mã: {cls.joinCode}
                        </span>
                      </div>
                      <h3 className="mt-1.5 font-serif text-lg font-bold text-[var(--ink-primary)]">
                        {cls.name}
                      </h3>
                    </div>

                    <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                      {cls.assignments.length} bài đã phát hành
                    </span>
                  </div>

                  {/* Published Assignments List */}
                  {cls.assignments.length === 0 ? (
                    <p className="mt-3 rounded-[6px] border border-dashed border-[var(--border-line)] bg-[var(--bg-subtle)] px-4 py-3 text-xs text-[var(--ink-secondary)]">
                      Giảng viên chưa phát hành bài tập nào trong lớp này.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2.5">
                      {cls.assignments.map((assignment) => {
                        const modeMeta = MODE_META[assignment.mode];
                        return (
                          <li
                            key={assignment.id}
                            className="flex flex-col gap-3 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-4 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`rounded-[4px] border px-2 py-0.5 text-xs font-semibold ${modeMeta.badgeClass}`}
                                >
                                  {modeMeta.label}
                                </span>
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ink-secondary)] tabular-nums">
                                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                                  {assignment.itemCount} câu
                                </span>
                              </div>

                              <p className="mt-1.5 font-serif text-base font-bold text-[var(--ink-primary)]">
                                {assignment.title}
                              </p>

                              {assignment.description && (
                                <p className="mt-0.5 line-clamp-2 max-w-[66ch] text-xs text-[var(--ink-secondary)]">
                                  {assignment.description}
                                </p>
                              )}

                              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--ink-muted)] tabular-nums">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                  {assignment.timeLimitMin
                                    ? `${assignment.timeLimitMin} phút`
                                    : 'Không giới hạn giờ'}
                                </span>
                                {assignment.maxAttempts && (
                                  <span>Tối đa {assignment.maxAttempts} lượt</span>
                                )}
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                                  Hạn: {formatDateTimeVi(assignment.dueAt)}
                                </span>
                              </div>
                            </div>

                            <Link
                              href={`/student/assignments/${assignment.id}`}
                              className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-1.5 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)] sm:w-auto"
                            >
                              <span>{modeMeta.cta}</span>
                              <ArrowRight className="h-4 w-4" aria-hidden="true" />
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
