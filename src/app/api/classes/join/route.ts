import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { mapAuthErrorToResponse, requireStudent } from '@/modules/auth';
import {
  ClassError,
  joinClassByCode,
  joinClassSchema,
} from '@/modules/classes';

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
        error: error.issues[0]?.message ?? 'Mã lớp không hợp lệ.',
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
    { error: 'Đã xảy ra lỗi hệ thống khi tham gia lớp học.' },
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

    const parsed = joinClassSchema.parse(body);
    const result = await joinClassByCode(student.id, parsed.joinCode);

    return NextResponse.json(result, {
      status: result.alreadyMember ? 200 : 201,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
