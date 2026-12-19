import 'server-only';
import { ZodError } from 'zod';
import {
  fillBlankPublicPayloadSchema,
  flashcardPublicPayloadSchema,
  mcqPublicPayloadSchema,
  questionItemPayloadSchema,
  trueFalsePublicPayloadSchema,
  type FillBlankAnswerRule,
} from '@/modules/grading';
import type {
  Json,
  PublicAssignmentItem,
  Tables,
  TablesInsert,
  TablesUpdate,
} from '@/lib/supabase/database.types';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  assignmentClassIdSchema,
  assignmentIdSchema,
  assignmentItemIdSchema,
  attachAssignmentItemsSchema,
  buildAssignmentItemSnapshot,
  createAssignmentSchema,
  reorderAssignmentItemsSchema,
  updateAssignmentSchema,
} from './schemas';
import {
  AssignmentError,
  type AssignmentItemSnapshot,
  type AssignmentSummary,
  type AttachAssignmentItemInput,
  type ReorderAssignmentItemUpdate,
  type SnapshotSourceQuestion,
  type StudentAssignmentDetail,
  type StudentAssignmentPublicItem,
  type TeacherAssignmentDetail,
} from './types';

const ASSIGNMENT_SELECT_COLUMNS =
  'id, class_id, teacher_id, title, description, mode, time_limit_min, max_attempts, due_at, show_answer_policy, is_published, created_at, updated_at' as const;

const STUDENT_ASSIGNMENT_PUBLIC_COLUMNS =
  'id, class_id, title, description, mode, time_limit_min, max_attempts, due_at, show_answer_policy, is_published, created_at, updated_at' as const;

const ASSIGNMENT_ITEM_SELECT_COLUMNS =
  'id, assignment_id, source_item_id, order_index, points, item_type, prompt_snapshot, public_payload_snapshot, answer_payload_snapshot, explanation_snapshot, created_at' as const;

const SOURCE_QUESTION_SELECT_COLUMNS =
  'id, item_type, prompt, public_payload, answer_payload, explanation' as const;

type AssignmentRow = Tables<'assignments'>;
type AssignmentItemRow = Tables<'assignment_items'>;
type SourceQuestionRow = Pick<
  Tables<'question_items'>,
  'id' | 'item_type' | 'prompt' | 'public_payload' | 'answer_payload' | 'explanation'
>;

function toValidationError(error: ZodError, fallback: string): AssignmentError {
  const details = error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));
  return new AssignmentError(
    'VALIDATION_ERROR',
    details[0]?.message ?? fallback,
    400,
    details
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeAnswerPayloadFromDb(
  itemType: AssignmentItemRow['item_type'],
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
      const blanks: unknown[] = raw.blanks.map((entry) => {
        if (!isRecord(entry)) return entry;
        const normalized: Partial<FillBlankAnswerRule> = {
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
        return normalized;
      });
      return { blanks };
    }
    case 'flashcard': {
      const normalized: Record<string, unknown> = { back: raw.back };
      if (typeof raw.example === 'string' && raw.example.trim().length > 0) {
        normalized.example = raw.example;
      }
      return normalized;
    }
  }
}

