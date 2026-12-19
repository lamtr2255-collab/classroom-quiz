'use client';

import { useState } from 'react';
import { RotateCw } from 'lucide-react';

export interface FlashcardEditorValue {
  front: string;
  hint: string;
  back: string;
  example: string;
}

export interface FlashcardEditorProps {
  value: FlashcardEditorValue;
  onChange: (next: FlashcardEditorValue) => void;
  disabled?: boolean;
}

export function FlashcardEditor({
  value,
  onChange,
  disabled = false,
}: FlashcardEditorProps) {
  const [isFlipped, setIsFlipped] = useState(false);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-7">
        <div>
          <label
            htmlFor="fc-front"
            className="mb-1.5 block text-sm font-semibold text-[var(--ink-primary)]"
          >
            Mặt trước (Thuật ngữ / Câu hỏi){' '}
            <span className="text-[var(--state-wrong)]">*</span>
          </label>
          <textarea
            id="fc-front"
            rows={2}
            disabled={disabled}
            value={value.front}
            onChange={(e) => onChange({ ...value, front: e.target.value })}
            placeholder="VD: Photosynthesis"
            className="w-full rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none disabled:opacity-60"
          />
        </div>

        <div>
          <label
            htmlFor="fc-hint"
            className="mb-1.5 block text-sm font-semibold text-[var(--ink-primary)]"
          >
            Gợi ý mặt trước (tùy chọn)
          </label>
          <input
            id="fc-hint"
            type="text"
            disabled={disabled}
            value={value.hint}
            onChange={(e) => onChange({ ...value, hint: e.target.value })}
            placeholder="VD: Quá trình sinh học xảy ra ở lục lạp"
            className="min-h-[42px] w-full rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none disabled:opacity-60"
          />
        </div>

        <div>
          <label
            htmlFor="fc-back"
            className="mb-1.5 block text-sm font-semibold text-[var(--ink-primary)]"
          >
            Mặt sau (Định nghĩa / Đáp án){' '}
            <span className="text-[var(--state-wrong)]">*</span>
          </label>
          <textarea
            id="fc-back"
            rows={3}
            disabled={disabled}
            value={value.back}
            onChange={(e) => onChange({ ...value, back: e.target.value })}
            placeholder="VD: Quang hợp — quá trình thực vật dùng ánh sáng để tổng hợp chất hữu cơ."
            className="w-full rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none disabled:opacity-60"
          />
        </div>

        <div>
          <label
            htmlFor="fc-example"
            className="mb-1.5 block text-sm font-semibold text-[var(--ink-primary)]"
          >
            Ví dụ minh họa (tùy chọn)
          </label>
          <textarea
            id="fc-example"
            rows={2}
            disabled={disabled}
            value={value.example}
            onChange={(e) => onChange({ ...value, example: e.target.value })}
            placeholder="VD: Plants use photosynthesis to convert sunlight into chemical energy."
            className="w-full rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none disabled:opacity-60"
          />
        </div>
      </div>

      {/* Interactive Flip Preview Card */}
      <div className="flex flex-col lg:col-span-5">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
            Xem trước thẻ học
          </span>
          <button
            type="button"
            onClick={() => setIsFlipped((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-cobalt)] hover:border-[var(--accent-cobalt)]"
          >
            <RotateCw className="h-3.5 w-3.5" />
            <span>{isFlipped ? 'Xem mặt trước' : 'Lật mặt sau'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setIsFlipped((prev) => !prev)}
          aria-label="Lật thẻ Flashcard xem trước"
          className={`flex min-h-[240px] flex-1 flex-col justify-between rounded-[var(--radius-card)] border-2 p-5 text-left transition-colors ${
            isFlipped
              ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)]'
              : 'border-[var(--border-strong)] bg-[var(--bg-surface)]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`rounded px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                isFlipped
                  ? 'bg-[var(--accent-cobalt)] text-white'
                  : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
              }`}
            >
              {isFlipped ? 'Mặt sau' : 'Mặt trước'}
            </span>
            <span className="text-[11px] text-[var(--ink-muted)]">
              Nhấn để lật thẻ
            </span>
          </div>

          <div className="my-4 space-y-2.5">
            {!isFlipped ? (
              <>
                <p className="font-serif text-lg font-semibold leading-snug text-[var(--ink-primary)] whitespace-pre-wrap">
                  {value.front.trim() || 'Nhập nội dung mặt trước...'}
                </p>
                {value.hint.trim().length > 0 && (
                  <p className="rounded-[var(--radius-sheet)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs text-[var(--ink-secondary)]">
                    Gợi ý: {value.hint}
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="text-sm font-medium leading-relaxed text-[var(--ink-primary)] whitespace-pre-wrap">
                  {value.back.trim() || 'Nhập nội dung mặt sau...'}
                </p>
                {value.example.trim().length > 0 && (
                  <p className="border-l-2 border-[var(--accent-cobalt)] pl-3 text-xs italic text-[var(--ink-secondary)] whitespace-pre-wrap">
                    Ví dụ: {value.example}
                  </p>
                )}
              </>
            )}
          </div>

          <p className="text-[11px] text-[var(--ink-muted)]">
            Thẻ Flashcard được ôn tập bằng lộ trình SRS (không tính vào điểm bài thi).
          </p>
        </button>
      </div>
    </div>
  );
}
