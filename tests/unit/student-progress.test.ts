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
  checkMistakePracticeAnswer,
  computeStudentProgressOverview,
  countMistakesByType,
  extractStudentMistakes,
  getStudentMistakeNotebook,
  resolveItemTopic,
  type MistakeItemSnapshotInput,
  type ProgressAttemptInput,
} from '@/modules/student-progress';

const STUDENT_ID = '11111111-1111-4111-8111-111111111111';
const ITEM_ID_1 = '22222222-2222-4222-8222-222222222222';
const ITEM_ID_2 = '33333333-3333-4333-8333-333333333333';
const ITEM_ID_3 = '44444444-4444-4444-8444-444444444444';
const ASSIGNMENT_ID_1 = '55555555-5555-4555-8555-555555555555';
const ATTEMPT_ID_1 = '66666666-6666-4666-8666-666666666666';

const SERVICE_PATH = path.resolve(
  __dirname,
  '../../src/modules/student-progress/service.ts'
);
const PROGRESS_CLIENT_PATH = path.resolve(
  __dirname,
  '../../src/components/student/StudentProgressClient.tsx'
);
const MISTAKES_CLIENT_PATH = path.resolve(
  __dirname,
  '../../src/components/student/StudentMistakesClient.tsx'
);

describe('computeStudentProgressOverview (pure M7 progress aggregator)', () => {
  const fixedNow = new Date('2026-12-20T10:00:00.000Z');

  it('handles empty state cleanly without NaN or errors', () => {
    const overview = computeStudentProgressOverview({
      enrolledClasses: [],
      publishedAssignments: [],
      attempts: [],
      attemptAnswers: [],
      flashcardItems: [],
      flashcardProgress: [],
      now: fixedNow,
    });

    expect(overview.summary).toEqual({
      enrolledClassCount: 0,
      completedAssignmentCount: 0,
      totalPublishedAssignmentCount: 0,
      completionPercent: 0,
      averageScore10: null,
      totalSubmittedAttempts: 0,
      flashcardMasteredCount: 0,
      flashcardTotalCount: 0,
      flashcardDueCount: 0,
      flashcardMasteryPercent: 0,
    });
    expect(overview.topicMastery).toEqual([]);
    expect(overview.upcomingAssignments).toEqual([]);
    expect(overview.attemptHistory).toEqual([]);
    expect(overview.generatedAt).toBe(fixedNow.toISOString());
  });

  it('averages best submitted score_10 per gradable assignment and excludes in_progress attempts', () => {
    const overview = computeStudentProgressOverview({
      enrolledClasses: [
        { id: 'c1', name: 'Toán 12A1', subject: 'Toán học' },
        { id: 'c2', name: 'Lý 12A1', subject: 'Vật lý' },
      ],
      publishedAssignments: [
        {
          id: 'a1',
          classId: 'c1',
          className: 'Toán 12A1',
          subject: 'Toán học',
          title: 'Kiểm tra Hàm số',
          mode: 'exam',
          dueAt: '2026-12-22T12:00:00.000Z',
          timeLimitMin: 45,
          maxAttempts: 2,
          gradableItemCount: 10,
          flashcardItemCount: 0,
        },
        {
          id: 'a2',
          classId: 'c1',
          className: 'Toán 12A1',
          subject: 'Toán học',
          title: 'Luyện tập Tích phân',
          mode: 'practice',
          dueAt: '2026-12-25T12:00:00.000Z',
          timeLimitMin: null,
          maxAttempts: null,
          gradableItemCount: 5,
          flashcardItemCount: 0,
        },
        {
          id: 'a3',
          classId: 'c2',
          className: 'Lý 12A1',
          subject: 'Vật lý',
          title: 'Đề Dao động cơ',
          mode: 'exam',
          dueAt: '2026-12-21T12:00:00.000Z',
          timeLimitMin: 30,
          maxAttempts: 1,
          gradableItemCount: 8,
          flashcardItemCount: 0,
        },
      ],
      attempts: [
        // Assignment a1: two submitted attempts (5.5 and 8.75 -> best 8.75)
        {
          id: 'att-1',
          assignmentId: 'a1',
          attemptNumber: 1,
          status: 'submitted',
          startedAt: '2026-12-19T08:00:00.000Z',
          submittedAt: '2026-12-19T08:30:00.000Z',
          score10: 5.5,
          earnedPoints: 5.5,
          maxPoints: 10,
          correctCount: 5,
          totalCount: 10,
          timeSpentSec: 1800,
        },
        {
          id: 'att-2',
          assignmentId: 'a1',
          attemptNumber: 2,
          status: 'submitted',
          startedAt: '2026-12-20T07:00:00.000Z',
          submittedAt: '2026-12-20T07:25:00.000Z',
          score10: 8.75,
          earnedPoints: 8.75,
          maxPoints: 10,
          correctCount: 9,
          totalCount: 10,
          timeSpentSec: 1500,
        },
        // Assignment a2: one submitted attempt (7.0 -> best 7.0) + one in_progress (ignored)
        {
          id: 'att-3',
          assignmentId: 'a2',
          attemptNumber: 1,
          status: 'submitted',
          startedAt: '2026-12-20T08:00:00.000Z',
          submittedAt: '2026-12-20T08:15:00.000Z',
          score10: 7.0,
          earnedPoints: 7,
          maxPoints: 10,
          correctCount: 7,
          totalCount: 10,
          timeSpentSec: 900,
        },
        {
          id: 'att-4',
          assignmentId: 'a2',
          attemptNumber: 2,
          status: 'in_progress',
          startedAt: '2026-12-20T09:50:00.000Z',
          submittedAt: null,
          score10: null,
          earnedPoints: 0,
          maxPoints: 10,
          correctCount: 0,
          totalCount: 10,
          timeSpentSec: 0,
        },
      ],
      attemptAnswers: [],
      flashcardItems: [],
      flashcardProgress: [],
      now: fixedNow,
    });

    // Best scores: (8.75 + 7.0) / 2 = 7.875 -> round2 = 7.88
    expect(overview.summary.enrolledClassCount).toBe(2);
    expect(overview.summary.completedAssignmentCount).toBe(2);
    expect(overview.summary.totalPublishedAssignmentCount).toBe(3);
    expect(overview.summary.completionPercent).toBe(67);
    expect(overview.summary.averageScore10).toBe(7.88);
    expect(overview.summary.totalSubmittedAttempts).toBe(3);

    // Chronological newest-first order
    expect(overview.attemptHistory.map((h) => h.attemptId)).toEqual([
      'att-3',
      'att-2',
      'att-1',
    ]);

    // Only a3 is incomplete
    expect(overview.upcomingAssignments).toHaveLength(1);
    expect(overview.upcomingAssignments[0]?.assignmentId).toBe('a3');
  });

  it('sorts Topic Mastery weakest-first and applies topic fallback rules accurately', () => {
    expect(resolveItemTopic('Chương 1', true, 'Đề 1')).toBe('Chương 1');
    expect(resolveItemTopic('   ', true, 'Đề 1')).toBe('Chung');
    expect(resolveItemTopic(null, false, 'Đề Ôn Tập Học Kỳ')).toBe(
      'Đề Ôn Tập Học Kỳ'
    );
    expect(resolveItemTopic(null, false, '   ')).toBe('Chung');

    const overview = computeStudentProgressOverview({
      enrolledClasses: [{ id: 'c1', name: 'Hóa 12', subject: 'Hóa học' }],
      publishedAssignments: [
        {
          id: 'a1',
          classId: 'c1',
          className: 'Hóa 12',
          subject: 'Hóa học',
          title: 'Đề Tổng Hợp Hữu Cơ',
          mode: 'mixed',
          dueAt: null,
          timeLimitMin: null,
          maxAttempts: null,
          gradableItemCount: 6,
          flashcardItemCount: 1,
        },
      ],
      attempts: [
        {
          id: 'att-sub',
          assignmentId: 'a1',
          attemptNumber: 1,
          status: 'submitted',
          startedAt: '2026-12-20T08:00:00.000Z',
          submittedAt: '2026-12-20T08:20:00.000Z',
          score10: 6.5,
          earnedPoints: 6.5,
          maxPoints: 10,
          correctCount: 4,
          totalCount: 6,
          timeSpentSec: 1200,
        },
        {
          id: 'att-draft',
          assignmentId: 'a1',
          attemptNumber: 2,
          status: 'in_progress',
          startedAt: '2026-12-20T09:00:00.000Z',
          submittedAt: null,
          score10: null,
          earnedPoints: 0,
          maxPoints: 10,
          correctCount: 0,
          totalCount: 6,
          timeSpentSec: 0,
        },
      ],
      attemptAnswers: [
        // Este: 1/3 = 33% (weakest)
        {
          attemptId: 'att-sub',
          assignmentItemId: 'i1',
          assignmentId: 'a1',
          itemType: 'mcq',
          sourceItemTopic: 'Este - Lipit',
          hasSourceItem: true,
          isCorrect: false,
          answeredAt: '2026-12-20T08:05:00.000Z',
        },
        {
          attemptId: 'att-sub',
          assignmentItemId: 'i2',
          assignmentId: 'a1',
          itemType: 'true_false',
          sourceItemTopic: 'Este - Lipit',
          hasSourceItem: true,
          isCorrect: false,
          answeredAt: '2026-12-20T08:06:00.000Z',
        },
        {
          attemptId: 'att-sub',
          assignmentItemId: 'i3',
          assignmentId: 'a1',
          itemType: 'fill_blank',
          sourceItemTopic: 'Este - Lipit',
          hasSourceItem: true,
          isCorrect: true,
          answeredAt: '2026-12-20T08:07:00.000Z',
        },
        // Source item exists with blank topic -> 'Chung' (2/2 = 100%)
        {
          attemptId: 'att-sub',
          assignmentItemId: 'i4',
          assignmentId: 'a1',
          itemType: 'mcq',
          sourceItemTopic: '',
          hasSourceItem: true,
          isCorrect: true,
          answeredAt: '2026-12-20T08:08:00.000Z',
        },
        {
          attemptId: 'att-sub',
          assignmentItemId: 'i5',
          assignmentId: 'a1',
          itemType: 'mcq',
          sourceItemTopic: '   ',
          hasSourceItem: true,
          isCorrect: true,
          answeredAt: '2026-12-20T08:09:00.000Z',
        },
        // Deleted source item -> falls back to assignment.title ('Đề Tổng Hợp Hữu Cơ', 1/2 = 50%)
        {
          attemptId: 'att-sub',
          assignmentItemId: 'i6',
          assignmentId: 'a1',
          itemType: 'fill_blank',
          sourceItemTopic: null,
          hasSourceItem: false,
          isCorrect: false,
          answeredAt: '2026-12-20T08:10:00.000Z',
        },
        {
          attemptId: 'att-sub',
          assignmentItemId: 'i7',
          assignmentId: 'a1',
          itemType: 'mcq',
          sourceItemTopic: null,
          hasSourceItem: false,
          isCorrect: true,
          answeredAt: '2026-12-20T08:11:00.000Z',
        },
        // Flashcard & unsubmitted attempt answers MUST be excluded
        {
          attemptId: 'att-sub',
          assignmentItemId: 'fc-1',
          assignmentId: 'a1',
          itemType: 'flashcard',
          sourceItemTopic: 'Flashcard Topic',
          hasSourceItem: true,
          isCorrect: false,
          answeredAt: '2026-12-20T08:12:00.000Z',
        },
        {
          attemptId: 'att-draft',
          assignmentItemId: 'i1',
          assignmentId: 'a1',
          itemType: 'mcq',
          sourceItemTopic: 'Draft Topic',
          hasSourceItem: true,
          isCorrect: false,
          answeredAt: '2026-12-20T09:05:00.000Z',
        },
      ],
      flashcardItems: [],
      flashcardProgress: [],
      now: fixedNow,
    });

    expect(overview.topicMastery).toEqual([
      {
        topic: 'Este - Lipit',
        totalAnswered: 3,
        correctCount: 1,
        accuracyPercent: 33,
      },
      {
        topic: 'Đề Tổng Hợp Hữu Cơ',
        totalAnswered: 2,
        correctCount: 1,
        accuracyPercent: 50,
      },
      {
        topic: 'Chung',
        totalAnswered: 2,
        correctCount: 2,
        accuracyPercent: 100,
      },
    ]);
  });

  it('counts due/mastered flashcards accurately and sorts upcoming assignments by dueAt asc (nulls last)', () => {
    const overview = computeStudentProgressOverview({
      enrolledClasses: [{ id: 'c1', name: 'Anh văn 12', subject: 'Tiếng Anh' }],
      publishedAssignments: [
        {
          id: 'a-no-due',
          classId: 'c1',
          className: 'Anh văn 12',
          subject: 'Tiếng Anh',
          title: 'Bộ từ vựng Unit 1 (không hạn)',
          mode: 'flashcard_deck',
          dueAt: null,
          timeLimitMin: null,
          maxAttempts: null,
          gradableItemCount: 0,
          flashcardItemCount: 2,
        },
        {
          id: 'a-late',
          classId: 'c1',
          className: 'Anh văn 12',
          subject: 'Tiếng Anh',
          title: 'Bài hỗn hợp Unit 2',
          mode: 'mixed',
          dueAt: '2026-12-28T10:00:00.000Z',
          timeLimitMin: 20,
          maxAttempts: null,
          gradableItemCount: 3,
          flashcardItemCount: 2,
        },
        {
          id: 'a-soon',
          classId: 'c1',
          className: 'Anh văn 12',
          subject: 'Tiếng Anh',
          title: 'Kiểm tra gấp Unit 3',
          mode: 'exam',
          dueAt: '2026-12-19T10:00:00.000Z', // Overdue!
          timeLimitMin: 15,
          maxAttempts: 1,
          gradableItemCount: 5,
          flashcardItemCount: 0,
        },
      ],
      attempts: [
        // Completed quiz part of a-late, but it still has 1 due flashcard!
        {
          id: 'att-late',
          assignmentId: 'a-late',
          attemptNumber: 1,
          status: 'submitted',
          startedAt: '2026-12-19T10:00:00.000Z',
          submittedAt: '2026-12-19T10:15:00.000Z',
          score10: 9.0,
          earnedPoints: 9,
          maxPoints: 10,
          correctCount: 3,
          totalCount: 3,
          timeSpentSec: 900,
        },
      ],
      attemptAnswers: [],
      flashcardItems: [
        { assignmentItemId: 'fc-1', assignmentId: 'a-no-due' },
        { assignmentItemId: 'fc-2', assignmentId: 'a-no-due' },
        { assignmentItemId: 'fc-3', assignmentId: 'a-late' },
        { assignmentItemId: 'fc-4', assignmentId: 'a-late' },
      ],
      flashcardProgress: [
        // fc-1: mastered (box 4), not due yet
        {
          assignmentItemId: 'fc-1',
          boxLevel: 4,
          lastRating: 'mastered',
          reviewCount: 4,
          masteredAt: '2026-12-18T10:00:00.000Z',
          nextReviewAt: '2026-12-25T10:00:00.000Z',
        },
        // fc-2: unseen -> counts as DUE!
        // fc-3: mastered (box 3), due NOW (nextReviewAt === fixedNow)
        {
          assignmentItemId: 'fc-3',
          boxLevel: 3,
          lastRating: 'mastered',
          reviewCount: 2,
          masteredAt: '2026-12-17T10:00:00.000Z',
          nextReviewAt: '2026-12-20T10:00:00.000Z',
        },
        // fc-4: box 2 (not mastered), future review (not due)
        {
          assignmentItemId: 'fc-4',
          boxLevel: 2,
          lastRating: 'hard',
          reviewCount: 1,
          masteredAt: null,
          nextReviewAt: '2026-12-21T10:00:00.000Z',
        },
      ],
      now: fixedNow,
    });

    // Total cards = 4, Mastered (fc-1, fc-3) = 2 (50%), Due (unseen fc-2 + due fc-3) = 2
    expect(overview.summary.flashcardTotalCount).toBe(4);
    expect(overview.summary.flashcardMasteredCount).toBe(2);
    expect(overview.summary.flashcardDueCount).toBe(2);
    expect(overview.summary.flashcardMasteryPercent).toBe(50);

    // Upcoming sorted by dueAt ascending, null last: a-soon -> a-late (due flashcard) -> a-no-due (null dueAt)
    expect(overview.upcomingAssignments.map((u) => u.assignmentId)).toEqual([
      'a-soon',
      'a-late',
      'a-no-due',
    ]);
    expect(overview.upcomingAssignments[0]?.isOverdue).toBe(true);
    expect(overview.upcomingAssignments[1]?.isCompleted).toBe(true);
    expect(overview.upcomingAssignments[1]?.dueFlashcardCount).toBe(1);
    expect(overview.upcomingAssignments[2]?.dueAt).toBeNull();
  });

  it('caps attemptHistory at 30 most recent submitted attempts', () => {
    const attempts: ProgressAttemptInput[] = Array.from(
      { length: 35 },
      (_, idx) => {
        const day = String(Math.floor(idx / 2) + 1).padStart(2, '0');
        const hour = String((idx % 2) * 10 + 1).padStart(2, '0');
        return {
          id: `att-${idx + 1}`,
          assignmentId: 'a1',
          attemptNumber: idx + 1,
          status: 'submitted' as const,
          startedAt: `2026-11-${day}T${hour}:00:00.000Z`,
          submittedAt: `2026-11-${day}T${hour}:30:00.000Z`,
          score10: 8,
          earnedPoints: 8,
          maxPoints: 10,
          correctCount: 8,
          totalCount: 10,
          timeSpentSec: 600,
        };
      }
    );

    const overview = computeStudentProgressOverview({
      enrolledClasses: [{ id: 'c1', name: 'Lớp 1', subject: 'Toán' }],
      publishedAssignments: [
        {
          id: 'a1',
          classId: 'c1',
          className: 'Lớp 1',
          subject: 'Toán',
          title: 'Luyện tập dài hạn',
          mode: 'practice',
          dueAt: null,
          timeLimitMin: null,
          maxAttempts: null,
          gradableItemCount: 10,
          flashcardItemCount: 0,
        },
      ],
      attempts,
      attemptAnswers: [],
      flashcardItems: [],
      flashcardProgress: [],
      now: fixedNow,
    });

    expect(overview.summary.totalSubmittedAttempts).toBe(35);
    expect(overview.attemptHistory).toHaveLength(30);
    expect(overview.attemptHistory[0]?.attemptId).toBe('att-35');
    expect(overview.attemptHistory[29]?.attemptId).toBe('att-6');
  });
});

