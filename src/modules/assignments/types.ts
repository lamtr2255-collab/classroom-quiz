import type {
  FillBlankAnswerPayload,
  FillBlankPublicPayload,
  FlashcardAnswerPayload,
  FlashcardPublicPayload,
  McqAnswerPayload,
  McqPublicPayload,
  TrueFalseAnswerPayload,
  TrueFalsePublicPayload,
} from '@/modules/grading';

export const ASSIGNMENT_MODES = [
  'practice',
  'exam',
  'flashcard_deck',
  'mixed',
] as const;
export type AssignmentMode = (typeof ASSIGNMENT_MODES)[number];

export const SHOW_ANSWER_POLICIES = [
  'immediate',
  'after_submit',
  'after_due',
] as const;
export type ShowAnswerPolicy = (typeof SHOW_ANSWER_POLICIES)[number];

export type AssignmentErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'EXAM_FORBIDS_FLASHCARD'
  | 'FLASHCARD_DECK_ONLY_FLASHCARDS'
  | 'CONFLICT'
  | 'DATABASE_ERROR';

export type AssignmentErrorStatus = 400 | 403 | 404 | 409 | 500;

export class AssignmentError extends Error {
  readonly code: AssignmentErrorCode;
  readonly status: AssignmentErrorStatus;
  readonly details?: Array<{ path: string; message: string }>;

