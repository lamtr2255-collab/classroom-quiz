import 'server-only';
import { ZodError } from 'zod';
import {
  fillBlankAnswerPayloadSchema,
  fillBlankPublicPayloadSchema,
  flashcardAnswerPayloadSchema,
  flashcardPublicPayloadSchema,
  gradeAttempt,
  gradeQuestionItem,
  mcqAnswerPayloadSchema,
  mcqPublicPayloadSchema,
  studentResponseSchema,
  trueFalseAnswerPayloadSchema,
  trueFalsePublicPayloadSchema,
  type AttemptItemForGrading,
  type FillBlankAnswerPayload,
  type FillBlankAnswerRule,
  type FillBlankPublicBlank,
  type FlashcardAnswerPayload,
  type GradedItemResult,
  type McqAnswerPayload,
  type QuestionItemType,
  type StudentResponse,
  type TrueFalseAnswerPayload,
} from '@/modules/grading';
import {
  calculateNextFlashcardState,
  isCardDue,
  isCardMastered,
  summarizeDeckProgress,
  type BoxLevel,
  type FlashcardDeckSummary,
  type FlashcardProgressRecord,
} from '@/modules/flashcard-srs';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type { Json, Tables } from '@/lib/supabase/database.types';
import {
  DEFAULT_SUBMISSION_GRACE_SECONDS,
  computeAttemptDeadlineIso,
  isAttemptDeadlineExceeded,
  mapRpcSubmissionError,
  sanitizeRevealedExplanation,
  shouldRevealAnswers,
} from './policy';
import {
  attemptUuidSchema,
  checkItemSchema,
  flipFlashcardSchema,
  reviewFlashcardSchema,
  startAttemptSchema,
  submitAttemptSchema,
} from './schemas';
import {
  AttemptError,
  type AttemptHistoryItemDTO,
  type AttemptRecordDTO,
  type AttemptStateResponseDTO,
  type CheckItemResponseDTO,
  type FlashcardProgressDTO,
  type FlipFlashcardResponseDTO,
  type GradedItemFeedbackDTO,
  type PublicAssignmentSummary,
  type PublicSessionItem,
  type ReviewFlashcardResponseDTO,
  type StartSessionResponseDTO,
  type SubmitAttemptResponseDTO,
} from './types';

type AssignmentRow = Tables<'assignments'>;
type AttemptRow = Tables<'attempts'>;
type FlashcardProgressRow = Tables<'flashcard_progress'>;

interface PublicAssignmentItemRow {
  id: string;
  assignment_id: string;
  order_index: number;
  points: number;
  item_type: QuestionItemType;
  prompt_snapshot: string;
  public_payload_snapshot: Json;
}

interface FullAssignmentItemRow extends PublicAssignmentItemRow {
  answer_payload_snapshot: Json;
  explanation_snapshot: string | null;
}

const PUBLIC_ITEM_COLUMNS =
  'id, assignment_id, order_index, points, item_type, prompt_snapshot, public_payload_snapshot' as const;

const FULL_ITEM_COLUMNS =
  'id, assignment_id, order_index, points, item_type, prompt_snapshot, public_payload_snapshot, answer_payload_snapshot, explanation_snapshot' as const;

const ATTEMPT_COLUMNS =
  'id, assignment_id, student_id, attempt_number, status, started_at, submitted_at, score_10, earned_points, max_points, correct_count, total_count, time_spent_sec' as const;