function mapAssignmentRow(
  row: AssignmentRow,
  itemCount = 0
): AssignmentSummary {
  return {
    id: row.id,
    classId: row.class_id,
    teacherId: row.teacher_id,
    title: row.title,
    description: row.description,
    mode: row.mode,
    timeLimitMin: row.time_limit_min,
    maxAttempts: row.max_attempts,
    dueAt: row.due_at,
    showAnswerPolicy: row.show_answer_policy,
    isPublished: row.is_published,
    itemCount,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAssignmentItemRow(row: AssignmentItemRow): AssignmentItemSnapshot {
  const normalizedAnswer = normalizeAnswerPayloadFromDb(
    row.item_type,
    row.answer_payload_snapshot
  );

  const payload = questionItemPayloadSchema.parse({
    itemType: row.item_type,
    publicPayload: row.public_payload_snapshot,
    answerPayload: normalizedAnswer,
    explanation:
      row.item_type === 'true_false' || row.item_type === 'flashcard'
        ? null
        : row.explanation_snapshot,
  });

  const base = {
    id: row.id,
    assignmentId: row.assignment_id,
    sourceItemId: row.source_item_id,
    orderIndex: row.order_index,
    points: Number(row.points),
    promptSnapshot: row.prompt_snapshot,
    createdAt: row.created_at,
  };

  switch (payload.itemType) {
    case 'mcq':
      return {
        ...base,
        itemType: 'mcq',
        publicPayloadSnapshot: payload.publicPayload,
        answerPayloadSnapshot: payload.answerPayload,
        explanationSnapshot: payload.explanation ?? null,
      };
    case 'true_false':
      return {
        ...base,
        itemType: 'true_false',
        publicPayloadSnapshot: payload.publicPayload,
        answerPayloadSnapshot: payload.answerPayload,
        explanationSnapshot: null,
      };
    case 'fill_blank':
      return {
        ...base,
        itemType: 'fill_blank',
        publicPayloadSnapshot: payload.publicPayload,
        answerPayloadSnapshot: payload.answerPayload,
        explanationSnapshot: payload.explanation ?? null,
      };
    case 'flashcard':
      return {
        ...base,
        itemType: 'flashcard',
        points: 0,
        publicPayloadSnapshot: payload.publicPayload,
        answerPayloadSnapshot: payload.answerPayload,
        explanationSnapshot: null,
      };
  }
}

function mapSourceQuestionRow(row: SourceQuestionRow): SnapshotSourceQuestion {
  const normalizedAnswer = normalizeAnswerPayloadFromDb(
    row.item_type,
    row.answer_payload
  );

  const payload = questionItemPayloadSchema.parse({
    itemType: row.item_type,
    publicPayload: row.public_payload,
    answerPayload: normalizedAnswer,
    explanation:
      row.item_type === 'true_false' || row.item_type === 'flashcard'
        ? null
        : row.explanation,
  });

  switch (payload.itemType) {
    case 'mcq':
      return {
        id: row.id,
        itemType: 'mcq',
        prompt: row.prompt,
        publicPayload: payload.publicPayload,
        answerPayload: payload.answerPayload,
        explanation: payload.explanation ?? null,
      };
    case 'true_false':
      return {
        id: row.id,
        itemType: 'true_false',
        prompt: row.prompt,
        publicPayload: payload.publicPayload,
        answerPayload: payload.answerPayload,
        explanation: null,
      };
    case 'fill_blank':
      return {
        id: row.id,
        itemType: 'fill_blank',
        prompt: row.prompt,
        publicPayload: payload.publicPayload,
        answerPayload: payload.answerPayload,
        explanation: payload.explanation ?? null,
      };
    case 'flashcard':
      return {
        id: row.id,
        itemType: 'flashcard',
        prompt: row.prompt,
        publicPayload: payload.publicPayload,
        answerPayload: payload.answerPayload,
        explanation: null,
      };
  }
}

function mapStudentPublicItemRow(
  row: PublicAssignmentItem
): StudentAssignmentPublicItem {
  const base = {
    id: row.id,
    assignmentId: row.assignment_id,
    orderIndex: row.order_index,
    points: Number(row.points),
    promptSnapshot: row.prompt_snapshot,
  };

  switch (row.item_type) {
    case 'mcq':
      return {
        ...base,
        itemType: 'mcq',
        publicPayloadSnapshot: mcqPublicPayloadSchema.parse(
          row.public_payload_snapshot
        ),
      };
    case 'true_false':
      return {
        ...base,
        itemType: 'true_false',
        publicPayloadSnapshot: trueFalsePublicPayloadSchema.parse(
          row.public_payload_snapshot
        ),
      };
    case 'fill_blank':
      return {
        ...base,
        itemType: 'fill_blank',
        publicPayloadSnapshot: fillBlankPublicPayloadSchema.parse(
          row.public_payload_snapshot
        ),
      };
    case 'flashcard':
      return {
        ...base,
        itemType: 'flashcard',
        points: 0,
        publicPayloadSnapshot: flashcardPublicPayloadSchema.parse(
          row.public_payload_snapshot
        ),
      };
  }
}

export async function listClassAssignments(
  teacherId: string,
  rawClassId: string
): Promise<AssignmentSummary[]> {
  const parsedClassId = assignmentClassIdSchema.safeParse(rawClassId);
  if (!parsedClassId.success) {
    throw toValidationError(parsedClassId.error, 'ID lớp học không hợp lệ.');
  }

  const classId = parsedClassId.data;
  const supabase = await createSupabaseServerClient();

  const { data: ownedClass, error: classError } = await supabase
    .from('classes')
    .select('id')
    .eq('id', classId)
    .eq('teacher_id', teacherId)
    .maybeSingle();

  if (classError) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể kiểm tra thông tin lớp học.',
      500
    );
  }

  if (!ownedClass) {
    throw new AssignmentError('NOT_FOUND', 'Không tìm thấy lớp học.', 404);
  }

  const { data: rows, error: listError } = await supabase
    .from('assignments')
    .select(ASSIGNMENT_SELECT_COLUMNS)
    .eq('class_id', classId)
    .eq('teacher_id', teacherId)
    .order('created_at', { ascending: false });

  if (listError) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể tải danh sách bài giao của lớp.',
      500
    );
  }

  if (!rows || rows.length === 0) {
    return [];
  }

  const { data: itemRows, error: countError } = await supabase
    .from('assignment_items')
    .select('assignment_id')
    .in(
      'assignment_id',
      rows.map((r) => r.id)
    );

  if (countError) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể đếm số câu hỏi trong bài giao.',
      500
    );
  }

  const countMap = new Map<string, number>();
  for (const row of itemRows ?? []) {
    countMap.set(row.assignment_id, (countMap.get(row.assignment_id) ?? 0) + 1);
  }

  return rows.map((row) => mapAssignmentRow(row, countMap.get(row.id) ?? 0));
}

