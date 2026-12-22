import ExcelJS from 'exceljs';
import type { ClassProgressAnalytics } from '@/modules/teacher-analytics';
import {
  formatItemTypeLabel,
  formatTopWrongFillBlankAnswers,
  formatVietnameseDateTime,
} from './types';

const COLOR_PRUSSIAN = 'FF13263A';
const COLOR_WHITE = 'FFFFFFFF';
const COLOR_SUBHEADER_BG = 'FFEAF1F8';
const COLOR_ZEBRA_BG = 'FFF8FAFC';
const COLOR_BORDER = 'FFD6DFE9';
const COLOR_CRIMSON_BG = 'FFFDEEEE';
const COLOR_CRIMSON_TEXT = 'FFBD2B2B';
const COLOR_MUTED_TEXT = 'FF4D6278';

const FONT_NAME = 'Calibri';

const FORMULA_INJECTION_RE = /^[\s\u0000-\u001F]*[=+\-@\t\r]/;

/**
 * Neutralizes Excel / Spreadsheet Formula Injection (CSV/DDE Injection).
 * Prefixes any string starting with (or having leading whitespace/control chars before)
 * `=`, `+`, `-`, `@`, `\t`, or `\r` with a single quote (`'`) so spreadsheets treat it
 * strictly as literal text.
 */
export function sanitizeExcelCellValue(value: string): string {
  if (value.length === 0) return value;
  if (FORMULA_INJECTION_RE.test(value)) {
    return `'${value}`;
  }
  return value;
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: COLOR_BORDER } },
  left: { style: 'thin', color: { argb: COLOR_BORDER } },
  bottom: { style: 'thin', color: { argb: COLOR_BORDER } },
  right: { style: 'thin', color: { argb: COLOR_BORDER } },
};

function styleHeaderRow(row: ExcelJS.Row, colCount: number): void {
  row.height = 28;
  for (let col = 1; col <= colCount; col += 1) {
    const cell = row.getCell(col);
    cell.font = {
      name: FONT_NAME,
      size: 10.5,
      bold: true,
      color: { argb: COLOR_WHITE },
    };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: COLOR_PRUSSIAN },
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: 'center',
      wrapText: true,
    };
    cell.border = THIN_BORDER;
  }
}

function styleDataRowBase(
  row: ExcelJS.Row,
  colCount: number,
  isZebra: boolean
): void {
  for (let col = 1; col <= colCount; col += 1) {
    const cell = row.getCell(col);
    cell.font = {
      name: FONT_NAME,
      size: 10,
      color: { argb: COLOR_PRUSSIAN },
    };
    if (isZebra) {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: COLOR_ZEBRA_BG },
      };
    }
    cell.alignment = {
      vertical: 'middle',
      wrapText: true,
    };
    cell.border = THIN_BORDER;
  }
}

function applyCrimsonHighlight(cell: ExcelJS.Cell): void {
  cell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: COLOR_CRIMSON_BG },
  };
  cell.font = {
    name: FONT_NAME,
    size: 10,
    bold: true,
    color: { argb: COLOR_CRIMSON_TEXT },
  };
}

function applyMutedStyle(cell: ExcelJS.Cell): void {
  cell.font = {
    name: FONT_NAME,
    size: 10,
    italic: true,
    color: { argb: COLOR_MUTED_TEXT },
  };
}

