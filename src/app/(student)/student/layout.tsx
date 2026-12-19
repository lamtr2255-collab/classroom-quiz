import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  BarChart3,
  BookMarked,
  GraduationCap,
  Home,
  QrCode,
} from 'lucide-react';
import { getCurrentProfile } from '@/modules/auth';
import { LogoutButton } from '@/components/auth/LogoutButton';

export const dynamic = 'force-dynamic';

const STUDENT_TABS = [
  {
    href: '/student',
    label: 'Trang chủ',
    icon: Home,
  },
  {
    href: '/student#join-class',
    label: 'Vào lớp',
    icon: QrCode,
  },
  {
    href: '/student#progress',
    label: 'Tiến độ',
    icon: BarChart3,
  },
  {
    href: '/student#mistakes',
    label: 'Câu sai',
    icon: BookMarked,
  },
] as const;

export default async function StudentLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const profile = await getCurrentProfile();

  if (!profile) {
    redirect('/login?next=/student');
  }

  if (profile.role !== 'student') {
    redirect('/teacher');
  }

  return (
    <div className="min-h-screen bg-[var(--bg-desk)]">
      {/* Desktop & Mobile Top Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-line)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-6">
            <Link
              href="/student"
              className="flex min-w-0 items-center gap-2 text-[var(--ink-primary)]"
            >
              <GraduationCap
                className="h-5 w-5 shrink-0 text-[var(--accent-cobalt)]"
                aria-hidden="true"
              />
              <span className="truncate font-serif text-lg font-bold tracking-tight">
                Student Portal
              </span>
            </Link>

            <nav
              aria-label="Điều hướng Học viên"
              className="hidden items-center gap-1 md:flex"
            >
              {STUDENT_TABS.map((tab) => {
                const Icon = tab.icon;
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] px-3 py-2 text-sm font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)]"
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden text-right sm:block">
              <p className="max-w-[180px] truncate text-sm font-semibold text-[var(--ink-primary)]">
                {profile.fullName}
              </p>
              <p className="text-xs text-[var(--ink-muted)] tabular-nums">
                {profile.studentCode ? `MSV: ${profile.studentCode}` : 'Học viên'}
              </p>
            </div>
            <LogoutButton className="hidden sm:inline-flex" />
            <LogoutButton compact className="sm:hidden" />
          </div>
        </div>
      </header>

      {/* Main Content (padded at bottom on mobile for 4-tab Bottom Nav) */}
      <main className="mx-auto w-full max-w-5xl px-4 py-6 pb-24 sm:px-6 md:pb-10">
        {children}
      </main>

      {/* Mobile 4-Tab Bottom Navigation */}
      <nav
        aria-label="Thanh điều hướng nhanh Học viên"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-line)] bg-[var(--bg-surface)] md:hidden"
      >
        <div className="grid grid-cols-4">
          {STUDENT_TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className="flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-semibold text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-cobalt)]"
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="truncate">{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
