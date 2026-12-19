'use client';

import type { McqOptionIndex } from '@/modules/grading';
import { Check } from 'lucide-react';

export interface McqEditorValue {
  prompt: string;
  options: [string, string, string, string];
  correctIndex: McqOptionIndex;
  explanation: string;
}

export interface McqEditorProps {
  value: McqEditorValue;
  onChange: (next: McqEditorValue) => void;
  disabled?: boolean;
}

const OPTION_LABELS: readonly ['A', 'B', 'C', 'D'] = ['A', 'B', 'C', 'D'];
const OPTION_INDICES: readonly McqOptionIndex[] = [0, 1, 2, 3];

export function McqEditor({ value, onChange, disabled = false }: McqEditorProps) {
  function handleOptionTextChange(idx: McqOptionIndex, text: string) {
    const nextOptions: [string, string, string, string] = [
      value.options[0],
      value.options[1],
      value.options[2],
      value.options[3],
    ];
    nextOptions[idx] = text;
    onChange({ ...value, options: nextOptions });
  }

  return (
    <div className="space-y-5">
      <div>
        <label
          htmlFor="mcq-prompt"
          className="mb-1.5 block text-sm font-semibold text-[var(--ink-primary)]"
        >
          Nội dung câu hỏi <span className="text-[var(--state-wrong)]">*</span>
        </label>
        <textarea
          id="mcq-prompt"
          rows={3}
          disabled={disabled}
          value={value.prompt}
          onChange={(e) => onChange({ ...value, prompt: e.target.value })}
          placeholder="Nhập câu hỏi trắc nghiệm..."
          className="w-full rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none disabled:opacity-60"
        />
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-semibold text-[var(--ink-primary)]">
            4 phương án trả lời <span className="text-[var(--state-wrong)]">*</span>
          </span>
          <span className="text-xs text-[var(--ink-secondary)]">
            Chọn nút tròn để đánh dấu 1 đáp án đúng
          </span>
        </div>

        <div className="space-y-2.5" role="radiogroup" aria-label="Chọn đáp án đúng">
          {OPTION_INDICES.map((idx) => {
            const label = OPTION_LABELS[idx];
            const isCorrect = value.correctIndex === idx;
            return (
              <div
                key={label}
                className={`flex items-center gap-3 rounded-[var(--radius-control)] border p-2.5 transition-colors ${
                  isCorrect
                    ? 'border-[var(--state-correct)] bg-[var(--state-correct-soft)]'
                    : 'border-[var(--border-line)] bg-[var(--bg-surface)]'
                }`}
              >
                <label className="flex min-h-[40px] cursor-pointer items-center gap-2 pl-1">
                  <input
                    type="radio"
                    name="mcq-correct-option"
                    checked={isCorrect}
                    disabled={disabled}
                    onChange={() => onChange({ ...value, correctIndex: idx })}
                    aria-label={`Đánh dấu đáp án ${label} là đáp án đúng`}
                    className="sr-only"
                  />
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-bold transition-colors ${
                      isCorrect
                        ? 'border-[var(--state-correct)] bg-[var(--state-correct)] text-white'
                        : 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--accent-cobalt)]'
                    }`}
                  >
                    {isCorrect ? <Check className="h-4 w-4" /> : label}
                  </span>
                </label>

                <input
                  type="text"
                  disabled={disabled}
                  value={value.options[idx]}
                  onChange={(e) => handleOptionTextChange(idx, e.target.value)}
                  placeholder={`Nhập nội dung đáp án ${label}...`}
                  aria-label={`Nội dung đáp án ${label}`}
                  className="min-h-[40px] flex-1 rounded-[var(--radius-sheet)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none disabled:opacity-60"
                />

                {isCorrect && (
                  <span className="hidden shrink-0 rounded bg-[var(--state-correct)] px-2 py-0.5 text-xs font-semibold text-white sm:inline-block">
                    Đáp án đúng
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <label
          htmlFor="mcq-explanation"
          className="mb-1.5 block text-sm font-semibold text-[var(--ink-primary)]"
        >
          Giải thích (tùy chọn)
        </label>
        <textarea
          id="mcq-explanation"
          rows={2}
          disabled={disabled}
          value={value.explanation}
          onChange={(e) => onChange({ ...value, explanation: e.target.value })}
          placeholder="Giải thích lý do đáp án đúng (hiển thị cho học viên sau khi công bố đáp án)..."
          className="w-full rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none disabled:opacity-60"
        />
      </div>
    </div>
  );
}