function buildOverviewSheet(
  workbook: ExcelJS.Workbook,
  analytics: ClassProgressAnalytics
): void {
  const sheet = workbook.addWorksheet('Tổng quan lớp', {
    views: [{ showGridLines: true }],
  });

  sheet.columns = [
    { width: 32 },
    { width: 38 },
    { width: 36 },
  ];

  // Title banner
  sheet.mergeCells('A1:C1');
  const titleCell = sheet.getCell('A1');
  titleCell.value = 'BÁO CÁO TIẾN ĐỘ HỌC TẬP LỚP HỌC';
  titleCell.font = {
    name: FONT_NAME,
    size: 14,
    bold: true,
    color: { argb: COLOR_WHITE },
  };
  titleCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: COLOR_PRUSSIAN },
  };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.getRow(1).height = 32;

  // Class info section header
  sheet.mergeCells('A3:C3');
  const infoSectionCell = sheet.getCell('A3');
  infoSectionCell.value = '1. Thông tin lớp học';
  infoSectionCell.font = {
    name: FONT_NAME,
    size: 11,
    bold: true,
    color: { argb: COLOR_PRUSSIAN },
  };
  infoSectionCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: COLOR_SUBHEADER_BG },
  };
  infoSectionCell.alignment = { vertical: 'middle', horizontal: 'left' };
  infoSectionCell.border = THIN_BORDER;
  sheet.getRow(3).height = 24;

  const metadataRows: Array<[string, string]> = [
    ['Tên lớp', sanitizeExcelCellValue(analytics.classInfo.name)],
    [
      'Môn học',
      sanitizeExcelCellValue(analytics.classInfo.subject || 'Chưa cập nhật'),
    ],
    ['Mã lớp', sanitizeExcelCellValue(analytics.classInfo.joinCode)],
    ['Giảng viên', sanitizeExcelCellValue(analytics.classInfo.teacherName)],
    ['Ngày xuất báo cáo', formatVietnameseDateTime(analytics.generatedAt)],
  ];

  metadataRows.forEach(([label, value], index) => {
    const row = sheet.addRow([label, value, '']);
    sheet.mergeCells(row.number, 2, row.number, 3);
    row.height = 22;
    styleDataRowBase(row, 3, index % 2 === 1);
    row.getCell(1).font = {
      name: FONT_NAME,
      size: 10,
      bold: true,
      color: { argb: COLOR_PRUSSIAN },
    };
  });

  sheet.addRow([]);

  // KPI section header
  const kpiTitleRow = sheet.addRow(['2. Chỉ số tổng hợp lớp học (KPI)', '', '']);
  sheet.mergeCells(kpiTitleRow.number, 1, kpiTitleRow.number, 3);
  kpiTitleRow.height = 24;
  const kpiTitleCell = kpiTitleRow.getCell(1);
  kpiTitleCell.font = {
    name: FONT_NAME,
    size: 11,
    bold: true,
    color: { argb: COLOR_PRUSSIAN },
  };
  kpiTitleCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: COLOR_SUBHEADER_BG },
  };
  kpiTitleCell.alignment = { vertical: 'middle', horizontal: 'left' };
  kpiTitleCell.border = THIN_BORDER;

  const kpiHeaderRow = sheet.addRow(['Chỉ số', 'Giá trị', 'Ghi chú']);
  styleHeaderRow(kpiHeaderRow, 3);

  const { summary } = analytics;
  const kpiRows: Array<{
    label: string;
    value: number | string;
    numFmt?: string;
    note: string;
    highlightCrimson?: boolean;
  }> = [
    {
      label: 'Sĩ số',
      value: summary.totalStudents,
      numFmt: '0',
      note: 'Tổng số học viên đang tham gia lớp',
    },
    {
      label: 'Số bài đã phát hành',
      value: summary.totalPublishedAssignments,
      numFmt: '0',
      note: 'Bao gồm luyện tập, kiểm tra, flashcard và hỗn hợp',
    },
    {
      label: 'Điểm trung bình lớp',
      value:
        summary.averageClassScore10 !== null
          ? summary.averageClassScore10
          : 'Chưa có dữ liệu',
      numFmt: summary.averageClassScore10 !== null ? '0.00' : undefined,
      note: 'Thang điểm 10 (không trộn Flashcard)',
      highlightCrimson:
        summary.averageClassScore10 !== null &&
        summary.averageClassScore10 < 5.0,
    },
    {
      label: 'Tỷ lệ hoàn thành TB',
      value: summary.averageCompletionPercent,
      numFmt: '0.0"%"',
      note: 'Trung bình tỷ lệ hoàn thành bài đã phát hành',
    },
    {
      label: 'Tỷ lệ thuộc Flashcard TB',
      value: summary.averageFlashcardMasteryPercent,
      numFmt: '0.0"%"',
      note: 'Tính theo tiến độ SRS (thẻ đạt mức Đã thuộc)',
    },
    {
      label: 'Số SV chưa làm bài',
      value: summary.notStartedCount,
      numFmt: '0',
      note: 'Học viên chưa hoàn thành bất kỳ bài giao nào',
    },
    {
      label: 'Số SV dưới 5.0',
      value: summary.belowPassingCount,
      numFmt: '0',
      note: 'Học viên có điểm trung bình cao nhất < 5.0',
      highlightCrimson: summary.belowPassingCount > 0,
    },
  ];

  kpiRows.forEach((item, index) => {
    const row = sheet.addRow([item.label, item.value, item.note]);
    row.height = 22;
    styleDataRowBase(row, 3, index % 2 === 1);

    const labelCell = row.getCell(1);
    labelCell.font = {
      name: FONT_NAME,
      size: 10,
      bold: true,
      color: { argb: COLOR_PRUSSIAN },
    };

    const valueCell = row.getCell(2);
    valueCell.alignment = {
      vertical: 'middle',
      horizontal: typeof item.value === 'number' ? 'right' : 'center',
      wrapText: true,
    };
    if (item.numFmt) {
      valueCell.numFmt = item.numFmt;
    }
    if (typeof item.value === 'string') {
      applyMutedStyle(valueCell);
    }
    if (item.highlightCrimson) {
      applyCrimsonHighlight(valueCell);
    }

    row.getCell(3).font = {
      name: FONT_NAME,
      size: 9.5,
      color: { argb: COLOR_MUTED_TEXT },
    };
  });
}

