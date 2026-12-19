import type {
  AssignmentMode,
  AttemptStatus,
  ShowAnswerPolicy,
} from '@/modules/attempts';
import type { BoxLevel, FlashcardRating } from '@/modules/flashcard-srs';
import type {
  FillBlankAnswerPayload,
  FillBlankPublicPayload,
  FillBlankResult,
  GradableItemType,
  McqAnswerPayload,
  McqPublicPayload,
  QuestionItemType,
  StudentResponse,
  TrueFalseAnswerPayload,
  TrueFalsePublicPayload,
} from '@/modules/grading';

export type StudentProgressErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'MISTAKE_NOT_FOUND'
  | 'ANSWERS_NOT_REVEALED'
  | 'DATABASE_ERROR';

export type StudentProgressErrorStatus = 400 | 403 | 404 | 500;

export interface StudentProgressErrorDetail {
  path: string;
  message: string;
}

export class StudentProgressError extends Error {
  public readonly code: StudentProgressErrorCode;
  public readonly status: StudentProgressErrorStatus;
  public readonly details?: StudentProgressErrorDetail[];

  constructor(
    code: StudentProgressErrorCode,
    message: string,
    status: StudentProgressErrorStatus,
    details?: StudentProgressErrorDetail[]
  ) {
    super(message);
    this.name = 'StudentProgressError';
    this.code = code;
    this.status = status;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/* ============================================================================
 * Pure Calculator Input Contracts
 * ========================================================================== */

export interface ProgressClassInput {
  id: string;
  name: string;
  subject: string;
}

export interface ProgressAssignmentInput {
  id: string;
  classId: string;
  className: string;
  subject: string;
  title: string;
  mode: AssignmentMode;
  dueAt: string | null;
  timeLimitMin: number | null;
  maxAttempts: number | null;
  gradableItemCount: number;
  flashcardItemCount: number;
}

export interface ProgressAttemptInput {
  id: string;
  assignmentId: string;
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

export interface ProgressAttemptAnswerInput {
  attemptId: string;
  assignmentItemId: string;
  assignmentId: string;
  itemType: QuestionItemType;
  /** Topic from question_items when source item exists; null/undefined if source item was deleted or missing. */
  sourceItemTopic?: string | null;
  /** Explicit flag indicating whether the source question_items row still exists. */
  hasSourceItem?: boolean;
  isCorrect: boolean;
  answeredAt: string;
}

export interface ProgressFlashcardItemInput {
  assignmentItemId: string;
  assignmentId: string;
}

export interface ProgressFlashcardRecordInput {
  assignmentItemId: string;
  boxLevel: BoxLevel;
  lastRating: FlashcardRating;
  reviewCount: number;
  masteredAt: string | null;
  nextReviewAt: string;
}

export interface ProgressAssignmentMetaFallback {
  id: string;
  title: string;
  className: string;
  mode: AssignmentMode;
}

export interface ComputeStudentProgressInput {
  enrolledClasses: readonly ProgressClassInput[];
  publishedAssignments: readonly ProgressAssignmentInput[];
  /** Optional metadata for assignments referenced by historical attempts (e.g. archived/unpublished). */
  historicalAssignments?: readonly ProgressAssignmentMetaFallback[];
  attempts: readonly ProgressAttemptInput[];
  attemptAnswers: readonly ProgressAttemptAnswerInput[];
  flashcardItems: readonly ProgressFlashcardItemInput[];
  flashcardProgress: readonly ProgressFlashcardRecordInput[];
  now?: Date;
}

export interface MistakeAssignmentInput {
  id: string;
  title: string;
  className: string;
  showAnswerPolicy: ShowAnswerPolicy;
  dueAt: string | null;
}

export interface MistakeAttemptInput {
  id: string;
  assignmentId: string;
  attemptNumber: number;
  status: AttemptStatus;
  startedAt: string;
  submittedAt: string | null;
}

export interface MistakeAnswerInput {
  attemptId: string;
  assignmentItemId: string;
  isCorrect: boolean;
  answeredAt: string;
}

interface MistakeItemSnapshotBase {
  assignmentItemId: string;
  assignmentId: string;
  promptSnapshot: string;
  sourceItemTopic?: string | null;
  hasSourceItem?: boolean;
}

export interface McqMistakeItemSnapshotInput extends MistakeItemSnapshotBase {
  itemType: 'mcq';
  publicPayloadSnapshot: McqPublicPayload;
}

export interface TrueFalseMistakeItemSnapshotInput
  extends MistakeItemSnapshotBase {
  itemType: 'true_false';
  publicPayloadSnapshot: TrueFalsePublicPayload;
}

export interface FillBlankMistakeItemSnapshotInput
  extends MistakeItemSnapshotBase {
  itemType: 'fill_blank';
  publicPayloadSnapshot: FillBlankPublicPayload;
}

export interface FlashcardMistakeItemSnapshotInput
  extends MistakeItemSnapshotBase {
  itemType: 'flashcard';
  publicPayloadSnapshot: Record<string, unknown>;
}

export type MistakeItemSnapshotInput =
  | McqMistakeItemSnapshotInput
  | TrueFalseMistakeItemSnapshotInput
  | FillBlankMistakeItemSnapshotInput
  | FlashcardMistakeItemSnapshotInput;

export interface ExtractStudentMistakesInput {
  assignments: readonly MistakeAssignmentInput[];
  attempts: readonly MistakeAttemptInput[];
  attemptAnswers: readonly MistakeAnswerInput[];
  items: readonly MistakeItemSnapshotInput[];
  now?: Date;
}

/* ============================================================================
 * Public DTO Contracts (Safe for API Responses & Client Components)
 * ========================================================================== */

export interface StudentProgressSummaryDTO {
  enrolledClassCount: number;
  completedAssignmentCount: number;
  totalPublishedAssignmentCount: number;
  completionPercent: number;
  averageScore10: number | null;
  totalSubmittedAttempts: number;
  flashcardMasteredCount: number;
  flashcardTotalCount: number;
  flashcardDueCount: number;
  flashcardMasteryPercent: number;
}

export interface TopicMasteryDTO {
  topic: string;
  totalAnswered: number;
  correctCount: number;
  accuracyPercent: number;
}

export interface UpcomingAssignmentDTO {
  assignmentId: string;
  classId: string;
  className: string;
  subject: string;
  title: string;
  mode: AssignmentMode;
  dueAt: string | null;
  timeLimitMin: number | null;
  isCompleted: boolean;
  hasInProgressAttempt: boolean;
  submittedAttemptCount: number;
  dueFlashcardCount: number;
  totalFlashcardCount: number;
  isOverdue: boolean;
}

export interface StudentAttemptHistoryItemDTO {
  attemptId: string;
  assignmentId: string;
  assignmentTitle: string;
  className: string;
  mode: AssignmentMode;
  attemptNumber: number;
  score10: number | null;
  correctCount: number;
  totalCount: number;
  timeSpentSec: number;
  submittedAt: string;
}

export interface StudentProgressOverviewDTO {
  summary: StudentProgressSummaryDTO;
  topicMastery: TopicMasteryDTO[];
  upcomingAssignments: UpcomingAssignmentDTO[];
  attemptHistory: StudentAttemptHistoryItemDTO[];
  generatedAt: string;
}

interface StudentMistakeItemBaseDTO {
  assignmentItemId: string;
  assignmentId: string;
  assignmentTitle: string;
  className: string;
  topic: string;
  promptSnapshot: string;
  wrongCount: number;
  lastWrongAt: string;
}

export interface McqMistakeItemDTO extends StudentMistakeItemBaseDTO {
  itemType: 'mcq';
  publicPayloadSnapshot: McqPublicPayload;
}

export interface TrueFalseMistakeItemDTO extends StudentMistakeItemBaseDTO {
  itemType: 'true_false';
  publicPayloadSnapshot: TrueFalsePublicPayload;
}

export interface FillBlankMistakeItemDTO extends StudentMistakeItemBaseDTO {
  itemType: 'fill_blank';
  publicPayloadSnapshot: FillBlankPublicPayload;
}

export type StudentMistakeItemDTO =
  | McqMistakeItemDTO
  | TrueFalseMistakeItemDTO
  | FillBlankMistakeItemDTO;

export interface StudentMistakeCountsDTO {
  mcq: number;
  true_false: number;
  fill_blank: number;
}

export interface StudentMistakeNotebookDTO {
  mistakes: StudentMistakeItemDTO[];
  totalMistakes: number;
  countsByType: StudentMistakeCountsDTO;
  generatedAt: string;
}

export interface CheckMistakePracticeRequestDTO {
  assignmentItemId: string;
  response: StudentResponse;
}

export interface McqMistakeCheckResultDTO {
  assignmentItemId: string;
  itemType: 'mcq';
  isCorrect: boolean;
  correctAnswer: McqAnswerPayload;
  explanation: string | null;
}

export interface TrueFalseMistakeCheckResultDTO {
  assignmentItemId: string;
  itemType: 'true_false';
  isCorrect: boolean;
  correctAnswer: TrueFalseAnswerPayload;
  explanation: null;
}

export interface FillBlankMistakeCheckResultDTO {
  assignmentItemId: string;
  itemType: 'fill_blank';
  isCorrect: boolean;
  blankResults: FillBlankResult[];
  correctAnswer: FillBlankAnswerPayload;
  explanation: string | null;
}

export type MistakeCheckResultDTO =
  | McqMistakeCheckResultDTO
  | TrueFalseMistakeCheckResultDTO
  | FillBlankMistakeCheckResultDTO;

export type MistakeFilterType = 'all' | GradableItemType;
