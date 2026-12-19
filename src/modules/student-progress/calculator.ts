import { z } from 'zod';
import { shouldRevealAnswers } from '@/modules/attempts';
import {
  summarizeDeckProgress,
  type FlashcardProgressRecord,
} from '@/modules/flashcard-srs';
import { round2, studentResponseSchema } from '@/modules/grading';
import type {
  ComputeStudentProgressInput,
  ExtractStudentMistakesInput,
  ProgressAssignmentMetaFallback,
  ProgressFlashcardRecordInput,
  StudentAttemptHistoryItemDTO,
  StudentMistakeCountsDTO,
  StudentMistakeItemDTO,
  StudentProgressOverviewDTO,
  TopicMasteryDTO,
  UpcomingAssignmentDTO,
} from './types';

const MAX_ATTEMPT_HISTORY_ITEMS = 30;
const DEFAULT_TOPIC_LABEL = 'Chung';

export const checkMistakePracticeRequestSchema = z
  .object({
    assignmentItemId: z
      .string()
      .uuid('Mã câu hỏi trong sổ lỗi sai không hợp lệ.'),
    response: studentResponseSchema,
  })
  .strict();

function parseTimestampMs(iso: string | null | undefined): number {
  if (!iso) return Number.NaN;
  return Date.parse(iso);
}

function toFlashcardProgressRecord(
  input: ProgressFlashcardRecordInput
): FlashcardProgressRecord | null {
  const nextReviewDate = new Date(input.nextReviewAt);
  if (Number.isNaN(nextReviewDate.getTime())) {
    return null;
  }

  let masteredAt: Date | null = null;
  if (input.masteredAt) {
    const parsedMastered = new Date(input.masteredAt);
    if (!Number.isNaN(parsedMastered.getTime())) {
      masteredAt = parsedMastered;
    }
  }

  return {
    assignmentItemId: input.assignmentItemId,
    boxLevel: input.boxLevel,
    lastRating: input.lastRating,
    reviewCount: input.reviewCount,
    masteredAt,
    nextReviewAt: nextReviewDate,
  };
}

/**
 * Resolves a human-readable topic name for Topic Mastery & Mistake grouping:
 * - When the source question item exists: uses `sourceItemTopic.trim()` or `'Chung'`.
 * - When the source question item was deleted or missing: falls back to `assignmentTitle.trim()` or `'Chung'`.
 */
export function resolveItemTopic(
  sourceItemTopic: string | null | undefined,
  hasSourceItem: boolean | undefined,
  assignmentTitle: string | null | undefined
): string {
  if (hasSourceItem === false) {
    const fallbackTitle = assignmentTitle?.trim() ?? '';
    return fallbackTitle.length > 0 ? fallbackTitle : DEFAULT_TOPIC_LABEL;
  }

  if (typeof sourceItemTopic === 'string') {
    const trimmed = sourceItemTopic.trim();
    return trimmed.length > 0 ? trimmed : DEFAULT_TOPIC_LABEL;
  }

  if (hasSourceItem === true) {
    return DEFAULT_TOPIC_LABEL;
  }

  const fallbackTitle = assignmentTitle?.trim() ?? '';
  return fallbackTitle.length > 0 ? fallbackTitle : DEFAULT_TOPIC_LABEL;
}

/**
 * Pure aggregator for the Student Personal Progress Dashboard (M7).
 * Computes summary KPIs, weakest-first Topic Mastery, Upcoming Assignments / Due Flashcards,
 * and chronological Attempt History (newest first, up to 30).
 */
