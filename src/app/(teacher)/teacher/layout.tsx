import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentProfile } from '@/modules/auth';
import { LogoutButton } from '@/components/auth/LogoutButton';
import { TeacherNav } from '@/components/teacher/TeacherNav';
import { ClassroomQuizLogo } from '@/components/brand/ClassroomQuizLogo';
import { ViewTransitionShell } from '@/components/ui/ViewTransitionShell';

export const dynamic = 'force-dynamic';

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
      {/* Mobile Top Bar & Horizontal Navigation (Slate Green #657166) */}
      <header className="sticky top-0 z-30 border-b border-[#525D53] bg-[#657166] text-white md:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <Link href="/teacher" className="min-w-0">
            <ClassroomQuizLogo
              variant="horizontal"
              theme="dark"
              size="sm"
              subtitle={profile.fullName}
            />
          </Link>
          <LogoutButton compact tone="sidebar" />
        </div>

        <TeacherNav variant="mobile" />
      </header>

      {/* Desktop Fixed Sidebar (230px, Slate Green #657166 — WCAG AA 5.11:1 with #FFFFFF) */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-[230px] md:shrink-0 md:flex-col md:border-r md:border-[#525D53] md:bg-[#657166] md:text-white">
        <div className="border-b border-[#525D53] px-4 py-4">
          <Link href="/teacher" className="block">
            <ClassroomQuizLogo
              variant="horizontal"
              theme="dark"
              size="sm"
              subtitle="TEACHER STUDIO"
            />
          </Link>
        </div>

        <TeacherNav variant="desktop" />

        <div className="border-t border-[#525D53] bg-[#525D53] p-3.5">
          <div className="mb-3 min-w-0 rounded-[10px] border border-white/25 bg-[#465047] px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-white">
              {profile.fullName}
            </p>
            <p className="truncate text-xs text-white">{profile.email}</p>
          </div>
          <LogoutButton className="w-full" tone="sidebar" />
        </div>
      </aside>

      {/* Main Workspace (<= 1200px) */}
      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8">
          <ViewTransitionShell>{children}</ViewTransitionShell>
        </div>
      </main>
    </div>
  );
}
