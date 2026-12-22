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
  checkItemSchema,
  checkSinglePracticeItem,
  computeAttemptDeadlineIso,
  flipFlashcard,
  flipFlashcardSchema,
  getAttemptState,
  isAssignmentPastDue,
  isAttemptDeadlineExceeded,
  mapRpcSubmissionError,
  reviewFlashcardSchema,
  sanitizeRevealedExplanation,
  shouldRevealAnswers,
  startAttemptSchema,
  startOrResumeAssignmentSession,
  submitAttemptAnswers,
  submitAttemptSchema,
} from '@/modules/attempts';

const RENDERERS_DIR = path.resolve(
  __dirname,
  '../../src/components/question-renderers'
);
const STUDENT_COMPONENTS_DIR = path.resolve(
  __dirname,
  '../../src/components/student'
);
const ATTEMPTS_SERVICE_PATH = path.resolve(
  __dirname,
  '../../src/modules/attempts/service.ts'
);

const VALID_UUID_1 = '11111111-1111-4111-8111-111111111111';
const VALID_UUID_2 = '22222222-2222-4222-8222-222222222222';
const VALID_UUID_3 = '33333333-3333-4333-8333-333333333333';

describe('shouldRevealAnswers policy (3 policies × in_progress/submitted/expired)', () => {
  const beforeDue = new Date('2026-12-20T09:59:59.000Z');
  const exactDue = new Date('2026-12-20T10:00:00.000Z');
  const afterDue = new Date('2026-12-20T10:00:01.000Z');
  const dueAtIso = '2026-12-20T10:00:00.000Z';

  it('ALWAYS returns false when attempt is in_progress across all policies', () => {
    expect(shouldRevealAnswers('immediate', 'in_progress', null, afterDue)).toBe(false);
    expect(shouldRevealAnswers('after_submit', 'in_progress', null, afterDue)).toBe(false);
    expect(shouldRevealAnswers('after_due', 'in_progress', dueAtIso, afterDue)).toBe(false);
    expect(shouldRevealAnswers('after_due', 'in_progress', null, afterDue)).toBe(false);
  });

  it('reveals answers after submit for immediate and after_submit policies', () => {
    expect(shouldRevealAnswers('immediate', 'submitted', dueAtIso, beforeDue)).toBe(true);
    expect(shouldRevealAnswers('after_submit', 'submitted', dueAtIso, beforeDue)).toBe(true);
    expect(shouldRevealAnswers('immediate', 'expired', dueAtIso, beforeDue)).toBe(true);
    expect(shouldRevealAnswers('after_submit', 'expired', dueAtIso, beforeDue)).toBe(true);
  });

  it('enforces due_at gate for after_due policy (hides before due, reveals at/after due or when dueAt is null)', () => {
    expect(shouldRevealAnswers('after_due', 'submitted', dueAtIso, beforeDue)).toBe(false);
    expect(shouldRevealAnswers('after_due', 'expired', dueAtIso, beforeDue)).toBe(false);

    expect(shouldRevealAnswers('after_due', 'submitted', dueAtIso, exactDue)).toBe(true);
    expect(shouldRevealAnswers('after_due', 'submitted', dueAtIso, afterDue)).toBe(true);
    expect(shouldRevealAnswers('after_due', 'expired', dueAtIso, afterDue)).toBe(true);

    expect(shouldRevealAnswers('after_due', 'submitted', null, beforeDue)).toBe(true);
  });

  it('fails closed (returns false) on malformed dueAt timestamp', () => {
    expect(
      shouldRevealAnswers('after_due', 'submitted', 'not-a-real-date', afterDue)
    ).toBe(false);
  });
});

