'use client';

import { CheckCircle2, XCircle } from 'lucide-react';

export interface TrueFalseEditorValue {
  prompt: string;
  correctValue: boolean;
}

export interface TrueFalseEditorProps {
  value: TrueFalseEditorValue;
  onChange: (next: TrueFalseEditorValue) => void;
  disabled?: boolean;
}

export function TrueFalseEditor({
  value,
  onChange,
  disabled = false,
}: TrueFalseEditorProps) {
  return (
    <div className="space-y-5">
      <div>
        <label
          htmlFor="tf-prompt"
          className="mb-1.5 block text-sm font-semibold text-[var(--ink-primary)]"
        >
          Mệnh đề khẳng định <span className="text-[var(--state-wrong)]">*</span>
        </label>
        <textarea
          id="tf-prompt"
          rows={3}
          disabled={disabled}
          value={value.prompt}
          onChange={(e) => onChange({ ...value, prompt: e.target.value })}
          placeholder="VD: Mọi hàm số khả vi tại điểm x0 đều liên tục tại điểm x0."
          className="w-full rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none disabled:opacity-60"
        />
      </div>

      <div>
        <span className="mb-2 block text-sm font-semibold text-[var(--ink-primary)]">
          Đáp án đúng của mệnh đề <span className="text-[var(--state-wrong)]">*</span>
        </span>
        <div
          className="grid grid-cols-2 gap-3"
          role="radiogroup"
          aria-label="Chọn đáp án Đúng hoặc Sai"
        >
          <button
            type="button"
            role="radio"
            aria-checked={value.correctValue === true}
            disabled={disabled}
            onClick={() => onChange({ ...value, correctValue: true })}
            className={`flex min-h-[60px] items-center justify-center gap-2.5 rounded-[var(--radius-card)] border-2 px-4 py-3 text-base font-bold transition-colors disabled:opacity-60 ${
              value.correctValue === true
                ? 'border-[var(--state-correct)] bg-[var(--state-correct-soft)] text-[var(--state-correct)]'
                : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]'
            }`}
          >
            <CheckCircle2 className="h-5 w-5" />
            <span>Đúng</span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={value.correctValue === false}
            disabled={disabled}
            onClick={() => onChange({ ...value, correctValue: false })}
            className={`flex min-h-[60px] items-center justify-center gap-2.5 rounded-[var(--radius-card)] border-2 px-4 py-3 text-base font-bold transition-colors disabled:opacity-60 ${
              value.correctValue === false
                ? 'border-[var(--state-wrong)] bg-[var(--state-wrong-soft)] text-[var(--state-wrong)]'
                : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]'
            }`}
          >
            <XCircle className="h-5 w-5" />
            <span>Sai</span>
          </button>
        </div>
      </div>
    </div>
  );
}
