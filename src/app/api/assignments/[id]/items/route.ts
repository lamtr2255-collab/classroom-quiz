import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { mapAuthErrorToResponse, requireTeacher } from '@/modules/auth';
import {
  AssignmentError,
  attachAssignmentItemsSchema,
  attachQuestionBankItemsToAssignment,
  removeAssignmentItem,
  removeAssignmentItemSchema,
  reorderAndUpdateAssignmentItems,
  reorderAssignmentItemsSchema,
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
        error: error.issues[0]?.message ?? 'Dữ liệu câu hỏi trong bài không hợp lệ.',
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
    { error: 'Đã xảy ra lỗi hệ thống khi xử lý câu hỏi của bài giao.' },
    { status: 500 }
  );
}

export async function POST(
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

    const parsed = attachAssignmentItemsSchema.parse(body);
    const items = await attachQuestionBankItemsToAssignment(
      teacher.id,
      id,
      parsed.items
    );

    return NextResponse.json({ items }, { status: 201 });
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

    const parsed = reorderAssignmentItemsSchema.parse(body);
    const items = await reorderAndUpdateAssignmentItems(
      teacher.id,
      id,
      parsed.updates
    );

    return NextResponse.json({ items }, { status: 200 });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(
  request: Request,
  context: RouteContext
): Promise<NextResponse> {
  try {
    const teacher = await requireTeacher();
    const { id } = await context.params;

    const { searchParams } = new URL(request.url);
    const queryItemId = searchParams.get('assignmentItemId')?.trim();

    let assignmentItemId = queryItemId;
    if (!assignmentItemId) {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return NextResponse.json(
          {
            error: 'Thiếu assignmentItemId để gỡ câu hỏi khỏi bài giao.',
            code: 'VALIDATION_ERROR',
          },
          { status: 400 }
        );
      }
      const parsed = removeAssignmentItemSchema.parse(body);
      assignmentItemId = parsed.assignmentItemId;
    }

    const result = await removeAssignmentItem(teacher.id, id, assignmentItemId);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleRouteError(error);
  }
}
