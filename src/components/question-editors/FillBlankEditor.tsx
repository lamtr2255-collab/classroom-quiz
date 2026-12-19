'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import { extractBlankIdsFromTemplate } from '@/modules/grading';
import { AlertCircle, Plus, X } from 'lucide-react';

export interface FillBlankRuleDraft {
  id: string;
  hint: string;
  accepted: string[];
  caseSensitive: boolean;
  ignoreDiacritics: boolean;
}

export interface FillBlankEditorValue {
  prompt: string;
  template: string;
  blanks: FillBlankRuleDraft[];
  explanation: string;
}

export interface FillBlankEditorProps {
  value: FillBlankEditorValue;
  onChange: (next: FillBlankEditorValue) => void;
  disabled?: boolean;
}

const VALID_BLANK_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function syncBlanksWithTemplate(
  template: string,
  currentBlanks: FillBlankRuleDraft[]
): FillBlankRuleDraft[] {
  const rawIds = extractBlankIdsFromTemplate(template);
  const uniqueValidIds: string[] = [];
  const seen = new Set<string>();

  for (const id of rawIds) {
    if (VALID_BLANK_ID_REGEX.test(id) && !seen.has(id)) {
      seen.add(id);
      uniqueValidIds.push(id);
    }
  }

  const existingById = new Map<string, FillBlankRuleDraft>();
  for (const blank of currentBlanks) {
    existingById.set(blank.id, blank);
  }

  return uniqueValidIds.map((id) => {
    const existing = existingById.get(id);
    if (existing) return existing;
    return {
      id,
      hint: '',
      accepted: [],
      caseSensitive: false,
      ignoreDiacritics: false,
    };
  });
}

function getNextBlankId(template: string): string {
  const existingIds = new Set(extractBlankIdsFromTemplate(template));
  let counter = 1;
  while (existingIds.has(`blank_${counter}`)) {
    counter += 1;
  }
  return `blank_${counter}`;
}

function renderTemplateSegments(
  template: string,
  blanks: FillBlankRuleDraft[]
) {
  const hintById = new Map<string, string>();
  for (const b of blanks) {
    hintById.set(b.id, b.hint.trim());
  }

  const parts = template.split(/(\{\{[^{}]+\}\})/g);
  return parts.map((part, idx) => {
    const match = part.match(/^\{\{([^{}]+)\}\}$/);
    if (!match || !match[1]) {
      return (
        <span key={idx} className="whitespace-pre-wrap">
          {part}
        </span>
      );
    }

    const blankId = match[1];
    const hint = hintById.get(blankId);
    return (
      <span
        key={idx}
        className="mx-1 inline-flex items-center rounded-[var(--radius-sheet)] border-b-2 border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--accent-cobalt-dark)]"
      >
        {hint ? hint : blankId}
      </span>
    );
  });
}

