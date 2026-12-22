import type {
  FillBlankAnswerPayload,
  FillBlankPublicPayload,
  FillBlankResult,
  FlashcardPublicPayload,
  GradableItemType,
  McqAnswerPayload,
  McqPublicPayload,
  StudentResponse,
  TrueFalseAnswerPayload,
  TrueFalsePublicPayload,
} from '@/modules/grading';
import type {
  BoxLevel,
  FlashcardDeckSummary,
  FlashcardRating,
} from '@/modules/flashcard-srs';

export type AssignmentMode =
  | 'practice'
  | 'exam'
  | 'flashcard_deck'
  | 'mixed';

export type ShowAnswerPolicy = 'immediate' | 'after_submit' | 'after_due';

export type AttemptStatus = 'in_progress' | 'submitted' | 'expired';

export type AttemptErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'ATTEMPT_NOT_FOUND'
  | 'FORBIDDEN'
  | 'ASSIGNMENT_NOT_PUBLISHED'
  | 'ASSIGNMENT_PAST_DUE'
  | 'NOT_ENROLLED'
  | 'MAX_ATTEMPTS_REACHED'
  | 'IMMEDIATE_CHECK_FORBIDDEN'
  | 'FLASHCARD_ONLY_ENDPOINT'
  | 'ATTEMPT_ALREADY_SUBMITTED'
  | 'ATTEMPT_TIME_EXPIRED'
  | 'ATTEMPT_NOT_OPEN'
  | 'DUPLICATE_ANSWER'
  | 'INVALID_ASSIGNMENT_ITEM'
  | 'DATABASE_ERROR';

export type AttemptErrorStatus = 400 | 403 | 404 | 409 | 500;

export interface AttemptErrorDetail {
  path: string;
  message: string;
}

export class AttemptError extends Error {
  public readonly code: AttemptErrorCode;
  public readonly status: AttemptErrorStatus;
  public readonly details?: AttemptErrorDetail[];

  constructor(
    code: AttemptErrorCode,
    message: string,
    status: AttemptErrorStatus,
    details?: AttemptErrorDetail[]
  ) {
    super(message);
    this.name = 'AttemptError';
    this.code = code;
    this.status = status;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export interface PublicAssignmentSummary {
  id: string;
  classId: string;
  className: string;
  subject: string;
  title: string;
  description: string;
  mode: AssignmentMode;
  timeLimitMin: number | null;
  maxAttempts: number | null;
  dueAt: string | null;
  showAnswerPolicy: ShowAnswerPolicy;
}

interface PublicSessionItemBase {
  id: string;
  assignmentId: string;
  orderIndex: number;
  points: number;
  prompt: string;
}

export interface PublicMcqSessionItem extends PublicSessionItemBase {
  itemType: 'mcq';
  publicPayload: McqPublicPayload;
}

export interface PublicTrueFalseSessionItem extends PublicSessionItemBase {
  itemType: 'true_false';
  publicPayload: TrueFalsePublicPayload;
}

export interface PublicFillBlankSessionItem extends PublicSessionItemBase {
  itemType: 'fill_blank';
  publicPayload: FillBlankPublicPayload;
}

export interface PublicFlashcardSessionItem extends PublicSessionItemBase {
  itemType: 'flashcard';
  publicPayload: FlashcardPublicPayload;
}

export type PublicGradableSessionItem =
  | PublicMcqSessionItem
  | PublicTrueFalseSessionItem
  | PublicFillBlankSessionItem;

export type PublicSessionItem =
  | PublicGradableSessionItem
  | PublicFlashcardSessionItem;

export interface AttemptRecordDTO {
  id: string;
  assignmentId: string;
  studentId: string;
  attemptNumber: number;
  status: AttemptStatus;
  startedAt: string;
  submittedAt: string | null;
  score10: number | null;
  earnedPoints: number;
  maxPoints: number;
  correctCount: number;
  totalCount: number;
  timeSpentSec: number;
}

export interface AttemptHistoryItemDTO {
  id: string;
  attemptNumber: number;
  status: AttemptStatus;
  startedAt: string;
  submittedAt: string | null;
  score10: number | null;
  earnedPoints: number;
  maxPoints: number;
  correctCount: number;
  totalCount: number;
  timeSpentSec: number;
}

export interface McqItemFeedbackDTO {
  itemId: string;
  itemType: 'mcq';
  isCorrect: boolean;
  pointsAwarded: number;
  maxPoints: number;
  correctAnswer: McqAnswerPayload;
  explanation: string | null;
}

export interface TrueFalseItemFeedbackDTO {
  itemId: string;
  itemType: 'true_false';
  isCorrect: boolean;
  pointsAwarded: number;
  maxPoints: number;
  correctAnswer: TrueFalseAnswerPayload;
  explanation: null;
}

export interface FillBlankItemFeedbackDTO {
  itemId: string;
  itemType: 'fill_blank';
  isCorrect: boolean;
  pointsAwarded: number;
  maxPoints: number;
  blankResults: FillBlankResult[];
  correctAnswer: FillBlankAnswerPayload;
  explanation: string | null;
}

export type GradedItemFeedbackDTO =
  | McqItemFeedbackDTO
  | TrueFalseItemFeedbackDTO
  | FillBlankItemFeedbackDTO;

export interface FlashcardProgressDTO {
  assignmentItemId: string;
  boxLevel: BoxLevel;
  lastRating: FlashcardRating;
  reviewCount: number;
  masteredAt: string | null;
  nextReviewAt: string;
  updatedAt: string;
  isMastered: boolean;
  isDue: boolean;
}

export interface StartSessionResponseDTO {
  sessionType: 'attempt' | 'flashcard_deck';
  attempt: AttemptRecordDTO | null;
  previousAttempts: AttemptHistoryItemDTO[];
  remainingAttempts: number | null;
  serverNow: string;
  endsAt: string | null;
  assignment: PublicAssignmentSummary;
  items: PublicSessionItem[];
  flashcardProgress: Record<string, FlashcardProgressDTO>;
  deckSummary: FlashcardDeckSummary;
}

export interface AttemptStateResponseDTO {
  attempt: AttemptRecordDTO;
  assignment: PublicAssignmentSummary;
  serverNow: string;
  endsAt: string | null;
  items: PublicSessionItem[];
  answersRevealed: boolean;
  savedResponses: Record<string, StudentResponse>;
  itemFeedback: GradedItemFeedbackDTO[] | null;
  flashcardProgress: Record<string, FlashcardProgressDTO>;
  deckSummary: FlashcardDeckSummary;
}

export interface CheckItemResponseDTO {
  itemId: string;
  itemType: GradableItemType;
  feedback: GradedItemFeedbackDTO;
}

export interface SubmitAttemptResponseDTO {
  attempt: AttemptRecordDTO;
  answersRevealed: boolean;
  savedResponses: Record<string, StudentResponse>;
  itemFeedback: GradedItemFeedbackDTO[] | null;
}

export interface FlipFlashcardResponseDTO {
  assignmentItemId: string;
  back: string;
  example: string | null;
}

export interface ReviewFlashcardResponseDTO {
  progress: FlashcardProgressDTO;
  isMastered: boolean;
  deckSummary: FlashcardDeckSummary;
}
