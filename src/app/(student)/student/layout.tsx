import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentProfile } from '@/modules/auth';
import { LogoutButton } from '@/components/auth/LogoutButton';
import { StudentNav } from '@/components/student/StudentNav';
import { ClassroomQuizLogo } from '@/components/brand/ClassroomQuizLogo';
import { ViewTransitionShell } from '@/components/ui/ViewTransitionShell';

export const dynamic = 'force-dynamic';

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
      <header className="sticky top-0 z-30 border-b border-[var(--border-strong)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-6">
            <Link href="/student" className="min-w-0 shrink-0">
              <ClassroomQuizLogo
                variant="horizontal"
                theme="light"
                size="sm"
                subtitle="Student Portal"
              />
            </Link>

            <StudentNav variant="desktop" />
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden items-center gap-2.5 sm:flex">
              <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full border-2 border-[var(--accent-cobalt)]/30 bg-[var(--bg-subtle)]">
                <Image
                  src="/images/avatar-student-3d.webp"
                  alt={profile.fullName}
                  fill
                  sizes="36px"
                  className="object-cover object-top"
                />
              </div>
              <div className="text-right">
                <p className="max-w-[160px] truncate text-sm font-semibold text-[var(--ink-primary)]">
                  {profile.fullName}
                </p>
                <p className="text-xs text-[var(--ink-muted)] tabular-nums">
                  {profile.studentCode ? `MSV: ${profile.studentCode}` : 'Học viên'}
                </p>
              </div>
            </div>
            <LogoutButton className="hidden sm:inline-flex" />
            <LogoutButton compact className="sm:hidden" />
          </div>
        </div>
      </header>

      {/* Main Content (padded at bottom on mobile for 4-tab Bottom Nav) */}
      <main className="mx-auto w-full max-w-5xl px-4 py-6 pb-24 sm:px-6 md:pb-10">
        <ViewTransitionShell>{children}</ViewTransitionShell>
      </main>

      {/* Mobile 4-Tab Bottom Navigation */}
      <StudentNav variant="mobile" />
    </div>
  );
}
