import * as pdfmakeModule from 'pdfmake';
import vfsFontsModule from 'pdfmake/build/vfs_fonts';
import type {
  Content,
  CustomTableLayout,
  TableCell,
  TDocumentDefinitions,
} from 'pdfmake/interfaces';
import type { ClassProgressAnalytics } from '@/modules/teacher-analytics';
import {
  formatItemTypeLabel,
  formatTopWrongFillBlankAnswers,
  formatVietnameseDateTime,
  truncateReportText,
} from './types';

interface PdfFontBuffers {
  normal: Buffer;
  bold: Buffer;
  italics: Buffer;
  bolditalics: Buffer;
}

interface PdfKitStreamDocument {
  on(event: 'data', listener: (chunk: Buffer | Uint8Array) => void): void;
  on(event: 'end', listener: () => void): void;
  on(event: 'error', listener: (error: Error) => void): void;
  end(): void;
}

interface PdfPrinterInstance {
  createPdfKitDocument(
    docDefinition: TDocumentDefinitions
  ): PdfKitStreamDocument;
}

type PdfPrinterConstructor = new (
  fonts: Record<string, PdfFontBuffers>
) => PdfPrinterInstance;

const COLOR_PRUSSIAN = '#13263A';
const COLOR_SECONDARY = '#4D6278';
const COLOR_COBALT = '#1A569E';
const COLOR_BORDER = '#D6DFE9';
const COLOR_SURFACE = '#F4F6F9';
const COLOR_ZEBRA = '#F8FAFC';
const COLOR_CRIMSON_BG = '#FDEEEE';
const COLOR_CRIMSON_TEXT = '#BD2B2B';
const COLOR_CORRECT_TEXT = '#147A53';
const COLOR_WARN_TEXT = '#B4690E';

let cachedPrinter: PdfPrinterInstance | null = null;

function resolvePdfPrinterConstructor(): PdfPrinterConstructor {
  const namespaceObj = pdfmakeModule as unknown as { default?: unknown };
  const candidate =
    typeof namespaceObj.default === 'function'
      ? namespaceObj.default
      : typeof pdfmakeModule === 'function'
        ? pdfmakeModule
        : null;

  if (!candidate) {
    throw new Error(
      'Không thể khởi tạo PdfPrinter từ gói pdfmake trong môi trường Node.'
    );
  }

  return candidate as PdfPrinterConstructor;
}

function resolveVfsFontMap(): Record<string, string> {
  const raw = vfsFontsModule as unknown as Record<string, unknown>;
  if (typeof raw['Roboto-Regular.ttf'] === 'string') {
    return raw as Record<string, string>;
  }

  const nestedDefault = raw.default;
  if (
    nestedDefault &&
    typeof nestedDefault === 'object' &&
    typeof (nestedDefault as Record<string, unknown>)['Roboto-Regular.ttf'] ===
      'string'
  ) {
    return nestedDefault as Record<string, string>;
  }

  throw new Error(
    'Không tìm thấy dữ liệu font Roboto Unicode trong pdfmake/build/vfs_fonts.'
  );
}

function getUnicodePdfPrinter(): PdfPrinterInstance {
  if (cachedPrinter) return cachedPrinter;

  const PdfPrinter = resolvePdfPrinterConstructor();
  const vfs = resolveVfsFontMap();

  const regular = vfs['Roboto-Regular.ttf'];
  const medium = vfs['Roboto-Medium.ttf'];
  const italic = vfs['Roboto-Italic.ttf'];
  const mediumItalic = vfs['Roboto-MediumItalic.ttf'];

  if (!regular || !medium || !italic || !mediumItalic) {
    throw new Error(
      'Thiếu biến thể font Roboto TTF nhúng trong pdfmake/build/vfs_fonts.'
    );
  }

  cachedPrinter = new PdfPrinter({
    Roboto: {
      normal: Buffer.from(regular, 'base64'),
      bold: Buffer.from(medium, 'base64'),
      italics: Buffer.from(italic, 'base64'),
      bolditalics: Buffer.from(mediumItalic, 'base64'),
    },
  });

  return cachedPrinter;
}

const ACADEMIC_TABLE_LAYOUT: CustomTableLayout = {
  hLineWidth: (i, node) =>
    i === 0 || i === 1 || i === node.table.body.length ? 0.8 : 0.4,
  vLineWidth: () => 0.4,
  hLineColor: (i) => (i <= 1 ? COLOR_PRUSSIAN : COLOR_BORDER),
  vLineColor: () => COLOR_BORDER,
  paddingLeft: () => 6,
  paddingRight: () => 6,
  paddingTop: () => 4.5,
  paddingBottom: () => 4.5,
};