describe('extractStudentMistakes (zero answer leakage & latest-attempt clearing)', () => {
  const beforeDue = new Date('2026-12-20T09:00:00.000Z');
  const afterDue = new Date('2026-12-20T12:00:00.000Z');
  const dueAtIso = '2026-12-20T10:00:00.000Z';

  const baseAssignments = [
    {
      id: 'a-after-due',
      title: 'Đề kiểm tra Giữa kỳ',
      className: 'Lớp 12A1',
      showAnswerPolicy: 'after_due' as const,
      dueAt: dueAtIso,
    },
    {
      id: 'a-after-submit',
      title: 'Luyện tập Chương 1',
      className: 'Lớp 12A1',
      showAnswerPolicy: 'after_submit' as const,
      dueAt: '2026-12-30T10:00:00.000Z',
    },
  ];

  const baseItems: MistakeItemSnapshotInput[] = [
    {
      assignmentItemId: 'item-locked',
      assignmentId: 'a-after-due',
      itemType: 'mcq',
      promptSnapshot: 'Câu hỏi thi chưa đến hạn công bố?',
      publicPayloadSnapshot: { options: ['A', 'B', 'C', 'D'] },
      sourceItemTopic: 'Đại số',
      hasSourceItem: true,
    },
    {
      assignmentItemId: 'item-mcq',
      assignmentId: 'a-after-submit',
      itemType: 'mcq',
      promptSnapshot: 'Đạo hàm của x^2 là gì?',
      publicPayloadSnapshot: { options: ['x', '2x', 'x^2', '2'] },
      sourceItemTopic: 'Giải tích',
      hasSourceItem: true,
    },
    {
      assignmentItemId: 'item-tf',
      assignmentId: 'a-after-submit',
      itemType: 'true_false',
      promptSnapshot: 'Số 2 là số nguyên tố chẵn duy nhất.',
      publicPayloadSnapshot: {},
      sourceItemTopic: 'Số học',
      hasSourceItem: true,
    },
    {
      assignmentItemId: 'item-fb',
      assignmentId: 'a-after-submit',
      itemType: 'fill_blank',
      promptSnapshot: 'Hoàn thành câu',
      publicPayloadSnapshot: {
        template: 'Thủ đô Việt Nam là {{b1}}.',
        blanks: [{ id: 'b1', hint: '2 chữ' }],
      },
      sourceItemTopic: 'Địa lý',
      hasSourceItem: true,
    },
    {
      assignmentItemId: 'item-fc',
      assignmentId: 'a-after-submit',
      itemType: 'flashcard',
      promptSnapshot: 'Thẻ ghi nhớ',
      publicPayloadSnapshot: { front: 'Hello' },
      sourceItemTopic: 'Từ vựng',
      hasSourceItem: true,
    },
  ];

  it('enforces show_answer_policy: excludes after_due wrong answers before dueAt (ZERO answer leakage)', () => {
    const attempts = [
      {
        id: 'att-locked',
        assignmentId: 'a-after-due',
        attemptNumber: 1,
        status: 'submitted' as const,
        startedAt: '2026-12-20T08:00:00.000Z',
        submittedAt: '2026-12-20T08:30:00.000Z',
      },
    ];
    const attemptAnswers = [
      {
        attemptId: 'att-locked',
        assignmentItemId: 'item-locked',
        isCorrect: false,
        answeredAt: '2026-12-20T08:15:00.000Z',
      },
    ];

    // Before dueAt -> MUST BE EMPTY (zero leakage)
    const before = extractStudentMistakes({
      assignments: baseAssignments,
      attempts,
      attemptAnswers,
      items: baseItems,
      now: beforeDue,
    });
    expect(before).toEqual([]);

    // After dueAt -> Now revealed and included
    const after = extractStudentMistakes({
      assignments: baseAssignments,
      attempts,
      attemptAnswers,
      items: baseItems,
      now: afterDue,
    });
    expect(after).toHaveLength(1);
    expect(after[0]?.assignmentItemId).toBe('item-locked');
    expect(after[0]?.wrongCount).toBe(1);
    // Ensure zero answer key or explanation fields exist on DTO
    expect('answerPayload' in (after[0] as object)).toBe(false);
    expect('answer_payload_snapshot' in (after[0] as object)).toBe(false);
    expect('explanation' in (after[0] as object)).toBe(false);
  });

  it('automatically clears mistakes once answered correctly on a newer submitted attempt and excludes flashcards', () => {
    const attempts = [
      {
        id: 'att-1',
        assignmentId: 'a-after-submit',
        attemptNumber: 1,
        status: 'submitted' as const,
        startedAt: '2026-12-19T08:00:00.000Z',
        submittedAt: '2026-12-19T08:20:00.000Z',
      },
      {
        id: 'att-2',
        assignmentId: 'a-after-submit',
        attemptNumber: 2,
        status: 'submitted' as const,
        startedAt: '2026-12-20T08:00:00.000Z',
        submittedAt: '2026-12-20T08:20:00.000Z',
      },
      {
        id: 'att-draft',
        assignmentId: 'a-after-submit',
        attemptNumber: 3,
        status: 'in_progress' as const,
        startedAt: '2026-12-20T08:40:00.000Z',
        submittedAt: null,
      },
    ];

    const attemptAnswers = [
      // item-mcq: wrong in att-1, RIGHT in att-2 -> CLEARED!
      {
        attemptId: 'att-1',
        assignmentItemId: 'item-mcq',
        isCorrect: false,
        answeredAt: '2026-12-19T08:10:00.000Z',
      },
      {
        attemptId: 'att-2',
        assignmentItemId: 'item-mcq',
        isCorrect: true,
        answeredAt: '2026-12-20T08:10:00.000Z',
      },
      // item-tf: wrong in att-1 AND wrong in att-2 -> KEPT with wrongCount = 2
      {
        attemptId: 'att-1',
        assignmentItemId: 'item-tf',
        isCorrect: false,
        answeredAt: '2026-12-19T08:12:00.000Z',
      },
      {
        attemptId: 'att-2',
        assignmentItemId: 'item-tf',
        isCorrect: false,
        answeredAt: '2026-12-20T08:12:00.000Z',
      },
      // item-fb: RIGHT in att-1, WRONG in att-2 -> KEPT with wrongCount = 1
      {
        attemptId: 'att-1',
        assignmentItemId: 'item-fb',
        isCorrect: true,
        answeredAt: '2026-12-19T08:14:00.000Z',
      },
      {
        attemptId: 'att-2',
        assignmentItemId: 'item-fb',
        isCorrect: false,
        answeredAt: '2026-12-20T08:14:00.000Z',
      },
      // item-fc: flashcard -> MUST NEVER appear in mistakes
      {
        attemptId: 'att-2',
        assignmentItemId: 'item-fc',
        isCorrect: false,
        answeredAt: '2026-12-20T08:16:00.000Z',
      },
      // in_progress draft right answer -> MUST NOT clear item-tf!
      {
        attemptId: 'att-draft',
        assignmentItemId: 'item-tf',
        isCorrect: true,
        answeredAt: '2026-12-20T08:45:00.000Z',
      },
    ];

    const mistakes = extractStudentMistakes({
      assignments: baseAssignments,
      attempts,
      attemptAnswers,
      items: baseItems,
      now: beforeDue,
    });

    expect(mistakes.map((m) => m.assignmentItemId)).toEqual([
      'item-tf',
      'item-fb',
    ]);

    const tfMistake = mistakes.find((m) => m.assignmentItemId === 'item-tf');
    expect(tfMistake?.wrongCount).toBe(2);
    expect(tfMistake?.lastWrongAt).toBe('2026-12-20T08:20:00.000Z');

    const fbMistake = mistakes.find((m) => m.assignmentItemId === 'item-fb');
    expect(fbMistake?.wrongCount).toBe(1);

    expect(countMistakesByType(mistakes)).toEqual({
      mcq: 0,
      true_false: 1,
      fill_blank: 1,
    });
  });
});

