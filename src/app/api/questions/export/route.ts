import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { mapAuthErrorToResponse, requireTeacher } from '@/modules/auth';
import {
  QuestionBankError,
  exportFormatSchema,
  formatQuestionsToCsv,
  formatQuestionsToJson,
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
      { error: error.message, code: error.code, details: error.details },
      { status: error.status }
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: error.issues[0]?.message ?? 'Tham số xuất dữ liệu không hợp lệ.',
        code: 'VALIDATION_ERROR',
      },
      { status: 400 }
    );
  }

  return NextResponse.json(
    { error: 'Đã xảy ra lỗi hệ thống khi xuất kho câu hỏi.' },
    { status: 500 }
  );
}

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const teacher = await requireTeacher();
    const { searchParams } = new URL(request.url);

    const formatParam = searchParams.get('format')?.trim().toLowerCase() || 'json';
    const format = exportFormatSchema.parse(formatParam);

    const filter = questionListFilterSchema.parse({
      itemType: extractNonEmptyParam(searchParams, 'itemType'),
      topic: extractNonEmptyParam(searchParams, 'topic'),
      difficulty: extractNonEmptyParam(searchParams, 'difficulty'),
      tag: extractNonEmptyParam(searchParams, 'tag'),
      search: extractNonEmptyParam(searchParams, 'search'),
    });

    const { items } = await listQuestions(teacher.id, filter);
    const dateStamp = new Date().toISOString().slice(0, 10);

    if (format === 'csv') {
      const csvContent = formatQuestionsToCsv(items);
      // Prepend UTF-8 BOM for clean Vietnamese display in Microsoft Excel
      return new NextResponse(`\uFEFF${csvContent}`, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="kho-cau-hoi-${dateStamp}.csv"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    const jsonContent = formatQuestionsToJson(items);
    return new NextResponse(jsonContent, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="kho-cau-hoi-${dateStamp}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