  constructor(
    code: AssignmentErrorCode,
    message: string,
    status: AssignmentErrorStatus,
    details?: Array<{ path: string; message: string }>
  ) {
    super(message);
    this.name = 'AssignmentError';
    this.code = code;
    this.status = status;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export interface AssignmentSummary {
  id: string;
  classId: string;
  teacherId: string;
  title: string;
  description: string;
  mode: AssignmentMode;
  timeLimitMin: number | null;
  maxAttempts: number | null;
  dueAt: string | null;
  showAnswerPolicy: ShowAnswerPolicy;
  isPublished: boolean;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AssignmentItemSnapshotBase {
  id: string;
  assignmentId: string;
  sourceItemId: string | null;
  orderIndex: number;
  points: number;
  promptSnapshot: string;
  createdAt: string;
}

export interface McqAssignmentItemSnapshot extends AssignmentItemSnapshotBase {
  itemType: 'mcq';
  publicPayloadSnapshot: McqPublicPayload;
  answerPayloadSnapshot: McqAnswerPayload;
  explanationSnapshot: string | null;
}

export interface TrueFalseAssignmentItemSnapshot
  extends AssignmentItemSnapshotBase {
  itemType: 'true_false';
  publicPayloadSnapshot: TrueFalsePublicPayload;
  answerPayloadSnapshot: TrueFalseAnswerPayload;
  explanationSnapshot: null;
}

export interface FillBlankAssignmentItemSnapshot
  extends AssignmentItemSnapshotBase {
  itemType: 'fill_blank';
  publicPayloadSnapshot: FillBlankPublicPayload;
  answerPayloadSnapshot: FillBlankAnswerPayload;
  explanationSnapshot: string | null;
}

export interface FlashcardAssignmentItemSnapshot
  extends AssignmentItemSnapshotBase {
  itemType: 'flashcard';
  points: 0;
  publicPayloadSnapshot: FlashcardPublicPayload;
  answerPayloadSnapshot: FlashcardAnswerPayload;
  explanationSnapshot: null;
}

export type AssignmentItemSnapshot =
  | McqAssignmentItemSnapshot
  | TrueFalseAssignmentItemSnapshot
  | FillBlankAssignmentItemSnapshot
  | FlashcardAssignmentItemSnapshot;

export interface BuiltMcqAssignmentItemSnapshot {
  sourceItemId: string | null;
  orderIndex: number;
  points: number;
  itemType: 'mcq';
  promptSnapshot: string;
  publicPayloadSnapshot: McqPublicPayload;
  answerPayloadSnapshot: McqAnswerPayload;
  explanationSnapshot: string | null;
}

export interface BuiltTrueFalseAssignmentItemSnapshot {
  sourceItemId: string | null;
  orderIndex: number;
  points: number;
  itemType: 'true_false';
  promptSnapshot: string;
  publicPayloadSnapshot: TrueFalsePublicPayload;
  answerPayloadSnapshot: TrueFalseAnswerPayload;
  explanationSnapshot: null;
}

export interface BuiltFillBlankAssignmentItemSnapshot {
  sourceItemId: string | null;
  orderIndex: number;
  points: number;
  itemType: 'fill_blank';
  promptSnapshot: string;
  publicPayloadSnapshot: FillBlankPublicPayload;
  answerPayloadSnapshot: FillBlankAnswerPayload;
  explanationSnapshot: string | null;
}

export interface BuiltFlashcardAssignmentItemSnapshot {
  sourceItemId: string | null;
  orderIndex: number;
  points: 0;
  itemType: 'flashcard';
  promptSnapshot: string;
  publicPayloadSnapshot: FlashcardPublicPayload;
  answerPayloadSnapshot: FlashcardAnswerPayload;
  explanationSnapshot: null;
}

export type BuiltAssignmentItemSnapshot =
  | BuiltMcqAssignmentItemSnapshot
  | BuiltTrueFalseAssignmentItemSnapshot
  | BuiltFillBlankAssignmentItemSnapshot
  | BuiltFlashcardAssignmentItemSnapshot;

export type SnapshotSourceQuestion =
  | {
      id?: string | null;
      itemType: 'mcq';
      prompt: string;
      publicPayload: McqPublicPayload;
      answerPayload: McqAnswerPayload;
      explanation?: string | null;
    }
  | {
      id?: string | null;
      itemType: 'true_false';
      prompt: string;
      publicPayload: TrueFalsePublicPayload;
      answerPayload: TrueFalseAnswerPayload;
      explanation?: string | null;
    }
  | {
      id?: string | null;
      itemType: 'fill_blank';
      prompt: string;
      publicPayload: FillBlankPublicPayload;
      answerPayload: FillBlankAnswerPayload;
      explanation?: string | null;
    }
  | {
      id?: string | null;
      itemType: 'flashcard';
      prompt: string;
      publicPayload: FlashcardPublicPayload;
      answerPayload: FlashcardAnswerPayload;
      explanation?: string | null;
    };

export interface StudentAssignmentPublicItemBase {
  id: string;
  assignmentId: string;
  orderIndex: number;
  points: number;
  promptSnapshot: string;
}

export interface StudentMcqPublicItem extends StudentAssignmentPublicItemBase {
  itemType: 'mcq';
  publicPayloadSnapshot: McqPublicPayload;
}

export interface StudentTrueFalsePublicItem
  extends StudentAssignmentPublicItemBase {
  itemType: 'true_false';
  publicPayloadSnapshot: TrueFalsePublicPayload;
}

export interface StudentFillBlankPublicItem
  extends StudentAssignmentPublicItemBase {
  itemType: 'fill_blank';
  publicPayloadSnapshot: FillBlankPublicPayload;
}

export interface StudentFlashcardPublicItem
  extends StudentAssignmentPublicItemBase {
  itemType: 'flashcard';
  publicPayloadSnapshot: FlashcardPublicPayload;
}

export type StudentAssignmentPublicItem =
  | StudentMcqPublicItem
  | StudentTrueFalsePublicItem
  | StudentFillBlankPublicItem
  | StudentFlashcardPublicItem;

export interface TeacherAssignmentDetail {
  assignment: AssignmentSummary;
  className: string;
  classSubject: string;
  items: AssignmentItemSnapshot[];
}

export interface StudentAssignmentDetail {
  assignment: Omit<AssignmentSummary, 'teacherId'>;
  className: string;
  classSubject: string;
  items: StudentAssignmentPublicItem[];
}

export interface CreateAssignmentInput {
  classId: string;
  title: string;
  description?: string;
  mode?: AssignmentMode;
  timeLimitMin?: number | null;
  maxAttempts?: number | null;
  dueAt?: string | null;
  showAnswerPolicy?: ShowAnswerPolicy;
  isPublished?: boolean;
}

export interface UpdateAssignmentInput {
  title?: string;
  description?: string;
  mode?: AssignmentMode;
  timeLimitMin?: number | null;
  maxAttempts?: number | null;
  dueAt?: string | null;
  showAnswerPolicy?: ShowAnswerPolicy;
  isPublished?: boolean;
}

export interface AttachAssignmentItemInput {
  questionItemId: string;
  points?: number;
}

export interface ReorderAssignmentItemUpdate {
  id: string;
  orderIndex: number;
  points: number;
}