function toValidationError(error: ZodError, fallback: string): AttemptError {
  const details = error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));
  return new AttemptError(
    'VALIDATION_ERROR',
    details[0]?.message ?? fallback,
    400,
    details
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toNumber(value: number | string | null | undefined): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function toNullableNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function toBoxLevel(value: number): BoxLevel {
  if (value <= 1) return 1;
  if (value === 2) return 2;
  if (value === 3) return 3;
  if (value === 4) return 4;
  return 5;
}

function normalizePublicPayloadFromDb(
  itemType: QuestionItemType,
  raw: Json
): unknown {
  if (!isRecord(raw)) return raw;

  if (itemType === 'fill_blank') {
    if (!Array.isArray(raw.blanks)) return raw;
    const blanks: FillBlankPublicBlank[] = raw.blanks.map((entry) => {
      if (!isRecord(entry)) {
        return { id: '' };
      }
      const id = typeof entry.id === 'string' ? entry.id : '';
      const hint =
        typeof entry.hint === 'string' && entry.hint.trim().length > 0
          ? entry.hint.trim()
          : undefined;
      return hint !== undefined ? { id, hint } : { id };
    });
    return {
      template: typeof raw.template === 'string' ? raw.template : '',
      blanks,
    };
  }

  if (itemType === 'flashcard') {
    const normalized: Record<string, unknown> = {
      front: typeof raw.front === 'string' ? raw.front : '',
    };
    if (typeof raw.hint === 'string' && raw.hint.trim().length > 0) {
      normalized.hint = raw.hint.trim();
    }
    return normalized;
  }

  return raw;
}

function normalizeAnswerPayloadFromDb(
  itemType: QuestionItemType,
  raw: Json
): unknown {
  if (!isRecord(raw)) return raw;

  switch (itemType) {
    case 'mcq': {
      const correctIndex =
        raw.correctIndex !== undefined ? raw.correctIndex : raw.correct_index;
      return { correctIndex };
    }
    case 'true_false': {
      const correctValue =
        raw.correctValue !== undefined ? raw.correctValue : raw.correct_value;
      return { correctValue };
    }
    case 'fill_blank': {
      if (!Array.isArray(raw.blanks)) return raw;
      const blanks: FillBlankAnswerRule[] = raw.blanks.map((entry) => {
        if (!isRecord(entry)) {
          return {
            id: '',
            accepted: [],
            caseSensitive: false,
            ignoreDiacritics: false,
          };
        }
        return {
          id: typeof entry.id === 'string' ? entry.id : '',
          accepted: Array.isArray(entry.accepted)
            ? entry.accepted.filter((v): v is string => typeof v === 'string')
            : [],
          caseSensitive:
            typeof entry.caseSensitive === 'boolean'
              ? entry.caseSensitive
              : Boolean(entry.case_sensitive),
          ignoreDiacritics:
            typeof entry.ignoreDiacritics === 'boolean'
              ? entry.ignoreDiacritics
              : Boolean(entry.ignore_diacritics),
        };
      });
      return { blanks };
    }
    case 'flashcard': {
      const normalized: Record<string, unknown> = {
        back: typeof raw.back === 'string' ? raw.back : '',
      };
      if (typeof raw.example === 'string' && raw.example.trim().length > 0) {
        normalized.example = raw.example.trim();
      }
      return normalized;
    }
  }
}

function mapPublicItemRow(row: PublicAssignmentItemRow): PublicSessionItem {
  const base = {
    id: row.id,
    assignmentId: row.assignment_id,
    orderIndex: row.order_index,
    points: toNumber(row.points),
    prompt: row.prompt_snapshot,
  };

  const normalizedPublic = normalizePublicPayloadFromDb(
    row.item_type,
    row.public_payload_snapshot
  );

  switch (row.item_type) {
    case 'mcq':
      return {
        ...base,
        itemType: 'mcq',
        publicPayload: mcqPublicPayloadSchema.parse(normalizedPublic),
      };
    case 'true_false':
      return {
        ...base,
        itemType: 'true_false',
        publicPayload: trueFalsePublicPayloadSchema.parse(normalizedPublic),
      };
    case 'fill_blank':
      return {
        ...base,
        itemType: 'fill_blank',
        publicPayload: fillBlankPublicPayloadSchema.parse(normalizedPublic),
      };
    case 'flashcard':
      return {
        ...base,
        itemType: 'flashcard',
        publicPayload: flashcardPublicPayloadSchema.parse(normalizedPublic),
      };
  }
}

interface ParsedFullItem {
  row: FullAssignmentItemRow;
  gradingItem: AttemptItemForGrading;
}

function parseFullItemForGrading(row: FullAssignmentItemRow): ParsedFullItem {
  const normalizedPublic = normalizePublicPayloadFromDb(
    row.item_type,
    row.public_payload_snapshot
  );
  const normalizedAnswer = normalizeAnswerPayloadFromDb(
    row.item_type,
    row.answer_payload_snapshot
  );
  const points = toNumber(row.points);

  switch (row.item_type) {
    case 'mcq':
      return {
        row,
        gradingItem: {
          id: row.id,
          points,
          itemType: 'mcq',
          publicPayload: mcqPublicPayloadSchema.parse(normalizedPublic),
          answerPayload: mcqAnswerPayloadSchema.parse(normalizedAnswer),
          explanation: sanitizeRevealedExplanation('mcq', row.explanation_snapshot),
        },
      };
    case 'true_false':
      return {
        row,
        gradingItem: {
          id: row.id,
          points,
          itemType: 'true_false',
          publicPayload: trueFalsePublicPayloadSchema.parse(normalizedPublic),
          answerPayload: trueFalseAnswerPayloadSchema.parse(normalizedAnswer),
          explanation: null,
        },
      };
    case 'fill_blank':
      return {
        row,
        gradingItem: {
          id: row.id,
          points,
          itemType: 'fill_blank',
          publicPayload: fillBlankPublicPayloadSchema.parse(normalizedPublic),
          answerPayload: fillBlankAnswerPayloadSchema.parse(normalizedAnswer),
          explanation: sanitizeRevealedExplanation(
            'fill_blank',
            row.explanation_snapshot
          ),
        },
      };
    case 'flashcard':
      return {
        row,
        gradingItem: {
          id: row.id,
          points: 0,
          itemType: 'flashcard',
          publicPayload: flashcardPublicPayloadSchema.parse(normalizedPublic),
          answerPayload: flashcardAnswerPayloadSchema.parse(normalizedAnswer),
          explanation: null,
        },
      };
  }
}

function buildFeedbackDto(
  parsed: ParsedFullItem,
  graded: GradedItemResult
): GradedItemFeedbackDTO {
  const { gradingItem, row } = parsed;

  if (gradingItem.itemType === 'mcq') {
    const correctAnswer: McqAnswerPayload = gradingItem.answerPayload;
    return {
      itemId: row.id,
      itemType: 'mcq',
      isCorrect: graded.isCorrect,
      pointsAwarded: graded.pointsAwarded,
      maxPoints: graded.maxPoints,
      correctAnswer,
      explanation: sanitizeRevealedExplanation('mcq', row.explanation_snapshot),
    };
  }

  if (gradingItem.itemType === 'true_false') {
    const correctAnswer: TrueFalseAnswerPayload = gradingItem.answerPayload;
    return {
      itemId: row.id,
      itemType: 'true_false',
      isCorrect: graded.isCorrect,
      pointsAwarded: graded.pointsAwarded,
      maxPoints: graded.maxPoints,
      correctAnswer,
      explanation: null,
    };
  }

  if (gradingItem.itemType === 'fill_blank') {
    const correctAnswer: FillBlankAnswerPayload = gradingItem.answerPayload;
    return {
      itemId: row.id,
      itemType: 'fill_blank',
      isCorrect: graded.isCorrect,
      pointsAwarded: graded.pointsAwarded,
      maxPoints: graded.maxPoints,
      blankResults: graded.blankResults ?? [],
      correctAnswer,
      explanation: sanitizeRevealedExplanation(
        'fill_blank',
        row.explanation_snapshot
      ),
    };
  }

  throw new AttemptError(
    'INVALID_ASSIGNMENT_ITEM',
    'Thẻ Flashcard không tạo phản hồi chấm điểm.',
    400
  );
}

function mapAttemptRow(row: AttemptRow): AttemptRecordDTO {
  return {
    id: row.id,
    assignmentId: row.assignment_id,
    studentId: row.student_id,
    attemptNumber: row.attempt_number,
    status: row.status,
    startedAt: row.started_at,
    submittedAt: row.submitted_at,
    score10: toNullableNumber(row.score_10),
    earnedPoints: toNumber(row.earned_points),
    maxPoints: toNumber(row.max_points),
    correctCount: row.correct_count,
    totalCount: row.total_count,
    timeSpentSec: row.time_spent_sec,
  };
}

function mapAttemptHistory(row: AttemptRow): AttemptHistoryItemDTO {
  return {
    id: row.id,
    attemptNumber: row.attempt_number,
    status: row.status,
    startedAt: row.started_at,
    submittedAt: row.submitted_at,
    score10: toNullableNumber(row.score_10),
    earnedPoints: toNumber(row.earned_points),
    maxPoints: toNumber(row.max_points),
    correctCount: row.correct_count,
    totalCount: row.total_count,
    timeSpentSec: row.time_spent_sec,
  };
}

function mapFlashcardProgressRow(
  row: FlashcardProgressRow,
  now: Date
): { record: FlashcardProgressRecord; dto: FlashcardProgressDTO } {
  const boxLevel = toBoxLevel(row.box_level);
  const nextReviewDate = new Date(row.next_review_at);
  const masteredDate = row.mastered_at ? new Date(row.mastered_at) : null;

  const record: FlashcardProgressRecord = {
    assignmentItemId: row.assignment_item_id,
    boxLevel,
    lastRating: row.last_rating,
    reviewCount: row.review_count,
    masteredAt: masteredDate,
    nextReviewAt: nextReviewDate,
  };

  const dto: FlashcardProgressDTO = {
    assignmentItemId: row.assignment_item_id,
    boxLevel,
    lastRating: row.last_rating,
    reviewCount: row.review_count,
    masteredAt: row.mastered_at,
    nextReviewAt: row.next_review_at,
    updatedAt: row.updated_at,
    isMastered: isCardMastered(record),
    isDue: isCardDue(record, now),
  };

  return { record, dto };
}

async function verifyStudentEnrolledInPublishedAssignment(
  studentId: string,
  assignmentId: string
): Promise<{
  assignment: PublicAssignmentSummary;
  rawAssignment: AssignmentRow;
}> {
  const admin = createSupabaseAdminClient();

  const { data: assignmentRow, error: assignmentError } = await admin
    .from('assignments')
    .select(
      'id, class_id, teacher_id, title, description, mode, time_limit_min, max_attempts, due_at, show_answer_policy, is_published, created_at, updated_at'
    )
    .eq('id', assignmentId)
    .maybeSingle();

  if (assignmentError) {
    throw new AttemptError(
      'DATABASE_ERROR',
      'Không thể tải thông tin bài tập.',
      500
    );
  }

  if (!assignmentRow) {
    throw new AttemptError('NOT_FOUND', 'Không tìm thấy bài tập.', 404);
  }

  const [membershipRes, classRes] = await Promise.all([
    admin
      .from('class_members')
      .select('status')
      .eq('class_id', assignmentRow.class_id)
      .eq('student_id', studentId)
      .eq('status', 'active')
      .maybeSingle(),
    admin
      .from('classes')
      .select('id, name, subject')
      .eq('id', assignmentRow.class_id)
      .maybeSingle(),
  ]);

  if (membershipRes.error || classRes.error) {
    throw new AttemptError(
      'DATABASE_ERROR',
      'Không thể xác minh quyền tham gia lớp học.',
      500
    );
  }

  if (!membershipRes.data) {
    throw new AttemptError(
      'NOT_ENROLLED',
      'Bạn chưa tham gia lớp học của bài tập này.',
      403
    );
  }

  if (!assignmentRow.is_published) {
    throw new AttemptError(
      'ASSIGNMENT_NOT_PUBLISHED',
      'Bài tập này chưa được giảng viên mở.',
      403
    );
  }

  return {
    rawAssignment: assignmentRow,
    assignment: {
      id: assignmentRow.id,
      classId: assignmentRow.class_id,
      className: classRes.data?.name ?? 'Lớp học',
      subject: classRes.data?.subject ?? '',
      title: assignmentRow.title,
      description: assignmentRow.description,
      mode: assignmentRow.mode,
      timeLimitMin: assignmentRow.time_limit_min,
      maxAttempts: assignmentRow.max_attempts,
      dueAt: assignmentRow.due_at,
      showAnswerPolicy: assignmentRow.show_answer_policy,
    },
  };
}

async function loadPublicAssignmentSummary(
  assignmentId: string
): Promise<{
  assignment: PublicAssignmentSummary;
  rawAssignment: AssignmentRow;
}> {
  const admin = createSupabaseAdminClient();

  const { data: assignmentRow, error: assignmentError } = await admin
    .from('assignments')
    .select(
      'id, class_id, teacher_id, title, description, mode, time_limit_min, max_attempts, due_at, show_answer_policy, is_published, created_at, updated_at'
    )
    .eq('id', assignmentId)
    .maybeSingle();

  if (assignmentError) {
    throw new AttemptError(
      'DATABASE_ERROR',
      'Không thể tải thông tin bài tập.',
      500
    );
  }

  if (!assignmentRow) {
    throw new AttemptError('NOT_FOUND', 'Không tìm thấy bài tập.', 404);
  }

  const { data: classRow } = await admin
    .from('classes')
    .select('id, name, subject')
    .eq('id', assignmentRow.class_id)
    .maybeSingle();

  return {
    rawAssignment: assignmentRow,
    assignment: {
      id: assignmentRow.id,
      classId: assignmentRow.class_id,
      className: classRow?.name ?? 'Lớp học',
      subject: classRow?.subject ?? '',
      title: assignmentRow.title,
      description: assignmentRow.description,
      mode: assignmentRow.mode,
      timeLimitMin: assignmentRow.time_limit_min,
      maxAttempts: assignmentRow.max_attempts,
      dueAt: assignmentRow.due_at,
      showAnswerPolicy: assignmentRow.show_answer_policy,
    },
  };
}

async function loadFlashcardProgressBundle(
  studentId: string,
  flashcardItemIds: readonly string[],
  now: Date
): Promise<{
  flashcardProgress: Record<string, FlashcardProgressDTO>;
  deckSummary: FlashcardDeckSummary;
}> {
  if (flashcardItemIds.length === 0) {
    return {
      flashcardProgress: {},
      deckSummary: summarizeDeckProgress(0, [], now),
    };
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from('flashcard_progress')
    .select(
      'student_id, assignment_item_id, box_level, last_rating, review_count, mastered_at, next_review_at, updated_at'
    )
    .eq('student_id', studentId)
    .in('assignment_item_id', [...flashcardItemIds]);

  if (error) {
    throw new AttemptError(
      'DATABASE_ERROR',
      'Không thể tải tiến độ ôn tập Flashcard.',
      500
    );
  }

  const records: FlashcardProgressRecord[] = [];
  const flashcardProgress: Record<string, FlashcardProgressDTO> = {};

  for (const row of data ?? []) {
    const mapped = mapFlashcardProgressRow(row, now);
    records.push(mapped.record);
    flashcardProgress[row.assignment_item_id] = mapped.dto;
  }

  const deckSummary = summarizeDeckProgress(
    flashcardItemIds.length,
    records,
    now
  );

  return { flashcardProgress, deckSummary };
}

/**
 * Starts a new student attempt or idempotently resumes an open attempt for a published assignment.
 * For `flashcard_deck` assignments (or assignments containing only flashcards), starts a flashcard session without creating an exam attempt.
 * Strictly loads ONLY public columns — never selects `answer_payload_snapshot`.
 */
export async function startOrResumeAssignmentSession(
  studentId: string,
  rawBody: unknown
): Promise<StartSessionResponseDTO> {
  const parsed = startAttemptSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw toValidationError(parsed.error, 'ID bài tập không hợp lệ.');
  }

  const { assignmentId } = parsed.data;
  const { assignment } = await verifyStudentEnrolledInPublishedAssignment(
    studentId,
    assignmentId
  );

  const admin = createSupabaseAdminClient();
  const { data: publicItemRows, error: itemsError } = await admin
    .from('assignment_items')
    .select(PUBLIC_ITEM_COLUMNS)
    .eq('assignment_id', assignmentId)
    .order('order_index', { ascending: true });

  if (itemsError) {
    throw new AttemptError(
      'DATABASE_ERROR',
      'Không thể tải danh sách câu hỏi của bài tập.',
      500
    );
  }

  const items = (publicItemRows ?? []).map(mapPublicItemRow);
  const gradableItems = items.filter((item) => item.itemType !== 'flashcard');
  const flashcardItemIds = items
    .filter((item) => item.itemType === 'flashcard')
    .map((item) => item.id);

  const now = new Date();
  const serverNow = now.toISOString();

  const { flashcardProgress, deckSummary } = await loadFlashcardProgressBundle(
    studentId,
    flashcardItemIds,
    now
  );

  if (assignment.mode === 'flashcard_deck' || gradableItems.length === 0) {
    return {
      sessionType: 'flashcard_deck',
      attempt: null,
      previousAttempts: [],
      remainingAttempts: null,
      serverNow,
      endsAt: null,
      assignment,
      items,
      flashcardProgress,
      deckSummary,
    };
  }

  const { data: existingRows, error: existingError } = await admin
    .from('attempts')
    .select(ATTEMPT_COLUMNS)
    .eq('assignment_id', assignmentId)
    .eq('student_id', studentId)
    .order('attempt_number', { ascending: false });

  if (existingError) {
    throw new AttemptError(
      'DATABASE_ERROR',
      'Không thể kiểm tra lịch sử làm bài của bạn.',
      500
    );
  }

  const attempts = [...(existingRows ?? [])];

  // Check if there is an open `in_progress` attempt
  const openIndex = attempts.findIndex((row) => row.status === 'in_progress');
  if (openIndex !== -1) {
    const openAttempt = attempts[openIndex];
    if (openAttempt) {
      const expired = isAttemptDeadlineExceeded(
        openAttempt.started_at,
        assignment.timeLimitMin,
        now,
        DEFAULT_SUBMISSION_GRACE_SECONDS
      );

      if (!expired) {
        const previousAttempts = attempts
          .filter((row) => row.id !== openAttempt.id)
          .map(mapAttemptHistory);
        const remainingAttempts =
          assignment.maxAttempts !== null
            ? Math.max(0, assignment.maxAttempts - attempts.length)
            : null;

        return {
          sessionType: 'attempt',
          attempt: mapAttemptRow(openAttempt),
          previousAttempts,
          remainingAttempts,
          serverNow,
          endsAt: computeAttemptDeadlineIso(
            openAttempt.started_at,
            assignment.timeLimitMin
          ),
          assignment,
          items,
          flashcardProgress,
          deckSummary,
        };
      }

      // Expired open attempt -> mark expired before checking max_attempts
      const { data: expiredRow } = await admin
        .from('attempts')
        .update({ status: 'expired' })
        .eq('id', openAttempt.id)
        .eq('status', 'in_progress')
        .select(ATTEMPT_COLUMNS)
        .maybeSingle();

      if (expiredRow) {
        attempts[openIndex] = expiredRow;
      } else {
        attempts[openIndex] = { ...openAttempt, status: 'expired' };
      }
    }
  }

  // Enforce max_attempts before creating a new attempt
  if (
    assignment.maxAttempts !== null &&
    attempts.length >= assignment.maxAttempts
  ) {
    throw new AttemptError(
      'MAX_ATTEMPTS_REACHED',
      `Bạn đã dùng hết ${assignment.maxAttempts} lượt làm bài cho phép.`,
      403
    );
  }

  const maxAttemptNumber = attempts.reduce(
    (max, row) => (row.attempt_number > max ? row.attempt_number : max),
    0
  );
  const nextAttemptNumber = maxAttemptNumber + 1;
  const totalMaxPoints = gradableItems.reduce(
    (sum, item) => sum + item.points,
    0
  );

  const { data: insertedAttempt, error: insertError } = await admin
    .from('attempts')
    .insert({
      assignment_id: assignmentId,
      student_id: studentId,
      attempt_number: nextAttemptNumber,
      status: 'in_progress',
      max_points: totalMaxPoints,
      total_count: gradableItems.length,
    })
    .select(ATTEMPT_COLUMNS)
    .single();

  if (insertError || !insertedAttempt) {
    // Handle concurrent start (e.g. rapid double-tap / F5) gracefully
    if (insertError?.code === '23505') {
      const { data: racedOpen } = await admin
        .from('attempts')
        .select(ATTEMPT_COLUMNS)
        .eq('assignment_id', assignmentId)
        .eq('student_id', studentId)
        .eq('status', 'in_progress')
        .order('attempt_number', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (racedOpen) {
        const remainingAttempts =
          assignment.maxAttempts !== null
            ? Math.max(
                0,
                assignment.maxAttempts - Math.max(attempts.length, racedOpen.attempt_number)
              )
            : null;
        return {
          sessionType: 'attempt',
          attempt: mapAttemptRow(racedOpen),
          previousAttempts: attempts.map(mapAttemptHistory),
          remainingAttempts,
          serverNow,
          endsAt: computeAttemptDeadlineIso(
            racedOpen.started_at,
            assignment.timeLimitMin
          ),
          assignment,
          items,
          flashcardProgress,
          deckSummary,
        };
      }
    }

    throw new AttemptError(
      'DATABASE_ERROR',
      'Không thể khởi tạo lượt làm bài mới.',
      500
    );
  }

  const totalAfterCreate = attempts.length + 1;
  const remainingAttempts =
    assignment.maxAttempts !== null
      ? Math.max(0, assignment.maxAttempts - totalAfterCreate)
      : null;

  return {
    sessionType: 'attempt',
    attempt: mapAttemptRow(insertedAttempt),
    previousAttempts: attempts.map(mapAttemptHistory),
    remainingAttempts,
    serverNow,
    endsAt: computeAttemptDeadlineIso(
      insertedAttempt.started_at,
      assignment.timeLimitMin
    ),
    assignment,
    items,
    flashcardProgress,
    deckSummary,
  };
}

/**
 * Loads current state of a student's own attempt.
 * Strictly reveals answer keys & explanations ONLY when `shouldRevealAnswers(...)` is true.
 */
export async function getAttemptState(
  studentId: string,
  rawAttemptId: unknown
): Promise<AttemptStateResponseDTO> {
  const parsedId = attemptUuidSchema.safeParse(rawAttemptId);
  if (!parsedId.success) {
    throw toValidationError(parsedId.error, 'ID lượt làm bài không hợp lệ.');
  }

  const attemptId = parsedId.data;
  const admin = createSupabaseAdminClient();

  const { data: attemptRow, error: attemptError } = await admin
    .from('attempts')
    .select(ATTEMPT_COLUMNS)
    .eq('id', attemptId)
    .maybeSingle();

  if (attemptError) {
    throw new AttemptError(
      'DATABASE_ERROR',
      'Không thể đọc thông tin lượt làm bài.',
      500
    );
  }

  if (!attemptRow) {
    throw new AttemptError(
      'ATTEMPT_NOT_FOUND',
      'Không tìm thấy lượt làm bài.',
      404
    );
  }

  if (attemptRow.student_id !== studentId) {
    throw new AttemptError(
      'FORBIDDEN',
      'Bạn không có quyền truy cập lượt làm bài này.',
      403
    );
  }

  const { assignment } = await loadPublicAssignmentSummary(
    attemptRow.assignment_id
  );

  const now = new Date();
  const serverNow = now.toISOString();
  let effectiveAttempt = attemptRow;

  if (
    effectiveAttempt.status === 'in_progress' &&
    isAttemptDeadlineExceeded(
      effectiveAttempt.started_at,
      assignment.timeLimitMin,
      now,
      DEFAULT_SUBMISSION_GRACE_SECONDS
    )
  ) {
    const { data: expiredRow } = await admin
      .from('attempts')
      .update({ status: 'expired' })
      .eq('id', effectiveAttempt.id)
      .eq('status', 'in_progress')
      .select(ATTEMPT_COLUMNS)
      .maybeSingle();

    if (expiredRow) {
      effectiveAttempt = expiredRow;
    } else {
      effectiveAttempt = { ...effectiveAttempt, status: 'expired' };
    }
  }

  const { data: publicItemRows, error: itemsError } = await admin
    .from('assignment_items')
    .select(PUBLIC_ITEM_COLUMNS)
    .eq('assignment_id', assignment.id)
    .order('order_index', { ascending: true });

  if (itemsError) {
    throw new AttemptError(
      'DATABASE_ERROR',
      'Không thể tải danh sách câu hỏi.',
      500
    );
  }

  const items = (publicItemRows ?? []).map(mapPublicItemRow);
  const flashcardItemIds = items
    .filter((item) => item.itemType === 'flashcard')
    .map((item) => item.id);

  const { flashcardProgress, deckSummary } = await loadFlashcardProgressBundle(
    studentId,
    flashcardItemIds,
    now
  );

  // Load saved student responses (no answer keys)
  const { data: answerRows, error: answersError } = await admin
    .from('attempt_answers')
    .select('assignment_item_id, response_json, is_correct, points_awarded')
    .eq('attempt_id', effectiveAttempt.id);

  if (answersError) {
    throw new AttemptError(
      'DATABASE_ERROR',
      'Không thể tải câu trả lời đã lưu.',
      500
    );
  }

  const savedResponses: Record<string, StudentResponse> = {};
  for (const row of answerRows ?? []) {
    const parsedResponse = studentResponseSchema.safeParse(row.response_json);
    if (parsedResponse.success) {
      savedResponses[row.assignment_item_id] = parsedResponse.data;
    }
  }

  const answersRevealed = shouldRevealAnswers(
    assignment.showAnswerPolicy,
    effectiveAttempt.status,
    assignment.dueAt,
    now
  );

  let itemFeedback: GradedItemFeedbackDTO[] | null = null;
  if (answersRevealed) {
    const { data: fullRows, error: fullError } = await admin
      .from('assignment_items')
      .select(FULL_ITEM_COLUMNS)
      .eq('assignment_id', assignment.id)
      .order('order_index', { ascending: true });

    if (fullError) {
      throw new AttemptError(
        'DATABASE_ERROR',
        'Không thể tải đáp án chi tiết sau khi công bố.',
        500
      );
    }

    itemFeedback = [];
    for (const fullRow of fullRows ?? []) {
      if (fullRow.item_type === 'flashcard') continue;
      const parsedFull = parseFullItemForGrading(fullRow);
      const graded = gradeQuestionItem(
        parsedFull.gradingItem,
        savedResponses[fullRow.id]
      );
      itemFeedback.push(buildFeedbackDto(parsedFull, graded));
    }
  }

  return {
    attempt: mapAttemptRow(effectiveAttempt),
    assignment,
    serverNow,
    endsAt: computeAttemptDeadlineIso(
      effectiveAttempt.started_at,
      assignment.timeLimitMin
    ),
    items,
    answersRevealed,
    savedResponses,
    itemFeedback,
    flashcardProgress,
    deckSummary,
  };
}

/**
 * Checks a single practice item immediately on the server.
 * STRICTLY allowed ONLY when `attempt.status === 'in_progress'`,
 * `assignment.show_answer_policy === 'immediate'`, AND `assignment.mode !== 'exam'`.
 */
export async function checkSinglePracticeItem(
  studentId: string,
  rawAttemptId: unknown,
  rawBody: unknown
): Promise<CheckItemResponseDTO> {
  const parsedId = attemptUuidSchema.safeParse(rawAttemptId);
  if (!parsedId.success) {
    throw toValidationError(parsedId.error, 'ID lượt làm bài không hợp lệ.');
  }

  const parsedBody = checkItemSchema.safeParse(rawBody);
  if (!parsedBody.success) {
    throw toValidationError(
      parsedBody.error,
      'Dữ liệu kiểm tra câu hỏi không hợp lệ.'
    );
  }

  const attemptId = parsedId.data;
  const { assignmentItemId, response } = parsedBody.data;
  const admin = createSupabaseAdminClient();

  const { data: attemptRow, error: attemptError } = await admin
    .from('attempts')
    .select(ATTEMPT_COLUMNS)
    .eq('id', attemptId)
    .maybeSingle();

  if (attemptError) {
    throw new AttemptError(
      'DATABASE_ERROR',
      'Không thể đọc trạng thái lượt làm bài.',
      500
    );
  }

  if (!attemptRow) {
    throw new AttemptError(
      'ATTEMPT_NOT_FOUND',
      'Không tìm thấy lượt làm bài.',
      404
    );
  }

  if (attemptRow.student_id !== studentId) {
    throw new AttemptError(
      'FORBIDDEN',
      'Bạn không có quyền truy cập lượt làm bài này.',
      403
    );
  }

  if (attemptRow.status !== 'in_progress') {
    throw new AttemptError(
      'ATTEMPT_NOT_OPEN',
      'Lượt làm bài đã kết thúc nên không thể kiểm tra tức thì.',
      409
    );
  }

  const { assignment } = await loadPublicAssignmentSummary(
    attemptRow.assignment_id
  );

  if (
    assignment.showAnswerPolicy !== 'immediate' ||
    assignment.mode === 'exam'
  ) {
    throw new AttemptError(
      'IMMEDIATE_CHECK_FORBIDDEN',
      'Bài tập này không bật chế độ xem đáp án ngay từng câu.',
      403
    );
  }

  if (
    isAttemptDeadlineExceeded(
      attemptRow.started_at,
      assignment.timeLimitMin,
      new Date(),
      DEFAULT_SUBMISSION_GRACE_SECONDS
    )
  ) {
    throw new AttemptError(
      'ATTEMPT_TIME_EXPIRED',
      'Đã hết thời gian làm bài.',
      409
    );
  }

  const { data: itemRow, error: itemError } = await admin
    .from('assignment_items')
    .select(FULL_ITEM_COLUMNS)
    .eq('id', assignmentItemId)
    .eq('assignment_id', attemptRow.assignment_id)
    .maybeSingle();

  if (itemError) {
    throw new AttemptError(
      'DATABASE_ERROR',
      'Không thể tải dữ liệu câu hỏi để kiểm tra.',
      500
    );
  }

  if (!itemRow) {
    throw new AttemptError(
      'INVALID_ASSIGNMENT_ITEM',
      'Câu hỏi không thuộc bài tập này.',
      400
    );
  }

  if (itemRow.item_type === 'flashcard') {
    throw new AttemptError(
      'INVALID_ASSIGNMENT_ITEM',
      'Thẻ Flashcard không dùng endpoint kiểm tra câu hỏi chấm điểm.',
      400
    );
  }

  if (itemRow.item_type !== response.itemType) {
    throw new AttemptError(
      'VALIDATION_ERROR',
      'Loại câu trả lời không khớp với dạng câu hỏi.',
      400
    );
  }

  const parsedFull = parseFullItemForGrading(itemRow);
  const graded = gradeQuestionItem(parsedFull.gradingItem, response);
  const feedback = buildFeedbackDto(parsedFull, graded);

  return {
    itemId: itemRow.id,
    itemType: itemRow.item_type,
    feedback,
  };
}

/**
 * Authoritatively grades and atomically commits a student's attempt via PostgreSQL RPC `submit_graded_attempt`.
 */
export async function submitAttemptAnswers(
  studentId: string,
  rawAttemptId: unknown,
  rawBody: unknown
): Promise<SubmitAttemptResponseDTO> {
  const parsedId = attemptUuidSchema.safeParse(rawAttemptId);
  if (!parsedId.success) {
    throw toValidationError(parsedId.error, 'ID lượt làm bài không hợp lệ.');
  }

  const parsedBody = submitAttemptSchema.safeParse(rawBody);
  if (!parsedBody.success) {
    throw toValidationError(
      parsedBody.error,
      'Dữ liệu nộp bài không hợp lệ.'
    );
  }

  const attemptId = parsedId.data;
  const { responses } = parsedBody.data;
  const admin = createSupabaseAdminClient();

  const { data: attemptRow, error: attemptError } = await admin
    .from('attempts')
    .select(ATTEMPT_COLUMNS)
    .eq('id', attemptId)
    .maybeSingle();

  if (attemptError) {
    throw new AttemptError(
      'DATABASE_ERROR',
      'Không thể đọc thông tin lượt làm bài.',
      500
    );
  }

  if (!attemptRow) {
    throw new AttemptError(
      'ATTEMPT_NOT_FOUND',
      'Không tìm thấy lượt làm bài.',
      404
    );
  }

  if (attemptRow.student_id !== studentId) {
    throw new AttemptError(
      'FORBIDDEN',
      'Bạn không có quyền nộp lượt làm bài này.',
      403
    );
  }

  if (attemptRow.status === 'submitted') {
    throw new AttemptError(
      'ATTEMPT_ALREADY_SUBMITTED',
      'Lượt làm bài này đã được nộp trước đó.',
      409
    );
  }

  if (attemptRow.status !== 'in_progress') {
    throw new AttemptError(
      'ATTEMPT_NOT_OPEN',
      'Lượt làm bài đã hết hạn hoặc không còn mở để nộp.',
      409
    );
  }

  const { assignment } = await loadPublicAssignmentSummary(
    attemptRow.assignment_id
  );

  const { data: fullRows, error: itemsError } = await admin
    .from('assignment_items')
    .select(FULL_ITEM_COLUMNS)
    .eq('assignment_id', attemptRow.assignment_id)
    .order('order_index', { ascending: true });

  if (itemsError || !fullRows) {
    throw new AttemptError(
      'DATABASE_ERROR',
      'Không thể tải đáp án để chấm điểm trên máy chủ.',
      500
    );
  }

  const parsedFullItems = fullRows.map(parseFullItemForGrading);
  const fullItemById = new Map<string, ParsedFullItem>();
  for (const entry of parsedFullItems) {
    fullItemById.set(entry.row.id, entry);
  }

  // Validate every submitted response matches a gradable item of this assignment
  for (const [itemId, response] of Object.entries(responses)) {
    const target = fullItemById.get(itemId);
    if (!target || target.row.item_type === 'flashcard') {
      throw new AttemptError(
        'INVALID_ASSIGNMENT_ITEM',
        'Danh sách câu trả lời chứa câu hỏi không hợp lệ hoặc không thuộc đề này.',
        400
      );
    }
    if (target.row.item_type !== response.itemType) {
      throw new AttemptError(
        'VALIDATION_ERROR',
        'Loại câu trả lời không khớp với câu hỏi tương ứng.',
        400
      );
    }
  }

  const gradingItems: AttemptItemForGrading[] = parsedFullItems.map(
    (entry) => entry.gradingItem
  );
  const gradedSummary = gradeAttempt(gradingItems, responses);

  const rpcAnswers = gradedSummary.itemResults.map((result) => {
    const response = responses[result.itemId];
    return {
      assignment_item_id: result.itemId,
      response_json: (response ?? {}) as unknown as Json,
      is_correct: result.isCorrect,
      points_awarded: result.pointsAwarded,
    };
  });

  const { data: updatedRow, error: rpcError } = await admin.rpc(
    'submit_graded_attempt',
    {
      p_attempt_id: attemptId,
      p_answers: rpcAnswers as unknown as Json,
      p_earned_points: gradedSummary.earnedPoints,
      p_max_points: gradedSummary.maxPoints,
      p_score_10: gradedSummary.score10,
      p_correct_count: gradedSummary.correctCount,
      p_total_count: gradedSummary.totalGradedCount,
      p_grace_seconds: DEFAULT_SUBMISSION_GRACE_SECONDS,
    }
  );

  if (rpcError || !updatedRow) {
    const mapped = mapRpcSubmissionError(
      rpcError?.message ?? 'RPC_SUBMISSION_FAILED',
      rpcError?.code
    );
    throw new AttemptError(mapped.code, mapped.message, mapped.status);
  }

  const finalizedAttempt = mapAttemptRow(updatedRow);
  const answersRevealed = shouldRevealAnswers(
    assignment.showAnswerPolicy,
    finalizedAttempt.status,
    assignment.dueAt,
    new Date()
  );

  let itemFeedback: GradedItemFeedbackDTO[] | null = null;
  if (answersRevealed) {
    itemFeedback = [];
    for (const result of gradedSummary.itemResults) {
      const parsedEntry = fullItemById.get(result.itemId);
      if (parsedEntry && parsedEntry.row.item_type !== 'flashcard') {
        itemFeedback.push(buildFeedbackDto(parsedEntry, result));
      }
    }
  }

  return {
    attempt: finalizedAttempt,
    answersRevealed,
    savedResponses: responses,
    itemFeedback,
  };
}

/**
 * Reveals the back side (`back` & `example`) of a flashcard item.
 * SECURITY INVARIANT: Strictly rejects any non-flashcard `item_type` with 403
 * so students can never abuse `/api/flashcards/flip` to inspect MCQ/TrueFalse/FillBlank answers.
 */
export async function flipFlashcard(
  studentId: string,
  rawBody: unknown
): Promise<FlipFlashcardResponseDTO> {
  const parsed = flipFlashcardSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw toValidationError(parsed.error, 'ID thẻ Flashcard không hợp lệ.');
  }

  const { assignmentItemId } = parsed.data;
  const admin = createSupabaseAdminClient();

  const { data: itemRow, error: itemError } = await admin
    .from('assignment_items')
    .select('id, assignment_id, item_type, answer_payload_snapshot')
    .eq('id', assignmentItemId)
    .maybeSingle();

  if (itemError) {
    throw new AttemptError(
      'DATABASE_ERROR',
      'Không thể đọc dữ liệu thẻ Flashcard.',
      500
    );
  }

  if (!itemRow) {
    throw new AttemptError('NOT_FOUND', 'Không tìm thấy thẻ Flashcard.', 404);
  }

  if (itemRow.item_type !== 'flashcard') {
    throw new AttemptError(
      'FLASHCARD_ONLY_ENDPOINT',
      'Chỉ thẻ Flashcard mới được phép lật xem mặt sau.',
      403
    );
  }

  await verifyStudentEnrolledInPublishedAssignment(
    studentId,
    itemRow.assignment_id
  );

  const normalizedAnswer = normalizeAnswerPayloadFromDb(
    'flashcard',
    itemRow.answer_payload_snapshot
  );
  const answerPayload: FlashcardAnswerPayload =
    flashcardAnswerPayloadSchema.parse(normalizedAnswer);

  return {
    assignmentItemId: itemRow.id,
    back: answerPayload.back,
    example: answerPayload.example ?? null,
  };
}

/**
 * Records a Leitner SRS rating (`again` | `hard` | `mastered`) for a flashcard item.
 */
export async function reviewFlashcardItem(
  studentId: string,
  rawBody: unknown
): Promise<ReviewFlashcardResponseDTO> {
  const parsed = reviewFlashcardSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw toValidationError(
      parsed.error,
      'Dữ liệu đánh giá Flashcard không hợp lệ.'
    );
  }

  const { assignmentItemId, rating } = parsed.data;
  const admin = createSupabaseAdminClient();

  const { data: itemRow, error: itemError } = await admin
    .from('assignment_items')
    .select('id, assignment_id, item_type')
    .eq('id', assignmentItemId)
    .maybeSingle();

  if (itemError) {
    throw new AttemptError(
      'DATABASE_ERROR',
      'Không thể đọc thông tin thẻ Flashcard.',
      500
    );
  }

  if (!itemRow) {
    throw new AttemptError('NOT_FOUND', 'Không tìm thấy thẻ Flashcard.', 404);
  }

  if (itemRow.item_type !== 'flashcard') {
    throw new AttemptError(
      'FLASHCARD_ONLY_ENDPOINT',
      'Chỉ thẻ Flashcard mới có tiến độ ôn tập SRS.',
      403
    );
  }

  await verifyStudentEnrolledInPublishedAssignment(
    studentId,
    itemRow.assignment_id
  );

  const { data: currentRow, error: currentError } = await admin
    .from('flashcard_progress')
    .select(
      'student_id, assignment_item_id, box_level, last_rating, review_count, mastered_at, next_review_at, updated_at'
    )
    .eq('student_id', studentId)
    .eq('assignment_item_id', assignmentItemId)
    .maybeSingle();

  if (currentError) {
    throw new AttemptError(
      'DATABASE_ERROR',
      'Không thể đọc tiến độ SRS hiện tại của thẻ.',
      500
    );
  }

  const now = new Date();
  const currentState = currentRow
    ? {
        boxLevel: toBoxLevel(currentRow.box_level),
        reviewCount: currentRow.review_count,
        masteredAt: currentRow.mastered_at
          ? new Date(currentRow.mastered_at)
          : null,
      }
    : null;

  const nextState = calculateNextFlashcardState(currentState, rating, now);

  const { data: upsertedRow, error: upsertError } = await admin
    .from('flashcard_progress')
    .upsert(
      {
        student_id: studentId,
        assignment_item_id: assignmentItemId,
        box_level: nextState.boxLevel,
        last_rating: nextState.lastRating,
        review_count: nextState.reviewCount,
        mastered_at: nextState.masteredAt
          ? nextState.masteredAt.toISOString()
          : null,
        next_review_at: nextState.nextReviewAt.toISOString(),
      },
      { onConflict: 'student_id,assignment_item_id' }
    )
    .select(
      'student_id, assignment_item_id, box_level, last_rating, review_count, mastered_at, next_review_at, updated_at'
    )
    .single();

  if (upsertError || !upsertedRow) {
    throw new AttemptError(
      'DATABASE_ERROR',
      'Không thể cập nhật tiến độ SRS của thẻ Flashcard.',
      500
    );
  }

  // Recompute assignment deck summary
  const { data: deckItemRows, error: deckItemsError } = await admin
    .from('assignment_items')
    .select('id')
    .eq('assignment_id', itemRow.assignment_id)
    .eq('item_type', 'flashcard');

  if (deckItemsError) {
    throw new AttemptError(
      'DATABASE_ERROR',
      'Không thể tổng hợp tiến độ bộ thẻ.',
      500
    );
  }

  const flashcardIds = (deckItemRows ?? []).map((row) => row.id);
  const { deckSummary } = await loadFlashcardProgressBundle(
    studentId,
    flashcardIds,
    now
  );

  const mapped = mapFlashcardProgressRow(upsertedRow, now);

  return {
    progress: mapped.dto,
    isMastered: mapped.dto.isMastered,
    deckSummary,
  };
}