describe('sanitizeRevealedExplanation domain invariant (agent.md Section 2 & 8)', () => {
  it('ALWAYS returns null for true_false and flashcard even if a non-empty string exists', () => {
    expect(
      sanitizeRevealedExplanation(
        'true_false',
        'Giải thích bị cấm đối với câu hỏi Đúng/Sai.'
      )
    ).toBeNull();
    expect(
      sanitizeRevealedExplanation(
        'flashcard',
        'Giải thích bị cấm đối với thẻ Flashcard.'
      )
    ).toBeNull();
  });

  it('preserves trimmed explanation for mcq and fill_blank and normalizes blanks to null', () => {
    expect(
      sanitizeRevealedExplanation('mcq', '   Đáp án B đúng vì 2 + 2 = 4.  ')
    ).toBe('Đáp án B đúng vì 2 + 2 = 4.');
    expect(
      sanitizeRevealedExplanation('fill_blank', '  Hà Nội là thủ đô Việt Nam. ')
    ).toBe('Hà Nội là thủ đô Việt Nam.');

    expect(sanitizeRevealedExplanation('mcq', '   ')).toBeNull();
    expect(sanitizeRevealedExplanation('mcq', null)).toBeNull();
    expect(sanitizeRevealedExplanation('fill_blank', undefined)).toBeNull();
  });
});

describe('computeAttemptDeadlineIso & isAttemptDeadlineExceeded', () => {
  const startedAt = '2026-12-20T08:00:00.000Z';

  it('returns null when assignment has no time limit', () => {
    expect(computeAttemptDeadlineIso(startedAt, null)).toBeNull();
    expect(computeAttemptDeadlineIso(startedAt, 0)).toBeNull();
    expect(computeAttemptDeadlineIso(startedAt, -5)).toBeNull();
    expect(
      isAttemptDeadlineExceeded(startedAt, null, new Date('2030-01-01T00:00:00.000Z'))
    ).toBe(false);
  });

  it('computes exact ISO deadline for positive timeLimitMin', () => {
    expect(computeAttemptDeadlineIso(startedAt, 45)).toBe(
      '2026-12-20T08:45:00.000Z'
    );
    expect(computeAttemptDeadlineIso(startedAt, 90)).toBe(
      '2026-12-20T09:30:00.000Z'
    );
  });

  it('throws on invalid startedAt timestamp when timeLimitMin is positive', () => {
    expect(() => computeAttemptDeadlineIso('invalid-date', 30)).toThrow(
      RangeError
    );
  });

  it('respects server grace window when checking expiration', () => {
    // 10s past 45min limit -> still inside 15s grace window
    expect(
      isAttemptDeadlineExceeded(
        startedAt,
        45,
        new Date('2026-12-20T08:45:10.000Z'),
        15
      )
    ).toBe(false);

    // Exact boundary (15s) -> allowed (<= hardDeadline)
    expect(
      isAttemptDeadlineExceeded(
        startedAt,
        45,
        new Date('2026-12-20T08:45:15.000Z'),
        15
      )
    ).toBe(false);

    // 16s past 45min limit -> exceeded!
    expect(
      isAttemptDeadlineExceeded(
        startedAt,
        45,
        new Date('2026-12-20T08:45:16.000Z'),
        15
      )
    ).toBe(true);
  });
});

describe('isAssignmentPastDue', () => {
  const dueAt = '2026-12-20T10:00:00.000Z';

  it('returns false when dueAt is null', () => {
    expect(isAssignmentPastDue(null, new Date('2030-01-01T00:00:00.000Z'))).toBe(
      false
    );
  });

  it('enforces exact boundary and optional grace window', () => {
    expect(
      isAssignmentPastDue(dueAt, new Date('2026-12-20T09:59:59.000Z'), 0)
    ).toBe(false);
    expect(
      isAssignmentPastDue(dueAt, new Date('2026-12-20T10:00:00.000Z'), 0)
    ).toBe(false);
    expect(
      isAssignmentPastDue(dueAt, new Date('2026-12-20T10:00:01.000Z'), 0)
    ).toBe(true);
    expect(
      isAssignmentPastDue(dueAt, new Date('2026-12-20T10:00:15.000Z'), 15)
    ).toBe(false);
    expect(
      isAssignmentPastDue(dueAt, new Date('2026-12-20T10:00:16.000Z'), 15)
    ).toBe(true);
  });

  it('fails closed (returns true) on malformed dueAt timestamp', () => {
    expect(
      isAssignmentPastDue('invalid-due-date', new Date('2026-12-20T08:00:00.000Z'))
    ).toBe(true);
  });
});

