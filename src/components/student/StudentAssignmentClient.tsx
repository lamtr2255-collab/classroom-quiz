'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Layers,
  ListChecks,
  Loader2,
  Lock,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import type {
  AttemptRecordDTO,
  AttemptStateResponseDTO,
  CheckItemResponseDTO,
  FlashcardProgressDTO,
  GradedItemFeedbackDTO,
  PublicFlashcardSessionItem,
  PublicGradableSessionItem,
  ReviewFlashcardResponseDTO,
  StartSessionResponseDTO,
  SubmitAttemptResponseDTO,
} from '@/modules/attempts';
import type {
  McqOptionIndex,
  StudentResponse,
} from '@/modules/grading';
import type { FlashcardDeckSummary } from '@/modules/flashcard-srs';
import { FillBlankRenderer } from '@/components/question-renderers/FillBlankRenderer';
import { FlashcardRenderer } from '@/components/question-renderers/FlashcardRenderer';
import { McqRenderer } from '@/components/question-renderers/McqRenderer';
import { TrueFalseRenderer } from '@/components/question-renderers/TrueFalseRenderer';
import {
  OmrAnswerSheet,
  type OmrBubbleItem,
  type OmrItemStatus,
} from './OmrAnswerSheet';

export interface StudentAssignmentClientProps {
  assignmentId: string;
}

type ActiveSection = 'questions' | 'flashcards';
type FlashcardFilter = 'all' | 'due' | 'unmastered';

const MODE_LABELS: Readonly<Record<string, string>> = {
  practice: 'Bài luyện tập',
  exam: 'Đề kiểm tra',
  flashcard_deck: 'Bộ Flashcard SRS',
  mixed: 'Học liệu hỗn hợp',
};

const ITEM_TYPE_LABELS: Readonly<Record<string, string>> = {
  mcq: 'Trắc nghiệm 4 lựa chọn',
  true_false: 'Đúng / Sai',
  fill_blank: 'Điền vào chỗ trống',
  flashcard: 'Thẻ ghi nhớ Flashcard',
};

