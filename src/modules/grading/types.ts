export const QUESTION_ITEM_TYPES = [
  'mcq',
  'true_false',
  'fill_blank',
  'flashcard',
] as const;

export type QuestionItemType = (typeof QUESTION_ITEM_TYPES)[number];

export const GRADABLE_ITEM_TYPES = ['mcq', 'true_false', 'fill_blank'] as const;

export type GradableItemType = (typeof GRADABLE_ITEM_TYPES)[number];

export type McqOptionIndex = 0 | 1 | 2 | 3;

export interface McqPublicPayload {
  options: [string, string, string, string];
}

export interface McqAnswerPayload {
  correctIndex: McqOptionIndex;
}

export type TrueFalsePublicPayload = Record<string, never>;

export interface TrueFalseAnswerPayload {
  correctValue: boolean;
}

export interface FillBlankPublicBlank {
  id: string;
  hint?: string;
}

export interface FillBlankPublicPayload {
  template: string;
  blanks: FillBlankPublicBlank[];
}

export interface FillBlankAnswerRule {
  id: string;
  accepted: string[];
  caseSensitive: boolean;
  ignoreDiacritics: boolean;
}

export interface FillBlankAnswerPayload {
  blanks: FillBlankAnswerRule[];
}

export interface FlashcardPublicPayload {
  front: string;
  hint?: string;
}

export interface FlashcardAnswerPayload {
  back: string;
  example?: string;
}

export interface McqItemPayload {
  itemType: 'mcq';
  publicPayload: McqPublicPayload;
  answerPayload: McqAnswerPayload;
  explanation?: string | null;
}

export interface TrueFalseItemPayload {
  itemType: 'true_false';
  publicPayload: TrueFalsePublicPayload;
  answerPayload: TrueFalseAnswerPayload;
  explanation?: null;
}

export interface FillBlankItemPayload {
  itemType: 'fill_blank';
  publicPayload: FillBlankPublicPayload;
  answerPayload: FillBlankAnswerPayload;
  explanation?: string | null;
}

export interface FlashcardItemPayload {
  itemType: 'flashcard';
  publicPayload: FlashcardPublicPayload;
  answerPayload: FlashcardAnswerPayload;
  explanation?: null;
}

export type QuestionItemPayload =
  | McqItemPayload
  | TrueFalseItemPayload
  | FillBlankItemPayload
  | FlashcardItemPayload;

export type GradableItemPayload =
  | McqItemPayload
  | TrueFalseItemPayload
  | FillBlankItemPayload;

export interface McqStudentResponse {
  itemType: 'mcq';
  selectedIndex: McqOptionIndex;
}

export interface TrueFalseStudentResponse {
  itemType: 'true_false';
  selectedValue: boolean;
}

export interface FillBlankStudentResponse {
  itemType: 'fill_blank';
  answers: Record<string, string>;
}

export type StudentResponse =
  | McqStudentResponse
  | TrueFalseStudentResponse
  | FillBlankStudentResponse;

export interface NormalizeFillBlankOptions {
  caseSensitive?: boolean;
  ignoreDiacritics?: boolean;
}

export type McqGradableItem = McqItemPayload & {
  id?: string;
  points: number;
};

export type TrueFalseGradableItem = TrueFalseItemPayload & {
  id?: string;
  points: number;
};

export type FillBlankGradableItem = FillBlankItemPayload & {
  id?: string;
  points: number;
};

export type GradableItem =
  | McqGradableItem
  | TrueFalseGradableItem
  | FillBlankGradableItem;

export type FlashcardGradingCandidate = FlashcardItemPayload & {
  id?: string;
  points?: number;
};

export type GradeQuestionItemInput = GradableItem | FlashcardGradingCandidate;

export type AttemptItemForGrading =
  | (McqItemPayload & { id: string; points: number })
  | (TrueFalseItemPayload & { id: string; points: number })
  | (FillBlankItemPayload & { id: string; points: number })
  | (FlashcardItemPayload & { id: string; points?: number });

export interface FillBlankResult {
  blankId: string;
  studentInput: string;
  isCorrect: boolean;
  acceptedAnswers: string[];
}

export interface GradedItemResult {
  itemId?: string;
  itemType: GradableItemType;
  isCorrect: boolean;
  pointsAwarded: number;
  maxPoints: number;
  blankResults?: FillBlankResult[];
}

export interface GradedAttemptItemResult extends GradedItemResult {
  itemId: string;
}

export interface GradedAttemptSummary {
  itemResults: GradedAttemptItemResult[];
  earnedPoints: number;
  maxPoints: number;
  correctCount: number;
  totalGradedCount: number;
  skippedFlashcardCount: number;
  score10: number;
}
