import { performance } from 'node:perf_hooks';
import ExcelJS from 'exceljs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
import {
  gradeAttempt,
  type AttemptItemForGrading,
  type StudentResponse,
} from '@/modules/grading';
import {
  calculateNextFlashcardState,
  type FlashcardProgressRecord,
  type FlashcardRating,
} from '@/modules/flashcard-srs';
import { buildClassProgressAnalytics } from '@/modules/teacher-analytics';
import {
  buildClassReportExcelBuffer,
  buildClassReportPdfBuffer,
} from '@/modules/reports';

const STUDENT_COUNT = 100;
const MCQ_COUNT = 20;
const TF_COUNT = 10;
const FILL_COUNT = 5;
const FLASHCARD_COUNT = 10;

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)
  );
  return sorted[idx] ?? 0;
}

describe('M10 100-student concurrent load & race-condition simulation', () => {
  it('handles 100 concurrent students across 4 types, blocks 100 duplicate submits, aggregates matrix, and exports Excel + PDF cleanly', async () => {
    const now = new Date('2026-12-19T12:00:00.000Z');
    const assignmentId = '11111111-1111-4111-8111-111111111111';
    const classId = '22222222-2222-4222-8222-222222222222';

    // Build 45-item mixed assignment (20 MCQ + 10 TF + 5 Fill-Blank + 10 Flashcards)
    const items: AttemptItemForGrading[] = [];
    for (let i = 0; i < MCQ_COUNT; i++) {
      items.push({
        id: `item-mcq-${i}`,
        itemType: 'mcq',
        points: 1,
        publicPayload: {
          options: ['Phương án A', 'Phương án B', 'Phương án C', 'Phương án D'],
        },
        answerPayload: { correctIndex: (i % 4) as 0 | 1 | 2 | 3 },
      });
    }
    for (let i = 0; i < TF_COUNT; i++) {
      items.push({
        id: `item-tf-${i}`,
        itemType: 'true_false',
        points: 1,
        publicPayload: {},
        answerPayload: { correctValue: i % 2 === 0 },
      });
    }
    for (let i = 0; i < FILL_COUNT; i++) {
      items.push({
        id: `item-fb-${i}`,
        itemType: 'fill_blank',
        points: 2,
        publicPayload: {
          template: 'Lượng giá trị tỷ lệ {{blank_1}} và hướng tới {{blank_2}}.',
          blanks: [{ id: 'blank_1' }, { id: 'blank_2' }],
        },
        answerPayload: {
          blanks: [
            {
              id: 'blank_1',
              accepted: ['tỷ lệ nghịch', 'nghịch'],
              caseSensitive: false,
              ignoreDiacritics: false,
            },
            {
              id: 'blank_2',
              accepted: ['hòa bình', 'hoà bình'],
              caseSensitive: false,
              ignoreDiacritics: false,
            },
          ],
        },
      });
    }
    for (let i = 0; i < FLASHCARD_COUNT; i++) {
      items.push({
        id: `item-fc-${i}`,
        itemType: 'flashcard',
        points: 0,
        publicPayload: { front: `Khái niệm thẻ #${i + 1}` },
        answerPayload: { back: `Giải nghĩa thẻ #${i + 1}` },
      });
    }

    // Simulated atomic attempt lock store mirroring PostgreSQL FOR UPDATE + UNIQUE(attempt_id, assignment_item_id)
    const submittedAttemptIds = new Set<string>();
    const recordedAnswerKeys = new Set<string>();

    function atomicSubmitAttempt(
      attemptId: string,
      responses: Record<string, StudentResponse>
    ): { status: 200; summary: ReturnType<typeof gradeAttempt> } | { status: 409; code: string } {
      if (submittedAttemptIds.has(attemptId)) {
        return { status: 409, code: 'ATTEMPT_ALREADY_SUBMITTED' };
      }
      submittedAttemptIds.add(attemptId);

      const summary = gradeAttempt(items, responses);
      for (const r of summary.itemResults) {
        const key = `${attemptId}:${r.itemId}`;
        if (recordedAnswerKeys.has(key)) {
          return { status: 409, code: 'DUPLICATE_ANSWER' };
        }
        recordedAnswerKeys.add(key);
      }

      return { status: 200, summary };
    }

    // 1. Simulate 100 concurrent students each firing 2 competing submit calls (200 concurrent calls total)
    const submitLatenciesMs: number[] = [];
    const perStudentResults: Array<{
      studentId: string;
      attemptId: string;
      responses: Record<string, StudentResponse>;
      summary: ReturnType<typeof gradeAttempt>;
    }> = [];

    const studentJobs = Array.from({ length: STUDENT_COUNT }, async (_, sIdx) => {
      const studentId = `student-${String(sIdx + 1).padStart(3, '0')}`;
      const attemptId = `attempt-${String(sIdx + 1).padStart(3, '0')}`;

      const responses: Record<string, StudentResponse> = {};
      for (let i = 0; i < MCQ_COUNT; i++) {
        const correct = (i % 4) as 0 | 1 | 2 | 3;
        const chosen = (sIdx + i) % 5 === 0 ? (((correct + 1) % 4) as 0 | 1 | 2 | 3) : correct;
        responses[`item-mcq-${i}`] = { itemType: 'mcq', selectedIndex: chosen };
      }
      for (let i = 0; i < TF_COUNT; i++) {
        const correct = i % 2 === 0;
        const chosen = (sIdx + i) % 4 === 0 ? !correct : correct;
        responses[`item-tf-${i}`] = { itemType: 'true_false', selectedValue: chosen };
      }
      for (let i = 0; i < FILL_COUNT; i++) {
        // Mix Unicode NFD, old/new tone style, extra spaces, and deliberate wrong inputs
        const b1 =
          sIdx % 3 === 0
            ? '  tỷ lệ thuận  ' // deliberate wrong input to test clustering
            : 'tỷ lệ nghịch'.normalize('NFD');
        const b2 = sIdx % 2 === 0 ? 'hoà bình.' : 'Hòa bình';
        responses[`item-fb-${i}`] = {
          itemType: 'fill_blank',
          answers: { blank_1: b1, blank_2: b2 },
        };
      }

      const t0 = performance.now();
      const [first, duplicate] = await Promise.all([
        Promise.resolve().then(() => atomicSubmitAttempt(attemptId, responses)),
        Promise.resolve().then(() => atomicSubmitAttempt(attemptId, responses)),
      ]);
      const elapsed = performance.now() - t0;
      submitLatenciesMs.push(elapsed);

      const accepted = first.status === 200 ? first : duplicate.status === 200 ? duplicate : null;
      const rejected = first.status === 409 ? first : duplicate.status === 409 ? duplicate : null;

      expect(accepted).not.toBeNull();
      expect(rejected).not.toBeNull();
      expect(rejected?.code).toBe('ATTEMPT_ALREADY_SUBMITTED');

      if (accepted && accepted.status === 200) {
        expect(accepted.summary.skippedFlashcardCount).toBe(FLASHCARD_COUNT);
        expect(accepted.summary.totalGradedCount).toBe(
          MCQ_COUNT + TF_COUNT + FILL_COUNT
        );
        expect(accepted.summary.maxPoints).toBe(
          MCQ_COUNT * 1 + TF_COUNT * 1 + FILL_COUNT * 2
        );
        perStudentResults.push({
          studentId,
          attemptId,
          responses,
          summary: accepted.summary,
        });
      }
    });

    const gradingStart = performance.now();
    await Promise.all(studentJobs);
    const gradingTotalMs = performance.now() - gradingStart;

    expect(submittedAttemptIds.size).toBe(STUDENT_COUNT);
    expect(perStudentResults).toHaveLength(STUDENT_COUNT);
    expect(recordedAnswerKeys.size).toBe(
      STUDENT_COUNT * (MCQ_COUNT + TF_COUNT + FILL_COUNT)
    );
    expect(gradingTotalMs).toBeLessThan(2000);

    // 2. Simulate 100 students x 10 flashcards = 1,000 SRS reviews
    const ratings: readonly FlashcardRating[] = ['again', 'hard', 'mastered'];
    const flashcardRows: Array<{
      studentId: string;
      assignmentItemId: string;
      boxLevel: number;
      updatedAt: string;
    }> = [];

    for (let sIdx = 0; sIdx < STUDENT_COUNT; sIdx++) {
      const studentId = `student-${String(sIdx + 1).padStart(3, '0')}`;
      for (let f = 0; f < FLASHCARD_COUNT; f++) {
        const assignmentItemId = `item-fc-${f}`;
        const r1 = ratings[(sIdx + f) % 3] ?? 'mastered';
        const t1 = calculateNextFlashcardState(null, r1, now);
        let state: FlashcardProgressRecord = { assignmentItemId, ...t1 };
        if (sIdx % 2 === 0) {
          const t2 = calculateNextFlashcardState(state, 'mastered', now);
          state = { assignmentItemId, ...t2 };
        }
        flashcardRows.push({
          studentId,
          assignmentItemId,
          boxLevel: state.boxLevel,
          updatedAt: now.toISOString(),
        });
      }
    }
    expect(flashcardRows).toHaveLength(STUDENT_COUNT * FLASHCARD_COUNT);

    // 3. Build full 100-student Teacher Analytics Matrix & Item Analysis
    const analyticsStart = performance.now();
    const analytics = buildClassProgressAnalytics({
      generatedAt: now.toISOString(),
      classInfo: {
        id: classId,
        name: 'Kinh tế Chính trị K26 — Lớp tải 100 SV',
        subject: 'Kinh tế Chính trị Mác - Lênin',
        joinCode: 'KTCT26',
        teacherName: 'TS. Nguyễn Minh Đức',
      },
      members: perStudentResults.map((r, idx) => ({
        studentId: r.studentId,
        fullName: `Học viên Nguyễn Văn ${idx + 1}`,
        email: `sv${idx + 1}@student.edu.vn`,
        studentCode: `2652${String(idx + 1).padStart(4, '0')}`,
        joinedAt: '2026-12-01T08:00:00.000Z',
        status: 'active',
      })),
      assignments: [
        {
          id: assignmentId,
          title: 'Kiểm tra tổng hợp 4 dạng (45 mục)',
          mode: 'mixed',
          isPublished: true,
          dueAt: '2026-12-30T23:59:00.000Z',
        },
      ],
      assignmentItems: items.map((item, idx) => ({
        id: item.id,
        assignmentId,
        sourceItemId: `src-${item.id}`,
        orderIndex: idx,
        itemType: item.itemType,
        promptSnapshot: `Câu số ${idx + 1} (${item.itemType}) — Kiểm tra tải 100 học viên`,
      })),
      attempts: perStudentResults.map((r) => ({
        id: r.attemptId,
        assignmentId,
        studentId: r.studentId,
        attemptNumber: 1,
        status: 'submitted',
        score10: r.summary.score10,
        startedAt: '2026-12-19T11:30:00.000Z',
        submittedAt: now.toISOString(),
      })),
      attemptAnswers: perStudentResults.flatMap((r) =>
        r.summary.itemResults.map((ir) => ({
          attemptId: r.attemptId,
          assignmentItemId: ir.itemId,
          isCorrect: ir.isCorrect,
          responseJson: r.responses[ir.itemId] ?? {},
        }))
      ),
      flashcardProgress: flashcardRows,
    });
    const analyticsMs = performance.now() - analyticsStart;

    expect(analytics.summary.totalStudents).toBe(STUDENT_COUNT);
    expect(analytics.students).toHaveLength(STUDENT_COUNT);
    expect(analytics.itemAnalysis).toHaveLength(
      MCQ_COUNT + TF_COUNT + FILL_COUNT
    );
    expect(analyticsMs).toBeLessThan(1000);

    // Verify Fill-Blank wrong answer clustering merged NFD/old-tone/punctuation variants across all 34 wrong students
    const fbAnalysis = analytics.itemAnalysis.find(
      (row) => row.itemType === 'fill_blank'
    );
    expect(fbAnalysis).toBeDefined();
    expect(fbAnalysis?.topWrongFillBlankAnswers[0]?.normalizedText).toBe(
      'tỷ lệ thuận | hòa bình'
    );
    expect(fbAnalysis?.topWrongFillBlankAnswers[0]?.count).toBe(34);

    // 4. Generate 100-student Excel (.xlsx) & Vietnamese PDF (.pdf) reports
    const excelStart = performance.now();
    const excelBuffer = await buildClassReportExcelBuffer(analytics);
    const excelMs = performance.now() - excelStart;

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(excelBuffer as unknown as ArrayBuffer);
    expect(wb.worksheets.map((ws) => ws.name)).toEqual([
      'Tổng quan lớp',
      'Bảng điểm học viên',
      'Tiến độ Flashcard',
      'Phân tích câu hỏi',
    ]);
    // 1 header row + 100 student rows = 101 rows in sheet 2
    expect(wb.getWorksheet('Bảng điểm học viên')?.rowCount).toBe(
      STUDENT_COUNT + 1
    );
    expect(excelMs).toBeLessThan(5000);

    const pdfStart = performance.now();
    const pdfBuffer = await buildClassReportPdfBuffer(analytics);
    const pdfMs = performance.now() - pdfStart;

    expect(pdfBuffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(pdfBuffer.subarray(-64).toString('ascii')).toContain('%%EOF');
    expect(pdfBuffer.length).toBeGreaterThan(5000);
    expect(pdfMs).toBeLessThan(8000);

    submitLatenciesMs.sort((a, b) => a - b);
    const p95 = percentile(submitLatenciesMs, 95);
    expect(p95).toBeLessThan(100);
  }, 20000);
});
