'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookMarked,
  CheckCircle2,
  ExternalLink,
  Filter,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type {
  FillBlankItemFeedbackDTO,
  McqItemFeedbackDTO,
} from '@/modules/attempts';
import type { McqOptionIndex, StudentResponse } from '@/modules/grading';
import type {
  MistakeCheckResultDTO,
  MistakeFilterType,
  StudentMistakeItemDTO,
  StudentMistakeNotebookDTO,
} from '@/modules/student-progress';
import { FillBlankRenderer } from '@/components/question-renderers/FillBlankRenderer';
import { McqRenderer } from '@/components/question-renderers/McqRenderer';
import {
  TrueFalseRenderer,
  type TrueFalseFeedbackView,
} from '@/components/question-renderers/TrueFalseRenderer';

export interface StudentMistakesClientProps {
  initialData: StudentMistakeNotebookDTO;
  studentName: string;
}

const FILTER_OPTIONS: ReadonlyArray<{
  value: MistakeFilterType;
  label: string;
}> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'mcq', label: 'Trắc nghiệm' },
  { value: 'true_false', label: 'Đúng / Sai' },
  { value: 'fill_blank', label: 'Điền từ' },
];

const TYPE_BADGE_LABELS: Readonly<
  Record<StudentMistakeItemDTO['itemType'], string>
> = {
  mcq: 'Trắc nghiệm',
  true_false: 'Đúng / Sai',
  fill_blank: 'Điền từ',
};

