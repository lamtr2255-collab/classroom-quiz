'use client';

import { BookOpen, CheckCircle2, Lightbulb, XCircle } from 'lucide-react';
import type { FillBlankItemFeedbackDTO } from '@/modules/attempts';
import type { FillBlankPublicBlank, FillBlankResult } from '@/modules/grading';

const TEMPLATE_SPLIT_REGEX = /(\{\{[^}]+\}\})/g;
const PLACEHOLDER_EXTRACT_REGEX = /^\{\{([^}]+)\}\}$/;

export interface FillBlankRendererProps {
  prompt: string;
  template: string;
  blanks: FillBlankPublicBlank[];
  answers: Record<string, string>;
  onChangeBlank: (blankId: string, value: string) => void;
  disabled?: boolean;
  feedback?: FillBlankItemFeedbackDTO | null;
}

export function FillBlankRenderer({
  prompt,
  template,
  blanks,
  answers,
  onChangeBlank,
  disabled = false,
  feedback = null,
}: FillBlankRendererProps) {
  const isRevealed = feedback !== null;
  const blankMetaById = new Map<string, { index: number; hint?: string }>();
  blanks.forEach((blank, idx) => {
    blankMetaById.set(blank.id, { index: idx + 1, hint: blank.hint });
  });

  const resultByBlankId = new Map<string, FillBlankResult>();
  if (feedback) {
    for (const res of feedback.blankResults) {
      resultByBlankId.set(res.blankId, res);
    }
  }

  const segments = template.split(TEMPLATE_SPLIT_REGEX);
  const blanksWithHints = blanks
    .map((blank, idx) => ({ id: blank.id, index: idx + 1, hint: blank.hint }))
    .filter(
      (entry): entry is { id: string; index: number; hint: string } =>
        typeof entry.hint === 'string' && entry.hint.trim().length > 0
    );

  const missedBlanks = feedback
    ? feedback.blankResults.filter((res) => !res.isCorrect)
    : [];
  const matchedCount = feedback
    ? feedback.blankResults.filter((res) => res.isCorrect).length
    : 0;
  const totalBlanks = feedback ? feedback.blankResults.length : blanks.length;

  const trimmedPrompt = prompt.trim();
  const trimmedTemplate = template.trim();
  const showSeparatePrompt =
    trimmedPrompt.length > 0 && trimmedPrompt !== trimmedTemplate;

  return (
    <div className="space-y-4">
      {showSeparatePrompt && (
        <p className="max-w-[66ch] whitespace-pre-wrap break-words text-sm font-semibold text-[var(--ink-secondary)]">
          {prompt}
        </p>
      )}

      <div className="max-w-[66ch] rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-4 text-base leading-loose text-[var(--ink-primary)] sm:p-5 sm:text-[17px]">
        {segments.map((segment, segIdx) => {
          const match = segment.match(PLACEHOLDER_EXTRACT_REGEX);
          if (!match || !match[1]) {
            return (
              <span key={`txt-${segIdx}`} className="whitespace-pre-wrap">
                {segment}
              </span>
            );
          }

          const blankId = match[1];
          const meta = blankMetaById.get(blankId);
          const blankNumber = meta?.index ?? segIdx + 1;
          const blankResult = resultByBlankId.get(blankId);
          const value = answers[blankId] ?? '';

          let inputClass =
            'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] focus:border-[var(--accent-cobalt)] focus:bg-white';

          if (isRevealed && blankResult) {
            inputClass = blankResult.isCorrect
              ? 'border-[var(--state-correct)] bg-[var(--state-correct-soft)] text-[var(--state-correct)]'
              : 'border-[var(--state-wrong)] bg-[var(--state-wrong-soft)] text-[var(--state-wrong)]';
          }

          return (
            <span
              key={`blank-${blankId}-${segIdx}`}
              className="mx-1 inline-flex max-w-full items-center gap-1 align-baseline"
            >
              <input
                type="text"
                value={value}
                disabled={disabled || isRevealed}
                onChange={(event) => onChangeBlank(blankId, event.target.value)}
                aria-label={`Ô trống ${blankNumber}${meta?.hint ? ` (${meta.hint})` : ''}`}
                placeholder={meta?.hint ? meta.hint : `Ô trống ${blankNumber}`}
                autoComplete="off"
                spellCheck={false}
                className={`min-h-[44px] w-40 max-w-full rounded-[10px] border-2 px-3 py-1 text-base font-semibold transition-colors placeholder:font-normal placeholder:text-[var(--ink-muted)] disabled:cursor-default sm:w-48 ${inputClass}`}
              />
              {isRevealed && blankResult && (
                blankResult.isCorrect ? (
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-[var(--state-correct)]"
                    aria-label="Đúng"
                  />
                ) : (
                  <XCircle
                    className="h-4 w-4 shrink-0 text-[var(--state-wrong)]"
                    aria-label="Chưa đúng"
                  />
                )
              )}
            </span>
          );
        })}
      </div>

      {blanksWithHints.length > 0 && !isRevealed && (
        <div className="flex flex-wrap items-center gap-2">
          {blanksWithHints.map((item) => (
            <span
              key={item.id}
              className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs text-[var(--ink-secondary)]"
            >
              <Lightbulb
                className="h-3.5 w-3.5 shrink-0 text-[var(--state-warn)]"
                aria-hidden="true"
              />
              <span>
                Gợi ý ô {item.index}: {item.hint}
              </span>
            </span>
          ))}
        </div>
      )}

      {isRevealed && (
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {feedback.isCorrect ? (
              <span className="inline-flex items-center gap-1.5 rounded-[8px] bg-[var(--state-correct-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--state-correct)]">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Chính xác (+{feedback.pointsAwarded} điểm)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-[8px] bg-[var(--state-wrong-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--state-wrong)] tabular-nums">
                <XCircle className="h-4 w-4" aria-hidden="true" />
                Đúng {matchedCount}/{totalBlanks} ô trống (+
                {feedback.pointsAwarded}/{feedback.maxPoints} điểm)
              </span>
            )}
          </div>

          {missedBlanks.length > 0 && (
            <div className="rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-3.5">
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--ink-secondary)]">
                Đáp án chấp nhận cho ô chưa đúng
              </p>
              <ul className="mt-2 space-y-1.5 text-sm">
                {missedBlanks.map((res) => {
                  const meta = blankMetaById.get(res.blankId);
                  return (
                    <li
                      key={res.blankId}
                      className="flex flex-wrap items-baseline gap-1.5 text-[var(--ink-primary)]"
                    >
                      <span className="rounded-[8px] bg-[var(--state-wrong-soft)] px-1.5 py-0.5 text-xs font-bold text-[var(--state-wrong)] tabular-nums">
                        Ô {meta?.index ?? res.blankId}
                      </span>
                      <span className="font-semibold text-[var(--state-correct)]">
                        {res.acceptedAnswers.join(' / ')}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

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
