'use client';

import { useEffect, useState, type FormEvent } from 'react';
import type { QuestionItemType } from '@/modules/grading';
import type {
  CreateQuestionInput,
  QuestionBankItem,
  QuestionDifficulty,
} from '@/modules/question-bank';
import {
  AlertCircle,
  CheckSquare,
  Layers,
  ListChecks,
  Loader2,
  PenLine,
  X,
} from 'lucide-react';
import { FillBlankEditor, type FillBlankEditorValue } from './FillBlankEditor';
import { FlashcardEditor, type FlashcardEditorValue } from './FlashcardEditor';
import { McqEditor, type McqEditorValue } from './McqEditor';
import { TrueFalseEditor, type TrueFalseEditorValue } from './TrueFalseEditor';

export interface QuestionEditorModalProps {
  open: boolean;
  initialItem?: QuestionBankItem | null;
  existingTopics: string[];
  onClose: () => void;
  onSaved: (item: QuestionBankItem, isEdit: boolean) => void;
}

const DEFAULT_MCQ: McqEditorValue = {
  prompt: '',
  options: ['', '', '', ''],
  correctIndex: 0,
  explanation: '',
};

const DEFAULT_TF: TrueFalseEditorValue = {
  prompt: '',
  correctValue: true,
};

const DEFAULT_FILL: FillBlankEditorValue = {
  prompt: '',
  template: '',
  blanks: [],
  explanation: '',
};

const DEFAULT_FLASHCARD: FlashcardEditorValue = {
  front: '',
  hint: '',
  back: '',
  example: '',
};

const TYPE_OPTIONS: ReadonlyArray<{
  value: QuestionItemType;
  label: string;
  shortLabel: string;
  Icon: typeof ListChecks;
}> = [
  {
    value: 'mcq',
    label: 'Trắc nghiệm 4 đáp án',
    shortLabel: 'Trắc nghiệm',
    Icon: ListChecks,
  },
  {
    value: 'true_false',
    label: 'Đúng / Sai',
    shortLabel: 'Đúng / Sai',
    Icon: CheckSquare,
  },
  {
    value: 'fill_blank',
    label: 'Điền từ',
    shortLabel: 'Điền từ',
    Icon: PenLine,
  },
  {
    value: 'flashcard',
    label: 'Flashcard',
    shortLabel: 'Flashcard',
    Icon: Layers,
  },
];

function parseTagsInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[,;]/)
        .map((t) => t.trim())
        .filter((t) => t.length > 0)
    )
  );
}

