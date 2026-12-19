import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { mapAuthErrorToResponse, requireTeacher } from '@/modules/auth';
import {
  QuestionBankError,
  deleteQuestion,
  getQuestionById,
  updateQuestion,
} from '@/modules/question-bank';

interface RouteContext {
  params: Promise<{ id: string }>;
}

function handleRouteError(error: unknown): NextResponse {
  const authResponse = mapAuthErrorToResponse(error);
  if (authResponse) return authResponse;

  if (error instanceof QuestionBankError) {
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
    { error: 'Đã xảy ra lỗi hệ thống khi xử lý câu hỏi.' },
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
    const item = await getQuestionById(teacher.id, id);

    if (!item) {
      return NextResponse.json(
        { error: 'Không tìm thấy câu hỏi.', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }

    return NextResponse.json({ item }, { status: 200 });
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

    const item = await updateQuestion(teacher.id, id, body);
    return NextResponse.json({ item }, { status: 200 });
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
    const result = await deleteQuestion(teacher.id, id);

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleRouteError(error);
  }
}
