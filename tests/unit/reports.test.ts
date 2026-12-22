import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import type { ClassProgressAnalytics } from '@/modules/teacher-analytics';
import {
  REPORT_MIME_TYPES,
  buildClassReportExcelBuffer,
  buildClassReportPdfBuffer,
  buildContentDispositionHeader,
  buildSafeReportFilename,
  generateClassReportFile,
  reportClassIdSchema,
  reportFormatSchema,
  sanitizeExcelCellValue,
} from '@/modules/reports';

function createRealisticVietnameseAnalytics(): ClassProgressAnalytics {
  const examId = '11111111-1111-4111-8111-111111111111';
  const practiceId = '22222222-2222-4222-8222-222222222222';
  const deckId = '33333333-3333-4333-8333-333333333333';
  const mixedId = '44444444-4444-4444-8444-444444444444';
  const draftId = '55555555-5555-4555-8555-555555555555';

  return {
    generatedAt: '2026-12-19T10:30:00.000Z',
    classInfo: {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      name: 'Kinh tế Chính trị Mác - Lênin (K68-CNTT)',
      subject: 'Kinh tế chính trị',
      joinCode: 'KTCT68',
      teacherName: 'TS. Phạm Minh Đức',
    },
    summary: {
      totalStudents: 3,
      totalPublishedAssignments: 4,
      averageClassScore10: 6.35,
      averageCompletionPercent: 58.3,
      averageFlashcardMasteryPercent: 56.7,
      notStartedCount: 1,
      belowPassingCount: 1,
    },
    assignments: [
      {
        assignmentId: examId,
        title: 'Kiểm tra giữa kỳ Chương 1-2',
        mode: 'exam',
        isPublished: true,
        dueAt: '2026-12-25T16:59:00.000Z',
        gradableItemCount: 20,
        flashcardItemCount: 0,
      },
      {
        assignmentId: practiceId,
        title: 'Luyện tập: Hàng hóa và Giá trị',
        mode: 'practice',
        isPublished: true,
        dueAt: null,
        gradableItemCount: 15,
        flashcardItemCount: 0,
      },
      {
        assignmentId: deckId,
        title: 'Bộ thẻ ghi nhớ khái niệm cốt lõi',
        mode: 'flashcard_deck',
        isPublished: true,
        dueAt: null,
        gradableItemCount: 0,
        flashcardItemCount: 12,
      },
      {
        assignmentId: mixedId,
        title: 'Ôn tập tổng hợp Chương 3',
        mode: 'mixed',
        isPublished: true,
        dueAt: '2026-12-30T16:59:00.000Z',
        gradableItemCount: 10,
        flashcardItemCount: 8,
      },
      {
        assignmentId: draftId,
        title: 'Đề thi cuối kỳ (Nháp chưa giao)',
        mode: 'exam',
        isPublished: false,
        dueAt: null,
        gradableItemCount: 30,
        flashcardItemCount: 0,
      },
    ],
    students: [
      {
        studentId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
        fullName: 'Nguyễn Văn Đạt',
        email: 'dat.nv@university.edu.vn',
        studentCode: 'SV2026001',
        joinedAt: '2026-09-05T08:00:00.000Z',
        completedAssignments: 4,
        totalPublishedAssignments: 4,
        completionPercent: 100,
        averageBestScore10: 8.5,
        flashcardMasteredTotal: 18,
        flashcardTotal: 20,
        flashcardMasteryPercent: 90,
        lastActivityAt: '2026-12-18T14:20:00.000Z',
        cells: {
          [examId]: {
            assignmentId: examId,
            status: 'completed',
            attemptCount: 1,
            bestScore10: 8.5,
            latestScore10: 8.5,
            lastSubmittedAt: '2026-12-17T09:15:00.000Z',
            flashcardMastered: 0,
            flashcardTotal: 0,
            flashcardMasteryPercent: 0,
          },
          [practiceId]: {
            assignmentId: practiceId,
            status: 'completed',
            attemptCount: 2,
            bestScore10: 9.0,
            latestScore10: 9.0,
            lastSubmittedAt: '2026-12-16T11:00:00.000Z',
            flashcardMastered: 0,
            flashcardTotal: 0,
            flashcardMasteryPercent: 0,
          },
          [deckId]: {
            assignmentId: deckId,
            status: 'completed',
            attemptCount: 0,
            bestScore10: null,
            latestScore10: null,
            lastSubmittedAt: null,
            flashcardMastered: 11,
            flashcardTotal: 12,
            flashcardMasteryPercent: 91.7,
          },
          [mixedId]: {
            assignmentId: mixedId,
            status: 'completed',
            attemptCount: 1,
            bestScore10: 8.0,
            latestScore10: 8.0,
            lastSubmittedAt: '2026-12-18T14:20:00.000Z',
            flashcardMastered: 7,
            flashcardTotal: 8,
            flashcardMasteryPercent: 87.5,
          },
        },
      },
      {
        studentId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
        fullName: 'Trần Thị Ánh Tuyết',
        email: 'tuyet.tta@university.edu.vn',
        studentCode: 'SV2026002',
        joinedAt: '2026-09-05T08:15:00.000Z',
        completedAssignments: 3,
        totalPublishedAssignments: 4,
        completionPercent: 75,
        averageBestScore10: 4.2,
        flashcardMasteredTotal: 16,
        flashcardTotal: 20,
        flashcardMasteryPercent: 80,
        lastActivityAt: '2026-12-18T16:40:00.000Z',
        cells: {
          [examId]: {
            assignmentId: examId,
            status: 'completed',
            attemptCount: 1,
            bestScore10: 4.2,
            latestScore10: 4.2,
            lastSubmittedAt: '2026-12-17T09:45:00.000Z',
            flashcardMastered: 0,
            flashcardTotal: 0,
            flashcardMasteryPercent: 0,
          },
          [practiceId]: {
            assignmentId: practiceId,
            status: 'completed',
            attemptCount: 1,
            bestScore10: 4.2,
            latestScore10: 4.2,
            lastSubmittedAt: '2026-12-16T13:10:00.000Z',
            flashcardMastered: 0,
            flashcardTotal: 0,
            flashcardMasteryPercent: 0,
          },
          [deckId]: {
            assignmentId: deckId,
            status: 'completed',
            attemptCount: 0,
            bestScore10: null,
            latestScore10: null,
            lastSubmittedAt: null,
            flashcardMastered: 10,
            flashcardTotal: 12,
            flashcardMasteryPercent: 83.3,
          },
          [mixedId]: {
            assignmentId: mixedId,
            status: 'in_progress',
            attemptCount: 1,
            bestScore10: null,
            latestScore10: null,
            lastSubmittedAt: null,
            flashcardMastered: 6,
            flashcardTotal: 8,
            flashcardMasteryPercent: 75,
          },
        },
      },
      {
        studentId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3',
        fullName: 'Lê Hoàng Minh Quân',
        email: 'quan.lhm@university.edu.vn',
        studentCode: null,
        joinedAt: '2026-09-07T09:00:00.000Z',
        completedAssignments: 0,
        totalPublishedAssignments: 4,
        completionPercent: 0,
        averageBestScore10: null,
        flashcardMasteredTotal: 0,
        flashcardTotal: 20,
        flashcardMasteryPercent: 0,
        lastActivityAt: null,
        cells: {
          [examId]: {
            assignmentId: examId,
            status: 'not_started',
            attemptCount: 0,
            bestScore10: null,
            latestScore10: null,
            lastSubmittedAt: null,
            flashcardMastered: 0,
            flashcardTotal: 0,
            flashcardMasteryPercent: 0,
          },
          [practiceId]: {
            assignmentId: practiceId,
            status: 'not_started',
            attemptCount: 0,
            bestScore10: null,
            latestScore10: null,
            lastSubmittedAt: null,
            flashcardMastered: 0,
            flashcardTotal: 0,
            flashcardMasteryPercent: 0,
          },
          [deckId]: {
            assignmentId: deckId,
            status: 'not_started',
            attemptCount: 0,
            bestScore10: null,
            latestScore10: null,
            lastSubmittedAt: null,
            flashcardMastered: 0,
            flashcardTotal: 12,
            flashcardMasteryPercent: 0,
          },
          [mixedId]: {
            assignmentId: mixedId,
            status: 'not_started',
            attemptCount: 0,
            bestScore10: null,
            latestScore10: null,
            lastSubmittedAt: null,
            flashcardMastered: 0,
            flashcardTotal: 8,
            flashcardMasteryPercent: 0,
          },
        },
      },
    ],
    itemAnalysis: [
      {
        assignmentItemId: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
        assignmentId: examId,
        assignmentTitle: 'Kiểm tra giữa kỳ Chương 1-2',
        sourceItemId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
        itemType: 'fill_blank',
        promptSnapshot:
          'Lượng giá trị của một đơn vị hàng hóa biến đổi {{blank_1}} với Năng suất lao động xã hội.',
        totalAttempts: 40,
        correctCount: 14,
        wrongCount: 26,
        wrongRatePercent: 65,
        topWrongFillBlankAnswers: [
          {
            normalizedText: 'tỷ lệ thuận',
            sampleRawText: 'Tỷ lệ thuận',
            count: 15,
          },
          {
            normalizedText: 'tỉ lệ nghịch',
            sampleRawText: 'tỉ lệ nghịch ',
            count: 6,
          },
          {
            normalizedText: 'không đổi',
            sampleRawText: 'Không đổi',
            count: 5,
          },
        ],
      },
      {
        assignmentItemId: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2',
        assignmentId: examId,
        assignmentTitle: 'Kiểm tra giữa kỳ Chương 1-2',
        sourceItemId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2',
        itemType: 'mcq',
        promptSnapshot:
          'Nhân tố nào quyết định Tỷ lệ nghịch giữa lượng giá trị một đơn vị hàng hóa và Năng suất lao động xã hội?',
        totalAttempts: 40,
        correctCount: 22,
        wrongCount: 18,
        wrongRatePercent: 45,
        topWrongFillBlankAnswers: [],
      },
      {
        assignmentItemId: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3',
        assignmentId: practiceId,
        assignmentTitle: 'Luyện tập: Hàng hóa và Giá trị',
        sourceItemId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd3',
        itemType: 'true_false',
        promptSnapshot:
          'Tăng cường độ lao động làm giảm lượng giá trị của một đơn vị hàng hóa.',
        totalAttempts: 36,
        correctCount: 24,
        wrongCount: 12,
        wrongRatePercent: 33.3,
        topWrongFillBlankAnswers: [],
      },
    ],
  };
}

