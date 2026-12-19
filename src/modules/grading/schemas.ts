import { z } from 'zod';
import {
  GRADABLE_ITEM_TYPES,
  QUESTION_ITEM_TYPES,
  type FillBlankAnswerPayload,
  type FillBlankPublicPayload,
} from './types';

const nonEmptyTrimmedString = z.string().trim().min(1);
const BLANK_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const BLANK_PLACEHOLDER_REGEX = /\{\{([^{}]+)\}\}/g;
const EMPTY_PLACEHOLDER_REGEX = /\{\{\s*\}\}/;

export const questionItemTypeSchema = z.enum(QUESTION_ITEM_TYPES);
export const gradableItemTypeSchema = z.enum(GRADABLE_ITEM_TYPES);

export const mcqOptionIndexSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
]);

export const mcqPublicPayloadSchema = z
  .object({
    options: z.tuple([
      nonEmptyTrimmedString,
      nonEmptyTrimmedString,
      nonEmptyTrimmedString,
      nonEmptyTrimmedString,
    ]),
  })
  .strict();

export const mcqAnswerPayloadSchema = z
  .object({
    correctIndex: mcqOptionIndexSchema,
  })
  .strict();

export const trueFalsePublicPayloadSchema = z.record(z.string(), z.never());

export const trueFalseAnswerPayloadSchema = z
  .object({
    correctValue: z.boolean(),
  })
  .strict();

export const blankIdSchema = z
  .string()
  .min(1, 'Blank id must not be empty')
  .regex(
    BLANK_ID_PATTERN,
    'Blank id may only contain ASCII letters, digits, underscores, and hyphens'
  );

export const fillBlankPublicBlankSchema = z
  .object({
    id: blankIdSchema,
    hint: nonEmptyTrimmedString.optional(),
  })
  .strict();

export const fillBlankPublicPayloadSchema = z
  .object({
    template: nonEmptyTrimmedString,
    blanks: z.array(fillBlankPublicBlankSchema).min(1),
  })
  .strict();

export const fillBlankAnswerRuleSchema = z
  .object({
    id: blankIdSchema,
    accepted: z.array(nonEmptyTrimmedString).min(1),
    caseSensitive: z.boolean(),
    ignoreDiacritics: z.boolean(),
  })
  .strict();

export const fillBlankAnswerPayloadSchema = z
  .object({
    blanks: z.array(fillBlankAnswerRuleSchema).min(1),
  })
  .strict();

export const flashcardPublicPayloadSchema = z
  .object({
    front: nonEmptyTrimmedString,
    hint: nonEmptyTrimmedString.optional(),
  })
  .strict();

export const flashcardAnswerPayloadSchema = z
  .object({
    back: nonEmptyTrimmedString,
    example: nonEmptyTrimmedString.optional(),
  })
  .strict();

/**
 * Extracts all `{{...}}` placeholder tokens in appearance order, preserving duplicates
 * so schema validation can enforce strict 1-to-1 matching between template and blank definitions.
 */
export function extractBlankIdsFromTemplate(template: string): string[] {
  const ids: string[] = [];
  for (const match of template.matchAll(BLANK_PLACEHOLDER_REGEX)) {
    const id = match[1];
    if (id !== undefined) {
      ids.push(id);
    }
  }
  return ids;
}

function findDuplicates(values: string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) {
      duplicates.add(value);
    } else {
      seen.add(value);
    }
  }
  return [...duplicates];
}

function validateFillBlankConsistency(
  data: {
    publicPayload: FillBlankPublicPayload;
    answerPayload: FillBlankAnswerPayload;
  },
  ctx: z.RefinementCtx
): void {
  const { template, blanks: publicBlanks } = data.publicPayload;
  const { blanks: answerBlanks } = data.answerPayload;

  if (EMPTY_PLACEHOLDER_REGEX.test(template)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['publicPayload', 'template'],
      message: 'Template contains an empty {{}} placeholder',
    });
  }

  const templateIds = extractBlankIdsFromTemplate(template);
  const publicIds = publicBlanks.map((blank) => blank.id);
  const answerIds = answerBlanks.map((blank) => blank.id);

  if (templateIds.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['publicPayload', 'template'],
      message: 'Template must contain at least one {{blank_id}} placeholder',
    });
  }

  for (const id of templateIds) {
    if (!BLANK_ID_PATTERN.test(id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['publicPayload', 'template'],
        message: `Invalid placeholder "{{${id}}}" in template`,
      });
    }
  }

  const duplicateTemplateIds = findDuplicates(templateIds);
  if (duplicateTemplateIds.length > 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['publicPayload', 'template'],
      message: `Duplicate blank placeholders in template: ${duplicateTemplateIds.join(', ')}`,
    });
  }

  const duplicatePublicIds = findDuplicates(publicIds);
  if (duplicatePublicIds.length > 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['publicPayload', 'blanks'],
      message: `Duplicate blank ids in publicPayload.blanks: ${duplicatePublicIds.join(', ')}`,
    });
  }

  const duplicateAnswerIds = findDuplicates(answerIds);
  if (duplicateAnswerIds.length > 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['answerPayload', 'blanks'],
      message: `Duplicate blank ids in answerPayload.blanks: ${duplicateAnswerIds.join(', ')}`,
    });
  }

  const templateIdSet = new Set(templateIds);
  const publicIdSet = new Set(publicIds);
  const answerIdSet = new Set(answerIds);

  const missingInPublicFromTemplate = templateIds.filter((id) => !publicIdSet.has(id));
  if (missingInPublicFromTemplate.length > 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['publicPayload', 'blanks'],
      message: `Template placeholders missing from publicPayload.blanks: ${missingInPublicFromTemplate.join(', ')}`,
    });
  }

  const missingInTemplateFromPublic = publicIds.filter((id) => !templateIdSet.has(id));
  if (missingInTemplateFromPublic.length > 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['publicPayload', 'template'],
      message: `publicPayload.blanks ids missing from template: ${missingInTemplateFromPublic.join(', ')}`,
    });
  }

  const missingInAnswerFromPublic = publicIds.filter((id) => !answerIdSet.has(id));
  if (missingInAnswerFromPublic.length > 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['answerPayload', 'blanks'],
      message: `Blank ids missing from answerPayload.blanks: ${missingInAnswerFromPublic.join(', ')}`,
    });
  }

  const extraInAnswer = answerIds.filter(
    (id) => !publicIdSet.has(id) || !templateIdSet.has(id)
  );
  if (extraInAnswer.length > 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['answerPayload', 'blanks'],
      message: `answerPayload.blanks contains unknown blank ids: ${extraInAnswer.join(', ')}`,
    });
  }
}

