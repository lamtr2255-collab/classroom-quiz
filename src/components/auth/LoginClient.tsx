'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  BookOpenCheck,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import type { AuthProfile, UserRole } from '@/modules/auth';

interface LoginClientProps {
  supabaseConfigured: boolean;
  initialError?: string | null;
  nextPath?: string | null;
}

type AuthTab = 'login' | 'register';

function mapInitialErrorMessage(code: string | null | undefined): string | null {
  switch (code) {
    case 'env_missing':
      return 'Hệ thống chưa cấu hình biến môi trường Supabase. Vui lòng kiểm tra file .env.local trước khi đăng nhập.';
    case 'oauth_failed':
      return 'Đăng nhập bằng Google chưa hoàn tất hoặc đã bị hủy. Vui lòng thử lại.';
    case 'profile_missing':
      return 'Tài khoản chưa có hồ sơ vai trò hợp lệ. Vui lòng đăng ký lại hoặc liên hệ quản trị viên.';
    default:
      return null;
  }
}

function resolvePostAuthDestination(
  role: UserRole,
  nextPath: string | null | undefined
): string {
  const defaultRoute = role === 'teacher' ? '/teacher' : '/student';
  if (!nextPath || !nextPath.startsWith('/') || nextPath.startsWith('//')) {
    return defaultRoute;
  }

  const allowedPrefix = role === 'teacher' ? '/teacher' : '/student';
  if (nextPath === allowedPrefix || nextPath.startsWith(`${allowedPrefix}/`)) {
    return nextPath;
  }

  return defaultRoute;
}

