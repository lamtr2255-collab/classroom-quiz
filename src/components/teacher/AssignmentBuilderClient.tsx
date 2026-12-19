'use client';

import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  Lock,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AssignmentItemSnapshot,
  AssignmentMode,
  AssignmentSummary,
  ShowAnswerPolicy,
  TeacherAssignmentDetail,
} from '@/modules/assignments';
import type { QuestionItemType } from '@/modules/grading';
import type { QuestionBankItem } from '@/modules/question-bank';

export interface AssignmentBuilderClientProps {
  initialDetail: TeacherAssignmentDetail;
  initialQuestionBank: QuestionBankItem[];
}

const ITEM_TYPE_META: Record<
  QuestionItemType,
  { label: string; badgeClass: string }
> = {
  mcq: {
    label: 'Trắc nghiệm',
    badgeClass:
      'border-[var(--accent-cobalt)]/30 bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt-dark)]',
  },
  true_false: {
    label: 'Đúng / Sai',
    badgeClass:
      'border-[var(--state-correct)]/30 bg-[var(--state-correct-soft)] text-[var(--state-correct)]',
  },
  fill_blank: {
    label: 'Điền từ',
    badgeClass:
      'border-[var(--state-warn)]/30 bg-[var(--state-warn-soft)] text-[var(--state-warn)]',
  },
  flashcard: {
    label: 'Flashcard',
    badgeClass:
      'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--ink-primary)]',
  },
};

const MCQ_LETTERS = ['A', 'B', 'C', 'D'] as const;