function buildScoreboardSheet(
  workbook: ExcelJS.Workbook,
  analytics: ClassProgressAnalytics
): void {
  const sheet = workbook.addWorksheet('Bảng điểm học viên', {
    views: [{ state: 'frozen', ySplit: 1, showGridLines: true }],
  });

  const gradableAssignments = analytics.assignments.filter(
    (assignment) => assignment.isPublished && assignment.gradableItemCount > 0
  );

  const headers = [
    'STT',
    'Họ và tên',
    'MSSV',
    'Email',
    'Hoàn thành',
    'Tỷ lệ (%)',
    'Điểm TB (thang 10)',
    ...gradableAssignments.map((assignment) =>
      sanitizeExcelCellValue(assignment.title)
    ),
  ];

  sheet.columns = [
    { width: 7 },
    { width: 26 },
    { width: 15 },
    { width: 28 },
    { width: 14 },
    { width: 13 },
    { width: 18 },
    ...gradableAssignments.map((assignment) => ({
      width: Math.min(28, Math.max(16, assignment.title.length + 2)),
    })),
  ];

  const headerRow = sheet.addRow(headers);
  styleHeaderRow(headerRow, headers.length);

  if (analytics.students.length === 0) {
    const emptyRow = sheet.addRow(['Chưa có học viên nào trong lớp.']);
    sheet.mergeCells(emptyRow.number, 1, emptyRow.number, headers.length);
    emptyRow.height = 24;
    styleDataRowBase(emptyRow, headers.length, false);
    applyMutedStyle(emptyRow.getCell(1));
    emptyRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
    return;
  }

  analytics.students.forEach((student, index) => {
    const dynamicValues: Array<number | string> = gradableAssignments.map(
      (assignment) => {
        const cellData = student.cells[assignment.assignmentId];
        if (!cellData || cellData.bestScore10 === null) {
          return 'Chưa làm';
        }
        return cellData.bestScore10;
      }
    );

    const rowValues: Array<number | string> = [
      index + 1,
      sanitizeExcelCellValue(student.fullName),
      sanitizeExcelCellValue(student.studentCode ?? '—'),
      sanitizeExcelCellValue(student.email),
      `${student.completedAssignments}/${student.totalPublishedAssignments}`,
      student.completionPercent,
      student.averageBestScore10 !== null
        ? student.averageBestScore10
        : 'Chưa làm',
      ...dynamicValues,
    ];

    const row = sheet.addRow(rowValues);
    row.height = 22;
    styleDataRowBase(row, headers.length, index % 2 === 1);

    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
    row.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' };
    row.getCell(5).alignment = { vertical: 'middle', horizontal: 'center' };

    const pctCell = row.getCell(6);
    pctCell.numFmt = '0.0';
    pctCell.alignment = { vertical: 'middle', horizontal: 'right' };

    const avgCell = row.getCell(7);
    if (student.averageBestScore10 !== null) {
      avgCell.numFmt = '0.00';
      avgCell.alignment = { vertical: 'middle', horizontal: 'right' };
      if (student.averageBestScore10 < 5.0) {
        applyCrimsonHighlight(avgCell);
      }
    } else {
      avgCell.alignment = { vertical: 'middle', horizontal: 'center' };
      applyMutedStyle(avgCell);
    }

    gradableAssignments.forEach((assignment, assignmentIdx) => {
      const colIndex = 8 + assignmentIdx;
      const scoreCell = row.getCell(colIndex);
      const cellData = student.cells[assignment.assignmentId];
      if (cellData && cellData.bestScore10 !== null) {
        scoreCell.numFmt = '0.00';
        scoreCell.alignment = { vertical: 'middle', horizontal: 'right' };
        if (cellData.bestScore10 < 5.0) {
          applyCrimsonHighlight(scoreCell);
        }
      } else {
        scoreCell.alignment = { vertical: 'middle', horizontal: 'center' };
        applyMutedStyle(scoreCell);
      }
    });
  });

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: headers.length },
  };
}

