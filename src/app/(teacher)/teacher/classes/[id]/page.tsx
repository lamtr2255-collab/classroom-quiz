import { notFound, redirect } from 'next/navigation';
import { AuthError, requireTeacher } from '@/modules/auth';
import { ClassError, getTeacherClassDetail } from '@/modules/classes';
import { ClassDetailClient } from '@/components/teacher/ClassDetailClient';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function TeacherClassDetailPage({ params }: PageProps) {
  const { id } = await params;

  let teacher;
  try {
    teacher = await requireTeacher();
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.status === 401) {
        redirect(`/login?next=${encodeURIComponent(`/teacher/classes/${id}`)}`);
      }
      redirect('/student');
    }
    throw error;
  }

  let detail;
  try {
    detail = await getTeacherClassDetail(teacher.id, id);
  } catch (error) {
    if (error instanceof ClassError && (error.status === 404 || error.status === 400)) {
      notFound();
    }
    throw error;
  }

  return <ClassDetailClient initialDetail={detail} />;
}
