import { isFillBlankMatch } from './fill-blank-normalizer';
import type {
  AttemptItemForGrading,
  FillBlankResult,
  GradedAttemptItemResult,
  GradedAttemptSummary,
  GradedItemResult,
  GradeQuestionItemInput,
  StudentResponse,
} from './types';

export class FlashcardNotGradableError extends Error {
  public readonly code = 'FLASHCARD_NOT_GRADABLE' as const;
  public readonly itemId?: string;

  constructor(itemId?: string) {
    super(
      itemId
        ? `Flashcard item "${itemId}" cannot be graded as an exam or quiz question.`
        : 'Flashcard items cannot be graded as exam or quiz questions.'
    );
    this.name = 'FlashcardNotGradableError';
    this.itemId = itemId;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export function round2(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const rounded = Math.round((value + Math.sign(value) * Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function assertValidPoints(points: number): void {
  if (!Number.isFinite(points) || points < 0) {
    throw new RangeError(`Item points must be a finite non-negative number, received: ${points}`);
  }
}

/**
 * Pure server-side grading function for a single question item.
 * Throws FlashcardNotGradableError if called on a flashcard item.
 */
export function gradeQuestionItem(
  item: GradeQuestionItemInput,
  response: StudentResponse | null | undefined
): GradedItemResult {
  if (item.itemType === 'flashcard') {
    throw new FlashcardNotGradableError(item.id);
  }

  assertValidPoints(item.points);

  const itemIdPart = item.id !== undefined ? { itemId: item.id } : {};

  if (item.itemType === 'mcq') {
    const isCorrect =
      response != null &&
      response.itemType === 'mcq' &&
      response.selectedIndex === item.answerPayload.correctIndex;

    return {
      ...itemIdPart,
      itemType: 'mcq',
      isCorrect,
      pointsAwarded: isCorrect ? item.points : 0,
      maxPoints: item.points,
    };
  }

  if (item.itemType === 'true_false') {
    const isCorrect =
      response != null &&
      response.itemType === 'true_false' &&
      response.selectedValue === item.answerPayload.correctValue;

    return {
      ...itemIdPart,
      itemType: 'true_false',
      isCorrect,
      pointsAwarded: isCorrect ? item.points : 0,
      maxPoints: item.points,
    };
  }

  // item.itemType === 'fill_blank'
  const studentAnswers: Record<string, string> =
    response != null && response.itemType === 'fill_blank' ? response.answers : {};

  const blankResults: FillBlankResult[] = item.answerPayload.blanks.map((rule) => {
    const rawInput = studentAnswers[rule.id];
    const studentInput = typeof rawInput === 'string' ? rawInput : '';
    const isCorrect = isFillBlankMatch(studentInput, rule);

    return {
      blankId: rule.id,
      studentInput,
      isCorrect,
      acceptedAnswers: [...rule.accepted],
    };
  });

  const totalBlanks = blankResults.length;
  const matchedBlanks = blankResults.filter((result) => result.isCorrect).length;
  const isCorrect = totalBlanks > 0 && matchedBlanks === totalBlanks;

  let pointsAwarded = 0;
  if (totalBlanks > 0 && matchedBlanks > 0) {
    pointsAwarded =
      matchedBlanks === totalBlanks
        ? item.points
        : round2((matchedBlanks / totalBlanks) * item.points);
  }

  return {
    ...itemIdPart,
    itemType: 'fill_blank',
    isCorrect,
    pointsAwarded,
    maxPoints: item.points,
    blankResults,
  };
}

/**
 * Grades a complete attempt across mixed items.
 * Flashcard items are automatically excluded from scoring (never contribute to maxPoints,
 * totalGradedCount, or score10) and tallied in skippedFlashcardCount.
 */
export function gradeAttempt(
  items: readonly AttemptItemForGrading[],
  responsesByItemId: Readonly<Record<string, StudentResponse | undefined>>
): GradedAttemptSummary {
  const itemResults: GradedAttemptItemResult[] = [];
  let rawEarnedPoints = 0;
  let rawMaxPoints = 0;
  let correctCount = 0;
  let totalGradedCount = 0;
  let skippedFlashcardCount = 0;

  for (const item of items) {
    if (item.itemType === 'flashcard') {
      skippedFlashcardCount += 1;
      continue;
    }

    const response = responsesByItemId[item.id];
    const graded = gradeQuestionItem(item, response);

    itemResults.push({
      ...graded,
      itemId: item.id,
    });

    rawEarnedPoints += graded.pointsAwarded;
    rawMaxPoints += graded.maxPoints;
    totalGradedCount += 1;
    if (graded.isCorrect) {
      correctCount += 1;
    }
  }

  const earnedPoints = round2(rawEarnedPoints);
  const maxPoints = round2(rawMaxPoints);
  const computedScore10 =
    maxPoints > 0 ? round2((earnedPoints / maxPoints) * 10) : 0;
  const score10 = Math.min(10, Math.max(0, computedScore10));

  return {
    itemResults,
    earnedPoints,
    maxPoints,
    correctCount,
    totalGradedCount,
    skippedFlashcardCount,
    score10,
  };
}
