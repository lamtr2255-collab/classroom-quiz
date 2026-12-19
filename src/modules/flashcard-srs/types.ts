export const FLASHCARD_RATINGS = ['again', 'hard', 'mastered'] as const;

export type FlashcardRating = (typeof FLASHCARD_RATINGS)[number];

export const SRS_BOX_LEVELS = [1, 2, 3, 4, 5] as const;

export type BoxLevel = (typeof SRS_BOX_LEVELS)[number];

export interface FlashcardProgressRecord {
  assignmentItemId: string;
  boxLevel: BoxLevel;
  lastRating: FlashcardRating;
  reviewCount: number;
  masteredAt: Date | null;
  nextReviewAt: Date;
}

export interface FlashcardStateTransition {
  boxLevel: BoxLevel;
  lastRating: FlashcardRating;
  reviewCount: number;
  masteredAt: Date | null;
  nextReviewAt: Date;
}

export interface FlashcardReviewInput {
  assignmentItemId: string;
  rating: FlashcardRating;
}

export interface FlashcardDeckSummary {
  totalCards: number;
  seenCards: number;
  unseenCards: number;
  masteredCards: number;
  dueCards: number;
  masteryPercent: number;
}