const KPI_GRID_LAYOUT: CustomTableLayout = {
  hLineWidth: () => 0.6,
  vLineWidth: () => 0.6,
  hLineColor: () => COLOR_BORDER,
  vLineColor: () => COLOR_BORDER,
  paddingLeft: () => 10,
  paddingRight: () => 10,
  paddingTop: () => 7,
  paddingBottom: () => 7,
};

function makeHeaderCell(
  text: string,
  alignment: 'left' | 'center' | 'right' = 'center'
): TableCell {
  return {
    text,
    bold: true,
    fontSize: 8.5,
    color: '#FFFFFF',
    fillColor: COLOR_PRUSSIAN,
    alignment,
  };
}

function makeKpiCell(
  label: string,
  value: string,
  valueColor: string = COLOR_PRUSSIAN
): TableCell {
  return {
    fillColor: COLOR_SURFACE,
    stack: [
      {
        text: label,
        fontSize: 8,
        color: COLOR_SECONDARY,
        margin: [0, 0, 0, 2],
      },
      {
        text: value,
        fontSize: 12,
        bold: true,
        color: valueColor,
      },
    ],
  };
}

function resolveStudentStatus(
  student: ClassProgressAnalytics['students'][number]
): { label: string; color: string } {
  if (
    student.totalPublishedAssignments > 0 &&
    student.completedAssignments === 0 &&
    student.averageBestScore10 === null
  ) {
    return { label: 'Chưa làm bài', color: COLOR_WARN_TEXT };
  }

  if (student.averageBestScore10 !== null && student.averageBestScore10 < 5.0) {
    return { label: 'Dưới 5.0 (Cần ôn)', color: COLOR_CRIMSON_TEXT };
  }

  if (
    student.totalPublishedAssignments > 0 &&
    student.completedAssignments >= student.totalPublishedAssignments
  ) {
    return { label: 'Hoàn thành', color: COLOR_CORRECT_TEXT };
  }

  return { label: 'Đang tiến hành', color: COLOR_COBALT };
}

function buildStudentTableSection(analytics: ClassProgressAnalytics): Content[] {
  const sectionHeading: Content = {
    text: '1. Bảng tổng hợp tiến độ & điểm học viên',
    style: 'sectionHeading',
    margin: [0, 14, 0, 6],
  };

  if (analytics.students.length === 0) {
    return [
      sectionHeading,
      {
        text: 'Chưa có học viên nào tham gia lớp học này.',
        italics: true,
        color: COLOR_SECONDARY,
        margin: [0, 0, 0, 8],
      },
    ];
  }

  const body: TableCell[][] = [
    [
      makeHeaderCell('STT', 'center'),
      makeHeaderCell('Họ và tên', 'left'),
      makeHeaderCell('MSSV', 'center'),
      makeHeaderCell('Hoàn thành', 'center'),
      makeHeaderCell('Điểm TB', 'center'),
      makeHeaderCell('Flashcard (%)', 'center'),
      makeHeaderCell('Trạng thái', 'center'),
    ],
  ];

  analytics.students.forEach((student, index) => {
    const zebraFill = index % 2 === 1 ? COLOR_ZEBRA : undefined;
    const isBelowPassing =
      student.averageBestScore10 !== null && student.averageBestScore10 < 5.0;
    const status = resolveStudentStatus(student);

    const flashcardSummary =
      student.flashcardTotal > 0
        ? `${student.flashcardMasteryPercent.toFixed(1)}% (${student.flashcardMasteredTotal}/${student.flashcardTotal})`
        : '—';

    body.push([
      {
        text: String(index + 1),
        alignment: 'center',
        fillColor: zebraFill,
      },
      {
        text: student.fullName,
        bold: true,
        fillColor: zebraFill,
      },
      {
        text: student.studentCode ?? '—',
        alignment: 'center',
        color: student.studentCode ? COLOR_PRUSSIAN : COLOR_SECONDARY,
        fillColor: zebraFill,
      },
      {
        text: `${student.completedAssignments}/${student.totalPublishedAssignments} (${student.completionPercent.toFixed(0)}%)`,
        alignment: 'center',
        fillColor: zebraFill,
      },
      {
        text:
          student.averageBestScore10 !== null
            ? student.averageBestScore10.toFixed(2)
            : 'Chưa làm',
        alignment: 'center',
        bold: isBelowPassing,
        italics: student.averageBestScore10 === null,
        color: isBelowPassing
          ? COLOR_CRIMSON_TEXT
          : student.averageBestScore10 === null
            ? COLOR_SECONDARY
            : COLOR_PRUSSIAN,
        fillColor: isBelowPassing ? COLOR_CRIMSON_BG : zebraFill,
      },
      {
        text: flashcardSummary,
        alignment: 'center',
        color: student.flashcardTotal > 0 ? COLOR_PRUSSIAN : COLOR_SECONDARY,
        fillColor: zebraFill,
      },
      {
        text: status.label,
        alignment: 'center',
        bold: true,
        color: status.color,
        fillColor: zebraFill,
      },
    ]);
  });

  return [
    sectionHeading,
    {
      table: {
        headerRows: 1,
        dontBreakRows: true,
        widths: [28, '*', 74, 88, 64, 92, 96],
        body,
      },
      layout: ACADEMIC_TABLE_LAYOUT,
    },
  ];
}

