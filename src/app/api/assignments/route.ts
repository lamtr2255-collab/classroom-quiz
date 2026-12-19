import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { mapAuthErrorToResponse, requireTeacher } from '@/modules/auth';
import {
  AssignmentError,
  createAssignment,
  listClassAssignments,
} from '@/modules/assignments';

function handleRouteError(error: unknown): NextResponse {
  const authResponse = mapAuthErrorToResponse(error);
  if (authResponse) return authResponse;

  if (error instanceof AssignmentError) {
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
        error: error.issues[0]?.message ?? 'Dữ liệu bài giao không hợp lệ.',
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
    { error: 'Đã xảy ra lỗi hệ thống khi xử lý bài giao.' },
    { status: 500 }
  );
}

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const teacher = await requireTeacher();
    const { searchParams } = new URL(request.url);
    const classId = searchParams.get('classId')?.trim();

    if (!classId) {
      return NextResponse.json(
        {
          error: 'Thiếu tham số classId để lọc danh sách bài giao.',
          code: 'VALIDATION_ERROR',
        },
        { status: 400 }
      );
    }

    const assignments = await listClassAssignments(teacher.id, classId);
    return NextResponse.json({ assignments }, { status: 200 });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const teacher = await requireTeacher();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Nội dung JSON không hợp lệ.', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const assignment = await createAssignment(teacher.id, body);
    return NextResponse.json({ assignment }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