export async function createAssignment(
  teacherId: string,
  rawInput: unknown
): Promise<AssignmentSummary> {
  const parsed = createAssignmentSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw toValidationError(
      parsed.error,
      'Dữ liệu tạo bài giao không hợp lệ.'
    );
  }

  const input = parsed.data;
  const supabase = await createSupabaseServerClient();

  const { data: ownedClass, error: classError } = await supabase
    .from('classes')
    .select('id')
    .eq('id', input.classId)
    .eq('teacher_id', teacherId)
    .maybeSingle();

  if (classError) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể kiểm tra quyền sở hữu lớp học.',
      500
    );
  }

  if (!ownedClass) {
    throw new AssignmentError(
      'NOT_FOUND',
      'Không tìm thấy lớp học để tạo bài giao.',
      404
    );
  }

  const { data: created, error: insertError } = await supabase
    .from('assignments')
    .insert({
      class_id: input.classId,
      teacher_id: teacherId,
      title: input.title,
      description: input.description,
      mode: input.mode,
      time_limit_min: input.timeLimitMin,
      max_attempts: input.maxAttempts,
      due_at: input.dueAt,
      show_answer_policy: input.showAnswerPolicy,
      is_published: input.isPublished,
    })
    .select(ASSIGNMENT_SELECT_COLUMNS)
    .single();

  if (insertError || !created) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể lưu bài giao mới vào cơ sở dữ liệu.',
      500
    );
  }

  return mapAssignmentRow(created, 0);
}

