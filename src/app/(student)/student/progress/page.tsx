import { redirect } from 'next/navigation';
import { AuthError, requireStudent } from '@/modules/auth';
import { getStudentProgressDashboard } from '@/modules/student-progress';
import { StudentProgressClient } from '@/components/student/StudentProgressClient';

export const dynamic = 'force-dynamic';

export default async function StudentProgressPage() {
  let student;
  try {
    student = await requireStudent();
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.status === 401) {
        redirect('/login?next=%2Fstudent%2Fprogress');
      }
      redirect('/teacher');
    }
    throw error;
  }

  const dashboard = await getStudentProgressDashboard(student.id);

  return (
    <StudentProgressClient
      initialData={dashboard}
      studentName={student.fullName}
    />
  );
}
