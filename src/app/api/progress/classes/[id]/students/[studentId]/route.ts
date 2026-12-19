import { NextResponse } from 'next/server';
import { mapAuthErrorToResponse, requireTeacher } from '@/modules/auth';
import {
  TeacherAnalyticsError,
  getTeacherStudentClassDetail,
} from '@/modules/teacher-analytics';

interface RouteContext {
  params: Promise<{ id: string; studentId: string }>;
}

function handleRouteError(error: unknown): NextResponse {
  const authResponse = mapAuthErrorToResponse(error);
  if (authResponse) return authResponse;

  if (error instanceof TeacherAnalyticsError) {
    return NextResponse.json(
      {
        error: error.message,
        code: error.code,
        details: error.details,
      },
      { status: error.status }
    );
  }

  return NextResponse.json(
    {
      error: 'Đã xảy ra lỗi hệ thống khi tải hồ sơ tiến độ học viên.',
      code: 'DATABASE_ERROR',
    },
    { status: 500 }
  );
}

export async function GET(
  _request: Request,
  context: RouteContext
): Promise<NextResponse> {
  try {
    const teacher = await requireTeacher();
    const { id, studentId } = await context.params;
    const report = await getTeacherStudentClassDetail(
      teacher.id,
      id,
      studentId
    );
    return NextResponse.json(report, { status: 200 });
  } catch (error) {
    return handleRouteError(error);
  }
}
