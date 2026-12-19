import { notFound, redirect } from 'next/navigation';
import { AuthError, requireTeacher } from '@/modules/auth';
import {
  AssignmentError,
  getTeacherAssignmentDetail,
} from '@/modules/assignments';
import { listQuestions } from '@/modules/question-bank';
import { AssignmentBuilderClient } from '@/components/teacher/AssignmentBuilderClient';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string; aid: string }>;
}

export default async function TeacherAssignmentBuilderPage({
  params,
}: PageProps) {
  const { id, aid } = await params;

  let teacher;
  try {
    teacher = await requireTeacher();
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.status === 401) {
        redirect(
          `/login?next=${encodeURIComponent(
            `/teacher/classes/${id}/assignments/${aid}`
          )}`
        );
      }
      redirect('/student');
    }
    throw error;
  }

  let detail;
  let questionBank;
  try {
    [detail, questionBank] = await Promise.all([
      getTeacherAssignmentDetail(teacher.id, aid),
      listQuestions(teacher.id),
    ]);
  } catch (error) {
    if (
      error instanceof AssignmentError &&
      (error.status === 404 || error.status === 400)
    ) {
      notFound();
    }
    throw error;
  }

  if (detail.assignment.classId !== id) {
    notFound();
  }

  return (
    <AssignmentBuilderClient
      initialDetail={detail}
      initialQuestionBank={questionBank.items}
    />
  );
}
