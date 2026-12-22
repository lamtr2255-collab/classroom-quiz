import 'server-only';
import { z } from 'zod';
import {
  sanitizeRevealedExplanation,
  shouldRevealAnswers,
} from '@/modules/attempts';
import type { BoxLevel } from '@/modules/flashcard-srs';
import {
  fillBlankAnswerPayloadSchema,
  fillBlankPublicPayloadSchema,
  gradeQuestionItem,
  mcqAnswerPayloadSchema,
  mcqPublicPayloadSchema,
  trueFalseAnswerPayloadSchema,
  trueFalsePublicPayloadSchema,
  type FillBlankAnswerRule,
  type FillBlankPublicBlank,
  type GradableItem,
  type QuestionItemType,
  type StudentResponse,
} from '@/modules/grading';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type { Json } from '@/lib/supabase/database.types';
import {
  checkMistakePracticeRequestSchema,
  computeStudentProgressOverview,
  countMistakesByType,
  extractStudentMistakes,
} from './calculator';
import {
  StudentProgressError,
  type MistakeAssignmentInput,
  type MistakeItemSnapshotInput,
  type MistakeCheckResultDTO,
  type ProgressAssignmentInput,
  type ProgressAssignmentMetaFallback,
  type ProgressAttemptAnswerInput,
  type ProgressAttemptInput,
  type ProgressFlashcardItemInput,
  type ProgressFlashcardRecordInput,
  type StudentMistakeNotebookDTO,
  type StudentProgressOverviewDTO,
} from './types';

const studentIdSchema = z
  .string()
  .uuid('Mã định danh học viên không hợp lệ.');

const PROGRESS_ITEM_METADATA_COLUMNS =
  'id, assignment_id, source_item_id, item_type' as const;

const MISTAKE_PUBLIC_ITEM_COLUMNS =
  'id, assignment_id, source_item_id, item_type, prompt_snapshot, public_payload_snapshot' as const;

const MISTAKE_CHECK_ITEM_COLUMNS =
  'id, assignment_id, points, item_type, prompt_snapshot, public_payload_snapshot, answer_payload_snapshot, explanation_snapshot' as const;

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

function toNullableNumber(
  value: number | string | null | undefined
): number | null {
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

  return raw;
}

function normalizeAnswerPayloadFromDb(
  itemType: Exclude<QuestionItemType, 'flashcard'>,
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
  }
}

function parsePublicMistakeSnapshot(
  row: {
    id: string;
    assignment_id: string;
    source_item_id: string | null;
    item_type: QuestionItemType;
    prompt_snapshot: string;
    public_payload_snapshot: Json;
  },
  topicBySourceId: ReadonlyMap<string, string>
): MistakeItemSnapshotInput | null {
  if (row.item_type === 'flashcard') {
    return null;
  }

  const hasSourceItem =
    row.source_item_id !== null && topicBySourceId.has(row.source_item_id);
  const sourceItemTopic =
    row.source_item_id !== null
      ? (topicBySourceId.get(row.source_item_id) ?? null)
      : null;

  const normalizedPublic = normalizePublicPayloadFromDb(
    row.item_type,
    row.public_payload_snapshot
  );

  const base = {
    assignmentItemId: row.id,
    assignmentId: row.assignment_id,
    promptSnapshot: row.prompt_snapshot,
    sourceItemTopic,
    hasSourceItem,
  };

  if (row.item_type === 'mcq') {
    const parsed = mcqPublicPayloadSchema.safeParse(normalizedPublic);
    if (!parsed.success) return null;
    return {
      ...base,
      itemType: 'mcq',
      publicPayloadSnapshot: parsed.data,
    };
  }

  if (row.item_type === 'true_false') {
    const parsed = trueFalsePublicPayloadSchema.safeParse(normalizedPublic);
    if (!parsed.success) return null;
    return {
      ...base,
      itemType: 'true_false',
      publicPayloadSnapshot: parsed.data,
    };
  }

  const parsed = fillBlankPublicPayloadSchema.safeParse(normalizedPublic);
  if (!parsed.success) return null;
  return {
    ...base,
    itemType: 'fill_blank',
    publicPayloadSnapshot: parsed.data,
  };
}

