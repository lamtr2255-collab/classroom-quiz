import { z } from 'zod';
import {
  questionItemPayloadSchema,
  questionItemTypeSchema,
  type QuestionItemPayload,
} from '@/modules/grading';
import {
  BULK_IMPORT_FORMATS,
  EXPORT_FORMATS,
  QUESTION_DIFFICULTIES,
  type CreateQuestionInput,
} from './types';

export const MAX_BULK_IMPORT_ITEMS = 200;

export const questionDifficultySchema = z.enum(QUESTION_DIFFICULTIES);
export const bulkImportFormatSchema = z.enum(BULK_IMPORT_FORMATS);
export const exportFormatSchema = z.enum(EXPORT_FORMATS);

export const questionIdSchema = z
  .string()
  .uuid('ID câu hỏi không hợp lệ (yêu cầu định dạng UUID).');

const topicSchema = z
  .string()
  .trim()
  .max(120, 'Chủ đề tối đa 120 ký tự.')
  .default('');

const tagsSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1, 'Thẻ không được để trống.')
      .max(40, 'Mỗi thẻ tối đa 40 ký tự.')
  )
  .max(20, 'Tối đa 20 thẻ cho mỗi câu hỏi.')
  .transform((tags) => Array.from(new Set(tags)))
  .default([]);

const promptSchema = z
  .string()
  .trim()
  .min(1, 'Nội dung câu hỏi không được để trống.')
  .max(4000, 'Nội dung câu hỏi tối đa 4000 ký tự.');

const rawCreateQuestionSchema = z
  .object({
    topic: topicSchema,
    tags: tagsSchema,
    difficulty: questionDifficultySchema.default('medium'),
    prompt: z
      .string()
      .trim()
      .max(4000, 'Nội dung câu hỏi tối đa 4000 ký tự.')
      .optional(),
    itemType: questionItemTypeSchema,
    publicPayload: z.unknown(),
    answerPayload: z.unknown(),
    explanation: z.unknown().optional(),
  })
  .strict();

function buildNormalizedCreateInput(
  meta: {
    topic: string;
    tags: string[];
    difficulty: 'easy' | 'medium' | 'hard';
    prompt: string;
  },
  payload: QuestionItemPayload
): CreateQuestionInput {
  switch (payload.itemType) {
    case 'mcq': {
      const normalizedExplanation =
        payload.explanation && payload.explanation.trim().length > 0
          ? payload.explanation.trim()
          : null;
      return {
        ...meta,
        itemType: 'mcq',
        publicPayload: payload.publicPayload,
        answerPayload: payload.answerPayload,
        explanation: normalizedExplanation,
      };
    }
    case 'true_false': {
      return {
        ...meta,
        itemType: 'true_false',
        publicPayload: payload.publicPayload,
        answerPayload: payload.answerPayload,
        explanation: null,
      };
    }
    case 'fill_blank': {
      const normalizedExplanation =
        payload.explanation && payload.explanation.trim().length > 0
          ? payload.explanation.trim()
          : null;
      return {
        ...meta,
        itemType: 'fill_blank',
        publicPayload: payload.publicPayload,
        answerPayload: payload.answerPayload,
        explanation: normalizedExplanation,
      };
    }
    case 'flashcard': {
      return {
        ...meta,
        itemType: 'flashcard',
        publicPayload: payload.publicPayload,
        answerPayload: payload.answerPayload,
        explanation: null,
      };
    }
  }
}

export const createQuestionSchema: z.ZodType<
  CreateQuestionInput,
  z.ZodTypeDef,
  unknown
> = rawCreateQuestionSchema.superRefine((data, ctx) => {
  // Enforce domain invariant: true_false and flashcard strictly forbid explanation
  if (
    (data.itemType === 'true_false' || data.itemType === 'flashcard') &&
    data.explanation !== undefined &&
    data.explanation !== null
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['explanation'],
      message:
        data.itemType === 'true_false'
          ? 'Câu hỏi Đúng/Sai không được phép có trường giải thích (explanation).'
          : 'Thẻ Flashcard không được phép có trường giải thích (explanation).',
    });
    return;
  }

  if (
    (data.itemType === 'mcq' || data.itemType === 'fill_blank') &&
    typeof data.explanation === 'string' &&
    data.explanation.trim().length > 4000
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['explanation'],
      message: 'Giải thích tối đa 4000 ký tự.',
    });
    return;
  }

  const payloadCandidate: Record<string, unknown> = {
    itemType: data.itemType,
    publicPayload: data.publicPayload,
    answerPayload: data.answerPayload,
  };
  if (data.explanation !== undefined) {
    payloadCandidate.explanation = data.explanation;
  }

  const payloadResult = questionItemPayloadSchema.safeParse(payloadCandidate);
  if (!payloadResult.success) {
    for (const issue of payloadResult.error.issues) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: issue.path,
        message: issue.message,
      });
    }
    return;
  }

  const resolvedPrompt =
    data.prompt && data.prompt.length > 0
      ? data.prompt
      : payloadResult.data.itemType === 'flashcard'
        ? payloadResult.data.publicPayload.front
        : '';

  if (resolvedPrompt.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['prompt'],
      message: 'Nội dung câu hỏi không được để trống.',
    });
  }
}).transform((data): CreateQuestionInput => {
  const payloadCandidate: Record<string, unknown> = {
    itemType: data.itemType,
    publicPayload: data.publicPayload,
    answerPayload: data.answerPayload,
  };
  if (data.explanation !== undefined) {
    payloadCandidate.explanation = data.explanation;
  }

  const payload = questionItemPayloadSchema.parse(payloadCandidate);
  const resolvedPrompt =
    data.prompt && data.prompt.length > 0
      ? data.prompt
      : payload.itemType === 'flashcard'
        ? payload.publicPayload.front
        : '';

  return buildNormalizedCreateInput(
    {
      topic: data.topic,
      tags: data.tags,
      difficulty: data.difficulty,
      prompt: resolvedPrompt,
    },
    payload
  );
});

export const updateQuestionSchema = z
  .object({
    topic: topicSchema.optional(),
    tags: tagsSchema.optional(),
    difficulty: questionDifficultySchema.optional(),
    prompt: promptSchema.optional(),
    itemType: questionItemTypeSchema.optional(),
    publicPayload: z.unknown().optional(),
    answerPayload: z.unknown().optional(),
    explanation: z.unknown().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Cần cung cấp ít nhất một trường dữ liệu để cập nhật.',
  });

export const questionListFilterSchema = z
  .object({
    itemType: questionItemTypeSchema.optional(),
    topic: z.string().trim().min(1).max(120).optional(),
    difficulty: questionDifficultySchema.optional(),
    tag: z.string().trim().min(1).max(40).optional(),
    search: z.string().trim().min(1).max(200).optional(),
  })
  .strict();

export const bulkImportRequestSchema = z
  .object({
    format: bulkImportFormatSchema,
    content: z
      .string()
      .min(1, 'Nội dung import không được để trống.')
      .max(2_000_000, 'Nội dung import vượt quá giới hạn 2MB.'),
    dryRun: z.boolean().default(false),
  })
  .strict();

export const bulkCreateQuestionsSchema = z
  .array(createQuestionSchema)
  .min(1, 'Danh sách câu hỏi import không được rỗng.')
  .max(
    MAX_BULK_IMPORT_ITEMS,
    `Tối đa ${MAX_BULK_IMPORT_ITEMS} câu hỏi cho mỗi lần nhập hàng loạt.`
  );