describe('mapRpcSubmissionError', () => {
  it('maps ATTEMPT_ALREADY_SUBMITTED to HTTP 409', () => {
    const mapped = mapRpcSubmissionError('ATTEMPT_ALREADY_SUBMITTED');
    expect(mapped.code).toBe('ATTEMPT_ALREADY_SUBMITTED');
    expect(mapped.status).toBe(409);
  });

  it('maps ATTEMPT_TIME_EXPIRED to HTTP 409', () => {
    const mapped = mapRpcSubmissionError('ATTEMPT_TIME_EXPIRED');
    expect(mapped.code).toBe('ATTEMPT_TIME_EXPIRED');
    expect(mapped.status).toBe(409);
  });

  it('maps ASSIGNMENT_PAST_DUE, NOT_ENROLLED, and ASSIGNMENT_NOT_PUBLISHED', () => {
    expect(mapRpcSubmissionError('ASSIGNMENT_PAST_DUE')).toMatchObject({
      code: 'ASSIGNMENT_PAST_DUE',
      status: 409,
    });
    expect(mapRpcSubmissionError('NOT_ENROLLED')).toMatchObject({
      code: 'NOT_ENROLLED',
      status: 403,
    });
    expect(mapRpcSubmissionError('ASSIGNMENT_NOT_PUBLISHED')).toMatchObject({
      code: 'ASSIGNMENT_NOT_PUBLISHED',
      status: 403,
    });
  });

  it('maps ATTEMPT_NOT_OPEN to HTTP 409', () => {
    const mapped = mapRpcSubmissionError('ATTEMPT_NOT_OPEN');
    expect(mapped.code).toBe('ATTEMPT_NOT_OPEN');
    expect(mapped.status).toBe(409);
  });

  it('maps ATTEMPT_NOT_FOUND to HTTP 404', () => {
    const mapped = mapRpcSubmissionError('ATTEMPT_NOT_FOUND');
    expect(mapped.code).toBe('ATTEMPT_NOT_FOUND');
    expect(mapped.status).toBe(404);
  });

  it('maps INVALID_ASSIGNMENT_ITEM to HTTP 400', () => {
    const mapped = mapRpcSubmissionError('INVALID_ASSIGNMENT_ITEM');
    expect(mapped.code).toBe('INVALID_ASSIGNMENT_ITEM');
    expect(mapped.status).toBe(400);
  });

  it('maps PostgreSQL 23505 duplicate key error to HTTP 409 DUPLICATE_ANSWER', () => {
    const byCode = mapRpcSubmissionError(
      'duplicate key value violates unique constraint',
      '23505'
    );
    expect(byCode.code).toBe('DUPLICATE_ANSWER');
    expect(byCode.status).toBe(409);

    const byMessage = mapRpcSubmissionError('ERROR 23505: unique violation');
    expect(byMessage.code).toBe('DUPLICATE_ANSWER');
    expect(byMessage.status).toBe(409);
  });

  it('falls back to 500 DATABASE_ERROR for unknown failures', () => {
    const mapped = mapRpcSubmissionError('unexpected connection reset');
    expect(mapped.code).toBe('DATABASE_ERROR');
    expect(mapped.status).toBe(500);
  });
});

describe('attempts & flashcards Zod input schemas', () => {
  it('validates startAttempt, flipFlashcard, reviewFlashcard, checkItem, and submitAttempt payloads', () => {
    expect(startAttemptSchema.safeParse({ assignmentId: VALID_UUID_1 }).success).toBe(true);
    expect(startAttemptSchema.safeParse({ assignmentId: 'not-a-uuid' }).success).toBe(false);

    expect(flipFlashcardSchema.safeParse({ assignmentItemId: VALID_UUID_1 }).success).toBe(true);
    expect(
      reviewFlashcardSchema.safeParse({
        assignmentItemId: VALID_UUID_1,
        rating: 'mastered',
      }).success
    ).toBe(true);
    expect(
      reviewFlashcardSchema.safeParse({
        assignmentItemId: VALID_UUID_1,
        rating: 'invalid_rating',
      }).success
    ).toBe(false);

    expect(
      checkItemSchema.safeParse({
        assignmentItemId: VALID_UUID_1,
        response: { itemType: 'mcq', selectedIndex: 2 },
      }).success
    ).toBe(true);

    expect(
      submitAttemptSchema.safeParse({
        responses: {
          [VALID_UUID_1]: { itemType: 'true_false', selectedValue: true },
          [VALID_UUID_2]: {
            itemType: 'fill_blank',
            answers: { blank_1: 'Hà Nội' },
          },
        },
      }).success
    ).toBe(true);

    // Rejects unknown fields (strict mode) and client-supplied score tampering
    expect(
      submitAttemptSchema.safeParse({
        responses: {},
        score10: 10,
      }).success
    ).toBe(false);
  });
});

