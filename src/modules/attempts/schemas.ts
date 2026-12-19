import { z } from 'zod';
import { studentResponseSchema } from '@/modules/grading';
import { flashcardRatingSchema } from '@/modules/flashcard-srs';

export const attemptUuidSchema = z
  .string()
  .uuid('Định danh không hợp lệ (yêu cầu UUID).');

export const startAttemptSchema = z
  .object({
    assignmentId: attemptUuidSchema,
  })
  .strict();

export const checkItemSchema = z
  .object({
    assignmentItemId: attemptUuidSchema,
    response: studentResponseSchema,
  })
  .strict();

export const submitAttemptSchema = z
  .object({
    responses: z.record(attemptUuidSchema, studentResponseSchema).default({}),
  })
  .strict();

export const flipFlashcardSchema = z
  .object({
    assignmentItemId: attemptUuidSchema,
  })
  .strict();

export const reviewFlashcardSchema = z
  .object({
    assignmentItemId: attemptUuidSchema,
    rating: flashcardRatingSchema,
  })
  .strict();

export type StartAttemptInput = z.infer<typeof startAttemptSchema>;
export type CheckItemInput = z.infer<typeof checkItemSchema>;
export type SubmitAttemptInput = z.infer<typeof submitAttemptSchema>;
export type FlipFlashcardInput = z.infer<typeof flipFlashcardSchema>;
export type ReviewFlashcardInput = z.infer<typeof reviewFlashcardSchema>;
