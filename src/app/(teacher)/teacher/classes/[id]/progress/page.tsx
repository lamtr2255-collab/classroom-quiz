import { notFound, redirect } from 'next/navigation';
import { AuthError, requireTeacher } from '@/modules/auth';
import {
  TeacherAnalyticsError,
  getClassProgressAnalytics,
} from '@/modules/teacher-analytics';
import { ClassProgressClient } from '@/components/teacher/ClassProgressClient';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function TeacherClassProgressPage({ params }: PageProps) {
  const { id } = await params;

  let teacher;
  try {
    teacher = await requireTeacher();
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.status === 401) {
        redirect(
          `/login?next=${encodeURIComponent(`/teacher/classes/${id}/progress`)}`
        );
      }
      redirect('/student');
    }
    throw error;
  }

  let analytics;
  try {
    analytics = await getClassProgressAnalytics(teacher.id, id);
  } catch (error) {
    if (
      error instanceof TeacherAnalyticsError &&
      (error.status === 404 || error.status === 403 || error.status === 400)
    ) {
      notFound();
    }
    throw error;
  }

  return <ClassProgressClient initialAnalytics={analytics} />;
}