describe('checkMistakePracticeAnswer (server security & grading invariants)', () => {
  beforeEach(() => {
    mocks.createSupabaseAdminClient.mockReset();
  });

  function mockCheckDb(options: {
    itemRow: Record<string, unknown> | null;
    assignmentRow?: Record<string, unknown> | null;
    isActiveMember?: boolean;
    submittedAttempts?: Array<{ id: string }>;
    wrongAnswers?: Array<{ id: string }>;
  }) {
    const isActiveMember = options.isActiveMember ?? true;
    const normalizedAssignmentRow = options.assignmentRow
      ? {
          class_id: '77777777-7777-4777-8777-777777777777',
          is_published: true,
          ...options.assignmentRow,
        }
      : null;

    const from = vi.fn((table: string) => {
      if (table === 'assignment_items') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: options.itemRow,
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'assignments') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: normalizedAssignmentRow,
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'class_members') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: isActiveMember ? { status: 'active' } : null,
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === 'attempts') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({
                  data: options.submittedAttempts ?? [],
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      if (table === 'attempt_answers') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                in: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue({
                    data: options.wrongAnswers ?? [],
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table queried: ${table}`);
    });

    mocks.createSupabaseAdminClient.mockReturnValue({ from });
    return { from };
  }

  it('blocks check with 403 ANSWERS_NOT_REVEALED for after_due assignment before dueAt', async () => {
    mockCheckDb({
      itemRow: {
        id: ITEM_ID_1,
        assignment_id: ASSIGNMENT_ID_1,
        points: 1,
        item_type: 'mcq',
        prompt_snapshot: 'Câu hỏi thi',
        public_payload_snapshot: { options: ['A', 'B', 'C', 'D'] },
        answer_payload_snapshot: { correct_index: 1 },
        explanation_snapshot: 'Giải thích ẩn',
      },
      assignmentRow: {
        id: ASSIGNMENT_ID_1,
        show_answer_policy: 'after_due',
        due_at: '2026-12-25T10:00:00.000Z',
      },
    });

    await expect(
      checkMistakePracticeAnswer(
        STUDENT_ID,
        ITEM_ID_1,
        { itemType: 'mcq', selectedIndex: 1 },
        new Date('2026-12-20T10:00:00.000Z')
      )
    ).rejects.toMatchObject({
      code: 'ANSWERS_NOT_REVEALED',
      status: 403,
    });
  });

  it('blocks check with 404 MISTAKE_NOT_FOUND when student has no wrong answer for the item', async () => {
    mockCheckDb({
      itemRow: {
        id: ITEM_ID_1,
        assignment_id: ASSIGNMENT_ID_1,
        points: 1,
        item_type: 'mcq',
        prompt_snapshot: 'Câu hỏi',
        public_payload_snapshot: { options: ['A', 'B', 'C', 'D'] },
        answer_payload_snapshot: { correct_index: 2 },
        explanation_snapshot: 'Giải thích',
      },
      assignmentRow: {
        id: ASSIGNMENT_ID_1,
        show_answer_policy: 'after_submit',
        due_at: null,
      },
      submittedAttempts: [{ id: ATTEMPT_ID_1 }],
      wrongAnswers: [],
    });

    await expect(
      checkMistakePracticeAnswer(STUDENT_ID, ITEM_ID_1, {
        itemType: 'mcq',
        selectedIndex: 2,
      })
    ).rejects.toMatchObject({
      code: 'MISTAKE_NOT_FOUND',
      status: 404,
    });
  });

  it('ALWAYS returns explanation: null for true_false even when DB explanation_snapshot is non-empty', async () => {
    mockCheckDb({
      itemRow: {
        id: ITEM_ID_2,
        assignment_id: ASSIGNMENT_ID_1,
        points: 1,
        item_type: 'true_false',
        prompt_snapshot: 'Trái Đất quay quanh Mặt Trời.',
        public_payload_snapshot: {},
        answer_payload_snapshot: { correct_value: true },
        explanation_snapshot: 'Chuỗi giải thích này PHẢI bị chặn tuyệt đối!',
      },
      assignmentRow: {
        id: ASSIGNMENT_ID_1,
        show_answer_policy: 'after_submit',
        due_at: null,
      },
      submittedAttempts: [{ id: ATTEMPT_ID_1 }],
      wrongAnswers: [{ id: 'wrong-ans-1' }],
    });

    const result = await checkMistakePracticeAnswer(STUDENT_ID, ITEM_ID_2, {
      itemType: 'true_false',
      selectedValue: true,
    });

    expect(result).toEqual({
      assignmentItemId: ITEM_ID_2,
      itemType: 'true_false',
      isCorrect: true,
      correctAnswer: { correctValue: true },
      explanation: null,
    });
  });

  it('grades fill_blank with Vietnamese Unicode NFC normalization and returns blankResults + explanation', async () => {
    mockCheckDb({
      itemRow: {
        id: ITEM_ID_3,
        assignment_id: ASSIGNMENT_ID_1,
        points: 2,
        item_type: 'fill_blank',
        prompt_snapshot: 'Điền tên thành phố',
        public_payload_snapshot: {
          template: 'Thủ đô Việt Nam là {{b1}}.',
          blanks: [{ id: 'b1' }],
        },
        answer_payload_snapshot: {
          blanks: [
            {
              id: 'b1',
              accepted: ['Hà Nội'],
              case_sensitive: false,
              ignore_diacritics: false,
            },
          ],
        },
        explanation_snapshot: 'Hà Nội là thủ đô của Việt Nam.',
      },
      assignmentRow: {
        id: ASSIGNMENT_ID_1,
        show_answer_policy: 'immediate',
        due_at: null,
      },
      submittedAttempts: [{ id: ATTEMPT_ID_1 }],
      wrongAnswers: [{ id: 'wrong-ans-2' }],
    });

    // Send NFD decomposed Vietnamese with extra spaces
    const nfdInput = '  Ha\u0300   No\u0302\u0323i  ';
    const result = await checkMistakePracticeAnswer(STUDENT_ID, ITEM_ID_3, {
      itemType: 'fill_blank',
      answers: { b1: nfdInput },
    });

    expect(result.itemType).toBe('fill_blank');
    expect(result.isCorrect).toBe(true);
    expect(result.explanation).toBe('Hà Nội là thủ đô của Việt Nam.');
    if (result.itemType === 'fill_blank') {
      expect(result.blankResults).toHaveLength(1);
      expect(result.blankResults[0]?.isCorrect).toBe(true);
    }
  });

  it('blocks removed student or unpublished assignment with 403 FORBIDDEN in checkMistakePracticeAnswer', async () => {
    mockCheckDb({
      itemRow: {
        id: ITEM_ID_1,
        assignment_id: ASSIGNMENT_ID_1,
        points: 1,
        item_type: 'mcq',
        prompt_snapshot: 'Câu hỏi',
        public_payload_snapshot: { options: ['A', 'B', 'C', 'D'] },
        answer_payload_snapshot: { correct_index: 1 },
        explanation_snapshot: 'Giải thích',
      },
      assignmentRow: {
        id: ASSIGNMENT_ID_1,
        show_answer_policy: 'after_submit',
        due_at: null,
        is_published: true,
      },
      isActiveMember: false,
      submittedAttempts: [{ id: ATTEMPT_ID_1 }],
      wrongAnswers: [{ id: 'wrong-1' }],
    });

    await expect(
      checkMistakePracticeAnswer(STUDENT_ID, ITEM_ID_1, {
        itemType: 'mcq',
        selectedIndex: 1,
      })
    ).rejects.toMatchObject({ code: 'FORBIDDEN', status: 403 });

    mockCheckDb({
      itemRow: {
        id: ITEM_ID_1,
        assignment_id: ASSIGNMENT_ID_1,
        points: 1,
        item_type: 'mcq',
        prompt_snapshot: 'Câu hỏi',
        public_payload_snapshot: { options: ['A', 'B', 'C', 'D'] },
        answer_payload_snapshot: { correct_index: 1 },
        explanation_snapshot: 'Giải thích',
      },
      assignmentRow: {
        id: ASSIGNMENT_ID_1,
        show_answer_policy: 'after_submit',
        due_at: null,
        is_published: false,
      },
      isActiveMember: true,
      submittedAttempts: [{ id: ATTEMPT_ID_1 }],
      wrongAnswers: [{ id: 'wrong-1' }],
    });

    await expect(
      checkMistakePracticeAnswer(STUDENT_ID, ITEM_ID_1, {
        itemType: 'mcq',
        selectedIndex: 1,
      })
    ).rejects.toMatchObject({ code: 'FORBIDDEN', status: 403 });
  });

  it('returns empty mistake notebook when student has no active class memberships', async () => {
    const from = vi.fn((table: string) => {
      if (table === 'class_members') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          }),
        };
      }
      if (table === 'attempts') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({
                data: [
                  {
                    id: ATTEMPT_ID_1,
                    assignment_id: ASSIGNMENT_ID_1,
                    attempt_number: 1,
                    status: 'submitted',
                    started_at: '2026-12-20T08:00:00.000Z',
                    submitted_at: '2026-12-20T08:10:00.000Z',
                  },
                ],
                error: null,
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table queried: ${table}`);
    });

    mocks.createSupabaseAdminClient.mockReturnValue({ from });

    const notebook = await getStudentMistakeNotebook(STUDENT_ID);
    expect(notebook.totalMistakes).toBe(0);
    expect(notebook.mistakes).toEqual([]);
  });
});

