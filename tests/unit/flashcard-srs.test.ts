import { describe, expect, it } from 'vitest';
import {
  SRS_BOX_INTERVAL_MS,
  boxLevelSchema,
  calculateNextFlashcardState,
  flashcardProgressRecordSchema,
  flashcardRatingSchema,
  flashcardReviewInputSchema,
  isCardDue,
  isCardMastered,
  summarizeDeckProgress,
  type BoxLevel,
  type FlashcardProgressRecord,
} from '@/modules/flashcard-srs';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const BASE_NOW = new Date('2026-05-01T08:00:00.000Z');

function makeRecord(overrides: Partial<FlashcardProgressRecord> = {}): FlashcardProgressRecord {
  return {
    assignmentItemId: 'card-1',
    boxLevel: 1,
    lastRating: 'again',
    reviewCount: 1,
    masteredAt: null,
    nextReviewAt: new Date(BASE_NOW.getTime() + 10 * MINUTE_MS),
    ...overrides,
  };
}

describe('flashcard-srs schemas & constants', () => {
  it('defines exact Leitner box intervals for Boxes 1..5', () => {
    expect(SRS_BOX_INTERVAL_MS).toEqual({
      1: 10 * MINUTE_MS,
      2: 1 * DAY_MS,
      3: 3 * DAY_MS,
      4: 7 * DAY_MS,
      5: 14 * DAY_MS,
    });
  });

  it('validates rating, box level, review input, and progress record schemas', () => {
    expect(flashcardRatingSchema.parse('again')).toBe('again');
    expect(flashcardRatingSchema.parse('hard')).toBe('hard');
    expect(flashcardRatingSchema.parse('mastered')).toBe('mastered');
    expect(flashcardRatingSchema.safeParse('easy').success).toBe(false);

    for (const box of [1, 2, 3, 4, 5] as const) {
      expect(boxLevelSchema.parse(box)).toBe(box);
    }
    expect(boxLevelSchema.safeParse(0).success).toBe(false);
    expect(boxLevelSchema.safeParse(6).success).toBe(false);

    expect(
      flashcardReviewInputSchema.parse({
        assignmentItemId: '  item-123  ',
        rating: 'mastered',
      })
    ).toEqual({
      assignmentItemId: 'item-123',
      rating: 'mastered',
    });

    expect(
      flashcardReviewInputSchema.safeParse({
        assignmentItemId: '   ',
        rating: 'hard',
      }).success
    ).toBe(false);

    expect(flashcardProgressRecordSchema.safeParse(makeRecord()).success).toBe(true);
  });
});

