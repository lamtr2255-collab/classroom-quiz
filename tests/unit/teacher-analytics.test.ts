import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createSupabaseAdminClient: vi.fn(),
}));

vi.mock('server-only', () => ({}));

vi.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdminClient: mocks.createSupabaseAdminClient,
}));

import {
  TeacherAnalyticsError,
  buildClassProgressAnalytics,
  buildStudentClassDetailReport,
  getClassProgressAnalytics,
  getTeacherStudentClassDetail,
  type BuildClassProgressAnalyticsInput,
} from '@/modules/teacher-analytics';

const TEACHER_A_ID = '11111111-1111-4111-8111-111111111111';
const TEACHER_B_ID = '22222222-2222-4222-8222-222222222222';
const CLASS_ID = '33333333-3333-4333-8333-333333333333';
const STUDENT_1_ID = '44444444-4444-4444-8444-444444444444';
const STUDENT_2_ID = '55555555-5555-4555-8555-555555555555';
const STUDENT_3_ID = '66666666-6666-4666-8666-666666666666';
const STUDENT_REMOVED_ID = '77777777-7777-4777-8777-777777777777';

const BASE_CLASS_INFO = {
  id: CLASS_ID,
  name: 'Toán 10A1',
  subject: 'Toán học',
  joinCode: 'K7M4P9',
  teacherName: 'Cô Nguyễn Thị Hoa',
};

function createEmptyInput(
  overrides: Partial<BuildClassProgressAnalyticsInput> = {}
): BuildClassProgressAnalyticsInput {
  return {
    classInfo: BASE_CLASS_INFO,
    members: [],
    assignments: [],
    assignmentItems: [],
    attempts: [],
    attemptAnswers: [],
    flashcardProgress: [],
    generatedAt: '2026-12-19T12:00:00.000Z',
    ...overrides,
  };
}

