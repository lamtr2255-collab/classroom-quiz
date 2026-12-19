import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import {
  mapAuthErrorToResponse,
  requireAuthenticated,
  requireTeacher,
} from '@/modules/auth';
import {
  AssignmentError,
  deleteAssignment,
  getStudentAssignmentDetail,
  getTeacherAssignmentDetail,
  updateAssignment,
} from '@/modules/assignments';

interface RouteContext {
  params: Promise<{ id: string }>;
}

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
    { error: 'Đã xảy ra lỗi hệ thống khi xử lý chi tiết bài giao.' },
    { status: 500 }
  );
}

export async function GET(
  _request: Request,
  context: RouteContext
): Promise<NextResponse> {
  try {
    const profile = await requireAuthenticated();
    const { id } = await context.params;

    if (profile.role === 'teacher') {
      const detail = await getTeacherAssignmentDetail(profile.id, id);
      return NextResponse.json({ role: 'teacher', ...detail }, { status: 200 });
    }

    const detail = await getStudentAssignmentDetail(profile.id, id);
    return NextResponse.json({ role: 'student', ...detail }, { status: 200 });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(
  request: Request,
  context: RouteContext
): Promise<NextResponse> {
  try {
    const teacher = await requireTeacher();
    const { id } = await context.params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Nội dung JSON không hợp lệ.', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const assignment = await updateAssignment(teacher.id, id, body);
    return NextResponse.json({ assignment }, { status: 200 });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: RouteContext
): Promise<NextResponse> {
  try {
    const teacher = await requireTeacher();
    const { id } = await context.params;

    const result = await deleteAssignment(teacher.id, id);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleRouteError(error);
  }
}
