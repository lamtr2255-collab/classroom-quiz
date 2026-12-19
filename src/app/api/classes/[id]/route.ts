import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { mapAuthErrorToResponse, requireTeacher } from '@/modules/auth';
import {
  ClassError,
  deleteClass,
  getTeacherClassDetail,
  updateClass,
} from '@/modules/classes';

interface RouteContext {
  params: Promise<{ id: string }>;
}

function handleRouteError(error: unknown): NextResponse {
  const authResponse = mapAuthErrorToResponse(error);
  if (authResponse) return authResponse;

  if (error instanceof ClassError) {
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
    { error: 'Đã xảy ra lỗi hệ thống khi xử lý chi tiết lớp học.' },
    { status: 500 }
  );
}

export async function GET(
  request: Request,
  context: RouteContext
): Promise<NextResponse> {
  try {
    const teacher = await requireTeacher();
    const { id } = await context.params;
    const appUrl = process.env.NEXT_PUBLIC_APP_URL
      ? undefined
      : new URL(request.url).origin;

    const detail = await getTeacherClassDetail(teacher.id, id, appUrl);
    return NextResponse.json(detail, { status: 200 });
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

    const classInfo = await updateClass(teacher.id, id, body);
    return NextResponse.json({ classInfo }, { status: 200 });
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
    const result = await deleteClass(teacher.id, id);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleRouteError(error);
  }
}