const optionalExplanationSchema = z.string().trim().nullable().optional();

// Forbidden explanation: only null or undefined are accepted; any string is rejected.
const forbiddenExplanationSchema = z.null().optional();

const mcqItemPayloadBaseSchema = z
  .object({
    itemType: z.literal('mcq'),
    publicPayload: mcqPublicPayloadSchema,
    answerPayload: mcqAnswerPayloadSchema,
    explanation: optionalExplanationSchema,
  })
  .strict();

const trueFalseItemPayloadBaseSchema = z
  .object({
    itemType: z.literal('true_false'),
    publicPayload: trueFalsePublicPayloadSchema,
    answerPayload: trueFalseAnswerPayloadSchema,
    explanation: forbiddenExplanationSchema,
  })
  .strict();

const fillBlankItemPayloadBaseSchema = z
  .object({
    itemType: z.literal('fill_blank'),
    publicPayload: fillBlankPublicPayloadSchema,
    answerPayload: fillBlankAnswerPayloadSchema,
    explanation: optionalExplanationSchema,
  })
  .strict();

const flashcardItemPayloadBaseSchema = z
  .object({
    itemType: z.literal('flashcard'),
    publicPayload: flashcardPublicPayloadSchema,
    answerPayload: flashcardAnswerPayloadSchema,
    explanation: forbiddenExplanationSchema,
  })
  .strict();

export const mcqItemPayloadSchema = mcqItemPayloadBaseSchema;
export const trueFalseItemPayloadSchema = trueFalseItemPayloadBaseSchema;
export const fillBlankItemPayloadSchema = fillBlankItemPayloadBaseSchema.superRefine(
  validateFillBlankConsistency
);
export const flashcardItemPayloadSchema = flashcardItemPayloadBaseSchema;

export const questionItemPayloadSchema = z
  .discriminatedUnion('itemType', [
    mcqItemPayloadBaseSchema,
    trueFalseItemPayloadBaseSchema,
    fillBlankItemPayloadBaseSchema,
    flashcardItemPayloadBaseSchema,
  ])
  .superRefine((data, ctx) => {
    if (data.itemType === 'fill_blank') {
      validateFillBlankConsistency(data, ctx);
    }
  });

const gradingMetaShape = {
  id: nonEmptyTrimmedString.optional(),
  points: z.number().finite().positive().default(1),
};

export const gradableItemSchema = z
  .discriminatedUnion('itemType', [
    mcqItemPayloadBaseSchema.extend(gradingMetaShape).strict(),
    trueFalseItemPayloadBaseSchema.extend(gradingMetaShape).strict(),
    fillBlankItemPayloadBaseSchema.extend(gradingMetaShape).strict(),
  ])
  .superRefine((data, ctx) => {
    if (data.itemType === 'fill_blank') {
      validateFillBlankConsistency(data, ctx);
    }
  });

export const mcqStudentResponseSchema = z
  .object({
    itemType: z.literal('mcq'),
    selectedIndex: mcqOptionIndexSchema,
  })
  .strict();

export const trueFalseStudentResponseSchema = z
  .object({
    itemType: z.literal('true_false'),
    selectedValue: z.boolean(),
  })
  .strict();

export const fillBlankStudentResponseSchema = z
  .object({
    itemType: z.literal('fill_blank'),
    answers: z.record(z.string().min(1), z.string()),
  })
  .strict();

export const studentResponseSchema = z.discriminatedUnion('itemType', [
  mcqStudentResponseSchema,
  trueFalseStudentResponseSchema,
  fillBlankStudentResponseSchema,
]);