describe('server service security invariants (mocked Supabase admin)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects flipFlashcard with 403 FLASHCARD_ONLY_ENDPOINT when item_type is not flashcard', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: VALID_UUID_1,
        assignment_id: VALID_UUID_2,
        item_type: 'mcq',
        answer_payload_snapshot: { correctIndex: 2 },
      },
      error: null,
    });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    const from = vi.fn().mockReturnValue({ select });

    mocks.createSupabaseAdminClient.mockReturnValue({ from });

    await expect(
      flipFlashcard(VALID_UUID_3, { assignmentItemId: VALID_UUID_1 })
    ).rejects.toMatchObject({
      code: 'FLASHCARD_ONLY_ENDPOINT',
      status: 403,
    });
  });

  it('blocks immediate check on exam mode with 403 IMMEDIATE_CHECK_FORBIDDEN', async () => {
    const from = vi.fn((table: string) => {
      if (table === 'attempts') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  id: VALID_UUID_1,
                  assignment_id: VALID_UUID_2,
                  student_id: VALID_UUID_3,
                  attempt_number: 1,
                  status: 'in_progress',
                  started_at: new Date().toISOString(),
                  submitted_at: null,
                  score_10: null,
                  earned_points: 0,
                  max_points: 1,
                  correct_count: 0,
                  total_count: 1,
                  time_spent_sec: 0,
                },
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
                data: {
                  id: VALID_UUID_2,
                  class_id: VALID_UUID_2,
                  teacher_id: VALID_UUID_2,
                  title: 'Đề kiểm tra giữa kỳ',
                  description: '',
                  mode: 'exam',
                  time_limit_min: 30,
                  max_attempts: 1,
                  due_at: null,
                  show_answer_policy: 'immediate',
                  is_published: true,
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                },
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
                    data: { status: 'active' },
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        };
      }
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { id: VALID_UUID_2, name: 'Lớp 12A1', subject: 'Toán' },
              error: null,
            }),
          }),
        }),
      };
    });

    mocks.createSupabaseAdminClient.mockReturnValue({ from });

    await expect(
      checkSinglePracticeItem(VALID_UUID_3, VALID_UUID_1, {
        assignmentItemId: VALID_UUID_2,
        response: { itemType: 'mcq', selectedIndex: 0 },
      })
    ).rejects.toMatchObject({
      code: 'IMMEDIATE_CHECK_FORBIDDEN',
      status: 403,
    });
  });

  it('maps RPC ATTEMPT_TIME_EXPIRED to 409 during submitAttemptAnswers', async () => {
    const from = vi.fn((table: string) => {
      if (table === 'attempts') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  id: VALID_UUID_1,
                  assignment_id: VALID_UUID_2,
                  student_id: VALID_UUID_3,
                  attempt_number: 1,
                  status: 'in_progress',
                  started_at: '2026-01-01T00:00:00.000Z',
                  submitted_at: null,
                  score_10: null,
                  earned_points: 0,
                  max_points: 1,
                  correct_count: 0,
                  total_count: 1,
                  time_spent_sec: 0,
                },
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
                data: {
                  id: VALID_UUID_2,
                  class_id: VALID_UUID_2,
                  teacher_id: VALID_UUID_2,
                  title: 'Đề thi',
                  description: '',
                  mode: 'exam',
                  time_limit_min: 15,
                  max_attempts: 1,
                  due_at: null,
                  show_answer_policy: 'after_submit',
                  is_published: true,
                  created_at: '2026-01-01T00:00:00.000Z',
                  updated_at: '2026-01-01T00:00:00.000Z',
                },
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
                    data: { status: 'active' },
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === 'assignment_items') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({
                data: [
                  {
                    id: VALID_UUID_2,
                    assignment_id: VALID_UUID_2,
                    order_index: 0,
                    points: 1,
                    item_type: 'true_false',
                    prompt_snapshot: '2 là số nguyên tố.',
                    public_payload_snapshot: {},
                    answer_payload_snapshot: { correctValue: true },
                    explanation_snapshot: null,
                  },
                ],
                error: null,
              }),
            }),
          }),
        };
      }
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { id: VALID_UUID_2, name: 'Lớp 12A1', subject: 'Toán' },
              error: null,
            }),
          }),
        }),
      };
    });

    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'ATTEMPT_TIME_EXPIRED', code: '22007' },
    });

    mocks.createSupabaseAdminClient.mockReturnValue({ from, rpc });

    await expect(
      submitAttemptAnswers(VALID_UUID_3, VALID_UUID_1, {
        responses: {
          [VALID_UUID_2]: { itemType: 'true_false', selectedValue: true },
        },
      })
    ).rejects.toMatchObject({
      code: 'ATTEMPT_TIME_EXPIRED',
      status: 409,
    });
  });

  it('blocks removed student (NOT_ENROLLED 403) from submitting or viewing attempt answers', async () => {
    const buildRemovedStudentMock = (attemptStatus: 'in_progress' | 'submitted') =>
      vi.fn((table: string) => {
        if (table === 'attempts') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: {
                    id: VALID_UUID_1,
                    assignment_id: VALID_UUID_2,
                    student_id: VALID_UUID_3,
                    attempt_number: 1,
                    status: attemptStatus,
                    started_at: new Date().toISOString(),
                    submitted_at: attemptStatus === 'submitted' ? new Date().toISOString() : null,
                    score_10: attemptStatus === 'submitted' ? 8 : null,
                    earned_points: 0,
                    max_points: 1,
                    correct_count: 0,
                    total_count: 1,
                    time_spent_sec: 0,
                  },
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
                  data: {
                    id: VALID_UUID_2,
                    class_id: VALID_UUID_2,
                    teacher_id: VALID_UUID_2,
                    title: 'Đề thi',
                    description: '',
                    mode: 'exam',
                    time_limit_min: 30,
                    max_attempts: 1,
                    due_at: null,
                    show_answer_policy: 'after_submit',
                    is_published: true,
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                  },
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
                      data: null,
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { id: VALID_UUID_2, name: 'Lớp 12A1', subject: 'Toán' },
                error: null,
              }),
            }),
          }),
        };
      });

    mocks.createSupabaseAdminClient.mockReturnValue({
      from: buildRemovedStudentMock('in_progress'),
    });
    await expect(
      submitAttemptAnswers(VALID_UUID_3, VALID_UUID_1, { responses: {} })
    ).rejects.toMatchObject({ code: 'NOT_ENROLLED', status: 403 });

    mocks.createSupabaseAdminClient.mockReturnValue({
      from: buildRemovedStudentMock('submitted'),
    });
    await expect(getAttemptState(VALID_UUID_3, VALID_UUID_1)).rejects.toMatchObject({
      code: 'NOT_ENROLLED',
      status: 403,
    });
  });

  it('blocks unpublished assignment (403) and past-due assignment (409) on submit and start', async () => {
    const buildAssignmentMock = (overrides: {
      is_published: boolean;
      due_at: string | null;
    }) =>
      vi.fn((table: string) => {
        if (table === 'attempts') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: {
                    id: VALID_UUID_1,
                    assignment_id: VALID_UUID_2,
                    student_id: VALID_UUID_3,
                    attempt_number: 1,
                    status: 'in_progress',
                    started_at: new Date().toISOString(),
                    submitted_at: null,
                    score_10: null,
                    earned_points: 0,
                    max_points: 1,
                    correct_count: 0,
                    total_count: 1,
                    time_spent_sec: 0,
                  },
                  error: null,
                }),
                eq: vi.fn().mockReturnValue({
                  order: vi.fn().mockResolvedValue({ data: [], error: null }),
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
                  data: {
                    id: VALID_UUID_2,
                    class_id: VALID_UUID_2,
                    teacher_id: VALID_UUID_2,
                    title: 'Đề thi quá hạn',
                    description: '',
                    mode: 'exam',
                    time_limit_min: 30,
                    max_attempts: 1,
                    due_at: overrides.due_at,
                    show_answer_policy: 'after_submit',
                    is_published: overrides.is_published,
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                  },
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
                      data: { status: 'active' },
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'assignment_items') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [
                    {
                      id: VALID_UUID_2,
                      assignment_id: VALID_UUID_2,
                      order_index: 0,
                      points: 1,
                      item_type: 'true_false',
                      prompt_snapshot: '2 là số nguyên tố.',
                      public_payload_snapshot: {},
                    },
                  ],
                  error: null,
                }),
              }),
            }),
          };
        }
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { id: VALID_UUID_2, name: 'Lớp 12A1', subject: 'Toán' },
                error: null,
              }),
            }),
          }),
        };
      });

    // Unpublished assignment blocked on submit
    mocks.createSupabaseAdminClient.mockReturnValue({
      from: buildAssignmentMock({ is_published: false, due_at: null }),
    });
    await expect(
      submitAttemptAnswers(VALID_UUID_3, VALID_UUID_1, { responses: {} })
    ).rejects.toMatchObject({ code: 'ASSIGNMENT_NOT_PUBLISHED', status: 403 });

    // Past-due assignment blocked on submit and start
    const pastDueIso = '2020-01-01T00:00:00.000Z';
    mocks.createSupabaseAdminClient.mockReturnValue({
      from: buildAssignmentMock({ is_published: true, due_at: pastDueIso }),
    });
    await expect(
      submitAttemptAnswers(VALID_UUID_3, VALID_UUID_1, { responses: {} })
    ).rejects.toMatchObject({ code: 'ASSIGNMENT_PAST_DUE', status: 409 });

    await expect(
      startOrResumeAssignmentSession(VALID_UUID_3, {
        assignmentId: VALID_UUID_2,
      })
    ).rejects.toMatchObject({ code: 'ASSIGNMENT_PAST_DUE', status: 409 });
  });
});