describe('calculateNextFlashcardState (deterministic Leitner transitions)', () => {
  it('handles first review (current === null) for all 3 ratings', () => {
    const again = calculateNextFlashcardState(null, 'again', BASE_NOW);
    expect(again).toEqual({
      boxLevel: 1,
      lastRating: 'again',
      reviewCount: 1,
      masteredAt: null,
      nextReviewAt: new Date(BASE_NOW.getTime() + 10 * MINUTE_MS),
    });

    const hard = calculateNextFlashcardState(null, 'hard', BASE_NOW);
    expect(hard).toEqual({
      boxLevel: 2,
      lastRating: 'hard',
      reviewCount: 1,
      masteredAt: null,
      nextReviewAt: new Date(BASE_NOW.getTime() + 1 * DAY_MS),
    });

    const mastered = calculateNextFlashcardState(null, 'mastered', BASE_NOW);
    expect(mastered).toEqual({
      boxLevel: 3,
      lastRating: 'mastered',
      reviewCount: 1,
      masteredAt: BASE_NOW,
      nextReviewAt: new Date(BASE_NOW.getTime() + 3 * DAY_MS),
    });
  });

  it('resets any box (1..5) back to Box 1 and clears masteredAt on "again"', () => {
    const previousMasteredAt = new Date('2026-04-20T10:00:00.000Z');
    const boxes: BoxLevel[] = [1, 2, 3, 4, 5];

    for (const boxLevel of boxes) {
      const current = makeRecord({
        boxLevel,
        reviewCount: 4,
        masteredAt: boxLevel >= 3 ? previousMasteredAt : null,
      });

      const next = calculateNextFlashcardState(current, 'again', BASE_NOW);
      expect(next).toEqual({
        boxLevel: 1,
        lastRating: 'again',
        reviewCount: 5,
        masteredAt: null,
        nextReviewAt: new Date(BASE_NOW.getTime() + 10 * MINUTE_MS),
      });
    }
  });

  it('handles subsequent "hard" transitions across Boxes 1..5 including masteredAt preservation/clearing', () => {
    const earlierMasteredAt = new Date('2026-04-15T12:00:00.000Z');

    // Box 1 -> Box 2 (unmastered)
    const from1 = calculateNextFlashcardState(
      makeRecord({ boxLevel: 1, reviewCount: 2, masteredAt: null }),
      'hard',
      BASE_NOW
    );
    expect(from1.boxLevel).toBe(2);
    expect(from1.masteredAt).toBeNull();
    expect(from1.reviewCount).toBe(3);
    expect(from1.nextReviewAt).toEqual(new Date(BASE_NOW.getTime() + 1 * DAY_MS));

    // Box 2 -> stays Box 2 (unmastered)
    const from2 = calculateNextFlashcardState(
      makeRecord({ boxLevel: 2, reviewCount: 3, masteredAt: null }),
      'hard',
      BASE_NOW
    );
    expect(from2.boxLevel).toBe(2);
    expect(from2.masteredAt).toBeNull();
    expect(from2.reviewCount).toBe(4);

    // Box 3 -> drops to Box 2 and clears masteredAt
    const from3 = calculateNextFlashcardState(
      makeRecord({ boxLevel: 3, reviewCount: 3, masteredAt: earlierMasteredAt }),
      'hard',
      BASE_NOW
    );
    expect(from3.boxLevel).toBe(2);
    expect(from3.masteredAt).toBeNull();
    expect(from3.nextReviewAt).toEqual(new Date(BASE_NOW.getTime() + 1 * DAY_MS));

    // Box 4 -> drops to Box 3 and preserves earlier masteredAt
    const from4 = calculateNextFlashcardState(
      makeRecord({ boxLevel: 4, reviewCount: 5, masteredAt: earlierMasteredAt }),
      'hard',
      BASE_NOW
    );
    expect(from4.boxLevel).toBe(3);
    expect(from4.masteredAt).toEqual(earlierMasteredAt);
    expect(from4.nextReviewAt).toEqual(new Date(BASE_NOW.getTime() + 3 * DAY_MS));

    // Box 5 -> drops to Box 4 and preserves earlier masteredAt
    const from5 = calculateNextFlashcardState(
      makeRecord({ boxLevel: 5, reviewCount: 8, masteredAt: earlierMasteredAt }),
      'hard',
      BASE_NOW
    );
    expect(from5.boxLevel).toBe(4);
    expect(from5.masteredAt).toEqual(earlierMasteredAt);
    expect(from5.nextReviewAt).toEqual(new Date(BASE_NOW.getTime() + 7 * DAY_MS));

    // Box 4 with null masteredAt (defensive) -> Box 3 sets masteredAt = now
    const from4Null = calculateNextFlashcardState(
      makeRecord({ boxLevel: 4, reviewCount: 5, masteredAt: null }),
      'hard',
      BASE_NOW
    );
    expect(from4Null.boxLevel).toBe(3);
    expect(from4Null.masteredAt).toEqual(BASE_NOW);
  });

  it('handles subsequent "mastered" promotions up to Box 5 ceiling and preserves original masteredAt', () => {
    const earlierMasteredAt = new Date('2026-04-10T09:30:00.000Z');

    // Box 1 -> Box 2 (still not mastered yet)
    const from1 = calculateNextFlashcardState(
      makeRecord({ boxLevel: 1, reviewCount: 1, masteredAt: null }),
      'mastered',
      BASE_NOW
    );
    expect(from1.boxLevel).toBe(2);
    expect(from1.masteredAt).toBeNull();
    expect(from1.nextReviewAt).toEqual(new Date(BASE_NOW.getTime() + 1 * DAY_MS));

    // Box 2 -> Box 3 (reaches mastery, sets masteredAt = now)
    const from2 = calculateNextFlashcardState(
      makeRecord({ boxLevel: 2, reviewCount: 2, masteredAt: null }),
      'mastered',
      BASE_NOW
    );
    expect(from2.boxLevel).toBe(3);
    expect(from2.masteredAt).toEqual(BASE_NOW);
    expect(from2.nextReviewAt).toEqual(new Date(BASE_NOW.getTime() + 3 * DAY_MS));

    // Box 3 -> Box 4 (preserves original masteredAt)
    const from3 = calculateNextFlashcardState(
      makeRecord({ boxLevel: 3, reviewCount: 3, masteredAt: earlierMasteredAt }),
      'mastered',
      BASE_NOW
    );
    expect(from3.boxLevel).toBe(4);
    expect(from3.masteredAt).toEqual(earlierMasteredAt);
    expect(from3.nextReviewAt).toEqual(new Date(BASE_NOW.getTime() + 7 * DAY_MS));

    // Box 4 -> Box 5 (preserves original masteredAt)
    const from4 = calculateNextFlashcardState(
      makeRecord({ boxLevel: 4, reviewCount: 4, masteredAt: earlierMasteredAt }),
      'mastered',
      BASE_NOW
    );
    expect(from4.boxLevel).toBe(5);
    expect(from4.masteredAt).toEqual(earlierMasteredAt);
    expect(from4.nextReviewAt).toEqual(new Date(BASE_NOW.getTime() + 14 * DAY_MS));

    // Box 5 -> stays at Box 5 ceiling (+14 days)
    const from5 = calculateNextFlashcardState(
      makeRecord({ boxLevel: 5, reviewCount: 5, masteredAt: earlierMasteredAt }),
      'mastered',
      BASE_NOW
    );
    expect(from5.boxLevel).toBe(5);
    expect(from5.reviewCount).toBe(6);
    expect(from5.masteredAt).toEqual(earlierMasteredAt);
    expect(from5.nextReviewAt).toEqual(new Date(BASE_NOW.getTime() + 14 * DAY_MS));
  });

  it('clones Date instances so mutating caller dates never mutates transition results', () => {
    const mutableNow = new Date(BASE_NOW.getTime());
    const result = calculateNextFlashcardState(null, 'mastered', mutableNow);
    mutableNow.setUTCFullYear(2099);

    expect(result.masteredAt?.toISOString()).toBe(BASE_NOW.toISOString());
    expect(result.nextReviewAt.toISOString()).toBe(
      new Date(BASE_NOW.getTime() + 3 * DAY_MS).toISOString()
    );
  });
});

