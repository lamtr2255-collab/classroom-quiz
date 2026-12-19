import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { mapAuthErrorToResponse, requireStudent } from '@/modules/auth';
import {
  StudentProgressError,
  getStudentProgressDashboard,
} from '@/modules/student-progress';

function handleRouteError(error: unknown): NextResponse {
  const authResponse = mapAuthErrorToResponse(error);
  if (authResponse) return authResponse;

  if (error instanceof StudentProgressError) {
    return NextResponse.json(
      {
        error: error.message,
        code: error.code,
        details: error.details,
      },
      { status: error.status }
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: error.issues[0]?.message ?? 'Dữ liệu đầu vào không hợp lệ.',
        code: 'VALIDATION_ERROR',
        details: error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
      { status: 400 }
    );
  }

  return NextResponse.json(
    {
      error: 'Đã xảy ra lỗi hệ thống khi tải bảng tiến độ học viên.',
      code: 'DATABASE_ERROR',
    },
    { status: 500 }
  );
}

export async function GET(): Promise<NextResponse> {
  try {
    const student = await requireStudent();
    const dashboard = await getStudentProgressDashboard(student.id);
    return NextResponse.json(dashboard, { status: 200 });
  } catch (error) {
    return handleRouteError(error);
  }
}