export async function getTeacherAssignmentDetail(
  teacherId: string,
  rawAssignmentId: string
): Promise<TeacherAssignmentDetail> {
  const parsedId = assignmentIdSchema.safeParse(rawAssignmentId);
  if (!parsedId.success) {
    throw toValidationError(parsedId.error, 'ID bài giao không hợp lệ.');
  }

  const assignmentId = parsedId.data;
  const supabase = await createSupabaseServerClient();

  const { data: assignmentRow, error: assignmentError } = await supabase
    .from('assignments')
    .select(ASSIGNMENT_SELECT_COLUMNS)
    .eq('id', assignmentId)
    .eq('teacher_id', teacherId)
    .maybeSingle();

  if (assignmentError) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể tải chi tiết bài giao.',
      500
    );
  }

  if (!assignmentRow) {
    throw new AssignmentError('NOT_FOUND', 'Không tìm thấy bài giao.', 404);
  }

  const [classRes, itemsRes] = await Promise.all([
    supabase
      .from('classes')
      .select('id, name, subject')
      .eq('id', assignmentRow.class_id)
      .eq('teacher_id', teacherId)
      .maybeSingle(),
    supabase
      .from('assignment_items')
      .select(ASSIGNMENT_ITEM_SELECT_COLUMNS)
      .eq('assignment_id', assignmentId)
      .order('order_index', { ascending: true }),
  ]);

  if (classRes.error || itemsRes.error) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể tải danh sách câu hỏi snapshot của bài giao.',
      500
    );
  }

  const items = (itemsRes.data ?? []).map(mapAssignmentItemRow);

  return {
    assignment: mapAssignmentRow(assignmentRow, items.length),
    className: classRes.data?.name ?? '',
    classSubject: classRes.data?.subject ?? '',
    items,
  };
}

/**
 * Student-safe assignment loader.
 * Verifies active membership + published state, and fetches items EXCLUSIVELY
 * through `public.get_assignment_public_items` RPC so `answer_payload_snapshot`
 * and `explanation_snapshot` are NEVER read or leaked to student responses.
 */
export async function getStudentAssignmentDetail(
  studentId: string,
  rawAssignmentId: string
): Promise<StudentAssignmentDetail> {
  const parsedId = assignmentIdSchema.safeParse(rawAssignmentId);
  if (!parsedId.success) {
    throw toValidationError(parsedId.error, 'ID bài giao không hợp lệ.');
  }

  const assignmentId = parsedId.data;
  const supabase = await createSupabaseServerClient();

  const { data: assignmentRow, error: assignmentError } = await supabase
    .from('assignments')
    .select(STUDENT_ASSIGNMENT_PUBLIC_COLUMNS)
    .eq('id', assignmentId)
    .eq('is_published', true)
    .maybeSingle();

  if (assignmentError) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể tải thông tin bài tập.',
      500
    );
  }

  if (!assignmentRow) {
    throw new AssignmentError(
      'NOT_FOUND',
      'Không tìm thấy bài tập hoặc bài tập chưa được phát hành.',
      404
    );
  }

  const [memberRes, classRes] = await Promise.all([
    supabase
      .from('class_members')
      .select('status')
      .eq('class_id', assignmentRow.class_id)
      .eq('student_id', studentId)
      .eq('status', 'active')
      .maybeSingle(),
    supabase
      .from('classes')
      .select('id, name, subject, is_archived')
      .eq('id', assignmentRow.class_id)
      .maybeSingle(),
  ]);

  if (memberRes.error || classRes.error) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể xác minh quyền truy cập lớp học.',
      500
    );
  }

  if (!memberRes.data || !classRes.data || classRes.data.is_archived) {
    throw new AssignmentError(
      'FORBIDDEN',
      'Bạn không còn quyền truy cập bài tập của lớp học này.',
      403
    );
  }

  const { data: publicItems, error: rpcError } = await supabase.rpc(
    'get_assignment_public_items',
    { p_assignment_id: assignmentId }
  );

  if (rpcError) {
    throw new AssignmentError(
      'FORBIDDEN',
      'Không thể tải danh sách câu hỏi công khai của bài tập.',
      403
    );
  }

  const items = (publicItems ?? []).map(mapStudentPublicItemRow);

  return {
    assignment: {
      id: assignmentRow.id,
      classId: assignmentRow.class_id,
      title: assignmentRow.title,
      description: assignmentRow.description,
      mode: assignmentRow.mode,
      timeLimitMin: assignmentRow.time_limit_min,
      maxAttempts: assignmentRow.max_attempts,
      dueAt: assignmentRow.due_at,
      showAnswerPolicy: assignmentRow.show_answer_policy,
      isPublished: assignmentRow.is_published,
      itemCount: items.length,
      createdAt: assignmentRow.created_at,
      updatedAt: assignmentRow.updated_at,
    },
    className: classRes.data.name,
    classSubject: classRes.data.subject,
    items,
  };
}

