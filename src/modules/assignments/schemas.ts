import { z } from 'zod';
import { questionItemPayloadSchema } from '@/modules/grading';
import {
  ASSIGNMENT_MODES,
  AssignmentError,
  SHOW_ANSWER_POLICIES,
  type AssignmentMode,
  type BuiltAssignmentItemSnapshot,
  type SnapshotSourceQuestion,
} from './types';

export const assignmentIdSchema = z.string().uuid('ID bài giao không hợp lệ.');

export const assignmentClassIdSchema = z
  .string()
  .uuid('ID lớp học không hợp lệ.');

export const assignmentItemIdSchema = z
  .string()
  .uuid('ID câu hỏi trong bài giao không hợp lệ.');

export const assignmentModeSchema = z.enum(ASSIGNMENT_MODES, {
  errorMap: () => ({ message: 'Chế độ bài giao không hợp lệ.' }),
});

export const showAnswerPolicySchema = z.enum(SHOW_ANSWER_POLICIES, {
  errorMap: () => ({ message: 'Chính sách hiển thị đáp án không hợp lệ.' }),
});

const dueAtSchema = z
  .union([z.string(), z.null()])
  .transform((value, ctx) => {
    if (value === null) return null;
    const trimmed = value.trim();
    if (trimmed.length === 0) return null;
    const parsedMs = Date.parse(trimmed);
    if (Number.isNaN(parsedMs)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Hạn nộp bài phải là mốc thời gian ISO hợp lệ.',
      });
      return z.NEVER;
    }
    return new Date(parsedMs).toISOString();
  });

const timeLimitMinSchema = z
  .number()
  .int('Thời gian giới hạn phải là số nguyên (phút).')
  .min(1, 'Thời gian giới hạn phải lớn hơn 0 phút.')
  .max(1440, 'Thời gian giới hạn tối đa là 1440 phút.')
  .nullable();

const maxAttemptsSchema = z
  .number()
  .int('Số lượt làm tối đa phải là số nguyên.')
  .min(1, 'Số lượt làm tối đa phải lớn hơn 0.')
  .max(100, 'Số lượt làm tối đa không vượt quá 100.')
  .nullable();

const itemPointsSchema = z
  .number()
  .finite('Điểm câu hỏi phải là số hợp lệ.')
  .min(0, 'Điểm câu hỏi không được âm.')
  .max(1000, 'Điểm mỗi câu không vượt quá 1000.');

export const createAssignmentSchema = z
  .object({
    classId: assignmentClassIdSchema,
    title: z
      .string()
      .trim()
      .min(2, 'Tiêu đề bài giao phải có ít nhất 2 ký tự.')
      .max(200, 'Tiêu đề bài giao tối đa 200 ký tự.'),
    description: z
      .string()
      .trim()
      .max(2000, 'Mô tả bài giao tối đa 2000 ký tự.')
      .optional()
      .default(''),
    mode: assignmentModeSchema.optional().default('practice'),
    timeLimitMin: timeLimitMinSchema.optional().default(null),
    maxAttempts: maxAttemptsSchema.optional().default(null),
    dueAt: dueAtSchema.optional().default(null),
    showAnswerPolicy: showAnswerPolicySchema.optional().default('after_submit'),
    isPublished: z.boolean().optional().default(false),
  })
  .strict();

export const updateAssignmentSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Tiêu đề bài giao phải có ít nhất 2 ký tự.')
      .max(200, 'Tiêu đề bài giao tối đa 200 ký tự.')
      .optional(),
    description: z
      .string()
      .trim()
      .max(2000, 'Mô tả bài giao tối đa 2000 ký tự.')
      .optional(),
    mode: assignmentModeSchema.optional(),
    timeLimitMin: timeLimitMinSchema.optional(),
    maxAttempts: maxAttemptsSchema.optional(),
    dueAt: dueAtSchema.optional(),
    showAnswerPolicy: showAnswerPolicySchema.optional(),
    isPublished: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Cần ít nhất một trường để cập nhật bài giao.',
  });

export const attachAssignmentItemEntrySchema = z
  .object({
    questionItemId: z.string().uuid('ID câu hỏi trong kho không hợp lệ.'),
    points: itemPointsSchema.optional(),
  })
  .strict();

export const attachAssignmentItemsSchema = z
  .object({
    items: z
      .array(attachAssignmentItemEntrySchema)
      .min(1, 'Cần chọn ít nhất 1 câu hỏi để gắn vào bài giao.')
      .max(200, 'Mỗi lần chỉ gắn tối đa 200 câu hỏi.'),
  })
  .strict();

export const reorderAssignmentItemUpdateSchema = z
  .object({
    id: assignmentItemIdSchema,
    orderIndex: z
      .number()
      .int('Thứ tự câu hỏi phải là số nguyên.')
      .min(0, 'Thứ tự câu hỏi không được âm.'),
    points: itemPointsSchema,
  })
  .strict();

export const reorderAssignmentItemsSchema = z
  .object({
    updates: z
      .array(reorderAssignmentItemUpdateSchema)
      .min(1, 'Danh sách cập nhật thứ tự và điểm không được để trống.'),
  })
  .strict()
  .superRefine((data, ctx) => {
    const seenIds = new Set<string>();
    const seenOrders = new Set<number>();

    data.updates.forEach((entry, index) => {
      if (seenIds.has(entry.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['updates', index, 'id'],
          message: 'Danh sách cập nhật chứa ID câu hỏi bị trùng lặp.',
        });
      } else {
        seenIds.add(entry.id);
      }

      if (seenOrders.has(entry.orderIndex)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['updates', index, 'orderIndex'],
          message: `Thứ tự câu hỏi (${entry.orderIndex}) bị trùng lặp.`,
        });
      } else {
        seenOrders.add(entry.orderIndex);
      }
    });
  });

