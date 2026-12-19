import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  BookOpenCheck,
  Database,
  LayoutDashboard,
  Users,
} from 'lucide-react';
import { getCurrentProfile } from '@/modules/auth';
import { LogoutButton } from '@/components/auth/LogoutButton';

export const dynamic = 'force-dynamic';

const TEACHER_NAV_ITEMS = [
  {
    href: '/teacher',
    label: 'Tổng quan',
    icon: LayoutDashboard,
    badge: null as string | null,
  },
  {
    href: '/teacher/questions',
    label: 'Kho câu hỏi',
    icon: Database,
    badge: null as string | null,
  },
  {
    href: '/teacher/classes',
    label: 'Lớp học',
    icon: Users,
    badge: null as string | null,
  },
] as const;

export default async function TeacherLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const profile = await getCurrentProfile();

  if (!profile) {
    redirect('/login?next=/teacher');
  }

  if (profile.role !== 'teacher') {
    redirect('/student');
  }

  return (
    <div className="min-h-screen bg-[var(--bg-desk)] md:flex">
      {/* Mobile Top Bar & Collapsible Navigation */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-line)] bg-[var(--bg-surface)] md:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <Link
            href="/teacher"
            className="flex min-w-0 items-center gap-2 text-[var(--ink-primary)]"
          >
            <BookOpenCheck
              className="h-5 w-5 shrink-0 text-[var(--accent-cobalt)]"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="truncate font-serif text-base font-bold leading-tight">
                Teacher Studio
              </p>
              <p className="truncate text-xs text-[var(--ink-secondary)]">
                {profile.fullName}
              </p>
            </div>
          </Link>
          <LogoutButton compact />
        </div>

        <nav
          aria-label="Điều hướng Giảng viên"
          className="flex gap-1 overflow-x-auto border-t border-[var(--border-line)] bg-[var(--bg-subtle)] px-3 py-1.5"
        >
          {TEACHER_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-[6px] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--accent-cobalt)]"
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
                {item.badge && (
                  <span className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-desk)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ink-muted)]">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </header>

      {/* Desktop Compact Left Sidebar (220px) */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-[220px] md:shrink-0 md:flex-col md:border-r md:border-[var(--border-line)] md:bg-[var(--bg-surface)]">
        <div className="border-b border-[var(--border-line)] px-4 py-4">
          <Link href="/teacher" className="flex items-center gap-2">
            <BookOpenCheck
              className="h-5 w-5 shrink-0 text-[var(--accent-cobalt)]"
              aria-hidden="true"
            />
            <span className="font-serif text-lg font-bold tracking-tight text-[var(--ink-primary)]">
              Teacher Studio
            </span>
          </Link>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            Classroom Quiz · Giảng viên
          </p>
        </div>

        <nav
          aria-label="Menu chính Giảng viên"
          className="flex-1 space-y-1 px-3 py-4"
        >
          {TEACHER_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex min-h-[44px] items-center justify-between gap-2 rounded-[6px] px-3 py-2 text-sm font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--accent-cobalt-soft)] hover:text-[var(--accent-cobalt)]"
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </span>
                {item.badge && (
                  <span className="rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-desk)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ink-muted)]">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[var(--border-line)] bg-[var(--bg-subtle)] p-3.5">
          <div className="mb-3 min-w-0">
            <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
              {profile.fullName}
            </p>
            <p className="truncate text-xs text-[var(--ink-secondary)]">
              {profile.email}
            </p>
          </div>
          <LogoutButton className="w-full" />
        </div>
      </aside>

      {/* Main Workspace (<= 1200px) */}
      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>
    </div>
  );
}
