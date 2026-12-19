import { redirect } from 'next/navigation';
import { AuthError, requireStudent } from '@/modules/auth';
import { listStudentClasses, normalizeJoinCode } from '@/modules/classes';
import { StudentJoinClassClient } from '@/components/student/StudentJoinClassClient';

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Promise<{ code?: string | string[] }>;
}

export default async function StudentJoinClassPage({
  searchParams,
}: PageProps) {
  const resolvedParams = await searchParams;
  const rawCodeParam = Array.isArray(resolvedParams.code)
    ? resolvedParams.code[0]
    : resolvedParams.code;

  const initialJoinCode = rawCodeParam
    ? normalizeJoinCode(rawCodeParam).slice(0, 6)
    : '';

  let student;
  try {
    student = await requireStudent();
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.status === 401) {
        const nextTarget = initialJoinCode
          ? `/student/join?code=${encodeURIComponent(initialJoinCode)}`
          : '/student/join';
        redirect(`/login?next=${encodeURIComponent(nextTarget)}`);
      }
      redirect('/teacher');
    }
    throw error;
  }

  const enrolledClasses = await listStudentClasses(student.id);

  return (
    <StudentJoinClassClient
      initialClasses={enrolledClasses}
      initialJoinCode={initialJoinCode}
      studentName={student.fullName}
    />
  );
}
