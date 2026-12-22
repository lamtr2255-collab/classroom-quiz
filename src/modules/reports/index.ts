import type { ClassProgressAnalytics } from '@/modules/teacher-analytics';
import {
  buildClassReportExcelBuffer,
  sanitizeExcelCellValue,
} from './excel-builder';
import { buildClassReportPdfBuffer } from './pdf-builder';
import {
  REPORT_FORMATS,
  REPORT_MIME_TYPES,
  buildContentDispositionHeader,
  buildSafeReportFilename,
  reportClassIdSchema,
  reportFormatSchema,
  type GeneratedReportFile,
  type ReportFormat,
} from './types';

export {
  REPORT_FORMATS,
  REPORT_MIME_TYPES,
  buildClassReportExcelBuffer,
  buildClassReportPdfBuffer,
  sanitizeExcelCellValue,
  buildContentDispositionHeader,
  buildSafeReportFilename,
  reportClassIdSchema,
  reportFormatSchema,
  type GeneratedReportFile,
  type ReportFormat,
};

export async function generateClassReportFile(
  analytics: ClassProgressAnalytics,
  format: ReportFormat
): Promise<GeneratedReportFile> {
  const buffer =
    format === 'pdf'
      ? await buildClassReportPdfBuffer(analytics)
      : await buildClassReportExcelBuffer(analytics);

  const filename = buildSafeReportFilename(
    analytics.classInfo.name,
    analytics.classInfo.joinCode,
    format,
    analytics.generatedAt
  );

  return {
    buffer,
    mimeType: REPORT_MIME_TYPES[format],
    filename,
  };
}