export const removeAssignmentItemSchema = z
  .object({
    assignmentItemId: assignmentItemIdSchema,
  })
  .strict();

function roundPoints(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Pure domain helper that constructs an immutable snapshot of a source QuestionBankItem
 * for attachment into an assignment.
 *
 * Enforces all domain invariants from agent.md Section 2:
 * - `exam` mode strictly forbids `flashcard` items (`EXAM_FORBIDS_FLASHCARD`, 400).
 * - `flashcard_deck` mode strictly forbids non-flashcard items (`FLASHCARD_DECK_ONLY_FLASHCARDS`, 400).
 * - `flashcard` items ALWAYS force `points = 0` and `explanationSnapshot = null`.
 * - `true_false` items ALWAYS force `explanationSnapshot = null`.
 * - Deep-clones `publicPayload` and `answerPayload` so subsequent edits to the source
 *   question never mutate the snapshot.
 */
export function buildAssignmentItemSnapshot(
  sourceQuestion: SnapshotSourceQuestion,
  orderIndex: number,
  points: number | undefined,
  assignmentMode: AssignmentMode
): BuiltAssignmentItemSnapshot {
  if (!Number.isInteger(orderIndex) || orderIndex < 0) {
    throw new AssignmentError(
      'VALIDATION_ERROR',
      'Thứ tự câu hỏi (orderIndex) phải là số nguyên không âm.',
      400
    );
  }

  if (assignmentMode === 'exam' && sourceQuestion.itemType === 'flashcard') {
    throw new AssignmentError(
      'EXAM_FORBIDS_FLASHCARD',
      'Chế độ Đề kiểm tra (exam) không được phép chứa thẻ Flashcard.',
      400
    );
  }

  if (
    assignmentMode === 'flashcard_deck' &&
    sourceQuestion.itemType !== 'flashcard'
  ) {
    throw new AssignmentError(
      'FLASHCARD_DECK_ONLY_FLASHCARDS',
      'Bộ thẻ ghi nhớ (flashcard_deck) chỉ được phép chứa thẻ Flashcard.',
      400
    );
  }

  const promptSnapshot = sourceQuestion.prompt.trim();
  if (promptSnapshot.length === 0) {
    throw new AssignmentError(
      'VALIDATION_ERROR',
      'Nội dung câu hỏi gốc không được để trống khi chụp snapshot.',
      400
    );
  }

  const rawExplanation =
    sourceQuestion.itemType === 'true_false' ||
    sourceQuestion.itemType === 'flashcard'
      ? null
      : typeof sourceQuestion.explanation === 'string' &&
          sourceQuestion.explanation.trim().length > 0
        ? sourceQuestion.explanation.trim()
        : null;

  const clonedPublic = structuredClone(sourceQuestion.publicPayload);
  const clonedAnswer = structuredClone(sourceQuestion.answerPayload);

  const parsedPayload = questionItemPayloadSchema.safeParse({
    itemType: sourceQuestion.itemType,
    publicPayload: clonedPublic,
    answerPayload: clonedAnswer,
    explanation: rawExplanation,
  });

  if (!parsedPayload.success) {
    const details = parsedPayload.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    throw new AssignmentError(
      'VALIDATION_ERROR',
      details[0]?.message ?? 'Payload câu hỏi gốc không hợp lệ để chụp snapshot.',
      400,
      details
    );
  }

  const sourceItemId = sourceQuestion.id ?? null;

  if (parsedPayload.data.itemType === 'flashcard') {
    return {
      sourceItemId,
      orderIndex,
      points: 0,
      itemType: 'flashcard',
      promptSnapshot,
      publicPayloadSnapshot: structuredClone(parsedPayload.data.publicPayload),
      answerPayloadSnapshot: structuredClone(parsedPayload.data.answerPayload),
      explanationSnapshot: null,
    };
  }

  const numericPoints = points === undefined ? 1 : points;
  const parsedPoints = itemPointsSchema.safeParse(numericPoints);
  if (!parsedPoints.success) {
    throw new AssignmentError(
      'VALIDATION_ERROR',
      parsedPoints.error.issues[0]?.message ?? 'Điểm câu hỏi không hợp lệ.',
      400
    );
  }
  const resolvedPoints = roundPoints(parsedPoints.data);

  switch (parsedPayload.data.itemType) {
    case 'mcq':
      return {
        sourceItemId,
        orderIndex,
        points: resolvedPoints,
        itemType: 'mcq',
        promptSnapshot,
        publicPayloadSnapshot: structuredClone(parsedPayload.data.publicPayload),
        answerPayloadSnapshot: structuredClone(parsedPayload.data.answerPayload),
        explanationSnapshot: parsedPayload.data.explanation ?? null,
      };
    case 'true_false':
      return {
        sourceItemId,
        orderIndex,
        points: resolvedPoints,
        itemType: 'true_false',
        promptSnapshot,
        publicPayloadSnapshot: structuredClone(parsedPayload.data.publicPayload),
        answerPayloadSnapshot: structuredClone(parsedPayload.data.answerPayload),
        explanationSnapshot: null,
      };
    case 'fill_blank':
      return {
        sourceItemId,
        orderIndex,
        points: resolvedPoints,
        itemType: 'fill_blank',
        promptSnapshot,
        publicPayloadSnapshot: structuredClone(parsedPayload.data.publicPayload),
        answerPayloadSnapshot: structuredClone(parsedPayload.data.answerPayload),
        explanationSnapshot: parsedPayload.data.explanation ?? null,
      };
  }
}
