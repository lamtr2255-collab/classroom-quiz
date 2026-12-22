import type { QuestionItemType } from '@/modules/grading';
import type {
  AttemptErrorCode,
  AttemptErrorStatus,
  AttemptStatus,
  ShowAnswerPolicy,
} from './types';

export const DEFAULT_SUBMISSION_GRACE_SECONDS = 15;

export interface MappedRpcError {
  code: AttemptErrorCode;
  status: AttemptErrorStatus;
  message: string;
}

/**
 * Determines whether full attempt answer keys & feedback may be revealed to the student.
 *
 * - Never reveals full answers while an attempt is still `in_progress`
 *   (individual practice checks use the dedicated `/check` endpoint when policy is `immediate`).
 * - After `submitted` or `expired`:
 *   - `immediate` / `after_submit` -> true
 *   - `after_due` -> true iff `dueAt === null` or `now >= dueAt` (fails closed on invalid dates).
 */
export function shouldRevealAnswers(
  policy: ShowAnswerPolicy,
  attemptStatus: AttemptStatus,
  dueAt: string | null,
  now: Date = new Date()
): boolean {
  if (attemptStatus === 'in_progress') {
    return false;
  }

  if (attemptStatus !== 'submitted' && attemptStatus !== 'expired') {
    return false;
  }

  if (policy === 'immediate' || policy === 'after_submit') {
    return true;
  }

  // policy === 'after_due'
  if (dueAt === null) {
    return true;
  }

  const nowMs = now.getTime();
  const dueMs = new Date(dueAt).getTime();

  if (Number.isNaN(nowMs) || Number.isNaN(dueMs)) {
    return false;
  }

  return nowMs >= dueMs;
}

/**
 * Computes the strict attempt deadline ISO string from `startedAtIso` and `timeLimitMin`.
 * Returns `null` when the assignment has no time limit.
 */
export function computeAttemptDeadlineIso(
  startedAtIso: string,
  timeLimitMin: number | null
): string | null {
  if (timeLimitMin === null || !Number.isFinite(timeLimitMin) || timeLimitMin <= 0) {
    return null;
  }

  const startedMs = new Date(startedAtIso).getTime();
  if (Number.isNaN(startedMs)) {
    throw new RangeError(`Invalid startedAt timestamp: ${startedAtIso}`);
  }

  return new Date(startedMs + timeLimitMin * 60 * 1000).toISOString();
}

/**
 * Checks whether an `in_progress` attempt has exceeded its deadline + grace window.
 */
export function isAttemptDeadlineExceeded(
  startedAtIso: string,
  timeLimitMin: number | null,
  now: Date = new Date(),
  graceSeconds: number = DEFAULT_SUBMISSION_GRACE_SECONDS
): boolean {
  const deadlineIso = computeAttemptDeadlineIso(startedAtIso, timeLimitMin);
  if (deadlineIso === null) {
    return false;
  }

  const safeGraceSec = Number.isFinite(graceSeconds) ? Math.max(0, graceSeconds) : 0;
  const hardDeadlineMs = new Date(deadlineIso).getTime() + safeGraceSec * 1000;
  const nowMs = now.getTime();

  if (Number.isNaN(nowMs)) {
    return false;
  }

  return nowMs > hardDeadlineMs;
}

/**
 * Checks whether an assignment has passed its `due_at` deadline (+ optional grace window).
 * Fails closed (`true`) when `dueAt` is non-null but malformed.
 */
export function isAssignmentPastDue(
  dueAt: string | null,
  now: Date = new Date(),
  graceSeconds: number = 0
): boolean {
  if (dueAt === null) {
    return false;
  }

  const dueMs = new Date(dueAt).getTime();
  if (Number.isNaN(dueMs)) {
    return true;
  }

  const nowMs = now.getTime();
  if (Number.isNaN(nowMs)) {
    return false;
  }

  const safeGraceSec = Number.isFinite(graceSeconds)
    ? Math.max(0, graceSeconds)
    : 0;
  return nowMs > dueMs + safeGraceSec * 1000;
}

/**
 * Domain invariant (agent.md Section 2 & 8):
 * `true_false` and `flashcard` items NEVER expose an explanation string,
 * regardless of whatever value might exist in storage.
 */
export function sanitizeRevealedExplanation(
  itemType: QuestionItemType,
  explanation: string | null | undefined
): string | null {
  if (itemType === 'true_false' || itemType === 'flashcard') {
    return null;
  }

  if (typeof explanation !== 'string') {
    return null;
  }

  const trimmed = explanation.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Maps PostgreSQL `submit_graded_attempt` RPC errors into deterministic HTTP statuses & codes.
 */
export function mapRpcSubmissionError(
  errorMessage: string,
  errorCode?: string | null
): MappedRpcError {
  const msg = errorMessage ?? '';
  const pgCode = errorCode ?? '';

  if (msg.includes('ATTEMPT_ALREADY_SUBMITTED')) {
    return {
      code: 'ATTEMPT_ALREADY_SUBMITTED',
      status: 409,
      message: 'Lượt làm bài này đã được nộp trước đó.',
    };
  }

  if (msg.includes('ATTEMPT_TIME_EXPIRED')) {
    return {
      code: 'ATTEMPT_TIME_EXPIRED',
      status: 409,
      message: 'Đã hết thời gian làm bài theo đồng hồ máy chủ.',
    };
  }

  if (msg.includes('ASSIGNMENT_PAST_DUE')) {
    return {
      code: 'ASSIGNMENT_PAST_DUE',
      status: 409,
      message: 'Bài tập đã quá hạn nộp theo đồng hồ máy chủ.',
    };
  }

  if (msg.includes('NOT_ENROLLED')) {
    return {
      code: 'NOT_ENROLLED',
      status: 403,
      message: 'Bạn không còn là thành viên đang hoạt động của lớp học này.',
    };
  }

  if (msg.includes('ASSIGNMENT_NOT_PUBLISHED')) {
    return {
      code: 'ASSIGNMENT_NOT_PUBLISHED',
      status: 403,
      message: 'Bài tập này chưa được giảng viên mở hoặc đã bị ẩn.',
    };
  }

  if (msg.includes('ATTEMPT_NOT_OPEN')) {
    return {
      code: 'ATTEMPT_NOT_OPEN',
      status: 409,
      message: 'Lượt làm bài không còn ở trạng thái đang mở để nộp.',
    };
  }

  if (msg.includes('ATTEMPT_NOT_FOUND')) {
    return {
      code: 'ATTEMPT_NOT_FOUND',
      status: 404,
      message: 'Không tìm thấy lượt làm bài.',
    };
  }

  if (msg.includes('INVALID_ASSIGNMENT_ITEM')) {
    return {
      code: 'INVALID_ASSIGNMENT_ITEM',
      status: 400,
      message: 'Danh sách câu trả lời chứa câu hỏi không thuộc bài tập này.',
    };
  }

  if (msg.includes('INVALID_ANSWERS_PAYLOAD')) {
    return {
      code: 'VALIDATION_ERROR',
      status: 400,
      message: 'Dữ liệu câu trả lời gửi lên không hợp lệ.',
    };
  }

  if (
    pgCode === '23505' ||
    msg.includes('23505') ||
    /duplicate key/i.test(msg)
  ) {
    return {
      code: 'DUPLICATE_ANSWER',
      status: 409,
      message: 'Phát hiện dữ liệu trả lời bị trùng lặp.',
    };
  }

  return {
    code: 'DATABASE_ERROR',
    status: 500,
    message: 'Không thể lưu kết quả nộp bài vào cơ sở dữ liệu.',
  };
}
