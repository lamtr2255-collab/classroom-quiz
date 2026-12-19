import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { mapAuthErrorToResponse, requireStudent } from '@/modules/auth';
import {
  AttemptError,
  startOrResumeAssignmentSession,
} from '@/modules/attempts';

function handleRouteError(error: unknown): NextResponse {
  const authResponse = mapAuthErrorToResponse(error);
  if (authResponse) return authResponse;

  if (error instanceof AttemptError) {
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
      error: 'Đã xảy ra lỗi hệ thống khi khởi tạo phiên làm bài.',
      code: 'DATABASE_ERROR',
    },
    { status: 500 }
  );
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const student = await requireStudent();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Nội dung JSON không hợp lệ.', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const session = await startOrResumeAssignmentSession(student.id, body);
    return NextResponse.json(session, { status: 200 });
  } catch (error) {
    return handleRouteError(error);
  }
}