describe('isCardMastered, isCardDue, and summarizeDeckProgress', () => {
  it('checks mastery threshold at Box 3', () => {
    expect(isCardMastered({ boxLevel: 1 })).toBe(false);
    expect(isCardMastered({ boxLevel: 2 })).toBe(false);
    expect(isCardMastered({ boxLevel: 3 })).toBe(true);
    expect(isCardMastered({ boxLevel: 4 })).toBe(true);
    expect(isCardMastered({ boxLevel: 5 })).toBe(true);
  });

  it('checks due boundary timestamps accurately to the millisecond', () => {
    expect(
      isCardDue({ nextReviewAt: new Date(BASE_NOW.getTime() - 1) }, BASE_NOW)
    ).toBe(true);
    expect(
      isCardDue({ nextReviewAt: new Date(BASE_NOW.getTime()) }, BASE_NOW)
    ).toBe(true);
    expect(
      isCardDue({ nextReviewAt: new Date(BASE_NOW.getTime() + 1) }, BASE_NOW)
    ).toBe(false);
  });

  it('summarizes empty deck, unseen deck, and mixed seen/unseen/due/mastered decks', () => {
    // Empty deck
    expect(summarizeDeckProgress(0, [], BASE_NOW)).toEqual({
      totalCards: 0,
      seenCards: 0,
      unseenCards: 0,
      masteredCards: 0,
      dueCards: 0,
      masteryPercent: 0,
    });

    // All unseen cards count as due
    expect(summarizeDeckProgress(6, [], BASE_NOW)).toEqual({
      totalCards: 6,
      seenCards: 0,
      unseenCards: 6,
      masteredCards: 0,
      dueCards: 6,
      masteryPercent: 0,
    });

    // Mixed deck of 6 cards: 4 seen, 2 unseen
    const mixedProgress: FlashcardProgressRecord[] = [
      // Mastered & NOT due (future)
      makeRecord({
        assignmentItemId: 'c1',
        boxLevel: 4,
        lastRating: 'mastered',
        masteredAt: new Date(BASE_NOW.getTime() - 2 * DAY_MS),
        nextReviewAt: new Date(BASE_NOW.getTime() + 5 * DAY_MS),
      }),
      // Mastered & DUE at exact boundary
      makeRecord({
        assignmentItemId: 'c2',
        boxLevel: 3,
        lastRating: 'mastered',
        masteredAt: new Date(BASE_NOW.getTime() - 3 * DAY_MS),
        nextReviewAt: new Date(BASE_NOW.getTime()),
      }),
      // Unmastered (Box 1) & DUE (past)
      makeRecord({
        assignmentItemId: 'c3',
        boxLevel: 1,
        lastRating: 'again',
        masteredAt: null,
        nextReviewAt: new Date(BASE_NOW.getTime() - 1000),
      }),
      // Unmastered (Box 2) & NOT due (1ms in future)
      makeRecord({
        assignmentItemId: 'c4',
        boxLevel: 2,
        lastRating: 'hard',
        masteredAt: null,
        nextReviewAt: new Date(BASE_NOW.getTime() + 1),
      }),
    ];

    expect(summarizeDeckProgress(6, mixedProgress, BASE_NOW)).toEqual({
      totalCards: 6,
      seenCards: 4,
      unseenCards: 2,
      masteredCards: 2,
      dueCards: 4, // 2 unseen + 2 seen due (c2, c3)
      masteryPercent: 33, // Math.round(2 / 6 * 100)
    });

    // All mastered & none due
    const allMastered: FlashcardProgressRecord[] = [
      makeRecord({
        assignmentItemId: 'm1',
        boxLevel: 5,
        nextReviewAt: new Date(BASE_NOW.getTime() + 14 * DAY_MS),
      }),
      makeRecord({
        assignmentItemId: 'm2',
        boxLevel: 3,
        nextReviewAt: new Date(BASE_NOW.getTime() + 1 * DAY_MS),
      }),
    ];

    expect(summarizeDeckProgress(2, allMastered, BASE_NOW)).toEqual({
      totalCards: 2,
      seenCards: 2,
      unseenCards: 0,
      masteredCards: 2,
      dueCards: 0,
      masteryPercent: 100,
    });
  });
});