export function computeStudentProgressOverview(
  input: ComputeStudentProgressInput
): StudentProgressOverviewDTO {
  const now = input.now ?? new Date();
  const nowMs = now.getTime();

  // Deduplicate active enrolled classes & published assignments by id
  const uniqueClassIds = new Set<string>();
  for (const cls of input.enrolledClasses) {
    uniqueClassIds.add(cls.id);
  }

  const publishedById = new Map<
    string,
    ComputeStudentProgressInput['publishedAssignments'][number]
  >();
  for (const assignment of input.publishedAssignments) {
    publishedById.set(assignment.id, assignment);
  }
  const uniquePublishedAssignments = [...publishedById.values()];

  const assignmentMetaById = new Map<string, ProgressAssignmentMetaFallback>();
  for (const hist of input.historicalAssignments ?? []) {
    assignmentMetaById.set(hist.id, hist);
  }
  for (const pub of uniquePublishedAssignments) {
    assignmentMetaById.set(pub.id, {
      id: pub.id,
      title: pub.title,
      className: pub.className,
      mode: pub.mode,
    });
  }

  // Group attempts by assignment and identify submitted attempts
  const submittedAttemptById = new Map<
    string,
    ComputeStudentProgressInput['attempts'][number]
  >();
  const submittedAttemptsByAssignment = new Map<
    string,
    ComputeStudentProgressInput['attempts'][number][]
  >();
  const inProgressAssignmentIds = new Set<string>();
  const bestScoreByGradableAssignment = new Map<string, number>();

  for (const attempt of input.attempts) {
    if (attempt.status === 'in_progress') {
      inProgressAssignmentIds.add(attempt.assignmentId);
      continue;
    }

    if (attempt.status !== 'submitted') {
      continue;
    }

    submittedAttemptById.set(attempt.id, attempt);

    const list = submittedAttemptsByAssignment.get(attempt.assignmentId) ?? [];
    list.push(attempt);
    submittedAttemptsByAssignment.set(attempt.assignmentId, list);

    const meta = assignmentMetaById.get(attempt.assignmentId);
    const isFlashcardOnly = meta?.mode === 'flashcard_deck';
    if (
      !isFlashcardOnly &&
      attempt.score10 !== null &&
      Number.isFinite(attempt.score10)
    ) {
      const currentBest = bestScoreByGradableAssignment.get(
        attempt.assignmentId
      );
      if (currentBest === undefined || attempt.score10 > currentBest) {
        bestScoreByGradableAssignment.set(
          attempt.assignmentId,
          attempt.score10
        );
      }
    }
  }

  // Deduplicate flashcard items across published assignments
  const flashcardItemIdsByAssignment = new Map<string, Set<string>>();
  const allPublishedFlashcardItemIds = new Set<string>();

  for (const fcItem of input.flashcardItems) {
    if (!publishedById.has(fcItem.assignmentId)) {
      continue;
    }
    allPublishedFlashcardItemIds.add(fcItem.assignmentItemId);
    const set =
      flashcardItemIdsByAssignment.get(fcItem.assignmentId) ??
      new Set<string>();
    set.add(fcItem.assignmentItemId);
    flashcardItemIdsByAssignment.set(fcItem.assignmentId, set);
  }

  // Index valid flashcard SRS records by assignmentItemId
  const flashcardRecordByItemId = new Map<string, FlashcardProgressRecord>();
  for (const rawRecord of input.flashcardProgress) {
    if (!allPublishedFlashcardItemIds.has(rawRecord.assignmentItemId)) {
      continue;
    }
    const parsed = toFlashcardProgressRecord(rawRecord);
    if (parsed) {
      flashcardRecordByItemId.set(parsed.assignmentItemId, parsed);
    }
  }

  // Global Flashcard SRS summary
  const globalFlashcardSummary = summarizeDeckProgress(
    allPublishedFlashcardItemIds.size,
    [...flashcardRecordByItemId.values()],
    now
  );

  // Compute completion & upcoming assignments across published assignments
  let completedAssignmentCount = 0;
  const upcomingAssignments: UpcomingAssignmentDTO[] = [];

  for (const assignment of uniquePublishedAssignments) {
    const submittedForAssignment =
      submittedAttemptsByAssignment.get(assignment.id) ?? [];
    const submittedAttemptCount = submittedForAssignment.length;
    const hasInProgressAttempt = inProgressAssignmentIds.has(assignment.id);

    const fcItemSet = flashcardItemIdsByAssignment.get(assignment.id);
    const actualFlashcardCount =
      fcItemSet !== undefined
        ? fcItemSet.size
        : Math.max(0, assignment.flashcardItemCount);

    const assignmentFcRecords: FlashcardProgressRecord[] = [];
    if (fcItemSet) {
      for (const itemId of fcItemSet) {
        const record = flashcardRecordByItemId.get(itemId);
        if (record) {
          assignmentFcRecords.push(record);
        }
      }
    }

    const assignmentDeckSummary = summarizeDeckProgress(
      actualFlashcardCount,
      assignmentFcRecords,
      now
    );

    let isCompleted = false;
    if (
      assignment.mode === 'flashcard_deck' ||
      (assignment.gradableItemCount === 0 && actualFlashcardCount > 0)
    ) {
      isCompleted =
        actualFlashcardCount > 0 &&
        assignmentDeckSummary.masteredCards >= actualFlashcardCount;
    } else {
      isCompleted = submittedAttemptCount > 0;
    }

    if (isCompleted) {
      completedAssignmentCount += 1;
    }

    if (!isCompleted || assignmentDeckSummary.dueCards > 0) {
      const dueMs = parseTimestampMs(assignment.dueAt);
      const isOverdue = !Number.isNaN(dueMs) && dueMs < nowMs;

      upcomingAssignments.push({
        assignmentId: assignment.id,
        classId: assignment.classId,
        className: assignment.className,
        subject: assignment.subject,
        title: assignment.title,
        mode: assignment.mode,
        dueAt: assignment.dueAt,
        timeLimitMin: assignment.timeLimitMin,
        isCompleted,
        hasInProgressAttempt,
        submittedAttemptCount,
        dueFlashcardCount: assignmentDeckSummary.dueCards,
        totalFlashcardCount: actualFlashcardCount,
        isOverdue,
      });
    }
  }

  // Sort upcomingAssignments by dueAt ascending, nulls/invalid dates last
  upcomingAssignments.sort((a, b) => {
    const aMs = parseTimestampMs(a.dueAt);
    const bMs = parseTimestampMs(b.dueAt);
    const aValid = !Number.isNaN(aMs);
    const bValid = !Number.isNaN(bMs);

    if (aValid && bValid && aMs !== bMs) {
      return aMs - bMs;
    }
    if (aValid && !bValid) return -1;
    if (!aValid && bValid) return 1;

    return a.title.localeCompare(b.title, 'vi');
  });

  // Compute averageScore10 across best submitted score per gradable assignment
  const bestScores = [...bestScoreByGradableAssignment.values()];
  const averageScore10 =
    bestScores.length > 0
      ? round2(bestScores.reduce((acc, s) => acc + s, 0) / bestScores.length)
      : null;

  const totalPublishedAssignmentCount = uniquePublishedAssignments.length;
  const completionPercent =
    totalPublishedAssignmentCount > 0
      ? Math.round(
          (completedAssignmentCount / totalPublishedAssignmentCount) * 100
        )
      : 0;

  // Build chronological attemptHistory (newest first, up to 30)
  const submittedAttemptsList = [...submittedAttemptById.values()];
  submittedAttemptsList.sort((a, b) => {
    const aMs = parseTimestampMs(a.submittedAt ?? a.startedAt);
    const bMs = parseTimestampMs(b.submittedAt ?? b.startedAt);
    const safeA = Number.isNaN(aMs) ? 0 : aMs;
    const safeB = Number.isNaN(bMs) ? 0 : bMs;
    if (safeB !== safeA) return safeB - safeA;
    if (b.attemptNumber !== a.attemptNumber) {
      return b.attemptNumber - a.attemptNumber;
    }
    return a.id.localeCompare(b.id);
  });

  const attemptHistory: StudentAttemptHistoryItemDTO[] = submittedAttemptsList
    .slice(0, MAX_ATTEMPT_HISTORY_ITEMS)
    .map((attempt) => {
      const meta = assignmentMetaById.get(attempt.assignmentId);
      return {
        attemptId: attempt.id,
        assignmentId: attempt.assignmentId,
        assignmentTitle: meta?.title ?? 'Bài tập',
        className: meta?.className ?? 'Lớp học',
        mode: meta?.mode ?? 'practice',
        attemptNumber: attempt.attemptNumber,
        score10: attempt.score10,
        correctCount: attempt.correctCount,
        totalCount: attempt.totalCount,
        timeSpentSec: attempt.timeSpentSec,
        submittedAt: attempt.submittedAt ?? attempt.startedAt,
      };
    });

  // Compute Topic Mastery across submitted gradable attempt answers, sorted weakest-first
  const topicBuckets = new Map<
    string,
    { totalAnswered: number; correctCount: number }
  >();

  for (const answer of input.attemptAnswers) {
    if (answer.itemType === 'flashcard') {
      continue;
    }
    if (!submittedAttemptById.has(answer.attemptId)) {
      continue;
    }

    const assignmentMeta = assignmentMetaById.get(answer.assignmentId);
    const topicName = resolveItemTopic(
      answer.sourceItemTopic,
      answer.hasSourceItem,
      assignmentMeta?.title
    );

    const bucket = topicBuckets.get(topicName) ?? {
      totalAnswered: 0,
      correctCount: 0,
    };
    bucket.totalAnswered += 1;
    if (answer.isCorrect) {
      bucket.correctCount += 1;
    }
    topicBuckets.set(topicName, bucket);
  }

  const topicMastery: TopicMasteryDTO[] = [...topicBuckets.entries()]
    .map(([topic, stats]) => ({
      topic,
      totalAnswered: stats.totalAnswered,
      correctCount: stats.correctCount,
      accuracyPercent:
        stats.totalAnswered > 0
          ? Math.round((stats.correctCount / stats.totalAnswered) * 100)
          : 0,
    }))
    .sort((a, b) => {
      if (a.accuracyPercent !== b.accuracyPercent) {
        return a.accuracyPercent - b.accuracyPercent;
      }
      if (b.totalAnswered !== a.totalAnswered) {
        return b.totalAnswered - a.totalAnswered;
      }
      return a.topic.localeCompare(b.topic, 'vi');
    });

  return {
    summary: {
      enrolledClassCount: uniqueClassIds.size,
      completedAssignmentCount,
      totalPublishedAssignmentCount,
      completionPercent,
      averageScore10,
      totalSubmittedAttempts: submittedAttemptsList.length,
      flashcardMasteredCount: globalFlashcardSummary.masteredCards,
      flashcardTotalCount: globalFlashcardSummary.totalCards,
      flashcardDueCount: globalFlashcardSummary.dueCards,
      flashcardMasteryPercent: globalFlashcardSummary.masteryPercent,
    },
    topicMastery,
    upcomingAssignments,
    attemptHistory,
    generatedAt: now.toISOString(),
  };
}