function buildItemAnalysisSection(analytics: ClassProgressAnalytics): Content[] {
  const sectionHeading: Content = {
    text: '2. Top câu hỏi sai nhiều nhất',
    style: 'sectionHeading',
    margin: [0, 14, 0, 6],
  };

  if (analytics.itemAnalysis.length === 0) {
    return [
      sectionHeading,
      {
        text: 'Chưa có dữ liệu phân tích câu hỏi nào.',
        italics: true,
        color: COLOR_SECONDARY,
      },
    ];
  }

  const topItems = [...analytics.itemAnalysis]
    .sort((a, b) => {
      if (b.wrongRatePercent !== a.wrongRatePercent) {
        return b.wrongRatePercent - a.wrongRatePercent;
      }
      return b.wrongCount - a.wrongCount;
    })
    .slice(0, 15);

  const body: TableCell[][] = [
    [
      makeHeaderCell('STT', 'center'),
      makeHeaderCell('Bài giao', 'left'),
      makeHeaderCell('Dạng câu', 'center'),
      makeHeaderCell('Nội dung câu hỏi (tóm tắt)', 'left'),
      makeHeaderCell('Sai / Tổng', 'center'),
      makeHeaderCell('Tỷ lệ sai', 'center'),
      makeHeaderCell('Từ gõ sai phổ biến (Điền từ)', 'left'),
    ],
  ];

  topItems.forEach((item, index) => {
    const zebraFill = index % 2 === 1 ? COLOR_ZEBRA : undefined;
    const isHighWrongRate =
      item.totalAttempts > 0 && item.wrongRatePercent >= 50;
    const wrongFillBlankText =
      item.itemType === 'fill_blank'
        ? formatTopWrongFillBlankAnswers(item.topWrongFillBlankAnswers)
        : '—';

    body.push([
      {
        text: String(index + 1),
        alignment: 'center',
        fillColor: zebraFill,
      },
      {
        text: truncateReportText(item.assignmentTitle, 44),
        fillColor: zebraFill,
      },
      {
        text: formatItemTypeLabel(item.itemType),
        alignment: 'center',
        fillColor: zebraFill,
      },
      {
        text: truncateReportText(item.promptSnapshot, 150),
        fillColor: zebraFill,
      },
      {
        text: `${item.wrongCount}/${item.totalAttempts}`,
        alignment: 'center',
        fillColor: zebraFill,
      },
      {
        text: `${item.wrongRatePercent.toFixed(1)}%`,
        alignment: 'center',
        bold: isHighWrongRate,
        color: isHighWrongRate ? COLOR_CRIMSON_TEXT : COLOR_PRUSSIAN,
        fillColor: isHighWrongRate ? COLOR_CRIMSON_BG : zebraFill,
      },
      {
        text: truncateReportText(wrongFillBlankText, 95),
        alignment: wrongFillBlankText === '—' ? 'center' : 'left',
        color: wrongFillBlankText === '—' ? COLOR_SECONDARY : COLOR_PRUSSIAN,
        fillColor: zebraFill,
      },
    ]);
  });

  return [
    sectionHeading,
    {
      table: {
        headerRows: 1,
        dontBreakRows: true,
        widths: [26, 110, 86, '*', 56, 56, 150],
        body,
      },
      layout: ACADEMIC_TABLE_LAYOUT,
    },
  ];
}

