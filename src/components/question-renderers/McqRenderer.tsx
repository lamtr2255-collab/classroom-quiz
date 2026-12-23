'use client';

import { BookOpen, CheckCircle2, XCircle } from 'lucide-react';
import type { McqItemFeedbackDTO } from '@/modules/attempts';
import type { McqOptionIndex } from '@/modules/grading';

const OPTION_LABELS: readonly ['A', 'B', 'C', 'D'] = ['A', 'B', 'C', 'D'];
const OPTION_INDICES: readonly McqOptionIndex[] = [0, 1, 2, 3];

export interface McqRendererProps {
  prompt: string;
  options: [string, string, string, string];
  selectedIndex: McqOptionIndex | null;
  onSelect: (index: McqOptionIndex) => void;
  disabled?: boolean;
  feedback?: McqItemFeedbackDTO | null;
}

export function McqRenderer({
  prompt,
  options,
  selectedIndex,
  onSelect,
  disabled = false,
  feedback = null,
}: McqRendererProps) {
  const isRevealed = feedback !== null;
  const correctIndex = feedback ? feedback.correctAnswer.correctIndex : null;

  return (
    <div className="space-y-4">
      <div className="max-w-[66ch] whitespace-pre-wrap break-words text-base font-medium leading-relaxed text-[var(--ink-primary)] sm:text-[17px]">
        {prompt}
      </div>

      <div
        role="radiogroup"
        aria-label="Các phương án trắc nghiệm"
        className="space-y-2.5"
      >
        {OPTION_INDICES.map((index) => {
          const label = OPTION_LABELS[index];
          const text = options[index];
          const isSelected = selectedIndex === index;
          const isCorrectChoice = isRevealed && correctIndex === index;
          const isWrongChoice =
            isRevealed && isSelected && correctIndex !== index;

          let containerClass =
            'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[var(--accent-cobalt)] hover:bg-[var(--bg-subtle)]';
          let badgeClass =
            'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--ink-primary)]';

          if (isCorrectChoice) {
            containerClass =
              'border-[var(--state-correct)] bg-[var(--state-correct-soft)] text-[var(--ink-primary)]';
            badgeClass =
              'border-[var(--state-correct)] bg-[var(--state-correct)] text-white';
          } else if (isWrongChoice) {
            containerClass =
              'border-[var(--state-wrong)] bg-[var(--state-wrong-soft)] text-[var(--ink-primary)]';
            badgeClass =
              'border-[var(--state-wrong)] bg-[var(--state-wrong)] text-white';
          } else if (isRevealed) {
            containerClass =
              'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] opacity-75';
            badgeClass =
              'border-[var(--border-line)] bg-[var(--bg-subtle)] text-[var(--ink-muted)]';
          } else if (isSelected) {
            containerClass =
              'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--ink-primary)] shadow-[inset_0_0_0_1px_var(--accent-cobalt)]';
            badgeClass =
              'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)] text-white';
          }

          return (
            <button
              key={label}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled || isRevealed}
              onClick={() => onSelect(index)}
              className={`group flex min-h-[52px] w-full items-center gap-3 rounded-[10px] border px-3.5 py-3 text-left transition-colors disabled:cursor-default ${containerClass}`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-bold tabular-nums transition-colors ${badgeClass}`}
              >
                {label}
              </span>

              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words text-sm leading-snug sm:text-[15px]">
                {text}
              </span>

              {isCorrectChoice && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-[8px] bg-[var(--state-correct)] px-2 py-0.5 text-xs font-semibold text-white">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Đáp án đúng
                </span>
              )}

              {isWrongChoice && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-[8px] bg-[var(--state-wrong)] px-2 py-0.5 text-xs font-semibold text-white">
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Bạn chọn
                </span>
              )}
            </button>
          );
        })}
      </div>

      {isRevealed && (
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {feedback.isCorrect ? (
              <span className="inline-flex items-center gap-1.5 rounded-[8px] bg-[var(--state-correct-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--state-correct)]">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Chính xác (+{feedback.pointsAwarded} điểm)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-[8px] bg-[var(--state-wrong-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--state-wrong)]">
                <XCircle className="h-4 w-4" aria-hidden="true" />
                Chưa đúng — Đáp án đúng là{' '}
                {OPTION_LABELS[feedback.correctAnswer.correctIndex]}
              </span>
            )}
          </div>

          {feedback.explanation && (
            <div className="rounded-[10px] border border-[var(--border-line)] border-l-[3px] border-l-[var(--accent-cobalt)] bg-[var(--bg-subtle)] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--accent-cobalt)]">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Giải thích</span>
              </div>
              <p className="mt-1.5 max-w-[66ch] whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--ink-primary)]">
                {feedback.explanation}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