function toLocalDateTimeInput(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function AssignmentBuilderClient({
  initialDetail,
  initialQuestionBank,
}: AssignmentBuilderClientProps) {
  const [assignment, setAssignment] = useState<AssignmentSummary>(
    initialDetail.assignment
  );
  const [items, setItems] = useState<AssignmentItemSnapshot[]>(
    initialDetail.items
  );

  // Settings form state
  const [title, setTitle] = useState(assignment.title);
  const [description, setDescription] = useState(assignment.description);
  const [mode, setMode] = useState<AssignmentMode>(assignment.mode);
  const [timeLimitMin, setTimeLimitMin] = useState(
    assignment.timeLimitMin !== null ? String(assignment.timeLimitMin) : ''
  );
  const [maxAttempts, setMaxAttempts] = useState(
    assignment.maxAttempts !== null ? String(assignment.maxAttempts) : ''
  );
  const [dueAtInput, setDueAtInput] = useState(
    toLocalDateTimeInput(assignment.dueAt)
  );
  const [showAnswerPolicy, setShowAnswerPolicy] = useState<ShowAnswerPolicy>(
    assignment.showAnswerPolicy
  );
  const [isPublished, setIsPublished] = useState(assignment.isPublished);
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  // Snapshot points/order editing state
  const [pointsDraft, setPointsDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialDetail.items.map((item) => [item.id, String(item.points)]))
  );
  const [isItemsDirty, setIsItemsDirty] = useState(false);
  const [isSavingItems, setIsSavingItems] = useState(false);
  const [removingItemId, setRemovingItemId] = useState<string | null>(null);

  // Question Bank Picker state
  const [bankTypeFilter, setBankTypeFilter] = useState<QuestionItemType | 'all'>(
    'all'
  );
  const [bankTopicFilter, setBankTopicFilter] = useState('');
  const [bankSearch, setBankSearch] = useState('');
  const [selectedBankIds, setSelectedBankIds] = useState<string[]>([]);
  const [defaultAttachPoints, setDefaultAttachPoints] = useState('1');
  const [isAttaching, setIsAttaching] = useState(false);

  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const attachedSourceIdSet = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.sourceItemId) set.add(item.sourceItemId);
    }
    return set;
  }, [items]);

  const bankTopics = useMemo(() => {
    const set = new Set<string>();
    for (const q of initialQuestionBank) {
      const t = q.topic.trim();
      if (t.length > 0) set.add(t);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [initialQuestionBank]);

  const filteredBank = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    return initialQuestionBank.filter((item) => {
      if (bankTypeFilter !== 'all' && item.itemType !== bankTypeFilter) {
        return false;
      }
      if (bankTopicFilter && item.topic !== bankTopicFilter) {
        return false;
      }
      if (q.length === 0) return true;
      return (
        item.prompt.toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q) ||
        item.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [initialQuestionBank, bankTypeFilter, bankTopicFilter, bankSearch]);

  const summaryStats = useMemo(() => {
    let gradableCount = 0;
    let flashcardCount = 0;
    let totalPoints = 0;
    for (const item of items) {
      if (item.itemType === 'flashcard') {
        flashcardCount += 1;
      } else {
        gradableCount += 1;
        const draftVal = Number(pointsDraft[item.id] ?? item.points);
        totalPoints += Number.isFinite(draftVal) && draftVal >= 0 ? draftVal : item.points;
      }
    }
    return {
      gradableCount,
      flashcardCount,
      totalPoints: Math.round(totalPoints * 100) / 100,
    };
  }, [items, pointsDraft]);

  function isBankItemDisabled(item: QuestionBankItem): {
    disabled: boolean;
    reason: string | null;
  } {
    if (assignment.mode === 'exam' && item.itemType === 'flashcard') {
      return {
        disabled: true,
        reason: 'Bị khóa ở chế độ Đề kiểm tra',
      };
    }
    if (
      assignment.mode === 'flashcard_deck' &&
      item.itemType !== 'flashcard'
    ) {
      return {
        disabled: true,
        reason: 'Bộ Flashcard chỉ nhận thẻ Flashcard',
      };
    }
    return { disabled: false, reason: null };
  }

  function syncDraftPointsFromItems(nextItems: AssignmentItemSnapshot[]) {
    setPointsDraft(
      Object.fromEntries(nextItems.map((it) => [it.id, String(it.points)]))
    );
  }

  async function handleSaveSettings(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBanner(null);

    const parsedTime =
      timeLimitMin.trim().length > 0 ? Number(timeLimitMin.trim()) : null;
    if (
      parsedTime !== null &&
      (!Number.isInteger(parsedTime) || parsedTime <= 0)
    ) {
      setBanner({
        type: 'error',
        message: 'Thời gian làm bài phải là số nguyên dương (phút).',
      });
      return;
    }

    const parsedAttempts =
      maxAttempts.trim().length > 0 ? Number(maxAttempts.trim()) : null;
    if (
      parsedAttempts !== null &&
      (!Number.isInteger(parsedAttempts) || parsedAttempts <= 0)
    ) {
      setBanner({
        type: 'error',
        message: 'Số lượt làm tối đa phải là số nguyên dương.',
      });
      return;
    }

    let dueAtIso: string | null = null;
    if (dueAtInput.trim().length > 0) {
      const ms = Date.parse(dueAtInput);
      if (Number.isNaN(ms)) {
        setBanner({ type: 'error', message: 'Hạn nộp bài không hợp lệ.' });
        return;
      }
      dueAtIso = new Date(ms).toISOString();
    }

    setIsSavingSettings(true);
    try {
      const response = await fetch(`/api/assignments/${assignment.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          mode,
          timeLimitMin: parsedTime,
          maxAttempts: parsedAttempts,
          dueAt: dueAtIso,
          showAnswerPolicy,
          isPublished,
        }),
      });

      const payload = (await response.json()) as {
        assignment?: AssignmentSummary;
        error?: string;
      };

      if (!response.ok || !payload.assignment) {
        setBanner({
          type: 'error',
          message: payload.error ?? 'Không thể lưu cấu hình bài giao.',
        });
        return;
      }

      setAssignment(payload.assignment);
      // Clear incompatible selected bank items if mode changed
      setSelectedBankIds((prev) =>
        prev.filter((id) => {
          const found = initialQuestionBank.find((q) => q.id === id);
          if (!found) return false;
          if (payload.assignment?.mode === 'exam' && found.itemType === 'flashcard') {
            return false;
          }
          if (
            payload.assignment?.mode === 'flashcard_deck' &&
            found.itemType !== 'flashcard'
          ) {
            return false;
          }
          return true;
        })
      );

      setBanner({
        type: 'success',
        message: 'Đã lưu cấu hình bài giao thành công.',
      });
    } catch {
      setBanner({
        type: 'error',
        message: 'Lỗi kết nối mạng khi lưu cấu hình bài giao.',
      });
    } finally {
      setIsSavingSettings(false);
    }
  }

  async function handleQuickPublishToggle() {
    const nextPublished = !assignment.isPublished;
    setIsSavingSettings(true);
    setBanner(null);
    try {
      const response = await fetch(`/api/assignments/${assignment.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPublished: nextPublished }),
      });

      const payload = (await response.json()) as {
        assignment?: AssignmentSummary;
        error?: string;
      };

      if (!response.ok || !payload.assignment) {
        setBanner({
          type: 'error',
          message: payload.error ?? 'Không thể cập nhật trạng thái phát hành.',
        });
        return;
      }

      setAssignment(payload.assignment);
      setIsPublished(payload.assignment.isPublished);
      setBanner({
        type: 'success',
        message: payload.assignment.isPublished
          ? 'Bài giao đã được phát hành cho học viên.'
          : 'Bài giao đã chuyển về trạng thái Bản nháp.',
      });
    } catch {
      setBanner({
        type: 'error',
        message: 'Lỗi kết nối mạng khi đổi trạng thái phát hành.',
      });
    } finally {
      setIsSavingSettings(false);
    }
  }

  function toggleBankSelection(questionId: string) {
    setSelectedBankIds((prev) =>
      prev.includes(questionId)
        ? prev.filter((id) => id !== questionId)
        : [...prev, questionId]
    );
  }

  async function handleAttachSelected() {
    if (selectedBankIds.length === 0) return;

    const parsedDefaultPts = Number(defaultAttachPoints);
    if (!Number.isFinite(parsedDefaultPts) || parsedDefaultPts < 0) {
      setBanner({
        type: 'error',
        message: 'Điểm mặc định khi gắn câu hỏi phải là số không âm.',
      });
      return;
    }

    setIsAttaching(true);
    setBanner(null);
    try {
      const response = await fetch(`/api/assignments/${assignment.id}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: selectedBankIds.map((questionItemId) => ({
            questionItemId,
            points: parsedDefaultPts,
          })),
        }),
      });

      const payload = (await response.json()) as {
        items?: AssignmentItemSnapshot[];
        error?: string;
      };

      if (!response.ok || !payload.items) {
        setBanner({
          type: 'error',
          message: payload.error ?? 'Không thể gắn câu hỏi vào bài giao.',
        });
        return;
      }

      const appended = payload.items;
      const nextItems = [...items, ...appended].sort(
        (a, b) => a.orderIndex - b.orderIndex
      );
      setItems(nextItems);
      setPointsDraft((prev) => {
        const next = { ...prev };
        for (const item of appended) {
          next[item.id] = String(item.points);
        }
        return next;
      });
      setSelectedBankIds([]);
      setBanner({
        type: 'success',
        message: `Đã chụp Snapshot và gắn ${appended.length} câu hỏi vào bài giao.`,
      });
    } catch {
      setBanner({
        type: 'error',
        message: 'Lỗi kết nối mạng khi gắn câu hỏi vào bài.',
      });
    } finally {
      setIsAttaching(false);
    }
  }

  function handleMoveItem(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= items.length) return;

    const next = [...items];
    const current = next[index];
    const target = next[targetIndex];
    if (!current || !target) return;

    next[index] = target;
    next[targetIndex] = current;

    const reindexed = next.map((item, idx) => ({
      ...item,
      orderIndex: idx,
    }));
    setItems(reindexed);
    setIsItemsDirty(true);
  }

  function handlePointsInputChange(itemId: string, rawValue: string) {
    setPointsDraft((prev) => ({ ...prev, [itemId]: rawValue }));
    setIsItemsDirty(true);
  }

  async function handleSaveOrderAndPoints() {
    if (items.length === 0) return;

    const updates: Array<{ id: string; orderIndex: number; points: number }> =
      [];
    for (let idx = 0; idx < items.length; idx += 1) {
      const item = items[idx];
      if (!item) continue;
      if (item.itemType === 'flashcard') {
        updates.push({ id: item.id, orderIndex: idx, points: 0 });
      } else {
        const parsed = Number(pointsDraft[item.id] ?? item.points);
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1000) {
          setBanner({
            type: 'error',
            message: `Điểm ở câu ${idx + 1} không hợp lệ (cần từ 0 đến 1000).`,
          });
          return;
        }
        updates.push({
          id: item.id,
          orderIndex: idx,
          points: Math.round(parsed * 100) / 100,
        });
      }
    }

    setIsSavingItems(true);
    setBanner(null);
    try {
      const response = await fetch(`/api/assignments/${assignment.id}/items`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updates }),
      });

      const payload = (await response.json()) as {
        items?: AssignmentItemSnapshot[];
        error?: string;
      };

      if (!response.ok || !payload.items) {
        setBanner({
          type: 'error',
          message: payload.error ?? 'Không thể lưu thứ tự và điểm câu hỏi.',
        });
        return;
      }

      setItems(payload.items);
      syncDraftPointsFromItems(payload.items);
      setIsItemsDirty(false);
      setBanner({
        type: 'success',
        message: 'Đã lưu thứ tự và trọng số điểm cho toàn bộ câu hỏi trong bài.',
      });
    } catch {
      setBanner({
        type: 'error',
        message: 'Lỗi kết nối mạng khi lưu thứ tự câu hỏi.',
      });
    } finally {
      setIsSavingItems(false);
    }
  }

  async function handleRemoveItem(item: AssignmentItemSnapshot) {
    setRemovingItemId(item.id);
    setBanner(null);
    try {
      const response = await fetch(
        `/api/assignments/${assignment.id}/items?assignmentItemId=${encodeURIComponent(item.id)}`,
        { method: 'DELETE' }
      );

      const payload = (await response.json()) as {
        remainingItems?: AssignmentItemSnapshot[];
        error?: string;
      };

      if (!response.ok || !payload.remainingItems) {
        setBanner({
          type: 'error',
          message: payload.error ?? 'Không thể gỡ câu hỏi khỏi bài giao.',
        });
        return;
      }

      setItems(payload.remainingItems);
      syncDraftPointsFromItems(payload.remainingItems);
      setIsItemsDirty(false);
      setBanner({
        type: 'success',
        message: 'Đã gỡ câu hỏi khỏi bài giao (câu gốc trong Kho không bị ảnh hưởng).',
      });
    } catch {
      setBanner({
        type: 'error',
        message: 'Lỗi kết nối mạng khi gỡ câu hỏi.',
      });
    } finally {
      setRemovingItemId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb + Top Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/teacher/classes/${assignment.classId}`}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt-dark)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Quay lại lớp {initialDetail.className || 'học'}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {assignment.isPublished ? (
            <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--state-correct-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--state-correct)]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Đã phát hành tới học viên
            </span>
          ) : (
            <span className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-muted)]">
              Đang ở Bản nháp
            </span>
          )}

          <button
            type="button"
            disabled={isSavingSettings}
            onClick={handleQuickPublishToggle}
            className={`inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${
              assignment.isPublished
                ? 'border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
                : 'bg-[var(--state-correct)] text-white hover:opacity-90'
            }`}
          >
            {assignment.isPublished ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {assignment.isPublished ? 'Chuyển về Bản nháp' : 'Phát hành ngay'}
            </span>
          </button>
        </div>
      </div>

      {/* Banner notification */}
      {banner && (
        <div
          role={banner.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start justify-between gap-3 rounded-[6px] border px-4 py-3 text-sm ${
            banner.type === 'success'
              ? 'border-[var(--state-correct)]/30 bg-[var(--state-correct-soft)] text-[var(--state-correct)]'
              : 'border-[var(--state-wrong)]/30 bg-[var(--state-wrong-soft)] text-[var(--state-wrong)]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {banner.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{banner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Đóng thông báo"
            className="shrink-0 cursor-pointer rounded p-1 hover:bg-black/5"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Assignment Settings Form */}
      <section className="rounded-[4px] border border-[var(--border-line)] border-t-[3px] border-t-[var(--ink-primary)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-cobalt)]">
              Trình soạn đề Snapshot · {initialDetail.className}
            </p>
            <h1 className="mt-1 font-serif text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
              {assignment.title}
            </h1>
          </div>
          <div className="flex flex-wrap gap-2 text-xs tabular-nums">
            <span className="rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-3 py-1.5 font-semibold text-[var(--ink-primary)]">
              Câu chấm điểm: {summaryStats.gradableCount}
            </span>
            <span className="rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-3 py-1.5 font-semibold text-[var(--accent-cobalt)]">
              Tổng điểm: {summaryStats.totalPoints}đ
            </span>
            {summaryStats.flashcardCount > 0 && (
              <span className="rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-3 py-1.5 font-semibold text-[var(--state-warn)]">
                Flashcard: {summaryStats.flashcardCount} (0đ)
              </span>
            )}
          </div>
        </div>

        <form onSubmit={handleSaveSettings} className="mt-5 space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="builder-title"
                className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]"
              >
                Tiêu đề bài giao
              </label>
              <input
                id="builder-title"
                type="text"
                required
                minLength={2}
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] px-3.5 py-2 text-sm text-[var(--ink-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor="builder-mode"
                className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]"
              >
                Chế độ bài giao
              </label>
              <select
                id="builder-mode"
                value={mode}
                onChange={(e) => setMode(e.target.value as AssignmentMode)}
                className="mt-1.5 min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--ink-primary)]"
              >
                <option value="practice">Luyện tập (Practice)</option>
                <option value="exam">Đề kiểm tra (Exam — cấm Flashcard)</option>
                <option value="flashcard_deck">Bộ Flashcard (Chỉ Flashcard)</option>
                <option value="mixed">Hỗn hợp (Câu hỏi + Flashcard)</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="builder-desc"
              className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]"
            >
              Mô tả / Hướng dẫn làm bài
            </label>
            <textarea
              id="builder-desc"
              rows={2}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full rounded-[6px] border border-[var(--border-line)] px-3.5 py-2 text-sm text-[var(--ink-primary)]"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="builder-time"
                className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]"
              >
                Giới hạn giờ (phút)
              </label>
              <input
                id="builder-time"
                type="number"
                min={1}
                max={1440}
                value={timeLimitMin}
                onChange={(e) => setTimeLimitMin(e.target.value)}
                placeholder="Không giới hạn"
                className="mt-1.5 min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] px-3 py-2 text-sm tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="builder-attempts"
                className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]"
              >
                Số lượt tối đa
              </label>
              <input
                id="builder-attempts"
                type="number"
                min={1}
                max={100}
                value={maxAttempts}
                onChange={(e) => setMaxAttempts(e.target.value)}
                placeholder="Không giới hạn"
                className="mt-1.5 min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] px-3 py-2 text-sm tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="builder-due"
                className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]"
              >
                Hạn nộp
              </label>
              <input
                id="builder-due"
                type="datetime-local"
                value={dueAtInput}
                onChange={(e) => setDueAtInput(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] px-3 py-2 text-sm tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="builder-policy"
                className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]"
              >
                Công bố đáp án
              </label>
              <select
                id="builder-policy"
                value={showAnswerPolicy}
                onChange={(e) =>
                  setShowAnswerPolicy(e.target.value as ShowAnswerPolicy)
                }
                className="mt-1.5 min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--ink-primary)]"
              >
                <option value="after_submit">Sau khi nộp bài</option>
                <option value="immediate">Ngay lập tức</option>
                <option value="after_due">Sau hạn nộp</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-line)] pt-4">
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium text-[var(--ink-primary)]">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-cobalt)]"
              />
              <span>Phát hành bài giao cho học viên trong lớp</span>
            </label>

            <button
              type="submit"
              disabled={isSavingSettings}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-cobalt-dark)] disabled:opacity-50"
            >
              {isSavingSettings ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Lưu cấu hình bài giao</span>
            </button>
          </div>
        </form>
      </section>

      {/* Two-Column Builder Workspace: Attached Snapshots (Left) + Question Bank Picker (Right) */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN: Attached Snapshot Items */}
        <section className="space-y-4 lg:col-span-7">
          <div className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-line)] pb-3.5">
              <div>
                <h2 className="font-serif text-lg font-bold text-[var(--ink-primary)]">
                  Câu hỏi trong đề ({items.length})
                </h2>
                <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                  Sắp xếp thứ tự, điều chỉnh điểm số từng câu hoặc gỡ khỏi bài.
                </p>
              </div>

              {items.length > 0 && (
                <button
                  type="button"
                  disabled={!isItemsDirty || isSavingItems}
                  onClick={handleSaveOrderAndPoints}
                  className={`inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] px-3.5 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    isItemsDirty
                      ? 'bg-[var(--state-correct)] text-white hover:opacity-90'
                      : 'border border-[var(--border-line)] bg-[var(--bg-subtle)] text-[var(--ink-muted)]'
                  }`}
                >
                  {isSavingItems ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {isItemsDirty ? 'Lưu thứ tự & điểm' : 'Đã đồng bộ'}
                  </span>
                </button>
              )}
            </div>

            {/* Snapshot Immutability Notice */}
            <div className="mt-3 flex items-start gap-2 rounded-[6px] border border-[var(--accent-cobalt)]/25 bg-[var(--accent-cobalt-soft)] px-3.5 py-2.5 text-xs text-[var(--accent-cobalt-dark)]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                <strong>Cơ chế Snapshot bất biến:</strong> Mỗi câu hỏi gắn vào đây
                được sao chép cứng độc lập. Mọi chỉnh sửa hoặc xóa câu gốc trong
                Kho câu hỏi sẽ không làm thay đổi nội dung bài này.
              </span>
            </div>

            {items.length === 0 ? (
              <div className="mt-4 rounded-[6px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] p-8 text-center">
                <Layers
                  className="mx-auto h-9 w-9 text-[var(--ink-muted)]"
                  aria-hidden="true"
                />
                <h3 className="mt-2.5 font-serif text-base font-bold text-[var(--ink-primary)]">
                  Chưa có câu hỏi nào trong bài giao
                </h3>
                <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                  Chọn câu hỏi từ bảng <strong>Kho câu hỏi</strong> bên cạnh và
                  nhấn <strong>Gắn vào bài</strong> để chụp Snapshot.
                </p>
              </div>
            ) : (
              <ol className="mt-4 space-y-3">
                {items.map((item, idx) => {
                  const typeMeta = ITEM_TYPE_META[item.itemType];
                  const isRemoving = removingItemId === item.id;
                  return (
                    <li
                      key={item.id}
                      className="rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex h-7 min-w-[2.5rem] items-center justify-center rounded-[4px] bg-[var(--ink-primary)] px-2 text-xs font-bold text-white tabular-nums">
                            Câu {idx + 1}
                          </span>
                          <span
                            className={`rounded-[4px] border px-2 py-0.5 text-xs font-semibold ${typeMeta.badgeClass}`}
                          >
                            {typeMeta.label}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {/* Points control */}
                          {item.itemType === 'flashcard' ? (
                            <span className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
                              0đ (Không chấm điểm)
                            </span>
                          ) : (
                            <label className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-2 py-1 text-xs font-semibold text-[var(--ink-secondary)]">
                              <span>Điểm:</span>
                              <input
                                type="number"
                                step="0.25"
                                min={0}
                                max={1000}
                                value={pointsDraft[item.id] ?? String(item.points)}
                                onChange={(e) =>
                                  handlePointsInputChange(item.id, e.target.value)
                                }
                                aria-label={`Điểm câu ${idx + 1}`}
                                className="w-16 rounded border border-[var(--border-line)] px-1.5 py-0.5 text-right text-xs font-bold text-[var(--ink-primary)] tabular-nums"
                              />
                            </label>
                          )}

                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveItem(idx, -1)}
                            aria-label={`Đưa câu ${idx + 1} lên trên`}
                            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--accent-cobalt)] disabled:opacity-35"
                          >
                            <ArrowUp className="h-4 w-4" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            disabled={idx === items.length - 1}
                            onClick={() => handleMoveItem(idx, 1)}
                            aria-label={`Đưa câu ${idx + 1} xuống dưới`}
                            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--accent-cobalt)] disabled:opacity-35"
                          >
                            <ArrowDown className="h-4 w-4" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            disabled={isRemoving}
                            onClick={() => handleRemoveItem(item)}
                            aria-label={`Gỡ câu ${idx + 1} khỏi bài`}
                            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--state-wrong)]/40 hover:bg-[var(--state-wrong-soft)] hover:text-[var(--state-wrong)] disabled:opacity-50"
                          >
                            {isRemoving ? (
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            ) : (
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Prompt snapshot */}
                      <p className="mt-2.5 max-w-[66ch] text-sm font-medium text-[var(--ink-primary)]">
                        {item.promptSnapshot}
                      </p>

                      {/* Type-specific snapshot preview */}
                      {item.itemType === 'mcq' && (
                        <ul className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
                          {item.publicPayloadSnapshot.options.map((opt, oIdx) => {
                            const isCorrect =
                              item.answerPayloadSnapshot.correctIndex === oIdx;
                            return (
                              <li
                                key={oIdx}
                                className={`rounded-[4px] border px-2.5 py-1.5 text-xs ${
                                  isCorrect
                                    ? 'border-[var(--state-correct)]/40 bg-[var(--state-correct-soft)] font-semibold text-[var(--state-correct)]'
                                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                                }`}
                              >
                                <span className="font-bold">
                                  {MCQ_LETTERS[oIdx]}.
                                </span>{' '}
                                {opt}
                              </li>
                            );
                          })}
                        </ul>
                      )}

                      {item.itemType === 'true_false' && (
                        <p className="mt-2 inline-flex rounded-[4px] bg-[var(--state-correct-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--state-correct)]">
                          Đáp án đúng:{' '}
                          {item.answerPayloadSnapshot.correctValue
                            ? 'Đúng'
                            : 'Sai'}
                        </p>
                      )}

                      {item.itemType === 'fill_blank' && (
                        <div className="mt-2 space-y-1 text-xs text-[var(--ink-secondary)]">
                          <p className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono">
                            {item.publicPayloadSnapshot.template}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {item.answerPayloadSnapshot.blanks.map((b) => (
                              <span
                                key={b.id}
                                className="rounded-[4px] bg-[var(--state-correct-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--state-correct)]"
                              >
                                {b.id}: {b.accepted.join(' / ')}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {item.itemType === 'flashcard' && (
                        <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                          <div className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-2">
                            <span className="font-semibold text-[var(--ink-muted)]">
                              Mặt trước:
                            </span>{' '}
                            <span className="text-[var(--ink-primary)]">
                              {item.publicPayloadSnapshot.front}
                            </span>
                          </div>
                          <div className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-2">
                            <span className="font-semibold text-[var(--ink-muted)]">
                              Mặt sau:
                            </span>{' '}
                            <span className="text-[var(--ink-primary)]">
                              {item.answerPayloadSnapshot.back}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Explanation snapshot: ONLY for mcq & fill_blank (strictly hidden for true_false & flashcard) */}
                      {(item.itemType === 'mcq' ||
                        item.itemType === 'fill_blank') &&
                        item.explanationSnapshot && (
                          <p className="mt-2 border-t border-[var(--border-line)] pt-2 text-xs text-[var(--ink-secondary)]">
                            <strong className="text-[var(--ink-primary)]">
                              Giải thích:
                            </strong>{' '}
                            {item.explanationSnapshot}
                          </p>
                        )}
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: Question Bank Picker */}
        <section className="lg:col-span-5">
          <div className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-5 lg:sticky lg:top-6">
            <div className="flex items-start justify-between gap-2 border-b border-[var(--border-line)] pb-3.5">
              <div>
                <h2 className="font-serif text-lg font-bold text-[var(--ink-primary)]">
                  Kho câu hỏi của tôi
                </h2>
                <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                  Chọn câu hỏi từ kho để chụp Snapshot vào bài giao.
                </p>
              </div>
              <Link
                href="/teacher/questions"
                className="shrink-0 text-xs font-semibold text-[var(--accent-cobalt)] hover:underline"
              >
                Mở Kho →
              </Link>
            </div>

            {/* Domain Mode Guardrail Hint */}
            {assignment.mode === 'exam' && (
              <div className="mt-3 flex items-start gap-2 rounded-[6px] border border-[var(--state-warn)]/35 bg-[var(--state-warn-soft)] px-3 py-2 text-xs text-[var(--state-warn)]">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Chế độ <strong>Đề kiểm tra</strong> đang khóa chọn thẻ Flashcard
                  để bảo toàn thang điểm 10.
                </span>
              </div>
            )}

            {assignment.mode === 'flashcard_deck' && (
              <div className="mt-3 flex items-start gap-2 rounded-[6px] border border-[var(--state-warn)]/35 bg-[var(--state-warn-soft)] px-3 py-2 text-xs text-[var(--state-warn)]">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Chế độ <strong>Bộ Flashcard</strong> chỉ cho phép gắn thẻ
                  Flashcard.
                </span>
              </div>
            )}

            {/* Picker Filters */}
            <div className="mt-3 space-y-2.5">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={bankSearch}
                  onChange={(e) => setBankSearch(e.target.value)}
                  placeholder="Tìm câu hỏi, chủ đề, thẻ..."
                  aria-label="Tìm trong kho câu hỏi"
                  className="min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] py-2 pr-3 pl-9 text-sm text-[var(--ink-primary)]"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: 'all', label: 'Tất cả' },
                    { key: 'mcq', label: 'Trắc nghiệm' },
                    { key: 'true_false', label: 'Đúng / Sai' },
                    { key: 'fill_blank', label: 'Điền từ' },
                    { key: 'flashcard', label: 'Flashcard' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setBankTypeFilter(tab.key)}
                    className={`min-h-[36px] cursor-pointer rounded-[6px] px-2.5 py-1 text-xs font-semibold transition-colors ${
                      bankTypeFilter === tab.key
                        ? 'bg-[var(--accent-cobalt)] text-white'
                        : 'border border-[var(--border-line)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--accent-cobalt)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {bankTopics.length > 0 && (
                <select
                  value={bankTopicFilter}
                  onChange={(e) => setBankTopicFilter(e.target.value)}
                  aria-label="Lọc theo chủ đề"
                  className="min-h-[40px] w-full rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--ink-primary)]"
                >
                  <option value="">Tất cả chủ đề</option>
                  {bankTopics.map((topic) => (
                    <option key={topic} value={topic}>
                      {topic}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Selection Action Bar */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-2.5">
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
                <span>Điểm/câu:</span>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  max={1000}
                  value={defaultAttachPoints}
                  onChange={(e) => setDefaultAttachPoints(e.target.value)}
                  aria-label="Điểm mặc định khi gắn"
                  className="w-16 rounded border border-[var(--border-line)] bg-[var(--bg-surface)] px-2 py-1 text-right text-xs font-bold text-[var(--ink-primary)] tabular-nums"
                />
              </label>

              <button
                type="button"
                disabled={selectedBankIds.length === 0 || isAttaching}
                onClick={handleAttachSelected}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-[6px] bg-[var(--accent-cobalt)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-cobalt-dark)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {isAttaching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Gắn {selectedBankIds.length} câu vào bài</span>
              </button>
            </div>

            {/* Question Bank Scrollable List */}
            <div className="mt-3 max-h-[540px] space-y-2 overflow-y-auto pr-1">
              {filteredBank.length === 0 ? (
                <div className="rounded-[6px] border border-dashed border-[var(--border-strong)] p-6 text-center text-xs text-[var(--ink-secondary)]">
                  {initialQuestionBank.length === 0
                    ? 'Kho câu hỏi đang trống. Hãy tạo câu hỏi ở mục Kho câu hỏi trước.'
                    : 'Không tìm thấy câu hỏi phù hợp với bộ lọc.'}
                </div>
              ) : (
                filteredBank.map((q) => {
                  const typeMeta = ITEM_TYPE_META[q.itemType];
                  const { disabled, reason } = isBankItemDisabled(q);
                  const isSelected = selectedBankIds.includes(q.id);
                  const alreadyAttached = attachedSourceIdSet.has(q.id);

                  return (
                    <label
                      key={q.id}
                      className={`flex items-start gap-2.5 rounded-[6px] border p-3 transition-colors ${
                        disabled
                          ? 'cursor-not-allowed border-[var(--border-line)] bg-[var(--bg-desk)] opacity-55'
                          : isSelected
                            ? 'cursor-pointer border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)]/50'
                            : 'cursor-pointer border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={disabled}
                        checked={isSelected}
                        onChange={() => toggleBankSelection(q.id)}
                        className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent-cobalt)]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-[4px] border px-1.5 py-0.5 text-[10px] font-semibold ${typeMeta.badgeClass}`}
                          >
                            {typeMeta.label}
                          </span>
                          {q.topic && (
                            <span className="truncate text-[11px] text-[var(--ink-muted)]">
                              {q.topic}
                            </span>
                          )}
                          {alreadyAttached && (
                            <span className="rounded-[4px] bg-[var(--state-correct-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--state-correct)]">
                              Đã có trong bài
                            </span>
                          )}
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs font-medium text-[var(--ink-primary)]">
                          {q.prompt}
                        </p>
                        {disabled && reason && (
                          <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--state-warn)]">
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            <span>{reason}</span>
                          </p>
                        )}
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