describe('buildClassProgressAnalytics (pure engine — Module M8)', () => {
  it('handles an empty class cleanly with zeroed/null summary metrics', () => {
    const result = buildClassProgressAnalytics(createEmptyInput());

    expect(result.generatedAt).toBe('2026-12-19T12:00:00.000Z');
    expect(result.classInfo).toEqual(BASE_CLASS_INFO);
    expect(result.summary).toEqual({
      totalStudents: 0,
      totalPublishedAssignments: 0,
      averageClassScore10: null,
      averageCompletionPercent: 0,
      averageFlashcardMasteryPercent: 0,
      notStartedCount: 0,
      belowPassingCount: 0,
    });
    expect(result.assignments).toEqual([]);
    expect(result.students).toEqual([]);
    expect(result.itemAnalysis).toEqual([]);
  });

  it('sets notStartedCount = 0 when there are active students but 0 published assignments', () => {
    const result = buildClassProgressAnalytics(
      createEmptyInput({
        members: [
          {
            studentId: STUDENT_1_ID,
            status: 'active',
            joinedAt: '2026-12-01T08:00:00.000Z',
            fullName: 'Nguyễn Văn An',
            email: 'an@example.edu',
            studentCode: 'SV001',
          },
        ],
        assignments: [
          {
            id: 'assign-draft',
            title: 'Bản nháp kiểm tra',
            mode: 'exam',
            isPublished: false,
            dueAt: null,
          },
        ],
      })
    );

    expect(result.summary.totalStudents).toBe(1);
    expect(result.summary.totalPublishedAssignments).toBe(0);
    expect(result.summary.notStartedCount).toBe(0);
    expect(result.summary.belowPassingCount).toBe(0);
    expect(result.students[0]?.completionPercent).toBe(0);
  });

  it('computes multi-student matrix, best vs latest score, belowPassingCount, notStartedCount, and flashcard mastery', () => {
    const result = buildClassProgressAnalytics(
      createEmptyInput({
        members: [
          {
            studentId: STUDENT_1_ID,
            status: 'active',
            joinedAt: '2026-12-01T08:00:00.000Z',
            fullName: 'Lê Minh Anh',
            email: 'anh@example.edu',
            studentCode: 'SV001',
          },
          {
            studentId: STUDENT_2_ID,
            status: 'active',
            joinedAt: '2026-12-01T08:05:00.000Z',
            fullName: 'Trần Quốc Bảo',
            email: 'bao@example.edu',
            studentCode: 'SV002',
          },
          {
            studentId: STUDENT_3_ID,
            status: 'active',
            joinedAt: '2026-12-01T08:10:00.000Z',
            fullName: 'Phạm Thùy Chi',
            email: 'chi@example.edu',
            studentCode: 'SV003',
          },
          {
            studentId: STUDENT_REMOVED_ID,
            status: 'removed',
            joinedAt: '2026-12-01T08:15:00.000Z',
            fullName: 'Học viên đã rời lớp',
            email: 'removed@example.edu',
            studentCode: 'SV999',
          },
        ],
        assignments: [
          {
            id: 'assign-exam',
            title: 'Kiểm tra Chương 1',
            mode: 'exam',
            isPublished: true,
            dueAt: '2026-12-25T23:59:00.000Z',
          },
          {
            id: 'assign-mixed',
            title: 'Ôn tập Hỗn hợp',
            mode: 'mixed',
            isPublished: true,
            dueAt: null,
          },
          {
            id: 'assign-fc',
            title: 'Bộ thẻ Công thức',
            mode: 'flashcard_deck',
            isPublished: true,
            dueAt: null,
          },
        ],
        assignmentItems: [
          {
            id: 'item-exam-1',
            assignmentId: 'assign-exam',
            sourceItemId: 'src-1',
            orderIndex: 0,
            itemType: 'mcq',
            promptSnapshot: 'Câu hỏi MCQ 1',
          },
          {
            id: 'item-mixed-q1',
            assignmentId: 'assign-mixed',
            sourceItemId: 'src-2',
            orderIndex: 0,
            itemType: 'true_false',
            promptSnapshot: 'Mệnh đề Đúng/Sai',
          },
          {
            id: 'item-mixed-fc1',
            assignmentId: 'assign-mixed',
            sourceItemId: 'src-fc1',
            orderIndex: 1,
            itemType: 'flashcard',
            promptSnapshot: 'Thẻ hỗn hợp 1',
          },
          {
            id: 'item-fc-1',
            assignmentId: 'assign-fc',
            sourceItemId: 'src-fc2',
            orderIndex: 0,
            itemType: 'flashcard',
            promptSnapshot: 'Thẻ công thức 1',
          },
          {
            id: 'item-fc-2',
            assignmentId: 'assign-fc',
            sourceItemId: 'src-fc3',
            orderIndex: 1,
            itemType: 'flashcard',
            promptSnapshot: 'Thẻ công thức 2',
          },
        ],
        attempts: [
          // Student 1: took assign-exam twice (attempt #1 = 9.0, attempt #2 = 7.0 -> best 9, latest 7)
          {
            id: 'att-s1-e1',
            assignmentId: 'assign-exam',
            studentId: STUDENT_1_ID,
            attemptNumber: 1,
            status: 'submitted',
            startedAt: '2026-12-10T08:00:00.000Z',
            submittedAt: '2026-12-10T08:20:00.000Z',
            score10: 9.0,
          },
          {
            id: 'att-s1-e2',
            assignmentId: 'assign-exam',
            studentId: STUDENT_1_ID,
            attemptNumber: 2,
            status: 'submitted',
            startedAt: '2026-12-11T08:00:00.000Z',
            submittedAt: '2026-12-11T08:25:00.000Z',
            score10: 7.0,
          },
          // Student 1: completed assign-mixed with 8.0
          {
            id: 'att-s1-m1',
            assignmentId: 'assign-mixed',
            studentId: STUDENT_1_ID,
            attemptNumber: 1,
            status: 'submitted',
            startedAt: '2026-12-12T09:00:00.000Z',
            submittedAt: '2026-12-12T09:15:00.000Z',
            score10: 8.0,
          },
          // Student 2: below passing score on assign-exam (4.0), in_progress on assign-mixed
          {
            id: 'att-s2-e1',
            assignmentId: 'assign-exam',
            studentId: STUDENT_2_ID,
            attemptNumber: 1,
            status: 'submitted',
            startedAt: '2026-12-10T10:00:00.000Z',
            submittedAt: '2026-12-10T10:30:00.000Z',
            score10: 4.0,
          },
          {
            id: 'att-s2-m1',
            assignmentId: 'assign-mixed',
            studentId: STUDENT_2_ID,
            attemptNumber: 1,
            status: 'in_progress',
            startedAt: '2026-12-13T10:00:00.000Z',
            submittedAt: null,
            score10: null,
          },
          // Removed student attempt (must be ignored!)
          {
            id: 'att-removed',
            assignmentId: 'assign-exam',
            studentId: STUDENT_REMOVED_ID,
            attemptNumber: 1,
            status: 'submitted',
            startedAt: '2026-12-10T07:00:00.000Z',
            submittedAt: '2026-12-10T07:10:00.000Z',
            score10: 1.0,
          },
        ],
        flashcardProgress: [
          // Student 1: mastered all 3 flashcards (box 3, 4, 5 -> isCardMastered = true)
          {
            studentId: STUDENT_1_ID,
            assignmentItemId: 'item-mixed-fc1',
            boxLevel: 3,
            updatedAt: '2026-12-14T10:00:00.000Z',
          },
          {
            studentId: STUDENT_1_ID,
            assignmentItemId: 'item-fc-1',
            boxLevel: 4,
            updatedAt: '2026-12-14T10:05:00.000Z',
          },
          {
            studentId: STUDENT_1_ID,
            assignmentItemId: 'item-fc-2',
            boxLevel: 5,
            updatedAt: '2026-12-14T10:10:00.000Z',
          },
          // Student 2: box 2 (not mastered) on item-fc-1, box 3 (mastered) on item-fc-2 -> 1/3 mastered
          {
            studentId: STUDENT_2_ID,
            assignmentItemId: 'item-fc-1',
            boxLevel: 2,
            updatedAt: '2026-12-12T10:00:00.000Z',
          },
          {
            studentId: STUDENT_2_ID,
            assignmentItemId: 'item-fc-2',
            boxLevel: 3,
            updatedAt: '2026-12-12T10:05:00.000Z',
          },
        ],
      })
    );

    // Only 3 active students (removed member excluded)
    expect(result.summary.totalStudents).toBe(3);
    expect(result.summary.totalPublishedAssignments).toBe(3);
    expect(result.students).toHaveLength(3);

    const s1 = result.students.find((s) => s.studentId === STUDENT_1_ID)!;
    const s2 = result.students.find((s) => s.studentId === STUDENT_2_ID)!;
    const s3 = result.students.find((s) => s.studentId === STUDENT_3_ID)!;

    // Student 1: bestScore10=9, latestScore10=7 on assign-exam; completed all 3 assignments (exam, mixed, fc deck)
    expect(s1.cells['assign-exam']).toMatchObject({
      status: 'completed',
      attemptCount: 2,
      bestScore10: 9,
      latestScore10: 7,
      lastSubmittedAt: '2026-12-11T08:25:00.000Z',
    });
    expect(s1.cells['assign-fc']).toMatchObject({
      status: 'completed',
      flashcardMastered: 2,
      flashcardTotal: 2,
      flashcardMasteryPercent: 100,
    });
    expect(s1.completedAssignments).toBe(3);
    expect(s1.completionPercent).toBe(100);
    // Average of best scores: (9 + 8) / 2 = 8.5
    expect(s1.averageBestScore10).toBe(8.5);
    expect(s1.flashcardMasteredTotal).toBe(3);
    expect(s1.flashcardTotal).toBe(3);
    expect(s1.flashcardMasteryPercent).toBe(100);
    expect(s1.lastActivityAt).toBe('2026-12-14T10:10:00.000Z');

    // Student 2: exam completed (4.0), mixed in_progress, fc in_progress (1/2)
    expect(s2.cells['assign-exam']).toMatchObject({
      status: 'completed',
      bestScore10: 4,
      latestScore10: 4,
    });
    expect(s2.cells['assign-mixed']).toMatchObject({
      status: 'in_progress',
      attemptCount: 1,
      bestScore10: null,
    });
    expect(s2.cells['assign-fc']).toMatchObject({
      status: 'in_progress',
      flashcardMastered: 1,
      flashcardTotal: 2,
      flashcardMasteryPercent: 50,
    });
    expect(s2.completedAssignments).toBe(1);
    expect(s2.completionPercent).toBe(33.3);
    expect(s2.averageBestScore10).toBe(4);
    expect(s2.flashcardMasteredTotal).toBe(1);
    expect(s2.flashcardTotal).toBe(3);
    expect(s2.flashcardMasteryPercent).toBe(33.3);

    // Student 3: not started anything
    expect(s3.completedAssignments).toBe(0);
    expect(s3.completionPercent).toBe(0);
    expect(s3.averageBestScore10).toBeNull();
    expect(s3.lastActivityAt).toBeNull();

    // Class summary KPIs
    // averageClassScore10 = (8.5 + 4.0) / 2 = 6.25
    expect(result.summary.averageClassScore10).toBe(6.25);
    // averageCompletionPercent = (100 + 33.3 + 0) / 3 = 44.4
    expect(result.summary.averageCompletionPercent).toBe(44.4);
    // averageFlashcardMasteryPercent = (100 + 33.3 + 0) / 3 = 44.4
    expect(result.summary.averageFlashcardMasteryPercent).toBe(44.4);
    expect(result.summary.notStartedCount).toBe(1); // Student 3
    expect(result.summary.belowPassingCount).toBe(1); // Student 2 (4.0 < 5)
  });

  it('sorts Item Analysis by wrongRatePercent desc then wrongCount desc, excludes flashcards, and clusters Vietnamese fill-blank wrong answers', () => {
    const nfdVariant = 'TỶ  LỆ   THUẬN '.normalize('NFD');

    const result = buildClassProgressAnalytics(
      createEmptyInput({
        members: [
          {
            studentId: STUDENT_1_ID,
            status: 'active',
            joinedAt: '2026-12-01T08:00:00.000Z',
            fullName: 'HV 1',
            email: 'hv1@example.edu',
            studentCode: '01',
          },
          {
            studentId: STUDENT_2_ID,
            status: 'active',
            joinedAt: '2026-12-01T08:00:00.000Z',
            fullName: 'HV 2',
            email: 'hv2@example.edu',
            studentCode: '02',
          },
          {
            studentId: STUDENT_3_ID,
            status: 'active',
            joinedAt: '2026-12-01T08:00:00.000Z',
            fullName: 'HV 3',
            email: 'hv3@example.edu',
            studentCode: '03',
          },
        ],
        assignments: [
          {
            id: 'assign-1',
            title: 'Bài kiểm tra Tổng hợp',
            mode: 'mixed',
            isPublished: true,
            dueAt: null,
          },
        ],
        assignmentItems: [
          {
            id: 'q-mcq',
            assignmentId: 'assign-1',
            sourceItemId: 'src-mcq',
            orderIndex: 0,
            itemType: 'mcq',
            promptSnapshot: 'Câu trắc nghiệm dễ',
          },
          {
            id: 'q-tf',
            assignmentId: 'assign-1',
            sourceItemId: 'src-tf',
            orderIndex: 1,
            itemType: 'true_false',
            promptSnapshot: 'Câu đúng sai khó vừa',
          },
          {
            id: 'q-fb',
            assignmentId: 'assign-1',
            sourceItemId: 'src-fb',
            orderIndex: 2,
            itemType: 'fill_blank',
            promptSnapshot: 'Đại lượng y và x có quan hệ {{blank_1}}.',
          },
          {
            id: 'q-fc',
            assignmentId: 'assign-1',
            sourceItemId: 'src-fc',
            orderIndex: 3,
            itemType: 'flashcard',
            promptSnapshot: 'Thẻ ghi nhớ (không vào Item Analysis)',
          },
        ],
        attempts: [
          // 10 submitted attempts across the 3 active students
          ...Array.from({ length: 10 }, (_, idx) => ({
            id: `att-${idx + 1}`,
            assignmentId: 'assign-1',
            studentId:
              idx % 3 === 0
                ? STUDENT_1_ID
                : idx % 3 === 1
                ? STUDENT_2_ID
                : STUDENT_3_ID,
            attemptNumber: Math.floor(idx / 3) + 1,
            status: 'submitted' as const,
            startedAt: `2026-12-10T0${idx}:00:00.000Z`,
            submittedAt: `2026-12-10T0${idx}:10:00.000Z`,
            score10: 5,
          })),
        ],
        attemptAnswers: [
          // q-mcq: 1 wrong / 3 total = 33.3%
          { attemptId: 'att-1', assignmentItemId: 'q-mcq', responseJson: { itemType: 'mcq', selectedIndex: 0 }, isCorrect: true },
          { attemptId: 'att-2', assignmentItemId: 'q-mcq', responseJson: { itemType: 'mcq', selectedIndex: 1 }, isCorrect: true },
          { attemptId: 'att-3', assignmentItemId: 'q-mcq', responseJson: { itemType: 'mcq', selectedIndex: 2 }, isCorrect: false },

          // q-tf: 2 wrong / 4 total = 50%
          { attemptId: 'att-1', assignmentItemId: 'q-tf', responseJson: { itemType: 'true_false', selectedValue: true }, isCorrect: true },
          { attemptId: 'att-2', assignmentItemId: 'q-tf', responseJson: { itemType: 'true_false', selectedValue: true }, isCorrect: true },
          { attemptId: 'att-3', assignmentItemId: 'q-tf', responseJson: { itemType: 'true_false', selectedValue: false }, isCorrect: false },
          { attemptId: 'att-4', assignmentItemId: 'q-tf', responseJson: { itemType: 'true_false', selectedValue: false }, isCorrect: false },

          // q-fb: 9 wrong / 10 total = 90% (highest wrong rate -> MUST be index 0)
          // Variants of "tỷ lệ thuận" (3 times): case + trailing space + NFD + multi-space
          {
            attemptId: 'att-1',
            assignmentItemId: 'q-fb',
            responseJson: { itemType: 'fill_blank', answers: { blank_1: 'Tỷ lệ thuận ' } },
            isCorrect: false,
          },
          {
            attemptId: 'att-2',
            assignmentItemId: 'q-fb',
            responseJson: { itemType: 'fill_blank', answers: { blank_1: 'tỷ lệ thuận' } },
            isCorrect: false,
          },
          {
            attemptId: 'att-3',
            assignmentItemId: 'q-fb',
            responseJson: { itemType: 'fill_blank', answers: { blank_1: nfdVariant } },
            isCorrect: false,
          },
          // Distinct spelling "tỉ lệ thuận" (2 times, with old/new tone/case)
          {
            attemptId: 'att-4',
            assignmentItemId: 'q-fb',
            responseJson: { itemType: 'fill_blank', answers: { blank_1: 'tỉ lệ thuận' } },
            isCorrect: false,
          },
          {
            attemptId: 'att-5',
            assignmentItemId: 'q-fb',
            responseJson: { itemType: 'fill_blank', answers: { blank_1: 'Tỉ lệ thuận.' } },
            isCorrect: false,
          },
          // 4 more distinct wrong clusters to verify Top 5 truncation
          {
            attemptId: 'att-6',
            assignmentItemId: 'q-fb',
            responseJson: { itemType: 'fill_blank', answers: { blank_1: 'Hoà Bình' } },
            isCorrect: false,
          },
          {
            attemptId: 'att-7',
            assignmentItemId: 'q-fb',
            responseJson: { itemType: 'fill_blank', answers: { blank_1: 'tuyến tính' } },
            isCorrect: false,
          },
          {
            attemptId: 'att-8',
            assignmentItemId: 'q-fb',
            responseJson: { itemType: 'fill_blank', answers: { blank_1: 'đồng biến' } },
            isCorrect: false,
          },
          {
            attemptId: 'att-9',
            assignmentItemId: 'q-fb',
            responseJson: { itemType: 'fill_blank', answers: { blank_1: 'nghịch biến' } },
            isCorrect: false,
          },
          // 1 correct answer (must NOT appear in topWrongFillBlankAnswers)
          {
            attemptId: 'att-10',
            assignmentItemId: 'q-fb',
            responseJson: { itemType: 'fill_blank', answers: { blank_1: 'tỷ lệ nghịch' } },
            isCorrect: true,
          },
        ],
      })
    );

    // Flashcard excluded -> only 3 gradable items
    expect(result.itemAnalysis).toHaveLength(3);
    expect(result.itemAnalysis.map((r) => r.assignmentItemId)).toEqual([
      'q-fb',
      'q-tf',
      'q-mcq',
    ]);

    const fbRow = result.itemAnalysis[0]!;
    expect(fbRow.totalAttempts).toBe(10);
    expect(fbRow.correctCount).toBe(1);
    expect(fbRow.wrongCount).toBe(9);
    expect(fbRow.wrongRatePercent).toBe(90);

    // Top 5 clusters only (6 distinct clusters were entered, truncated to 5)
    expect(fbRow.topWrongFillBlankAnswers).toHaveLength(5);

    // #1 cluster: "tỷ lệ thuận" with count 3 (merged "Tỷ lệ thuận ", "tỷ lệ thuận", NFD "TỶ  LỆ   THUẬN ")
    expect(fbRow.topWrongFillBlankAnswers[0]).toMatchObject({
      normalizedText: 'tỷ lệ thuận',
      count: 3,
    });

    // #2 cluster: "tỉ lệ thuận" with count 2 (merged "tỉ lệ thuận" and "Tỉ lệ thuận.")
    expect(fbRow.topWrongFillBlankAnswers[1]).toMatchObject({
      normalizedText: 'tỉ lệ thuận',
      count: 2,
    });

    // Correct answer "tỷ lệ nghịch" must not be in wrong answers
    expect(
      fbRow.topWrongFillBlankAnswers.some(
        (e) => e.normalizedText === 'tỷ lệ nghịch'
      )
    ).toBe(false);

    // Non-fill_blank items have empty topWrongFillBlankAnswers
    expect(result.itemAnalysis[1]?.topWrongFillBlankAnswers).toEqual([]);
    expect(result.itemAnalysis[2]?.topWrongFillBlankAnswers).toEqual([]);
  });

  it('builds student class detail report with attempt history and topic mastery sorted weakest first', () => {
    const report = buildStudentClassDetailReport({
      classInfo: {
        id: CLASS_ID,
        name: BASE_CLASS_INFO.name,
        subject: BASE_CLASS_INFO.subject,
        joinCode: BASE_CLASS_INFO.joinCode,
      },
      member: {
        studentId: STUDENT_1_ID,
        status: 'active',
        joinedAt: '2026-12-01T08:00:00.000Z',
        fullName: 'Lê Minh Anh',
        email: 'anh@example.edu',
        studentCode: 'SV001',
      },
      assignments: [
        {
          id: 'assign-1',
          title: 'Kiểm tra Đại số',
          mode: 'exam',
          isPublished: true,
          dueAt: null,
        },
      ],
      assignmentItems: [
        {
          id: 'ai-1',
          assignmentId: 'assign-1',
          sourceItemId: 'q-alg',
          orderIndex: 0,
          itemType: 'mcq',
          promptSnapshot: 'Câu hàm số',
        },
        {
          id: 'ai-2',
          assignmentId: 'assign-1',
          sourceItemId: 'q-geo',
          orderIndex: 1,
          itemType: 'true_false',
          promptSnapshot: 'Câu hình học',
        },
        {
          id: 'ai-3',
          assignmentId: 'assign-1',
          sourceItemId: null,
          orderIndex: 2,
          itemType: 'fill_blank',
          promptSnapshot: 'Câu không có nguồn',
        },
      ],
      attempts: [
        {
          id: 'att-1',
          assignmentId: 'assign-1',
          studentId: STUDENT_1_ID,
          attemptNumber: 1,
          status: 'submitted',
          startedAt: '2026-12-10T08:00:00.000Z',
          submittedAt: '2026-12-10T08:15:00.000Z',
          score10: 6.67,
          earnedPoints: 2,
          maxPoints: 3,
          correctCount: 2,
          totalCount: 3,
          timeSpentSec: 900,
        },
      ],
      attemptAnswers: [
        {
          attemptId: 'att-1',
          assignmentItemId: 'ai-1',
          responseJson: { itemType: 'mcq', selectedIndex: 1 },
          isCorrect: false,
        },
        {
          attemptId: 'att-1',
          assignmentItemId: 'ai-2',
          responseJson: { itemType: 'true_false', selectedValue: true },
          isCorrect: true,
        },
        {
          attemptId: 'att-1',
          assignmentItemId: 'ai-3',
          responseJson: { itemType: 'fill_blank', answers: { blank_1: 'ok' } },
          isCorrect: true,
        },
      ],
      flashcardProgress: [],
      topicBySourceItemId: new Map([
        ['q-alg', 'Hàm số bậc hai'],
        ['q-geo', 'Vectơ'],
      ]),
      generatedAt: '2026-12-19T12:00:00.000Z',
    });

    expect(report.student.averageBestScore10).toBe(6.67);
    expect(report.assignmentHistory).toHaveLength(1);
    expect(report.assignmentHistory[0]?.attempts).toHaveLength(1);
    // Weakest topic (0% accuracy) comes first
    expect(report.topicBreakdown[0]).toEqual({
      topic: 'Hàm số bậc hai',
      totalAnswered: 1,
      correctCount: 0,
      wrongCount: 1,
      accuracyPercent: 0,
    });
    expect(
      report.topicBreakdown.find((t) => t.topic === 'Chưa phân chủ đề')
    ).toMatchObject({
      correctCount: 1,
      accuracyPercent: 100,
    });
  });
});

