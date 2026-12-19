'use client';

import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Loader2,
  Plus,
  QrCode,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { TeacherClassSummary } from '@/modules/classes';

export interface ClassListClientProps {
  initialClasses: TeacherClassSummary[];
  teacherName: string;
}

type ArchiveFilter = 'active' | 'archived' | 'all';

function formatDateVi(iso: string): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function ClassListClient({
  initialClasses,
  teacherName,
}: ClassListClientProps) {
  const [classes, setClasses] = useState<TeacherClassSummary[]>(initialClasses);
  const [filter, setFilter] = useState<ArchiveFilter>('active');
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Create modal state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Action feedback state
  const [busyClassId, setBusyClassId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const counts = useMemo(() => {
    let active = 0;
    let archived = 0;
    let totalStudents = 0;
    let totalAssignments = 0;
    for (const cls of classes) {
      if (cls.isArchived) {
        archived += 1;
      } else {
        active += 1;
      }
      totalStudents += cls.activeMemberCount;
      totalAssignments += cls.assignmentCount;
    }
    return {
      total: classes.length,
      active,
      archived,
      totalStudents,
      totalAssignments,
    };
  }, [classes]);

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classes.filter((cls) => {
      if (filter === 'active' && cls.isArchived) return false;
      if (filter === 'archived' && !cls.isArchived) return false;
      if (q.length === 0) return true;
      return (
        cls.name.toLowerCase().includes(q) ||
        cls.subject.toLowerCase().includes(q) ||
        cls.joinCode.toLowerCase().includes(q)
      );
    });
  }, [classes, filter, search]);

  async function handleCopyCode(classId: string, joinCode: string) {
    try {
      await navigator.clipboard.writeText(joinCode);
      setCopiedId(classId);
      setTimeout(() => {
        setCopiedId((current) => (current === classId ? null : current));
      }, 2000);
    } catch {
      setBanner({
        type: 'error',
        message: 'Không thể sao chép vào khay nhớ tạm. Vui lòng sao chép thủ công.',
      });
    }
  }

  async function handleCreateClass(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCreateError(null);
    const trimmedName = newName.trim();
    if (trimmedName.length < 2) {
      setCreateError('Tên lớp học phải có ít nhất 2 ký tự.');
      return;
    }

    setIsCreating(true);
    try {
      const response = await fetch('/api/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          subject: newSubject.trim(),
        }),
      });

      const payload = (await response.json()) as {
        classInfo?: TeacherClassSummary;
        error?: string;
      };

      if (!response.ok || !payload.classInfo) {
        setCreateError(payload.error ?? 'Không thể tạo lớp học mới.');
        return;
      }

      const created = payload.classInfo;
      setClasses((prev) => [created, ...prev]);
      setNewName('');
      setNewSubject('');
      setIsCreateOpen(false);
      setFilter('active');
      setBanner({
        type: 'success',
        message: `Đã tạo lớp "${created.name}" với mã tham gia ${created.joinCode}.`,
      });
    } catch {
      setCreateError('Lỗi kết nối mạng. Vui lòng thử lại.');
    } finally {
      setIsCreating(false);
    }
  }

  async function handleToggleArchive(cls: TeacherClassSummary) {
    setBusyClassId(cls.id);
    setBanner(null);
    try {
      const response = await fetch(`/api/classes/${cls.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isArchived: !cls.isArchived }),
      });

      const payload = (await response.json()) as {
        classInfo?: { isArchived: boolean; updatedAt: string };
        error?: string;
      };

      if (!response.ok || !payload.classInfo) {
        setBanner({
          type: 'error',
          message: payload.error ?? 'Không thể cập nhật trạng thái lớp học.',
        });
        return;
      }

      const nextArchived = payload.classInfo.isArchived;
      const nextUpdatedAt = payload.classInfo.updatedAt;
      setClasses((prev) =>
        prev.map((item) =>
          item.id === cls.id
            ? { ...item, isArchived: nextArchived, updatedAt: nextUpdatedAt }
            : item
        )
      );
      setBanner({
        type: 'success',
        message: nextArchived
          ? `Đã lưu trữ lớp "${cls.name}". Học viên mới sẽ không thể tham gia bằng mã cũ.`
          : `Đã mở lại lớp "${cls.name}".`,
      });
    } catch {
      setBanner({
        type: 'error',
        message: 'Lỗi kết nối mạng khi cập nhật lớp học.',
      });
    } finally {
      setBusyClassId(null);
    }
  }

  async function handleDeleteClass(cls: TeacherClassSummary) {
    const confirmed = window.confirm(
      `Bạn chắc chắn muốn xóa vĩnh viễn lớp "${cls.name}"?\nToàn bộ bài giao và dữ liệu thành viên trong lớp này sẽ bị xóa.`
    );
    if (!confirmed) return;

    setBusyClassId(cls.id);
    setBanner(null);
    try {
      const response = await fetch(`/api/classes/${cls.id}`, {
        method: 'DELETE',
      });
      const payload = (await response.json()) as {
        deletedId?: string;
        error?: string;
      };

      if (!response.ok) {
        setBanner({
          type: 'error',
          message: payload.error ?? 'Không thể xóa lớp học.',
        });
        return;
      }

      setClasses((prev) => prev.filter((item) => item.id !== cls.id));
      setBanner({
        type: 'success',
        message: `Đã xóa lớp "${cls.name}".`,
      });
    } catch {
      setBanner({
        type: 'error',
        message: 'Lỗi kết nối mạng khi xóa lớp học.',
      });
    } finally {
      setBusyClassId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <section className="rounded-[4px] border border-[var(--border-line)] border-t-[3px] border-t-[var(--ink-primary)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-cobalt)]">
              Teacher Studio · Quản lý Lớp học
            </p>
            <h1 className="mt-1 font-serif text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
              Lớp học &amp; Mã mời QR
            </h1>
            <p className="mt-1 max-w-[66ch] text-sm text-[var(--ink-secondary)]">
              Tạo lớp học, chia sẻ mã 6 ký tự hoặc mã QR cho học viên của{' '}
              <span className="font-semibold text-[var(--ink-primary)]">
                {teacherName}
              </span>{' '}
              và giao các đề snapshot độc lập từ kho câu hỏi.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setIsCreateOpen(true);
            }}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Tạo lớp học mới</span>
          </button>
        </div>

        {/* Summary Metrics Strip */}
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[var(--border-line)] pt-4 sm:grid-cols-4">
          <div className="rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-3.5 py-2.5">
            <p className="text-xs text-[var(--ink-muted)]">Lớp đang mở</p>
            <p className="mt-0.5 font-serif text-xl font-bold text-[var(--ink-primary)] tabular-nums">
              {counts.active}
            </p>
          </div>
          <div className="rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-3.5 py-2.5">
            <p className="text-xs text-[var(--ink-muted)]">Đã lưu trữ</p>
            <p className="mt-0.5 font-serif text-xl font-bold text-[var(--ink-secondary)] tabular-nums">
              {counts.archived}
            </p>
          </div>
          <div className="rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-3.5 py-2.5">
            <p className="text-xs text-[var(--ink-muted)]">Học viên đang học</p>
            <p className="mt-0.5 font-serif text-xl font-bold text-[var(--accent-cobalt)] tabular-nums">
              {counts.totalStudents}
            </p>
          </div>
          <div className="rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-3.5 py-2.5">
            <p className="text-xs text-[var(--ink-muted)]">Tổng số bài giao</p>
            <p className="mt-0.5 font-serif text-xl font-bold text-[var(--state-correct)] tabular-nums">
              {counts.totalAssignments}
            </p>
          </div>
        </div>
      </section>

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

      {/* Filter & Search Toolbar */}
      <section className="flex flex-col gap-3 rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Lọc trạng thái lớp học"
          className="flex flex-wrap gap-1.5"
        >
          {(
            [
              { key: 'active', label: `Đang hoạt động (${counts.active})` },
              { key: 'archived', label: `Đã lưu trữ (${counts.archived})` },
              { key: 'all', label: `Tất cả (${counts.total})` },
            ] as const
          ).map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.key)}
                className={`min-h-[44px] cursor-pointer rounded-[6px] px-3.5 py-2 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[var(--accent-cobalt)] text-white'
                    : 'border border-[var(--border-line)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên lớp, môn học, mã lớp..."
            aria-label="Tìm kiếm lớp học"
            className="min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] py-2 pr-3 pl-9 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:bg-[var(--bg-surface)]"
          />
        </div>
      </section>

      {/* Class Cards Grid */}
      {filteredClasses.length === 0 ? (
        <section className="rounded-[4px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-10 text-center">
          <QrCode
            className="mx-auto h-10 w-10 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <h2 className="mt-3 font-serif text-lg font-bold text-[var(--ink-primary)]">
            {classes.length === 0
              ? 'Chưa có lớp học nào'
              : 'Không tìm thấy lớp học phù hợp'}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-[var(--ink-secondary)]">
            {classes.length === 0
              ? 'Hãy tạo lớp học đầu tiên để nhận mã 6 ký tự cùng mã QR mời học viên tham gia ngay lập tức.'
              : 'Thử thay đổi bộ lọc trạng thái hoặc từ khóa tìm kiếm.'}
          </p>
          {classes.length === 0 && (
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--accent-cobalt-dark)]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Tạo lớp đầu tiên</span>
            </button>
          )}
        </section>
      ) : (
        <section
          aria-label="Danh sách lớp học"
          className="grid gap-4 md:grid-cols-2"
        >
          {filteredClasses.map((cls) => {
            const isBusy = busyClassId === cls.id;
            const isCopied = copiedId === cls.id;
            return (
              <article
                key={cls.id}
                className={`flex flex-col justify-between rounded-[4px] border bg-[var(--bg-surface)] p-5 transition-colors ${
                  cls.isArchived
                    ? 'border-[var(--border-line)] opacity-85'
                    : 'border-[var(--border-line)] border-l-[3px] border-l-[var(--accent-cobalt)]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {cls.subject && (
                          <span className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--accent-cobalt-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--accent-cobalt-dark)]">
                            <BookOpen className="h-3 w-3" aria-hidden="true" />
                            {cls.subject}
                          </span>
                        )}
                        {cls.isArchived ? (
                          <span className="rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-desk)] px-2 py-0.5 text-xs font-semibold text-[var(--ink-muted)]">
                            Đã lưu trữ
                          </span>
                        ) : (
                          <span className="rounded-[4px] bg-[var(--state-correct-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--state-correct)]">
                            Đang mở
                          </span>
                        )}
                      </div>
                      <h2 className="mt-2 font-serif text-lg font-bold text-[var(--ink-primary)]">
                        <Link
                          href={`/teacher/classes/${cls.id}`}
                          className="hover:text-[var(--accent-cobalt)] hover:underline"
                        >
                          {cls.name}
                        </Link>
                      </h2>
                    </div>

                    {/* Quick Join Code Badge */}
                    <div className="shrink-0 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-right">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                        Mã lớp
                      </p>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <span className="font-mono text-base font-bold tracking-widest text-[var(--ink-primary)] tabular-nums">
                          {cls.joinCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(cls.id, cls.joinCode)}
                          title="Sao chép mã lớp"
                          aria-label={`Sao chép mã lớp ${cls.joinCode}`}
                          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[4px] text-[var(--ink-secondary)] hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)]"
                        >
                          {isCopied ? (
                            <Check
                              className="h-3.5 w-3.5 text-[var(--state-correct)]"
                              aria-hidden="true"
                            />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Stats row */}
                  <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-[var(--ink-secondary)] tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-4 w-4 text-[var(--accent-cobalt)]" aria-hidden="true" />
                      <strong className="text-[var(--ink-primary)]">
                        {cls.activeMemberCount}
                      </strong>{' '}
                      học viên
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="h-4 w-4 text-[var(--state-correct)]" aria-hidden="true" />
                      <strong className="text-[var(--ink-primary)]">
                        {cls.assignmentCount}
                      </strong>{' '}
                      bài giao
                    </span>
                    <span className="text-[var(--ink-muted)]">
                      Tạo ngày {formatDateVi(cls.createdAt)}
                    </span>
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-line)] pt-3.5">
                  <Link
                    href={`/teacher/classes/${cls.id}`}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[var(--accent-cobalt-soft)] px-3.5 py-2 text-sm font-semibold text-[var(--accent-cobalt-dark)] transition-colors hover:bg-[var(--accent-cobalt)] hover:text-white"
                  >
                    <span>Vào lớp &amp; QR</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleArchive(cls)}
                      className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : cls.isArchived ? (
                        <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{cls.isArchived ? 'Mở lại' : 'Lưu trữ'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDeleteClass(cls)}
                      aria-label={`Xóa lớp ${cls.name}`}
                      className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-line)] text-[var(--ink-muted)] transition-colors hover:border-[var(--state-wrong)]/40 hover:bg-[var(--state-wrong-soft)] hover:text-[var(--state-wrong)] disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Create Class Modal */}
      {isCreateOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-class-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="w-full max-w-lg rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--border-line)] px-5 py-4">
              <h2
                id="create-class-title"
                className="font-serif text-lg font-bold text-[var(--ink-primary)]"
              >
                Tạo lớp học mới
              </h2>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                aria-label="Đóng hộp thoại"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateClass} className="space-y-4 p-5">
              {createError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[6px] border border-[var(--state-wrong)]/30 bg-[var(--state-wrong-soft)] px-3.5 py-2.5 text-sm text-[var(--state-wrong)]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{createError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="class-name-input"
                  className="block text-sm font-semibold text-[var(--ink-primary)]"
                >
                  Tên lớp học <span className="text-[var(--state-wrong)]">*</span>
                </label>
                <input
                  id="class-name-input"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="VD: Tin học Đại cương — K68 Nhóm 02"
                  className="mt-1.5 min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)]"
                />
              </div>

              <div>
                <label
                  htmlFor="class-subject-input"
                  className="block text-sm font-semibold text-[var(--ink-primary)]"
                >
                  Môn học / Học phần
                </label>
                <input
                  id="class-subject-input"
                  type="text"
                  maxLength={120}
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="VD: Nhập môn Khoa học Máy tính"
                  className="mt-1.5 min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)]"
                />
              </div>

              <p className="rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs text-[var(--ink-secondary)]">
                Hệ thống sẽ tự động sinh mã lớp 6 ký tự duy nhất (không chứa các ký
                tự dễ nhầm lẫn như 0, O, 1, I, L) cùng mã QR để chiếu trên lớp.
              </p>

              <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border-line)] pt-4">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="min-h-[44px] cursor-pointer rounded-[6px] border border-[var(--border-line)] px-4 py-2 text-sm font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-cobalt-dark)] disabled:opacity-50"
                >
                  {isCreating && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>Tạo lớp học</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
