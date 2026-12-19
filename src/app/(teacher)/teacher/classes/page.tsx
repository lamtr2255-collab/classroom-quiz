import { redirect } from 'next/navigation';
import { AuthError, requireTeacher } from '@/modules/auth';
import { listTeacherClasses } from '@/modules/classes';
import { ClassListClient } from '@/components/teacher/ClassListClient';

export const dynamic = 'force-dynamic';

export default async function TeacherClassesPage() {
  let teacher;
  try {
    teacher = await requireTeacher();
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.status === 401) {
        redirect('/login?next=/teacher/classes');
      }
      redirect('/student');
    }
    throw error;
  }

  const classes = await listTeacherClasses(teacher.id);

  return (
    <ClassListClient initialClasses={classes} teacherName={teacher.fullName} />
  );
}
