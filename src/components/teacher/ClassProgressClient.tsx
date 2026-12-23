'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileSpreadsheet,
  FileText,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Table2,
  TrendingDown,
  User,
  Users,
  X,
} from 'lucide-react';
import type {
  ClassAssignmentColumn,
  ClassProgressAnalytics,
  ItemAnalysisRow,
  StudentAssignmentCell,
  StudentClassDetailReport,
  StudentMatrixRow,
} from '@/modules/teacher-analytics';

export interface ClassProgressClientProps {
  initialAnalytics: ClassProgressAnalytics;
}

type ActiveTab = 'matrix' | 'item_analysis';
type MatrixFilter = 'all' | 'not_started' | 'below_passing' | 'unmastered_cards';
type ItemTypeFilter = 'all' | 'mcq' | 'true_false' | 'fill_blank';

const MODE_BADGES: Record<
  ClassAssignmentColumn['mode'],
  { label: string; className: string }
> = {
  practice: {
    label: 'Luyện tập',
    className:
      'border-[var(--accent-cobalt)]/25 bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt-dark)]',
  },
  exam: {
    label: 'Kiểm tra',
    className:
      'border-[var(--state-wrong)]/25 bg-[var(--state-wrong-soft)] text-[var(--state-wrong)]',
  },
  flashcard_deck: {
    label: 'Flashcard',
    className:
      'border-[var(--state-warn)]/25 bg-[var(--state-warn-soft)] text-[var(--state-warn)]',
  },
  mixed: {
    label: 'Hỗn hợp',
    className:
      'border-[var(--state-correct)]/25 bg-[var(--state-correct-soft)] text-[var(--state-correct)]',
  },
};

const ITEM_TYPE_META: Record<
  ItemAnalysisRow['itemType'],
  { label: string; className: string }
> = {
  mcq: {
    label: 'Trắc nghiệm',
    className:
      'border-[var(--accent-cobalt)]/25 bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt-dark)]',
  },
  true_false: {
    label: 'Đúng / Sai',
    className:
      'border-[var(--state-correct)]/25 bg-[var(--state-correct-soft)] text-[var(--state-correct)]',
  },
  fill_blank: {
    label: 'Điền từ',
    className:
      'border-[var(--state-warn)]/25 bg-[var(--state-warn-soft)] text-[var(--state-warn)]',
  },
};

function formatDateTimeVi(iso: string | null): string {
  if (!iso) return 'Chưa có';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatShortDateVi(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatDurationSec(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0 giây';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  if (mins === 0) return `${secs} giây`;
  if (secs === 0) return `${mins} phút`;
  return `${mins}p ${secs}s`;
}

function formatScore10(score: number | null): string {
  if (score === null || !Number.isFinite(score)) return '—';
  return score.toFixed(2);
}

function getScoreBadgeClasses(score: number | null): string {
  if (score === null) {
    return 'border-[var(--border-line)] bg-[var(--bg-desk)] text-[var(--ink-muted)]';
  }
  if (score >= 8) {
    return 'border-[var(--state-correct)]/30 bg-[var(--state-correct-soft)] text-[var(--state-correct)]';
  }
  if (score >= 5) {
    return 'border-[var(--border-line)] bg-[var(--bg-subtle)] text-[var(--ink-primary)]';
  }
  return 'border-[var(--state-wrong)]/30 bg-[var(--state-wrong-soft)] text-[var(--state-wrong)]';
}

function getScoreTextClasses(score: number | null): string {
  if (score === null) return 'text-[var(--ink-muted)]';
  if (score >= 8) return 'text-[var(--state-correct)]';
  if (score >= 5) return 'text-[var(--ink-primary)]';
  return 'text-[var(--state-wrong)]';
}

function getWrongRateBarClasses(rate: number): string {
  if (rate >= 50) return 'bg-[var(--state-wrong)]';
  if (rate >= 25) return 'bg-[var(--state-warn)]';
  return 'bg-[var(--state-correct)]';
}

function getWrongRateTextClasses(rate: number): string {
  if (rate >= 50) return 'text-[var(--state-wrong)]';
  if (rate >= 25) return 'text-[var(--state-warn)]';
  return 'text-[var(--state-correct)]';
}

function matchesMatrixFilter(
  student: StudentMatrixRow,
  filter: MatrixFilter
): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'not_started':
      return (
        student.totalPublishedAssignments > 0 &&
        student.completedAssignments === 0
      );
    case 'below_passing':
      return (
        student.averageBestScore10 !== null && student.averageBestScore10 < 5
      );
    case 'unmastered_cards':
      return student.flashcardTotal > 0 && student.flashcardMasteryPercent < 100;
  }
}

