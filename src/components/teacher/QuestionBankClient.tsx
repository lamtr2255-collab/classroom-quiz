'use client';

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { QuestionItemType } from '@/modules/grading';
import type {
  BulkImportCommitResult,
  BulkImportFormat,
  CreateQuestionInput,
  QuestionBankItem,
  QuestionCountsByType,
  QuestionDifficulty,
  QuestionListResult,
} from '@/modules/question-bank';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  FilterX,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { QuestionEditorModal } from '@/components/question-editors/QuestionEditorModal';

export interface QuestionBankClientProps {
  initialItems: QuestionBankItem[];
  initialTopics: string[];
  initialCounts: QuestionCountsByType;
  teacherName: string;
}

const ITEM_TYPE_META: Record<
  QuestionItemType,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  mcq: {
    label: 'Trắc nghiệm 4 đáp án',
    shortLabel: 'Trắc nghiệm',
    badgeClass:
      'border-[var(--accent-cobalt)]/30 bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt-dark)]',
  },
  true_false: {
    label: 'Đúng / Sai',
    shortLabel: 'Đúng / Sai',
    badgeClass:
      'border-[var(--state-correct)]/30 bg-[var(--state-correct-soft)] text-[var(--state-correct)]',
  },
  fill_blank: {
    label: 'Điền từ',
    shortLabel: 'Điền từ',
    badgeClass:
      'border-[var(--state-warn)]/30 bg-[var(--state-warn-soft)] text-[var(--state-warn)]',
  },
  flashcard: {
    label: 'Flashcard',
    shortLabel: 'Flashcard',
    badgeClass:
      'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--ink-primary)]',
  },
};

const DIFFICULTY_META: Record<
  QuestionDifficulty,
  { label: string; badgeClass: string }
> = {
  easy: {
    label: 'Dễ',
    badgeClass:
      'bg-[var(--state-correct-soft)] text-[var(--state-correct)]',
  },
  medium: {
    label: 'Trung bình',
    badgeClass: 'bg-[var(--state-warn-soft)] text-[var(--state-warn)]',
  },
  hard: {
    label: 'Khó',
    badgeClass: 'bg-[var(--state-wrong-soft)] text-[var(--state-wrong)]',
  },
};

const MCQ_LETTERS = ['A', 'B', 'C', 'D'] as const;

