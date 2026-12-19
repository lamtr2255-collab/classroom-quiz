import { redirect } from 'next/navigation';
import { AuthError, requireStudent } from '@/modules/auth';
import { getStudentMistakeNotebook } from '@/modules/student-progress';
import { StudentMistakesClient } from '@/components/student/StudentMistakesClient';

export const dynamic = 'force-dynamic';

export default async function StudentMistakesPage() {
  let student;
  try {
    student = await requireStudent();
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.status === 401) {
        redirect('/login?next=%2Fstudent%2Fmistakes');
      }
      redirect('/teacher');
    }
    throw error;
  }

  const notebook = await getStudentMistakeNotebook(student.id);

  return (
    <StudentMistakesClient
      initialData={notebook}
      studentName={student.fullName}
    />
  );
}
