'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  BookMarked,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  GraduationCap,
  Layers,
  Loader2,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import type { AssignmentMode } from '@/modules/attempts';
import type {
  StudentProgressOverviewDTO,
  TopicMasteryDTO,
} from '@/modules/student-progress';

export interface StudentProgressClientProps {
  initialData: StudentProgressOverviewDTO;
  studentName: string;
}

const MODE_BADGE_MAP: Readonly<
  Record<AssignmentMode, { label: string; className: string }>
> = {
  practice: {
    label: 'Luyện tập',
    className:
      'border-[var(--accent-cobalt)]/30 bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt-dark)]',
  },
  exam: {
    label: 'Đề kiểm tra',
    className:
      'border-[var(--state-wrong)]/30 bg-[var(--state-wrong-soft)] text-[var(--state-wrong)]',
  },
  flashcard_deck: {
    label: 'Bộ Flashcard',
    className:
      'border-[var(--state-warn)]/30 bg-[var(--state-warn-soft)] text-[var(--state-warn)]',
  },
  mixed: {
    label: 'Hỗn hợp',
    className:
      'border-[var(--state-correct)]/30 bg-[var(--state-correct-soft)] text-[var(--state-correct)]',
  },
};

function formatDateTimeVi(iso: string | null): string {
  if (!iso) return 'Không giới hạn';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function formatDurationCompact(totalSec: number): string {
  const safeSec = Math.max(0, Math.floor(totalSec));
  const hours = Math.floor(safeSec / 3600);
  const minutes = Math.floor((safeSec % 3600) / 60);
  const seconds = safeSec % 60;
  if (hours > 0) {
    return `${hours}g ${String(minutes).padStart(2, '0')}p`;
  }
  if (minutes > 0) {
    return `${minutes}p ${String(seconds).padStart(2, '0')}s`;
  }
  return `${seconds}s`;
}

function getScoreBadgeClasses(score10: number | null): string {
  if (score10 === null) {
    return 'border-[var(--border-line)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]';
  }
  if (score10 >= 8) {
    return 'border-[var(--state-correct)]/30 bg-[var(--state-correct-soft)] text-[var(--state-correct)]';
  }
  if (score10 >= 6) {
    return 'border-[var(--state-warn)]/30 bg-[var(--state-warn-soft)] text-[var(--state-warn)]';
  }
  return 'border-[var(--state-wrong)]/30 bg-[var(--state-wrong-soft)] text-[var(--state-wrong)]';
}

function getTopicTone(accuracyPercent: number): {
  barClass: string;
  badgeClass: string;
  label: string;
} {
  if (accuracyPercent < 60) {
    return {
      barClass: 'bg-[var(--state-wrong)]',
      badgeClass:
        'border-[var(--state-wrong)]/30 bg-[var(--state-wrong-soft)] text-[var(--state-wrong)]',
      label: 'Cần ôn gấp',
    };
  }
  if (accuracyPercent < 80) {
    return {
      barClass: 'bg-[var(--state-warn)]',
      badgeClass:
        'border-[var(--state-warn)]/30 bg-[var(--state-warn-soft)] text-[var(--state-warn)]',
      label: 'Cần củng cố',
    };
  }
  return {
    barClass: 'bg-[var(--state-correct)]',
    badgeClass:
      'border-[var(--state-correct)]/30 bg-[var(--state-correct-soft)] text-[var(--state-correct)]',
    label: 'Nắm vững',
  };
}

function getUpcomingActionLabel(item: {
  mode: AssignmentMode;
  isCompleted: boolean;
  hasInProgressAttempt: boolean;
  dueFlashcardCount: number;
}): string {
  if (item.mode === 'flashcard_deck') {
    return 'Ôn Flashcard';
  }
  if (item.hasInProgressAttempt) {
    return 'Tiếp tục làm';
  }
  if (item.isCompleted && item.dueFlashcardCount > 0) {
    return 'Ôn thẻ đến hạn';
  }
  return 'Làm bài ngay';
}

export function StudentProgressClient({
  initialData,
  studentName,
}: StudentProgressClientProps) {
  const [data, setData] = useState<StudentProgressOverviewDTO>(initialData);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const { summary, topicMastery, upcomingAssignments, attemptHistory } = data;

  async function handleRefresh() {
    setIsRefreshing(true);
    setRefreshError(null);
    try {
      const response = await fetch('/api/progress/student', {
        method: 'GET',
        cache: 'no-store',
      });
      const payload = (await response.json()) as
        | StudentProgressOverviewDTO
        | { error?: string };

      if (!response.ok || !('summary' in payload)) {
        setRefreshError(
          'error' in payload && payload.error
            ? payload.error
            : 'Không thể cập nhật dữ liệu tiến độ lúc này.'
        );
        return;
      }

      setData(payload);
    } catch {
      setRefreshError('Lỗi kết nối mạng khi làm mới bảng tiến độ.');
    } finally {
      setIsRefreshing(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header Paper Sheet */}
      <section className="rounded-[4px] border border-[var(--border-line)] border-t-[3px] border-t-[var(--accent-cobalt)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--accent-cobalt-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-cobalt-dark)]">
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hồ sơ tiến độ cá nhân</span>
            </div>
            <h1 className="mt-2 font-serif text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
              Tiến độ học tập của {studentName}
            </h1>
            <p className="mt-1 max-w-[66ch] text-sm text-[var(--ink-secondary)]">
              Tổng hợp tỷ lệ hoàn thành bài tập, điểm trung bình thang 10, mức
              nắm vững từng chủ đề và lịch ôn tập Flashcard SRS.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/student/mistakes"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[6px] border border-[var(--state-warn)]/40 bg-[var(--state-warn-soft)] px-3.5 py-2 text-sm font-semibold text-[var(--state-warn)] transition-colors hover:bg-[var(--state-warn)] hover:text-white"
            >
              <BookMarked className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Sổ lỗi sai</span>
            </Link>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)] disabled:opacity-60"
            >
              {isRefreshing ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        {refreshError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-[6px] border border-[var(--state-wrong)]/30 bg-[var(--state-wrong-soft)] px-3.5 py-2.5 text-sm text-[var(--state-wrong)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{refreshError}</span>
          </div>
        )}
      </section>

      {/* KPI Strip */}
      <section aria-label="Chỉ số tổng quan" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {/* KPI 1: Hoàn thành bài */}
        <article className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--ink-secondary)]">
              Hoàn thành bài
            </span>
            <CheckCircle2
              className="h-4 w-4 text-[var(--accent-cobalt)]"
              aria-hidden="true"
            />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-serif text-3xl font-bold text-[var(--ink-primary)] tabular-nums">
              {summary.completedAssignmentCount}
              <span className="text-base font-normal text-[var(--ink-muted)]">
                /{summary.totalPublishedAssignmentCount}
              </span>
            </p>
            <span className="rounded-[4px] bg-[var(--accent-cobalt-soft)] px-2 py-0.5 text-xs font-bold text-[var(--accent-cobalt-dark)] tabular-nums">
              {summary.completionPercent}%
            </span>
          </div>
          <div
            className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-desk)]"
            role="progressbar"
            aria-valuenow={summary.completionPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Tỷ lệ hoàn thành bài tập"
          >
            <div
              className="h-full rounded-full bg-[var(--accent-cobalt)] transition-all"
              style={{ width: `${summary.completionPercent}%` }}
            />
          </div>
          <p className="mt-2.5 flex items-center gap-1.5 text-xs text-[var(--ink-muted)] tabular-nums">
            <GraduationCap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{summary.enrolledClassCount} lớp học đang tham gia</span>
          </p>
        </article>

        {/* KPI 2: Điểm trung bình */}
        <article className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--ink-secondary)]">
              Điểm trung bình
            </span>
            <Award
              className="h-4 w-4 text-[var(--state-correct)]"
              aria-hidden="true"
            />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-serif text-3xl font-bold text-[var(--ink-primary)] tabular-nums">
              {summary.averageScore10 !== null
                ? summary.averageScore10.toFixed(2)
                : '—'}
              <span className="text-base font-normal text-[var(--ink-muted)]">
                /10
              </span>
            </p>
            <span
              className={`rounded-[4px] border px-2 py-0.5 text-xs font-bold tabular-nums ${getScoreBadgeClasses(summary.averageScore10)}`}
            >
              {summary.averageScore10 === null
                ? 'Chưa có điểm'
                : summary.averageScore10 >= 8
                  ? 'Tốt'
                  : summary.averageScore10 >= 6
                    ? 'Khá'
                    : 'Cần cải thiện'}
            </span>
          </div>
          <p className="mt-3 text-xs text-[var(--ink-secondary)]">
            Tính trung bình điểm cao nhất mỗi bài đã nộp.
          </p>
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[var(--ink-muted)] tabular-nums">
            <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{summary.totalSubmittedAttempts} lượt nộp bài hợp lệ</span>
          </p>
        </article>

        {/* KPI 3: Flashcard SRS */}
        <article className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--ink-secondary)]">
              Flashcard SRS
            </span>
            <Layers
              className="h-4 w-4 text-[var(--state-warn)]"
              aria-hidden="true"
            />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-serif text-3xl font-bold text-[var(--ink-primary)] tabular-nums">
              {summary.flashcardMasteredCount}
              <span className="text-base font-normal text-[var(--ink-muted)]">
                /{summary.flashcardTotalCount}
              </span>
            </p>
            <span className="rounded-[4px] bg-[var(--state-correct-soft)] px-2 py-0.5 text-xs font-bold text-[var(--state-correct)] tabular-nums">
              {summary.flashcardMasteryPercent}% đã thuộc
            </span>
          </div>
          <div
            className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-desk)]"
            role="progressbar"
            aria-valuenow={summary.flashcardMasteryPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Tỷ lệ Flashcard đã thuộc"
          >
            <div
              className="h-full rounded-full bg-[var(--state-correct)] transition-all"
              style={{ width: `${summary.flashcardMasteryPercent}%` }}
            />
          </div>
          <p className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold tabular-nums">
            {summary.flashcardDueCount > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--state-warn-soft)] px-2 py-0.5 text-[var(--state-warn)]">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{summary.flashcardDueCount} thẻ cần ôn hôm nay</span>
              </span>
            ) : (
              <span className="text-[var(--ink-muted)] font-normal">
                {summary.flashcardTotalCount > 0
                  ? 'Không có thẻ nào đến hạn hôm nay'
                  : 'Chưa có bộ thẻ Flashcard nào'}
              </span>
            )}
          </p>
        </article>
      </section>

      {/* Topic Mastery (Weakest First) */}
      <section className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-[var(--ink-primary)]">
              <BookOpen
                className="h-5 w-5 text-[var(--accent-cobalt)]"
                aria-hidden="true"
              />
              <span>Mức nắm vững theo chủ đề</span>
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Sắp xếp từ chủ đề yếu nhất lên trước để bạn ưu tiên ôn tập đúng
              trọng tâm.
            </p>
          </div>
          {topicMastery.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1 text-[var(--state-wrong)]">
                <span className="h-2 w-2 rounded-full bg-[var(--state-wrong)]" />
                &lt;60%
              </span>
              <span className="inline-flex items-center gap-1 text-[var(--state-warn)]">
                <span className="h-2 w-2 rounded-full bg-[var(--state-warn)]" />
                60–79%
              </span>
              <span className="inline-flex items-center gap-1 text-[var(--state-correct)]">
                <span className="h-2 w-2 rounded-full bg-[var(--state-correct)]" />
                ≥80%
              </span>
            </div>
          )}
        </div>

        {topicMastery.length === 0 ? (
          <div className="mt-4 rounded-[6px] border border-dashed border-[var(--border-line)] bg-[var(--bg-subtle)] p-6 text-center">
            <p className="text-sm font-semibold text-[var(--ink-primary)]">
              Chưa có dữ liệu phân tích chủ đề
            </p>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              Hoàn thành và nộp bài luyện tập hoặc đề kiểm tra đầu tiên để xem
              chủ đề mạnh/yếu của bạn.
            </p>
            <Link
              href="/student/join"
              className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)]"
            >
              <span>Xem lớp học của tôi</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {topicMastery.map((item: TopicMasteryDTO) => {
              const tone = getTopicTone(item.accuracyPercent);
              return (
                <li
                  key={item.topic}
                  className="rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                        {item.topic}
                      </p>
                      <p className="text-xs text-[var(--ink-muted)] tabular-nums">
                        Đúng {item.correctCount}/{item.totalAnswered} câu đã trả
                        lời
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-[4px] border px-2 py-0.5 text-[11px] font-semibold ${tone.badgeClass}`}
                      >
                        {tone.label}
                      </span>
                      <span className="min-w-[44px] text-right font-serif text-base font-bold text-[var(--ink-primary)] tabular-nums">
                        {item.accuracyPercent}%
                      </span>
                    </div>
                  </div>
                  <div
                    className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]"
                    role="progressbar"
                    aria-valuenow={item.accuracyPercent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`Độ chính xác chủ đề ${item.topic}`}
                  >
                    <div
                      className={`h-full rounded-full transition-all ${tone.barClass}`}
                      style={{ width: `${item.accuracyPercent}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Upcoming Assignments / Due Flashcards */}
      <section className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-[var(--ink-primary)]">
              <Calendar
                className="h-5 w-5 text-[var(--accent-cobalt)]"
                aria-hidden="true"
              />
              <span>Bài cần làm &amp; Flashcard đến hạn</span>
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Ưu tiên theo hạn nộp gần nhất để không bỏ lỡ bài kiểm tra hay thẻ
              cần ôn tập.
            </p>
          </div>
          <span className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-secondary)] tabular-nums">
            {upcomingAssignments.length} mục cần chú ý
          </span>
        </div>

        {upcomingAssignments.length === 0 ? (
          <div className="mt-4 flex flex-col items-center justify-center rounded-[6px] border border-[var(--state-correct)]/30 bg-[var(--state-correct-soft)] p-6 text-center">
            <CheckCircle2
              className="h-7 w-7 text-[var(--state-correct)]"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-semibold text-[var(--state-correct)]">
              Bạn đã hoàn thành tất cả bài tập và thẻ Flashcard đến hạn!
            </p>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              Hãy kiểm tra Sổ lỗi sai để củng cố lại các câu từng làm nhầm.
            </p>
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {upcomingAssignments.map((item) => {
              const modeBadge = MODE_BADGE_MAP[item.mode];
              const ctaLabel = getUpcomingActionLabel(item);
              return (
                <li
                  key={item.assignmentId}
                  className="flex flex-col gap-3 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-[4px] border px-2 py-0.5 text-[11px] font-semibold ${modeBadge.className}`}
                      >
                        {modeBadge.label}
                      </span>
                      <span className="text-xs font-medium text-[var(--ink-secondary)]">
                        {item.className}
                      </span>
                      {item.isOverdue && !item.isCompleted && (
                        <span className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--state-wrong-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--state-wrong)]">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          <span>Quá hạn</span>
                        </span>
                      )}
                      {item.hasInProgressAttempt && (
                        <span className="rounded-[4px] bg-[var(--accent-cobalt-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-cobalt-dark)]">
                          Đang làm dở
                        </span>
                      )}
                      {item.dueFlashcardCount > 0 && (
                        <span className="rounded-[4px] bg-[var(--state-warn-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--state-warn)] tabular-nums">
                          {item.dueFlashcardCount} thẻ đến hạn
                        </span>
                      )}
                    </div>

                    <p className="break-words text-sm font-bold text-[var(--ink-primary)] sm:text-base">
                      {item.title}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--ink-muted)] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Hạn nộp: {formatDateTimeVi(item.dueAt)}</span>
                      </span>
                      {item.timeLimitMin !== null && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{item.timeLimitMin} phút</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <Link
                    href={`/student/assignments/${item.assignmentId}`}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)]"
                  >
                    <span>{ctaLabel}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Attempt History */}
      <section className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-[var(--ink-primary)]">
              <Clock
                className="h-5 w-5 text-[var(--accent-cobalt)]"
                aria-hidden="true"
              />
              <span>Lịch sử nộp bài gần đây</span>
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Hiển thị tối đa 30 lượt nộp bài mới nhất của bạn.
            </p>
          </div>
          <span className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-secondary)] tabular-nums">
            {attemptHistory.length} lượt
          </span>
        </div>

        {attemptHistory.length === 0 ? (
          <div className="mt-4 rounded-[6px] border border-dashed border-[var(--border-line)] bg-[var(--bg-subtle)] p-6 text-center text-sm text-[var(--ink-secondary)]">
            Bạn chưa có lượt nộp bài nào. Hãy vào lớp học để bắt đầu bài đầu
            tiên.
          </div>
        ) : (
          <>
            {/* Mobile Card List (360-767px) */}
            <ul className="mt-4 space-y-3 md:hidden">
              {attemptHistory.map((item) => {
                const modeBadge = MODE_BADGE_MAP[item.mode];
                return (
                  <li
                    key={item.attemptId}
                    className="rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-[4px] border px-2 py-0.5 text-[11px] font-semibold ${modeBadge.className}`}
                          >
                            {modeBadge.label}
                          </span>
                          <span className="text-xs text-[var(--ink-muted)]">
                            {item.className}
                          </span>
                        </div>
                        <p className="mt-1 break-words text-sm font-bold text-[var(--ink-primary)]">
                          {item.assignmentTitle}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-[4px] border px-2.5 py-1 font-serif text-base font-bold tabular-nums ${getScoreBadgeClasses(item.score10)}`}
                      >
                        {item.score10 !== null ? item.score10.toFixed(2) : '—'}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-line)] pt-2.5 text-xs text-[var(--ink-secondary)] tabular-nums">
                      <span>
                        Đúng {item.correctCount}/{item.totalCount} ·{' '}
                        {formatDurationCompact(item.timeSpentSec)}
                      </span>
                      <span>{formatDateTimeVi(item.submittedAt)}</span>
                    </div>

                    <Link
                      href={`/student/assignments/${item.assignmentId}`}
                      className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--accent-cobalt)] transition-colors hover:border-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)]"
                    >
                      <span>Mở bài tập</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>

            {/* Desktop Table (md+) */}
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-line)] bg-[var(--bg-subtle)] text-xs font-bold uppercase tracking-wide text-[var(--ink-secondary)]">
                    <th className="px-3.5 py-2.5">Bài tập / Lớp</th>
                    <th className="px-3.5 py-2.5">Loại</th>
                    <th className="px-3.5 py-2.5 text-right">Điểm (/10)</th>
                    <th className="px-3.5 py-2.5 text-right">Số câu đúng</th>
                    <th className="px-3.5 py-2.5 text-right">Thời gian</th>
                    <th className="px-3.5 py-2.5">Nộp lúc</th>
                    <th className="px-3.5 py-2.5 text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-line)]">
                  {attemptHistory.map((item) => {
                    const modeBadge = MODE_BADGE_MAP[item.mode];
                    return (
                      <tr
                        key={item.attemptId}
                        className="transition-colors hover:bg-[var(--bg-subtle)]/70"
                      >
                        <td className="px-3.5 py-3">
                          <p className="font-semibold text-[var(--ink-primary)]">
                            {item.assignmentTitle}
                          </p>
                          <p className="text-xs text-[var(--ink-muted)]">
                            {item.className} · Lần {item.attemptNumber}
                          </p>
                        </td>
                        <td className="px-3.5 py-3">
                          <span
                            className={`inline-block rounded-[4px] border px-2 py-0.5 text-xs font-semibold ${modeBadge.className}`}
                          >
                            {modeBadge.label}
                          </span>
                        </td>
                        <td className="px-3.5 py-3 text-right">
                          <span
                            className={`inline-block rounded-[4px] border px-2 py-0.5 font-serif text-sm font-bold tabular-nums ${getScoreBadgeClasses(item.score10)}`}
                          >
                            {item.score10 !== null
                              ? item.score10.toFixed(2)
                              : '—'}
                          </span>
                        </td>
                        <td className="px-3.5 py-3 text-right font-medium text-[var(--ink-primary)] tabular-nums">
                          {item.correctCount}/{item.totalCount}
                        </td>
                        <td className="px-3.5 py-3 text-right text-[var(--ink-secondary)] tabular-nums">
                          {formatDurationCompact(item.timeSpentSec)}
                        </td>
                        <td className="px-3.5 py-3 text-xs text-[var(--ink-secondary)] tabular-nums">
                          {formatDateTimeVi(item.submittedAt)}
                        </td>
                        <td className="px-3.5 py-3 text-right">
                          <Link
                            href={`/student/assignments/${item.assignmentId}`}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-cobalt)] transition-colors hover:border-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)]"
                          >
                            <span>Mở</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
