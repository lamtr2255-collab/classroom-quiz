export const CLASS_MEMBER_STATUSES = ['active', 'removed'] as const;
export type ClassMemberStatus = (typeof CLASS_MEMBER_STATUSES)[number];

export type ClassAssignmentMode =
  | 'practice'
  | 'exam'
  | 'flashcard_deck'
  | 'mixed';

export type ClassShowAnswerPolicy = 'immediate' | 'after_submit' | 'after_due';

export type ClassErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'CONFLICT'
  | 'MEMBER_REMOVED'
  | 'DATABASE_ERROR';

export type ClassErrorStatus = 400 | 403 | 404 | 409 | 500;

export class ClassError extends Error {
  readonly code: ClassErrorCode;
  readonly status: ClassErrorStatus;
  readonly details?: Array<{ path: string; message: string }>;

  constructor(
    code: ClassErrorCode,
    message: string,
    status: ClassErrorStatus,
    details?: Array<{ path: string; message: string }>
  ) {
    super(message);
    this.name = 'ClassError';
    this.code = code;
    this.status = status;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export interface ClassSummary {
  id: string;
  teacherId: string;
  name: string;
  subject: string;
  joinCode: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TeacherClassSummary extends ClassSummary {
  activeMemberCount: number;
  assignmentCount: number;
}

export interface ClassMemberItem {
  classId: string;
  studentId: string;
  status: ClassMemberStatus;
  joinedAt: string;
  fullName: string;
  studentCode: string | null;
  email: string;
}

export interface ClassAssignmentBrief {
  id: string;
  classId: string;
  title: string;
  description: string;
  mode: ClassAssignmentMode;
  timeLimitMin: number | null;
  maxAttempts: number | null;
  dueAt: string | null;
  showAnswerPolicy: ClassShowAnswerPolicy;
  isPublished: boolean;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TeacherClassDetail {
  classInfo: ClassSummary;
  joinUrl: string;
  qrSvg: string;
  qrDataUrl: string;
  members: ClassMemberItem[];
  assignments: ClassAssignmentBrief[];
}

export interface StudentEnrolledClass {
  id: string;
  name: string;
  subject: string;
  joinCode: string;
  isArchived: boolean;
  joinedAt: string;
  assignments: ClassAssignmentBrief[];
}

export interface JoinClassResult {
  classInfo: ClassSummary;
  alreadyMember: boolean;
  joinedAt: string;
}

export interface CreateClassInput {
  name: string;
  subject?: string;
}

export interface UpdateClassInput {
  name?: string;
  subject?: string;
  isArchived?: boolean;
}

export interface JoinClassInput {
  joinCode: string;
}

export interface UpdateClassMemberStatusInput {
  status: ClassMemberStatus;
}
