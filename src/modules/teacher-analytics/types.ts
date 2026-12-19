export type AnalyticsErrorCode =
  | 'CLASS_NOT_FOUND'
  | 'STUDENT_NOT_FOUND'
  | 'FORBIDDEN'
  | 'DATABASE_ERROR'
  | 'VALIDATION_ERROR';

export class TeacherAnalyticsError extends Error {
  readonly code: AnalyticsErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(
    code: AnalyticsErrorCode,
    message: string,
    status: number,
    details?: unknown
  ) {
    super(message);
    this.name = 'TeacherAnalyticsError';
    this.code = code;
    this.status = status;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export interface ClassAssignmentColumn {
  assignmentId: string;
  title: string;
  mode: 'practice' | 'exam' | 'flashcard_deck' | 'mixed';
  isPublished: boolean;
  dueAt: string | null;
  gradableItemCount: number;
  flashcardItemCount: number;
}

export interface StudentAssignmentCell {
  assignmentId: string;
  status: 'not_started' | 'in_progress' | 'completed';
  attemptCount: number;
  bestScore10: number | null;
  latestScore10: number | null;
  lastSubmittedAt: string | null;
  flashcardMastered: number;
  flashcardTotal: number;
  flashcardMasteryPercent: number;
}

export interface StudentMatrixRow {
  studentId: string;
  fullName: string;
  email: string;
  studentCode: string | null;
  joinedAt: string;
  completedAssignments: number;
  totalPublishedAssignments: number;
  completionPercent: number;
  averageBestScore10: number | null;
  flashcardMasteredTotal: number;
  flashcardTotal: number;
  flashcardMasteryPercent: number;
  lastActivityAt: string | null;
  cells: Record<string, StudentAssignmentCell>;
}

export interface WrongFillBlankEntry {
  normalizedText: string;
  sampleRawText: string;
  count: number;
}

export interface ItemAnalysisRow {
  assignmentItemId: string;
  assignmentId: string;
  assignmentTitle: string;
  sourceItemId: string | null;
  itemType: 'mcq' | 'true_false' | 'fill_blank';
  promptSnapshot: string;
  totalAttempts: number;
  correctCount: number;
  wrongCount: number;
  wrongRatePercent: number;
  topWrongFillBlankAnswers: WrongFillBlankEntry[];
}

export interface ClassProgressAnalytics {
  generatedAt: string;
  classInfo: {
    id: string;
    name: string;
    subject: string;
    joinCode: string;
    teacherName: string;
  };
  summary: {
    totalStudents: number;
    totalPublishedAssignments: number;
    averageClassScore10: number | null;
    averageCompletionPercent: number;
    averageFlashcardMasteryPercent: number;
    notStartedCount: number;
    belowPassingCount: number;
  };
  assignments: ClassAssignmentColumn[];
  students: StudentMatrixRow[];
  itemAnalysis: ItemAnalysisRow[];
}

export interface StudentAttemptDetail {
  attemptId: string;
  attemptNumber: number;
  status: 'in_progress' | 'submitted' | 'expired';
  startedAt: string;
  submittedAt: string | null;
  score10: number | null;
  earnedPoints: number;
  maxPoints: number;
  correctCount: number;
  totalCount: number;
  timeSpentSec: number;
}

export interface StudentAssignmentHistory {
  assignmentId: string;
  title: string;
  mode: 'practice' | 'exam' | 'flashcard_deck' | 'mixed';
  isPublished: boolean;
  dueAt: string | null;
  gradableItemCount: number;
  flashcardItemCount: number;
  status: 'not_started' | 'in_progress' | 'completed';
  attemptCount: number;
  bestScore10: number | null;
  latestScore10: number | null;
  lastSubmittedAt: string | null;
  flashcardMastered: number;
  flashcardTotal: number;
  flashcardMasteryPercent: number;
  attempts: StudentAttemptDetail[];
}

export interface StudentTopicBreakdown {
  topic: string;
  totalAnswered: number;
  correctCount: number;
  wrongCount: number;
  accuracyPercent: number;
}

export interface StudentClassDetailReport {
  generatedAt: string;
  classInfo: {
    id: string;
    name: string;
    subject: string;
    joinCode: string;
  };
  student: {
    studentId: string;
    fullName: string;
    email: string;
    studentCode: string | null;
    status: 'active' | 'removed';
    joinedAt: string;
    completedAssignments: number;
    totalPublishedAssignments: number;
    completionPercent: number;
    averageBestScore10: number | null;
    flashcardMasteredTotal: number;
    flashcardTotal: number;
    flashcardMasteryPercent: number;
    lastActivityAt: string | null;
  };
  assignmentHistory: StudentAssignmentHistory[];
  topicBreakdown: StudentTopicBreakdown[];
}

export interface AnalyticsClassInput {
  id: string;
  name: string;
  subject: string;
  joinCode: string;
  teacherName: string;
}

export interface AnalyticsMemberInput {
  studentId: string;
  status: 'active' | 'removed';
  joinedAt: string;
  fullName: string;
  email: string;
  studentCode: string | null;
}

export interface AnalyticsAssignmentInput {
  id: string;
  title: string;
  mode: 'practice' | 'exam' | 'flashcard_deck' | 'mixed';
  isPublished: boolean;
  dueAt: string | null;
  createdAt?: string;
}

export interface AnalyticsAssignmentItemInput {
  id: string;
  assignmentId: string;
  sourceItemId: string | null;
  orderIndex: number;
  itemType: 'mcq' | 'true_false' | 'fill_blank' | 'flashcard';
  promptSnapshot: string;
}

export interface AnalyticsAttemptInput {
  id: string;
  assignmentId: string;
  studentId: string;
  attemptNumber: number;
  status: 'in_progress' | 'submitted' | 'expired';
  startedAt: string;
  submittedAt: string | null;
  score10: number | null;
  earnedPoints?: number;
  maxPoints?: number;
  correctCount?: number;
  totalCount?: number;
  timeSpentSec?: number;
}

export interface AnalyticsAttemptAnswerInput {
  attemptId: string;
  assignmentItemId: string;
  responseJson: unknown;
  isCorrect: boolean;
  answeredAt?: string;
}

export interface AnalyticsFlashcardProgressInput {
  studentId: string;
  assignmentItemId: string;
  boxLevel: number;
  masteredAt?: string | null;
  updatedAt?: string | null;
}

export interface BuildClassProgressAnalyticsInput {
  classInfo: AnalyticsClassInput;
  members: readonly AnalyticsMemberInput[];
  assignments: readonly AnalyticsAssignmentInput[];
  assignmentItems: readonly AnalyticsAssignmentItemInput[];
  attempts: readonly AnalyticsAttemptInput[];
  attemptAnswers: readonly AnalyticsAttemptAnswerInput[];
  flashcardProgress: readonly AnalyticsFlashcardProgressInput[];
  generatedAt?: string;
}

export interface BuildStudentClassDetailInput {
  classInfo: {
    id: string;
    name: string;
    subject: string;
    joinCode: string;
  };
  member: AnalyticsMemberInput;
  assignments: readonly AnalyticsAssignmentInput[];
  assignmentItems: readonly AnalyticsAssignmentItemInput[];
  attempts: readonly AnalyticsAttemptInput[];
  attemptAnswers: readonly AnalyticsAttemptAnswerInput[];
  flashcardProgress: readonly AnalyticsFlashcardProgressInput[];
  topicBySourceItemId: ReadonlyMap<string, string>;
  generatedAt?: string;
}
