import { redirect } from 'next/navigation';
import { AuthError, requireStudent } from '@/modules/auth';
import { StudentAssignmentClient } from '@/components/student/StudentAssignmentClient';

export const dynamic = 'force-dynamic';

interface StudentAssignmentPageProps {
  params: Promise<{ id: string }>;
}

export default async function StudentAssignmentPage({
  params,
}: StudentAssignmentPageProps) {
  const { id } = await params;

  try {
    await requireStudent();
  } catch (error) {
    if (error instanceof AuthError && error.code === 'FORBIDDEN') {
      redirect('/teacher');
    }
    redirect(`/login?next=${encodeURIComponent(`/student/assignments/${id}`)}`);
  }

  return <StudentAssignmentClient assignmentId={id} />;
}