describe('static UI & backend security invariants (agent.md Section 2, 4 & 8)', () => {
  it('guarantees TrueFalseRenderer.tsx contains ZERO explanation props or Giải thích UI text', () => {
    const tfPath = path.join(RENDERERS_DIR, 'TrueFalseRenderer.tsx');
    const source = fs.readFileSync(tfPath, 'utf8');

    expect(source).not.toMatch(/explanation/i);
    expect(source).not.toMatch(/giải\s*thích/i);
    expect(source).not.toMatch(/giai\s*thich/i);
    expect(source).not.toContain('dangerouslySetInnerHTML');
  });

  it('guarantees all M6 client components forbid dangerouslySetInnerHTML and runtime server-only imports', () => {
    const clientFiles = [
      path.join(RENDERERS_DIR, 'McqRenderer.tsx'),
      path.join(RENDERERS_DIR, 'TrueFalseRenderer.tsx'),
      path.join(RENDERERS_DIR, 'FillBlankRenderer.tsx'),
      path.join(RENDERERS_DIR, 'FlashcardRenderer.tsx'),
      path.join(STUDENT_COMPONENTS_DIR, 'OmrAnswerSheet.tsx'),
      path.join(STUDENT_COMPONENTS_DIR, 'StudentAssignmentClient.tsx'),
    ];

    const runtimeAttemptsImport =
      /import\s+(?!type\b)[^;]*from\s+['"]@\/modules\/attempts['"]/;

    for (const file of clientFiles) {
      const source = fs.readFileSync(file, 'utf8');
      expect(source).not.toContain('dangerouslySetInnerHTML');
      expect(source).not.toMatch(runtimeAttemptsImport);
      expect(source).not.toContain('supabase/admin');
    }
  });

  it('guarantees attempts service guards flipFlashcard to flashcard item_type only and omits answer_payload from public select', () => {
    const source = fs.readFileSync(ATTEMPTS_SERVICE_PATH, 'utf8');

    expect(source).toContain("import 'server-only';");
    expect(source).toContain("itemRow.item_type !== 'flashcard'");

    const publicSelectMatch = source.match(
      /const PUBLIC_ITEM_COLUMNS\s*=\s*['"]([^'"]+)['"]/
    );
    expect(publicSelectMatch).not.toBeNull();
    const publicCols = publicSelectMatch?.[1] ?? '';
    expect(publicCols).not.toContain('answer_payload');
    expect(publicCols).not.toContain('explanation');
  });
});
