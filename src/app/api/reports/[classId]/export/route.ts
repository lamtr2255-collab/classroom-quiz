import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { mapAuthErrorToResponse, requireTeacher } from '@/modules/auth';
import {
  buildContentDispositionHeader,
  generateClassReportFile,
  reportClassIdSchema,
  reportFormatSchema,
} from '@/modules/reports';
import {
  TeacherAnalyticsError,
  getClassProgressAnalytics,
} from '@/modules/teacher-analytics';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ classId: string }>;
}

function handleRouteError(error: unknown): NextResponse {
  const authResponse = mapAuthErrorToResponse(error);
  if (authResponse) return authResponse;

  if (error instanceof TeacherAnalyticsError) {
    return NextResponse.json(
      {
        error: error.message,
        code: error.code,
      },
      { status: error.status }
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error:
          error.issues[0]?.message ?? 'Tham số xuất báo cáo không hợp lệ.',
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
    { error: 'Đã xảy ra lỗi hệ thống khi xuất báo cáo lớp học.' },
    { status: 500 }
  );
}

export async function GET(
  request: Request,
  context: RouteContext
): Promise<NextResponse> {
  try {
    const teacher = await requireTeacher();
    const { classId: rawClassId } = await context.params;
    const classId = reportClassIdSchema.parse(rawClassId);

    const { searchParams } = new URL(request.url);
    const rawFormat = searchParams.get('format')?.trim().toLowerCase() || 'xlsx';
    const format = reportFormatSchema.parse(rawFormat);

    const analytics = await getClassProgressAnalytics(teacher.id, classId);
    const file = await generateClassReportFile(analytics, format);

    return new NextResponse(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        'Content-Type': file.mimeType,
        'Content-Disposition': buildContentDispositionHeader(file.filename),
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
