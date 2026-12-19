export type UserRole = 'teacher' | 'student';

export interface AuthProfile {
  id: string;
  role: UserRole;
  fullName: string;
  studentCode: string | null;
  email: string;
}

export type AuthErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'INVALID_INVITE_CODE'
  | 'PROFILE_NOT_FOUND';

export type AuthErrorStatus = 401 | 403 | 404;

export class AuthError extends Error {
  readonly code: AuthErrorCode;
  readonly status: AuthErrorStatus;

  constructor(code: AuthErrorCode, message: string, status: AuthErrorStatus) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
    this.status = status;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class RegistrationConflictError extends Error {
  readonly code = 'EMAIL_ALREADY_EXISTS' as const;
  readonly status = 409 as const;

  constructor(message: string) {
    super(message);
    this.name = 'RegistrationConflictError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