export function FillBlankEditor({
  value,
  onChange,
  disabled = false,
}: FillBlankEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [synonymDrafts, setSynonymDrafts] = useState<Record<string, string>>({});

  const templateIds = extractBlankIdsFromTemplate(value.template);
  const duplicateIds = Array.from(
    new Set(templateIds.filter((id, i) => templateIds.indexOf(id) !== i))
  );

  function handleTemplateChange(nextTemplate: string) {
    const syncedBlanks = syncBlanksWithTemplate(nextTemplate, value.blanks);
    onChange({
      ...value,
      template: nextTemplate,
      blanks: syncedBlanks,
    });
  }

  function handleInsertBlank() {
    const nextId = getNextBlankId(value.template);
    const token = `{{${nextId}}}`;
    const el = textareaRef.current;

    let nextTemplate: string;
    let nextCursorPos: number;

    if (el) {
      const start = el.selectionStart ?? value.template.length;
      const end = el.selectionEnd ?? value.template.length;
      const before = value.template.slice(0, start);
      const after = value.template.slice(end);
      const padLeft = before.length > 0 && !/\s$/.test(before) ? ' ' : '';
      const padRight = after.length > 0 && !/^\s/.test(after) ? ' ' : '';
      nextTemplate = `${before}${padLeft}${token}${padRight}${after}`;
      nextCursorPos = start + padLeft.length + token.length + padRight.length;
    } else {
      const pad =
        value.template.length > 0 && !/\s$/.test(value.template) ? ' ' : '';
      nextTemplate = `${value.template}${pad}${token}`;
      nextCursorPos = nextTemplate.length;
    }

    const syncedBlanks = syncBlanksWithTemplate(nextTemplate, value.blanks);
    onChange({
      ...value,
      template: nextTemplate,
      blanks: syncedBlanks,
    });

    if (el) {
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(nextCursorPos, nextCursorPos);
      });
    }
  }

  function updateBlank(
    blankId: string,
    updater: (blank: FillBlankRuleDraft) => FillBlankRuleDraft
  ) {
    onChange({
      ...value,
      blanks: value.blanks.map((blank) =>
        blank.id === blankId ? updater(blank) : blank
      ),
    });
  }

  function commitSynonyms(blankId: string, rawInput: string) {
    const parts = rawInput
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (parts.length === 0) return;

    updateBlank(blankId, (blank) => ({
      ...blank,
      accepted: Array.from(new Set([...blank.accepted, ...parts])),
    }));

    setSynonymDrafts((prev) => ({ ...prev, [blankId]: '' }));
  }

  function handleSynonymKeyDown(
    blankId: string,
    event: KeyboardEvent<HTMLInputElement>
  ) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      commitSynonyms(blankId, synonymDrafts[blankId] ?? '');
    }
  }

  function removeSynonym(blankId: string, synonymToRemove: string) {
    updateBlank(blankId, (blank) => ({
      ...blank,
      accepted: blank.accepted.filter((item) => item !== synonymToRemove),
    }));
  }

  return (
    <div className="space-y-5">
      <div>
        <label
          htmlFor="fb-prompt"
          className="mb-1.5 block text-sm font-semibold text-[var(--ink-primary)]"
        >
          Yêu cầu ngắn (tùy chọn)
        </label>
        <input
          id="fb-prompt"
          type="text"
          disabled={disabled}
          value={value.prompt}
          onChange={(e) => onChange({ ...value, prompt: e.target.value })}
          placeholder="VD: Điền từ thích hợp vào chỗ trống (để trống sẽ tự dùng mẫu câu bên dưới)"
          className="min-h-[42px] w-full rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none disabled:opacity-60"
        />
      </div>

      <div>
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="fb-template"
            className="text-sm font-semibold text-[var(--ink-primary)]"
          >
            Mẫu câu có chỗ trống <span className="text-[var(--state-wrong)]">*</span>
          </label>
          <button
            type="button"
            disabled={disabled}
            onClick={handleInsertBlank}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-cobalt-dark)] transition-colors hover:bg-[var(--accent-cobalt)] hover:text-white disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Chèn chỗ trống</span>
          </button>
        </div>

        <textarea
          ref={textareaRef}
          id="fb-template"
          rows={3}
          disabled={disabled}
          value={value.template}
          onChange={(e) => handleTemplateChange(e.target.value)}
          placeholder="VD: Thủ đô của Việt Nam là {{blank_1}}, nằm bên dòng sông {{blank_2}}."
          className="w-full rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none disabled:opacity-60"
        />

        {duplicateIds.length > 0 && (
          <div className="mt-2 flex items-center gap-2 rounded-[var(--radius-control)] border border-[var(--state-wrong)] bg-[var(--state-wrong-soft)] px-3 py-2 text-xs text-[var(--state-wrong)]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>
              Chỗ trống bị trùng lặp trong mẫu câu: {duplicateIds.join(', ')}. Mỗi chỗ trống cần 1 mã riêng biệt.
            </span>
          </div>
        )}
      </div>

      {/* Live Inline Student Preview */}
      {value.template.trim().length > 0 && (
        <div className="rounded-[var(--radius-card)] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-4">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
            Xem trước hiển thị học viên
          </p>
          <div className="max-w-[66ch] text-sm leading-relaxed text-[var(--ink-primary)]">
            {renderTemplateSegments(value.template, value.blanks)}
          </div>
        </div>
      )}

      {/* Per-blank answer rules */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-[var(--ink-primary)]">
            Quy tắc chấm điểm từng chỗ trống ({value.blanks.length})
          </span>
          <span className="text-xs text-[var(--ink-secondary)]">
            Nhập từ đồng nghĩa rồi nhấn Enter hoặc dấu phẩy (,)
          </span>
        </div>

        {value.blanks.length === 0 ? (
          <div className="rounded-[var(--radius-control)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-5 text-center text-sm text-[var(--ink-secondary)]">
            Chưa có chỗ trống nào. Nhấn <strong>+ Chèn chỗ trống</strong> hoặc gõ{' '}
            <code className="rounded bg-white px-1.5 py-0.5 text-xs">{'{{blank_1}}'}</code> vào mẫu câu phía trên.
          </div>
        ) : (
          <div className="space-y-3">
            {value.blanks.map((blank) => {
              const draftText = synonymDrafts[blank.id] ?? '';
              return (
                <div
                  key={blank.id}
                  className="rounded-[var(--radius-card)] border border-[var(--border-line)] bg-[var(--bg-surface)] p-4"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded bg-[var(--accent-cobalt-soft)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--accent-cobalt-dark)]">
                      {`{{${blank.id}}}`}
                    </span>
                    <span className="text-xs text-[var(--ink-secondary)] tabular-nums">
                      {blank.accepted.length} đáp án chấp nhận
                    </span>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                        Đáp án đúng / từ đồng nghĩa <span className="text-[var(--state-wrong)]">*</span>
                      </label>
                      {blank.accepted.length > 0 && (
                        <div className="mb-2 flex flex-wrap gap-1.5">
                          {blank.accepted.map((syn) => (
                            <span
                              key={syn}
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--state-correct)] bg-[var(--state-correct-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--state-correct)]"
                            >
                              <span>{syn}</span>
                              <button
                                type="button"
                                disabled={disabled}
                                onClick={() => removeSynonym(blank.id, syn)}
                                aria-label={`Xóa đáp án ${syn}`}
                                className="rounded-full p-0.5 hover:bg-black/10"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          disabled={disabled}
                          value={draftText}
                          onChange={(e) =>
                            setSynonymDrafts((prev) => ({
                              ...prev,
                              [blank.id]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => handleSynonymKeyDown(blank.id, e)}
                          onBlur={() => {
                            if (draftText.trim().length > 0) {
                              commitSynonyms(blank.id, draftText);
                            }
                          }}
                          placeholder="Nhập đáp án đúng (VD: Hà Nội, Ha Noi) rồi nhấn Enter..."
                          className="min-h-[40px] flex-1 rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none disabled:opacity-60"
                        />
                        <button
                          type="button"
                          disabled={disabled || draftText.trim().length === 0}
                          onClick={() => commitSynonyms(blank.id, draftText)}
                          className="min-h-[40px] rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-cobalt)] disabled:opacity-50"
                        >
                          Thêm
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                        Gợi ý hiển thị trong ô trống (tùy chọn)
                      </label>
                      <input
                        type="text"
                        disabled={disabled}
                        value={blank.hint}
                        onChange={(e) =>
                          updateBlank(blank.id, (b) => ({
                            ...b,
                            hint: e.target.value,
                          }))
                        }
                        placeholder="VD: Tên thành phố 2 tiếng"
                        className="min-h-[38px] w-full rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none disabled:opacity-60"
                      />
                    </div>

                    <div className="flex flex-wrap gap-5 pt-1">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--ink-primary)]">
                        <input
                          type="checkbox"
                          disabled={disabled}
                          checked={blank.caseSensitive}
                          onChange={(e) =>
                            updateBlank(blank.id, (b) => ({
                              ...b,
                              caseSensitive: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent-cobalt)]"
                        />
                        <span>Phân biệt HOA/thường</span>
                      </label>

                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--ink-primary)]">
                        <input
                          type="checkbox"
                          disabled={disabled}
                          checked={blank.ignoreDiacritics}
                          onChange={(e) =>
                            updateBlank(blank.id, (b) => ({
                              ...b,
                              ignoreDiacritics: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent-cobalt)]"
                        />
                        <span>Bỏ qua dấu tiếng Việt</span>
                      </label>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div>
        <label
          htmlFor="fb-explanation"
          className="mb-1.5 block text-sm font-semibold text-[var(--ink-primary)]"
        >
          Giải thích (tùy chọn)
        </label>
        <textarea
          id="fb-explanation"
          rows={2}
          disabled={disabled}
          value={value.explanation}
          onChange={(e) => onChange({ ...value, explanation: e.target.value })}
          placeholder="Giải thích bổ sung cho học viên sau khi công bố đáp án..."
          className="w-full rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none disabled:opacity-60"
        />
      </div>
    </div>
  );
}
