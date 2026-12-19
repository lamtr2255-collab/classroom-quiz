import { z } from 'zod';

export const REPORT_FORMATS = ['xlsx', 'pdf'] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];

export const REPORT_MIME_TYPES: Record<ReportFormat, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
};

export interface GeneratedReportFile {
  buffer: Buffer;
  mimeType: string;
  filename: string;
}

export const reportClassIdSchema = z
  .string()
  .uuid('ID lớp học không hợp lệ.');

export const reportFormatSchema = z.enum(REPORT_FORMATS, {
  errorMap: () => ({
    message: 'Định dạng báo cáo chỉ hỗ trợ "xlsx" hoặc "pdf".',
  }),
});

function toAsciiSlug(input: string, maxLength: number): string {
  const transliterated = input
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const slug = transliterated
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');

  return slug;
}

function sanitizeJoinCode(joinCode: string): string {
  return joinCode
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 16);
}

function resolveDateStamp(generatedAt?: string): string {
  if (generatedAt) {
    const parsed = new Date(generatedAt);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }
  return new Date().toISOString().slice(0, 10);
}

/**
 * Produces an ASCII-safe, traversal-free report filename suitable for
 * HTTP Content-Disposition headers across all operating systems.
 */
export function buildSafeReportFilename(
  className: string,
  joinCode: string,
  format: ReportFormat,
  generatedAt?: string
): string {
  const safeSlug = toAsciiSlug(className, 48) || 'lop-hoc';
  const safeCode = sanitizeJoinCode(joinCode);
  const dateStamp = resolveDateStamp(generatedAt);
  const codeSegment = safeCode.length > 0 ? `-${safeCode}` : '';

  return `bao-cao-${safeSlug}${codeSegment}-${dateStamp}.${format}`;
}

export function buildContentDispositionHeader(filename: string): string {
  const sanitized = filename.replace(/[^a-zA-Z0-9._-]/g, '-');
  return `attachment; filename="${sanitized}"; filename*=UTF-8''${encodeURIComponent(sanitized)}`;
}

export function formatVietnameseDateTime(isoString: string | null): string {
  if (!isoString) return '—';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString;

  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(parsed);
  } catch {
    return parsed.toISOString().replace('T', ' ').slice(0, 16);
  }
}

export function formatItemTypeLabel(
  itemType: 'mcq' | 'true_false' | 'fill_blank'
): string {
  switch (itemType) {
    case 'mcq':
      return 'Trắc nghiệm 4 đáp án';
    case 'true_false':
      return 'Đúng / Sai';
    case 'fill_blank':
      return 'Điền từ';
  }
}

export function formatTopWrongFillBlankAnswers(
  entries: ReadonlyArray<{
    normalizedText: string;
    sampleRawText: string;
    count: number;
  }>
): string {
  if (entries.length === 0) return '—';
  return entries
    .map((entry) => {
      const display = (entry.sampleRawText || entry.normalizedText).trim();
      return `"${display}" (${entry.count})`;
    })
    .join(', ');
}

export function truncateReportText(text: string, maxLength: number): string {
  const compact = text.replace(/\s+/g, ' ').trim();
  if (compact.length <= maxLength) return compact;
  return `${compact.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}