const IMPORT_SAMPLES: Record<BulkImportFormat, string> = {
  text: `Chủ đề: Tin học đại cương
Độ khó: Dễ
Thẻ: web, cơ bản
1. Ngôn ngữ nào chạy trực tiếp trên trình duyệt web?
A. Python
*B. JavaScript
C. C++
D. Rust
Giải thích: Mọi trình duyệt hiện đại đều tích hợp engine thực thi JavaScript.

Chủ đề: Địa lý
Độ khó: Dễ
[Đ/S] Trái Đất quay quanh Mặt Trời theo quỹ đạo hình elip. -> Đúng

Chủ đề: Lịch sử Việt Nam
Độ khó: Trung bình
[ĐIỀN TỪ] Thủ đô của Việt Nam là {{blank_1}}, nằm bên bờ sông {{blank_2}}. | blank_1: Hà Nội / Ha Noi; blank_2: Hồng / Sông Hồng
Giải thích: Hà Nội là thủ đô ngàn năm văn hiến bên sông Hồng.

Chủ đề: Sinh học
Độ khó: Dễ
[THẺ] Photosynthesis | Quang hợp — quá trình thực vật tổng hợp chất hữu cơ nhờ ánh sáng
Gợi ý: Xảy ra ở lục lạp
Ví dụ: Plants rely on photosynthesis to produce glucose.`,

  csv: `item_type,topic,difficulty,tags,prompt,option_a,option_b,option_c,option_d,correct_answer,explanation,hint,example
mcq,Tin học,easy,web;cơ bản,"Ngôn ngữ nào chạy trực tiếp trên trình duyệt?",Python,JavaScript,C++,Rust,B,"Trình duyệt có sẵn engine JavaScript.",,
true_false,Địa lý,easy,thiên văn,"Trái Đất quay quanh Mặt Trời.",,,,,true,,,
fill_blank,Địa lý,medium,việt nam,"Thủ đô của Việt Nam là {{blank_1}}, nằm bên sông {{blank_2}}.",,,,,"blank_1:Hà Nội|Ha Noi;blank_2:Hồng","Hà Nội là thủ đô Việt Nam.","blank_1:Thành phố 2 tiếng;blank_2:Tên con sông",
flashcard,Sinh học,easy,thuật ngữ,"Photosynthesis",,,,,"Quang hợp",,"Xảy ra ở lục lạp","Plants use photosynthesis to make glucose."`,

  json: JSON.stringify(
    [
      {
        itemType: 'mcq',
        topic: 'Tin học',
        difficulty: 'easy',
        tags: ['web', 'cơ bản'],
        prompt: 'Giao thức nào dùng để truyền tải siêu văn bản bảo mật?',
        publicPayload: {
          options: ['FTP', 'SMTP', 'HTTPS', 'Telnet'],
        },
        answerPayload: { correctIndex: 2 },
        explanation: 'HTTPS mã hóa dữ liệu truyền tải bằng TLS/SSL.',
      },
      {
        itemType: 'true_false',
        topic: 'Toán học',
        difficulty: 'easy',
        tags: ['số học'],
        prompt: 'Số 2 là số nguyên tố chẵn duy nhất.',
        publicPayload: {},
        answerPayload: { correctValue: true },
      },
      {
        itemType: 'fill_blank',
        topic: 'Địa lý',
        difficulty: 'medium',
        tags: ['việt nam'],
        prompt: 'Thủ đô của Việt Nam là {{blank_1}}.',
        publicPayload: {
          template: 'Thủ đô của Việt Nam là {{blank_1}}.',
          blanks: [{ id: 'blank_1', hint: 'Tên thành phố' }],
        },
        answerPayload: {
          blanks: [
            {
              id: 'blank_1',
              accepted: ['Hà Nội', 'Ha Noi'],
              caseSensitive: false,
              ignoreDiacritics: true,
            },
          ],
        },
        explanation: 'Hà Nội là thủ đô của nước CHXHCN Việt Nam.',
      },
      {
        itemType: 'flashcard',
        topic: 'Sinh học',
        difficulty: 'easy',
        tags: ['tế bào'],
        prompt: 'Mitosis',
        publicPayload: { front: 'Mitosis', hint: 'Phân chia tế bào sinh dưỡng' },
        answerPayload: {
          back: 'Nguyên phân',
          example: 'Mitosis produces two genetically identical daughter cells.',
        },
      },
    ],
    null,
    2
  ),
};

function buildClonePayload(item: QuestionBankItem): CreateQuestionInput {
  const base = {
    topic: item.topic,
    tags: item.tags,
    difficulty: item.difficulty,
  };

  switch (item.itemType) {
    case 'mcq':
      return {
        ...base,
        itemType: 'mcq',
        prompt: `${item.prompt} (Bản sao)`,
        publicPayload: item.publicPayload,
        answerPayload: item.answerPayload,
        explanation: item.explanation,
      };
    case 'true_false':
      return {
        ...base,
        itemType: 'true_false',
        prompt: `${item.prompt} (Bản sao)`,
        publicPayload: {},
        answerPayload: item.answerPayload,
        explanation: null,
      };
    case 'fill_blank':
      return {
        ...base,
        itemType: 'fill_blank',
        prompt:
          item.prompt === item.publicPayload.template
            ? item.publicPayload.template
            : `${item.prompt} (Bản sao)`,
        publicPayload: item.publicPayload,
        answerPayload: item.answerPayload,
        explanation: item.explanation,
      };
    case 'flashcard':
      return {
        ...base,
        itemType: 'flashcard',
        prompt: `${item.publicPayload.front} (Bản sao)`,
        publicPayload: {
          ...item.publicPayload,
          front: `${item.publicPayload.front} (Bản sao)`,
        },
        answerPayload: item.answerPayload,
        explanation: null,
      };
  }
}