export async function updateAssignment(
  teacherId: string,
  rawAssignmentId: string,
  rawInput: unknown
): Promise<AssignmentSummary> {
  const parsedId = assignmentIdSchema.safeParse(rawAssignmentId);
  if (!parsedId.success) {
    throw toValidationError(parsedId.error, 'ID bài giao không hợp lệ.');
  }

  const parsedInput = updateAssignmentSchema.safeParse(rawInput);
  if (!parsedInput.success) {
    throw toValidationError(
      parsedInput.error,
      'Dữ liệu cập nhật bài giao không hợp lệ.'
    );
  }

  const assignmentId = parsedId.data;
  const input = parsedInput.data;
  const supabase = await createSupabaseServerClient();

  const { data: existing, error: existingError } = await supabase
    .from('assignments')
    .select(ASSIGNMENT_SELECT_COLUMNS)
    .eq('id', assignmentId)
    .eq('teacher_id', teacherId)
    .maybeSingle();

  if (existingError) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể kiểm tra bài giao hiện tại.',
      500
    );
  }

  if (!existing) {
    throw new AssignmentError(
      'NOT_FOUND',
      'Không tìm thấy bài giao để cập nhật.',
      404
    );
  }

  const { data: currentItems, error: itemsError } = await supabase
    .from('assignment_items')
    .select('id, item_type')
    .eq('assignment_id', assignmentId);

  if (itemsError) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể kiểm tra danh sách câu hỏi hiện có của bài giao.',
      500
    );
  }

  const attachedItems = currentItems ?? [];

  if (input.mode === 'exam' && existing.mode !== 'exam') {
    const hasFlashcard = attachedItems.some(
      (item) => item.item_type === 'flashcard'
    );
    if (hasFlashcard) {
      throw new AssignmentError(
        'EXAM_FORBIDS_FLASHCARD',
        'Không thể chuyển sang chế độ Đề kiểm tra (exam) vì bài giao đang chứa thẻ Flashcard. Hãy gỡ các thẻ Flashcard trước.',
        400
      );
    }
  }

  if (input.mode === 'flashcard_deck' && existing.mode !== 'flashcard_deck') {
    const hasNonFlashcard = attachedItems.some(
      (item) => item.item_type !== 'flashcard'
    );
    if (hasNonFlashcard) {
      throw new AssignmentError(
        'FLASHCARD_DECK_ONLY_FLASHCARDS',
        'Không thể chuyển sang chế độ Bộ thẻ Flashcard vì bài giao đang chứa câu hỏi trắc nghiệm, đúng/sai hoặc điền từ.',
        400
      );
    }
  }

  const patch: TablesUpdate<'assignments'> = {};
  if (input.title !== undefined) patch.title = input.title;
  if (input.description !== undefined) patch.description = input.description;
  if (input.mode !== undefined) patch.mode = input.mode;
  if (input.timeLimitMin !== undefined) patch.time_limit_min = input.timeLimitMin;
  if (input.maxAttempts !== undefined) patch.max_attempts = input.maxAttempts;
  if (input.dueAt !== undefined) patch.due_at = input.dueAt;
  if (input.showAnswerPolicy !== undefined) {
    patch.show_answer_policy = input.showAnswerPolicy;
  }
  if (input.isPublished !== undefined) patch.is_published = input.isPublished;

  const { data: updated, error: updateError } = await supabase
    .from('assignments')
    .update(patch)
    .eq('id', assignmentId)
    .eq('teacher_id', teacherId)
    .select(ASSIGNMENT_SELECT_COLUMNS)
    .single();

  if (updateError) {
    if (updateError.code === '23514') {
      throw new AssignmentError(
        'EXAM_FORBIDS_FLASHCARD',
        'Chế độ Đề kiểm tra không được phép chứa thẻ Flashcard.',
        400
      );
    }
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể cập nhật bài giao trong cơ sở dữ liệu.',
      500
    );
  }

  return mapAssignmentRow(updated, attachedItems.length);
}