function buildFlashcardSheet(
  workbook: ExcelJS.Workbook,
  analytics: ClassProgressAnalytics
): void {
  const sheet = workbook.addWorksheet('Tiến độ Flashcard', {
    views: [{ state: 'frozen', ySplit: 1, showGridLines: true }],
  });

  const flashcardAssignments = analytics.assignments.filter(
    (assignment) =>
      assignment.isPublished &&
      (assignment.flashcardItemCount > 0 ||
        assignment.mode === 'flashcard_deck')
  );

  const headers = [
    'STT',
    'Họ và tên',
    'MSSV',
    'Thẻ đã thuộc',
    'Tổng số thẻ',
    'Tỷ lệ thuộc (%)',
    ...flashcardAssignments.map((assignment) =>
      sanitizeExcelCellValue(assignment.title)
    ),
  ];

  sheet.columns = [
    { width: 7 },
    { width: 26 },
    { width: 15 },
    { width: 15 },
    { width: 14 },
    { width: 16 },
    ...flashcardAssignments.map((assignment) => ({
      width: Math.min(28, Math.max(18, assignment.title.length + 2)),
    })),
  ];

  const headerRow = sheet.addRow(headers);
  styleHeaderRow(headerRow, headers.length);

  if (analytics.students.length === 0) {
    const emptyRow = sheet.addRow(['Chưa có học viên nào trong lớp.']);
    sheet.mergeCells(emptyRow.number, 1, emptyRow.number, headers.length);
    emptyRow.height = 24;
    styleDataRowBase(emptyRow, headers.length, false);
    applyMutedStyle(emptyRow.getCell(1));
    emptyRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
    return;
  }

  analytics.students.forEach((student, index) => {
    const deckColumns = flashcardAssignments.map((assignment) => {
      const cellData = student.cells[assignment.assignmentId];
      if (!cellData) {
        return `0/${assignment.flashcardItemCount} (0.0%)`;
      }
      const total = cellData.flashcardTotal;
      const mastered = cellData.flashcardMastered;
      const pct = cellData.flashcardMasteryPercent.toFixed(1);
      return `${mastered}/${total} (${pct}%)`;
    });

    const row = sheet.addRow([
      index + 1,
      sanitizeExcelCellValue(student.fullName),
      sanitizeExcelCellValue(student.studentCode ?? '—'),
      student.flashcardMasteredTotal,
      student.flashcardTotal,
      student.flashcardMasteryPercent,
      ...deckColumns,
    ]);

    row.height = 22;
    styleDataRowBase(row, headers.length, index % 2 === 1);

    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
    row.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' };

    const masteredCell = row.getCell(4);
    masteredCell.numFmt = '0';
    masteredCell.alignment = { vertical: 'middle', horizontal: 'right' };

    const totalCell = row.getCell(5);
    totalCell.numFmt = '0';
    totalCell.alignment = { vertical: 'middle', horizontal: 'right' };

    const pctCell = row.getCell(6);
    pctCell.numFmt = '0.0';
    pctCell.alignment = { vertical: 'middle', horizontal: 'right' };

    for (let col = 7; col <= headers.length; col += 1) {
      row.getCell(col).alignment = { vertical: 'middle', horizontal: 'center' };
    }
  });
}