export function QuestionEditorModal({
  open,
  initialItem = null,
  existingTopics,
  onClose,
  onSaved,
}: QuestionEditorModalProps) {
  const isEdit = Boolean(initialItem);

  const [itemType, setItemType] = useState<QuestionItemType>('mcq');
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState<QuestionDifficulty>('medium');
  const [tagsText, setTagsText] = useState('');

  const [mcqDraft, setMcqDraft] = useState<McqEditorValue>(DEFAULT_MCQ);
  const [tfDraft, setTfDraft] = useState<TrueFalseEditorValue>(DEFAULT_TF);
  const [fillDraft, setFillDraft] = useState<FillBlankEditorValue>(DEFAULT_FILL);
  const [flashcardDraft, setFlashcardDraft] =
    useState<FlashcardEditorValue>(DEFAULT_FLASHCARD);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    setErrorMessage(null);
    setSubmitting(false);

    if (!initialItem) {
      setItemType('mcq');
      setTopic('');
      setDifficulty('medium');
      setTagsText('');
      setMcqDraft(DEFAULT_MCQ);
      setTfDraft(DEFAULT_TF);
      setFillDraft(DEFAULT_FILL);
      setFlashcardDraft(DEFAULT_FLASHCARD);
      return;
    }

    setItemType(initialItem.itemType);
    setTopic(initialItem.topic);
    setDifficulty(initialItem.difficulty);
    setTagsText(initialItem.tags.join(', '));
    setMcqDraft(DEFAULT_MCQ);
    setTfDraft(DEFAULT_TF);
    setFillDraft(DEFAULT_FILL);
    setFlashcardDraft(DEFAULT_FLASHCARD);

    switch (initialItem.itemType) {
      case 'mcq':
        setMcqDraft({
          prompt: initialItem.prompt,
          options: [
            initialItem.publicPayload.options[0],
            initialItem.publicPayload.options[1],
            initialItem.publicPayload.options[2],
            initialItem.publicPayload.options[3],
          ],
          correctIndex: initialItem.answerPayload.correctIndex,
          explanation: initialItem.explanation ?? '',
        });
        break;
      case 'true_false':
        setTfDraft({
          prompt: initialItem.prompt,
          correctValue: initialItem.answerPayload.correctValue,
        });
        break;
      case 'fill_blank': {
        const answerById = new Map(
          initialItem.answerPayload.blanks.map((rule) => [rule.id, rule])
        );
        setFillDraft({
          prompt:
            initialItem.prompt === initialItem.publicPayload.template
              ? ''
              : initialItem.prompt,
          template: initialItem.publicPayload.template,
          blanks: initialItem.publicPayload.blanks.map((pubBlank) => {
            const rule = answerById.get(pubBlank.id);
            return {
              id: pubBlank.id,
              hint: pubBlank.hint ?? '',
              accepted: rule ? [...rule.accepted] : [],
              caseSensitive: rule?.caseSensitive ?? false,
              ignoreDiacritics: rule?.ignoreDiacritics ?? false,
            };
          }),
          explanation: initialItem.explanation ?? '',
        });
        break;
      }
      case 'flashcard':
        setFlashcardDraft({
          front: initialItem.publicPayload.front,
          hint: initialItem.publicPayload.hint ?? '',
          back: initialItem.answerPayload.back,
          example: initialItem.answerPayload.example ?? '',
        });
        break;
    }
  }, [open, initialItem]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  function buildPayload(): { data?: CreateQuestionInput; error?: string } {
    const cleanTopic = topic.trim();
    const cleanTags = parseTagsInput(tagsText);

    switch (itemType) {
      case 'mcq': {
        const prompt = mcqDraft.prompt.trim();
        if (!prompt) {
          return { error: 'Vui lòng nhập nội dung câu hỏi trắc nghiệm.' };
        }
        const trimmedOptions = mcqDraft.options.map((opt) => opt.trim());
        if (trimmedOptions.some((opt) => opt.length === 0)) {
          return {
            error: 'Câu hỏi trắc nghiệm bắt buộc đủ 4 phương án A, B, C, D không để trống.',
          };
        }
        const cleanExplanation = mcqDraft.explanation.trim();
        return {
          data: {
            itemType: 'mcq',
            topic: cleanTopic,
            tags: cleanTags,
            difficulty,
            prompt,
            publicPayload: {
              options: [
                trimmedOptions[0] ?? '',
                trimmedOptions[1] ?? '',
                trimmedOptions[2] ?? '',
                trimmedOptions[3] ?? '',
              ],
            },
            answerPayload: {
              correctIndex: mcqDraft.correctIndex,
            },
            explanation: cleanExplanation.length > 0 ? cleanExplanation : null,
          },
        };
      }

      case 'true_false': {
        const prompt = tfDraft.prompt.trim();
        if (!prompt) {
          return { error: 'Vui lòng nhập mệnh đề khẳng định cho câu Đúng/Sai.' };
        }
        return {
          data: {
            itemType: 'true_false',
            topic: cleanTopic,
            tags: cleanTags,
            difficulty,
            prompt,
            publicPayload: {},
            answerPayload: {
              correctValue: tfDraft.correctValue,
            },
            explanation: null,
          },
        };
      }

      case 'fill_blank': {
        const template = fillDraft.template.trim();
        if (!template) {
          return { error: 'Vui lòng nhập mẫu câu có chỗ trống.' };
        }
        if (fillDraft.blanks.length === 0) {
          return {
            error:
              'Mẫu câu điền từ cần ít nhất 1 chỗ trống (nhấn "+ Chèn chỗ trống").',
          };
        }
        for (const blank of fillDraft.blanks) {
          if (blank.accepted.length === 0) {
            return {
              error: `Chỗ trống {{${blank.id}}} cần ít nhất 1 đáp án đúng.`,
            };
          }
        }
        const prompt = fillDraft.prompt.trim() || template;
        const cleanExplanation = fillDraft.explanation.trim();

        return {
          data: {
            itemType: 'fill_blank',
            topic: cleanTopic,
            tags: cleanTags,
            difficulty,
            prompt,
            publicPayload: {
              template,
              blanks: fillDraft.blanks.map((b) => {
                const cleanHint = b.hint.trim();
                return cleanHint.length > 0
                  ? { id: b.id, hint: cleanHint }
                  : { id: b.id };
              }),
            },
            answerPayload: {
              blanks: fillDraft.blanks.map((b) => ({
                id: b.id,
                accepted: b.accepted,
                caseSensitive: b.caseSensitive,
                ignoreDiacritics: b.ignoreDiacritics,
              })),
            },
            explanation: cleanExplanation.length > 0 ? cleanExplanation : null,
          },
        };
      }

      case 'flashcard': {
        const front = flashcardDraft.front.trim();
        const back = flashcardDraft.back.trim();
        if (!front) {
          return { error: 'Vui lòng nhập nội dung Mặt trước của Flashcard.' };
        }
        if (!back) {
          return { error: 'Vui lòng nhập nội dung Mặt sau của Flashcard.' };
        }
        const cleanHint = flashcardDraft.hint.trim();
        const cleanExample = flashcardDraft.example.trim();

        return {
          data: {
            itemType: 'flashcard',
            topic: cleanTopic,
            tags: cleanTags,
            difficulty,
            prompt: front,
            publicPayload:
              cleanHint.length > 0 ? { front, hint: cleanHint } : { front },
            answerPayload:
              cleanExample.length > 0
                ? { back, example: cleanExample }
                : { back },
            explanation: null,
          },
        };
      }
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const built = buildPayload();
    if (built.error || !built.data) {
      setErrorMessage(built.error ?? 'Dữ liệu câu hỏi chưa đầy đủ.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint =
        isEdit && initialItem
          ? `/api/questions/${initialItem.id}`
          : '/api/questions';
      const method = isEdit ? 'PATCH' : 'POST';

      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(built.data),
      });

      const body = (await response.json().catch(() => null)) as {
        item?: QuestionBankItem;
        error?: string;
      } | null;

      if (!response.ok || !body?.item) {
        setErrorMessage(
          body?.error ?? 'Không thể lưu câu hỏi. Vui lòng kiểm tra lại dữ liệu.'
        );
        return;
      }

      onSaved(body.item, isEdit);
      onClose();
    } catch {
      setErrorMessage('Lỗi kết nối máy chủ. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#13263a]/50 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="question-editor-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-line)] bg-[var(--bg-subtle)] px-5 py-4">
          <div>
            <h2
              id="question-editor-title"
              className="font-serif text-xl font-bold text-[var(--ink-primary)]"
            >
              {isEdit ? 'Chỉnh sửa câu hỏi' : 'Tạo câu hỏi mới'}
            </h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Chọn đúng dạng câu hỏi và hoàn thiện nội dung trước khi lưu vào kho.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] border border-transparent text-[var(--ink-secondary)] hover:border-[var(--border-line)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)] disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
            {/* 4-Type Switcher */}
            <div>
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
                Dạng nội dung
              </span>
              <div
                className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                role="tablist"
                aria-label="Chọn dạng câu hỏi"
              >
                {TYPE_OPTIONS.map(({ value: typeVal, label, shortLabel, Icon }) => {
                  const active = itemType === typeVal;
                  return (
                    <button
                      key={typeVal}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      disabled={submitting}
                      onClick={() => {
                        setItemType(typeVal);
                        setErrorMessage(null);
                      }}
                      className={`flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-control)] border px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                        active
                          ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)] text-white'
                          : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--accent-cobalt)] hover:text-[var(--ink-primary)]'
                      }`}
                      title={label}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Shared Metadata Bar */}
            <div className="grid grid-cols-1 gap-3 rounded-[var(--radius-card)] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-4 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <label
                  htmlFor="q-meta-topic"
                  className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]"
                >
                  Chủ đề
                </label>
                <input
                  id="q-meta-topic"
                  type="text"
                  list="question-bank-topics-datalist"
                  disabled={submitting}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="VD: Chương 1 - Giải tích"
                  className="min-h-[40px] w-full rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none"
                />
                <datalist id="question-bank-topics-datalist">
                  {existingTopics.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="q-meta-difficulty"
                  className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]"
                >
                  Độ khó
                </label>
                <select
                  id="q-meta-difficulty"
                  disabled={submitting}
                  value={difficulty}
                  onChange={(e) =>
                    setDifficulty(e.target.value as QuestionDifficulty)
                  }
                  className="min-h-[40px] w-full rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--ink-primary)] focus:border-[var(--accent-cobalt)] focus:outline-none"
                >
                  <option value="easy">Dễ</option>
                  <option value="medium">Trung bình</option>
                  <option value="hard">Khó</option>
                </select>
              </div>

              <div className="sm:col-span-4">
                <label
                  htmlFor="q-meta-tags"
                  className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]"
                >
                  Thẻ (phân tách bằng dấu phẩy)
                </label>
                <input
                  id="q-meta-tags"
                  type="text"
                  disabled={submitting}
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="VD: giữa kỳ, lý thuyết"
                  className="min-h-[40px] w-full rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none"
                />
              </div>
            </div>

            {/* Active Isolated Type Editor */}
            <div>
              {itemType === 'mcq' && (
                <McqEditor
                  value={mcqDraft}
                  onChange={setMcqDraft}
                  disabled={submitting}
                />
              )}
              {itemType === 'true_false' && (
                <TrueFalseEditor
                  value={tfDraft}
                  onChange={setTfDraft}
                  disabled={submitting}
                />
              )}
              {itemType === 'fill_blank' && (
                <FillBlankEditor
                  value={fillDraft}
                  onChange={setFillDraft}
                  disabled={submitting}
                />
              )}
              {itemType === 'flashcard' && (
                <FlashcardEditor
                  value={flashcardDraft}
                  onChange={setFlashcardDraft}
                  disabled={submitting}
                />
              )}
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-[var(--state-wrong)] bg-[var(--state-wrong-soft)] px-3.5 py-3 text-sm text-[var(--state-wrong)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="flex items-center justify-end gap-3 border-t border-[var(--border-line)] bg-[var(--bg-subtle)] px-5 py-3.5">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="min-h-[42px] rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-[var(--radius-control)] bg-[var(--accent-cobalt)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{isEdit ? 'Lưu thay đổi' : 'Thêm vào kho câu hỏi'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
