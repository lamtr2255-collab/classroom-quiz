import { NextResponse } from 'next/server';
import { mapAuthErrorToResponse, requireTeacher } from '@/modules/auth';
import {
  TeacherAnalyticsError,
  getClassProgressAnalytics,
} from '@/modules/teacher-analytics';

interface RouteContext {
  params: Promise<{ id: string }>;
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
      error: 'Đã xảy ra lỗi hệ thống khi tải thống kê tiến độ lớp học.',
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
    const { id } = await context.params;
    const analytics = await getClassProgressAnalytics(teacher.id, id);
    return NextResponse.json(analytics, { status: 200 });
  } catch (error) {
    return handleRouteError(error);
  }
}
