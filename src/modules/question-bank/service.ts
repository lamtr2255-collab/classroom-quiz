import 'server-only';
import { ZodError } from 'zod';
import {
  questionItemPayloadSchema,
  type FillBlankAnswerRule,
} from '@/modules/grading';
import type { Json, Tables, TablesInsert } from '@/lib/supabase/database.types';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  bulkCreateQuestionsSchema,
  createQuestionSchema,
  questionIdSchema,
  questionListFilterSchema,
  updateQuestionSchema,
} from './schemas';
import type {
  CreateQuestionInput,
  QuestionBankItem,
  QuestionCountsByType,
  QuestionListFilter,
  QuestionListResult,
} from './types';

export type QuestionBankErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'DATABASE_ERROR';

export class QuestionBankError extends Error {
  readonly code: QuestionBankErrorCode;
  readonly status: 400 | 404 | 500;
  readonly details?: Array<{ path: string; message: string }>;

  constructor(
    code: QuestionBankErrorCode,
    message: string,
    status: 400 | 404 | 500,
    details?: Array<{ path: string; message: string }>
  ) {
    super(message);
    this.name = 'QuestionBankError';
    this.code = code;
    this.status = status;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

const QUESTION_SELECT_COLUMNS =
  'id, teacher_id, topic, tags, difficulty, item_type, prompt, public_payload, answer_payload, explanation, created_at, updated_at' as const;

type QuestionItemRow = Tables<'question_items'>;

function toValidationError(error: ZodError, fallbackMessage: string): QuestionBankError {
  const details = error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));
  const firstMessage = details[0]?.message ?? fallbackMessage;
  return new QuestionBankError('VALIDATION_ERROR', firstMessage, 400, details);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeAnswerPayloadFromDb(
  itemType: QuestionItemRow['item_type'],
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

function mapRowToQuestionBankItem(row: QuestionItemRow): QuestionBankItem {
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

  const base = {
    id: row.id,
    teacherId: row.teacher_id,
    topic: row.topic,
    tags: row.tags,
    difficulty: row.difficulty,
    prompt: row.prompt,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  switch (payload.itemType) {
    case 'mcq':
      return {
        ...base,
        itemType: 'mcq',
        publicPayload: payload.publicPayload,
        answerPayload: payload.answerPayload,
        explanation: payload.explanation ?? null,
      };
    case 'true_false':
      return {
        ...base,
        itemType: 'true_false',
        publicPayload: payload.publicPayload,
        answerPayload: payload.answerPayload,
        explanation: null,
      };
    case 'fill_blank':
      return {
        ...base,
        itemType: 'fill_blank',
        publicPayload: payload.publicPayload,
        answerPayload: payload.answerPayload,
        explanation: payload.explanation ?? null,
      };
    case 'flashcard':
      return {
        ...base,
        itemType: 'flashcard',
        publicPayload: payload.publicPayload,
        answerPayload: payload.answerPayload,
        explanation: null,
      };
  }
}

function toDbInsert(
  teacherId: string,
  input: CreateQuestionInput
): TablesInsert<'question_items'> {
  const explanation =
    input.itemType === 'true_false' || input.itemType === 'flashcard'
      ? null
      : (input.explanation ?? null);

  return {
    teacher_id: teacherId,
    topic: input.topic,
    tags: input.tags,
    difficulty: input.difficulty,
    item_type: input.itemType,
    prompt: input.prompt,
    public_payload: input.publicPayload as unknown as Json,
    answer_payload: input.answerPayload as unknown as Json,
    explanation,
  };
}

/**
 * Escapes PostgREST filter syntax characters and SQL ILIKE wildcards
 * so user search input cannot alter `.or(...)` filter structure.
 */
function sanitizeSearchTerm(raw: string): string {
  return raw
    .trim()
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_')
    .replace(/[(),]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function listQuestions(
  teacherId: string,
  rawFilter: QuestionListFilter = {}
): Promise<QuestionListResult> {
  const parsedFilter = questionListFilterSchema.safeParse(rawFilter);
  if (!parsedFilter.success) {
    throw toValidationError(parsedFilter.error, 'Bộ lọc câu hỏi không hợp lệ.');
  }

  const filter = parsedFilter.data;
  const supabase = await createSupabaseServerClient();

  let listQuery = supabase
    .from('question_items')
    .select(QUESTION_SELECT_COLUMNS)
    .eq('teacher_id', teacherId)
    .order('updated_at', { ascending: false });

  if (filter.itemType) {
    listQuery = listQuery.eq('item_type', filter.itemType);
  }
  if (filter.topic) {
    listQuery = listQuery.eq('topic', filter.topic);
  }
  if (filter.difficulty) {
    listQuery = listQuery.eq('difficulty', filter.difficulty);
  }
  if (filter.tag) {
    listQuery = listQuery.contains('tags', [filter.tag]);
  }
  if (filter.search) {
    const safeTerm = sanitizeSearchTerm(filter.search);
    if (safeTerm.length > 0) {
      listQuery = listQuery.or(
        `prompt.ilike.%${safeTerm}%,topic.ilike.%${safeTerm}%`
      );
    }
  }

  const metaQuery = supabase
    .from('question_items')
    .select('topic, item_type')
    .eq('teacher_id', teacherId);

  const [listRes, metaRes] = await Promise.all([listQuery, metaQuery]);

  if (listRes.error) {
    throw new QuestionBankError(
      'DATABASE_ERROR',
      'Không thể tải danh sách câu hỏi.',
      500
    );
  }

  if (metaRes.error) {
    throw new QuestionBankError(
      'DATABASE_ERROR',
      'Không thể tổng hợp thống kê kho câu hỏi.',
      500
    );
  }

  const items = (listRes.data ?? []).map(mapRowToQuestionBankItem);

  const topicSet = new Set<string>();
  const counts: QuestionCountsByType = {
    total: 0,
    mcq: 0,
    true_false: 0,
    fill_blank: 0,
    flashcard: 0,
  };

  for (const row of metaRes.data ?? []) {
    counts.total += 1;
    counts[row.item_type] += 1;
    const trimmedTopic = row.topic.trim();
    if (trimmedTopic.length > 0) {
      topicSet.add(trimmedTopic);
    }
  }

  const topics = Array.from(topicSet).sort((a, b) =>
    a.localeCompare(b, 'vi', { sensitivity: 'base' })
  );

  return { items, topics, counts };
}

export async function getQuestionById(
  teacherId: string,
  rawId: string
): Promise<QuestionBankItem | null> {
  const parsedId = questionIdSchema.safeParse(rawId);
  if (!parsedId.success) {
    throw toValidationError(parsedId.error, 'ID câu hỏi không hợp lệ.');
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('question_items')
    .select(QUESTION_SELECT_COLUMNS)
    .eq('id', parsedId.data)
    .eq('teacher_id', teacherId)
    .maybeSingle();

  if (error) {
    throw new QuestionBankError(
      'DATABASE_ERROR',
      'Không thể đọc chi tiết câu hỏi.',
      500
    );
  }

  if (!data) {
    return null;
  }

  return mapRowToQuestionBankItem(data);
}

export async function createQuestion(
  teacherId: string,
  rawInput: unknown
): Promise<QuestionBankItem> {
  const parsed = createQuestionSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw toValidationError(parsed.error, 'Dữ liệu câu hỏi không hợp lệ.');
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('question_items')
    .insert(toDbInsert(teacherId, parsed.data))
    .select(QUESTION_SELECT_COLUMNS)
    .single();

  if (error || !data) {
    throw new QuestionBankError(
      'DATABASE_ERROR',
      'Không thể lưu câu hỏi mới vào cơ sở dữ liệu.',
      500
    );
  }

  return mapRowToQuestionBankItem(data);
}

export async function updateQuestion(
  teacherId: string,
  rawId: string,
  rawInput: unknown
): Promise<QuestionBankItem> {
  const parsedId = questionIdSchema.safeParse(rawId);
  if (!parsedId.success) {
    throw toValidationError(parsedId.error, 'ID câu hỏi không hợp lệ.');
  }

  const parsedPatch = updateQuestionSchema.safeParse(rawInput);
  if (!parsedPatch.success) {
    throw toValidationError(
      parsedPatch.error,
      'Dữ liệu cập nhật câu hỏi không hợp lệ.'
    );
  }

  const existing = await getQuestionById(teacherId, parsedId.data);
  if (!existing) {
    throw new QuestionBankError(
      'NOT_FOUND',
      'Không tìm thấy câu hỏi cần chỉnh sửa.',
      404
    );
  }

  const patch = parsedPatch.data;
  const targetItemType = patch.itemType ?? existing.itemType;

  // If patch explicitly passed `explanation`, preserve it so true_false/flashcard rejects non-null strings.
  // If switching type into true_false/flashcard without specifying explanation, clear old explanation to null.
  let mergedExplanation: unknown;
  if (patch.explanation !== undefined) {
    mergedExplanation = patch.explanation;
  } else if (
    targetItemType === 'true_false' ||
    targetItemType === 'flashcard'
  ) {
    mergedExplanation = null;
  } else {
    mergedExplanation = existing.explanation;
  }

  const mergedCandidate = {
    topic: patch.topic ?? existing.topic,
    tags: patch.tags ?? existing.tags,
    difficulty: patch.difficulty ?? existing.difficulty,
    prompt: patch.prompt ?? existing.prompt,
    itemType: targetItemType,
    publicPayload:
      patch.publicPayload !== undefined
        ? patch.publicPayload
        : existing.publicPayload,
    answerPayload:
      patch.answerPayload !== undefined
        ? patch.answerPayload
        : existing.answerPayload,
    explanation: mergedExplanation,
  };

  const validatedMerged = createQuestionSchema.safeParse(mergedCandidate);
  if (!validatedMerged.success) {
    throw toValidationError(
      validatedMerged.error,
      'Nội dung câu hỏi sau khi cập nhật không hợp lệ.'
    );
  }

  const validated = validatedMerged.data;
  const dbRow = toDbInsert(teacherId, validated);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('question_items')
    .update({
      topic: dbRow.topic,
      tags: dbRow.tags,
      difficulty: dbRow.difficulty,
      item_type: dbRow.item_type,
      prompt: dbRow.prompt,
      public_payload: dbRow.public_payload,
      answer_payload: dbRow.answer_payload,
      explanation: dbRow.explanation,
    })
    .eq('id', parsedId.data)
    .eq('teacher_id', teacherId)
    .select(QUESTION_SELECT_COLUMNS)
    .single();

  if (error || !data) {
    throw new QuestionBankError(
      'DATABASE_ERROR',
      'Không thể cập nhật câu hỏi trong cơ sở dữ liệu.',
      500
    );
  }

  return mapRowToQuestionBankItem(data);
}

export async function deleteQuestion(
  teacherId: string,
  rawId: string
): Promise<{ deletedId: string }> {
  const parsedId = questionIdSchema.safeParse(rawId);
  if (!parsedId.success) {
    throw toValidationError(parsedId.error, 'ID câu hỏi không hợp lệ.');
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('question_items')
    .delete()
    .eq('id', parsedId.data)
    .eq('teacher_id', teacherId)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new QuestionBankError(
      'DATABASE_ERROR',
      'Không thể xóa câu hỏi khỏi cơ sở dữ liệu.',
      500
    );
  }

  if (!data) {
    throw new QuestionBankError(
      'NOT_FOUND',
      'Không tìm thấy câu hỏi để xóa.',
      404
    );
  }

  return { deletedId: data.id };
}

export async function bulkCreateQuestions(
  teacherId: string,
  rawItems: unknown
): Promise<QuestionBankItem[]> {
  const parsed = bulkCreateQuestionsSchema.safeParse(rawItems);
  if (!parsed.success) {
    throw toValidationError(
      parsed.error,
      'Danh sách câu hỏi import hàng loạt không hợp lệ.'
    );
  }

  const rows = parsed.data.map((item) => toDbInsert(teacherId, item));

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('question_items')
    .insert(rows)
    .select(QUESTION_SELECT_COLUMNS);

  if (error || !data) {
    throw new QuestionBankError(
      'DATABASE_ERROR',
      'Không thể lưu hàng loạt câu hỏi vào cơ sở dữ liệu.',
      500
    );
  }

  return data.map(mapRowToQuestionBankItem);
}