function buildDocumentDefinition(
  analytics: ClassProgressAnalytics
): TDocumentDefinitions {
  const { classInfo, summary } = analytics;
  const formattedExportTime = formatVietnameseDateTime(analytics.generatedAt);
  const avgScoreText =
    summary.averageClassScore10 !== null
      ? `${summary.averageClassScore10.toFixed(2)} / 10`
      : 'Chưa có dữ liệu';
  const avgScoreColor =
    summary.averageClassScore10 !== null && summary.averageClassScore10 < 5.0
      ? COLOR_CRIMSON_TEXT
      : summary.averageClassScore10 !== null &&
          summary.averageClassScore10 >= 8.0
        ? COLOR_CORRECT_TEXT
        : COLOR_PRUSSIAN;

  const headerBand: Content = {
    table: {
      widths: ['*'],
      body: [
        [
          {
            fillColor: COLOR_PRUSSIAN,
            margin: [8, 8, 8, 8],
            stack: [
              {
                text: 'BÁO CÁO TIẾN ĐỘ HỌC TẬP LỚP HỌC',
                fontSize: 15,
                bold: true,
                color: '#FFFFFF',
                margin: [0, 0, 0, 4],
              },
              {
                text: `${classInfo.name}  •  Môn học: ${classInfo.subject || 'Chưa cập nhật'}  •  Mã lớp: ${classInfo.joinCode}`,
                fontSize: 9.5,
                color: '#E2E8F0',
                margin: [0, 0, 0, 2],
              },
              {
                text: `Giảng viên: ${classInfo.teacherName}  •  Xuất báo cáo lúc: ${formattedExportTime}`,
                fontSize: 8.5,
                color: '#CBD5E1',
              },
            ],
          },
        ],
      ],
    },
    layout: 'noBorders',
    margin: [0, 0, 0, 10],
  };

  const kpiGrid: Content = {
    table: {
      widths: ['*', '*', '*'],
      body: [
        [
          makeKpiCell(
            'Sĩ số / Bài đã phát hành',
            `${summary.totalStudents} học viên · ${summary.totalPublishedAssignments} bài`
          ),
          makeKpiCell(
            'Điểm trung bình lớp',
            avgScoreText,
            avgScoreColor
          ),
          makeKpiCell(
            'Tỷ lệ hoàn thành trung bình',
            `${summary.averageCompletionPercent.toFixed(1)}%`,
            COLOR_COBALT
          ),
        ],
        [
          makeKpiCell(
            'Tỷ lệ thuộc Flashcard TB',
            `${summary.averageFlashcardMasteryPercent.toFixed(1)}%`,
            COLOR_CORRECT_TEXT
          ),
          makeKpiCell(
            'Học viên chưa làm bài',
            `${summary.notStartedCount} học viên`,
            summary.notStartedCount > 0 ? COLOR_WARN_TEXT : COLOR_PRUSSIAN
          ),
          makeKpiCell(
            'Học viên điểm TB dưới 5.0',
            `${summary.belowPassingCount} học viên`,
            summary.belowPassingCount > 0 ? COLOR_CRIMSON_TEXT : COLOR_PRUSSIAN
          ),
        ],
      ],
    },
    layout: KPI_GRID_LAYOUT,
  };

  return {
    pageSize: 'A4',
    pageOrientation: 'landscape',
    pageMargins: [28, 28, 28, 36],
    info: {
      title: `Báo cáo tiến độ lớp ${classInfo.name}`,
      author: classInfo.teacherName || 'Classroom Quiz',
      subject: classInfo.subject || 'Báo cáo tiến độ học tập',
      creator: 'Classroom Quiz',
    },
    defaultStyle: {
      font: 'Roboto',
      fontSize: 8.5,
      color: COLOR_PRUSSIAN,
      lineHeight: 1.25,
    },
    styles: {
      sectionHeading: {
        fontSize: 11,
        bold: true,
        color: COLOR_PRUSSIAN,
      },
    },
    footer: (currentPage: number, pageCount: number): Content => ({
      columns: [
        {
          text: `Classroom Quiz · ${classInfo.name} (${classInfo.joinCode})`,
          fontSize: 8,
          color: COLOR_SECONDARY,
          alignment: 'left',
        },
        {
          text: `Trang ${currentPage} / ${pageCount}`,
          fontSize: 8,
          bold: true,
          color: COLOR_SECONDARY,
          alignment: 'right',
        },
      ],
      margin: [28, 8, 28, 0],
    }),
    content: [
      headerBand,
      kpiGrid,
      ...buildStudentTableSection(analytics),
      ...buildItemAnalysisSection(analytics),
    ],
  };
}

export async function buildClassReportPdfBuffer(
  analytics: ClassProgressAnalytics
): Promise<Buffer> {
  const printer = getUnicodePdfPrinter();
  const docDefinition = buildDocumentDefinition(analytics);
  const pdfDoc = printer.createPdfKitDocument(docDefinition);

  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];

    pdfDoc.on('data', (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });

    pdfDoc.on('end', () => {
      resolve(Buffer.concat(chunks));
    });

    pdfDoc.on('error', (error) => {
      reject(error);
    });

    pdfDoc.end();
  });
}
