'use client';

import { CheckCircle2, XCircle } from 'lucide-react';

export interface TrueFalseFeedbackView {
  isCorrect: boolean;
  correctValue: boolean;
}

export interface TrueFalseRendererProps {
  prompt: string;
  selectedValue: boolean | null;
  onSelect: (value: boolean) => void;
  disabled?: boolean;
  feedback?: TrueFalseFeedbackView | null;
}

const CHOICES: ReadonlyArray<{
  value: boolean;
  label: string;
  shortcut: string;
}> = [
  { value: true, label: 'Đúng', shortcut: 'Đ' },
  { value: false, label: 'Sai', shortcut: 'S' },
];

export function TrueFalseRenderer({
  prompt,
  selectedValue,
  onSelect,
  disabled = false,
  feedback = null,
}: TrueFalseRendererProps) {
  const isRevealed = feedback !== null;

  return (
    <div className="space-y-4">
      <div className="max-w-[66ch] whitespace-pre-wrap break-words text-base font-medium leading-relaxed text-[var(--ink-primary)] sm:text-[17px]">
        {prompt}
      </div>

      <div
        role="radiogroup"
        aria-label="Lựa chọn Đúng hoặc Sai"
        className="grid grid-cols-2 gap-3"
      >
        {CHOICES.map((choice) => {
          const isSelected = selectedValue === choice.value;
          const isCorrectOption =
            isRevealed && feedback.correctValue === choice.value;
          const isWrongSelected =
            isRevealed && isSelected && feedback.correctValue !== choice.value;

          let cardClass =
            'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[var(--accent-cobalt)] hover:bg-[var(--bg-subtle)]';
          let keyClass =
            'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]';

          if (isCorrectOption) {
            cardClass =
              'border-[var(--state-correct)] bg-[var(--state-correct-soft)] text-[var(--state-correct)]';
            keyClass =
              'border-[var(--state-correct)] bg-[var(--state-correct)] text-white';
          } else if (isWrongSelected) {
            cardClass =
              'border-[var(--state-wrong)] bg-[var(--state-wrong-soft)] text-[var(--state-wrong)]';
            keyClass =
              'border-[var(--state-wrong)] bg-[var(--state-wrong)] text-white';
          } else if (isRevealed) {
            cardClass =
              'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] opacity-70';
            keyClass =
              'border-[var(--border-line)] bg-[var(--bg-subtle)] text-[var(--ink-muted)]';
          } else if (isSelected) {
            cardClass =
              'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt-dark)] shadow-[inset_0_0_0_1px_var(--accent-cobalt)]';
            keyClass =
              'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)] text-white';
          }

          return (
            <button
              key={choice.label}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled || isRevealed}
              onClick={() => onSelect(choice.value)}
              className={`flex min-h-[60px] items-center justify-center gap-3 rounded-[10px] border px-4 py-3 text-base font-bold transition-colors disabled:cursor-default ${cardClass}`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${keyClass}`}
              >
                {choice.shortcut}
              </span>
              <span>{choice.label}</span>
              {isCorrectOption && (
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-[var(--state-correct)]"
                  aria-hidden="true"
                />
              )}
              {isWrongSelected && (
                <XCircle
                  className="h-4 w-4 shrink-0 text-[var(--state-wrong)]"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      {isRevealed && (
        <div className="pt-1">
          {feedback.isCorrect ? (
            <span className="inline-flex items-center gap-1.5 rounded-[8px] bg-[var(--state-correct-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--state-correct)]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Chính xác
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-[8px] bg-[var(--state-wrong-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--state-wrong)]">
              <XCircle className="h-4 w-4" aria-hidden="true" />
              Chưa đúng — Đáp án đúng: {feedback.correctValue ? 'Đúng' : 'Sai'}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
