import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { mapAuthErrorToResponse, requireTeacher } from '@/modules/auth';
import {
  MAX_BULK_IMPORT_ITEMS,
  QuestionBankError,
  bulkCreateQuestions,
  bulkImportRequestSchema,
  parseBulkQuestions,
  type BulkImportCommitResult,
} from '@/modules/question-bank';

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
        error: error.issues[0]?.message ?? 'Yêu cầu import không hợp lệ.',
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
    { error: 'Đã xảy ra lỗi hệ thống khi import câu hỏi.' },
    { status: 500 }
  );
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

    const req = bulkImportRequestSchema.parse(body);
    const preview = parseBulkQuestions(req.format, req.content);

    if (req.dryRun) {
      const payload: BulkImportCommitResult = {
        dryRun: true,
        importedCount: 0,
        validCount: preview.validItems.length,
        errorCount: preview.errors.length,
        validItems: preview.validItems,
        errors: preview.errors,
      };
      return NextResponse.json(payload, { status: 200 });
    }

    if (preview.validItems.length === 0) {
      return NextResponse.json(
        {
          error: 'Không có câu hỏi hợp lệ nào để nhập vào kho.',
          code: 'VALIDATION_ERROR',
          dryRun: false,
          importedCount: 0,
          validCount: 0,
          errorCount: preview.errors.length,
          validItems: [],
          errors: preview.errors,
        },
        { status: 400 }
      );
    }

    if (preview.validItems.length > MAX_BULK_IMPORT_ITEMS) {
      return NextResponse.json(
        {
          error: `Mỗi lần nhập hàng loạt chỉ hỗ trợ tối đa ${MAX_BULK_IMPORT_ITEMS} câu hỏi (hiện có ${preview.validItems.length} câu hợp lệ).`,
          code: 'VALIDATION_ERROR',
          dryRun: false,
          importedCount: 0,
          validCount: preview.validItems.length,
          errorCount: preview.errors.length,
          validItems: preview.validItems,
          errors: preview.errors,
        },
        { status: 400 }
      );
    }

    const createdItems = await bulkCreateQuestions(
      teacher.id,
      preview.validItems
    );

    const payload: BulkImportCommitResult = {
      dryRun: false,
      importedCount: createdItems.length,
      validCount: preview.validItems.length,
      errorCount: preview.errors.length,
      validItems: preview.validItems,
      createdItems,
      errors: preview.errors,
    };

    return NextResponse.json(payload, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
