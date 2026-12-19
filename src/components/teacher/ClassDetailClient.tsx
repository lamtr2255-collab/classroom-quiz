'use client';

import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  Layers,
  Link2,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import type {
  ClassAssignmentBrief,
  ClassAssignmentMode,
  ClassMemberItem,
  ClassShowAnswerPolicy,
  ClassSummary,
  TeacherClassDetail,
} from '@/modules/classes';

export interface ClassDetailClientProps {
  initialDetail: TeacherClassDetail;
}

type DetailTab = 'assignments' | 'members';

const MODE_LABELS: Record<
  ClassAssignmentMode,
  { label: string; badgeClass: string }
> = {
  practice: {
    label: 'Luyện tập',
    badgeClass:
      'border-[var(--accent-cobalt)]/30 bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt-dark)]',
  },
  exam: {
    label: 'Đề kiểm tra',
    badgeClass:
      'border-[var(--state-wrong)]/30 bg-[var(--state-wrong-soft)] text-[var(--state-wrong)]',
  },
  flashcard_deck: {
    label: 'Bộ Flashcard',
    badgeClass:
      'border-[var(--state-warn)]/30 bg-[var(--state-warn-soft)] text-[var(--state-warn)]',
  },
  mixed: {
    label: 'Hỗn hợp',
    badgeClass:
      'border-[var(--state-correct)]/30 bg-[var(--state-correct-soft)] text-[var(--state-correct)]',
  },
};

const POLICY_LABELS: Record<ClassShowAnswerPolicy, string> = {
  immediate: 'Xem đáp án ngay',
  after_submit: 'Xem sau khi nộp bài',
  after_due: 'Xem sau hạn nộp',
};