function buildItemAnalysisSheet(
  workbook: ExcelJS.Workbook,
  analytics: ClassProgressAnalytics
): void {
  const sheet = workbook.addWorksheet('Phân tích câu hỏi', {
    views: [{ state: 'frozen', ySplit: 1, showGridLines: true }],
  });

  const headers = [
    'STT',
    'Bài giao',
    'Dạng câu',
    'Nội dung câu hỏi',
    'Lượt trả lời',
    'Đúng',
    'Sai',
    'Tỷ lệ sai (%)',
    'Từ gõ sai phổ biến (Điền từ)',
  ];

  sheet.columns = [
    { width: 7 },
    { width: 26 },
    { width: 22 },
    { width: 48 },
    { width: 13 },
    { width: 10 },
    { width: 10 },
    { width: 15 },
    { width: 34 },
  ];

  const headerRow = sheet.addRow(headers);
  styleHeaderRow(headerRow, headers.length);

  if (analytics.itemAnalysis.length === 0) {
    const emptyRow = sheet.addRow(['Chưa có dữ liệu phân tích câu hỏi.']);
    sheet.mergeCells(emptyRow.number, 1, emptyRow.number, headers.length);
    emptyRow.height = 24;
    styleDataRowBase(emptyRow, headers.length, false);
    applyMutedStyle(emptyRow.getCell(1));
    emptyRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
    return;
  }

  analytics.itemAnalysis.forEach((item, index) => {
    const wrongFillBlankSummary =
      item.itemType === 'fill_blank'
        ? sanitizeExcelCellValue(
            formatTopWrongFillBlankAnswers(
              item.topWrongFillBlankAnswers.map((entry) => ({
                ...entry,
                sampleRawText: sanitizeExcelCellValue(entry.sampleRawText),
              }))
            )
          )
        : '—';

    const row = sheet.addRow([
      index + 1,
      sanitizeExcelCellValue(item.assignmentTitle),
      formatItemTypeLabel(item.itemType),
      sanitizeExcelCellValue(item.promptSnapshot),
      item.totalAttempts,
      item.correctCount,
      item.wrongCount,
      item.wrongRatePercent,
      wrongFillBlankSummary,
    ]);

    row.height = 28;
    styleDataRowBase(row, headers.length, index % 2 === 1);

    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
    row.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' };

    for (const numCol of [5, 6, 7]) {
      const cell = row.getCell(numCol);
      cell.numFmt = '0';
      cell.alignment = { vertical: 'middle', horizontal: 'right' };
    }

    const wrongRateCell = row.getCell(8);
    wrongRateCell.numFmt = '0.0';
    wrongRateCell.alignment = { vertical: 'middle', horizontal: 'right' };
    if (item.totalAttempts > 0 && item.wrongRatePercent >= 50) {
      applyCrimsonHighlight(wrongRateCell);
    }

    const wrongTermsCell = row.getCell(9);
    if (wrongFillBlankSummary === '—') {
      wrongTermsCell.alignment = { vertical: 'middle', horizontal: 'center' };
      applyMutedStyle(wrongTermsCell);
    }
  });
}

export async function buildClassReportExcelBuffer(
  analytics: ClassProgressAnalytics
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Classroom Quiz';
  workbook.lastModifiedBy = sanitizeExcelCellValue(
    analytics.classInfo.teacherName || 'Classroom Quiz'
  );

  const generatedDate = new Date(analytics.generatedAt);
  workbook.created = Number.isNaN(generatedDate.getTime())
    ? new Date()
    : generatedDate;
  workbook.modified = workbook.created;

  buildOverviewSheet(workbook, analytics);
  buildScoreboardSheet(workbook, analytics);
  buildFlashcardSheet(workbook, analytics);
  buildItemAnalysisSheet(workbook, analytics);

  const rawBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(rawBuffer);
}