function buildGradableItemForCheck(row: {
  id: string;
  points: number;
  item_type: Exclude<QuestionItemType, 'flashcard'>;
  public_payload_snapshot: Json;
  answer_payload_snapshot: Json;
  explanation_snapshot: string | null;
}): GradableItem {
  const points = Math.max(0, toNumber(row.points));
  const normalizedPublic = normalizePublicPayloadFromDb(
    row.item_type,
    row.public_payload_snapshot
  );
  const normalizedAnswer = normalizeAnswerPayloadFromDb(
    row.item_type,
    row.answer_payload_snapshot
  );

  switch (row.item_type) {
    case 'mcq':
      return {
        id: row.id,
        points: points > 0 ? points : 1,
        itemType: 'mcq',
        publicPayload: mcqPublicPayloadSchema.parse(normalizedPublic),
        answerPayload: mcqAnswerPayloadSchema.parse(normalizedAnswer),
        explanation: sanitizeRevealedExplanation(
          'mcq',
          row.explanation_snapshot
        ),
      };
    case 'true_false':
      return {
        id: row.id,
        points: points > 0 ? points : 1,
        itemType: 'true_false',
        publicPayload: trueFalsePublicPayloadSchema.parse(normalizedPublic),
        answerPayload: trueFalseAnswerPayloadSchema.parse(normalizedAnswer),
        explanation: null,
      };
    case 'fill_blank':
      return {
        id: row.id,
        points: points > 0 ? points : 1,
        itemType: 'fill_blank',
        publicPayload: fillBlankPublicPayloadSchema.parse(normalizedPublic),
        answerPayload: fillBlankAnswerPayloadSchema.parse(normalizedAnswer),
        explanation: sanitizeRevealedExplanation(
          'fill_blank',
          row.explanation_snapshot
        ),
      };
  }
}

/**
 * Read-only dashboard aggregator scoped strictly to `studentId`.
 * NEVER reads `answer_payload_snapshot` or writes to any DB table.
 */
