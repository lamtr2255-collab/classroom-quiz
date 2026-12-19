import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { mapAuthErrorToResponse, requireTeacher } from '@/modules/auth';
import {
  ClassError,
  removeClassMember,
  updateClassMemberStatus,
  updateClassMemberStatusSchema,
} from '@/modules/classes';

interface RouteContext {
  params: Promise<{ id: string; studentId: string }>;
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
    { error: 'Đã xảy ra lỗi hệ thống khi cập nhật thành viên lớp học.' },
    { status: 500 }
  );
}

export async function PATCH(
  request: Request,
  context: RouteContext
): Promise<NextResponse> {
  try {
    const teacher = await requireTeacher();
    const { id, studentId } = await context.params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Nội dung JSON không hợp lệ.', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const parsed = updateClassMemberStatusSchema.parse(body);
    const member = await updateClassMemberStatus(
      teacher.id,
      id,
      studentId,
      parsed.status
    );

    return NextResponse.json({ member }, { status: 200 });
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
    const { id, studentId } = await context.params;

    const member = await removeClassMember(teacher.id, id, studentId);
    return NextResponse.json({ member }, { status: 200 });
  } catch (error) {
    return handleRouteError(error);
  }
}