function renderAssignmentCell(
  column: ClassAssignmentColumn,
  cell: StudentAssignmentCell | undefined
) {
  if (!cell) {
    return (
      <span className="inline-flex rounded-[8px] border border-[var(--border-line)] bg-[var(--bg-desk)] px-2 py-0.5 text-xs font-medium text-[var(--ink-muted)]">
        Chưa làm
      </span>
    );
  }

  const isFlashcardOnly =
    column.mode === 'flashcard_deck' ||
    (column.gradableItemCount === 0 && column.flashcardItemCount > 0);

  if (isFlashcardOnly) {
    if (cell.status === 'not_started') {
      return (
        <span className="inline-flex rounded-[8px] border border-[var(--border-line)] bg-[var(--bg-desk)] px-2 py-0.5 text-xs font-medium text-[var(--ink-muted)]">
          Chưa ôn
        </span>
      );
    }

    const isDone = cell.status === 'completed';
    return (
      <div className="flex flex-col items-center gap-0.5">
        <span
          className={`inline-flex rounded-[8px] border px-2 py-0.5 text-xs font-semibold tabular-nums ${
            isDone
              ? 'border-[var(--state-correct)]/30 bg-[var(--state-correct-soft)] text-[var(--state-correct)]'
              : 'border-[var(--state-warn)]/30 bg-[var(--state-warn-soft)] text-[var(--state-warn)]'
          }`}
        >
          {cell.flashcardMasteryPercent}%
        </span>
        <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
          {cell.flashcardMastered}/{cell.flashcardTotal} thẻ
        </span>
      </div>
    );
  }

  if (cell.status === 'not_started') {
    return (
      <span className="inline-flex rounded-[8px] border border-[var(--border-line)] bg-[var(--bg-desk)] px-2 py-0.5 text-xs font-medium text-[var(--ink-muted)]">
        Chưa làm
      </span>
    );
  }

  if (cell.status === 'in_progress') {
    return (
      <div className="flex flex-col items-center gap-0.5">
        <span className="inline-flex rounded-[8px] border border-[var(--state-warn)]/30 bg-[var(--state-warn-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--state-warn)]">
          Đang làm
        </span>
        {cell.flashcardTotal > 0 && (
          <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
            Thẻ {cell.flashcardMastered}/{cell.flashcardTotal}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-0.5">
      <span
        className={`inline-flex min-w-[54px] justify-center rounded-[8px] border px-2 py-0.5 text-xs font-bold tabular-nums ${getScoreBadgeClasses(
          cell.bestScore10
        )}`}
      >
        {formatScore10(cell.bestScore10)}
      </span>
      <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
        {cell.attemptCount} lượt
        {cell.latestScore10 !== null &&
        cell.bestScore10 !== null &&
        cell.latestScore10 !== cell.bestScore10
          ? ` · gần nhất ${formatScore10(cell.latestScore10)}`
          : ''}
      </span>
      {cell.flashcardTotal > 0 && (
        <span className="text-[10px] font-medium text-[var(--ink-secondary)] tabular-nums">
          Thẻ: {cell.flashcardMastered}/{cell.flashcardTotal}
        </span>
      )}
    </div>
  );
}

export function ClassProgressClient({
  initialAnalytics,
}: ClassProgressClientProps) {
  const [analytics, setAnalytics] =
    useState<ClassProgressAnalytics>(initialAnalytics);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('matrix');

  // Tab 1 (Matrix) state
  const [matrixFilter, setMatrixFilter] = useState<MatrixFilter>('all');
  const [studentSearch, setStudentSearch] = useState('');

  // Tab 2 (Item Analysis) state
  const [itemTypeFilter, setItemTypeFilter] = useState<ItemTypeFilter>('all');
  const [assignmentFilterId, setAssignmentFilterId] = useState<string>('all');
  const [itemSearch, setItemSearch] = useState('');
  const [expandedFillBlankIds, setExpandedFillBlankIds] = useState<
    Record<string, boolean>
  >({});

  // Student Detail Side Drawer state
  const [selectedStudentRow, setSelectedStudentRow] =
    useState<StudentMatrixRow | null>(null);
  const [studentDetail, setStudentDetail] =
    useState<StudentClassDetailReport | null>(null);
  const [isLoadingStudentDetail, setIsLoadingStudentDetail] = useState(false);
  const [studentDetailError, setStudentDetailError] = useState<string | null>(
    null
  );

  const classId = analytics.classInfo.id;

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    setRefreshError(null);
    try {
      const response = await fetch(`/api/progress/classes/${classId}`, {
        cache: 'no-store',
      });
      const payload = (await response.json()) as ClassProgressAnalytics & {
        error?: string;
      };
      if (!response.ok) {
        setRefreshError(
          payload.error ?? 'Không thể làm mới dữ liệu tiến độ lớp học.'
        );
        return;
      }
      setAnalytics(payload);
    } catch {
      setRefreshError('Lỗi kết nối mạng khi làm mới dữ liệu tiến độ.');
    } finally {
      setIsRefreshing(false);
    }
  }, [classId]);

  const loadStudentDetail = useCallback(
    async (student: StudentMatrixRow) => {
      setSelectedStudentRow(student);
      setStudentDetail(null);
      setStudentDetailError(null);
      setIsLoadingStudentDetail(true);

      try {
        const response = await fetch(
          `/api/progress/classes/${classId}/students/${student.studentId}`,
          { cache: 'no-store' }
        );
        const payload = (await response.json()) as StudentClassDetailReport & {
          error?: string;
        };
        if (!response.ok) {
          setStudentDetailError(
            payload.error ?? 'Không thể tải hồ sơ chi tiết học viên.'
          );
          return;
        }
        setStudentDetail(payload);
      } catch {
        setStudentDetailError(
          'Lỗi kết nối mạng khi tải hồ sơ chi tiết học viên.'
        );
      } finally {
        setIsLoadingStudentDetail(false);
      }
    },
    [classId]
  );

  const closeDrawer = useCallback(() => {
    setSelectedStudentRow(null);
    setStudentDetail(null);
    setStudentDetailError(null);
  }, []);

  useEffect(() => {
    if (!selectedStudentRow) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeDrawer();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedStudentRow, closeDrawer]);

  const matrixFilterCounts = useMemo(() => {
    let notStarted = 0;
    let belowPassing = 0;
    let unmasteredCards = 0;

    for (const student of analytics.students) {
      if (matchesMatrixFilter(student, 'not_started')) notStarted += 1;
      if (matchesMatrixFilter(student, 'below_passing')) belowPassing += 1;
      if (matchesMatrixFilter(student, 'unmastered_cards')) {
        unmasteredCards += 1;
      }
    }

    return {
      all: analytics.students.length,
      not_started: notStarted,
      below_passing: belowPassing,
      unmastered_cards: unmasteredCards,
    };
  }, [analytics.students]);

  const filteredStudents = useMemo(() => {
    const query = studentSearch.trim().toLowerCase();
    return analytics.students.filter((student) => {
      if (!matchesMatrixFilter(student, matrixFilter)) return false;
      if (!query) return true;
      return (
        student.fullName.toLowerCase().includes(query) ||
        student.email.toLowerCase().includes(query) ||
        (student.studentCode ?? '').toLowerCase().includes(query)
      );
    });
  }, [analytics.students, matrixFilter, studentSearch]);

  const itemTypeCounts = useMemo(() => {
    let mcq = 0;
    let trueFalse = 0;
    let fillBlank = 0;

    for (const row of analytics.itemAnalysis) {
      if (row.itemType === 'mcq') mcq += 1;
      else if (row.itemType === 'true_false') trueFalse += 1;
      else if (row.itemType === 'fill_blank') fillBlank += 1;
    }

    return {
      all: analytics.itemAnalysis.length,
      mcq,
      true_false: trueFalse,
      fill_blank: fillBlank,
    };
  }, [analytics.itemAnalysis]);

  const filteredItems = useMemo(() => {
    const query = itemSearch.trim().toLowerCase();
    return analytics.itemAnalysis.filter((row) => {
      if (itemTypeFilter !== 'all' && row.itemType !== itemTypeFilter) {
        return false;
      }
      if (
        assignmentFilterId !== 'all' &&
        row.assignmentId !== assignmentFilterId
      ) {
        return false;
      }
      if (!query) return true;
      return (
        row.promptSnapshot.toLowerCase().includes(query) ||
        row.assignmentTitle.toLowerCase().includes(query)
      );
    });
  }, [analytics.itemAnalysis, itemTypeFilter, assignmentFilterId, itemSearch]);

  function toggleFillBlankPanel(itemId: string) {
    setExpandedFillBlankIds((prev) => ({
      ...prev,
      [itemId]: !prev[itemId],
    }));
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb Back Link */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/teacher/classes/${classId}`}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt-dark)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Quay lại chi tiết lớp học</span>
        </Link>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)] disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{isRefreshing ? 'Đang cập nhật...' : 'Làm mới số liệu'}</span>
        </button>
      </div>

      {/* Header Bar with Class Info & Export Actions */}
      <section className="rounded-[14px] shadow-xs p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {analytics.classInfo.subject && (
                <span className="inline-flex items-center gap-1 rounded-[8px] bg-[var(--accent-cobalt-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent-cobalt-dark)]">
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  {analytics.classInfo.subject}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-2.5 py-0.5 text-xs font-semibold text-[var(--ink-primary)]">
                <span>Mã lớp:</span>
                <span className="font-mono tracking-wider tabular-nums">
                  {analytics.classInfo.joinCode}
                </span>
              </span>
            </div>

            <h1 className="mt-2 font-serif text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
              Tiến độ &amp; Phân tích · {analytics.classInfo.name}
            </h1>

            <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--ink-secondary)]">
              <span>Giảng viên: {analytics.classInfo.teacherName}</span>
              <span className="tabular-nums">
                Tổng hợp lúc: {formatDateTimeVi(analytics.generatedAt)}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={`/api/reports/${classId}/export?format=xlsx`}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] border border-[var(--state-correct)]/35 bg-[var(--state-correct-soft)] px-4 py-2 text-sm font-semibold text-[var(--state-correct)] transition-colors hover:bg-[var(--state-correct)] hover:text-white"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              <span>Xuất Excel (.xlsx)</span>
            </a>

            <a
              href={`/api/reports/${classId}/export?format=pdf`}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] bg-[var(--accent-cobalt)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)]"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              <span>Xuất PDF (.pdf)</span>
            </a>
          </div>
        </div>
      </section>

      {refreshError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-[10px] border border-[var(--state-wrong)]/30 bg-[var(--state-wrong-soft)] px-4 py-3 text-sm text-[var(--state-wrong)]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{refreshError}</span>
          </div>
          <button
            type="button"
            onClick={() => setRefreshError(null)}
            aria-label="Đóng thông báo lỗi"
            className="shrink-0 cursor-pointer rounded p-1 hover:bg-black/5"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Summary KPI Strip (6 metrics) */}
      <section
        aria-label="Chỉ số tổng quan lớp học"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
      >
        <div className="rounded-[14px] shadow-xs p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--ink-secondary)]">
              Sĩ số
            </p>
            <Users
              className="h-4 w-4 text-[var(--accent-cobalt)]"
              aria-hidden="true"
            />
          </div>
          <p className="mt-2 font-serif text-2xl font-bold text-[var(--ink-primary)] tabular-nums">
            {analytics.summary.totalStudents}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--ink-muted)] tabular-nums">
            {analytics.summary.totalPublishedAssignments} bài đã phát hành
          </p>
        </div>

        <div className="rounded-[14px] shadow-xs p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--ink-secondary)]">
              Điểm TB lớp
            </p>
            <BarChart3
              className="h-4 w-4 text-[var(--accent-cobalt)]"
              aria-hidden="true"
            />
          </div>
          <p
            className={`mt-2 font-serif text-2xl font-bold tabular-nums ${getScoreTextClasses(
              analytics.summary.averageClassScore10
            )}`}
          >
            {formatScore10(analytics.summary.averageClassScore10)}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
            Thang điểm 10
          </p>
        </div>

        <div className="rounded-[14px] shadow-xs p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--ink-secondary)]">
              Tỷ lệ hoàn thành
            </p>
            <CheckCircle2
              className="h-4 w-4 text-[var(--state-correct)]"
              aria-hidden="true"
            />
          </div>
          <p className="mt-2 font-serif text-2xl font-bold text-[var(--ink-primary)] tabular-nums">
            {analytics.summary.averageCompletionPercent}%
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
            Trung bình cả lớp
          </p>
        </div>

        <div className="rounded-[14px] shadow-xs p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--ink-secondary)]">
              Flashcard đã thuộc
            </p>
            <Sparkles
              className="h-4 w-4 text-[var(--state-warn)]"
              aria-hidden="true"
            />
          </div>
          <p className="mt-2 font-serif text-2xl font-bold text-[var(--ink-primary)] tabular-nums">
            {analytics.summary.averageFlashcardMasteryPercent}%
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
            SRS Hộp 3 trở lên
          </p>
        </div>

        <div
          className={`rounded-[8px] border p-4 ${
            analytics.summary.notStartedCount > 0
              ? 'border-[var(--state-warn)]/35 bg-[var(--state-warn-soft)]/50'
              : 'border-[var(--border-line)] bg-[var(--bg-surface)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--ink-secondary)]">
              Chưa làm bài
            </p>
            <Clock
              className={`h-4 w-4 ${
                analytics.summary.notStartedCount > 0
                  ? 'text-[var(--state-warn)]'
                  : 'text-[var(--ink-muted)]'
              }`}
              aria-hidden="true"
            />
          </div>
          <p
            className={`mt-2 font-serif text-2xl font-bold tabular-nums ${
              analytics.summary.notStartedCount > 0
                ? 'text-[var(--state-warn)]'
                : 'text-[var(--ink-primary)]'
            }`}
          >
            {analytics.summary.notStartedCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
            0 bài hoàn thành
          </p>
        </div>

        <div
          className={`rounded-[8px] border p-4 ${
            analytics.summary.belowPassingCount > 0
              ? 'border-[var(--state-wrong)]/35 bg-[var(--state-wrong-soft)]/50'
              : 'border-[var(--border-line)] bg-[var(--bg-surface)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--ink-secondary)]">
              Dưới 5.0
            </p>
            <TrendingDown
              className={`h-4 w-4 ${
                analytics.summary.belowPassingCount > 0
                  ? 'text-[var(--state-wrong)]'
                  : 'text-[var(--ink-muted)]'
              }`}
              aria-hidden="true"
            />
          </div>
          <p
            className={`mt-2 font-serif text-2xl font-bold tabular-nums ${
              analytics.summary.belowPassingCount > 0
                ? 'text-[var(--state-wrong)]'
                : 'text-[var(--ink-primary)]'
            }`}
          >
            {analytics.summary.belowPassingCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
            Cần theo sát
          </p>
        </div>
      </section>

      {/* Main Workspace Tabs */}
      <section className="rounded-[14px] shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-line)] px-5 py-3">
          <div
            role="tablist"
            aria-label="Chế độ xem phân tích lớp học"
            className="flex flex-wrap gap-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'matrix'}
              onClick={() => setActiveTab('matrix')}
              className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[10px] px-4 py-2 text-sm font-semibold transition-colors ${
                activeTab === 'matrix'
                  ? 'bg-[var(--accent-cobalt)] text-white'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Table2 className="h-4 w-4" aria-hidden="true" />
              <span>Ma trận tiến độ lớp</span>
              <span
                className={`rounded-[8px] px-1.5 py-0.5 text-xs tabular-nums ${
                  activeTab === 'matrix'
                    ? 'bg-white/20 text-white'
                    : 'bg-[var(--bg-desk)] text-[var(--ink-primary)]'
                }`}
              >
                {analytics.students.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'item_analysis'}
              onClick={() => setActiveTab('item_analysis')}
              className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[10px] px-4 py-2 text-sm font-semibold transition-colors ${
                activeTab === 'item_analysis'
                  ? 'bg-[var(--accent-cobalt)] text-white'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
              <span>Phân tích câu hỏi</span>
              <span
                className={`rounded-[8px] px-1.5 py-0.5 text-xs tabular-nums ${
                  activeTab === 'item_analysis'
                    ? 'bg-white/20 text-white'
                    : 'bg-[var(--bg-desk)] text-[var(--ink-primary)]'
                }`}
              >
                {analytics.itemAnalysis.length}
              </span>
            </button>
          </div>
        </div>

        {/* TAB 1: Class Progress Matrix */}
        {activeTab === 'matrix' && (
          <div className="p-5">
            {/* Filter Pills + Search */}
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label="Lọc nhanh học viên"
              >
                {(
                  [
                    { id: 'all', label: 'Tất cả' },
                    { id: 'not_started', label: 'Chưa làm bài' },
                    { id: 'below_passing', label: 'Dưới 5.0' },
                    { id: 'unmastered_cards', label: 'Chưa thuộc thẻ' },
                  ] as const
                ).map((pill) => {
                  const isActive = matrixFilter === pill.id;
                  const count = matrixFilterCounts[pill.id];
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setMatrixFilter(pill.id)}
                      className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        isActive
                          ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)] text-white'
                          : 'border-[var(--border-line)] bg-[var(--bg-subtle)] text-[var(--ink-primary)] hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]'
                      }`}
                    >
                      <span>{pill.label}</span>
                      <span
                        className={`rounded-[8px] px-1.5 py-0.5 text-[11px] tabular-nums ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full lg:w-72">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Tìm theo họ tên, MSSV, email..."
                  aria-label="Tìm học viên theo tên hoặc mã số"
                  className="min-h-[40px] w-full rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] py-2 pr-3 pl-9 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none"
                />
              </div>
            </div>

            {/* Score Color Legend */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--state-correct)]" />
                  <span>Giỏi (≥ 8.0)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--ink-primary)]" />
                  <span>Đạt (5.0 – 7.99)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--state-wrong)]" />
                  <span>Chưa đạt (&lt; 5.0)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-strong)]" />
                  <span>Chưa làm</span>
                </span>
              </div>
              <span className="text-[11px] text-[var(--ink-muted)]">
                Nhấn vào bất kỳ học viên nào để mở Hồ sơ chi tiết
              </span>
            </div>

            {analytics.students.length === 0 ? (
              <div className="rounded-[10px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] p-10 text-center">
                <Users
                  className="mx-auto h-9 w-9 text-[var(--ink-muted)]"
                  aria-hidden="true"
                />
                <h2 className="mt-3 font-serif text-lg font-bold text-[var(--ink-primary)]">
                  Lớp học chưa có học viên tham gia
                </h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-[var(--ink-secondary)]">
                  Chia sẻ mã lớp{' '}
                  <strong className="font-mono text-[var(--ink-primary)]">
                    {analytics.classInfo.joinCode}
                  </strong>{' '}
                  hoặc mã QR ở trang chi tiết lớp để học viên tham gia và bắt
                  đầu làm bài.
                </p>
              </div>
            ) : filteredStudents.length === 0 ? (
              <div className="rounded-[10px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] p-8 text-center">
                <p className="text-sm font-semibold text-[var(--ink-primary)]">
                  Không có học viên nào khớp với bộ lọc hiện tại.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setMatrixFilter('all');
                    setStudentSearch('');
                  }}
                  className="mt-3 inline-flex min-h-[38px] cursor-pointer items-center rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)]"
                >
                  Đặt lại bộ lọc
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-[10px] border border-[var(--border-line)]">
                <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border-line)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--ink-secondary)]">
                      <th
                        scope="col"
                        className="sticky left-0 z-10 min-w-[220px] border-r border-[var(--border-line)] bg-[var(--bg-subtle)] px-4 py-3"
                      >
                        Học viên
                      </th>
                      <th
                        scope="col"
                        className="min-w-[105px] px-3 py-3 text-right tabular-nums"
                      >
                        Hoàn thành
                      </th>
                      <th
                        scope="col"
                        className="min-w-[92px] px-3 py-3 text-right tabular-nums"
                      >
                        Điểm TB
                      </th>
                      <th
                        scope="col"
                        className="min-w-[140px] border-r border-[var(--border-line)] px-3 py-3 tabular-nums"
                      >
                        Flashcard
                      </th>
                      {analytics.assignments.map((col) => {
                        const modeMeta = MODE_BADGES[col.mode];
                        return (
                          <th
                            key={col.assignmentId}
                            scope="col"
                            className="min-w-[138px] max-w-[180px] px-3 py-3 text-center align-top"
                          >
                            <div className="flex flex-col items-center gap-1">
                              <span
                                className="line-clamp-2 text-xs font-bold text-[var(--ink-primary)]"
                                title={col.title}
                              >
                                {col.title}
                              </span>
                              <div className="flex flex-wrap items-center justify-center gap-1">
                                <span
                                  className={`rounded-[8px] border px-1.5 py-0.5 text-[10px] font-semibold ${modeMeta.className}`}
                                >
                                  {modeMeta.label}
                                </span>
                                {!col.isPublished && (
                                  <span className="rounded-[8px] border border-[var(--border-line)] bg-[var(--bg-desk)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ink-muted)]">
                                    Nháp
                                  </span>
                                )}
                              </div>
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-line)]">
                    {filteredStudents.map((student) => (
                      <tr
                        key={student.studentId}
                        onClick={() => loadStudentDetail(student)}
                        className="group cursor-pointer bg-[var(--bg-surface)] transition-colors hover:bg-[var(--accent-cobalt-soft)]/45"
                      >
                        <td className="sticky left-0 z-10 border-r border-[var(--border-line)] bg-[var(--bg-surface)] px-4 py-3 transition-colors group-hover:bg-[#f2f7fd]">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  loadStudentDetail(student);
                                }}
                                className="cursor-pointer text-left font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent-cobalt)] group-hover:underline"
                              >
                                {student.fullName}
                              </button>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--ink-muted)]">
                                {student.studentCode && (
                                  <span className="rounded-[8px] bg-[var(--bg-desk)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--ink-secondary)] tabular-nums">
                                    {student.studentCode}
                                  </span>
                                )}
                                <span className="truncate text-[11px]">
                                  {student.lastActivityAt
                                    ? `Hoạt động: ${formatShortDateVi(
                                        student.lastActivityAt
                                      )}`
                                    : 'Chưa hoạt động'}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-3 text-right tabular-nums">
                          <div className="font-semibold text-[var(--ink-primary)]">
                            {student.completionPercent}%
                          </div>
                          <div className="text-[11px] text-[var(--ink-muted)]">
                            {student.completedAssignments}/
                            {student.totalPublishedAssignments} bài
                          </div>
                        </td>

                        <td className="px-3 py-3 text-right tabular-nums">
                          <span
                            className={`inline-flex min-w-[54px] justify-center rounded-[8px] border px-2 py-0.5 text-xs font-bold ${getScoreBadgeClasses(
                              student.averageBestScore10
                            )}`}
                          >
                            {formatScore10(student.averageBestScore10)}
                          </span>
                        </td>

                        <td className="border-r border-[var(--border-line)] px-3 py-3 tabular-nums">
                          {student.flashcardTotal === 0 ? (
                            <span className="text-xs text-[var(--ink-muted)]">
                              Không có thẻ
                            </span>
                          ) : (
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-[var(--ink-primary)]">
                                  {student.flashcardMasteryPercent}%
                                </span>
                                <span className="text-[11px] text-[var(--ink-muted)]">
                                  {student.flashcardMasteredTotal}/
                                  {student.flashcardTotal}
                                </span>
                              </div>
                              <div
                                className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-desk)]"
                                aria-label={`Đã thuộc ${student.flashcardMasteryPercent}% thẻ Flashcard`}
                              >
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    student.flashcardMasteryPercent >= 80
                                      ? 'bg-[var(--state-correct)]'
                                      : student.flashcardMasteryPercent >= 40
                                      ? 'bg-[var(--accent-cobalt)]'
                                      : 'bg-[var(--state-warn)]'
                                  }`}
                                  style={{
                                    width: `${Math.min(
                                      100,
                                      Math.max(
                                        0,
                                        student.flashcardMasteryPercent
                                      )
                                    )}%`,
                                  }}
                                />
                              </div>
                            </div>
                          )}
                        </td>

                        {analytics.assignments.map((col) => (
                          <td
                            key={col.assignmentId}
                            className="px-3 py-3 text-center align-middle tabular-nums"
                          >
                            {renderAssignmentCell(
                              col,
                              student.cells[col.assignmentId]
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Item Analysis */}
        {activeTab === 'item_analysis' && (
          <div className="p-5">
            {/* Filters */}
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label="Lọc câu hỏi theo dạng"
              >
                {(
                  [
                    { id: 'all', label: 'Tất cả' },
                    { id: 'mcq', label: 'Trắc nghiệm' },
                    { id: 'true_false', label: 'Đúng / Sai' },
                    { id: 'fill_blank', label: 'Điền từ' },
                  ] as const
                ).map((pill) => {
                  const isActive = itemTypeFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setItemTypeFilter(pill.id)}
                      className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        isActive
                          ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)] text-white'
                          : 'border-[var(--border-line)] bg-[var(--bg-subtle)] text-[var(--ink-primary)] hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]'
                      }`}
                    >
                      <span>{pill.label}</span>
                      <span
                        className={`rounded-[8px] px-1.5 py-0.5 text-[11px] tabular-nums ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                        }`}
                      >
                        {itemTypeCounts[pill.id]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                {analytics.assignments.length > 0 && (
                  <select
                    value={assignmentFilterId}
                    onChange={(e) => setAssignmentFilterId(e.target.value)}
                    aria-label="Lọc theo bài giao"
                    className="min-h-[40px] rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-cobalt)] focus:outline-none"
                  >
                    <option value="all">Tất cả bài giao</option>
                    {analytics.assignments.map((col) => (
                      <option key={col.assignmentId} value={col.assignmentId}>
                        {col.title}
                      </option>
                    ))}
                  </select>
                )}

                <div className="relative w-full sm:w-64">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={itemSearch}
                    onChange={(e) => setItemSearch(e.target.value)}
                    placeholder="Tìm nội dung câu hỏi..."
                    aria-label="Tìm theo nội dung câu hỏi"
                    className="min-h-[40px] w-full rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] py-2 pr-3 pl-9 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {analytics.itemAnalysis.length === 0 ? (
              <div className="rounded-[10px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] p-10 text-center">
                <Layers
                  className="mx-auto h-9 w-9 text-[var(--ink-muted)]"
                  aria-hidden="true"
                />
                <h2 className="mt-3 font-serif text-lg font-bold text-[var(--ink-primary)]">
                  Chưa có câu hỏi chấm điểm để phân tích
                </h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-[var(--ink-secondary)]">
                  Phân tích câu hỏi tự động tổng hợp các câu Trắc nghiệm, Đúng /
                  Sai và Điền từ sau khi phát hành bài giao và học viên nộp bài.
                </p>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="rounded-[10px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] p-8 text-center">
                <p className="text-sm font-semibold text-[var(--ink-primary)]">
                  Không tìm thấy câu hỏi phù hợp với bộ lọc.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredItems.map((item, idx) => {
                  const typeMeta = ITEM_TYPE_META[item.itemType];
                  const isFillBlank = item.itemType === 'fill_blank';
                  const isExpanded =
                    expandedFillBlankIds[item.assignmentItemId] ??
                    (isFillBlank &&
                      item.topWrongFillBlankAnswers.length > 0 &&
                      idx < 3);

                  return (
                    <article
                      key={item.assignmentItemId}
                      className="rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 transition-colors hover:border-[var(--border-strong)]"
                    >
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-[8px] bg-[var(--bg-desk)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--ink-secondary)] tabular-nums">
                              #{idx + 1}
                            </span>
                            <span
                              className={`rounded-[8px] border px-2 py-0.5 text-xs font-semibold ${typeMeta.className}`}
                            >
                              {typeMeta.label}
                            </span>
                            <span className="text-xs font-medium text-[var(--ink-muted)]">
                              {item.assignmentTitle}
                            </span>
                          </div>

                          <p className="mt-2 max-w-[66ch] whitespace-pre-wrap text-sm font-medium text-[var(--ink-primary)]">
                            {item.promptSnapshot}
                          </p>
                        </div>

                        {/* Numeric Stats Column */}
                        <div className="flex shrink-0 flex-col gap-2 lg:w-64">
                          <div className="flex items-baseline justify-between gap-2 tabular-nums">
                            <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                              Tỷ lệ sai
                            </span>
                            <span
                              className={`font-serif text-lg font-bold ${getWrongRateTextClasses(
                                item.wrongRatePercent
                              )}`}
                            >
                              {item.wrongRatePercent}%
                            </span>
                          </div>

                          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-desk)]">
                            <div
                              className={`h-full rounded-full ${getWrongRateBarClasses(
                                item.wrongRatePercent
                              )}`}
                              style={{
                                width: `${Math.min(
                                  100,
                                  Math.max(0, item.wrongRatePercent)
                                )}%`,
                              }}
                            />
                          </div>

                          <div className="grid grid-cols-3 gap-1.5 text-center text-xs tabular-nums">
                            <div className="rounded-[8px] bg-[var(--state-wrong-soft)] px-2 py-1">
                              <p className="text-[10px] text-[var(--ink-secondary)]">
                                Sai
                              </p>
                              <p className="font-bold text-[var(--state-wrong)]">
                                {item.wrongCount}
                              </p>
                            </div>
                            <div className="rounded-[8px] bg-[var(--state-correct-soft)] px-2 py-1">
                              <p className="text-[10px] text-[var(--ink-secondary)]">
                                Đúng
                              </p>
                              <p className="font-bold text-[var(--state-correct)]">
                                {item.correctCount}
                              </p>
                            </div>
                            <div className="rounded-[8px] bg-[var(--bg-subtle)] px-2 py-1">
                              <p className="text-[10px] text-[var(--ink-secondary)]">
                                Tổng lượt
                              </p>
                              <p className="font-bold text-[var(--ink-primary)]">
                                {item.totalAttempts}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Expandable Fill-Blank Wrong Answers Cluster Panel */}
                      {isFillBlank && (
                        <div className="mt-3 border-t border-[var(--border-line)] pt-3">
                          <button
                            type="button"
                            onClick={() =>
                              toggleFillBlankPanel(item.assignmentItemId)
                            }
                            aria-expanded={isExpanded}
                            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-[10px] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)]"
                          >
                            <AlertTriangle
                              className="h-3.5 w-3.5 text-[var(--state-warn)]"
                              aria-hidden="true"
                            />
                            <span>
                              Các từ học viên điền sai phổ biến (
                              <span className="tabular-nums">
                                {item.topWrongFillBlankAnswers.length}
                              </span>
                              )
                            </span>
                            {isExpanded ? (
                              <ChevronUp
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            ) : (
                              <ChevronDown
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            )}
                          </button>

                          {isExpanded && (
                            <div className="mt-2.5 rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-3">
                              {item.topWrongFillBlankAnswers.length === 0 ? (
                                <p className="text-xs text-[var(--ink-muted)]">
                                  Chưa ghi nhận từ điền sai nào (hoặc học viên
                                  để trống).
                                </p>
                              ) : (
                                <div className="space-y-2">
                                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                                    Top từ sai đã gom nhóm theo chuẩn hóa tiếng
                                    Việt (NFC)
                                  </p>
                                  <ul className="divide-y divide-[var(--border-line)] rounded-[14px] shadow-xs">
                                    {item.topWrongFillBlankAnswers.map(
                                      (entry) => {
                                        const share =
                                          item.wrongCount > 0
                                            ? Math.round(
                                                (entry.count /
                                                  item.wrongCount) *
                                                  100
                                              )
                                            : 0;
                                        return (
                                          <li
                                            key={entry.normalizedText}
                                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                                          >
                                            <div className="min-w-0">
                                              <span className="font-semibold text-[var(--state-wrong)]">
                                                “{entry.sampleRawText}”
                                              </span>
                                              {entry.normalizedText !==
                                                entry.sampleRawText && (
                                                <span className="ml-2 text-[11px] text-[var(--ink-muted)]">
                                                  (nhóm chuẩn hóa:{' '}
                                                  {entry.normalizedText})
                                                </span>
                                              )}
                                            </div>
                                            <div className="flex items-center gap-2 tabular-nums">
                                              <span className="rounded-[8px] bg-[var(--state-wrong-soft)] px-2 py-0.5 font-bold text-[var(--state-wrong)]">
                                                {entry.count} lần
                                              </span>
                                              <span className="w-10 text-right text-[11px] text-[var(--ink-muted)]">
                                                {share}%
                                              </span>
                                            </div>
                                          </li>
                                        );
                                      }
                                    )}
                                  </ul>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Student Detail Side Drawer ("Hồ sơ học viên") */}
      {selectedStudentRow && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-drawer-title"
          onClick={closeDrawer}
        >
          <div
            className="flex h-full w-full max-w-xl flex-col border-l border-[var(--border-line)] bg-[var(--bg-surface)] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-line)] bg-[var(--bg-subtle)] px-5 py-4">
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border-2 border-[var(--accent-cobalt)]/35 bg-[var(--bg-surface)] shadow-2xs">
                  <Image
                    src="/images/avatar-student-3d.webp"
                    alt={selectedStudentRow.fullName}
                    fill
                    sizes="48px"
                    className="object-cover object-top"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--accent-cobalt)]">
                    <User className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Hồ sơ học viên</span>
                  </div>
                  <h2
                    id="student-drawer-title"
                    className="mt-0.5 truncate font-serif text-xl font-bold text-[var(--ink-primary)]"
                  >
                    {selectedStudentRow.fullName}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--ink-secondary)]">
                    {selectedStudentRow.studentCode && (
                      <span className="rounded-[8px] bg-[var(--bg-surface)] px-2 py-0.5 font-mono font-semibold text-[var(--ink-primary)] tabular-nums">
                        MSSV: {selectedStudentRow.studentCode}
                      </span>
                    )}
                    <span className="truncate">{selectedStudentRow.email}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Đóng hồ sơ học viên"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-desk)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {isLoadingStudentDetail ? (
                <div className="flex flex-col items-center justify-center gap-3 py-16 text-sm text-[var(--ink-secondary)]">
                  <Loader2
                    className="h-6 w-6 animate-spin text-[var(--accent-cobalt)]"
                    aria-hidden="true"
                  />
                  <span>Đang tải hồ sơ chi tiết học viên...</span>
                </div>
              ) : studentDetailError ? (
                <div className="rounded-[10px] border border-[var(--state-wrong)]/30 bg-[var(--state-wrong-soft)] p-4 text-sm text-[var(--state-wrong)]">
                  <p className="font-semibold">{studentDetailError}</p>
                  <button
                    type="button"
                    onClick={() => loadStudentDetail(selectedStudentRow)}
                    className="mt-3 inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[10px] border border-[var(--state-wrong)]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[var(--state-wrong)] hover:bg-[var(--state-wrong-soft)]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Thử lại</span>
                  </button>
                </div>
              ) : studentDetail ? (
                <>
                  {/* 4 Student KPIs */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-[8px] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-3">
                      <p className="text-[11px] font-semibold text-[var(--ink-secondary)]">
                        Điểm TB
                      </p>
                      <p
                        className={`mt-1 font-serif text-xl font-bold tabular-nums ${getScoreTextClasses(
                          studentDetail.student.averageBestScore10
                        )}`}
                      >
                        {formatScore10(
                          studentDetail.student.averageBestScore10
                        )}
                      </p>
                    </div>

                    <div className="rounded-[8px] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-3">
                      <p className="text-[11px] font-semibold text-[var(--ink-secondary)]">
                        Hoàn thành
                      </p>
                      <p className="mt-1 font-serif text-xl font-bold text-[var(--ink-primary)] tabular-nums">
                        {studentDetail.student.completionPercent}%
                      </p>
                      <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                        {studentDetail.student.completedAssignments}/
                        {studentDetail.student.totalPublishedAssignments} bài
                      </p>
                    </div>

                    <div className="rounded-[8px] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-3">
                      <p className="text-[11px] font-semibold text-[var(--ink-secondary)]">
                        Flashcard
                      </p>
                      <p className="mt-1 font-serif text-xl font-bold text-[var(--ink-primary)] tabular-nums">
                        {studentDetail.student.flashcardMasteryPercent}%
                      </p>
                      <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                        {studentDetail.student.flashcardMasteredTotal}/
                        {studentDetail.student.flashcardTotal} thẻ
                      </p>
                    </div>

                    <div className="rounded-[8px] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-3">
                      <p className="text-[11px] font-semibold text-[var(--ink-secondary)]">
                        Tham gia lớp
                      </p>
                      <p className="mt-1 text-xs font-bold text-[var(--ink-primary)] tabular-nums">
                        {formatShortDateVi(studentDetail.student.joinedAt)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--ink-muted)] tabular-nums">
                        Gần nhất:{' '}
                        {formatShortDateVi(
                          studentDetail.student.lastActivityAt
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Topic Mastery Breakdown */}
                  <section>
                    <h3 className="font-serif text-base font-bold text-[var(--ink-primary)]">
                      Phân bổ theo chủ đề (yếu nhất trước)
                    </h3>
                    {studentDetail.topicBreakdown.length === 0 ? (
                      <p className="mt-2 rounded-[10px] border border-dashed border-[var(--border-line)] bg-[var(--bg-subtle)] p-4 text-xs text-[var(--ink-muted)]">
                        Học viên chưa có lượt nộp bài chấm điểm nào trong lớp để
                        tổng hợp chủ đề.
                      </p>
                    ) : (
                      <div className="mt-2 space-y-2">
                        {studentDetail.topicBreakdown.map((topic) => (
                          <div
                            key={topic.topic}
                            className="rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-3"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-[var(--ink-primary)]">
                                {topic.topic}
                              </span>
                              <span className="font-bold text-[var(--ink-primary)] tabular-nums">
                                {topic.accuracyPercent}% ({topic.correctCount}/
                                {topic.totalAnswered} đúng)
                              </span>
                            </div>
                            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-desk)]">
                              <div
                                className={`h-full rounded-full ${
                                  topic.accuracyPercent >= 80
                                    ? 'bg-[var(--state-correct)]'
                                    : topic.accuracyPercent >= 50
                                    ? 'bg-[var(--accent-cobalt)]'
                                    : 'bg-[var(--state-wrong)]'
                                }`}
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.max(0, topic.accuracyPercent)
                                  )}%`,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Per-Assignment Attempt History */}
                  <section>
                    <h3 className="font-serif text-base font-bold text-[var(--ink-primary)]">
                      Lịch sử làm bài theo từng bài giao
                    </h3>
                    {studentDetail.assignmentHistory.length === 0 ? (
                      <p className="mt-2 rounded-[10px] border border-dashed border-[var(--border-line)] bg-[var(--bg-subtle)] p-4 text-xs text-[var(--ink-muted)]">
                        Lớp học chưa có bài giao nào.
                      </p>
                    ) : (
                      <div className="mt-2 space-y-3">
                        {studentDetail.assignmentHistory.map((item) => {
                          const modeMeta = MODE_BADGES[item.mode];
                          return (
                            <div
                              key={item.assignmentId}
                              className="rounded-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-3.5"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`rounded-[8px] border px-1.5 py-0.5 text-[10px] font-semibold ${modeMeta.className}`}
                                    >
                                      {modeMeta.label}
                                    </span>
                                    {!item.isPublished && (
                                      <span className="rounded-[8px] border border-[var(--border-line)] bg-[var(--bg-desk)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ink-muted)]">
                                        Bản nháp
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-1 text-sm font-bold text-[var(--ink-primary)]">
                                    {item.title}
                                  </p>
                                </div>

                                <div className="text-right tabular-nums">
                                  {item.bestScore10 !== null ? (
                                    <span
                                      className={`inline-flex rounded-[8px] border px-2 py-0.5 text-xs font-bold ${getScoreBadgeClasses(
                                        item.bestScore10
                                      )}`}
                                    >
                                      Cao nhất: {formatScore10(item.bestScore10)}
                                    </span>
                                  ) : item.flashcardTotal > 0 ? (
                                    <span className="inline-flex rounded-[8px] bg-[var(--bg-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--ink-primary)]">
                                      Thẻ {item.flashcardMastered}/
                                      {item.flashcardTotal} (
                                      {item.flashcardMasteryPercent}%)
                                    </span>
                                  ) : (
                                    <span className="inline-flex rounded-[8px] bg-[var(--bg-desk)] px-2 py-0.5 text-xs font-medium text-[var(--ink-muted)]">
                                      Chưa làm
                                    </span>
                                  )}
                                </div>
                              </div>

                              {item.attempts.length > 0 && (
                                <ul className="mt-2.5 divide-y divide-[var(--border-line)] rounded-[8px] border border-[var(--border-line)] bg-[var(--bg-subtle)] text-xs">
                                  {item.attempts.map((att) => (
                                    <li
                                      key={att.attemptId}
                                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 tabular-nums"
                                    >
                                      <div>
                                        <span className="font-semibold text-[var(--ink-primary)]">
                                          Lần #{att.attemptNumber}
                                        </span>
                                        <span className="ml-2 text-[var(--ink-muted)]">
                                          {att.status === 'submitted'
                                            ? `Nộp: ${formatShortDateVi(
                                                att.submittedAt
                                              )}`
                                            : att.status === 'in_progress'
                                            ? `Đang làm (${formatShortDateVi(
                                                att.startedAt
                                              )})`
                                            : `Hết giờ (${formatShortDateVi(
                                                att.startedAt
                                              )})`}
                                        </span>
                                      </div>

                                      <div className="flex items-center gap-2">
                                        {att.status === 'submitted' && (
                                          <>
                                            <span className="text-[11px] text-[var(--ink-secondary)]">
                                              {att.correctCount}/{att.totalCount}{' '}
                                              đúng ·{' '}
                                              {formatDurationSec(
                                                att.timeSpentSec
                                              )}
                                            </span>
                                            <span
                                              className={`rounded-[8px] border px-1.5 py-0.5 font-bold ${getScoreBadgeClasses(
                                                att.score10
                                              )}`}
                                            >
                                              {formatScore10(att.score10)}
                                            </span>
                                          </>
                                        )}
                                      </div>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