function formatDateTimeVi(iso: string | null): string {
  if (!iso) return 'Không giới hạn';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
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

export function ClassDetailClient({ initialDetail }: ClassDetailClientProps) {
  const [classInfo, setClassInfo] = useState<ClassSummary>(
    initialDetail.classInfo
  );
  const [members, setMembers] = useState<ClassMemberItem[]>(
    initialDetail.members
  );
  const [assignments, setAssignments] = useState<ClassAssignmentBrief[]>(
    initialDetail.assignments
  );

  const [activeTab, setActiveTab] = useState<DetailTab>('assignments');
  const [copiedField, setCopiedField] = useState<'code' | 'url' | null>(null);
  const [memberSearch, setMemberSearch] = useState('');
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Edit class modal
  const [isEditClassOpen, setIsEditClassOpen] = useState(false);
  const [editName, setEditName] = useState(classInfo.name);
  const [editSubject, setEditSubject] = useState(classInfo.subject);
  const [isSavingClass, setIsSavingClass] = useState(false);

  // Create assignment modal
  const [isCreateAssignmentOpen, setIsCreateAssignmentOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newMode, setNewMode] = useState<ClassAssignmentMode>('practice');
  const [newTimeLimit, setNewTimeLimit] = useState('');
  const [newMaxAttempts, setNewMaxAttempts] = useState('');
  const [newDueAt, setNewDueAt] = useState('');
  const [newShowPolicy, setNewShowPolicy] =
    useState<ClassShowAnswerPolicy>('after_submit');
  const [newIsPublished, setNewIsPublished] = useState(false);
  const [isCreatingAssignment, setIsCreatingAssignment] = useState(false);
  const [createAssignmentError, setCreateAssignmentError] = useState<
    string | null
  >(null);

  const [busyId, setBusyId] = useState<string | null>(null);

  const activeMemberCount = useMemo(
    () => members.filter((m) => m.status === 'active').length,
    [members]
  );

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.fullName.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.studentCode ?? '').toLowerCase().includes(q)
    );
  }, [members, memberSearch]);

  async function handleCopy(field: 'code' | 'url', value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => {
        setCopiedField((curr) => (curr === field ? null : curr));
      }, 2000);
    } catch {
      setBanner({
        type: 'error',
        message: 'Không thể sao chép tự động. Vui lòng chọn và sao chép thủ công.',
      });
    }
  }

  async function handleSaveClassInfo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsSavingClass(true);
    setBanner(null);
    try {
      const response = await fetch(`/api/classes/${classInfo.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editName.trim(),
          subject: editSubject.trim(),
        }),
      });

      const payload = (await response.json()) as {
        classInfo?: ClassSummary;
        error?: string;
      };

      if (!response.ok || !payload.classInfo) {
        setBanner({
          type: 'error',
          message: payload.error ?? 'Không thể cập nhật thông tin lớp học.',
        });
        return;
      }

      setClassInfo(payload.classInfo);
      setIsEditClassOpen(false);
      setBanner({
        type: 'success',
        message: 'Đã cập nhật thông tin lớp học.',
      });
    } catch {
      setBanner({
        type: 'error',
        message: 'Lỗi kết nối mạng khi cập nhật lớp học.',
      });
    } finally {
      setIsSavingClass(false);
    }
  }

  async function handleToggleArchive() {
    setBusyId('archive');
    setBanner(null);
    try {
      const response = await fetch(`/api/classes/${classInfo.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isArchived: !classInfo.isArchived }),
      });

      const payload = (await response.json()) as {
        classInfo?: ClassSummary;
        error?: string;
      };

      if (!response.ok || !payload.classInfo) {
        setBanner({
          type: 'error',
          message: payload.error ?? 'Không thể thay đổi trạng thái lưu trữ.',
        });
        return;
      }

      setClassInfo(payload.classInfo);
      setBanner({
        type: 'success',
        message: payload.classInfo.isArchived
          ? 'Lớp học đã được lưu trữ.'
          : 'Lớp học đã được mở lại.',
      });
    } catch {
      setBanner({
        type: 'error',
        message: 'Lỗi kết nối mạng khi cập nhật trạng thái lớp.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateAssignment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCreateAssignmentError(null);

    const trimmedTitle = newTitle.trim();
    if (trimmedTitle.length < 2) {
      setCreateAssignmentError('Tiêu đề bài giao phải có ít nhất 2 ký tự.');
      return;
    }

    const parsedTimeLimit =
      newTimeLimit.trim().length > 0 ? Number(newTimeLimit.trim()) : null;
    if (
      parsedTimeLimit !== null &&
      (!Number.isInteger(parsedTimeLimit) || parsedTimeLimit <= 0)
    ) {
      setCreateAssignmentError('Thời gian làm bài phải là số nguyên dương (phút).');
      return;
    }

    const parsedMaxAttempts =
      newMaxAttempts.trim().length > 0 ? Number(newMaxAttempts.trim()) : null;
    if (
      parsedMaxAttempts !== null &&
      (!Number.isInteger(parsedMaxAttempts) || parsedMaxAttempts <= 0)
    ) {
      setCreateAssignmentError('Số lượt làm tối đa phải là số nguyên dương.');
      return;
    }

    let dueAtIso: string | null = null;
    if (newDueAt.trim().length > 0) {
      const ms = Date.parse(newDueAt);
      if (Number.isNaN(ms)) {
        setCreateAssignmentError('Hạn nộp không hợp lệ.');
        return;
      }
      dueAtIso = new Date(ms).toISOString();
    }

    setIsCreatingAssignment(true);
    try {
      const response = await fetch('/api/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classId: classInfo.id,
          title: trimmedTitle,
          description: newDescription.trim(),
          mode: newMode,
          timeLimitMin: parsedTimeLimit,
          maxAttempts: parsedMaxAttempts,
          dueAt: dueAtIso,
          showAnswerPolicy: newShowPolicy,
          isPublished: newIsPublished,
        }),
      });

      const payload = (await response.json()) as {
        assignment?: ClassAssignmentBrief;
        error?: string;
      };

      if (!response.ok || !payload.assignment) {
        setCreateAssignmentError(payload.error ?? 'Không thể tạo bài giao mới.');
        return;
      }

      const created = payload.assignment;
      setAssignments((prev) => [created, ...prev]);
      setNewTitle('');
      setNewDescription('');
      setNewMode('practice');
      setNewTimeLimit('');
      setNewMaxAttempts('');
      setNewDueAt('');
      setNewShowPolicy('after_submit');
      setNewIsPublished(false);
      setIsCreateAssignmentOpen(false);
      setActiveTab('assignments');
      setBanner({
        type: 'success',
        message: `Đã tạo bài giao "${created.title}". Mở mục Soạn đề để gắn câu hỏi Snapshot.`,
      });
    } catch {
      setCreateAssignmentError('Lỗi kết nối mạng. Vui lòng thử lại.');
    } finally {
      setIsCreatingAssignment(false);
    }
  }

  async function handleTogglePublish(assignment: ClassAssignmentBrief) {
    setBusyId(assignment.id);
    setBanner(null);
    try {
      const response = await fetch(`/api/assignments/${assignment.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPublished: !assignment.isPublished }),
      });

      const payload = (await response.json()) as {
        assignment?: ClassAssignmentBrief;
        error?: string;
      };

      if (!response.ok || !payload.assignment) {
        setBanner({
          type: 'error',
          message: payload.error ?? 'Không thể cập nhật trạng thái phát hành.',
        });
        return;
      }

      const updated = payload.assignment;
      setAssignments((prev) =>
        prev.map((a) =>
          a.id === assignment.id ? { ...a, ...updated } : a
        )
      );
      setBanner({
        type: 'success',
        message: updated.isPublished
          ? `Đã phát hành bài "${updated.title}" tới học viên trong lớp.`
          : `Đã chuyển bài "${updated.title}" về trạng thái Bản nháp.`,
      });
    } catch {
      setBanner({
        type: 'error',
        message: 'Lỗi kết nối mạng khi cập nhật bài giao.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteAssignment(assignment: ClassAssignmentBrief) {
    const confirmed = window.confirm(
      `Bạn chắc chắn muốn xóa bài giao "${assignment.title}"?\nBản chụp câu hỏi và lịch sử làm bài của bài này sẽ bị xóa.`
    );
    if (!confirmed) return;

    setBusyId(assignment.id);
    setBanner(null);
    try {
      const response = await fetch(`/api/assignments/${assignment.id}`, {
        method: 'DELETE',
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setBanner({
          type: 'error',
          message: payload.error ?? 'Không thể xóa bài giao.',
        });
        return;
      }

      setAssignments((prev) => prev.filter((a) => a.id !== assignment.id));
      setBanner({
        type: 'success',
        message: `Đã xóa bài giao "${assignment.title}".`,
      });
    } catch {
      setBanner({
        type: 'error',
        message: 'Lỗi kết nối mạng khi xóa bài giao.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleMemberAction(
    member: ClassMemberItem,
    nextStatus: 'active' | 'removed'
  ) {
    if (nextStatus === 'removed') {
      const ok = window.confirm(
        `Mời học viên "${member.fullName}" khỏi lớp?\nHọc viên bị mời ra sẽ không thể tự dùng mã lớp để vào lại trừ khi bạn khôi phục.`
      );
      if (!ok) return;
    }

    setBusyId(member.studentId);
    setBanner(null);
    try {
      const response = await fetch(
        `/api/classes/${classInfo.id}/members/${member.studentId}`,
        nextStatus === 'removed'
          ? { method: 'DELETE' }
          : {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: 'active' }),
            }
      );

      const payload = (await response.json()) as {
        member?: ClassMemberItem;
        error?: string;
      };

      if (!response.ok || !payload.member) {
        setBanner({
          type: 'error',
          message: payload.error ?? 'Không thể cập nhật trạng thái học viên.',
        });
        return;
      }

      const updated = payload.member;
      setMembers((prev) =>
        prev.map((m) => (m.studentId === member.studentId ? updated : m))
      );
      setBanner({
        type: 'success',
        message:
          nextStatus === 'removed'
            ? `Đã mời học viên "${member.fullName}" khỏi lớp.`
            : `Đã khôi phục quyền tham gia cho "${member.fullName}".`,
      });
    } catch {
      setBanner({
        type: 'error',
        message: 'Lỗi kết nối mạng khi cập nhật thành viên.',
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div>
        <Link
          href="/teacher/classes"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt-dark)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Quay lại Danh sách lớp học</span>
        </Link>
      </div>

      {/* Top Class Header + QR Join Card */}
      <section className="rounded-[4px] border border-[var(--border-line)] border-t-[3px] border-t-[var(--ink-primary)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
          <div className="flex flex-col justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {classInfo.subject && (
                  <span className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--accent-cobalt-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent-cobalt-dark)]">
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    {classInfo.subject}
                  </span>
                )}
                {classInfo.isArchived ? (
                  <span className="rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-desk)] px-2.5 py-0.5 text-xs font-semibold text-[var(--ink-muted)]">
                    Đã lưu trữ
                  </span>
                ) : (
                  <span className="rounded-[4px] bg-[var(--state-correct-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--state-correct)]">
                    Đang mở ghi danh
                  </span>
                )}
              </div>

              <h1 className="mt-2 font-serif text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
                {classInfo.name}
              </h1>

              {/* Join Code + Copy Link Box */}
              <div className="mt-4 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                      Mã tham gia lớp (6 ký tự)
                    </p>
                    <p className="mt-0.5 font-mono text-2xl font-bold tracking-[0.22em] text-[var(--ink-primary)] tabular-nums">
                      {classInfo.joinCode}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy('code', classInfo.joinCode)}
                      className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
                    >
                      {copiedField === 'code' ? (
                        <Check
                          className="h-4 w-4 text-[var(--state-correct)]"
                          aria-hidden="true"
                        />
                      ) : (
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>
                        {copiedField === 'code' ? 'Đã chép mã' : 'Sao chép mã'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopy('url', initialDetail.joinUrl)}
                      className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] bg-[var(--accent-cobalt)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-cobalt-dark)]"
                    >
                      {copiedField === 'url' ? (
                        <Check className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Link2 className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>
                        {copiedField === 'url'
                          ? 'Đã chép liên kết'
                          : 'Sao chép liên kết mời'}
                      </span>
                    </button>
                  </div>
                </div>

                <p className="mt-2.5 break-all rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs text-[var(--ink-secondary)]">
                  {initialDetail.joinUrl}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-line)] pt-4">
              <Link
                href={`/teacher/classes/${classInfo.id}/progress`}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[var(--ink-primary)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-cobalt-dark)]"
              >
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ma trận tiến độ &amp; Báo cáo</span>
              </Link>

              <button
                type="button"
                onClick={() => {
                  setEditName(classInfo.name);
                  setEditSubject(classInfo.subject);
                  setIsEditClassOpen(true);
                }}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sửa thông tin lớp</span>
              </button>

              <button
                type="button"
                disabled={busyId === 'archive'}
                onClick={handleToggleArchive}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-50"
              >
                {busyId === 'archive' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : classInfo.isArchived ? (
                  <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {classInfo.isArchived ? 'Mở lại lớp' : 'Lưu trữ lớp'}
                </span>
              </button>
            </div>
          </div>

          {/* Local QR PNG Data URL Preview rendered safely via img tag */}
          <div className="flex flex-col items-center justify-center rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-4 text-center">
            <div className="rounded-[6px] border border-[var(--border-line)] bg-white p-2">
              <img
                src={initialDetail.qrDataUrl}
                alt={`Mã QR tham gia lớp ${classInfo.name}`}
                width={200}
                height={200}
                className="h-[200px] w-[200px] block"
              />
            </div>
            <p className="mt-2.5 text-xs font-semibold text-[var(--ink-primary)]">
              Quét mã QR để vào lớp nhanh
            </p>
            <a
              href={initialDetail.qrDataUrl}
              download={`qr-lop-${classInfo.joinCode}.png`}
              className="mt-2 inline-flex min-h-[38px] items-center gap-1.5 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tải ảnh QR (.png)</span>
            </a>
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

      {/* Tabs Navigation */}
      <section className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-line)] px-5 py-3">
          <div role="tablist" aria-label="Quản trị lớp học" className="flex gap-2">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'assignments'}
              onClick={() => setActiveTab('assignments')}
              className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] px-4 py-2 text-sm font-semibold transition-colors ${
                activeTab === 'assignments'
                  ? 'bg-[var(--accent-cobalt)] text-white'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              <span>Bài giao</span>
              <span
                className={`rounded-[4px] px-1.5 py-0.5 text-xs tabular-nums ${
                  activeTab === 'assignments'
                    ? 'bg-white/20 text-white'
                    : 'bg-[var(--bg-desk)] text-[var(--ink-primary)]'
                }`}
              >
                {assignments.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'members'}
              onClick={() => setActiveTab('members')}
              className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] px-4 py-2 text-sm font-semibold transition-colors ${
                activeTab === 'members'
                  ? 'bg-[var(--accent-cobalt)] text-white'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              <span>Học viên</span>
              <span
                className={`rounded-[4px] px-1.5 py-0.5 text-xs tabular-nums ${
                  activeTab === 'members'
                    ? 'bg-white/20 text-white'
                    : 'bg-[var(--bg-desk)] text-[var(--ink-primary)]'
                }`}
              >
                {activeMemberCount}/{members.length}
              </span>
            </button>
          </div>

          {activeTab === 'assignments' && (
            <button
              type="button"
              onClick={() => {
                setCreateAssignmentError(null);
                setIsCreateAssignmentOpen(true);
              }}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-cobalt-dark)]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Tạo bài giao mới</span>
            </button>
          )}
        </div>

        {/* TAB 1: Assignments */}
        {activeTab === 'assignments' && (
          <div className="p-5">
            {assignments.length === 0 ? (
              <div className="rounded-[6px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] p-10 text-center">
                <Layers
                  className="mx-auto h-9 w-9 text-[var(--ink-muted)]"
                  aria-hidden="true"
                />
                <h2 className="mt-3 font-serif text-lg font-bold text-[var(--ink-primary)]">
                  Chưa có bài giao nào trong lớp
                </h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-[var(--ink-secondary)]">
                  Tạo bài luyện tập, đề kiểm tra có giới hạn giờ hoặc bộ Flashcard
                  rồi chọn câu hỏi snapshot từ kho của bạn.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCreateAssignmentError(null);
                    setIsCreateAssignmentOpen(true);
                  }}
                  className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-cobalt-dark)]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Tạo bài giao đầu tiên</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {assignments.map((assignment) => {
                  const modeMeta = MODE_LABELS[assignment.mode];
                  const isBusy = busyId === assignment.id;
                  return (
                    <article
                      key={assignment.id}
                      className="rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 transition-colors hover:border-[var(--border-strong)]"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-[4px] border px-2 py-0.5 text-xs font-semibold ${modeMeta.badgeClass}`}
                            >
                              {modeMeta.label}
                            </span>
                            {assignment.isPublished ? (
                              <span className="rounded-[4px] bg-[var(--state-correct-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--state-correct)]">
                                Đã phát hành
                              </span>
                            ) : (
                              <span className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-desk)] px-2 py-0.5 text-xs font-semibold text-[var(--ink-muted)]">
                                Bản nháp
                              </span>
                            )}
                          </div>

                          <h3 className="mt-1.5 font-serif text-lg font-bold text-[var(--ink-primary)]">
                            <Link
                              href={`/teacher/classes/${classInfo.id}/assignments/${assignment.id}`}
                              className="hover:text-[var(--accent-cobalt)] hover:underline"
                            >
                              {assignment.title}
                            </Link>
                          </h3>

                          {assignment.description && (
                            <p className="mt-1 max-w-[66ch] text-sm text-[var(--ink-secondary)]">
                              {assignment.description}
                            </p>
                          )}

                          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--ink-secondary)] tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Layers className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" aria-hidden="true" />
                              <strong className="text-[var(--ink-primary)]">
                                {assignment.itemCount}
                              </strong>{' '}
                              câu snapshot
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
                              {assignment.timeLimitMin
                                ? `${assignment.timeLimitMin} phút`
                                : 'Không giới hạn giờ'}
                            </span>
                            <span>
                              Lượt làm:{' '}
                              {assignment.maxAttempts
                                ? `${assignment.maxAttempts} lượt`
                                : 'Không giới hạn'}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
                              Hạn: {formatDateTimeVi(assignment.dueAt)}
                            </span>
                            <span>
                              {POLICY_LABELS[assignment.showAnswerPolicy]}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                          <Link
                            href={`/teacher/classes/${classInfo.id}/assignments/${assignment.id}`}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[var(--accent-cobalt)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-cobalt-dark)]"
                          >
                            <span>Soạn đề &amp; Câu hỏi</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleTogglePublish(assignment)}
                            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : assignment.isPublished ? (
                              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>
                              {assignment.isPublished ? 'Ẩn bài' : 'Phát hành'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteAssignment(assignment)}
                            aria-label={`Xóa bài giao ${assignment.title}`}
                            className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-line)] text-[var(--ink-muted)] hover:border-[var(--state-wrong)]/40 hover:bg-[var(--state-wrong-soft)] hover:text-[var(--state-wrong)] disabled:opacity-50"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Members */}
        {activeTab === 'members' && (
          <div className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[var(--ink-secondary)] tabular-nums">
                Đang học:{' '}
                <strong className="text-[var(--ink-primary)]">
                  {activeMemberCount}
                </strong>{' '}
                · Tổng danh sách:{' '}
                <strong className="text-[var(--ink-primary)]">
                  {members.length}
                </strong>
              </p>

              <div className="relative w-full sm:max-w-xs">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Tìm họ tên, mã SV, email..."
                  aria-label="Tìm học viên trong lớp"
                  className="min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] py-2 pr-3 pl-9 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
                />
              </div>
            </div>

            {filteredMembers.length === 0 ? (
              <div className="rounded-[6px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] p-10 text-center">
                <Users
                  className="mx-auto h-9 w-9 text-[var(--ink-muted)]"
                  aria-hidden="true"
                />
                <h2 className="mt-3 font-serif text-lg font-bold text-[var(--ink-primary)]">
                  {members.length === 0
                    ? 'Chưa có học viên nào tham gia lớp'
                    : 'Không tìm thấy học viên phù hợp'}
                </h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-[var(--ink-secondary)]">
                  Chiếu mã QR hoặc gửi mã lớp{' '}
                  <strong className="font-mono text-[var(--ink-primary)]">
                    {classInfo.joinCode}
                  </strong>{' '}
                  để học viên ghi danh vào lớp.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-[6px] border border-[var(--border-line)]">
                <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                  <thead className="border-b border-[var(--border-line)] bg-[var(--bg-subtle)] text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    <tr>
                      <th className="px-4 py-3">Học viên</th>
                      <th className="px-4 py-3">Mã SV</th>
                      <th className="px-4 py-3">Ngày tham gia</th>
                      <th className="px-4 py-3">Trạng thái</th>
                      <th className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-line)]">
                    {filteredMembers.map((member) => {
                      const isBusy = busyId === member.studentId;
                      return (
                        <tr
                          key={member.studentId}
                          className="hover:bg-[var(--bg-subtle)]/60"
                        >
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[var(--ink-primary)]">
                              {member.fullName}
                            </p>
                            <p className="text-xs text-[var(--ink-secondary)]">
                              {member.email}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-[var(--ink-primary)] tabular-nums">
                            {member.studentCode ?? '—'}
                          </td>
                          <td className="px-4 py-3 text-xs text-[var(--ink-secondary)] tabular-nums">
                            {formatDateTimeVi(member.joinedAt)}
                          </td>
                          <td className="px-4 py-3">
                            {member.status === 'active' ? (
                              <span className="inline-flex rounded-[4px] bg-[var(--state-correct-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--state-correct)]">
                                Đang học
                              </span>
                            ) : (
                              <span className="inline-flex rounded-[4px] bg-[var(--state-wrong-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--state-wrong)]">
                                Đã mời khỏi lớp
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {member.status === 'active' ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleMemberAction(member, 'removed')
                                }
                                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--state-wrong)]/30 bg-[var(--state-wrong-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--state-wrong)] hover:bg-[var(--state-wrong)] hover:text-white disabled:opacity-50"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                <span>Mời khỏi lớp</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleMemberAction(member, 'active')
                                }
                                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--state-correct)]/30 bg-[var(--state-correct-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--state-correct)] hover:bg-[var(--state-correct)] hover:text-white disabled:opacity-50"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                <span>Khôi phục</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Edit Class Info Modal */}
      {isEditClassOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-class-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="w-full max-w-lg rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--border-line)] px-5 py-4">
              <h2
                id="edit-class-title"
                className="font-serif text-lg font-bold text-[var(--ink-primary)]"
              >
                Chỉnh sửa thông tin lớp học
              </h2>
              <button
                type="button"
                onClick={() => setIsEditClassOpen(false)}
                aria-label="Đóng hộp thoại"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleSaveClassInfo} className="space-y-4 p-5">
              <div>
                <label
                  htmlFor="edit-class-name"
                  className="block text-sm font-semibold text-[var(--ink-primary)]"
                >
                  Tên lớp học <span className="text-[var(--state-wrong)]">*</span>
                </label>
                <input
                  id="edit-class-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] px-3.5 py-2 text-sm text-[var(--ink-primary)]"
                />
              </div>
              <div>
                <label
                  htmlFor="edit-class-subject"
                  className="block text-sm font-semibold text-[var(--ink-primary)]"
                >
                  Môn học / Học phần
                </label>
                <input
                  id="edit-class-subject"
                  type="text"
                  maxLength={120}
                  value={editSubject}
                  onChange={(e) => setEditSubject(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] px-3.5 py-2 text-sm text-[var(--ink-primary)]"
                />
              </div>
              <div className="flex justify-end gap-2.5 border-t border-[var(--border-line)] pt-4">
                <button
                  type="button"
                  onClick={() => setIsEditClassOpen(false)}
                  className="min-h-[44px] cursor-pointer rounded-[6px] border border-[var(--border-line)] px-4 py-2 text-sm font-semibold text-[var(--ink-secondary)]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSavingClass}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-cobalt-dark)] disabled:opacity-50"
                >
                  {isSavingClass && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>Lưu thay đổi</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Assignment Modal */}
      {isCreateAssignmentOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-assignment-title"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/45 p-4"
        >
          <div className="my-8 w-full max-w-xl rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--border-line)] px-5 py-4">
              <h2
                id="create-assignment-title"
                className="font-serif text-lg font-bold text-[var(--ink-primary)]"
              >
                Tạo bài giao mới cho lớp {classInfo.name}
              </h2>
              <button
                type="button"
                onClick={() => setIsCreateAssignmentOpen(false)}
                aria-label="Đóng hộp thoại"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateAssignment} className="space-y-4 p-5">
              {createAssignmentError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[6px] border border-[var(--state-wrong)]/30 bg-[var(--state-wrong-soft)] px-3.5 py-2.5 text-sm text-[var(--state-wrong)]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{createAssignmentError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="assign-title"
                  className="block text-sm font-semibold text-[var(--ink-primary)]"
                >
                  Tiêu đề bài giao <span className="text-[var(--state-wrong)]">*</span>
                </label>
                <input
                  id="assign-title"
                  type="text"
                  required
                  minLength={2}
                  maxLength={200}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="VD: Kiểm tra Chương 1 — Kiến trúc Máy tính"
                  className="mt-1.5 min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] px-3.5 py-2 text-sm text-[var(--ink-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor="assign-desc"
                  className="block text-sm font-semibold text-[var(--ink-primary)]"
                >
                  Hướng dẫn / Mô tả
                </label>
                <textarea
                  id="assign-desc"
                  rows={2}
                  maxLength={2000}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Ghi chú ngắn cho học viên trước khi làm bài..."
                  className="mt-1.5 w-full rounded-[6px] border border-[var(--border-line)] px-3.5 py-2 text-sm text-[var(--ink-primary)]"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="assign-mode"
                    className="block text-sm font-semibold text-[var(--ink-primary)]"
                  >
                    Chế độ bài giao
                  </label>
                  <select
                    id="assign-mode"
                    value={newMode}
                    onChange={(e) =>
                      setNewMode(e.target.value as ClassAssignmentMode)
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--ink-primary)]"
                  >
                    <option value="practice">Luyện tập (Practice)</option>
                    <option value="exam">Đề kiểm tra (Exam — không Flashcard)</option>
                    <option value="flashcard_deck">
                      Bộ thẻ Flashcard (Chỉ Flashcard)
                    </option>
                    <option value="mixed">Hỗn hợp (Câu chấm điểm + Flashcard)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="assign-policy"
                    className="block text-sm font-semibold text-[var(--ink-primary)]"
                  >
                    Chính sách công bố đáp án
                  </label>
                  <select
                    id="assign-policy"
                    value={newShowPolicy}
                    onChange={(e) =>
                      setNewShowPolicy(e.target.value as ClassShowAnswerPolicy)
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--ink-primary)]"
                  >
                    <option value="after_submit">Sau khi học viên nộp bài</option>
                    <option value="immediate">Hiển thị ngay khi luyện tập</option>
                    <option value="after_due">Chỉ hiển thị sau hạn nộp</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="assign-time"
                    className="block text-sm font-semibold text-[var(--ink-primary)]"
                  >
                    Thời gian (phút)
                  </label>
                  <input
                    id="assign-time"
                    type="number"
                    min={1}
                    max={1440}
                    value={newTimeLimit}
                    onChange={(e) => setNewTimeLimit(e.target.value)}
                    placeholder="Không giới hạn"
                    className="mt-1.5 min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] px-3 py-2 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="assign-attempts"
                    className="block text-sm font-semibold text-[var(--ink-primary)]"
                  >
                    Số lượt tối đa
                  </label>
                  <input
                    id="assign-attempts"
                    type="number"
                    min={1}
                    max={100}
                    value={newMaxAttempts}
                    onChange={(e) => setNewMaxAttempts(e.target.value)}
                    placeholder="Không giới hạn"
                    className="mt-1.5 min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] px-3 py-2 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="assign-due"
                    className="block text-sm font-semibold text-[var(--ink-primary)]"
                  >
                    Hạn nộp
                  </label>
                  <input
                    id="assign-due"
                    type="datetime-local"
                    value={newDueAt}
                    onChange={(e) => setNewDueAt(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] px-2.5 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] px-3.5 py-2 text-sm text-[var(--ink-primary)]">
                <input
                  type="checkbox"
                  checked={newIsPublished}
                  onChange={(e) => setNewIsPublished(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent-cobalt)]"
                />
                <span>
                  Phát hành ngay cho học viên (thường nên để Bản nháp cho tới khi
                  gắn đủ câu hỏi)
                </span>
              </label>

              <div className="flex justify-end gap-2.5 border-t border-[var(--border-line)] pt-4">
                <button
                  type="button"
                  onClick={() => setIsCreateAssignmentOpen(false)}
                  className="min-h-[44px] cursor-pointer rounded-[6px] border border-[var(--border-line)] px-4 py-2 text-sm font-semibold text-[var(--ink-secondary)]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isCreatingAssignment}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-cobalt-dark)] disabled:opacity-50"
                >
                  {isCreatingAssignment && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>Tạo bài giao</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
