import { z } from 'zod';
import { FLASHCARD_RATINGS } from './types';

export const flashcardRatingSchema = z.enum(FLASHCARD_RATINGS);

export const boxLevelSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
]);

export const flashcardReviewInputSchema = z
  .object({
    assignmentItemId: z.string().trim().min(1, 'assignmentItemId must not be empty'),
    rating: flashcardRatingSchema,
  })
  .strict();

export const flashcardProgressRecordSchema = z
  .object({
    assignmentItemId: z.string().trim().min(1),
    boxLevel: boxLevelSchema,
    lastRating: flashcardRatingSchema,
    reviewCount: z.number().int().nonnegative(),
    masteredAt: z.date().nullable(),
    nextReviewAt: z.date(),
  })
  .strict();