export async function deleteAssignment(
  teacherId: string,
  rawAssignmentId: string
): Promise<{ deletedId: string }> {
  const parsedId = assignmentIdSchema.safeParse(rawAssignmentId);
  if (!parsedId.success) {
    throw toValidationError(parsedId.error, 'ID bài giao không hợp lệ.');
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('assignments')
    .delete()
    .eq('id', parsedId.data)
    .eq('teacher_id', teacherId)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể xóa bài giao khỏi cơ sở dữ liệu.',
      500
    );
  }

  if (!data) {
    throw new AssignmentError(
      'NOT_FOUND',
      'Không tìm thấy bài giao để xóa.',
      404
    );
  }

  return { deletedId: data.id };
}

export async function attachQuestionBankItemsToAssignment(
  teacherId: string,
  rawAssignmentId: string,
  rawItems: AttachAssignmentItemInput[] | unknown
): Promise<AssignmentItemSnapshot[]> {
  const parsedId = assignmentIdSchema.safeParse(rawAssignmentId);
  if (!parsedId.success) {
    throw toValidationError(parsedId.error, 'ID bài giao không hợp lệ.');
  }

  const parsedItems = attachAssignmentItemsSchema.safeParse({
    items: rawItems,
  });
  if (!parsedItems.success) {
    throw toValidationError(
      parsedItems.error,
      'Danh sách câu hỏi cần gắn không hợp lệ.'
    );
  }

  const assignmentId = parsedId.data;
  const requestedItems = parsedItems.data.items;
  const supabase = await createSupabaseServerClient();

  const { data: assignmentRow, error: assignmentError } = await supabase
    .from('assignments')
    .select('id, mode')
    .eq('id', assignmentId)
    .eq('teacher_id', teacherId)
    .maybeSingle();

  if (assignmentError) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể kiểm tra bài giao.',
      500
    );
  }

  if (!assignmentRow) {
    throw new AssignmentError('NOT_FOUND', 'Không tìm thấy bài giao.', 404);
  }

  const uniqueQuestionIds = Array.from(
    new Set(requestedItems.map((entry) => entry.questionItemId))
  );

  const [questionsRes, maxOrderRes] = await Promise.all([
    supabase
      .from('question_items')
      .select(SOURCE_QUESTION_SELECT_COLUMNS)
      .eq('teacher_id', teacherId)
      .in('id', uniqueQuestionIds),
    supabase
      .from('assignment_items')
      .select('order_index')
      .eq('assignment_id', assignmentId)
      .order('order_index', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (questionsRes.error || maxOrderRes.error) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể đọc câu hỏi từ kho để chụp snapshot.',
      500
    );
  }

  const sourceMap = new Map<string, SnapshotSourceQuestion>();
  for (const row of questionsRes.data ?? []) {
    sourceMap.set(row.id, mapSourceQuestionRow(row));
  }

  for (const questionId of uniqueQuestionIds) {
    if (!sourceMap.has(questionId)) {
      throw new AssignmentError(
        'NOT_FOUND',
        'Một hoặc nhiều câu hỏi không tồn tại trong kho câu hỏi của bạn.',
        404
      );
    }
  }

  const startOrderIndex =
    maxOrderRes.data !== null ? maxOrderRes.data.order_index + 1 : 0;

  const insertRows: TablesInsert<'assignment_items'>[] = requestedItems.map(
    (entry, offset) => {
      const sourceQuestion = sourceMap.get(entry.questionItemId);
      if (!sourceQuestion) {
        throw new AssignmentError(
          'NOT_FOUND',
          'Không tìm thấy câu hỏi gốc để chụp snapshot.',
          404
        );
      }

      const snapshot = buildAssignmentItemSnapshot(
        sourceQuestion,
        startOrderIndex + offset,
        entry.points,
        assignmentRow.mode
      );

      return {
        assignment_id: assignmentId,
        source_item_id: snapshot.sourceItemId,
        order_index: snapshot.orderIndex,
        points: snapshot.points,
        item_type: snapshot.itemType,
        prompt_snapshot: snapshot.promptSnapshot,
        public_payload_snapshot:
          snapshot.publicPayloadSnapshot as unknown as Json,
        answer_payload_snapshot:
          snapshot.answerPayloadSnapshot as unknown as Json,
        explanation_snapshot: snapshot.explanationSnapshot,
      };
    }
  );

  const { data: insertedRows, error: insertError } = await supabase
    .from('assignment_items')
    .insert(insertRows)
    .select(ASSIGNMENT_ITEM_SELECT_COLUMNS)
    .order('order_index', { ascending: true });

  if (insertError || !insertedRows) {
    if (insertError?.code === '23514') {
      throw new AssignmentError(
        'EXAM_FORBIDS_FLASHCARD',
        'Không thể gắn thẻ Flashcard vào đề kiểm tra (exam).',
        400
      );
    }
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể lưu snapshot câu hỏi vào bài giao.',
      500
    );
  }

  return insertedRows.map(mapAssignmentItemRow);
}