function formatDateTimeVi(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function hasAnswerDraft(
  item: StudentMistakeItemDTO,
  response: StudentResponse | undefined
): boolean {
  if (!response) return false;
  if (item.itemType === 'mcq' && response.itemType === 'mcq') {
    return true;
  }
  if (item.itemType === 'true_false' && response.itemType === 'true_false') {
    return true;
  }
  if (item.itemType === 'fill_blank' && response.itemType === 'fill_blank') {
    return item.publicPayloadSnapshot.blanks.some((blank) => {
      const value = response.answers[blank.id];
      return typeof value === 'string' && value.trim().length > 0;
    });
  }
  return false;
}

function toMcqFeedback(
  result: MistakeCheckResultDTO | undefined
): McqItemFeedbackDTO | null {
  if (!result || result.itemType !== 'mcq') return null;
  return {
    itemId: result.assignmentItemId,
    itemType: 'mcq',
    isCorrect: result.isCorrect,
    pointsAwarded: result.isCorrect ? 1 : 0,
    maxPoints: 1,
    correctAnswer: result.correctAnswer,
    explanation: result.explanation,
  };
}

function toTrueFalseFeedback(
  result: MistakeCheckResultDTO | undefined
): TrueFalseFeedbackView | null {
  if (!result || result.itemType !== 'true_false') return null;
  return {
    isCorrect: result.isCorrect,
    correctValue: result.correctAnswer.correctValue,
  };
}

function toFillBlankFeedback(
  result: MistakeCheckResultDTO | undefined
): FillBlankItemFeedbackDTO | null {
  if (!result || result.itemType !== 'fill_blank') return null;
  const totalBlanks = result.blankResults.length;
  const matchedBlanks = result.blankResults.filter((b) => b.isCorrect).length;
  const partialPoints =
    totalBlanks > 0 ? Math.round((matchedBlanks / totalBlanks) * 100) / 100 : 0;

  return {
    itemId: result.assignmentItemId,
    itemType: 'fill_blank',
    isCorrect: result.isCorrect,
    pointsAwarded: result.isCorrect ? 1 : partialPoints,
    maxPoints: 1,
    blankResults: result.blankResults,
    correctAnswer: result.correctAnswer,
    explanation: result.explanation,
  };
}

export function StudentMistakesClient({
  initialData,
  studentName,
}: StudentMistakesClientProps) {
  const [notebook, setNotebook] =
    useState<StudentMistakeNotebookDTO>(initialData);
  const [activeFilter, setActiveFilter] = useState<MistakeFilterType>('all');

  const [draftResponses, setDraftResponses] = useState<
    Record<string, StudentResponse>
  >({});
  const [checkResults, setCheckResults] = useState<
    Record<string, MistakeCheckResultDTO>
  >({});
  const [sessionMasteredById, setSessionMasteredById] = useState<
    Record<string, boolean>
  >({});
  const [checkingById, setCheckingById] = useState<Record<string, boolean>>({});
  const [errorById, setErrorById] = useState<Record<string, string>>({});

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const filteredMistakes = useMemo(() => {
    if (activeFilter === 'all') return notebook.mistakes;
    return notebook.mistakes.filter((item) => item.itemType === activeFilter);
  }, [notebook.mistakes, activeFilter]);

  const totalMistakes = notebook.mistakes.length;
  const sessionMasteredCount = useMemo(() => {
    let count = 0;
    for (const item of notebook.mistakes) {
      if (sessionMasteredById[item.assignmentItemId]) {
        count += 1;
      }
    }
    return count;
  }, [notebook.mistakes, sessionMasteredById]);

  const sessionPercent =
    totalMistakes > 0
      ? Math.round((sessionMasteredCount / totalMistakes) * 100)
      : 0;

  function getFilterCount(filter: MistakeFilterType): number {
    if (filter === 'all') return notebook.totalMistakes;
    return notebook.countsByType[filter];
  }

  async function handleRefreshNotebook() {
    setIsRefreshing(true);
    setRefreshError(null);
    try {
      const response = await fetch('/api/progress/student/mistakes', {
        method: 'GET',
        cache: 'no-store',
      });
      const payload = (await response.json()) as
        | StudentMistakeNotebookDTO
        | { error?: string };

      if (!response.ok || !('mistakes' in payload)) {
        setRefreshError(
          'error' in payload && payload.error
            ? payload.error
            : 'Không thể tải lại sổ lỗi sai.'
        );
        return;
      }

      setNotebook(payload);
    } catch {
      setRefreshError('Lỗi kết nối mạng khi làm mới sổ lỗi sai.');
    } finally {
      setIsRefreshing(false);
    }
  }

  function handleSelectMcq(assignmentItemId: string, index: McqOptionIndex) {
    setDraftResponses((prev) => ({
      ...prev,
      [assignmentItemId]: { itemType: 'mcq', selectedIndex: index },
    }));
    setErrorById((prev) => {
      if (!prev[assignmentItemId]) return prev;
      const next = { ...prev };
      delete next[assignmentItemId];
      return next;
    });
  }

  function handleSelectTrueFalse(assignmentItemId: string, value: boolean) {
    setDraftResponses((prev) => ({
      ...prev,
      [assignmentItemId]: { itemType: 'true_false', selectedValue: value },
    }));
    setErrorById((prev) => {
      if (!prev[assignmentItemId]) return prev;
      const next = { ...prev };
      delete next[assignmentItemId];
      return next;
    });
  }

  function handleChangeFillBlank(
    assignmentItemId: string,
    blankId: string,
    value: string
  ) {
    setDraftResponses((prev) => {
      const existing = prev[assignmentItemId];
      const existingAnswers =
        existing && existing.itemType === 'fill_blank' ? existing.answers : {};
      return {
        ...prev,
        [assignmentItemId]: {
          itemType: 'fill_blank',
          answers: {
            ...existingAnswers,
            [blankId]: value,
          },
        },
      };
    });
    setErrorById((prev) => {
      if (!prev[assignmentItemId]) return prev;
      const next = { ...prev };
      delete next[assignmentItemId];
      return next;
    });
  }

  async function handleCheckMistake(item: StudentMistakeItemDTO) {
    const responseDraft = draftResponses[item.assignmentItemId];
    if (!hasAnswerDraft(item, responseDraft) || !responseDraft) {
      setErrorById((prev) => ({
        ...prev,
        [item.assignmentItemId]:
          'Vui lòng chọn hoặc nhập câu trả lời trước khi kiểm tra lại.',
      }));
      return;
    }

    setCheckingById((prev) => ({ ...prev, [item.assignmentItemId]: true }));
    setErrorById((prev) => {
      if (!prev[item.assignmentItemId]) return prev;
      const next = { ...prev };
      delete next[item.assignmentItemId];
      return next;
    });

    try {
      const res = await fetch('/api/progress/student/mistakes/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assignmentItemId: item.assignmentItemId,
          response: responseDraft,
        }),
      });

      const payload = (await res.json()) as
        | MistakeCheckResultDTO
        | { error?: string };

      if (!res.ok || !('isCorrect' in payload)) {
        setErrorById((prev) => ({
          ...prev,
          [item.assignmentItemId]:
            'error' in payload && payload.error
              ? payload.error
              : 'Không thể kiểm tra câu trả lời lúc này.',
        }));
        return;
      }

      setCheckResults((prev) => ({
        ...prev,
        [item.assignmentItemId]: payload,
      }));
      setSessionMasteredById((prev) => ({
        ...prev,
        [item.assignmentItemId]: payload.isCorrect,
      }));
    } catch {
      setErrorById((prev) => ({
        ...prev,
        [item.assignmentItemId]: 'Lỗi kết nối mạng khi gửi câu trả lời.',
      }));
    } finally {
      setCheckingById((prev) => ({ ...prev, [item.assignmentItemId]: false }));
    }
  }

  function handleRetryCard(assignmentItemId: string) {
    setCheckResults((prev) => {
      const next = { ...prev };
      delete next[assignmentItemId];
      return next;
    });
    setDraftResponses((prev) => {
      const next = { ...prev };
      delete next[assignmentItemId];
      return next;
    });
    setErrorById((prev) => {
      if (!prev[assignmentItemId]) return prev;
      const next = { ...prev };
      delete next[assignmentItemId];
      return next;
    });
  }

  return (
    <div className="space-y-5">
      {/* Header Paper Sheet */}
      <section className="rounded-[4px] border border-[var(--border-line)] border-t-[3px] border-t-[var(--state-warn)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--state-warn-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--state-warn)]">
              <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sổ lỗi sai cá nhân</span>
            </div>
            <h1 className="mt-2 font-serif text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
              Ôn tập lại câu làm sai — {studentName}
            </h1>
            <p className="mt-1 max-w-[66ch] text-sm text-[var(--ink-secondary)]">
              Tổng hợp các câu trả lời sai từ những bài đã nộp và đã được công
              bố đáp án. Trả lời đúng câu đó trong lượt nộp bài mới sẽ tự động
              xóa khỏi sổ lỗi sai.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/student/progress"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Tiến độ</span>
            </Link>
            <button
              type="button"
              onClick={handleRefreshNotebook}
              disabled={isRefreshing}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)] disabled:opacity-60"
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

        {/* Session Mastery Bar */}
        {totalMistakes > 0 && (
          <div className="mt-4 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles
                  className="h-4 w-4 shrink-0 text-[var(--state-correct)]"
                  aria-hidden="true"
                />
                <span className="text-sm font-semibold text-[var(--ink-primary)] tabular-nums">
                  Đã sửa đúng {sessionMasteredCount} / {totalMistakes} câu sai
                </span>
              </div>
              <span className="font-serif text-base font-bold text-[var(--state-correct)] tabular-nums">
                {sessionPercent}%
              </span>
            </div>
            <div
              className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]"
              role="progressbar"
              aria-valuenow={sessionPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Tiến độ sửa đúng câu sai trong phiên ôn tập"
            >
              <div
                className="h-full rounded-full bg-[var(--state-correct)] transition-all"
                style={{ width: `${sessionPercent}%` }}
              />
            </div>

            {sessionMasteredCount === totalMistakes && (
              <p className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--state-correct)]">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Xuất sắc! Bạn đã sửa đúng toàn bộ câu sai trong phiên luyện
                  tập này.
                </span>
              </p>
            )}
          </div>
        )}

        {refreshError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-[6px] border border-[var(--state-wrong)]/30 bg-[var(--state-wrong-soft)] px-3.5 py-2.5 text-sm text-[var(--state-wrong)]"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{refreshError}</span>
          </div>
        )}
      </section>

      {/* Filter Bar */}
      <section
        aria-label="Bộ lọc dạng câu hỏi"
        className="flex flex-wrap items-center gap-2 rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-3"
      >
        <span className="inline-flex items-center gap-1.5 px-1.5 text-xs font-bold uppercase tracking-wide text-[var(--ink-secondary)]">
          <Filter className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Lọc dạng:</span>
        </span>
        {FILTER_OPTIONS.map((option) => {
          const isActive = activeFilter === option.value;
          const count = getFilterCount(option.value);
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={isActive}
              onClick={() => setActiveFilter(option.value)}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border px-3 py-1.5 text-sm font-semibold transition-colors tabular-nums ${
                isActive
                  ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)] text-white'
                  : 'border-[var(--border-line)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]'
              }`}
            >
              <span>{option.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-xs font-bold ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </section>

      {/* Mistake Drill Cards */}
      {totalMistakes === 0 ? (
        <section className="rounded-[4px] border border-[var(--state-correct)]/30 bg-[var(--bg-surface)] p-8 text-center">
          <CheckCircle2
            className="mx-auto h-10 w-10 text-[var(--state-correct)]"
            aria-hidden="true"
          />
          <h2 className="mt-3 font-serif text-xl font-bold text-[var(--ink-primary)]">
            Sổ lỗi sai đang trống!
          </h2>
          <p className="mx-auto mt-1.5 max-w-[56ch] text-sm text-[var(--ink-secondary)]">
            Bạn chưa có câu làm sai nào trong các bài đã công bố đáp án, hoặc đã
            sửa đúng toàn bộ ở các lượt làm lại gần nhất.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/student/progress"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)]"
            >
              <span>Xem bảng tiến độ</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/student/join"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
            >
              <span>Vào lớp học</span>
            </Link>
          </div>
        </section>
      ) : filteredMistakes.length === 0 ? (
        <section className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-6 text-center">
          <p className="text-sm font-semibold text-[var(--ink-primary)]">
            Không có câu sai nào thuộc dạng câu hỏi đã chọn.
          </p>
          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] px-4 py-2 text-sm font-semibold text-[var(--accent-cobalt-dark)]"
          >
            <span>Xem tất cả {totalMistakes} câu sai</span>
          </button>
        </section>
      ) : (
        <div className="space-y-4">
          {filteredMistakes.map((item, idx) => {
            const draft = draftResponses[item.assignmentItemId];
            const result = checkResults[item.assignmentItemId];
            const isChecking = Boolean(checkingById[item.assignmentItemId]);
            const cardError = errorById[item.assignmentItemId] ?? null;
            const isMasteredInSession = Boolean(
              sessionMasteredById[item.assignmentItemId]
            );
            const canSubmit =
              !isChecking && !result && hasAnswerDraft(item, draft);

            return (
              <article
                key={item.assignmentItemId}
                className={`rounded-[4px] border bg-[var(--bg-surface)] p-4 sm:p-5 ${
                  isMasteredInSession
                    ? 'border-[var(--state-correct)]/50'
                    : 'border-[var(--border-line)]'
                }`}
              >
                {/* Card Metadata Header */}
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-line)] pb-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-[4px] bg-[var(--ink-primary)] px-2 py-0.5 text-xs font-bold text-white tabular-nums">
                        Câu {idx + 1}
                      </span>
                      <span className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--ink-secondary)]">
                        {TYPE_BADGE_LABELS[item.itemType]}
                      </span>
                      <span className="rounded-[4px] bg-[var(--accent-cobalt-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--accent-cobalt-dark)]">
                        {item.topic}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--state-wrong-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--state-wrong)] tabular-nums">
                        <XCircle className="h-3 w-3" aria-hidden="true" />
                        <span>Sai {item.wrongCount} lần</span>
                      </span>
                      {isMasteredInSession && (
                        <span className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--state-correct-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--state-correct)]">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          <span>Đã sửa đúng</span>
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[var(--ink-muted)]">
                      {item.className} ·{' '}
                      <Link
                        href={`/student/assignments/${item.assignmentId}`}
                        className="font-semibold text-[var(--accent-cobalt)] hover:underline"
                      >
                        {item.assignmentTitle}
                      </Link>
                      {item.lastWrongAt && (
                        <span className="tabular-nums">
                          {' '}
                          · Sai gần nhất: {formatDateTimeVi(item.lastWrongAt)}
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                {/* Isolated Question Renderer */}
                <div className="mt-4">
                  {item.itemType === 'mcq' && (
                    <McqRenderer
                      prompt={item.promptSnapshot}
                      options={item.publicPayloadSnapshot.options}
                      selectedIndex={
                        draft && draft.itemType === 'mcq'
                          ? draft.selectedIndex
                          : null
                      }
                      onSelect={(optionIndex) =>
                        handleSelectMcq(item.assignmentItemId, optionIndex)
                      }
                      disabled={isChecking}
                      feedback={toMcqFeedback(result)}
                    />
                  )}

                  {item.itemType === 'true_false' && (
                    <TrueFalseRenderer
                      prompt={item.promptSnapshot}
                      selectedValue={
                        draft && draft.itemType === 'true_false'
                          ? draft.selectedValue
                          : null
                      }
                      onSelect={(value) =>
                        handleSelectTrueFalse(item.assignmentItemId, value)
                      }
                      disabled={isChecking}
                      feedback={toTrueFalseFeedback(result)}
                    />
                  )}

                  {item.itemType === 'fill_blank' && (
                    <FillBlankRenderer
                      prompt={item.promptSnapshot}
                      template={item.publicPayloadSnapshot.template}
                      blanks={item.publicPayloadSnapshot.blanks}
                      answers={
                        draft && draft.itemType === 'fill_blank'
                          ? draft.answers
                          : {}
                      }
                      onChangeBlank={(blankId, value) =>
                        handleChangeFillBlank(
                          item.assignmentItemId,
                          blankId,
                          value
                        )
                      }
                      disabled={isChecking}
                      feedback={toFillBlankFeedback(result)}
                    />
                  )}
                </div>

                {cardError && (
                  <div
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-[6px] border border-[var(--state-wrong)]/30 bg-[var(--state-wrong-soft)] px-3 py-2 text-xs font-medium text-[var(--state-wrong)]"
                  >
                    <AlertCircle
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{cardError}</span>
                  </div>
                )}

                {/* Action Footer */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--border-line)] pt-3.5">
                  {!result ? (
                    <button
                      type="button"
                      disabled={!canSubmit}
                      onClick={() => handleCheckMistake(item)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isChecking ? (
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>
                        {isChecking ? 'Đang kiểm tra...' : 'Kiểm tra lại'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleRetryCard(item.assignmentItemId)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-4 py-2 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>Thử làm lại</span>
                    </button>
                  )}

                  <Link
                    href={`/student/assignments/${item.assignmentId}`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
                  >
                    <span>Mở bài tập gốc</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