export function QuestionBankClient({
  initialItems,
  initialTopics,
  initialCounts,
  teacherName,
}: QuestionBankClientProps) {
  const [items, setItems] = useState<QuestionBankItem[]>(initialItems);
  const [topics, setTopics] = useState<string[]>(initialTopics);
  const [counts, setCounts] = useState<QuestionCountsByType>(initialCounts);

  // Filters
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedType, setSelectedType] = useState<QuestionItemType | ''>('');
  const [selectedTopic, setSelectedTopic] = useState('');
  const [selectedDifficulty, setSelectedDifficulty] = useState<
    QuestionDifficulty | ''
  >('');
  const [selectedTag, setSelectedTag] = useState('');

  const [loadingList, setLoadingList] = useState(false);
  const [banner, setBanner] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  // Create / Edit modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<QuestionBankItem | null>(null);

  // Delete confirmation modal
  const [deletingTarget, setDeletingTarget] = useState<QuestionBankItem | null>(
    null
  );
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [cloningId, setCloningId] = useState<string | null>(null);

  // Bulk Import Modal state
  const [importOpen, setImportOpen] = useState(false);
  const [importFormat, setImportFormat] = useState<BulkImportFormat>('text');
  const [importContent, setImportContent] = useState('');
  const [importPreview, setImportPreview] =
    useState<BulkImportCommitResult | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const isFirstRender = useRef(true);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const buildFilterQueryString = useCallback(
    (extraParams?: Record<string, string>) => {
      const params = new URLSearchParams();
      if (selectedType) params.set('itemType', selectedType);
      if (selectedTopic) params.set('topic', selectedTopic);
      if (selectedDifficulty) params.set('difficulty', selectedDifficulty);
      if (selectedTag) params.set('tag', selectedTag);
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (extraParams) {
        for (const [k, v] of Object.entries(extraParams)) {
          params.set(k, v);
        }
      }
      return params.toString();
    },
    [
      selectedType,
      selectedTopic,
      selectedDifficulty,
      selectedTag,
      debouncedSearch,
    ]
  );

  const fetchQuestions = useCallback(async () => {
    setLoadingList(true);
    try {
      const qs = buildFilterQueryString();
      const url = qs ? `/api/questions?${qs}` : '/api/questions';
      const response = await fetch(url, { cache: 'no-store' });
      const data = (await response.json().catch(() => null)) as
        | (QuestionListResult & { error?: string })
        | null;

      if (!response.ok || !data || !Array.isArray(data.items)) {
        setBanner({
          kind: 'error',
          message: data?.error ?? 'Không thể tải danh sách câu hỏi.',
        });
        return;
      }

      setItems(data.items);
      setTopics(data.topics);
      setCounts(data.counts);
    } catch {
      setBanner({
        kind: 'error',
        message: 'Mất kết nối máy chủ khi tải kho câu hỏi.',
      });
    } finally {
      setLoadingList(false);
    }
  }, [buildFilterQueryString]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    void fetchQuestions();
  }, [fetchQuestions]);

  const hasActiveFilters = Boolean(
    selectedType ||
      selectedTopic ||
      selectedDifficulty ||
      selectedTag ||
      searchInput.trim()
  );

  function clearAllFilters() {
    setSelectedType('');
    setSelectedTopic('');
    setSelectedDifficulty('');
    setSelectedTag('');
    setSearchInput('');
    setDebouncedSearch('');
  }

  function handleOpenCreate() {
    setEditingItem(null);
    setEditorOpen(true);
  }

  function handleOpenEdit(item: QuestionBankItem) {
    setEditingItem(item);
    setEditorOpen(true);
  }

  function handleQuestionSaved(_item: QuestionBankItem, isEdit: boolean) {
    setBanner({
      kind: 'success',
      message: isEdit
        ? 'Đã cập nhật câu hỏi thành công.'
        : 'Đã thêm câu hỏi mới vào kho.',
    });
    void fetchQuestions();
  }

  async function handleClone(item: QuestionBankItem) {
    setCloningId(item.id);
    setBanner(null);
    try {
      const response = await fetch('/api/questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildClonePayload(item)),
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        setBanner({
          kind: 'error',
          message: data?.error ?? 'Không thể nhân bản câu hỏi.',
        });
        return;
      }

      setBanner({
        kind: 'success',
        message: 'Đã nhân bản câu hỏi vào kho.',
      });
      await fetchQuestions();
    } catch {
      setBanner({
        kind: 'error',
        message: 'Lỗi kết nối khi nhân bản câu hỏi.',
      });
    } finally {
      setCloningId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingTarget) return;
    setDeletingBusy(true);
    setBanner(null);
    try {
      const response = await fetch(`/api/questions/${deletingTarget.id}`, {
        method: 'DELETE',
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        setBanner({
          kind: 'error',
          message: data?.error ?? 'Không thể xóa câu hỏi.',
        });
        return;
      }

      setDeletingTarget(null);
      setBanner({
        kind: 'success',
        message: 'Đã xóa câu hỏi khỏi kho.',
      });
      await fetchQuestions();
    } catch {
      setBanner({
        kind: 'error',
        message: 'Lỗi kết nối khi xóa câu hỏi.',
      });
    } finally {
      setDeletingBusy(false);
    }
  }

  function handleExport(format: 'json' | 'csv') {
    const qs = buildFilterQueryString({ format });
    window.location.href = `/api/questions/export?${qs}`;
  }

  function handleImportFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith('.json')) setImportFormat('json');
    else if (lowerName.endsWith('.csv')) setImportFormat('csv');
    else if (lowerName.endsWith('.txt') || lowerName.endsWith('.md')) {
      setImportFormat('text');
    }

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setImportContent(text);
      setImportPreview(null);
      setImportError(null);
    };
    reader.readAsText(file, 'utf-8');
    event.target.value = '';
  }

  async function runBulkImport(dryRun: boolean) {
    if (importContent.trim().length === 0) {
      setImportError('Vui lòng dán nội dung hoặc tải tệp trước khi kiểm tra.');
      return;
    }

    setImportBusy(true);
    setImportError(null);
    try {
      const response = await fetch('/api/questions/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format: importFormat,
          content: importContent,
          dryRun,
        }),
      });

      const data = (await response.json().catch(() => null)) as
        | (BulkImportCommitResult & { error?: string })
        | null;

      if (!response.ok && !data) {
        setImportError('Không thể xử lý dữ liệu import.');
        return;
      }

      if (data && typeof data.validCount === 'number') {
        setImportPreview(data);
      }

      if (!response.ok) {
        setImportError(data?.error ?? 'Import thất bại. Vui lòng kiểm tra lỗi.');
        return;
      }

      if (!dryRun && data) {
        setImportOpen(false);
        setImportContent('');
        setImportPreview(null);
        setBanner({
          kind: 'success',
          message: `Đã nhập thành công ${data.importedCount} câu hỏi vào kho${
            data.errorCount > 0 ? ` (bỏ qua ${data.errorCount} mục lỗi).` : '.'
          }`,
        });
        await fetchQuestions();
      }
    } catch {
      setImportError('Lỗi kết nối máy chủ khi import câu hỏi.');
    } finally {
      setImportBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Page Header */}
      <header className="flex flex-col gap-4 border-b border-[var(--border-line)] pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-cobalt)]">
            Teacher Studio · {teacherName}
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[var(--ink-primary)] sm:text-3xl">
            Kho câu hỏi 4 dạng
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Quản lý ngân hàng Trắc nghiệm, Đúng/Sai, Điền từ và Flashcard; hỗ trợ nhập hàng loạt &amp; xuất dữ liệu.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-[var(--radius-control)] bg-[var(--accent-cobalt)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)]"
          >
            <Plus className="h-4 w-4" />
            <span>Tạo câu hỏi</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setImportOpen(true);
              setImportError(null);
              setImportPreview(null);
            }}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-sm font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
          >
            <Upload className="h-4 w-4" />
            <span>Import hàng loạt</span>
          </button>

          <button
            type="button"
            onClick={() => handleExport('json')}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-cobalt)] hover:text-[var(--ink-primary)] sm:text-sm"
          >
            <Download className="h-4 w-4" />
            <span>Xuất JSON</span>
          </button>

          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-cobalt)] hover:text-[var(--ink-primary)] sm:text-sm"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Xuất CSV</span>
          </button>
        </div>
      </header>

      {/* Feedback Banner */}
      {banner && (
        <div
          role={banner.kind === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 rounded-[var(--radius-control)] border px-4 py-3 text-sm ${
            banner.kind === 'success'
              ? 'border-[var(--state-correct)] bg-[var(--state-correct-soft)] text-[var(--state-correct)]'
              : 'border-[var(--state-wrong)] bg-[var(--state-wrong-soft)] text-[var(--state-wrong)]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {banner.kind === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span className="font-medium">{banner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Đóng thông báo"
            className="rounded p-1 hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Counts by Type (Interactive Type Filter Strip) */}
      <section aria-label="Thống kê theo dạng câu hỏi">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {(
            [
              { key: '', label: 'Tất cả', count: counts.total },
              { key: 'mcq', label: 'Trắc nghiệm', count: counts.mcq },
              { key: 'true_false', label: 'Đúng / Sai', count: counts.true_false },
              { key: 'fill_blank', label: 'Điền từ', count: counts.fill_blank },
              { key: 'flashcard', label: 'Flashcard', count: counts.flashcard },
            ] as ReadonlyArray<{
              key: QuestionItemType | '';
              label: string;
              count: number;
            }>
          ).map((tab) => {
            const active = selectedType === tab.key;
            return (
              <button
                key={tab.key || 'all'}
                type="button"
                onClick={() => setSelectedType(tab.key)}
                className={`flex flex-col items-start rounded-[var(--radius-card)] border px-4 py-3 text-left transition-colors ${
                  active
                    ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)]'
                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                  {tab.label}
                </span>
                <span
                  className={`mt-1 font-serif text-2xl font-bold tabular-nums ${
                    active
                      ? 'text-[var(--accent-cobalt-dark)]'
                      : 'text-[var(--ink-primary)]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Filter Bar */}
      <section
        aria-label="Bộ lọc kho câu hỏi"
        className="rounded-[var(--radius-card)] border border-[var(--border-line)] bg-[var(--bg-surface)] p-4"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm theo nội dung câu hỏi hoặc chủ đề..."
              aria-label="Tìm kiếm câu hỏi"
              className="min-h-[42px] w-full rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] py-2 pl-9 pr-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={selectedTopic}
              onChange={(e) => setSelectedTopic(e.target.value)}
              aria-label="Lọc theo chủ đề"
              className="min-h-[42px] w-full rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--ink-primary)] focus:border-[var(--accent-cobalt)] focus:outline-none"
            >
              <option value="">Tất cả chủ đề ({topics.length})</option>
              {topics.map((topicOption) => (
                <option key={topicOption} value={topicOption}>
                  {topicOption}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={selectedDifficulty}
              onChange={(e) =>
                setSelectedDifficulty(e.target.value as QuestionDifficulty | '')
              }
              aria-label="Lọc theo độ khó"
              className="min-h-[42px] w-full rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--ink-primary)] focus:border-[var(--accent-cobalt)] focus:outline-none"
            >
              <option value="">Mọi độ khó</option>
              <option value="easy">Dễ</option>
              <option value="medium">Trung bình</option>
              <option value="hard">Khó</option>
            </select>
          </div>

          <div className="flex items-center justify-end md:col-span-2">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-cobalt)]"
              >
                <FilterX className="h-4 w-4" />
                <span>Xóa lọc</span>
              </button>
            ) : (
              <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                Hiển thị {items.length} mục
              </span>
            )}
          </div>
        </div>

        {selectedTag && (
          <div className="mt-3 flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
            <span>Đang lọc theo thẻ:</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-cobalt-soft)] px-2.5 py-0.5 font-semibold text-[var(--accent-cobalt-dark)]">
              #{selectedTag}
              <button
                type="button"
                onClick={() => setSelectedTag('')}
                aria-label="Bỏ lọc thẻ"
                className="rounded-full p-0.5 hover:bg-black/10"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          </div>
        )}
      </section>

      {/* Question List */}
      <section aria-label="Danh sách câu hỏi" className="space-y-3">
        {loadingList ? (
          <div className="flex items-center justify-center gap-2.5 rounded-[var(--radius-card)] border border-[var(--border-line)] bg-[var(--bg-surface)] py-14 text-sm text-[var(--ink-secondary)]">
            <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-cobalt)]" />
            <span>Đang tải danh sách câu hỏi...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-[var(--radius-card)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-14 text-center">
            <p className="font-serif text-lg font-semibold text-[var(--ink-primary)]">
              {hasActiveFilters
                ? 'Không tìm thấy câu hỏi khớp bộ lọc'
                : 'Kho câu hỏi đang trống'}
            </p>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--ink-secondary)]">
              {hasActiveFilters
                ? 'Hãy thử điều chỉnh từ khóa, chủ đề hoặc xóa bộ lọc hiện tại.'
                : 'Bắt đầu tạo câu hỏi đầu tiên hoặc nhập nhanh hàng loạt từ văn bản, CSV hoặc JSON.'}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 text-sm font-semibold text-[var(--ink-primary)]"
                >
                  <FilterX className="h-4 w-4" />
                  <span>Xóa bộ lọc</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleOpenCreate}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-[var(--radius-control)] bg-[var(--accent-cobalt)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-cobalt-dark)]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Tạo câu hỏi mới</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportOpen(true)}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--ink-primary)]"
                  >
                    <Upload className="h-4 w-4" />
                    <span>Import hàng loạt</span>
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const typeMeta = ITEM_TYPE_META[item.itemType];
              const diffMeta = DIFFICULTY_META[item.difficulty];

              return (
                <article
                  key={item.id}
                  className="rounded-[var(--radius-card)] border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 transition-colors hover:border-[var(--border-strong)] sm:p-5"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-2.5">
                      {/* Metadata badges */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold ${typeMeta.badgeClass}`}
                        >
                          {typeMeta.shortLabel}
                        </span>
                        <span
                          className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold ${diffMeta.badgeClass}`}
                        >
                          {diffMeta.label}
                        </span>
                        {item.topic && (
                          <span className="inline-flex items-center rounded border border-[var(--border-line)] bg-[var(--bg-subtle)] px-2 py-0.5 text-xs font-medium text-[var(--ink-secondary)]">
                            {item.topic}
                          </span>
                        )}
                        {item.tags.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => setSelectedTag(tag)}
                            className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-muted)] hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt-dark)]"
                          >
                            #{tag}
                          </button>
                        ))}
                      </div>

                      {/* Prompt */}
                      <p className="max-w-[66ch] whitespace-pre-wrap text-sm font-medium leading-relaxed text-[var(--ink-primary)] sm:text-[15px]">
                        {item.itemType === 'fill_blank'
                          ? item.publicPayload.template
                          : item.itemType === 'flashcard'
                            ? item.publicPayload.front
                            : item.prompt}
                      </p>

                      {/* Compact Type-Specific Answer Preview */}
                      <div className="text-xs text-[var(--ink-secondary)]">
                        {item.itemType === 'mcq' && (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="font-semibold text-[var(--state-correct)]">
                              Đáp án đúng:{' '}
                              {MCQ_LETTERS[item.answerPayload.correctIndex]}.{' '}
                              {
                                item.publicPayload.options[
                                  item.answerPayload.correctIndex
                                ]
                              }
                            </span>
                            {item.explanation && (
                              <span className="text-[var(--ink-muted)]">
                                · Có giải thích
                              </span>
                            )}
                          </div>
                        )}

                        {item.itemType === 'true_false' && (
                          <span
                            className={`inline-flex items-center rounded px-2 py-0.5 font-semibold ${
                              item.answerPayload.correctValue
                                ? 'bg-[var(--state-correct-soft)] text-[var(--state-correct)]'
                                : 'bg-[var(--state-wrong-soft)] text-[var(--state-wrong)]'
                            }`}
                          >
                            Đáp án: {item.answerPayload.correctValue ? 'Đúng' : 'Sai'}
                          </span>
                        )}

                        {item.itemType === 'fill_blank' && (
                          <div className="flex flex-wrap items-center gap-2">
                            {item.answerPayload.blanks.map((rule) => (
                              <span
                                key={rule.id}
                                className="inline-flex items-center gap-1 rounded bg-[var(--bg-subtle)] px-2 py-0.5 text-[var(--ink-primary)]"
                              >
                                <code className="font-mono text-[11px] text-[var(--accent-cobalt-dark)]">
                                  {rule.id}:
                                </code>
                                <span>{rule.accepted.join(' / ')}</span>
                              </span>
                            ))}
                          </div>
                        )}

                        {item.itemType === 'flashcard' && (
                          <p className="max-w-[66ch] text-[var(--ink-secondary)]">
                            <span className="font-semibold text-[var(--ink-primary)]">
                              Mặt sau:
                            </span>{' '}
                            {item.answerPayload.back}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Row Quick Actions */}
                    <div className="flex shrink-0 items-center gap-1.5 border-t border-[var(--border-line)] pt-3 sm:border-t-0 sm:pt-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Sửa</span>
                      </button>

                      <button
                        type="button"
                        disabled={cloningId === item.id}
                        onClick={() => void handleClone(item)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] disabled:opacity-50"
                      >
                        {cloningId === item.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>Nhân bản</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeletingTarget(item)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--state-wrong)] hover:border-[var(--state-wrong)] hover:bg-[var(--state-wrong-soft)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Xóa</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Create / Edit Question Modal */}
      <QuestionEditorModal
        open={editorOpen}
        initialItem={editingItem}
        existingTopics={topics}
        onClose={() => setEditorOpen(false)}
        onSaved={handleQuestionSaved}
      />

      {/* Delete Confirmation Dialog */}
      {deletingTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#13263a]/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-question-title"
        >
          <div className="w-full max-w-md rounded-[var(--radius-card)] border border-[var(--border-line)] bg-[var(--bg-surface)] p-5 shadow-xl">
            <h2
              id="delete-question-title"
              className="font-serif text-lg font-bold text-[var(--ink-primary)]"
            >
              Xác nhận xóa câu hỏi
            </h2>
            <p className="mt-2 text-sm text-[var(--ink-secondary)]">
              Bạn chắc chắn muốn xóa câu hỏi này khỏi kho? Các bài tập đã giao trước đó vẫn giữ nguyên bản sao (snapshot) không bị ảnh hưởng.
            </p>
            <p className="mt-3 line-clamp-3 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-3 text-xs font-medium text-[var(--ink-primary)]">
              {deletingTarget.prompt}
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setDeletingTarget(null)}
                className="min-h-[40px] rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--ink-secondary)]"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-[var(--radius-control)] bg-[var(--state-wrong)] px-4 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
              >
                {deletingBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Xóa vĩnh viễn</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Import Modal */}
      {importOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#13263a]/50 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-import-title"
        >
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--border-line)] bg-[var(--bg-subtle)] px-5 py-4">
              <div>
                <h2
                  id="bulk-import-title"
                  className="font-serif text-xl font-bold text-[var(--ink-primary)]"
                >
                  Import câu hỏi hàng loạt
                </h2>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Hỗ trợ cả 4 dạng câu hỏi qua Văn bản nhanh, CSV hoặc JSON (tối đa 200 câu/lần).
                </p>
              </div>
              <button
                type="button"
                disabled={importBusy}
                onClick={() => setImportOpen(false)}
                aria-label="Đóng hộp thoại import"
                className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
              {/* Format Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-1">
                  {(
                    [
                      { id: 'text', label: 'Văn bản nhanh', Icon: FileText },
                      { id: 'csv', label: 'CSV', Icon: FileSpreadsheet },
                      { id: 'json', label: 'JSON', Icon: FileJson },
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      disabled={importBusy}
                      onClick={() => {
                        setImportFormat(id);
                        setImportPreview(null);
                        setImportError(null);
                      }}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[var(--radius-sheet)] px-3 text-xs font-semibold transition-colors ${
                        importFormat === id
                          ? 'bg-[var(--accent-cobalt)] text-white'
                          : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={importBusy}
                    onClick={() => {
                      setImportContent(IMPORT_SAMPLES[importFormat]);
                      setImportPreview(null);
                      setImportError(null);
                    }}
                    className="min-h-[36px] rounded-[var(--radius-control)] border border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] px-3 text-xs font-semibold text-[var(--accent-cobalt-dark)] hover:bg-[var(--accent-cobalt)] hover:text-white"
                  >
                    Chèn mẫu 4 dạng
                  </button>

                  <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-cobalt)]">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Chọn tệp</span>
                    <input
                      type="file"
                      accept=".json,.csv,.txt,.md"
                      onChange={handleImportFileUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              {/* Format Hint */}
              <div className="rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs text-[var(--ink-secondary)]">
                {importFormat === 'text' && (
                  <p>
                    Ngăn cách mỗi câu bằng 1 dòng trống. Trắc nghiệm dùng{' '}
                    <code>A./*B./C./D.</code>; Đúng/Sai dùng{' '}
                    <code>[Đ/S] Mệnh đề -&gt; Đúng|Sai</code> (không thêm giải thích);
                    Điền từ dùng{' '}
                    <code>[ĐIỀN TỪ] ... &#123;&#123;blank_1&#125;&#125; | blank_1: đáp án 1 / đáp án 2</code>;
                    Flashcard dùng <code>[THẺ] Mặt trước | Mặt sau</code>.
                  </p>
                )}
                {importFormat === 'csv' && (
                  <p>
                    Cột chuẩn:{' '}
                    <code className="break-all">
                      item_type,topic,difficulty,tags,prompt,option_a,option_b,option_c,option_d,correct_answer,explanation,hint,example
                    </code>
                    . Dòng <code>true_false</code> và <code>flashcard</code> phải để trống cột{' '}
                    <code>explanation</code>.
                  </p>
                )}
                {importFormat === 'json' && (
                  <p>
                    Dán mảng JSON câu hỏi theo đúng lược đồ 4 dạng (hoặc tệp JSON vừa xuất từ nút Xuất JSON).
                  </p>
                )}
              </div>

              {/* Content Textarea */}
              <div>
                <label
                  htmlFor="bulk-import-textarea"
                  className="mb-1.5 block text-xs font-semibold text-[var(--ink-secondary)]"
                >
                  Nội dung dữ liệu ({importFormat.toUpperCase()})
                </label>
                <textarea
                  id="bulk-import-textarea"
                  rows={10}
                  disabled={importBusy}
                  value={importContent}
                  onChange={(e) => {
                    setImportContent(e.target.value);
                    setImportPreview(null);
                  }}
                  placeholder="Dán nội dung câu hỏi vào đây hoặc nhấn 'Chèn mẫu 4 dạng' để xem cú pháp..."
                  className="w-full rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 font-mono text-xs leading-relaxed text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none"
                />
              </div>

              {importError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[var(--radius-control)] border border-[var(--state-wrong)] bg-[var(--state-wrong-soft)] px-3.5 py-2.5 text-xs text-[var(--state-wrong)]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{importError}</span>
                </div>
              )}

              {/* Dry-run Preview Results */}
              {importPreview && (
                <div className="space-y-3 rounded-[var(--radius-card)] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-4">
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--state-correct)] tabular-nums">
                      <CheckCircle2 className="h-4 w-4" />
                      {importPreview.validCount} câu hỏi hợp lệ
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 font-semibold tabular-nums ${
                        importPreview.errorCount > 0
                          ? 'text-[var(--state-wrong)]'
                          : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      <AlertCircle className="h-4 w-4" />
                      {importPreview.errorCount} mục lỗi
                    </span>
                  </div>

                  {importPreview.validItems.length > 0 && (
                    <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-[var(--radius-control)] border border-[var(--border-line)] bg-[var(--bg-surface)] p-3">
                      {importPreview.validItems.slice(0, 8).map((validItem, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-2 text-xs text-[var(--ink-primary)]"
                        >
                          <span className="shrink-0 rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-semibold text-[var(--accent-cobalt-dark)]">
                            {ITEM_TYPE_META[validItem.itemType].shortLabel}
                          </span>
                          <span className="truncate">{validItem.prompt}</span>
                        </div>
                      ))}
                      {importPreview.validItems.length > 8 && (
                        <p className="text-[11px] text-[var(--ink-muted)]">
                          ... và {importPreview.validItems.length - 8} câu hợp lệ khác.
                        </p>
                      )}
                    </div>
                  )}

                  {importPreview.errors.length > 0 && (
                    <div className="max-h-40 space-y-1 overflow-y-auto rounded-[var(--radius-control)] border border-[var(--state-wrong)]/40 bg-[var(--state-wrong-soft)] p-3 text-xs text-[var(--state-wrong)]">
                      {importPreview.errors.map((err, idx) => (
                        <p key={idx}>
                          <strong>Mục/Dòng #{err.index}:</strong> {err.message}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-line)] bg-[var(--bg-subtle)] px-5 py-3.5">
              <button
                type="button"
                disabled={importBusy}
                onClick={() => setImportOpen(false)}
                className="min-h-[40px] rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--ink-secondary)]"
              >
                Đóng
              </button>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={importBusy || importContent.trim().length === 0}
                  onClick={() => void runBulkImport(true)}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-[var(--radius-control)] border border-[var(--accent-cobalt)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)] disabled:opacity-50"
                >
                  {importBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Kiểm tra trước</span>
                </button>

                <button
                  type="button"
                  disabled={
                    importBusy ||
                    !importPreview ||
                    importPreview.validCount === 0
                  }
                  onClick={() => void runBulkImport(false)}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-[var(--radius-control)] bg-[var(--accent-cobalt)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-cobalt-dark)] disabled:opacity-50"
                >
                  {importBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>
                    Nhập vào kho
                    {importPreview && importPreview.validCount > 0
                      ? ` (${importPreview.validCount} câu)`
                      : ''}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