/**
 * Pure extractor for the Student Mistake Notebook (M7).
 *
 * Security & Domain Invariants:
 * 1. ONLY includes answers from `submitted` attempts where `shouldRevealAnswers(...)` is true (ZERO answer leakage).
 * 2. Excludes `flashcard` items completely.
 * 3. Deduplicates by `assignmentItemId` using the student's latest submitted revealed attempt:
 *    - If the student got it wrong in their latest submission -> included with accurate `wrongCount` & `lastWrongAt`.
 *    - If the student got it right in a newer submitted attempt -> automatically cleared!
 * 4. Never emits `answer_payload_snapshot` or `explanation`.
 */
export function extractStudentMistakes(
  input: ExtractStudentMistakesInput
): StudentMistakeItemDTO[] {
  const now = input.now ?? new Date();

  const assignmentById = new Map(
    input.assignments.map((assignment) => [assignment.id, assignment])
  );
  const itemById = new Map(
    input.items.map((item) => [item.assignmentItemId, item])
  );

  // Filter strictly to submitted attempts whose answers are currently revealed
  const revealedAttemptById = new Map<
    string,
    {
      attempt: ExtractStudentMistakesInput['attempts'][number];
      assignment: ExtractStudentMistakesInput['assignments'][number];
      sortMs: number;
    }
  >();

  for (const attempt of input.attempts) {
    if (attempt.status !== 'submitted') {
      continue;
    }
    const assignment = assignmentById.get(attempt.assignmentId);
    if (!assignment) {
      continue;
    }
    if (
      !shouldRevealAnswers(
        assignment.showAnswerPolicy,
        attempt.status,
        assignment.dueAt,
        now
      )
    ) {
      continue;
    }

    const rawMs = parseTimestampMs(attempt.submittedAt ?? attempt.startedAt);
    revealedAttemptById.set(attempt.id, {
      attempt,
      assignment,
      sortMs: Number.isNaN(rawMs) ? 0 : rawMs,
    });
  }

  interface ItemMistakeAccumulator {
    latestIsCorrect: boolean;
    latestSortMs: number;
    latestAttemptNumber: number;
    latestAttemptId: string;
    wrongCount: number;
    lastWrongAt: string;
    lastWrongMs: number;
  }

  const accByItemId = new Map<string, ItemMistakeAccumulator>();

  for (const answer of input.attemptAnswers) {
    const attemptContext = revealedAttemptById.get(answer.attemptId);
    if (!attemptContext) {
      continue;
    }

    const item = itemById.get(answer.assignmentItemId);
    if (!item || item.itemType === 'flashcard') {
      continue;
    }

    // Ensure answer belongs to the same assignment as the attempt
    if (item.assignmentId !== attemptContext.attempt.assignmentId) {
      continue;
    }

    const answerTimestampIso =
      attemptContext.attempt.submittedAt ?? answer.answeredAt;
    const answerTimeMs = parseTimestampMs(answerTimestampIso);
    const effectiveSortMs = Number.isNaN(answerTimeMs)
      ? attemptContext.sortMs
      : answerTimeMs;

    const existing = accByItemId.get(answer.assignmentItemId);

    if (!existing) {
      accByItemId.set(answer.assignmentItemId, {
        latestIsCorrect: answer.isCorrect,
        latestSortMs: effectiveSortMs,
        latestAttemptNumber: attemptContext.attempt.attemptNumber,
        latestAttemptId: attemptContext.attempt.id,
        wrongCount: answer.isCorrect ? 0 : 1,
        lastWrongAt: answer.isCorrect ? '' : answerTimestampIso,
        lastWrongMs: answer.isCorrect ? -1 : effectiveSortMs,
      });
      continue;
    }

    if (!answer.isCorrect) {
      existing.wrongCount += 1;
      if (effectiveSortMs >= existing.lastWrongMs) {
        existing.lastWrongMs = effectiveSortMs;
        existing.lastWrongAt = answerTimestampIso;
      }
    }

    const isNewer =
      effectiveSortMs > existing.latestSortMs ||
      (effectiveSortMs === existing.latestSortMs &&
        attemptContext.attempt.attemptNumber > existing.latestAttemptNumber) ||
      (effectiveSortMs === existing.latestSortMs &&
        attemptContext.attempt.attemptNumber === existing.latestAttemptNumber &&
        attemptContext.attempt.id > existing.latestAttemptId);

    if (isNewer) {
      existing.latestIsCorrect = answer.isCorrect;
      existing.latestSortMs = effectiveSortMs;
      existing.latestAttemptNumber = attemptContext.attempt.attemptNumber;
      existing.latestAttemptId = attemptContext.attempt.id;
    }
  }

  const results: StudentMistakeItemDTO[] = [];

  for (const [assignmentItemId, acc] of accByItemId.entries()) {
    // Automatically cleared when student answered correctly on their latest submission
    if (acc.latestIsCorrect || acc.wrongCount <= 0) {
      continue;
    }

    const item = itemById.get(assignmentItemId);
    if (!item || item.itemType === 'flashcard') {
      continue;
    }

    const assignment = assignmentById.get(item.assignmentId);
    if (!assignment) {
      continue;
    }

    const topic = resolveItemTopic(
      item.sourceItemTopic,
      item.hasSourceItem,
      assignment.title
    );

    const base = {
      assignmentItemId: item.assignmentItemId,
      assignmentId: item.assignmentId,
      assignmentTitle: assignment.title,
      className: assignment.className,
      topic,
      promptSnapshot: item.promptSnapshot,
      wrongCount: acc.wrongCount,
      lastWrongAt: acc.lastWrongAt,
    };

    if (item.itemType === 'mcq') {
      results.push({
        ...base,
        itemType: 'mcq',
        publicPayloadSnapshot: item.publicPayloadSnapshot,
      });
    } else if (item.itemType === 'true_false') {
      results.push({
        ...base,
        itemType: 'true_false',
        publicPayloadSnapshot: item.publicPayloadSnapshot,
      });
    } else {
      results.push({
        ...base,
        itemType: 'fill_blank',
        publicPayloadSnapshot: item.publicPayloadSnapshot,
      });
    }
  }

  // Most recently missed first, tie-break by wrongCount descending
  results.sort((a, b) => {
    const aMs = parseTimestampMs(a.lastWrongAt);
    const bMs = parseTimestampMs(b.lastWrongAt);
    const safeA = Number.isNaN(aMs) ? 0 : aMs;
    const safeB = Number.isNaN(bMs) ? 0 : bMs;
    if (safeB !== safeA) return safeB - safeA;
    if (b.wrongCount !== a.wrongCount) return b.wrongCount - a.wrongCount;
    return a.assignmentItemId.localeCompare(b.assignmentItemId);
  });

  return results;
}

export function countMistakesByType(
  mistakes: readonly StudentMistakeItemDTO[]
): StudentMistakeCountsDTO {
  const counts: StudentMistakeCountsDTO = {
    mcq: 0,
    true_false: 0,
    fill_blank: 0,
  };

  for (const item of mistakes) {
    counts[item.itemType] += 1;
  }

  return counts;
}
