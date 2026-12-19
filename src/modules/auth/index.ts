export {
  AuthError,
  RegistrationConflictError,
  type AuthErrorCode,
  type AuthErrorStatus,
  type AuthProfile,
  type UserRole,
} from './types';

export {
  loginSchema,
  registerSchema,
  type LoginInput,
  type RegisterInput,
} from './schemas';

export { verifyTeacherInviteCode } from './invite';

export {
  exchangeOAuthCodeAndEnsureProfile,
  getCurrentProfile,
  loginUser,
  logoutUser,
  mapAuthErrorToResponse,
  registerUser,
  requireAuthenticated,
  requireStudent,
  requireTeacher,
} from './service';
