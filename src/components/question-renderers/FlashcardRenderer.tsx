'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Lightbulb,
  Loader2,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type {
  FlashcardProgressDTO,
  FlipFlashcardResponseDTO,
  ReviewFlashcardResponseDTO,
} from '@/modules/attempts';
import type { BoxLevel, FlashcardRating } from '@/modules/flashcard-srs';

export interface FlashcardRendererProps {
  assignmentItemId: string;
  front: string;
  hint?: string;
  progress?: FlashcardProgressDTO | null;
  flipSignal?: number;
  onProgressUpdated: (result: ReviewFlashcardResponseDTO) => void;
}

const SRS_BUTTONS: ReadonlyArray<{
  rating: FlashcardRating;
  title: string;
  subtitle: string;
  className: string;
}> = [
  {
    rating: 'again',
    title: 'Chưa nhớ',
    subtitle: '10 phút',
    className:
      'border-[var(--state-wrong)] bg-[var(--state-wrong-soft)] text-[var(--state-wrong)] hover:bg-[var(--state-wrong)] hover:text-white',
  },
  {
    rating: 'hard',
    title: 'Nhớ mờ',
    subtitle: '1 ngày',
    className:
      'border-[var(--state-warn)] bg-[var(--state-warn-soft)] text-[var(--state-warn)] hover:bg-[var(--state-warn)] hover:text-white',
  },
  {
    rating: 'mastered',
    title: 'Đã thuộc',
    subtitle: '3+ ngày',
    className:
      'border-[var(--state-correct)] bg-[var(--state-correct-soft)] text-[var(--state-correct)] hover:bg-[var(--state-correct)] hover:text-white',
  },
];

function getBoxBadgeStyle(boxLevel: BoxLevel | null): string {
  if (boxLevel === null) {
    return 'border-[var(--border-line)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]';
  }
  if (boxLevel >= 3) {
    return 'border-[var(--state-correct)] bg-[var(--state-correct-soft)] text-[var(--state-correct)]';
  }
  if (boxLevel === 2) {
    return 'border-[var(--state-warn)] bg-[var(--state-warn-soft)] text-[var(--state-warn)]';
  }
  return 'border-[var(--state-wrong)] bg-[var(--state-wrong-soft)] text-[var(--state-wrong)]';
}

function formatNextReviewLabel(iso: string): string {
  const targetMs = new Date(iso).getTime();
  if (Number.isNaN(targetMs)) return '';
  const diffMin = Math.round((targetMs - Date.now()) / 60000);
  if (diffMin <= 0) return 'Cần ôn ngay';
  if (diffMin < 60) return `Ôn lại sau ~${diffMin} phút`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return `Ôn lại sau ~${diffHours} giờ`;
  const diffDays = Math.round(diffHours / 24);
  return `Ôn lại sau ${diffDays} ngày`;
}