export async function getStudentProgressDashboard(
  rawStudentId: string,
  now: Date = new Date()
): Promise<StudentProgressOverviewDTO> {
  const parsedStudent = studentIdSchema.safeParse(rawStudentId);
  if (!parsedStudent.success) {
    throw new StudentProgressError(
      'VALIDATION_ERROR',
      parsedStudent.error.issues[0]?.message ?? 'Mã học viên không hợp lệ.',
      400
    );
  }

  const studentId = parsedStudent.data;
  const admin = createSupabaseAdminClient();

  // Step 1: Load student's active class memberships, attempts, and flashcard progress in parallel
  const [membershipsRes, attemptsRes, flashcardProgressRes] = await Promise.all([
    admin
      .from('class_members')
      .select('class_id')
      .eq('student_id', studentId)
      .eq('status', 'active'),
    admin
      .from('attempts')
      .select(
        'id, assignment_id, attempt_number, status, started_at, submitted_at, score_10, earned_points, max_points, correct_count, total_count, time_spent_sec'
      )
      .eq('student_id', studentId),
    admin
      .from('flashcard_progress')
      .select(
        'assignment_item_id, box_level, last_rating, review_count, mastered_at, next_review_at'
      )
      .eq('student_id', studentId),
  ]);

  if (membershipsRes.error || attemptsRes.error || flashcardProgressRes.error) {
    throw new StudentProgressError(
      'DATABASE_ERROR',
      'Không thể tải dữ liệu tiến độ học tập của bạn.',
      500
    );
  }

  const enrolledClassIds = [
    ...new Set((membershipsRes.data ?? []).map((row) => row.class_id)),
  ];
  const attemptRows = attemptsRes.data ?? [];
  const flashcardProgressRows = flashcardProgressRes.data ?? [];

  const submittedAttemptIds = attemptRows
    .filter((row) => row.status === 'submitted')
    .map((row) => row.id);

  // Step 2: Load active classes, published assignments in enrolled classes, and submitted answers
  const [classesRes, publishedAssignmentsRes, attemptAnswersRes] =
    await Promise.all([
      enrolledClassIds.length > 0
        ? admin
            .from('classes')
            .select('id, name, subject, is_archived')
            .in('id', enrolledClassIds)
        : Promise.resolve({ data: [], error: null }),
      enrolledClassIds.length > 0
        ? admin
            .from('assignments')
            .select(
              'id, class_id, title, mode, due_at, time_limit_min, max_attempts, is_published'
            )
            .in('class_id', enrolledClassIds)
            .eq('is_published', true)
        : Promise.resolve({ data: [], error: null }),
      submittedAttemptIds.length > 0
        ? admin
            .from('attempt_answers')
            .select('attempt_id, assignment_item_id, is_correct, answered_at')
            .in('attempt_id', submittedAttemptIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

  if (
    classesRes.error ||
    publishedAssignmentsRes.error ||
    attemptAnswersRes.error
  ) {
    throw new StudentProgressError(
      'DATABASE_ERROR',
      'Không thể tổng hợp lớp học và bài tập của bạn.',
      500
    );
  }

  const activeClasses = (classesRes.data ?? []).filter(
    (cls) => !cls.is_archived
  );
  const activeClassById = new Map(activeClasses.map((cls) => [cls.id, cls]));

  const publishedRows = (publishedAssignmentsRes.data ?? []).filter(
    (assignment) =>
      assignment.is_published && activeClassById.has(assignment.class_id)
  );
  const publishedIdSet = new Set(publishedRows.map((a) => a.id));

  // Find historical assignments referenced by attempts but not currently in publishedRows
  const missingAssignmentIds = [
    ...new Set(
      attemptRows
        .map((a) => a.assignment_id)
        .filter((id) => !publishedIdSet.has(id))
    ),
  ];

  const allRelevantAssignmentIds = [
    ...new Set([
      ...publishedRows.map((a) => a.id),
      ...attemptRows.map((a) => a.assignment_id),
    ]),
  ];

  // Step 3: Load historical assignment metadata (if any) and public assignment_item metadata
  const [historicalAssignmentsRes, assignmentItemsRes] = await Promise.all([
    missingAssignmentIds.length > 0
      ? admin
          .from('assignments')
          .select('id, class_id, title, mode')
          .in('id', missingAssignmentIds)
      : Promise.resolve({ data: [], error: null }),
    allRelevantAssignmentIds.length > 0
      ? admin
          .from('assignment_items')
          .select(PROGRESS_ITEM_METADATA_COLUMNS)
          .in('assignment_id', allRelevantAssignmentIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (historicalAssignmentsRes.error || assignmentItemsRes.error) {
    throw new StudentProgressError(
      'DATABASE_ERROR',
      'Không thể tải chi tiết câu hỏi để tính tiến độ theo chủ đề.',
      500
    );
  }

  const historicalRows = historicalAssignmentsRes.data ?? [];
  const itemRows = assignmentItemsRes.data ?? [];

  // Load any extra class names needed for historical assignments
  const classNameById = new Map(
    (classesRes.data ?? []).map((cls) => [cls.id, cls.name])
  );
  const missingClassIds = [
    ...new Set(
      historicalRows
        .map((row) => row.class_id)
        .filter((id) => !classNameById.has(id))
    ),
  ];

  // Collect source_item_ids needed for Topic Mastery lookup
  const sourceItemIds = [
    ...new Set(
      itemRows
        .map((item) => item.source_item_id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0)
    ),
  ];

  const [extraClassesRes, questionTopicsRes] = await Promise.all([
    missingClassIds.length > 0
      ? admin.from('classes').select('id, name').in('id', missingClassIds)
      : Promise.resolve({ data: [], error: null }),
    sourceItemIds.length > 0
      ? admin.from('question_items').select('id, topic').in('id', sourceItemIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (extraClassesRes.error || questionTopicsRes.error) {
    throw new StudentProgressError(
      'DATABASE_ERROR',
      'Không thể tải chủ đề câu hỏi.',
      500
    );
  }

  for (const cls of extraClassesRes.data ?? []) {
    classNameById.set(cls.id, cls.name);
  }

  const topicBySourceId = new Map<string, string>();
  for (const q of questionTopicsRes.data ?? []) {
    topicBySourceId.set(q.id, q.topic ?? '');
  }

  // Count gradable & flashcard items per assignment, and index item metadata
  const gradableCountByAssignment = new Map<string, number>();
  const flashcardCountByAssignment = new Map<string, number>();
  const itemMetaById = new Map<
    string,
    {
      assignmentId: string;
      sourceItemId: string | null;
      itemType: QuestionItemType;
    }
  >();
  const flashcardItems: ProgressFlashcardItemInput[] = [];

  for (const item of itemRows) {
    itemMetaById.set(item.id, {
      assignmentId: item.assignment_id,
      sourceItemId: item.source_item_id,
      itemType: item.item_type,
    });

    if (item.item_type === 'flashcard') {
      flashcardCountByAssignment.set(
        item.assignment_id,
        (flashcardCountByAssignment.get(item.assignment_id) ?? 0) + 1
      );
      if (publishedIdSet.has(item.assignment_id)) {
        flashcardItems.push({
          assignmentItemId: item.id,
          assignmentId: item.assignment_id,
        });
      }
    } else {
      gradableCountByAssignment.set(
        item.assignment_id,
        (gradableCountByAssignment.get(item.assignment_id) ?? 0) + 1
      );
    }
  }

  const publishedAssignments: ProgressAssignmentInput[] = publishedRows.map(
    (row) => {
      const cls = activeClassById.get(row.class_id);
      return {
        id: row.id,
        classId: row.class_id,
        className: cls?.name ?? 'Lớp học',
        subject: cls?.subject ?? '',
        title: row.title,
        mode: row.mode,
        dueAt: row.due_at,
        timeLimitMin: row.time_limit_min,
        maxAttempts: row.max_attempts,
        gradableItemCount: gradableCountByAssignment.get(row.id) ?? 0,
        flashcardItemCount: flashcardCountByAssignment.get(row.id) ?? 0,
      };
    }
  );

  const historicalAssignments: ProgressAssignmentMetaFallback[] =
    historicalRows.map((row) => ({
      id: row.id,
      title: row.title,
      className: classNameById.get(row.class_id) ?? 'Lớp học',
      mode: row.mode,
    }));

  const attempts: ProgressAttemptInput[] = attemptRows.map((row) => ({
    id: row.id,
    assignmentId: row.assignment_id,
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
  }));

  const attemptAssignmentIdByAttemptId = new Map(
    attemptRows.map((row) => [row.id, row.assignment_id])
  );

  const attemptAnswers: ProgressAttemptAnswerInput[] = [];
  for (const ans of attemptAnswersRes.data ?? []) {
    const itemMeta = itemMetaById.get(ans.assignment_item_id);
    if (!itemMeta) continue;

    const assignmentId =
      itemMeta.assignmentId ||
      attemptAssignmentIdByAttemptId.get(ans.attempt_id) ||
      '';
    const hasSourceItem =
      itemMeta.sourceItemId !== null &&
      topicBySourceId.has(itemMeta.sourceItemId);
    const sourceItemTopic =
      itemMeta.sourceItemId !== null
        ? (topicBySourceId.get(itemMeta.sourceItemId) ?? null)
        : null;

    attemptAnswers.push({
      attemptId: ans.attempt_id,
      assignmentItemId: ans.assignment_item_id,
      assignmentId,
      itemType: itemMeta.itemType,
      sourceItemTopic,
      hasSourceItem,
      isCorrect: ans.is_correct,
      answeredAt: ans.answered_at,
    });
  }

  const flashcardProgress: ProgressFlashcardRecordInput[] =
    flashcardProgressRows.map((row) => ({
      assignmentItemId: row.assignment_item_id,
      boxLevel: toBoxLevel(row.box_level),
      lastRating: row.last_rating,
      reviewCount: row.review_count,
      masteredAt: row.mastered_at,
      nextReviewAt: row.next_review_at,
    }));

  return computeStudentProgressOverview({
    enrolledClasses: activeClasses.map((cls) => ({
      id: cls.id,
      name: cls.name,
      subject: cls.subject,
    })),
    publishedAssignments,
    historicalAssignments,
    attempts,
    attemptAnswers,
    flashcardItems,
    flashcardProgress,
    now,
  });
}

/**
 * Read-only Mistake Notebook loader scoped strictly to `studentId`.
 *
 * ZERO answer leakage guarantees:
 * - Only inspects `submitted` attempts where `shouldRevealAnswers(...)` is true.
 * - NEVER selects `answer_payload_snapshot` or `explanation_snapshot`.
 */
export async function getStudentMistakeNotebook(
  rawStudentId: string,
  now: Date = new Date()
): Promise<StudentMistakeNotebookDTO> {
  const parsedStudent = studentIdSchema.safeParse(rawStudentId);
  if (!parsedStudent.success) {
    throw new StudentProgressError(
      'VALIDATION_ERROR',
      parsedStudent.error.issues[0]?.message ?? 'Mã học viên không hợp lệ.',
      400
    );
  }

  const studentId = parsedStudent.data;
  const admin = createSupabaseAdminClient();

  const [membershipsRes, attemptsRes] = await Promise.all([
    admin
      .from('class_members')
      .select('class_id')
      .eq('student_id', studentId)
      .eq('status', 'active'),
    admin
      .from('attempts')
      .select(
        'id, assignment_id, attempt_number, status, started_at, submitted_at'
      )
      .eq('student_id', studentId)
      .eq('status', 'submitted'),
  ]);

  if (membershipsRes.error || attemptsRes.error) {
    throw new StudentProgressError(
      'DATABASE_ERROR',
      'Không thể tải lịch sử nộp bài cho sổ lỗi sai.',
      500
    );
  }

  const activeClassIdSet = new Set(
    (membershipsRes.data ?? []).map((row) => row.class_id)
  );
  const submittedAttempts = attemptsRes.data ?? [];
  if (activeClassIdSet.size === 0 || submittedAttempts.length === 0) {
    return {
      mistakes: [],
      totalMistakes: 0,
      countsByType: { mcq: 0, true_false: 0, fill_blank: 0 },
      generatedAt: now.toISOString(),
    };
  }

  const assignmentIds = [
    ...new Set(submittedAttempts.map((attempt) => attempt.assignment_id)),
  ];

  const { data: assignmentRows, error: assignmentsError } = await admin
    .from('assignments')
    .select('id, class_id, title, show_answer_policy, due_at, is_published')
    .in('id', assignmentIds);

  if (assignmentsError) {
    throw new StudentProgressError(
      'DATABASE_ERROR',
      'Không thể kiểm tra chính sách công bố đáp án.',
      500
    );
  }

  const assignmentById = new Map(
    (assignmentRows ?? []).map((row) => [row.id, row])
  );

  // Security gate: keep ONLY submitted attempts for published assignments in active classes
  // where answers are currently revealed
  const revealedAttempts = submittedAttempts.filter((attempt) => {
    const assignment = assignmentById.get(attempt.assignment_id);
    if (!assignment) return false;
    if (!assignment.is_published) return false;
    if (!activeClassIdSet.has(assignment.class_id)) return false;
    return shouldRevealAnswers(
      assignment.show_answer_policy,
      attempt.status,
      assignment.due_at,
      now
    );
  });

  if (revealedAttempts.length === 0) {
    return {
      mistakes: [],
      totalMistakes: 0,
      countsByType: { mcq: 0, true_false: 0, fill_blank: 0 },
      generatedAt: now.toISOString(),
    };
  }

  const revealedAttemptIds = revealedAttempts.map((attempt) => attempt.id);

  // Load ALL answers (correct & wrong) for revealed attempts so newer correct answers clear earlier mistakes
  const { data: answerRows, error: answersError } = await admin
    .from('attempt_answers')
    .select('attempt_id, assignment_item_id, is_correct, answered_at')
    .in('attempt_id', revealedAttemptIds);

  if (answersError) {
    throw new StudentProgressError(
      'DATABASE_ERROR',
      'Không thể tải danh sách câu làm sai.',
      500
    );
  }

  const answers = answerRows ?? [];
  const candidateWrongItemIds = [
    ...new Set(
      answers
        .filter((ans) => !ans.is_correct)
        .map((ans) => ans.assignment_item_id)
    ),
  ];

  if (candidateWrongItemIds.length === 0) {
    return {
      mistakes: [],
      totalMistakes: 0,
      countsByType: { mcq: 0, true_false: 0, fill_blank: 0 },
      generatedAt: now.toISOString(),
    };
  }

  const revealedClassIds = [
    ...new Set(
      revealedAttempts
        .map((a) => assignmentById.get(a.assignment_id)?.class_id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0)
    ),
  ];

  // Fetch ONLY public item columns — NEVER answer_payload_snapshot or explanation_snapshot
  const [publicItemsRes, classesRes] = await Promise.all([
    admin
      .from('assignment_items')
      .select(MISTAKE_PUBLIC_ITEM_COLUMNS)
      .in('id', candidateWrongItemIds),
    revealedClassIds.length > 0
      ? admin.from('classes').select('id, name').in('id', revealedClassIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (publicItemsRes.error || classesRes.error) {
    throw new StudentProgressError(
      'DATABASE_ERROR',
      'Không thể tải nội dung câu hỏi trong sổ lỗi sai.',
      500
    );
  }

  const publicItemRows = publicItemsRes.data ?? [];
  const classNameById = new Map(
    (classesRes.data ?? []).map((cls) => [cls.id, cls.name])
  );

  const sourceItemIds = [
    ...new Set(
      publicItemRows
        .map((item) => item.source_item_id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0)
    ),
  ];

  const topicBySourceId = new Map<string, string>();
  if (sourceItemIds.length > 0) {
    const { data: topicRows, error: topicError } = await admin
      .from('question_items')
      .select('id, topic')
      .in('id', sourceItemIds);

    if (topicError) {
      throw new StudentProgressError(
        'DATABASE_ERROR',
        'Không thể tải chủ đề cho câu hỏi sai.',
        500
      );
    }

    for (const q of topicRows ?? []) {
      topicBySourceId.set(q.id, q.topic ?? '');
    }
  }

  const parsedItems: MistakeItemSnapshotInput[] = [];
  for (const row of publicItemRows) {
    const parsed = parsePublicMistakeSnapshot(row, topicBySourceId);
    if (parsed) {
      parsedItems.push(parsed);
    }
  }

  const assignmentInputs: MistakeAssignmentInput[] = [];
  for (const row of assignmentRows ?? []) {
    assignmentInputs.push({
      id: row.id,
      title: row.title,
      className: classNameById.get(row.class_id) ?? 'Lớp học',
      showAnswerPolicy: row.show_answer_policy,
      dueAt: row.due_at,
    });
  }

  const mistakes = extractStudentMistakes({
    assignments: assignmentInputs,
    attempts: revealedAttempts.map((a) => ({
      id: a.id,
      assignmentId: a.assignment_id,
      attemptNumber: a.attempt_number,
      status: a.status,
      startedAt: a.started_at,
      submittedAt: a.submitted_at,
    })),
    attemptAnswers: answers.map((ans) => ({
      attemptId: ans.attempt_id,
      assignmentItemId: ans.assignment_item_id,
      isCorrect: ans.is_correct,
      answeredAt: ans.answered_at,
    })),
    items: parsedItems,
    now,
  });

  return {
    mistakes,
    totalMistakes: mistakes.length,
    countsByType: countMistakesByType(mistakes),
    generatedAt: now.toISOString(),
  };
}

/**
 * Server-authoritative re-practice check for an item in the student's Mistake Notebook.
 *
 * Security & Domain Invariants:
 * 1. Read-only on DB (does NOT mutate `attempts`, `attempt_answers`, `flashcard_progress`, or `question_items`).
 * 2. Verifies `studentId` actually has a revealed wrong answer in their submitted attempt history for `assignmentItemId`.
 * 3. Grades via `gradeQuestionItem` from `@/modules/grading`.
 * 4. Returns `explanation: sanitizeRevealedExplanation(itemType, explanationSnapshot)` (ALWAYS `null` for `true_false`).
 */
export async function checkMistakePracticeAnswer(
  rawStudentId: string,
  rawAssignmentItemId: string,
  rawResponse: StudentResponse | unknown,
  now: Date = new Date()
): Promise<MistakeCheckResultDTO> {
  const parsedStudent = studentIdSchema.safeParse(rawStudentId);
  if (!parsedStudent.success) {
    throw new StudentProgressError(
      'VALIDATION_ERROR',
      parsedStudent.error.issues[0]?.message ?? 'Mã học viên không hợp lệ.',
      400
    );
  }

  const parsedPayload = checkMistakePracticeRequestSchema.safeParse({
    assignmentItemId: rawAssignmentItemId,
    response: rawResponse,
  });

  if (!parsedPayload.success) {
    const details = parsedPayload.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    throw new StudentProgressError(
      'VALIDATION_ERROR',
      details[0]?.message ?? 'Dữ liệu kiểm tra lại câu sai không hợp lệ.',
      400,
      details
    );
  }

  const studentId = parsedStudent.data;
  const { assignmentItemId, response } = parsedPayload.data;
  const admin = createSupabaseAdminClient();

  // Step 1: Load the target assignment item snapshot
  const { data: itemRow, error: itemError } = await admin
    .from('assignment_items')
    .select(MISTAKE_CHECK_ITEM_COLUMNS)
    .eq('id', assignmentItemId)
    .maybeSingle();

  if (itemError) {
    throw new StudentProgressError(
      'DATABASE_ERROR',
      'Không thể tải dữ liệu câu hỏi để kiểm tra lại.',
      500
    );
  }

  if (!itemRow) {
    throw new StudentProgressError(
      'MISTAKE_NOT_FOUND',
      'Không tìm thấy câu hỏi này trong sổ lỗi sai.',
      404
    );
  }

  if (itemRow.item_type === 'flashcard') {
    throw new StudentProgressError(
      'VALIDATION_ERROR',
      'Thẻ Flashcard không hỗ trợ chấm kiểm tra câu sai.',
      400
    );
  }

  if (response.itemType !== itemRow.item_type) {
    throw new StudentProgressError(
      'VALIDATION_ERROR',
      'Định dạng câu trả lời không khớp với dạng câu hỏi.',
      400
    );
  }

  // Step 2: Check assignment publication, active membership & reveal policy BEFORE verifying/grading
  const { data: assignmentRow, error: assignmentError } = await admin
    .from('assignments')
    .select('id, class_id, show_answer_policy, due_at, is_published')
    .eq('id', itemRow.assignment_id)
    .maybeSingle();

  if (assignmentError) {
    throw new StudentProgressError(
      'DATABASE_ERROR',
      'Không thể xác minh chính sách đáp án của bài tập.',
      500
    );
  }

  if (!assignmentRow) {
    throw new StudentProgressError(
      'MISTAKE_NOT_FOUND',
      'Không tìm thấy bài tập chứa câu hỏi này.',
      404
    );
  }

  if (!assignmentRow.is_published) {
    throw new StudentProgressError(
      'FORBIDDEN',
      'Bài tập này chưa được phát hành hoặc đã bị ẩn.',
      403
    );
  }

  const { data: membershipRow, error: membershipError } = await admin
    .from('class_members')
    .select('status')
    .eq('class_id', assignmentRow.class_id)
    .eq('student_id', studentId)
    .eq('status', 'active')
    .maybeSingle();

  if (membershipError) {
    throw new StudentProgressError(
      'DATABASE_ERROR',
      'Không thể xác minh quyền thành viên lớp học.',
      500
    );
  }

  if (!membershipRow) {
    throw new StudentProgressError(
      'FORBIDDEN',
      'Bạn không còn là thành viên đang hoạt động của lớp học này.',
      403
    );
  }

  if (
    !shouldRevealAnswers(
      assignmentRow.show_answer_policy,
      'submitted',
      assignmentRow.due_at,
      now
    )
  ) {
    throw new StudentProgressError(
      'ANSWERS_NOT_REVEALED',
      'Đáp án của bài tập này chưa đến thời điểm công bố.',
      403
    );
  }

  // Step 3: Verify student has a submitted attempt with a wrong answer for this assignmentItemId
  const { data: submittedAttempts, error: attemptsError } = await admin
    .from('attempts')
    .select('id')
    .eq('student_id', studentId)
    .eq('assignment_id', itemRow.assignment_id)
    .eq('status', 'submitted');

  if (attemptsError) {
    throw new StudentProgressError(
      'DATABASE_ERROR',
      'Không thể xác minh lịch sử làm bài của bạn.',
      500
    );
  }

  const submittedAttemptIds = (submittedAttempts ?? []).map((row) => row.id);
  if (submittedAttemptIds.length === 0) {
    throw new StudentProgressError(
      'MISTAKE_NOT_FOUND',
      'Bạn chưa có lịch sử làm sai được công bố cho câu hỏi này.',
      404
    );
  }

  const { data: wrongAnswers, error: wrongAnswersError } = await admin
    .from('attempt_answers')
    .select('id')
    .eq('assignment_item_id', assignmentItemId)
    .eq('is_correct', false)
    .in('attempt_id', submittedAttemptIds)
    .limit(1);

  if (wrongAnswersError) {
    throw new StudentProgressError(
      'DATABASE_ERROR',
      'Không thể xác minh câu làm sai của bạn.',
      500
    );
  }

  if (!wrongAnswers || wrongAnswers.length === 0) {
    throw new StudentProgressError(
      'MISTAKE_NOT_FOUND',
      'Câu hỏi này không thuộc danh sách câu sai của bạn.',
      404
    );
  }

  // Step 4: Grade on the server using the pure grading engine
  const gradableItem = buildGradableItemForCheck({
    id: itemRow.id,
    points: itemRow.points,
    item_type: itemRow.item_type,
    public_payload_snapshot: itemRow.public_payload_snapshot,
    answer_payload_snapshot: itemRow.answer_payload_snapshot,
    explanation_snapshot: itemRow.explanation_snapshot,
  });

  const graded = gradeQuestionItem(gradableItem, response);

  if (gradableItem.itemType === 'mcq') {
    return {
      assignmentItemId: itemRow.id,
      itemType: 'mcq',
      isCorrect: graded.isCorrect,
      correctAnswer: gradableItem.answerPayload,
      explanation: sanitizeRevealedExplanation(
        'mcq',
        itemRow.explanation_snapshot
      ),
    };
  }

  if (gradableItem.itemType === 'true_false') {
    // Domain invariant (agent.md Section 2 & 8): true_false explanation is ALWAYS null
    const sanitized = sanitizeRevealedExplanation(
      'true_false',
      itemRow.explanation_snapshot
    );
    return {
      assignmentItemId: itemRow.id,
      itemType: 'true_false',
      isCorrect: graded.isCorrect,
      correctAnswer: gradableItem.answerPayload,
      explanation: sanitized === null ? null : null,
    };
  }

  return {
    assignmentItemId: itemRow.id,
    itemType: 'fill_blank',
    isCorrect: graded.isCorrect,
    blankResults: graded.blankResults ?? [],
    correctAnswer: gradableItem.answerPayload,
    explanation: sanitizeRevealedExplanation(
      'fill_blank',
      itemRow.explanation_snapshot
    ),
  };
}
