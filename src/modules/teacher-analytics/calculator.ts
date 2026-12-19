import { isCardMastered, type BoxLevel } from '@/modules/flashcard-srs';
import { normalizeFillBlankAnswer, round2 } from '@/modules/grading';
import type {
  AnalyticsAssignmentInput,
  AnalyticsAssignmentItemInput,
  AnalyticsAttemptInput,
  AnalyticsFlashcardProgressInput,
  BuildClassProgressAnalyticsInput,
  BuildStudentClassDetailInput,
  ClassAssignmentColumn,
  ClassProgressAnalytics,
  ItemAnalysisRow,
  StudentAssignmentCell,
  StudentAssignmentHistory,
  StudentAttemptDetail,
  StudentClassDetailReport,
  StudentMatrixRow,
  StudentTopicBreakdown,
  WrongFillBlankEntry,
} from './types';

const MAX_TOP_WRONG_FILL_BLANK = 5;
const FALLBACK_TOPIC_LABEL = 'Chưa phân chủ đề';

function round1(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const rounded =
    Math.round((value + Math.sign(value) * Number.EPSILON) * 10) / 10;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function toBoxLevel(level: number): BoxLevel {
  if (level <= 1) return 1;
  if (level === 2) return 2;
  if (level === 3) return 3;
  if (level === 4) return 4;
  return 5;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseTimestampMs(iso: string | null | undefined): number {
  if (!iso) return Number.NEGATIVE_INFINITY;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? Number.NEGATIVE_INFINITY : ms;
}

function pickLatestIso(
  current: string | null,
  candidate: string | null | undefined
): string | null {
  if (!candidate) return current;
  const candidateMs = parseTimestampMs(candidate);
  if (candidateMs === Number.NEGATIVE_INFINITY) return current;
  if (!current) return candidate;
  const currentMs = parseTimestampMs(current);
  return candidateMs > currentMs ? candidate : current;
}

function compareSubmittedAttemptsLatestFirst(
  a: AnalyticsAttemptInput,
  b: AnalyticsAttemptInput
): number {
  const submittedDiff =
    parseTimestampMs(b.submittedAt) - parseTimestampMs(a.submittedAt);
  if (submittedDiff !== 0) return submittedDiff;

  const numberDiff = b.attemptNumber - a.attemptNumber;
  if (numberDiff !== 0) return numberDiff;

  return parseTimestampMs(b.startedAt) - parseTimestampMs(a.startedAt);
}

/**
 * Extracts student-typed fill-in-the-blank text from `attempt_answers.response_json`
 * and normalizes it via the single source of truth `normalizeFillBlankAnswer`.
 */
function extractFillBlankWrongAnswer(
  responseJson: unknown
): { normalizedText: string; sampleRawText: string } | null {
  if (typeof responseJson === 'string') {
    const normalized = normalizeFillBlankAnswer(responseJson);
    if (!normalized) return null;
    return {
      normalizedText: normalized,
      sampleRawText: responseJson.trim() || normalized,
    };
  }

  if (!isPlainRecord(responseJson)) {
    return null;
  }

  const rawAnswers = isPlainRecord(responseJson.answers)
    ? responseJson.answers
    : null;

  if (!rawAnswers) {
    return null;
  }

  const blankEntries = Object.entries(rawAnswers)
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
    .sort(([idA], [idB]) => idA.localeCompare(idB));

  if (blankEntries.length === 0) {
    return null;
  }

  const normalizedParts: string[] = [];
  const rawParts: string[] = [];

  for (const [, rawVal] of blankEntries) {
    const normalized = normalizeFillBlankAnswer(rawVal);
    if (!normalized) continue;
    normalizedParts.push(normalized);
    rawParts.push(rawVal.trim().replace(/\s+/g, ' '));
  }

  if (normalizedParts.length === 0) {
    return null;
  }

  return {
    normalizedText: normalizedParts.join(' | '),
    sampleRawText: rawParts.join(' | '),
  };
}

interface AssignmentItemsSplit {
  gradableCount: number;
  flashcardItemIds: string[];
}

function computeStudentAssignmentCell(
  assignment: AnalyticsAssignmentInput,
  split: AssignmentItemsSplit,
  attempts: readonly AnalyticsAttemptInput[],
  flashcardProgressByItemId: ReadonlyMap<string, AnalyticsFlashcardProgressInput>
): { cell: StudentAssignmentCell; latestActivityAt: string | null } {
  const flashcardTotal = split.flashcardItemIds.length;
  let flashcardMastered = 0;
  let seenFlashcards = 0;
  let latestActivityAt: string | null = null;

  for (const itemId of split.flashcardItemIds) {
    const progress = flashcardProgressByItemId.get(itemId);
    if (!progress) continue;
    seenFlashcards += 1;
    if (isCardMastered({ boxLevel: toBoxLevel(progress.boxLevel) })) {
      flashcardMastered += 1;
    }
    latestActivityAt = pickLatestIso(
      latestActivityAt,
      progress.updatedAt ?? progress.masteredAt ?? null
    );
  }

  const flashcardMasteryPercent =
    flashcardTotal === 0
      ? 0
      : round1((flashcardMastered / flashcardTotal) * 100);

  for (const attempt of attempts) {
    latestActivityAt = pickLatestIso(
      latestActivityAt,
      attempt.submittedAt ?? attempt.startedAt
    );
  }

  const isFlashcardOnly =
    assignment.mode === 'flashcard_deck' ||
    (split.gradableCount === 0 && flashcardTotal > 0);

  if (isFlashcardOnly) {
    let status: StudentAssignmentCell['status'] = 'not_started';
    if (flashcardTotal > 0 && flashcardMastered >= flashcardTotal) {
      status = 'completed';
    } else if (seenFlashcards > 0) {
      status = 'in_progress';
    }

    return {
      latestActivityAt,
      cell: {
        assignmentId: assignment.id,
        status,
        attemptCount: attempts.length,
        bestScore10: null,
        latestScore10: null,
        lastSubmittedAt: null,
        flashcardMastered,
        flashcardTotal,
        flashcardMasteryPercent,
      },
    };
  }

  const submittedAttempts = attempts
    .filter((attempt) => attempt.status === 'submitted')
    .sort(compareSubmittedAttemptsLatestFirst);

  if (submittedAttempts.length > 0) {
    let bestScore10: number | null = null;
    for (const attempt of submittedAttempts) {
      if (attempt.score10 !== null && Number.isFinite(attempt.score10)) {
        const rounded = round2(attempt.score10);
        if (bestScore10 === null || rounded > bestScore10) {
          bestScore10 = rounded;
        }
      }
    }

    const latestAttempt = submittedAttempts[0];
    const latestScore10 =
      latestAttempt &&
      latestAttempt.score10 !== null &&
      Number.isFinite(latestAttempt.score10)
        ? round2(latestAttempt.score10)
        : null;

    return {
      latestActivityAt,
      cell: {
        assignmentId: assignment.id,
        status: 'completed',
        attemptCount: attempts.length,
        bestScore10,
        latestScore10,
        lastSubmittedAt: latestAttempt?.submittedAt ?? null,
        flashcardMastered,
        flashcardTotal,
        flashcardMasteryPercent,
      },
    };
  }

  const hasStartedActivity = attempts.length > 0 || seenFlashcards > 0;

  return {
    latestActivityAt,
    cell: {
      assignmentId: assignment.id,
      status: hasStartedActivity ? 'in_progress' : 'not_started',
      attemptCount: attempts.length,
      bestScore10: null,
      latestScore10: null,
      lastSubmittedAt: null,
      flashcardMastered,
      flashcardTotal,
      flashcardMasteryPercent,
    },
  };
}

/**
 * Pure aggregation engine for Teacher Class Progress Matrix & Item Analysis (Module M8).
 */
export function buildClassProgressAnalytics(
  input: BuildClassProgressAnalyticsInput
): ClassProgressAnalytics {
  const generatedAt = input.generatedAt ?? new Date().toISOString();

  // 1. Active enrolled students sorted deterministically by Vietnamese full name
  const activeMembers = input.members
    .filter((member) => member.status === 'active')
    .sort(
      (a, b) =>
        a.fullName.localeCompare(b.fullName, 'vi') ||
        a.studentId.localeCompare(b.studentId)
    );
  const activeStudentIdSet = new Set(activeMembers.map((m) => m.studentId));

  // 2. Group assignment items by assignment
  const assignmentById = new Map<string, AnalyticsAssignmentInput>();
  for (const assignment of input.assignments) {
    assignmentById.set(assignment.id, assignment);
  }

  const splitByAssignmentId = new Map<string, AssignmentItemsSplit>();
  const gradableItems: AnalyticsAssignmentItemInput[] = [];

  for (const assignment of input.assignments) {
    splitByAssignmentId.set(assignment.id, {
      gradableCount: 0,
      flashcardItemIds: [],
    });
  }

  for (const item of input.assignmentItems) {
    if (!assignmentById.has(item.assignmentId)) continue;
    const split = splitByAssignmentId.get(item.assignmentId);
    if (!split) continue;

    if (item.itemType === 'flashcard') {
      split.flashcardItemIds.push(item.id);
    } else {
      split.gradableCount += 1;
      gradableItems.push(item);
    }
  }

  const assignmentColumns: ClassAssignmentColumn[] = input.assignments.map(
    (assignment) => {
      const split = splitByAssignmentId.get(assignment.id) ?? {
        gradableCount: 0,
        flashcardItemIds: [],
      };
      return {
        assignmentId: assignment.id,
        title: assignment.title,
        mode: assignment.mode,
        isPublished: assignment.isPublished,
        dueAt: assignment.dueAt,
        gradableItemCount: split.gradableCount,
        flashcardItemCount: split.flashcardItemIds.length,
      };
    }
  );

  const publishedAssignments = input.assignments.filter((a) => a.isPublished);
  const totalPublishedAssignments = publishedAssignments.length;

  // 3. Index attempts by (studentId, assignmentId) and collect valid submitted attempt IDs
  const attemptsByStudentAssignment = new Map<string, AnalyticsAttemptInput[]>();
  const validSubmittedAttemptIds = new Set<string>();

  for (const attempt of input.attempts) {
    if (!activeStudentIdSet.has(attempt.studentId)) continue;
    if (!assignmentById.has(attempt.assignmentId)) continue;

    const key = `${attempt.studentId}::${attempt.assignmentId}`;
    const list = attemptsByStudentAssignment.get(key) ?? [];
    list.push(attempt);
    attemptsByStudentAssignment.set(key, list);

    if (attempt.status === 'submitted') {
      validSubmittedAttemptIds.add(attempt.id);
    }
  }

  // 4. Index flashcard progress by studentId -> Map<assignmentItemId, row>
  const flashcardByStudent = new Map<
    string,
    Map<string, AnalyticsFlashcardProgressInput>
  >();
  for (const record of input.flashcardProgress) {
    if (!activeStudentIdSet.has(record.studentId)) continue;
    let studentMap = flashcardByStudent.get(record.studentId);
    if (!studentMap) {
      studentMap = new Map();
      flashcardByStudent.set(record.studentId, studentMap);
    }
    studentMap.set(record.assignmentItemId, record);
  }

  // 5. Build per-student matrix rows
  const students: StudentMatrixRow[] = activeMembers.map((member) => {
    const studentFlashcards =
      flashcardByStudent.get(member.studentId) ??
      new Map<string, AnalyticsFlashcardProgressInput>();
    const cells: Record<string, StudentAssignmentCell> = {};

    let completedAssignments = 0;
    const bestScoresForPublished: number[] = [];
    let flashcardMasteredTotal = 0;
    let flashcardTotal = 0;
    let lastActivityAt: string | null = null;

    for (const assignment of input.assignments) {
      const split = splitByAssignmentId.get(assignment.id) ?? {
        gradableCount: 0,
        flashcardItemIds: [],
      };
      const studentAssignmentAttempts =
        attemptsByStudentAssignment.get(`${member.studentId}::${assignment.id}`) ??
        [];

      const { cell, latestActivityAt: cellActivity } =
        computeStudentAssignmentCell(
          assignment,
          split,
          studentAssignmentAttempts,
          studentFlashcards
        );

      cells[assignment.id] = cell;
      lastActivityAt = pickLatestIso(lastActivityAt, cellActivity);

      if (assignment.isPublished) {
        if (cell.status === 'completed') {
          completedAssignments += 1;
        }
        if (cell.bestScore10 !== null) {
          bestScoresForPublished.push(cell.bestScore10);
        }
        flashcardMasteredTotal += cell.flashcardMastered;
        flashcardTotal += cell.flashcardTotal;
      }
    }

    const completionPercent =
      totalPublishedAssignments === 0
        ? 0
        : round1((completedAssignments / totalPublishedAssignments) * 100);

    const averageBestScore10 =
      bestScoresForPublished.length === 0
        ? null
        : round2(
            bestScoresForPublished.reduce((sum, score) => sum + score, 0) /
              bestScoresForPublished.length
          );

    const flashcardMasteryPercent =
      flashcardTotal === 0
        ? 0
        : round1((flashcardMasteredTotal / flashcardTotal) * 100);

    return {
      studentId: member.studentId,
      fullName: member.fullName,
      email: member.email,
      studentCode: member.studentCode,
      joinedAt: member.joinedAt,
      completedAssignments,
      totalPublishedAssignments,
      completionPercent,
      averageBestScore10,
      flashcardMasteredTotal,
      flashcardTotal,
      flashcardMasteryPercent,
      lastActivityAt,
      cells,
    };
  });

  // 6. Compute class summary KPIs
  const totalStudents = students.length;
  const studentScores = students
    .map((s) => s.averageBestScore10)
    .filter((score): score is number => score !== null);

  const averageClassScore10 =
    studentScores.length === 0
      ? null
      : round2(
          studentScores.reduce((sum, score) => sum + score, 0) /
            studentScores.length
        );

  const averageCompletionPercent =
    totalStudents === 0
      ? 0
      : round1(
          students.reduce((sum, s) => sum + s.completionPercent, 0) /
            totalStudents
        );

  const hasAnyClassFlashcards = students.some((s) => s.flashcardTotal > 0);
  const averageFlashcardMasteryPercent =
    totalStudents === 0 || !hasAnyClassFlashcards
      ? 0
      : round1(
          students.reduce((sum, s) => sum + s.flashcardMasteryPercent, 0) /
            totalStudents
        );

  const notStartedCount =
    totalPublishedAssignments === 0
      ? 0
      : students.filter((s) => s.completedAssignments === 0).length;

  const belowPassingCount = students.filter(
    (s) => s.averageBestScore10 !== null && s.averageBestScore10 < 5
  ).length;

  // 7. Build Item Analysis across gradable items (mcq, true_false, fill_blank)
  interface ItemAccumulator {
    totalAttempts: number;
    correctCount: number;
    wrongCount: number;
    wrongFillBlankClusters: Map<
      string,
      {
        count: number;
        sampleRawText: string;
        rawVariantCounts: Map<string, number>;
      }
    >;
  }

  const gradableItemById = new Map<string, AnalyticsAssignmentItemInput>();
  const itemAccumulators = new Map<string, ItemAccumulator>();

  for (const item of gradableItems) {
    gradableItemById.set(item.id, item);
    itemAccumulators.set(item.id, {
      totalAttempts: 0,
      correctCount: 0,
      wrongCount: 0,
      wrongFillBlankClusters: new Map(),
    });
  }

  for (const answer of input.attemptAnswers) {
    if (!validSubmittedAttemptIds.has(answer.attemptId)) continue;
    const item = gradableItemById.get(answer.assignmentItemId);
    const acc = itemAccumulators.get(answer.assignmentItemId);
    if (!item || !acc) continue;

    acc.totalAttempts += 1;
    if (answer.isCorrect) {
      acc.correctCount += 1;
    } else {
      acc.wrongCount += 1;
      if (item.itemType === 'fill_blank') {
        const extracted = extractFillBlankWrongAnswer(answer.responseJson);
        if (extracted) {
          const existing = acc.wrongFillBlankClusters.get(
            extracted.normalizedText
          );
          if (!existing) {
            const rawVariantCounts = new Map<string, number>();
            rawVariantCounts.set(extracted.sampleRawText, 1);
            acc.wrongFillBlankClusters.set(extracted.normalizedText, {
              count: 1,
              sampleRawText: extracted.sampleRawText,
              rawVariantCounts,
            });
          } else {
            existing.count += 1;
            const nextRawCount =
              (existing.rawVariantCounts.get(extracted.sampleRawText) ?? 0) + 1;
            existing.rawVariantCounts.set(
              extracted.sampleRawText,
              nextRawCount
            );
            const currentBestRawCount =
              existing.rawVariantCounts.get(existing.sampleRawText) ?? 0;
            if (nextRawCount > currentBestRawCount) {
              existing.sampleRawText = extracted.sampleRawText;
            }
          }
        }
      }
    }
  }

  interface ItemAnalysisWithOrder {
    row: ItemAnalysisRow;
    orderIndex: number;
  }

  const itemAnalysisWithOrder: ItemAnalysisWithOrder[] = [];

  for (const item of gradableItems) {
    if (item.itemType === 'flashcard') continue;
    const assignment = assignmentById.get(item.assignmentId);
    const acc = itemAccumulators.get(item.id);
    if (!assignment || !acc) continue;

    // Exclude items from unpublished drafts that have zero attempts
    if (!assignment.isPublished && acc.totalAttempts === 0) continue;

    const wrongRatePercent =
      acc.totalAttempts === 0
        ? 0
        : round1((acc.wrongCount / acc.totalAttempts) * 100);

    const topWrongFillBlankAnswers: WrongFillBlankEntry[] =
      item.itemType === 'fill_blank'
        ? [...acc.wrongFillBlankClusters.entries()]
            .map(([normalizedText, entry]) => ({
              normalizedText,
              sampleRawText: entry.sampleRawText,
              count: entry.count,
            }))
            .sort(
              (a, b) =>
                b.count - a.count ||
                a.normalizedText.localeCompare(b.normalizedText, 'vi')
            )
            .slice(0, MAX_TOP_WRONG_FILL_BLANK)
        : [];

    itemAnalysisWithOrder.push({
      orderIndex: item.orderIndex,
      row: {
        assignmentItemId: item.id,
        assignmentId: item.assignmentId,
        assignmentTitle: assignment.title,
        sourceItemId: item.sourceItemId,
        itemType: item.itemType,
        promptSnapshot: item.promptSnapshot,
        totalAttempts: acc.totalAttempts,
        correctCount: acc.correctCount,
        wrongCount: acc.wrongCount,
        wrongRatePercent,
        topWrongFillBlankAnswers,
      },
    });
  }

  itemAnalysisWithOrder.sort(
    (a, b) =>
      b.row.wrongRatePercent - a.row.wrongRatePercent ||
      b.row.wrongCount - a.row.wrongCount ||
      b.row.totalAttempts - a.row.totalAttempts ||
      a.row.assignmentId.localeCompare(b.row.assignmentId) ||
      a.orderIndex - b.orderIndex
  );

  return {
    generatedAt,
    classInfo: {
      id: input.classInfo.id,
      name: input.classInfo.name,
      subject: input.classInfo.subject,
      joinCode: input.classInfo.joinCode,
      teacherName: input.classInfo.teacherName,
    },
    summary: {
      totalStudents,
      totalPublishedAssignments,
      averageClassScore10,
      averageCompletionPercent,
      averageFlashcardMasteryPercent,
      notStartedCount,
      belowPassingCount,
    },
    assignments: assignmentColumns,
    students,
    itemAnalysis: itemAnalysisWithOrder.map((entry) => entry.row),
  };
}

/**
 * Pure aggregator for a single student's detailed class progress report
 * (per-assignment attempt history + topic breakdown).
 */
export function buildStudentClassDetailReport(
  input: BuildStudentClassDetailInput
): StudentClassDetailReport {
  const generatedAt = input.generatedAt ?? new Date().toISOString();

  const splitByAssignmentId = new Map<string, AssignmentItemsSplit>();
  const itemById = new Map<string, AnalyticsAssignmentItemInput>();

  for (const assignment of input.assignments) {
    splitByAssignmentId.set(assignment.id, {
      gradableCount: 0,
      flashcardItemIds: [],
    });
  }

  for (const item of input.assignmentItems) {
    itemById.set(item.id, item);
    const split = splitByAssignmentId.get(item.assignmentId);
    if (!split) continue;
    if (item.itemType === 'flashcard') {
      split.flashcardItemIds.push(item.id);
    } else {
      split.gradableCount += 1;
    }
  }

  const attemptsByAssignment = new Map<string, AnalyticsAttemptInput[]>();
  const submittedAttemptIds = new Set<string>();

  for (const attempt of input.attempts) {
    if (attempt.studentId !== input.member.studentId) continue;
    const list = attemptsByAssignment.get(attempt.assignmentId) ?? [];
    list.push(attempt);
    attemptsByAssignment.set(attempt.assignmentId, list);
    if (attempt.status === 'submitted') {
      submittedAttemptIds.add(attempt.id);
    }
  }

  const flashcardByItemId = new Map<string, AnalyticsFlashcardProgressInput>();
  for (const row of input.flashcardProgress) {
    if (row.studentId !== input.member.studentId) continue;
    flashcardByItemId.set(row.assignmentItemId, row);
  }

  let completedAssignments = 0;
  let totalPublishedAssignments = 0;
  const bestScoresForPublished: number[] = [];
  let flashcardMasteredTotal = 0;
  let flashcardTotal = 0;
  let lastActivityAt: string | null = null;

  const assignmentHistory: StudentAssignmentHistory[] = input.assignments.map(
    (assignment) => {
      const split = splitByAssignmentId.get(assignment.id) ?? {
        gradableCount: 0,
        flashcardItemIds: [],
      };
      const rawAttempts = attemptsByAssignment.get(assignment.id) ?? [];
      const { cell, latestActivityAt } = computeStudentAssignmentCell(
        assignment,
        split,
        rawAttempts,
        flashcardByItemId
      );

      lastActivityAt = pickLatestIso(lastActivityAt, latestActivityAt);

      if (assignment.isPublished) {
        totalPublishedAssignments += 1;
        if (cell.status === 'completed') {
          completedAssignments += 1;
        }
        if (cell.bestScore10 !== null) {
          bestScoresForPublished.push(cell.bestScore10);
        }
        flashcardMasteredTotal += cell.flashcardMastered;
        flashcardTotal += cell.flashcardTotal;
      }

      const sortedAttempts: StudentAttemptDetail[] = [...rawAttempts]
        .sort(
          (a, b) =>
            b.attemptNumber - a.attemptNumber ||
            parseTimestampMs(b.startedAt) - parseTimestampMs(a.startedAt)
        )
        .map((attempt) => ({
          attemptId: attempt.id,
          attemptNumber: attempt.attemptNumber,
          status: attempt.status,
          startedAt: attempt.startedAt,
          submittedAt: attempt.submittedAt,
          score10:
            attempt.score10 !== null && Number.isFinite(attempt.score10)
              ? round2(attempt.score10)
              : null,
          earnedPoints: round2(attempt.earnedPoints ?? 0),
          maxPoints: round2(attempt.maxPoints ?? 0),
          correctCount: attempt.correctCount ?? 0,
          totalCount: attempt.totalCount ?? 0,
          timeSpentSec: attempt.timeSpentSec ?? 0,
        }));

      return {
        assignmentId: assignment.id,
        title: assignment.title,
        mode: assignment.mode,
        isPublished: assignment.isPublished,
        dueAt: assignment.dueAt,
        gradableItemCount: split.gradableCount,
        flashcardItemCount: split.flashcardItemIds.length,
        status: cell.status,
        attemptCount: cell.attemptCount,
        bestScore10: cell.bestScore10,
        latestScore10: cell.latestScore10,
        lastSubmittedAt: cell.lastSubmittedAt,
        flashcardMastered: cell.flashcardMastered,
        flashcardTotal: cell.flashcardTotal,
        flashcardMasteryPercent: cell.flashcardMasteryPercent,
        attempts: sortedAttempts,
      };
    }
  );

  // Build topic breakdown across this student's submitted attempt answers in this class
  const topicStats = new Map<
    string,
    { totalAnswered: number; correctCount: number; wrongCount: number }
  >();

  for (const answer of input.attemptAnswers) {
    if (!submittedAttemptIds.has(answer.attemptId)) continue;
    const item = itemById.get(answer.assignmentItemId);
    if (!item || item.itemType === 'flashcard') continue;

    const rawTopic = item.sourceItemId
      ? input.topicBySourceItemId.get(item.sourceItemId)
      : undefined;
    const topic =
      rawTopic && rawTopic.trim().length > 0
        ? rawTopic.trim()
        : FALLBACK_TOPIC_LABEL;

    const current = topicStats.get(topic) ?? {
      totalAnswered: 0,
      correctCount: 0,
      wrongCount: 0,
    };
    current.totalAnswered += 1;
    if (answer.isCorrect) {
      current.correctCount += 1;
    } else {
      current.wrongCount += 1;
    }
    topicStats.set(topic, current);
  }

  const topicBreakdown: StudentTopicBreakdown[] = [...topicStats.entries()]
    .map(([topic, stats]) => ({
      topic,
      totalAnswered: stats.totalAnswered,
      correctCount: stats.correctCount,
      wrongCount: stats.wrongCount,
      accuracyPercent:
        stats.totalAnswered === 0
          ? 0
          : round1((stats.correctCount / stats.totalAnswered) * 100),
    }))
    .sort(
      (a, b) =>
        a.accuracyPercent - b.accuracyPercent ||
        b.wrongCount - a.wrongCount ||
        a.topic.localeCompare(b.topic, 'vi')
    );

  const completionPercent =
    totalPublishedAssignments === 0
      ? 0
      : round1((completedAssignments / totalPublishedAssignments) * 100);

  const averageBestScore10 =
    bestScoresForPublished.length === 0
      ? null
      : round2(
          bestScoresForPublished.reduce((sum, score) => sum + score, 0) /
            bestScoresForPublished.length
        );

  const flashcardMasteryPercent =
    flashcardTotal === 0
      ? 0
      : round1((flashcardMasteredTotal / flashcardTotal) * 100);

  return {
    generatedAt,
    classInfo: {
      id: input.classInfo.id,
      name: input.classInfo.name,
      subject: input.classInfo.subject,
      joinCode: input.classInfo.joinCode,
    },
    student: {
      studentId: input.member.studentId,
      fullName: input.member.fullName,
      email: input.member.email,
      studentCode: input.member.studentCode,
      status: input.member.status,
      joinedAt: input.member.joinedAt,
      completedAssignments,
      totalPublishedAssignments,
      completionPercent,
      averageBestScore10,
      flashcardMasteredTotal,
      flashcardTotal,
      flashcardMasteryPercent,
      lastActivityAt,
    },
    assignmentHistory,
    topicBreakdown,
  };
}