export function FlashcardRenderer({
  assignmentItemId,
  front,
  hint,
  progress = null,
  flipSignal = 0,
  onProgressUpdated,
}: FlashcardRendererProps) {
  const [isFlipped, setIsFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [revealed, setRevealed] = useState<{
    back: string;
    example: string | null;
  } | null>(null);
  const [isFlipping, setIsFlipping] = useState(false);
  const [submittingRating, setSubmittingRating] =
    useState<FlashcardRating | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [ratedNotice, setRatedNotice] = useState<string | null>(null);

  const lastHandledSignalRef = useRef<number>(flipSignal);

  // Reset card state whenever switching to another flashcard
  useEffect(() => {
    setIsFlipped(false);
    setShowHint(false);
    setRevealed(null);
    setIsFlipping(false);
    setSubmittingRating(null);
    setErrorMessage(null);
    setRatedNotice(null);
    lastHandledSignalRef.current = flipSignal;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignmentItemId]);

  const handleFlip = useCallback(async () => {
    if (isFlipping) return;

    if (isFlipped) {
      setIsFlipped(false);
      return;
    }

    if (revealed) {
      setIsFlipped(true);
      return;
    }

    setIsFlipping(true);
    setErrorMessage(null);
    try {
      const response = await fetch('/api/flashcards/flip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignmentItemId }),
      });

      const data = (await response.json()) as
        | FlipFlashcardResponseDTO
        | { error?: string };

      if (!response.ok || !('back' in data)) {
        setErrorMessage(
          'error' in data && data.error
            ? data.error
            : 'Không thể lật mặt sau của thẻ.'
        );
        return;
      }

      setRevealed({ back: data.back, example: data.example });
      setIsFlipped(true);
    } catch {
      setErrorMessage('Mất kết nối khi lật thẻ. Vui lòng thử lại.');
    } finally {
      setIsFlipping(false);
    }
  }, [assignmentItemId, isFlipped, isFlipping, revealed]);

  // Respond to parent keyboard shortcut (Space) signal
  useEffect(() => {
    if (flipSignal !== lastHandledSignalRef.current) {
      lastHandledSignalRef.current = flipSignal;
      void handleFlip();
    }
  }, [flipSignal, handleFlip]);

  const handleRate = async (rating: FlashcardRating) => {
    if (submittingRating !== null) return;

    setSubmittingRating(rating);
    setErrorMessage(null);
    setRatedNotice(null);
    try {
      const response = await fetch('/api/flashcards/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignmentItemId, rating }),
      });

      const data = (await response.json()) as
        | ReviewFlashcardResponseDTO
        | { error?: string };

      if (!response.ok || !('progress' in data)) {
        setErrorMessage(
          'error' in data && data.error
            ? data.error
            : 'Không thể lưu đánh giá thẻ Flashcard.'
        );
        return;
      }

      onProgressUpdated(data);
      const nextLabel = formatNextReviewLabel(data.progress.nextReviewAt);
      setRatedNotice(
        `Đã lưu vào Hộp ${data.progress.boxLevel}/5${nextLabel ? ` · ${nextLabel}` : ''}`
      );
    } catch {
      setErrorMessage('Mất kết nối khi lưu tiến độ SRS. Vui lòng thử lại.');
    } finally {
      setSubmittingRating(null);
    }
  };

  const currentBox = progress ? progress.boxLevel : null;

  return (
    <div className="space-y-4">
      <div className="rounded-[16px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-5 shadow-sm sm:p-6">
        {/* Card header metadata */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-[8px] border px-2.5 py-0.5 text-xs font-bold tabular-nums ${getBoxBadgeStyle(currentBox)}`}
            >
              {currentBox !== null ? `Hộp ${currentBox}/5` : 'Thẻ mới'}
            </span>
            {progress && (
              <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                {progress.reviewCount} lần ôn ·{' '}
                {formatNextReviewLabel(progress.nextReviewAt)}
              </span>
            )}
          </div>

          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
            {isFlipped ? 'Mặt sau' : 'Mặt trước'}
          </span>
        </div>

        {/* Interactive card surface */}
        <div className="py-6 sm:py-8">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-cobalt)]">
            Khái niệm / Câu hỏi
          </p>
          <p className="mt-2 max-w-[66ch] whitespace-pre-wrap break-words font-serif text-xl font-bold leading-snug text-[var(--ink-primary)] sm:text-2xl">
            {front}
          </p>

          {hint && !isFlipped && (
            <div className="mt-4">
              {showHint ? (
                <div className="inline-flex items-start gap-2 rounded-[10px] border border-[var(--border-line)] bg-[var(--state-warn-soft)] px-3 py-2 text-sm text-[var(--ink-primary)]">
                  <Lightbulb
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--state-warn)]"
                    aria-hidden="true"
                  />
                  <span className="whitespace-pre-wrap break-words">{hint}</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowHint(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-semibold text-[var(--ink-secondary)] transition-colors hover:border-[var(--state-warn)] hover:text-[var(--state-warn)]"
                >
                  <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                  Xem gợi ý
                </button>
              )}
            </div>
          )}

          {isFlipped && revealed && (
            <div className="mt-6 border-t border-dashed border-[var(--border-strong)] pt-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--state-correct)]">
                Đáp án / Nội dung ghi nhớ
              </p>
              <p className="mt-2 max-w-[66ch] whitespace-pre-wrap break-words text-base font-semibold leading-relaxed text-[var(--ink-primary)] sm:text-lg">
                {revealed.back}
              </p>

              {revealed.example && (
                <div className="mt-4 rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--ink-secondary)]">
                    <Sparkles
                      className="h-3.5 w-3.5 text-[var(--accent-cobalt)]"
                      aria-hidden="true"
                    />
                    Ví dụ minh họa
                  </p>
                  <p className="mt-1 max-w-[66ch] whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--ink-secondary)]">
                    {revealed.example}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Flip button */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-line)] pt-4">
          <button
            type="button"
            disabled={isFlipping}
            onClick={() => void handleFlip()}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[10px] border border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)] disabled:opacity-60 sm:w-auto"
          >
            {isFlipping ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : isFlipped ? (
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {isFlipping
                ? 'Đang mở đáp án...'
                : isFlipped
                  ? 'Úp lại mặt trước'
                  : 'Lật thẻ xem đáp án'}
            </span>
          </button>

          <span className="hidden text-xs text-[var(--ink-muted)] sm:inline">
            Phím tắt: <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11px]">Space</kbd> để lật thẻ
          </span>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-[10px] border border-[var(--state-wrong)] bg-[var(--state-wrong-soft)] px-4 py-3 text-sm font-medium text-[var(--state-wrong)]"
        >
          {errorMessage}
        </div>
      )}

      {ratedNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-[10px] border border-[var(--state-correct)] bg-[var(--state-correct-soft)] px-4 py-2.5 text-sm font-semibold text-[var(--state-correct)]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{ratedNotice}</span>
        </div>
      )}

      {/* 3 Thumb-friendly SRS Rating Buttons shown once flipped */}
      {isFlipped && revealed && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
            Tự đánh giá mức độ nhớ (Leitner SRS)
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {SRS_BUTTONS.map((btn) => {
              const isBusy = submittingRating === btn.rating;
              return (
                <button
                  key={btn.rating}
                  type="button"
                  disabled={submittingRating !== null}
                  onClick={() => void handleRate(btn.rating)}
                  className={`flex min-h-[56px] flex-col items-center justify-center rounded-[10px] border-2 px-3 py-2.5 text-center transition-colors disabled:opacity-60 ${btn.className}`}
                >
                  <span className="flex items-center gap-1.5 text-sm font-bold">
                    {isBusy && (
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin"
                        aria-hidden="true"
                      />
                    )}
                    {btn.title}
                  </span>
                  <span className="text-xs font-medium opacity-85">
                    {btn.subtitle}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