/**
 * Safely updates order_index and points across assignment items using a two-phase
 * disjoint positive offset strategy so swapping positions never triggers
 * `unique (assignment_id, order_index)` (`23505`).
 */
export async function reorderAndUpdateAssignmentItems(
  teacherId: string,
  rawAssignmentId: string,
  rawUpdates: ReorderAssignmentItemUpdate[] | unknown
): Promise<AssignmentItemSnapshot[]> {
  const parsedId = assignmentIdSchema.safeParse(rawAssignmentId);
  if (!parsedId.success) {
    throw toValidationError(parsedId.error, 'ID bài giao không hợp lệ.');
  }

  const parsedUpdates = reorderAssignmentItemsSchema.safeParse({
    updates: rawUpdates,
  });
  if (!parsedUpdates.success) {
    throw toValidationError(
      parsedUpdates.error,
      'Dữ liệu sắp xếp và chấm điểm câu hỏi không hợp lệ.'
    );
  }

  const assignmentId = parsedId.data;
  const updates = parsedUpdates.data.updates;
  const supabase = await createSupabaseServerClient();

  const { data: ownedAssignment, error: assignmentError } = await supabase
    .from('assignments')
    .select('id')
    .eq('id', assignmentId)
    .eq('teacher_id', teacherId)
    .maybeSingle();

  if (assignmentError) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể kiểm tra bài giao.',
      500
    );
  }

  if (!ownedAssignment) {
    throw new AssignmentError('NOT_FOUND', 'Không tìm thấy bài giao.', 404);
  }

  const { data: existingRows, error: existingError } = await supabase
    .from('assignment_items')
    .select('id, order_index, item_type')
    .eq('assignment_id', assignmentId);

  if (existingError) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể tải danh sách câu hỏi hiện có của bài giao.',
      500
    );
  }

  const existingById = new Map(
    (existingRows ?? []).map((row) => [row.id, row])
  );

  for (const entry of updates) {
    if (!existingById.has(entry.id)) {
      throw new AssignmentError(
        'NOT_FOUND',
        'Một hoặc nhiều câu hỏi không thuộc bài giao này.',
        404
      );
    }
  }

  // Verify final order_index values won't collide with untouched items
  const updatedIdSet = new Set(updates.map((u) => u.id));
  const occupiedByUntouched = new Set<number>();
  let currentMaxOrder = 0;

  for (const row of existingRows ?? []) {
    if (row.order_index > currentMaxOrder) {
      currentMaxOrder = row.order_index;
    }
    if (!updatedIdSet.has(row.id)) {
      occupiedByUntouched.add(row.order_index);
    }
  }

  let maxNewOrder = 0;
  for (const entry of updates) {
    if (entry.orderIndex > maxNewOrder) {
      maxNewOrder = entry.orderIndex;
    }
    if (occupiedByUntouched.has(entry.orderIndex)) {
      throw new AssignmentError(
        'CONFLICT',
        `Thứ tự câu hỏi ${entry.orderIndex} bị trùng với câu hỏi khác trong bài.`,
        409
      );
    }
  }

  // Phase 1: Move all updated items to strictly disjoint temporary positive indices
  const tempOffset = Math.max(currentMaxOrder, maxNewOrder) + 10000;
  const phase1Results = await Promise.all(
    updates.map((entry, idx) =>
      supabase
        .from('assignment_items')
        .update({ order_index: tempOffset + idx })
        .eq('id', entry.id)
        .eq('assignment_id', assignmentId)
    )
  );

  const phase1Error = phase1Results.find((res) => res.error)?.error;
  if (phase1Error) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể chuẩn bị thứ tự câu hỏi mới.',
      500
    );
  }

  // Phase 2: Write final order_index and points (forcing 0 for flashcards)
  const phase2Results = await Promise.all(
    updates.map((entry) => {
      const existing = existingById.get(entry.id);
      const resolvedPoints =
        existing?.item_type === 'flashcard'
          ? 0
          : Math.round(entry.points * 100) / 100;

      return supabase
        .from('assignment_items')
        .update({
          order_index: entry.orderIndex,
          points: resolvedPoints,
        })
        .eq('id', entry.id)
        .eq('assignment_id', assignmentId);
    })
  );

  const phase2Error = phase2Results.find((res) => res.error)?.error;
  if (phase2Error) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể lưu thứ tự và điểm câu hỏi mới.',
      500
    );
  }

  const { data: refreshed, error: refreshError } = await supabase
    .from('assignment_items')
    .select(ASSIGNMENT_ITEM_SELECT_COLUMNS)
    .eq('assignment_id', assignmentId)
    .order('order_index', { ascending: true });

  if (refreshError || !refreshed) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể tải lại danh sách câu hỏi sau khi cập nhật.',
      500
    );
  }

  return refreshed.map(mapAssignmentItemRow);
}

