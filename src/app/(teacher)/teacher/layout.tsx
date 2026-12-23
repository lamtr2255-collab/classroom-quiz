import Image from 'next/image';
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
      {/* Mobile Top Bar & Horizontal Navigation (Royal Cobalt #1D4ED8) */}
      <header className="sticky top-0 z-30 border-b border-[#1E40AF] bg-[#1D4ED8] text-white md:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <Link href="/teacher" className="flex min-w-0 items-center gap-2.5">
            <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full border-2 border-[#FBBF24] bg-white">
              <Image
                src="/images/avatar-teacher-3d.webp"
                alt={profile.fullName}
                fill
                sizes="36px"
                className="object-cover object-top"
              />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight text-white">
                Teacher Studio
              </p>
              <p className="truncate text-[11px] font-medium text-white/90">
                {profile.fullName}
              </p>
            </div>
          </Link>
          <LogoutButton compact tone="sidebar" />
        </div>

        <TeacherNav variant="mobile" />
      </header>

      {/* Desktop Fixed Sidebar (230px, Royal Cobalt #1D4ED8 — WCAG AA+ 6.70:1) */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-[230px] md:shrink-0 md:flex-col md:border-r md:border-[#1E40AF] md:bg-[#1D4ED8] md:text-white">
        <div className="border-b border-[#1E40AF] px-4 py-4">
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

        <div className="border-t border-[#1E40AF] bg-[#1E40AF] p-3.5">
          <div className="mb-3 flex items-center gap-2.5 rounded-[10px] border border-white/25 bg-[#1E3A8A] px-3 py-2.5">
            <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full border-2 border-[#FBBF24] bg-white">
              <Image
                src="/images/avatar-teacher-3d.webp"
                alt={profile.fullName}
                fill
                sizes="36px"
                className="object-cover object-top"
              />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                {profile.fullName}
              </p>
              <p className="truncate text-xs text-white">{profile.email}</p>
            </div>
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