describe('M7 static architectural & security guardrails', () => {
  it('enforces read-only DB access and zero answer_payload projection in dashboard/notebook queries', () => {
    const source = fs.readFileSync(SERVICE_PATH, 'utf8');

    expect(source).toContain("import 'server-only';");
    // Read-only invariant: NEVER write to any table
    expect(source).not.toMatch(/\.(insert|update|upsert|delete|rpc)\s*\(/);

    // Public select constants MUST NOT contain answer_payload or explanation
    const progressCols = source.match(
      /const PROGRESS_ITEM_METADATA_COLUMNS\s*=\s*['"]([^'"]+)['"]/
    )?.[1];
    expect(progressCols).toBeDefined();
    expect(progressCols).not.toContain('answer_payload');
    expect(progressCols).not.toContain('explanation');

    const mistakeCols = source.match(
      /const MISTAKE_PUBLIC_ITEM_COLUMNS\s*=\s*['"]([^'"]+)['"]/
    )?.[1];
    expect(mistakeCols).toBeDefined();
    expect(mistakeCols).not.toContain('answer_payload');
    expect(mistakeCols).not.toContain('explanation');
  });

  it('keeps M7 client components free of dangerouslySetInnerHTML and runtime @/modules/* imports', () => {
    const runtimeModuleImport =
      /import\s+(?!type\b)[^;]*from\s+['"]@\/modules\/[^'"]+['"]/;

    for (const filePath of [PROGRESS_CLIENT_PATH, MISTAKES_CLIENT_PATH]) {
      const source = fs.readFileSync(filePath, 'utf8');
      expect(source).not.toContain('dangerouslySetInnerHTML');
      expect(source).not.toContain('supabase/admin');
      expect(source).not.toMatch(runtimeModuleImport);
    }
  });
});