export async function removeAssignmentItem(
  teacherId: string,
  rawAssignmentId: string,
  rawAssignmentItemId: string
): Promise<{ deletedId: string; remainingItems: AssignmentItemSnapshot[] }> {
  const parsedAssignmentId = assignmentIdSchema.safeParse(rawAssignmentId);
  if (!parsedAssignmentId.success) {
    throw toValidationError(parsedAssignmentId.error, 'ID bài giao không hợp lệ.');
  }

  const parsedItemId = assignmentItemIdSchema.safeParse(rawAssignmentItemId);
  if (!parsedItemId.success) {
    throw toValidationError(
      parsedItemId.error,
      'ID câu hỏi trong bài giao không hợp lệ.'
    );
  }

  const assignmentId = parsedAssignmentId.data;
  const assignmentItemId = parsedItemId.data;
  const supabase = await createSupabaseServerClient();

  const { data: ownedAssignment, error: assignmentError } = await supabase
    .from('assignments')
    .select('id')
    .eq('id', assignmentId)
    .eq('teacher_id', teacherId)
    .maybeSingle();

  if (assignmentError) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể kiểm tra bài giao.',
      500
    );
  }

  if (!ownedAssignment) {
    throw new AssignmentError('NOT_FOUND', 'Không tìm thấy bài giao.', 404);
  }

  const { data: deleted, error: deleteError } = await supabase
    .from('assignment_items')
    .delete()
    .eq('id', assignmentItemId)
    .eq('assignment_id', assignmentId)
    .select('id')
    .maybeSingle();

  if (deleteError) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Không thể gỡ câu hỏi khỏi bài giao.',
      500
    );
  }

  if (!deleted) {
    throw new AssignmentError(
      'NOT_FOUND',
      'Không tìm thấy câu hỏi cần gỡ trong bài giao này.',
      404
    );
  }

  // Re-fetch remaining items ordered by order_index ASC and compact sequentially (0..n-1)
  const { data: remainingRows, error: fetchError } = await supabase
    .from('assignment_items')
    .select(ASSIGNMENT_ITEM_SELECT_COLUMNS)
    .eq('assignment_id', assignmentId)
    .order('order_index', { ascending: true });

  if (fetchError) {
    throw new AssignmentError(
      'DATABASE_ERROR',
      'Đã gỡ câu hỏi nhưng không thể tải lại danh sách còn lại.',
      500
    );
  }

  const sorted = remainingRows ?? [];
  for (let i = 0; i < sorted.length; i += 1) {
    const row = sorted[i];
    if (row && row.order_index !== i) {
      await supabase
        .from('assignment_items')
        .update({ order_index: i })
        .eq('id', row.id)
        .eq('assignment_id', assignmentId);
      row.order_index = i;
    }
  }

  return {
    deletedId: deleted.id,
    remainingItems: sorted.map(mapAssignmentItemRow),
  };
}
