import 'server-only';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type { Json } from '@/lib/supabase/database.types';
import {
  buildClassProgressAnalytics,
  buildStudentClassDetailReport,
} from './calculator';
import {
  TeacherAnalyticsError,
  type AnalyticsAssignmentInput,
  type AnalyticsAssignmentItemInput,
  type AnalyticsAttemptAnswerInput,
  type AnalyticsAttemptInput,
  type AnalyticsFlashcardProgressInput,
  type AnalyticsMemberInput,
  type ClassProgressAnalytics,
  type StudentClassDetailReport,
} from './types';

const uuidSchema = z.string().uuid('Mã định danh UUID không hợp lệ.');

const IN_CLAUSE_CHUNK_SIZE = 200;
const PAGE_SIZE = 1000;

function parseUuid(raw: string, label: string): string {
  const parsed = uuidSchema.safeParse(raw);
  if (!parsed.success) {
    throw new TeacherAnalyticsError(
      'VALIDATION_ERROR',
      `${label} không hợp lệ.`,
      400
    );
  }
  return parsed.data;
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

function chunkArray<T>(items: readonly T[], size: number): T[][] {
  if (items.length === 0) return [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function fetchAllPages<T>(
  fetchPage: (
    from: number,
    to: number
  ) => PromiseLike<{ data: T[] | null; error: { message?: string } | null }>,
  errorMessage: string
): Promise<T[]> {
  const results: T[] = [];
  let from = 0;

  while (true) {
    const to = from + PAGE_SIZE - 1;
    const { data, error } = await fetchPage(from, to);

    if (error) {
      throw new TeacherAnalyticsError('DATABASE_ERROR', errorMessage, 500);
    }

    const page = data ?? [];
    results.push(...page);

    if (page.length < PAGE_SIZE) {
      break;
    }
    from += PAGE_SIZE;
  }

  return results;
}

async function fetchByIdChunks<T>(
  ids: readonly string[],
  fetchChunkPage: (
    chunk: string[],
    from: number,
    to: number
  ) => PromiseLike<{ data: T[] | null; error: { message?: string } | null }>,
  errorMessage: string
): Promise<T[]> {
  const uniqueIds = [...new Set(ids)];
  if (uniqueIds.length === 0) return [];

  const chunks = chunkArray(uniqueIds, IN_CLAUSE_CHUNK_SIZE);
  const chunkResults = await Promise.all(
    chunks.map((chunk) =>
      fetchAllPages(
        (from, to) => fetchChunkPage(chunk, from, to),
        errorMessage
      )
    )
  );

  return chunkResults.flat();
}

interface VerifiedClassRow {
  id: string;
  teacher_id: string;
  name: string;
  subject: string;
  join_code: string;
}

/**
 * Strictly verifies that `classId` exists and is owned by `teacherId`.
 * Read-only check executed before any analytics data is loaded.
 */
async function verifyTeacherClassOwnership(
  teacherId: string,
  rawClassId: string
): Promise<VerifiedClassRow> {
  const classId = parseUuid(rawClassId, 'ID lớp học');
  const admin = createSupabaseAdminClient();

  const { data: classRow, error } = await admin
    .from('classes')
    .select('id, teacher_id, name, subject, join_code')
    .eq('id', classId)
    .maybeSingle();

  if (error) {
    throw new TeacherAnalyticsError(
      'DATABASE_ERROR',
      'Không thể xác minh thông tin lớp học.',
      500
    );
  }

  if (!classRow) {
    throw new TeacherAnalyticsError(
      'CLASS_NOT_FOUND',
      'Không tìm thấy lớp học.',
      404
    );
  }

  if (classRow.teacher_id !== teacherId) {
    throw new TeacherAnalyticsError(
      'FORBIDDEN',
      'Bạn không có quyền xem thống kê tiến độ của lớp học này.',
      403
    );
  }

  return classRow;
}

/**
 * Computes complete Teacher Progress Analytics (Class Matrix + Item Analysis)
 * for a verified teacher-owned class using batched read-only queries (O(1) query count).
 */
export async function getClassProgressAnalytics(
  teacherId: string,
  classId: string
): Promise<ClassProgressAnalytics> {
  const classRow = await verifyTeacherClassOwnership(teacherId, classId);
  const admin = createSupabaseAdminClient();

  // Batch 1: teacher profile, active class members, class assignments
  const [teacherProfileRes, memberRows, assignmentRows] = await Promise.all([
    admin
      .from('profiles')
      .select('id, full_name')
      .eq('id', classRow.teacher_id)
      .maybeSingle(),
    fetchAllPages(
      (from, to) =>
        admin
          .from('class_members')
          .select('student_id, status, joined_at')
          .eq('class_id', classRow.id)
          .eq('status', 'active')
          .order('joined_at', { ascending: true })
          .range(from, to),
      'Không thể tải danh sách học viên trong lớp.'
    ),
    fetchAllPages(
      (from, to) =>
        admin
          .from('assignments')
          .select('id, title, mode, is_published, due_at, created_at')
          .eq('class_id', classRow.id)
          .order('created_at', { ascending: true })
          .range(from, to),
      'Không thể tải danh sách bài giao của lớp.'
    ),
  ]);

  if (teacherProfileRes.error) {
    throw new TeacherAnalyticsError(
      'DATABASE_ERROR',
      'Không thể tải thông tin giảng viên.',
      500
    );
  }

  const studentIds = memberRows.map((row) => row.student_id);
  const assignmentIds = assignmentRows.map((row) => row.id);

  // Batch 2: student profiles, assignment items, attempts (all batched via .in())
  const [profileRows, itemRows, attemptRows] = await Promise.all([
    fetchByIdChunks(
      studentIds,
      (chunk, from, to) =>
        admin
          .from('profiles')
          .select('id, full_name, email, student_code')
          .in('id', chunk)
          .range(from, to),
      'Không thể tải hồ sơ học viên trong lớp.'
    ),
    fetchByIdChunks(
      assignmentIds,
      (chunk, from, to) =>
        admin
          .from('assignment_items')
          .select(
            'id, assignment_id, source_item_id, order_index, item_type, prompt_snapshot'
          )
          .in('assignment_id', chunk)
          .order('order_index', { ascending: true })
          .range(from, to),
      'Không thể tải danh sách câu hỏi snapshot của lớp.'
    ),
    studentIds.length > 0 && assignmentIds.length > 0
      ? fetchByIdChunks(
          assignmentIds,
          (chunk, from, to) =>
            admin
              .from('attempts')
              .select(
                'id, assignment_id, student_id, attempt_number, status, started_at, submitted_at, score_10, earned_points, max_points, correct_count, total_count, time_spent_sec'
              )
              .in('assignment_id', chunk)
              .order('attempt_number', { ascending: true })
              .range(from, to),
          'Không thể tải lịch sử làm bài của lớp.'
        )
      : Promise.resolve([]),
  ]);

  const activeStudentIdSet = new Set(studentIds);
  const activeAttemptRows = attemptRows.filter((row) =>
    activeStudentIdSet.has(row.student_id)
  );
  const submittedAttemptIds = activeAttemptRows
    .filter((row) => row.status === 'submitted')
    .map((row) => row.id);
  const flashcardItemIds = itemRows
    .filter((row) => row.item_type === 'flashcard')
    .map((row) => row.id);

  // Batch 3: attempt_answers for submitted attempts + flashcard_progress for flashcard items
  const [answerRows, flashcardRows] = await Promise.all([
    fetchByIdChunks(
      submittedAttemptIds,
      (chunk, from, to) =>
        admin
          .from('attempt_answers')
          .select(
            'attempt_id, assignment_item_id, response_json, is_correct, answered_at'
          )
          .in('attempt_id', chunk)
          .range(from, to),
      'Không thể tải dữ liệu câu trả lời để phân tích câu hỏi.'
    ),
    studentIds.length > 0 && flashcardItemIds.length > 0
      ? fetchByIdChunks(
          flashcardItemIds,
          (chunk, from, to) =>
            admin
              .from('flashcard_progress')
              .select(
                'student_id, assignment_item_id, box_level, mastered_at, updated_at'
              )
              .in('assignment_item_id', chunk)
              .range(from, to),
          'Không thể tải tiến độ ôn tập Flashcard của lớp.'
        )
      : Promise.resolve([]),
  ]);

  const profileById = new Map(profileRows.map((p) => [p.id, p]));

  const membersInput: AnalyticsMemberInput[] = memberRows.map((row) => {
    const profile = profileById.get(row.student_id);
    return {
      studentId: row.student_id,
      status: row.status,
      joinedAt: row.joined_at,
      fullName: profile?.full_name ?? 'Học viên',
      email: profile?.email ?? '',
      studentCode: profile?.student_code ?? null,
    };
  });

  const assignmentsInput: AnalyticsAssignmentInput[] = assignmentRows.map(
    (row) => ({
      id: row.id,
      title: row.title,
      mode: row.mode,
      isPublished: row.is_published,
      dueAt: row.due_at,
      createdAt: row.created_at,
    })
  );

  const itemsInput: AnalyticsAssignmentItemInput[] = itemRows.map((row) => ({
    id: row.id,
    assignmentId: row.assignment_id,
    sourceItemId: row.source_item_id,
    orderIndex: row.order_index,
    itemType: row.item_type,
    promptSnapshot: row.prompt_snapshot,
  }));

  const attemptsInput: AnalyticsAttemptInput[] = activeAttemptRows.map((row) => ({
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
  }));

  const answersInput: AnalyticsAttemptAnswerInput[] = answerRows.map(
    (row: {
      attempt_id: string;
      assignment_item_id: string;
      response_json: Json;
      is_correct: boolean;
      answered_at: string;
    }) => ({
      attemptId: row.attempt_id,
      assignmentItemId: row.assignment_item_id,
      responseJson: row.response_json,
      isCorrect: row.is_correct,
      answeredAt: row.answered_at,
    })
  );

  const flashcardInput: AnalyticsFlashcardProgressInput[] = flashcardRows
    .filter((row) => activeStudentIdSet.has(row.student_id))
    .map((row) => ({
      studentId: row.student_id,
      assignmentItemId: row.assignment_item_id,
      boxLevel: row.box_level,
      masteredAt: row.mastered_at,
      updatedAt: row.updated_at,
    }));

  return buildClassProgressAnalytics({
    classInfo: {
      id: classRow.id,
      name: classRow.name,
      subject: classRow.subject,
      joinCode: classRow.join_code,
      teacherName: teacherProfileRes.data?.full_name ?? 'Giảng viên',
    },
    members: membersInput,
    assignments: assignmentsInput,
    assignmentItems: itemsInput,
    attempts: attemptsInput,
    attemptAnswers: answersInput,
    flashcardProgress: flashcardInput,
  });
}

/**
 * Loads a single student's detailed attempt history & topic mastery breakdown
 * within a verified teacher-owned class. Strictly read-only.
 */
export async function getTeacherStudentClassDetail(
  teacherId: string,
  classId: string,
  rawStudentId: string
): Promise<StudentClassDetailReport> {
  const classRow = await verifyTeacherClassOwnership(teacherId, classId);
  const studentId = parseUuid(rawStudentId, 'ID học viên');
  const admin = createSupabaseAdminClient();

  const [memberRes, profileRes, assignmentRows] = await Promise.all([
    admin
      .from('class_members')
      .select('student_id, status, joined_at')
      .eq('class_id', classRow.id)
      .eq('student_id', studentId)
      .maybeSingle(),
    admin
      .from('profiles')
      .select('id, full_name, email, student_code')
      .eq('id', studentId)
      .maybeSingle(),
    fetchAllPages(
      (from, to) =>
        admin
          .from('assignments')
          .select('id, title, mode, is_published, due_at, created_at')
          .eq('class_id', classRow.id)
          .order('created_at', { ascending: true })
          .range(from, to),
      'Không thể tải danh sách bài giao của lớp.'
    ),
  ]);

  if (memberRes.error || profileRes.error) {
    throw new TeacherAnalyticsError(
      'DATABASE_ERROR',
      'Không thể kiểm tra hồ sơ học viên trong lớp.',
      500
    );
  }

  if (!memberRes.data) {
    throw new TeacherAnalyticsError(
      'STUDENT_NOT_FOUND',
      'Học viên không thuộc lớp học này.',
      404
    );
  }

  const assignmentIds = assignmentRows.map((row) => row.id);

  const [itemRows, attemptRows] = await Promise.all([
    fetchByIdChunks(
      assignmentIds,
      (chunk, from, to) =>
        admin
          .from('assignment_items')
          .select(
            'id, assignment_id, source_item_id, order_index, item_type, prompt_snapshot'
          )
          .in('assignment_id', chunk)
          .order('order_index', { ascending: true })
          .range(from, to),
      'Không thể tải danh sách câu hỏi snapshot.'
    ),
    fetchByIdChunks(
      assignmentIds,
      (chunk, from, to) =>
        admin
          .from('attempts')
          .select(
            'id, assignment_id, student_id, attempt_number, status, started_at, submitted_at, score_10, earned_points, max_points, correct_count, total_count, time_spent_sec'
          )
          .eq('student_id', studentId)
          .in('assignment_id', chunk)
          .order('attempt_number', { ascending: false })
          .range(from, to),
      'Không thể tải lịch sử làm bài của học viên.'
    ),
  ]);

  const submittedAttemptIds = attemptRows
    .filter((row) => row.status === 'submitted')
    .map((row) => row.id);
  const flashcardItemIds = itemRows
    .filter((row) => row.item_type === 'flashcard')
    .map((row) => row.id);
  const sourceItemIds = itemRows
    .map((row) => row.source_item_id)
    .filter((id): id is string => typeof id === 'string' && id.length > 0);

  const [answerRows, flashcardRows, questionTopicRows] = await Promise.all([
    fetchByIdChunks(
      submittedAttemptIds,
      (chunk, from, to) =>
        admin
          .from('attempt_answers')
          .select(
            'attempt_id, assignment_item_id, response_json, is_correct, answered_at'
          )
          .in('attempt_id', chunk)
          .range(from, to),
      'Không thể tải chi tiết câu trả lời của học viên.'
    ),
    fetchByIdChunks(
      flashcardItemIds,
      (chunk, from, to) =>
        admin
          .from('flashcard_progress')
          .select(
            'student_id, assignment_item_id, box_level, mastered_at, updated_at'
          )
          .eq('student_id', studentId)
          .in('assignment_item_id', chunk)
          .range(from, to),
      'Không thể tải tiến độ Flashcard của học viên.'
    ),
    fetchByIdChunks(
      sourceItemIds,
      (chunk, from, to) =>
        admin
          .from('question_items')
          .select('id, topic')
          .in('id', chunk)
          .range(from, to),
      'Không thể tải thông tin chủ đề câu hỏi.'
    ),
  ]);

  const topicBySourceItemId = new Map<string, string>();
  for (const row of questionTopicRows) {
    topicBySourceItemId.set(row.id, row.topic);
  }

  return buildStudentClassDetailReport({
    classInfo: {
      id: classRow.id,
      name: classRow.name,
      subject: classRow.subject,
      joinCode: classRow.join_code,
    },
    member: {
      studentId: memberRes.data.student_id,
      status: memberRes.data.status,
      joinedAt: memberRes.data.joined_at,
      fullName: profileRes.data?.full_name ?? 'Học viên',
      email: profileRes.data?.email ?? '',
      studentCode: profileRes.data?.student_code ?? null,
    },
    assignments: assignmentRows.map((row) => ({
      id: row.id,
      title: row.title,
      mode: row.mode,
      isPublished: row.is_published,
      dueAt: row.due_at,
      createdAt: row.created_at,
    })),
    assignmentItems: itemRows.map((row) => ({
      id: row.id,
      assignmentId: row.assignment_id,
      sourceItemId: row.source_item_id,
      orderIndex: row.order_index,
      itemType: row.item_type,
      promptSnapshot: row.prompt_snapshot,
    })),
    attempts: attemptRows.map((row) => ({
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
    })),
    attemptAnswers: answerRows.map(
      (row: {
        attempt_id: string;
        assignment_item_id: string;
        response_json: Json;
        is_correct: boolean;
        answered_at: string;
      }) => ({
        attemptId: row.attempt_id,
        assignmentItemId: row.assignment_item_id,
        responseJson: row.response_json,
        isCorrect: row.is_correct,
        answeredAt: row.answered_at,
      })
    ),
    flashcardProgress: flashcardRows.map((row) => ({
      studentId: row.student_id,
      assignmentItemId: row.assignment_item_id,
      boxLevel: row.box_level,
      masteredAt: row.mastered_at,
      updatedAt: row.updated_at,
    })),
    topicBySourceItemId,
  });
}
