import type {
  BoxLevel,
  FlashcardDeckSummary,
  FlashcardProgressRecord,
  FlashcardRating,
  FlashcardStateTransition,
} from './types';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const SRS_BOX_INTERVAL_MS: Readonly<Record<BoxLevel, number>> = {
  1: 10 * MINUTE_MS,
  2: 1 * DAY_MS,
  3: 3 * DAY_MS,
  4: 7 * DAY_MS,
  5: 14 * DAY_MS,
};

function clampBoxLevel(level: number): BoxLevel {
  if (level <= 1) return 1;
  if (level === 2) return 2;
  if (level === 3) return 3;
  if (level === 4) return 4;
  return 5;
}

function assertValidDate(date: Date, label: string): number {
  const time = date.getTime();
  if (Number.isNaN(time)) {
    throw new RangeError(`Invalid ${label} Date`);
  }
  return time;
}

function cloneDate(date: Date): Date {
  return new Date(assertValidDate(date, 'timestamp'));
}

/**
 * Computes the next Leitner SRS box level, review count, mastery timestamp,
 * and next scheduled review timestamp deterministically from `current`, `rating`, and `now`.
 */
export function calculateNextFlashcardState(
  current: Pick<FlashcardProgressRecord, 'boxLevel' | 'reviewCount' | 'masteredAt'> | null,
  rating: FlashcardRating,
  now: Date = new Date()
): FlashcardStateTransition {
  const nowMs = assertValidDate(now, 'now');

  let nextBox: BoxLevel;
  let reviewCount: number;
  let masteredAt: Date | null;

  if (current === null) {
    reviewCount = 1;
    if (rating === 'again') {
      nextBox = 1;
      masteredAt = null;
    } else if (rating === 'hard') {
      nextBox = 2;
      masteredAt = null;
    } else {
      nextBox = 3;
      masteredAt = new Date(nowMs);
    }
  } else {
    reviewCount = current.reviewCount + 1;
    if (rating === 'again') {
      nextBox = 1;
      masteredAt = null;
    } else if (rating === 'hard') {
      nextBox = clampBoxLevel(current.boxLevel > 2 ? current.boxLevel - 1 : 2);
      masteredAt =
        nextBox >= 3
          ? current.masteredAt !== null
            ? cloneDate(current.masteredAt)
            : new Date(nowMs)
          : null;
    } else {
      nextBox = clampBoxLevel(Math.min(5, current.boxLevel + 1));
      masteredAt =
        nextBox >= 3
          ? current.masteredAt !== null
            ? cloneDate(current.masteredAt)
            : new Date(nowMs)
          : null;
    }
  }

  const nextReviewAt = new Date(nowMs + SRS_BOX_INTERVAL_MS[nextBox]);

  return {
    boxLevel: nextBox,
    lastRating: rating,
    reviewCount,
    masteredAt,
    nextReviewAt,
  };
}

/**
 * A flashcard is considered mastered once it reaches Leitner Box 3 or higher.
 */
export function isCardMastered(
  record: Pick<FlashcardProgressRecord, 'boxLevel'>
): boolean {
  return record.boxLevel >= 3;
}

/**
 * A flashcard is due for review at or after its scheduled `nextReviewAt` timestamp.
 */
export function isCardDue(
  record: Pick<FlashcardProgressRecord, 'nextReviewAt'>,
  now: Date = new Date()
): boolean {
  const nowMs = assertValidDate(now, 'now');
  const nextReviewMs = assertValidDate(record.nextReviewAt, 'nextReviewAt');
  return nextReviewMs <= nowMs;
}

/**
 * Aggregates Leitner SRS progress across a flashcard deck.
 * Unseen cards are counted as due so learners immediately see cards left to study.
 */
export function summarizeDeckProgress(
  totalCards: number,
  progressList: readonly FlashcardProgressRecord[],
  now: Date = new Date()
): FlashcardDeckSummary {
  assertValidDate(now, 'now');

  const safeTotal = Number.isFinite(totalCards) ? Math.max(0, Math.floor(totalCards)) : 0;

  if (safeTotal === 0) {
    return {
      totalCards: 0,
      seenCards: 0,
      unseenCards: 0,
      masteredCards: 0,
      dueCards: 0,
      masteryPercent: 0,
    };
  }

  // Deduplicate by assignmentItemId (last record wins) to stay resilient against duplicate inputs
  const byItemId = new Map<string, FlashcardProgressRecord>();
  for (const record of progressList) {
    byItemId.set(record.assignmentItemId, record);
  }

  const uniqueRecords = [...byItemId.values()];
  const seenCards = Math.min(safeTotal, uniqueRecords.length);
  const unseenCards = Math.max(0, safeTotal - seenCards);

  let masteredCount = 0;
  let seenDueCount = 0;

  for (const record of uniqueRecords) {
    if (isCardMastered(record)) {
      masteredCount += 1;
    }
    if (isCardDue(record, now)) {
      seenDueCount += 1;
    }
  }

  const masteredCards = Math.min(safeTotal, masteredCount);
  const dueCards = Math.min(safeTotal, unseenCards + seenDueCount);
  const masteryPercent = Math.round((masteredCards / safeTotal) * 100);

  return {
    totalCards: safeTotal,
    seenCards,
    unseenCards,
    masteredCards,
    dueCards,
    masteryPercent,
  };
}