function createEmptyAnalytics(): ClassProgressAnalytics {
  return {
    generatedAt: '2026-12-19T10:30:00.000Z',
    classInfo: {
      id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      name: 'Lớp trống mới tạo',
      subject: '',
      joinCode: 'EMPTY1',
      teacherName: 'GV. Đỗ Thị Hương',
    },
    summary: {
      totalStudents: 0,
      totalPublishedAssignments: 0,
      averageClassScore10: null,
      averageCompletionPercent: 0,
      averageFlashcardMasteryPercent: 0,
      notStartedCount: 0,
      belowPassingCount: 0,
    },
    assignments: [],
    students: [],
    itemAnalysis: [],
  };
}

describe('M9 Reports — Filename & Parameter Validation', () => {
  it('builds clean ASCII-safe filenames from Vietnamese class names', () => {
    const filename = buildSafeReportFilename(
      'Kinh tế Chính trị Mác - Lênin (Đợt 1)',
      'KTCT68',
      'xlsx',
      '2026-12-19T10:30:00.000Z'
    );

    expect(filename).toBe(
      'bao-cao-kinh-te-chinh-tri-mac-lenin-dot-1-KTCT68-2026-12-19.xlsx'
    );
    expect(filename).toMatch(/^[a-zA-Z0-9._-]+\.xlsx$/);
  });

  it('strips path traversal, quotes, CRLF, and unsafe characters from filenames', () => {
    const malicious = buildSafeReportFilename(
      '../../etc/passwd\r\n"evil"\\<script>alert(1)</script>',
      '../AB\\12"\r\n',
      'pdf',
      '2026-12-19T10:30:00.000Z'
    );

    expect(malicious).not.toContain('..');
    expect(malicious).not.toContain('/');
    expect(malicious).not.toContain('\\');
    expect(malicious).not.toContain('"');
    expect(malicious).not.toContain('\r');
    expect(malicious).not.toContain('\n');
    expect(malicious).toMatch(/^[a-zA-Z0-9._-]+\.pdf$/);

    const fallback = buildSafeReportFilename(
      '!!!@@@###',
      '',
      'xlsx',
      '2026-12-19T10:30:00.000Z'
    );
    expect(fallback).toBe('bao-cao-lop-hoc-2026-12-19.xlsx');

    const header = buildContentDispositionHeader(malicious);
    expect(header).toContain(`filename="${malicious}"`);
    expect(header).toContain("filename*=UTF-8''");
  });

  it('validates classId UUID and report format via Zod schemas', () => {
    expect(reportFormatSchema.parse('xlsx')).toBe('xlsx');
    expect(reportFormatSchema.parse('pdf')).toBe('pdf');
    expect(() => reportFormatSchema.parse('csv')).toThrow();
    expect(() => reportClassIdSchema.parse('not-a-uuid')).toThrow();
    expect(
      reportClassIdSchema.parse('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')
    ).toBe('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  });
});

function toArrayBuffer(buf: Buffer): ArrayBuffer {
  const copy = new Uint8Array(buf.byteLength);
  copy.set(buf);
  return copy.buffer;
}

describe('M9 Reports — Excel Builder (.xlsx)', () => {
  it('generates a valid 4-sheet workbook preserving Vietnamese data, scores, styling, and fill-blank mistakes', async () => {
    const analytics = createRealisticVietnameseAnalytics();
    const buffer = await buildClassReportExcelBuffer(analytics);

    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.length).toBeGreaterThan(5000);
    // XLSX is a ZIP archive starting with PK\x03\x04
    expect(buffer.subarray(0, 2).toString('ascii')).toBe('PK');

    const loaded = new ExcelJS.Workbook();
    await loaded.xlsx.load(toArrayBuffer(buffer));

    const sheetNames = loaded.worksheets.map((ws) => ws.name);
    expect(sheetNames).toEqual([
      'Tổng quan lớp',
      'Bảng điểm học viên',
      'Tiến độ Flashcard',
      'Phân tích câu hỏi',
    ]);

    // Sheet 1: Tổng quan lớp
    const overviewSheet = loaded.getWorksheet('Tổng quan lớp');
    expect(overviewSheet).toBeDefined();
    const overviewTexts: string[] = [];
    overviewSheet!.eachRow((row) => {
      row.eachCell((cell) => {
        overviewTexts.push(String(cell.value ?? ''));
      });
    });
    expect(overviewTexts).toContain('Kinh tế Chính trị Mác - Lênin (K68-CNTT)');
    expect(overviewTexts).toContain('TS. Phạm Minh Đức');
    expect(overviewTexts).toContain('KTCT68');
    expect(overviewTexts).toContain('6.35');

    // Sheet 2: Bảng điểm học viên
    const scoreSheet = loaded.getWorksheet('Bảng điểm học viên')!;
    expect(scoreSheet.views[0]?.state).toBe('frozen');
    expect(
      scoreSheet.views[0] && 'ySplit' in scoreSheet.views[0]
        ? scoreSheet.views[0].ySplit
        : undefined
    ).toBe(1);

    // Check Prussian header styling (#13263A)
    const headerFill = scoreSheet.getRow(1).getCell(1).fill;
    expect(headerFill?.type).toBe('pattern');
    if (headerFill && headerFill.type === 'pattern') {
      expect(headerFill.fgColor?.argb).toBe('FF13263A');
    }

    // Check published gradable columns present and unpublished draft excluded
    const scoreHeaders = (scoreSheet.getRow(1).values as Array<unknown>).slice(1);
    expect(scoreHeaders).toContain('Kiểm tra giữa kỳ Chương 1-2');
    expect(scoreHeaders).toContain('Luyện tập: Hàng hóa và Giá trị');
    expect(scoreHeaders).toContain('Ôn tập tổng hợp Chương 3');
    expect(scoreHeaders).not.toContain('Bộ thẻ ghi nhớ khái niệm cốt lõi');
    expect(scoreHeaders).not.toContain('Đề thi cuối kỳ (Nháp chưa giao)');

    // Row 2: Nguyễn Văn Đạt (8.5)
    const rowDat = scoreSheet.getRow(2);
    expect(rowDat.getCell(2).value).toBe('Nguyễn Văn Đạt');
    expect(rowDat.getCell(3).value).toBe('SV2026001');
    expect(rowDat.getCell(7).value).toBe(8.5);
    expect(rowDat.getCell(8).value).toBe(8.5);

    // Row 3: Trần Thị Ánh Tuyết (4.2 -> soft crimson highlight #FDEEEE)
    const rowTuyet = scoreSheet.getRow(3);
    expect(rowTuyet.getCell(2).value).toBe('Trần Thị Ánh Tuyết');
    expect(rowTuyet.getCell(7).value).toBe(4.2);
    const tuyetAvgFill = rowTuyet.getCell(7).fill;
    expect(tuyetAvgFill?.type).toBe('pattern');
    if (tuyetAvgFill && tuyetAvgFill.type === 'pattern') {
      expect(tuyetAvgFill.fgColor?.argb).toBe('FFFDEEEE');
    }

    // Row 4: Lê Hoàng Minh Quân (not started -> 'Chưa làm')
    const rowQuan = scoreSheet.getRow(4);
    expect(rowQuan.getCell(2).value).toBe('Lê Hoàng Minh Quân');
    expect(rowQuan.getCell(7).value).toBe('Chưa làm');
    expect(rowQuan.getCell(8).value).toBe('Chưa làm');

    // Sheet 3: Tiến độ Flashcard
    const flashcardSheet = loaded.getWorksheet('Tiến độ Flashcard')!;
    const flashcardHeaders = (
      flashcardSheet.getRow(1).values as Array<unknown>
    ).slice(1);
    expect(flashcardHeaders).toContain('Bộ thẻ ghi nhớ khái niệm cốt lõi');
    expect(flashcardHeaders).toContain('Ôn tập tổng hợp Chương 3');
    expect(flashcardSheet.getRow(2).getCell(2).value).toBe('Nguyễn Văn Đạt');
    expect(flashcardSheet.getRow(2).getCell(4).value).toBe(18);
    expect(flashcardSheet.getRow(2).getCell(5).value).toBe(20);
    expect(flashcardSheet.getRow(2).getCell(6).value).toBe(90);
    expect(flashcardSheet.getRow(2).getCell(7).value).toBe('11/12 (91.7%)');

    // Sheet 4: Phân tích câu hỏi
    const analysisSheet = loaded.getWorksheet('Phân tích câu hỏi')!;
    expect(analysisSheet.getRow(2).getCell(3).value).toBe('Điền từ');
    expect(String(analysisSheet.getRow(2).getCell(4).value)).toContain(
      'Năng suất lao động xã hội'
    );
    expect(analysisSheet.getRow(2).getCell(8).value).toBe(65);
    expect(String(analysisSheet.getRow(2).getCell(9).value)).toContain(
      'Tỷ lệ thuận'
    );
    expect(String(analysisSheet.getRow(2).getCell(9).value)).toContain(
      'tỉ lệ nghịch'
    );

    expect(analysisSheet.getRow(3).getCell(3).value).toBe(
      'Trắc nghiệm 4 đáp án'
    );
    expect(String(analysisSheet.getRow(3).getCell(4).value)).toContain(
      'Tỷ lệ nghịch'
    );
    expect(analysisSheet.getRow(4).getCell(3).value).toBe('Đúng / Sai');
  });

  it('handles an empty class cleanly without crashing', async () => {
    const buffer = await buildClassReportExcelBuffer(createEmptyAnalytics());
    expect(buffer.subarray(0, 2).toString('ascii')).toBe('PK');

    const loaded = new ExcelJS.Workbook();
    await loaded.xlsx.load(toArrayBuffer(buffer));
    expect(loaded.worksheets.map((ws) => ws.name)).toEqual([
      'Tổng quan lớp',
      'Bảng điểm học viên',
      'Tiến độ Flashcard',
      'Phân tích câu hỏi',
    ]);
  });

  it('neutralizes Excel Formula Injection payloads across all sheets', async () => {
    expect(sanitizeExcelCellValue('=HYPERLINK("http://evil.com","Click")')).toBe(
      '\'=HYPERLINK("http://evil.com","Click")'
    );
    expect(sanitizeExcelCellValue('+cmd|\' /C calc\'!A0')).toBe(
      '\'+cmd|\' /C calc\'!A0'
    );
    expect(sanitizeExcelCellValue('-2+3')).toBe('\'-2+3');
    expect(sanitizeExcelCellValue('@SUM(1+1)')).toBe('\'@SUM(1+1)');
    expect(sanitizeExcelCellValue('\t=1+1')).toBe('\'\t=1+1');
    expect(sanitizeExcelCellValue('\r=1+1')).toBe('\'\r=1+1');
    expect(sanitizeExcelCellValue('   =1+1')).toBe('\'   =1+1');
    expect(sanitizeExcelCellValue('Nguyễn Văn Đạt')).toBe('Nguyễn Văn Đạt');
    expect(sanitizeExcelCellValue('—')).toBe('—');
    expect(sanitizeExcelCellValue('')).toBe('');

    const analytics = createRealisticVietnameseAnalytics();
    analytics.classInfo.name = '=CMD|" /C calc"!A0';
    analytics.students[0]!.fullName = '+HYPERLINK("https://evil.test")';
    analytics.students[0]!.studentCode = '@SUM(A1:A9)';
    analytics.assignments[0]!.title = '-1+1';
    analytics.itemAnalysis[0]!.promptSnapshot = '\t=IMPORTXML("http://evil.test","//a")';
    analytics.itemAnalysis[0]!.topWrongFillBlankAnswers[0]!.sampleRawText =
      '=1+1';

    const buffer = await buildClassReportExcelBuffer(analytics);
    const loaded = new ExcelJS.Workbook();
    await loaded.xlsx.load(toArrayBuffer(buffer));

    const overview = loaded.getWorksheet('Tổng quan lớp')!;
    expect(overview.getRow(4).getCell(2).value).toBe('\'=CMD|" /C calc"!A0');

    const scoreboard = loaded.getWorksheet('Bảng điểm học viên')!;
    expect(scoreboard.getRow(1).getCell(8).value).toBe('\'-1+1');
    expect(scoreboard.getRow(2).getCell(2).value).toBe(
      '\'+HYPERLINK("https://evil.test")'
    );
    expect(scoreboard.getRow(2).getCell(3).value).toBe('\'@SUM(A1:A9)');

    const analysis = loaded.getWorksheet('Phân tích câu hỏi')!;
    expect(analysis.getRow(2).getCell(4).value).toBe(
      '\'\t=IMPORTXML("http://evil.test","//a")'
    );
    expect(String(analysis.getRow(2).getCell(9).value)).toContain('"\'=1+1"');
  });
});

describe('M9 Reports — Vietnamese Unicode PDF Builder (.pdf)', () => {
  it('generates a valid PDF with embedded Roboto Unicode fonts and Vietnamese content', async () => {
    const analytics = createRealisticVietnameseAnalytics();
    const buffer = await buildClassReportPdfBuffer(analytics);

    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.length).toBeGreaterThan(2000);
    expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(
      buffer.subarray(Math.max(0, buffer.length - 64)).toString('ascii')
    ).toContain('%%EOF');
    // Embedded Roboto TrueType font descriptor appears in PDF structure
    expect(buffer.toString('latin1')).toContain('Roboto');
  });

  it('generates a valid PDF for an empty class (0 students, 0 items)', async () => {
    const buffer = await buildClassReportPdfBuffer(createEmptyAnalytics());

    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.length).toBeGreaterThan(2000);
    expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(
      buffer.subarray(Math.max(0, buffer.length - 64)).toString('ascii')
    ).toContain('%%EOF');
  });

  it('returns correct MIME type and filename via generateClassReportFile', async () => {
    const analytics = createRealisticVietnameseAnalytics();

    const xlsxFile = await generateClassReportFile(analytics, 'xlsx');
    expect(xlsxFile.mimeType).toBe(REPORT_MIME_TYPES.xlsx);
    expect(xlsxFile.filename.endsWith('.xlsx')).toBe(true);
    expect(xlsxFile.buffer.subarray(0, 2).toString('ascii')).toBe('PK');

    const pdfFile = await generateClassReportFile(analytics, 'pdf');
    expect(pdfFile.mimeType).toBe(REPORT_MIME_TYPES.pdf);
    expect(pdfFile.filename.endsWith('.pdf')).toBe(true);
    expect(pdfFile.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });
});
