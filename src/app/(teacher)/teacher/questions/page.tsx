import { redirect } from 'next/navigation';
import { AuthError, requireTeacher } from '@/modules/auth';
import { listQuestions } from '@/modules/question-bank';
import { QuestionBankClient } from '@/components/teacher/QuestionBankClient';

export const dynamic = 'force-dynamic';

export default async function TeacherQuestionsPage() {
  let teacher;
  try {
    teacher = await requireTeacher();
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.status === 401) {
        redirect('/login');
      }
      redirect('/student');
    }
    throw error;
  }

  const initial = await listQuestions(teacher.id);

  return (
    <QuestionBankClient
      initialItems={initial.items}
      initialTopics={initial.topics}
      initialCounts={initial.counts}
      teacherName={teacher.fullName}
    />
  );
}
