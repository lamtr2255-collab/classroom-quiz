import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { mapAuthErrorToResponse, requireTeacher } from '@/modules/auth';
import {
  QuestionBankError,
  createQuestion,
  listQuestions,
  questionListFilterSchema,
} from '@/modules/question-bank';

function extractNonEmptyParam(
  params: URLSearchParams,
  key: string
): string | undefined {
  const value = params.get(key);
  if (value === null) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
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
    { error: 'Đã xảy ra lỗi hệ thống khi xử lý kho câu hỏi.' },
    { status: 500 }
  );
}

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const teacher = await requireTeacher();
    const { searchParams } = new URL(request.url);

    const rawFilter = {
      itemType: extractNonEmptyParam(searchParams, 'itemType'),
      topic: extractNonEmptyParam(searchParams, 'topic'),
      difficulty: extractNonEmptyParam(searchParams, 'difficulty'),
      tag: extractNonEmptyParam(searchParams, 'tag'),
      search: extractNonEmptyParam(searchParams, 'search'),
    };

    const filter = questionListFilterSchema.parse(rawFilter);
    const result = await listQuestions(teacher.id, filter);

    return NextResponse.json(result, { status: 200 });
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

    const item = await createQuestion(teacher.id, body);
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