describe('teacher-analytics service ownership & read-only guardrails', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function mockClassLookup(row: {
    id: string;
    teacher_id: string;
    name: string;
    subject: string;
    join_code: string;
  } | null) {
    const maybeSingle = vi.fn().mockResolvedValue({ data: row, error: null });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    const from = vi.fn().mockReturnValue({ select });
    mocks.createSupabaseAdminClient.mockReturnValue({ from });
    return { from, select, eq, maybeSingle };
  }

  it('rejects non-UUID classId with VALIDATION_ERROR (400)', async () => {
    await expect(
      getClassProgressAnalytics(TEACHER_A_ID, 'not-a-uuid')
    ).rejects.toMatchObject({
      name: 'TeacherAnalyticsError',
      code: 'VALIDATION_ERROR',
      status: 400,
    });
  });

  it('returns CLASS_NOT_FOUND (404) when class does not exist', async () => {
    mockClassLookup(null);

    await expect(
      getClassProgressAnalytics(TEACHER_A_ID, CLASS_ID)
    ).rejects.toMatchObject({
      name: 'TeacherAnalyticsError',
      code: 'CLASS_NOT_FOUND',
      status: 404,
    });
  });

  it('strictly blocks another teacher with FORBIDDEN (403) when classes.teacher_id !== teacherId', async () => {
    mockClassLookup({
      id: CLASS_ID,
      teacher_id: TEACHER_A_ID,
      name: 'Toán 10A1',
      subject: 'Toán',
      join_code: 'K7M4P9',
    });

    const err = await getClassProgressAnalytics(TEACHER_B_ID, CLASS_ID).catch(
      (e: unknown) => e
    );

    expect(err).toBeInstanceOf(TeacherAnalyticsError);
    expect(err).toMatchObject({
      code: 'FORBIDDEN',
      status: 403,
    });

    await expect(
      getTeacherStudentClassDetail(TEACHER_B_ID, CLASS_ID, STUDENT_1_ID)
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      status: 403,
    });
  });

  it('enforces read-only DB usage in service.ts and safe client imports in ClassProgressClient.tsx', () => {
    const serviceContent = fs.readFileSync(
      path.resolve(
        __dirname,
        '../../src/modules/teacher-analytics/service.ts'
      ),
      'utf8'
    );
    expect(serviceContent).toContain("import 'server-only';");
    expect(serviceContent).not.toMatch(/\.(insert|update|delete|upsert)\s*\(/);

    const clientContent = fs.readFileSync(
      path.resolve(
        __dirname,
        '../../src/components/teacher/ClassProgressClient.tsx'
      ),
      'utf8'
    );
    expect(clientContent).toMatch(/^['"]use client['"];/m);
    expect(clientContent).not.toContain('dangerouslySetInnerHTML');
    expect(clientContent).not.toContain('supabase/admin');
    expect(clientContent).toMatch(
      /import type\s+\{[\s\S]*?\}\s+from\s+['"]@\/modules\/teacher-analytics['"]/
    );
  });
});