function formatCountdown(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

function formatDuration(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  if (minutes === 0) return `${seconds} giây`;
  return `${minutes} phút ${String(seconds).padStart(2, '0')} giây`;
}

function formatDateTimeVi(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

function isGradableItemAnswered(
  item: PublicGradableSessionItem,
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
    return item.publicPayload.blanks.some((blank) => {
      const val = response.answers[blank.id];
      return typeof val === 'string' && val.trim().length > 0;
    });
  }
  return false;
}

function getDraftStorageKey(attemptId: string): string {
  return `cq_attempt_draft_v1_${attemptId}`;
}

export function StudentAssignmentClient({
  assignmentId,
}: StudentAssignmentClientProps) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{
    message: string;
    code?: string;
  } | null>(null);

  const [session, setSession] = useState<StartSessionResponseDTO | null>(null);
  const [attempt, setAttempt] = useState<AttemptRecordDTO | null>(null);
  const [endsAt, setEndsAt] = useState<string | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);

  const [activeSection, setActiveSection] =
    useState<ActiveSection>('questions');
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);

  const [responses, setResponses] = useState<Record<string, StudentResponse>>(
    {}
  );
  const [flaggedIds, setFlaggedIds] = useState<Record<string, boolean>>({});
  const [feedbackByItemId, setFeedbackByItemId] = useState<
    Record<string, GradedItemFeedbackDTO>
  >({});
  const [answersRevealed, setAnswersRevealed] = useState(false);

  const [checkingItemId, setCheckingItemId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  const [timedOutNotice, setTimedOutNotice] = useState(false);

  // Flashcard state
  const [flashcardProgress, setFlashcardProgress] = useState<
    Record<string, FlashcardProgressDTO>
  >({});
  const [deckSummary, setDeckSummary] = useState<FlashcardDeckSummary>({
    totalCards: 0,
    seenCards: 0,
    unseenCards: 0,
    masteredCards: 0,
    dueCards: 0,
    masteryPercent: 0,
  });
  const [flashcardFilter, setFlashcardFilter] =
    useState<FlashcardFilter>('all');
  const [currentCardIdx, setCurrentCardIdx] = useState(0);
  const [flashcardFlipSignal, setFlashcardFlipSignal] = useState(0);

  const autoSubmitTriggeredRef = useRef(false);

  const gradableItems = useMemo<PublicGradableSessionItem[]>(() => {
    if (!session) return [];
    return session.items.filter(
      (item): item is PublicGradableSessionItem => item.itemType !== 'flashcard'
    );
  }, [session]);

  const flashcardItems = useMemo<PublicFlashcardSessionItem[]>(() => {
    if (!session) return [];
    return session.items.filter(
      (item): item is PublicFlashcardSessionItem => item.itemType === 'flashcard'
    );
  }, [session]);

  const filteredFlashcards = useMemo<PublicFlashcardSessionItem[]>(() => {
    if (flashcardFilter === 'all') return flashcardItems;
    return flashcardItems.filter((card) => {
      const progress = flashcardProgress[card.id];
      if (flashcardFilter === 'due') {
        return !progress || progress.isDue;
      }
      // unmastered
      return !progress || !progress.isMastered;
    });
  }, [flashcardFilter, flashcardItems, flashcardProgress]);

  // Keep flashcard index within filtered bounds
  useEffect(() => {
    if (
      filteredFlashcards.length > 0 &&
      currentCardIdx >= filteredFlashcards.length
    ) {
      setCurrentCardIdx(filteredFlashcards.length - 1);
    }
  }, [currentCardIdx, filteredFlashcards.length]);

  const startSession = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setActionError(null);
    setTimedOutNotice(false);
    autoSubmitTriggeredRef.current = false;

    try {
      const res = await fetch('/api/attempts/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignmentId }),
      });

      const data = (await res.json()) as
        | StartSessionResponseDTO
        | { error?: string; code?: string };

      if (!res.ok || !('assignment' in data)) {
        setLoadError({
          message:
            'error' in data && data.error
              ? data.error
              : 'Không thể mở bài tập này.',
          code: 'code' in data ? data.code : undefined,
        });
        return;
      }

      const serverNowMs = new Date(data.serverNow).getTime();
      const offset = Number.isNaN(serverNowMs) ? 0 : serverNowMs - Date.now();

      setSession(data);
      setAttempt(data.attempt);
      setEndsAt(data.endsAt);
      setServerOffsetMs(offset);
      setFlashcardProgress(data.flashcardProgress);
      setDeckSummary(data.deckSummary);
      setFeedbackByItemId({});
      setAnswersRevealed(false);
      setCurrentQuestionIdx(0);
      setCurrentCardIdx(0);

      const hasGradable = data.items.some(
        (item) => item.itemType !== 'flashcard'
      );
      setActiveSection(
        data.sessionType === 'flashcard_deck' || !hasGradable
          ? 'flashcards'
          : 'questions'
      );

      // Restore unsaved local draft for resumed in-progress attempts
      if (data.attempt && data.attempt.status === 'in_progress') {
        try {
          const rawDraft = window.localStorage.getItem(
            getDraftStorageKey(data.attempt.id)
          );
          if (rawDraft) {
            const parsed = JSON.parse(rawDraft) as {
              responses?: Record<string, StudentResponse>;
              flaggedIds?: Record<string, boolean>;
            };
            setResponses(parsed.responses ?? {});
            setFlaggedIds(parsed.flaggedIds ?? {});
          } else {
            setResponses({});
            setFlaggedIds({});
          }
        } catch {
          setResponses({});
          setFlaggedIds({});
        }
      } else {
        setResponses({});
        setFlaggedIds({});
      }
    } catch {
      setLoadError({
        message: 'Không thể kết nối máy chủ. Vui lòng kiểm tra mạng và thử lại.',
      });
    } finally {
      setLoading(false);
    }
  }, [assignmentId]);

  useEffect(() => {
    void startSession();
  }, [startSession]);

  // Persist local draft while attempt is in_progress
  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress') return;
    try {
      window.localStorage.setItem(
        getDraftStorageKey(attempt.id),
        JSON.stringify({ responses, flaggedIds })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [attempt, responses, flaggedIds]);

  const handleLoadHistoricalAttempt = async (historicalAttemptId: string) => {
    setActionError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/attempts/${historicalAttemptId}`, {
        method: 'GET',
      });
      const data = (await res.json()) as
        | AttemptStateResponseDTO
        | { error?: string };

      if (!res.ok || !('attempt' in data)) {
        setActionError(
          'error' in data && data.error
            ? data.error
            : 'Không thể tải lại lượt làm bài đã nộp.'
        );
        return;
      }

      setAttempt(data.attempt);
      setEndsAt(data.endsAt);
      setResponses(data.savedResponses);
      setAnswersRevealed(data.answersRevealed);
      const nextFeedback: Record<string, GradedItemFeedbackDTO> = {};
      if (data.itemFeedback) {
        for (const fb of data.itemFeedback) {
          nextFeedback[fb.itemId] = fb;
        }
      }
      setFeedbackByItemId(nextFeedback);
      setCurrentQuestionIdx(0);
      setActiveSection('questions');
    } catch {
      setActionError('Lỗi kết nối khi tải lịch sử lượt làm bài.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitAttempt = useCallback(async () => {
    if (!attempt || attempt.status !== 'in_progress' || isSubmitting) return;

    setConfirmSubmitOpen(false);
    setIsSubmitting(true);
    setActionError(null);

    try {
      const res = await fetch(`/api/attempts/${attempt.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ responses }),
      });

      const data = (await res.json()) as
        | SubmitAttemptResponseDTO
        | { error?: string; code?: string };

      if (!res.ok || !('attempt' in data)) {
        setActionError(
          'error' in data && data.error
            ? data.error
            : 'Không thể nộp bài. Vui lòng thử lại.'
        );
        return;
      }

      try {
        window.localStorage.removeItem(getDraftStorageKey(attempt.id));
      } catch {
        // Ignore
      }

      setAttempt(data.attempt);
      setAnswersRevealed(data.answersRevealed);
      setResponses(data.savedResponses);

      const nextFeedback: Record<string, GradedItemFeedbackDTO> = {};
      if (data.itemFeedback) {
        for (const fb of data.itemFeedback) {
          nextFeedback[fb.itemId] = fb;
        }
      }
      setFeedbackByItemId(nextFeedback);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setActionError('Mất kết nối khi nộp bài. Hãy nhấn Nộp bài lại.');
    } finally {
      setIsSubmitting(false);
    }
  }, [attempt, isSubmitting, responses]);

  // Countdown timer synced to server clock offset
  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress' || !endsAt) {
      setRemainingSec(null);
      return;
    }

    const endsAtMs = new Date(endsAt).getTime();
    if (Number.isNaN(endsAtMs)) {
      setRemainingSec(null);
      return;
    }

    const tick = () => {
      const approxServerNowMs = Date.now() + serverOffsetMs;
      const secsLeft = Math.ceil((endsAtMs - approxServerNowMs) / 1000);
      setRemainingSec(Math.max(0, secsLeft));

      if (secsLeft <= 0 && !autoSubmitTriggeredRef.current) {
        autoSubmitTriggeredRef.current = true;
        setTimedOutNotice(true);
        void handleSubmitAttempt();
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [attempt, endsAt, handleSubmitAttempt, serverOffsetMs]);

  const currentQuestion = gradableItems[currentQuestionIdx] ?? null;
  const currentFlashcard = filteredFlashcards[currentCardIdx] ?? null;

  const isAttemptOpen = attempt?.status === 'in_progress';
  const isAttemptSubmitted = attempt?.status === 'submitted';
  const canImmediateCheck =
    Boolean(isAttemptOpen) &&
    session?.assignment.showAnswerPolicy === 'immediate' &&
    session?.assignment.mode !== 'exam';

  const handleSelectMcq = useCallback(
    (itemId: string, selectedIndex: McqOptionIndex) => {
      if (!isAttemptOpen || feedbackByItemId[itemId]) return;
      setResponses((prev) => ({
        ...prev,
        [itemId]: { itemType: 'mcq', selectedIndex },
      }));
    },
    [feedbackByItemId, isAttemptOpen]
  );

  const handleSelectTrueFalse = useCallback(
    (itemId: string, selectedValue: boolean) => {
      if (!isAttemptOpen || feedbackByItemId[itemId]) return;
      setResponses((prev) => ({
        ...prev,
        [itemId]: { itemType: 'true_false', selectedValue },
      }));
    },
    [feedbackByItemId, isAttemptOpen]
  );

  const handleChangeFillBlank = useCallback(
    (itemId: string, blankId: string, value: string) => {
      if (!isAttemptOpen || feedbackByItemId[itemId]) return;
      setResponses((prev) => {
        const existing = prev[itemId];
        const prevAnswers =
          existing && existing.itemType === 'fill_blank'
            ? existing.answers
            : {};
        return {
          ...prev,
          [itemId]: {
            itemType: 'fill_blank',
            answers: {
              ...prevAnswers,
              [blankId]: value,
            },
          },
        };
      });
    },
    [feedbackByItemId, isAttemptOpen]
  );

  const handleToggleFlag = useCallback((itemId: string) => {
    setFlaggedIds((prev) => ({
      ...prev,
      [itemId]: !prev[itemId],
    }));
  }, []);

  const handleCheckCurrentItem = async () => {
    if (!attempt || !currentQuestion || !canImmediateCheck) return;
    const response = responses[currentQuestion.id];
    if (!response || !isGradableItemAnswered(currentQuestion, response)) {
      setActionError('Hãy chọn hoặc nhập câu trả lời trước khi kiểm tra.');
      return;
    }

    setCheckingItemId(currentQuestion.id);
    setActionError(null);

    try {
      const res = await fetch(`/api/attempts/${attempt.id}/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assignmentItemId: currentQuestion.id,
          response,
        }),
      });

      const data = (await res.json()) as
        | CheckItemResponseDTO
        | { error?: string };

      if (!res.ok || !('feedback' in data)) {
        setActionError(
          'error' in data && data.error
            ? data.error
            : 'Không thể kiểm tra câu hỏi này.'
        );
        return;
      }

      setFeedbackByItemId((prev) => ({
        ...prev,
        [data.itemId]: data.feedback,
      }));
    } catch {
      setActionError('Lỗi kết nối khi kiểm tra đáp án câu hỏi.');
    } finally {
      setCheckingItemId(null);
    }
  };

  const handleFlashcardProgressUpdated = useCallback(
    (result: ReviewFlashcardResponseDTO) => {
      setFlashcardProgress((prev) => ({
        ...prev,
        [result.progress.assignmentItemId]: result.progress,
      }));
      setDeckSummary(result.deckSummary);
    },
    []
  );

  // Global keyboard shortcuts (1-4 / A-D, Đ/S, Space, Left/Right, F)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (confirmSubmitOpen || loading || !session) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (activeSection === 'flashcards') {
        if (event.code === 'Space' && currentFlashcard) {
          event.preventDefault();
          setFlashcardFlipSignal((n) => n + 1);
          return;
        }
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          setCurrentCardIdx((idx) => Math.max(0, idx - 1));
          return;
        }
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          setCurrentCardIdx((idx) =>
            Math.min(Math.max(0, filteredFlashcards.length - 1), idx + 1)
          );
          return;
        }
        return;
      }

      // Gradable questions section shortcuts
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setCurrentQuestionIdx((idx) => Math.max(0, idx - 1));
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        setCurrentQuestionIdx((idx) =>
          Math.min(Math.max(0, gradableItems.length - 1), idx + 1)
        );
        return;
      }

      if (!currentQuestion) return;

      const lower = event.key.toLowerCase();
      if (lower === 'f') {
        event.preventDefault();
        handleToggleFlag(currentQuestion.id);
        return;
      }

      if (!isAttemptOpen || feedbackByItemId[currentQuestion.id]) return;

      if (currentQuestion.itemType === 'mcq') {
        const keyMap: Record<string, McqOptionIndex> = {
          '1': 0,
          '2': 1,
          '3': 2,
          '4': 3,
          a: 0,
          b: 1,
          c: 2,
          d: 3,
        };
        const mapped = keyMap[lower];
        if (mapped !== undefined) {
          event.preventDefault();
          handleSelectMcq(currentQuestion.id, mapped);
        }
      } else if (currentQuestion.itemType === 'true_false') {
        if (lower === 'đ' || lower === 'd' || lower === '1') {
          event.preventDefault();
          handleSelectTrueFalse(currentQuestion.id, true);
        } else if (lower === 's' || lower === '2') {
          event.preventDefault();
          handleSelectTrueFalse(currentQuestion.id, false);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeSection,
    confirmSubmitOpen,
    currentFlashcard,
    currentQuestion,
    feedbackByItemId,
    filteredFlashcards.length,
    gradableItems.length,
    handleSelectMcq,
    handleSelectTrueFalse,
    handleToggleFlag,
    isAttemptOpen,
    loading,
    session,
  ]);

  const answeredCount = useMemo(() => {
    return gradableItems.reduce((acc, item) => {
      return acc + (isGradableItemAnswered(item, responses[item.id]) ? 1 : 0);
    }, 0);
  }, [gradableItems, responses]);

  const flaggedCount = useMemo(() => {
    return gradableItems.reduce(
      (acc, item) => acc + (flaggedIds[item.id] ? 1 : 0),
      0
    );
  }, [flaggedIds, gradableItems]);

  const omrItems = useMemo<OmrBubbleItem[]>(() => {
    return gradableItems.map((item, idx) => {
      const fb = feedbackByItemId[item.id];
      const answered = isGradableItemAnswered(item, responses[item.id]);
      let status: OmrItemStatus = answered ? 'answered' : 'unanswered';
      if (fb) {
        status = fb.isCorrect ? 'correct' : 'wrong';
      }
      return {
        id: item.id,
        orderNumber: idx + 1,
        flagged: Boolean(flaggedIds[item.id]),
        status,
      };
    });
  }, [feedbackByItemId, flaggedIds, gradableItems, responses]);

  if (loading) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-8 text-center">
        <Loader2
          className="h-8 w-8 animate-spin text-[var(--accent-cobalt)]"
          aria-hidden="true"
        />
        <p className="font-serif text-lg font-bold text-[var(--ink-primary)]">
          Đang chuẩn bị đề bài và đồng bộ thời gian máy chủ...
        </p>
        <p className="text-sm text-[var(--ink-secondary)]">
          Vui lòng chờ trong giây lát.
        </p>
      </div>
    );
  }

  if (loadError || !session) {
    return (
      <div className="rounded-[4px] border border-[var(--border-line)] border-t-[3px] border-t-[var(--state-wrong)] bg-[var(--bg-surface)] p-6">
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="mt-0.5 h-6 w-6 shrink-0 text-[var(--state-wrong)]"
            aria-hidden="true"
          />
          <div className="space-y-2">
            <h1 className="font-serif text-xl font-bold text-[var(--ink-primary)]">
              Không thể mở bài tập
            </h1>
            <p className="max-w-[66ch] text-sm text-[var(--ink-secondary)]">
              {loadError?.message ?? 'Đã xảy ra lỗi không xác định.'}
            </p>
            <div className="flex flex-wrap gap-2.5 pt-2">
              <Link
                href="/student"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Quay lại trang Học viên
              </Link>
              {loadError?.code !== 'MAX_ATTEMPTS_REACHED' &&
                loadError?.code !== 'NOT_ENROLLED' && (
                  <button
                    type="button"
                    onClick={() => void startSession()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-cobalt-dark)]"
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Thử lại
                  </button>
                )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const { assignment } = session;
  const isTimerWarning = remainingSec !== null && remainingSec <= 120;
  const unansweredCount = Math.max(0, gradableItems.length - answeredCount);
  const canStartAnotherAttempt =
    isAttemptSubmitted &&
    (session.remainingAttempts === null || session.remainingAttempts > 0);

  return (
    <div className="space-y-5 pb-16 lg:pb-6">
      {/* Top Assignment Header Card */}
      <header className="rounded-[4px] border border-[var(--border-line)] border-t-[3px] border-t-[var(--accent-cobalt)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Link
                href="/student"
                className="inline-flex items-center gap-1 font-semibold text-[var(--accent-cobalt)] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                {assignment.className}
              </Link>
              <span className="text-[var(--ink-muted)]">/</span>
              <span className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-2 py-0.5 font-semibold text-[var(--ink-secondary)]">
                {MODE_LABELS[assignment.mode] ?? assignment.mode}
              </span>
              {attempt && (
                <span className="rounded-[4px] bg-[var(--accent-cobalt-soft)] px-2 py-0.5 font-bold text-[var(--accent-cobalt)] tabular-nums">
                  Lượt #{attempt.attemptNumber}
                  {assignment.maxAttempts
                    ? ` / ${assignment.maxAttempts}`
                    : ''}
                </span>
              )}
            </div>

            <h1 className="font-serif text-xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-2xl">
              {assignment.title}
            </h1>

            {assignment.description && (
              <p className="max-w-[66ch] text-sm text-[var(--ink-secondary)]">
                {assignment.description}
              </p>
            )}
          </div>

          {/* Server-Synced Countdown Timer */}
          {remainingSec !== null && isAttemptOpen && (
            <div
              role="timer"
              aria-live={isTimerWarning ? 'assertive' : 'off'}
              className={`flex shrink-0 items-center gap-2 rounded-[6px] border px-3.5 py-2 tabular-nums ${
                isTimerWarning
                  ? 'border-[var(--state-wrong)] bg-[var(--state-wrong-soft)] text-[var(--state-wrong)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--ink-primary)]'
              }`}
            >
              <Clock
                className={`h-4 w-4 shrink-0 ${isTimerWarning ? 'animate-pulse' : 'text-[var(--accent-cobalt)]'}`}
                aria-hidden="true"
              />
              <div className="leading-tight">
                <p className="text-[10px] font-bold uppercase tracking-wide opacity-80">
                  {isTimerWarning ? 'Sắp hết giờ!' : 'Thời gian còn lại'}
                </p>
                <p className="font-serif text-lg font-bold">
                  {formatCountdown(remainingSec)}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Mixed-mode Section Switcher */}
        {gradableItems.length > 0 && flashcardItems.length > 0 && (
          <div
            role="tablist"
            aria-label="Chuyển đổi phần học liệu"
            className="mt-4 flex flex-wrap gap-2 border-t border-[var(--border-line)] pt-3"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeSection === 'questions'}
              onClick={() => setActiveSection('questions')}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border px-3.5 py-2 text-sm font-semibold transition-colors ${
                activeSection === 'questions'
                  ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)] text-white'
                  : 'border-[var(--border-line)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]'
              }`}
            >
              <ListChecks className="h-4 w-4" aria-hidden="true" />
              <span className="tabular-nums">
                Câu hỏi chấm điểm ({gradableItems.length})
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeSection === 'flashcards'}
              onClick={() => setActiveSection('flashcards')}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border px-3.5 py-2 text-sm font-semibold transition-colors ${
                activeSection === 'flashcards'
                  ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)] text-white'
                  : 'border-[var(--border-line)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]'
              }`}
            >
              <Layers className="h-4 w-4" aria-hidden="true" />
              <span className="tabular-nums">
                Thẻ Flashcard ({deckSummary.masteredCards}/{flashcardItems.length})
              </span>
            </button>
          </div>
        )}
      </header>

      {/* Timeout Banner */}
      {timedOutNotice && isAttemptOpen && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[var(--state-wrong)] bg-[var(--state-wrong-soft)] px-4 py-3 text-sm font-semibold text-[var(--state-wrong)]"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            Đã hết giờ làm bài. Hệ thống đang tự động nộp bài của bạn...
          </span>
          {!isSubmitting && (
            <button
              type="button"
              onClick={() => void handleSubmitAttempt()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] bg-[var(--state-wrong)] px-3 py-1.5 text-xs font-bold text-white"
            >
              Nộp ngay
            </button>
          )}
        </div>
      )}

      {/* Action Error Banner */}
      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[6px] border border-[var(--state-wrong)] bg-[var(--state-wrong-soft)] px-4 py-3 text-sm font-medium text-[var(--state-wrong)]"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <span>{actionError}</span>
        </div>
      )}

      {/* Submitted Result Summary Banner with Circular Thang-10 Grade Stamp */}
      {attempt &&
        (attempt.status === 'submitted' || attempt.status === 'expired') &&
        activeSection === 'questions' && (
          <section
            aria-label="Kết quả bài làm"
            className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-5 sm:p-6"
          >
            <div className="flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
              <div className="flex items-center gap-4">
                {/* Circular Thang 10 Academic Grade Stamp */}
                <div
                  className={`flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-full border-[3px] text-center tabular-nums ${
                    (attempt.score10 ?? 0) >= 8
                      ? 'border-[var(--state-correct)] bg-[var(--state-correct-soft)] text-[var(--state-correct)]'
                      : (attempt.score10 ?? 0) >= 5
                        ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                        : 'border-[var(--state-wrong)] bg-[var(--state-wrong-soft)] text-[var(--state-wrong)]'
                  }`}
                >
                  <span className="font-serif text-3xl font-bold leading-none">
                    {attempt.score10 !== null
                      ? attempt.score10.toFixed(1).replace(/\.0$/, '')
                      : '—'}
                  </span>
                  <span className="mt-1 text-[11px] font-bold uppercase tracking-wide opacity-80">
                    / 10 điểm
                  </span>
                </div>

                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--state-correct-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--state-correct)]">
                    <Award className="h-3.5 w-3.5" aria-hidden="true" />
                    {attempt.status === 'submitted'
                      ? 'Đã nộp bài thành công'
                      : 'Lượt làm bài đã hết hạn'}
                  </span>
                  <h2 className="font-serif text-xl font-bold text-[var(--ink-primary)]">
                    Kết quả lượt #{attempt.attemptNumber}
                  </h2>
                  <p className="text-sm text-[var(--ink-secondary)] tabular-nums">
                    Đúng{' '}
                    <strong className="text-[var(--ink-primary)]">
                      {attempt.correctCount}/{attempt.totalCount}
                    </strong>{' '}
                    câu · Điểm quy đổi:{' '}
                    <strong className="text-[var(--ink-primary)]">
                      {attempt.earnedPoints}/{attempt.maxPoints}
                    </strong>{' '}
                    · Thời gian: {formatDuration(attempt.timeSpentSec)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {canStartAnotherAttempt && (
                  <button
                    type="button"
                    onClick={() => void startSession()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)]"
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Làm lại lượt mới
                  </button>
                )}
                <Link
                  href="/student"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  Về trang Học viên
                </Link>
              </div>
            </div>

            {!answersRevealed && (
              <div className="mt-4 flex items-start gap-2 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs text-[var(--ink-secondary)]">
                <Lock
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--state-warn)]"
                  aria-hidden="true"
                />
                <span>
                  Giảng viên cài đặt chỉ công bố đáp án chi tiết sau hạn nộp
                  {assignment.dueAt
                    ? ` (${formatDateTimeVi(assignment.dueAt)})`
                    : ''}
                  . Điểm tổng kết của bạn đã được lưu an toàn trên hệ thống.
                </span>
              </div>
            )}
          </section>
        )}

      {/* SECTION A: Gradable Questions Runner + OMR Sheet */}
      {activeSection === 'questions' && gradableItems.length > 0 && currentQuestion && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_272px]">
          <div className="space-y-4">
            {/* Active Question Paper Sheet */}
            <article className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 sm:p-6">
              {/* Question Header Bar */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-[4px] bg-[var(--accent-cobalt)] px-2.5 py-1 text-xs font-bold text-white tabular-nums">
                    Câu {currentQuestionIdx + 1} / {gradableItems.length}
                  </span>
                  <span className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--ink-secondary)]">
                    {ITEM_TYPE_LABELS[currentQuestion.itemType]}
                  </span>
                  <span className="text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
                    ({currentQuestion.points} điểm)
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleFlag(currentQuestion.id)}
                  aria-pressed={Boolean(flaggedIds[currentQuestion.id])}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    flaggedIds[currentQuestion.id]
                      ? 'border-[var(--state-warn)] bg-[var(--state-warn-soft)] text-[var(--state-warn)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--state-warn)] hover:text-[var(--state-warn)]'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {flaggedIds[currentQuestion.id]
                      ? 'Đã đánh dấu'
                      : 'Đánh dấu xem lại'}
                  </span>
                </button>
              </div>

              {/* Isolated Question Renderer by Type */}
              {currentQuestion.itemType === 'mcq' && (() => {
                const resp = responses[currentQuestion.id];
                const selectedIndex =
                  resp && resp.itemType === 'mcq' ? resp.selectedIndex : null;
                const rawFb = feedbackByItemId[currentQuestion.id];
                const fb = rawFb && rawFb.itemType === 'mcq' ? rawFb : null;
                return (
                  <McqRenderer
                    prompt={currentQuestion.prompt}
                    options={currentQuestion.publicPayload.options}
                    selectedIndex={selectedIndex}
                    onSelect={(idx) => handleSelectMcq(currentQuestion.id, idx)}
                    disabled={!isAttemptOpen}
                    feedback={fb}
                  />
                );
              })()}

              {currentQuestion.itemType === 'true_false' && (() => {
                const resp = responses[currentQuestion.id];
                const selectedValue =
                  resp && resp.itemType === 'true_false'
                    ? resp.selectedValue
                    : null;
                const rawFb = feedbackByItemId[currentQuestion.id];
                const tfFeedback =
                  rawFb && rawFb.itemType === 'true_false'
                    ? {
                        isCorrect: rawFb.isCorrect,
                        correctValue: rawFb.correctAnswer.correctValue,
                      }
                    : null;
                return (
                  <TrueFalseRenderer
                    prompt={currentQuestion.prompt}
                    selectedValue={selectedValue}
                    onSelect={(val) =>
                      handleSelectTrueFalse(currentQuestion.id, val)
                    }
                    disabled={!isAttemptOpen}
                    feedback={tfFeedback}
                  />
                );
              })()}

              {currentQuestion.itemType === 'fill_blank' && (() => {
                const resp = responses[currentQuestion.id];
                const blankAnswers =
                  resp && resp.itemType === 'fill_blank' ? resp.answers : {};
                const rawFb = feedbackByItemId[currentQuestion.id];
                const fb =
                  rawFb && rawFb.itemType === 'fill_blank' ? rawFb : null;
                return (
                  <FillBlankRenderer
                    prompt={currentQuestion.prompt}
                    template={currentQuestion.publicPayload.template}
                    blanks={currentQuestion.publicPayload.blanks}
                    answers={blankAnswers}
                    onChangeBlank={(blankId, val) =>
                      handleChangeFillBlank(currentQuestion.id, blankId, val)
                    }
                    disabled={!isAttemptOpen}
                    feedback={fb}
                  />
                );
              })()}

              {/* Practice Immediate Check Action */}
              {canImmediateCheck && !feedbackByItemId[currentQuestion.id] && (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-line)] pt-4">
                  <p className="text-xs text-[var(--ink-muted)]">
                    Chế độ luyện tập cho phép kiểm tra đáp án ngay từng câu.
                  </p>
                  <button
                    type="button"
                    disabled={checkingItemId === currentQuestion.id}
                    onClick={() => void handleCheckCurrentItem()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] px-4 py-2 text-sm font-bold text-[var(--accent-cobalt)] transition-colors hover:bg-[var(--accent-cobalt)] hover:text-white disabled:opacity-60"
                  >
                    {checkingItemId === currentQuestion.id ? (
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>Kiểm tra câu này</span>
                  </button>
                </div>
              )}
            </article>

            {/* Prev / Next Navigation Footer */}
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={currentQuestionIdx === 0}
                onClick={() =>
                  setCurrentQuestionIdx((idx) => Math.max(0, idx - 1))
                }
                className="inline-flex min-h-[48px] items-center gap-1.5 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Câu trước</span>
              </button>

              {currentQuestionIdx < gradableItems.length - 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    setCurrentQuestionIdx((idx) =>
                      Math.min(gradableItems.length - 1, idx + 1)
                    )
                  }
                  className="inline-flex min-h-[48px] items-center gap-1.5 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)]"
                >
                  <span>Câu tiếp theo</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : isAttemptOpen ? (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setConfirmSubmitOpen(true)}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-[6px] bg-[var(--state-correct)] px-5 py-2 text-sm font-bold text-white transition-colors hover:opacity-90 disabled:opacity-60"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>Hoàn tất & Nộp bài</span>
                </button>
              ) : (
                <span className="text-xs font-semibold text-[var(--ink-muted)]">
                  Đã xem hết câu hỏi
                </span>
              )}
            </div>

            {/* Desktop Keyboard Shortcut Hint Bar */}
            <div className="hidden flex-wrap items-center gap-x-4 gap-y-1 rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-3.5 py-2 text-[11px] text-[var(--ink-muted)] lg:flex">
              <span>
                <strong className="text-[var(--ink-secondary)]">Phím tắt:</strong>
              </span>
              <span>
                <kbd className="rounded border border-[var(--border-strong)] bg-white px-1 py-0.5 font-mono">1-4</kbd> / <kbd className="rounded border border-[var(--border-strong)] bg-white px-1 py-0.5 font-mono">A-D</kbd> Trắc nghiệm
              </span>
              <span>
                <kbd className="rounded border border-[var(--border-strong)] bg-white px-1 py-0.5 font-mono">Đ</kbd> / <kbd className="rounded border border-[var(--border-strong)] bg-white px-1 py-0.5 font-mono">S</kbd> Đúng/Sai
              </span>
              <span>
                <kbd className="rounded border border-[var(--border-strong)] bg-white px-1 py-0.5 font-mono">←</kbd> <kbd className="rounded border border-[var(--border-strong)] bg-white px-1 py-0.5 font-mono">→</kbd> Chuyển câu
              </span>
              <span>
                <kbd className="rounded border border-[var(--border-strong)] bg-white px-1 py-0.5 font-mono">F</kbd> Đánh dấu
              </span>
            </div>

            {/* Previous Attempts History Switcher */}
            {session.previousAttempts.length > 0 && (
              <div className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-4">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--ink-secondary)]">
                  Các lượt làm bài trước đây
                </h3>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {session.previousAttempts.map((hist) => (
                    <button
                      key={hist.id}
                      type="button"
                      onClick={() => void handleLoadHistoricalAttempt(hist.id)}
                      className={`inline-flex min-h-[40px] items-center gap-2 rounded-[6px] border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                        attempt?.id === hist.id
                          ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                          : 'border-[var(--border-line)] bg-[var(--bg-subtle)] text-[var(--ink-primary)] hover:border-[var(--accent-cobalt)]'
                      }`}
                    >
                      <span>Lượt #{hist.attemptNumber}</span>
                      {hist.score10 !== null && (
                        <span className="font-bold text-[var(--state-correct)]">
                          {hist.score10}/10
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right OMR Answer Sheet */}
          <OmrAnswerSheet
            items={omrItems}
            currentIndex={currentQuestionIdx}
            onSelectIndex={setCurrentQuestionIdx}
            answeredCount={answeredCount}
            totalCount={gradableItems.length}
            flaggedCount={flaggedCount}
            canSubmit={Boolean(isAttemptOpen)}
            isSubmitting={isSubmitting}
            isSubmitted={Boolean(isAttemptSubmitted)}
            onRequestSubmit={() => setConfirmSubmitOpen(true)}
          />
        </div>
      )}

      {/* SECTION B: Flashcard SRS Study Deck */}
      {activeSection === 'flashcards' && flashcardItems.length > 0 && (
        <section aria-label="Ôn tập Flashcard SRS" className="space-y-4">
          {/* Deck Mastery Summary Strip */}
          <div className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-lg font-bold text-[var(--ink-primary)]">
                  Tiến độ ghi nhớ bộ thẻ
                </h2>
                <p className="text-xs text-[var(--ink-secondary)] tabular-nums">
                  Đã thuộc{' '}
                  <strong className="text-[var(--state-correct)]">
                    {deckSummary.masteredCards}/{deckSummary.totalCards}
                  </strong>{' '}
                  thẻ ({deckSummary.masteryPercent}%) · Cần ôn hôm nay:{' '}
                  <strong className="text-[var(--state-warn)]">
                    {deckSummary.dueCards}
                  </strong>
                </p>
              </div>
              <span className="font-serif text-2xl font-bold text-[var(--accent-cobalt)] tabular-nums">
                {deckSummary.masteryPercent}%
              </span>
            </div>

            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-desk)]">
              <div
                className="h-full rounded-full bg-[var(--state-correct)] transition-all"
                style={{ width: `${deckSummary.masteryPercent}%` }}
              />
            </div>

            {/* Flashcard Filter Tabs */}
            <div className="mt-4 flex flex-wrap gap-2">
              {(
                [
                  {
                    key: 'all',
                    label: `Tất cả thẻ (${flashcardItems.length})`,
                  },
                  {
                    key: 'due',
                    label: `Cần ôn hôm nay (${deckSummary.dueCards})`,
                  },
                  {
                    key: 'unmastered',
                    label: `Chưa thuộc (${Math.max(0, deckSummary.totalCards - deckSummary.masteredCards)})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setFlashcardFilter(tab.key);
                    setCurrentCardIdx(0);
                  }}
                  className={`inline-flex min-h-[40px] items-center rounded-[6px] border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                    flashcardFilter === tab.key
                      ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)] text-white'
                      : 'border-[var(--border-line)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {currentFlashcard ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--ink-secondary)] tabular-nums">
                <span>
                  Thẻ {currentCardIdx + 1} / {filteredFlashcards.length}
                </span>
                <span className="hidden sm:inline">
                  Dùng phím ← / → để chuyển thẻ
                </span>
              </div>

              <FlashcardRenderer
                assignmentItemId={currentFlashcard.id}
                front={currentFlashcard.publicPayload.front}
                hint={currentFlashcard.publicPayload.hint}
                progress={flashcardProgress[currentFlashcard.id] ?? null}
                flipSignal={flashcardFlipSignal}
                onProgressUpdated={handleFlashcardProgressUpdated}
              />

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={currentCardIdx === 0}
                  onClick={() =>
                    setCurrentCardIdx((idx) => Math.max(0, idx - 1))
                  }
                  className="inline-flex min-h-[48px] items-center gap-1.5 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Thẻ trước</span>
                </button>

                <button
                  type="button"
                  disabled={currentCardIdx >= filteredFlashcards.length - 1}
                  onClick={() =>
                    setCurrentCardIdx((idx) =>
                      Math.min(filteredFlashcards.length - 1, idx + 1)
                    )
                  }
                  className="inline-flex min-h-[48px] items-center gap-1.5 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-cobalt-dark)] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span>Thẻ tiếp theo</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-8 text-center">
              <Sparkles
                className="mx-auto h-8 w-8 text-[var(--state-correct)]"
                aria-hidden="true"
              />
              <h3 className="mt-3 font-serif text-lg font-bold text-[var(--ink-primary)]">
                Tuyệt vời! Không còn thẻ nào trong bộ lọc này
              </h3>
              <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                Bạn có thể chuyển sang tab &ldquo;Tất cả thẻ&rdquo; để ôn lại
                toàn bộ bộ Flashcard bất cứ lúc nào.
              </p>
              <button
                type="button"
                onClick={() => {
                  setFlashcardFilter('all');
                  setCurrentCardIdx(0);
                }}
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-cobalt-dark)]"
              >
                Xem tất cả thẻ
              </button>
            </div>
          )}
        </section>
      )}

      {/* Submit Confirmation Modal */}
      {confirmSubmitOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setConfirmSubmitOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-5 shadow-lg sm:p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <h2
              id="submit-confirm-title"
              className="font-serif text-xl font-bold text-[var(--ink-primary)]"
            >
              Xác nhận nộp bài?
            </h2>
            <p className="mt-2 text-sm text-[var(--ink-secondary)] tabular-nums">
              Bạn đã trả lời{' '}
              <strong className="text-[var(--ink-primary)]">
                {answeredCount}/{gradableItems.length}
              </strong>{' '}
              câu hỏi.
            </p>

            {unansweredCount > 0 && (
              <div className="mt-3 flex items-start gap-2 rounded-[6px] border border-[var(--state-warn)] bg-[var(--state-warn-soft)] px-3 py-2.5 text-xs font-semibold text-[var(--state-warn)]">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Vẫn còn {unansweredCount} câu chưa trả lời. Các câu bỏ trống sẽ
                  tính 0 điểm.
                </span>
              </div>
            )}

            {flaggedCount > 0 && (
              <p className="mt-2 text-xs text-[var(--ink-secondary)]">
                Bạn đang đánh dấu {flaggedCount} câu để xem lại.
              </p>
            )}

            <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="inline-flex min-h-[48px] items-center justify-center rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              >
                Quay lại kiểm tra
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleSubmitAttempt()}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[6px] bg-[var(--accent-cobalt)] px-5 py-2 text-sm font-bold text-white hover:bg-[var(--accent-cobalt-dark)] disabled:opacity-60"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Xác nhận nộp bài</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