export function LoginClient({
  supabaseConfigured,
  initialError,
  nextPath,
}: LoginClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<AuthTab>('login');
  const [role, setRole] = useState<UserRole>('student');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [studentCode, setStudentCode] = useState('');
  const [inviteCode, setInviteCode] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [showInviteCode, setShowInviteCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    mapInitialErrorMessage(initialError)
  );

  const handleTabSwitch = (tab: AuthTab) => {
    setActiveTab(tab);
    setErrorMessage(null);
  };

  const handleRoleSwitch = (nextRole: UserRole) => {
    setRole(nextRole);
    setErrorMessage(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    if (!supabaseConfigured) {
      setErrorMessage(
        'Chưa cấu hình biến môi trường Supabase nên chưa thể gửi yêu cầu xác thực.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const endpoint =
        activeTab === 'login' ? '/api/auth/login' : '/api/auth/register';

      const payload =
        activeTab === 'login'
          ? {
              email: email.trim(),
              password,
            }
          : {
              email: email.trim(),
              password,
              fullName: fullName.trim(),
              role,
              ...(role === 'student'
                ? { studentCode: studentCode.trim() || undefined }
                : { teacherInviteCode: inviteCode.trim() }),
            };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await response.json().catch(() => ({}))) as {
        profile?: AuthProfile;
        error?: string;
      };

      if (!response.ok || !data.profile) {
        setErrorMessage(
          data.error ??
            (activeTab === 'login'
              ? 'Email hoặc mật khẩu không đúng.'
              : 'Đăng ký thất bại. Vui lòng kiểm tra lại thông tin.')
        );
        return;
      }

      const destination = resolvePostAuthDestination(data.profile.role, nextPath);
      router.push(destination);
      router.refresh();
    } catch {
      setErrorMessage(
        'Không thể kết nối tới máy chủ xác thực. Vui lòng thử lại sau.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMessage(null);
    if (!supabaseConfigured) {
      setErrorMessage(
        'Chưa cấu hình Supabase để kích hoạt đăng nhập bằng Google.'
      );
      return;
    }

    setGoogleLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const callbackUrl = new URL('/api/auth/callback', window.location.origin);
      if (nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//')) {
        callbackUrl.searchParams.set('next', nextPath);
      }

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: callbackUrl.toString(),
        },
      });

      if (error) {
        setErrorMessage(
          'Không thể khởi tạo phiên đăng nhập Google. Vui lòng kiểm tra cấu hình OAuth.'
        );
        setGoogleLoading(false);
      }
    } catch {
      setErrorMessage('Đã xảy ra lỗi khi chuyển hướng sang Google.');
      setGoogleLoading(false);
    }
  };

  return (
    <div className="rounded-[4px] border border-[var(--border-line)] border-t-[3px] border-t-[var(--ink-primary)] bg-[var(--bg-surface)] p-6 shadow-xs sm:p-8">
      {/* Mode Switcher Tabs */}
      <div
        role="tablist"
        aria-label="Chọn chế độ tài khoản"
        className="grid grid-cols-2 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-desk)] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'login'}
          onClick={() => handleTabSwitch('login')}
          className={`min-h-[44px] rounded-[4px] px-3 text-sm font-semibold transition-colors ${
            activeTab === 'login'
              ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xs'
              : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
          }`}
        >
          Đăng nhập
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'register'}
          onClick={() => handleTabSwitch('register')}
          className={`min-h-[44px] rounded-[4px] px-3 text-sm font-semibold transition-colors ${
            activeTab === 'register'
              ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xs'
              : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
          }`}
        >
          Đăng ký
        </button>
      </div>

      {!supabaseConfigured && (
        <div
          role="status"
          className="mt-4 flex items-start gap-2.5 rounded-[6px] border border-[var(--state-warn)] bg-[var(--state-warn-soft)] px-3.5 py-3 text-xs text-[var(--state-warn)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Môi trường Supabase chưa được cấu hình. Biểu mẫu đã sẵn sàng nhưng thao
            tác xác thực cần biến môi trường hợp lệ.
          </span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-[6px] border border-[var(--state-wrong)] bg-[var(--state-wrong-soft)] px-3.5 py-3 text-sm text-[var(--state-wrong)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        {activeTab === 'register' && (
          <div>
            <span className="block text-xs font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
              Vai trò tài khoản
            </span>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleRoleSwitch('student')}
                aria-pressed={role === 'student'}
                className={`flex min-h-[48px] items-center justify-center gap-2 rounded-[6px] border px-3 py-2 text-sm font-semibold transition-colors ${
                  role === 'student'
                    ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Học viên</span>
              </button>
              <button
                type="button"
                onClick={() => handleRoleSwitch('teacher')}
                aria-pressed={role === 'teacher'}
                className={`flex min-h-[48px] items-center justify-center gap-2 rounded-[6px] border px-3 py-2 text-sm font-semibold transition-colors ${
                  role === 'teacher'
                    ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <BookOpenCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Giảng viên</span>
              </button>
            </div>
          </div>
        )}

        {activeTab === 'register' && (
          <div>
            <label
              htmlFor="auth-fullname"
              className="block text-sm font-medium text-[var(--ink-primary)]"
            >
              Họ và tên
            </label>
            <div className="relative mt-1.5">
              <User
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
                aria-hidden="true"
              />
              <input
                id="auth-fullname"
                name="fullName"
                type="text"
                required
                minLength={2}
                maxLength={120}
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nguyễn Văn An"
                className="min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] py-2.5 pr-3 pl-9 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none"
              />
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="auth-email"
            className="block text-sm font-medium text-[var(--ink-primary)]"
          >
            Email
          </label>
          <div className="relative mt-1.5">
            <Mail
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
              aria-hidden="true"
            />
            <input
              id="auth-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ban@truonghoc.edu.vn"
              className="min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] py-2.5 pr-3 pl-9 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="auth-password"
            className="block text-sm font-medium text-[var(--ink-primary)]"
          >
            Mật khẩu
          </label>
          <div className="relative mt-1.5">
            <Lock
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
              aria-hidden="true"
            />
            <input
              id="auth-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              maxLength={128}
              autoComplete={
                activeTab === 'login' ? 'current-password' : 'new-password'
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Tối thiểu 8 ký tự"
              className="min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] py-2.5 pr-11 pl-9 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              className="absolute top-1/2 right-1.5 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[4px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {activeTab === 'register' && role === 'student' && (
          <div>
            <label
              htmlFor="auth-student-code"
              className="block text-sm font-medium text-[var(--ink-primary)]"
            >
              Mã sinh viên{' '}
              <span className="font-normal text-[var(--ink-muted)]">
                (tùy chọn)
              </span>
            </label>
            <input
              id="auth-student-code"
              name="studentCode"
              type="text"
              maxLength={40}
              value={studentCode}
              onChange={(e) => setStudentCode(e.target.value)}
              placeholder="Ví dụ: SV2026001"
              className="mt-1.5 min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none"
            />
          </div>
        )}

        {activeTab === 'register' && role === 'teacher' && (
          <div className="rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] p-3.5">
            <label
              htmlFor="auth-invite-code"
              className="block text-sm font-medium text-[var(--ink-primary)]"
            >
              Mã mời Giảng viên
            </label>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Nhập mã mời nội bộ do nhà trường hoặc quản trị hệ thống cấp.
            </p>
            <div className="relative mt-2">
              <KeyRound
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
                aria-hidden="true"
              />
              <input
                id="auth-invite-code"
                name="teacherInviteCode"
                type={showInviteCode ? 'text' : 'password'}
                required
                autoComplete="off"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="Nhập mã mời Giảng viên"
                className="min-h-[44px] w-full rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] py-2.5 pr-11 pl-9 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowInviteCode((prev) => !prev)}
                aria-label={showInviteCode ? 'Ẩn mã mời' : 'Hiện mã mời'}
                className="absolute top-1/2 right-1.5 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[4px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              >
                {showInviteCode ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || googleLoading}
          className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting && (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          )}
          <span>
            {activeTab === 'login'
              ? submitting
                ? 'Đang đăng nhập...'
                : 'Đăng nhập'
              : submitting
                ? 'Đang khởi tạo tài khoản...'
                : role === 'teacher'
                  ? 'Đăng ký tài khoản Giảng viên'
                  : 'Đăng ký tài khoản Học viên'}
          </span>
        </button>
      </form>

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-[var(--border-line)]" />
        <span className="text-xs font-medium text-[var(--ink-muted)]">hoặc</span>
        <div className="h-px flex-1 bg-[var(--border-line)]" />
      </div>

      <button
        type="button"
        onClick={handleGoogleLogin}
        disabled={!supabaseConfigured || submitting || googleLoading}
        className="flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {googleLoading ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <svg
            className="h-4 w-4 shrink-0"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.88-3c-1.07.72-2.44 1.15-4.05 1.15-3.12 0-5.76-2.11-6.71-4.94H1.29v3.1A12 12 0 0 0 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.29 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.29a12 12 0 0 0 0 10.8l4-3.1Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.6l4 3.1C6.24 6.87 8.88 4.76 12 4.76Z"
            />
          </svg>
        )}
        <span>Đăng nhập với Google</span>
      </button>
      <p className="mt-2.5 text-center text-xs text-[var(--ink-muted)]">
        Tài khoản đăng nhập Google lần đầu được khởi tạo mặc định với vai trò Học
        viên.
      </p>
    </div>
  );
}
