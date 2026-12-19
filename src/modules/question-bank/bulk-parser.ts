import {
  extractBlankIdsFromTemplate,
  type FillBlankAnswerRule,
  type FillBlankPublicBlank,
  type McqOptionIndex,
} from '@/modules/grading';
import { createQuestionSchema } from './schemas';
import type {
  BulkImportError,
  BulkImportFormat,
  BulkImportPreviewResult,
  CreateQuestionInput,
  QuestionBankItem,
  QuestionDifficulty,
} from './types';

export const CSV_EXPORT_HEADERS = [
  'item_type',
  'topic',
  'difficulty',
  'tags',
  'prompt',
  'option_a',
  'option_b',
  'option_c',
  'option_d',
  'correct_answer',
  'explanation',
  'hint',
  'example',
] as const;

const MCQ_LETTERS = ['A', 'B', 'C', 'D'] as const;

function stripBom(input: string): string {
  return input.startsWith('\uFEFF') ? input.slice(1) : input;
}

function formatZodIssues(
  issues: ReadonlyArray<{ path: (string | number)[]; message: string }>
): string {
  return issues
    .map((issue) => {
      const pathPrefix =
        issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
      return `${pathPrefix}${issue.message}`;
    })
    .join('; ');
}

function normalizeDifficulty(raw: string | undefined): QuestionDifficulty | string {
  if (!raw) return 'medium';
  const normalized = raw.trim().toLowerCase().normalize('NFC');
  if (normalized === '' || normalized === 'medium' || normalized === 'trung bình' || normalized === 'trung binh' || normalized === 'tb') {
    return 'medium';
  }
  if (normalized === 'easy' || normalized === 'dễ' || normalized === 'de') {
    return 'easy';
  }
  if (normalized === 'hard' || normalized === 'khó' || normalized === 'kho') {
    return 'hard';
  }
  return normalized;
}

function parseTagsString(raw: string | undefined): string[] {
  if (!raw || raw.trim().length === 0) return [];
  const delimiter = raw.includes(';') ? ';' : raw.includes('|') ? '|' : ',';
  return Array.from(
    new Set(
      raw
        .split(delimiter)
        .map((tag) => tag.trim())
        .filter((tag) => tag.length > 0)
    )
  );
}

function parseBooleanAnswer(raw: string): boolean | null {
  const normalized = raw.trim().toLowerCase().normalize('NFC');
  if (
    normalized === 'true' ||
    normalized === '1' ||
    normalized === 'đúng' ||
    normalized === 'dung' ||
    normalized === 'đ' ||
    normalized === 'd' ||
    normalized === 't' ||
    normalized === 'yes'
  ) {
    return true;
  }
  if (
    normalized === 'false' ||
    normalized === '0' ||
    normalized === 'sai' ||
    normalized === 's' ||
    normalized === 'f' ||
    normalized === 'no'
  ) {
    return false;
  }
  return null;
}

function parseMcqCorrectIndex(raw: string): McqOptionIndex | null {
  const normalized = raw.trim().toUpperCase();
  if (normalized === 'A' || normalized === '0') return 0;
  if (normalized === 'B' || normalized === '1') return 1;
  if (normalized === 'C' || normalized === '2') return 2;
  if (normalized === 'D' || normalized === '3') return 3;
  return null;
}

interface ParsedBlankRuleEntry {
  id: string;
  accepted: string[];
  caseSensitive: boolean;
  ignoreDiacritics: boolean;
}

function parseFillBlankFlags(flagStr: string | undefined): {
  caseSensitive: boolean;
  ignoreDiacritics: boolean;
} {
  let caseSensitive = false;
  let ignoreDiacritics = false;
  if (!flagStr) return { caseSensitive, ignoreDiacritics };

  const tokens = flagStr
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  for (const token of tokens) {
    if (
      token === 'cs' ||
      token === 'cs=1' ||
      token === 'cs=true' ||
      token === 'phân biệt hoa thường' ||
      token === 'phan biet hoa thuong'
    ) {
      caseSensitive = true;
    } else if (token === 'cs=0' || token === 'cs=false') {
      caseSensitive = false;
    } else if (
      token === 'id' ||
      token === 'id=1' ||
      token === 'id=true' ||
      token === 'bỏ dấu' ||
      token === 'bo dau'
    ) {
      ignoreDiacritics = true;
    } else if (token === 'id=0' || token === 'id=false') {
      ignoreDiacritics = false;
    }
  }

  return { caseSensitive, ignoreDiacritics };
}

function parseFillBlankAnswerSpec(
  rawSpec: string,
  templateBlankIds: string[],
  synonymDelimiterRegex: RegExp
): ParsedBlankRuleEntry[] {
  const trimmed = rawSpec.trim();
  if (!trimmed) return [];

  const segments = trimmed
    .split(';')
    .map((seg) => seg.trim())
    .filter((seg) => seg.length > 0);

  const results: ParsedBlankRuleEntry[] = [];

  for (const segment of segments) {
    const colonIdx = segment.indexOf(':');
    if (colonIdx > 0) {
      const lhs = segment.slice(0, colonIdx).trim();
      const rhs = segment.slice(colonIdx + 1).trim();
      const headerMatch = lhs.match(/^([a-zA-Z0-9_-]+)(?:\[([^\]]+)\])?$/);
      if (headerMatch && headerMatch[1]) {
        const id = headerMatch[1];
        const { caseSensitive, ignoreDiacritics } = parseFillBlankFlags(
          headerMatch[2]
        );
        const accepted = rhs
          .split(synonymDelimiterRegex)
          .map((item) => item.trim())
          .filter((item) => item.length > 0);
        results.push({ id, accepted, caseSensitive, ignoreDiacritics });
        continue;
      }
    }

    // Fallback: single-blank shorthand without `blank_1:` prefix
    if (templateBlankIds.length === 1 && templateBlankIds[0] && segments.length === 1) {
      const accepted = segment
        .split(synonymDelimiterRegex)
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
      results.push({
        id: templateBlankIds[0],
        accepted,
        caseSensitive: false,
        ignoreDiacritics: false,
      });
    }
  }

  return results;
}

function parseFillBlankHints(
  rawHint: string,
  templateBlankIds: string[]
): Map<string, string> {
  const hintMap = new Map<string, string>();
  const trimmed = rawHint.trim();
  if (!trimmed) return hintMap;

  const segments = trimmed
    .split(';')
    .map((seg) => seg.trim())
    .filter((seg) => seg.length > 0);

  let matchedKeyed = false;
  for (const segment of segments) {
    const match = segment.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.+)$/);
    if (match && match[1] && match[2] && templateBlankIds.includes(match[1])) {
      hintMap.set(match[1], match[2].trim());
      matchedKeyed = true;
    }
  }

  if (!matchedKeyed && templateBlankIds.length === 1 && templateBlankIds[0]) {
    hintMap.set(templateBlankIds[0], trimmed);
  }

  return hintMap;
}

/**
 * RFC-4180 compliant CSV parser supporting quoted commas, escaped quotes (""),
 * and embedded newlines inside quoted fields.
 */
export function parseCsvRows(rawContent: string): string[][] {
  const content = stripBom(rawContent);
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i += 1) {
    const ch = content[i];

    if (inQuotes) {
      if (ch === '"') {
        const next = content[i + 1];
        if (next === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch ?? '';
      }
      continue;
    }

    if (ch === '"' && currentField.length === 0) {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (content[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch ?? '';
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  // Filter out completely blank lines (outside quoted cells)
  return rows.filter((row) => row.some((cell) => cell.trim().length > 0));
}

function parseJsonBulk(rawContent: string): BulkImportPreviewResult {
  const cleaned = stripBom(rawContent).trim();
  if (!cleaned) {
    return {
      validItems: [],
      errors: [{ index: 1, message: 'Nội dung JSON trống.' }],
    };
  }

  let parsedUnknown: unknown;
  try {
    parsedUnknown = JSON.parse(cleaned);
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Cú pháp không hợp lệ';
    return {
      validItems: [],
      errors: [{ index: 1, message: `JSON không hợp lệ: ${detail}` }],
    };
  }

  let rawItems: unknown[];
  if (Array.isArray(parsedUnknown)) {
    rawItems = parsedUnknown;
  } else if (
    typeof parsedUnknown === 'object' &&
    parsedUnknown !== null &&
    'items' in parsedUnknown &&
    Array.isArray((parsedUnknown as { items: unknown }).items)
  ) {
    rawItems = (parsedUnknown as { items: unknown[] }).items;
  } else {
    return {
      validItems: [],
      errors: [
        {
          index: 1,
          message:
            'JSON phải là một mảng câu hỏi ([...]) hoặc đối tượng chứa mảng "items".',
        },
      ],
    };
  }

  const validItems: CreateQuestionInput[] = [];
  const errors: BulkImportError[] = [];

  for (let i = 0; i < rawItems.length; i += 1) {
    const rawItem = rawItems[i];
    const index = i + 1;

    if (typeof rawItem !== 'object' || rawItem === null || Array.isArray(rawItem)) {
      errors.push({
        index,
        message: 'Mỗi phần tử câu hỏi trong JSON phải là một đối tượng (object).',
      });
      continue;
    }

    // Strip read-only export metadata so exported JSON files re-import cleanly
    const candidate: Record<string, unknown> = {
      ...(rawItem as Record<string, unknown>),
    };
    delete candidate.id;
    delete candidate.teacherId;
    delete candidate.createdAt;
    delete candidate.updatedAt;

    const result = createQuestionSchema.safeParse(candidate);
    if (result.success) {
      validItems.push(result.data);
    } else {
      errors.push({
        index,
        message: formatZodIssues(result.error.issues),
      });
    }
  }

  return { validItems, errors };
}

function parseCsvBulk(rawContent: string): BulkImportPreviewResult {
  const rows = parseCsvRows(rawContent);
  if (rows.length === 0) {
    return {
      validItems: [],
      errors: [{ index: 1, message: 'Nội dung CSV trống.' }],
    };
  }

  const headerRow = rows[0] ?? [];
  const headerIndex = new Map<string, number>();
  headerRow.forEach((col, idx) => {
    headerIndex.set(col.trim().toLowerCase(), idx);
  });

  const requiredColumns = ['item_type', 'prompt', 'correct_answer'];
  const missingColumns = requiredColumns.filter((col) => !headerIndex.has(col));
  if (missingColumns.length > 0) {
    return {
      validItems: [],
      errors: [
        {
          index: 1,
          message: `Thiếu cột bắt buộc trong tiêu đề CSV: ${missingColumns.join(', ')}`,
        },
      ],
    };
  }

  const getCell = (row: string[], colName: string): string => {
    const idx = headerIndex.get(colName);
    if (idx === undefined) return '';
    return (row[idx] ?? '').trim();
  };

  const validItems: CreateQuestionInput[] = [];
  const errors: BulkImportError[] = [];

  for (let r = 1; r < rows.length; r += 1) {
    const row = rows[r] ?? [];
    const lineIndex = r + 1; // 1-based CSV row index (row 1 = header)

    const itemType = getCell(row, 'item_type').toLowerCase();
    const topic = getCell(row, 'topic');
    const difficulty = normalizeDifficulty(getCell(row, 'difficulty'));
    const tags = parseTagsString(getCell(row, 'tags'));
    const prompt = getCell(row, 'prompt');
    const correctAnswer = getCell(row, 'correct_answer');
    const explanationRaw = getCell(row, 'explanation');
    const hintRaw = getCell(row, 'hint');
    const exampleRaw = getCell(row, 'example');

    let candidate: Record<string, unknown>;

    if (itemType === 'mcq') {
      const correctIndex = parseMcqCorrectIndex(correctAnswer);
      if (correctIndex === null) {
        errors.push({
          index: lineIndex,
          message:
            'Cột correct_answer của câu Trắc nghiệm phải là A, B, C, D (hoặc 0, 1, 2, 3).',
        });
        continue;
      }

      candidate = {
        itemType: 'mcq',
        topic,
        difficulty,
        tags,
        prompt,
        publicPayload: {
          options: [
            getCell(row, 'option_a'),
            getCell(row, 'option_b'),
            getCell(row, 'option_c'),
            getCell(row, 'option_d'),
          ],
        },
        answerPayload: {
          correctIndex,
        },
        explanation: explanationRaw.length > 0 ? explanationRaw : null,
      };
    } else if (itemType === 'true_false') {
      const correctValue = parseBooleanAnswer(correctAnswer);
      if (correctValue === null) {
        errors.push({
          index: lineIndex,
          message:
            'Cột correct_answer của câu Đúng/Sai phải là Đúng/Sai hoặc true/false.',
        });
        continue;
      }

      candidate = {
        itemType: 'true_false',
        topic,
        difficulty,
        tags,
        prompt,
        publicPayload: {},
        answerPayload: {
          correctValue,
        },
        // Non-empty explanation is intentionally passed so schema rejects it!
        explanation: explanationRaw.length > 0 ? explanationRaw : null,
      };
    } else if (itemType === 'fill_blank') {
      const template = prompt;
      const blankIds = extractBlankIdsFromTemplate(template);
      const uniqueBlankIds = Array.from(new Set(blankIds));
      const parsedRules = parseFillBlankAnswerSpec(
        correctAnswer,
        uniqueBlankIds,
        /\|/
      );
      const hintMap = parseFillBlankHints(hintRaw, uniqueBlankIds);

      const publicBlanks: FillBlankPublicBlank[] = uniqueBlankIds.map((id) => {
        const blankHint = hintMap.get(id);
        return blankHint ? { id, hint: blankHint } : { id };
      });

      const answerBlanks: FillBlankAnswerRule[] = parsedRules.map((rule) => ({
        id: rule.id,
        accepted: rule.accepted,
        caseSensitive: rule.caseSensitive,
        ignoreDiacritics: rule.ignoreDiacritics,
      }));

      candidate = {
        itemType: 'fill_blank',
        topic,
        difficulty,
        tags,
        prompt: template,
        publicPayload: {
          template,
          blanks: publicBlanks,
        },
        answerPayload: {
          blanks: answerBlanks,
        },
        explanation: explanationRaw.length > 0 ? explanationRaw : null,
      };
    } else if (itemType === 'flashcard') {
      const publicPayload: { front: string; hint?: string } = { front: prompt };
      if (hintRaw.length > 0) {
        publicPayload.hint = hintRaw;
      }

      const answerPayload: { back: string; example?: string } = {
        back: correctAnswer,
      };
      if (exampleRaw.length > 0) {
        answerPayload.example = exampleRaw;
      }

      candidate = {
        itemType: 'flashcard',
        topic,
        difficulty,
        tags,
        prompt,
        publicPayload,
        answerPayload,
        // Non-empty explanation is intentionally passed so schema rejects it!
        explanation: explanationRaw.length > 0 ? explanationRaw : null,
      };
    } else {
      errors.push({
        index: lineIndex,
        message: `Loại câu hỏi item_type không hợp lệ: "${itemType}". Chỉ chấp nhận mcq, true_false, fill_blank, flashcard.`,
      });
      continue;
    }

    const parsed = createQuestionSchema.safeParse(candidate);
    if (parsed.success) {
      validItems.push(parsed.data);
    } else {
      errors.push({
        index: lineIndex,
        message: formatZodIssues(parsed.error.issues),
      });
    }
  }

  return { validItems, errors };
}

interface BlockMetadata {
  topic: string;
  difficulty: QuestionDifficulty | string;
  tags: string[];
  contentLines: string[];
}

function extractBlockMetadata(lines: string[]): BlockMetadata {
  let topic = '';
  let difficulty: QuestionDifficulty | string = 'medium';
  let tags: string[] = [];
  const contentLines: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const topicMatch = line.match(/^(?:chủ\s*đề|chu\s*de|topic)\s*:\s*(.+)$/i);
    if (topicMatch && topicMatch[1]) {
      topic = topicMatch[1].trim();
      continue;
    }

    const diffMatch = line.match(/^(?:độ\s*khó|do\s*kho|difficulty)\s*:\s*(.+)$/i);
    if (diffMatch && diffMatch[1]) {
      difficulty = normalizeDifficulty(diffMatch[1]);
      continue;
    }

    const tagsMatch = line.match(/^(?:thẻ|the|tags?)\s*:\s*(.+)$/i);
    if (tagsMatch && tagsMatch[1]) {
      tags = parseTagsString(tagsMatch[1]);
      continue;
    }

    contentLines.push(line);
  }

  return { topic, difficulty, tags, contentLines };
}

function parseTrueFalseTextBlock(
  meta: BlockMetadata
): { candidate?: Record<string, unknown>; error?: string } {
  const firstLine = meta.contentLines[0] ?? '';
  const bodyFirst = firstLine
    .replace(/^\[(?:đ\/s|d\/s|đúng\/sai|dung\/sai|tf|true_false)\]\s*/i, '')
    .trim();

  let prompt = bodyFirst;
  let answerText = '';
  let explanationText: string | null = null;

  const arrowMatch = bodyFirst.match(/^(.+?)\s*(?:->|=>)\s*(.+)$/);
  if (arrowMatch && arrowMatch[1] && arrowMatch[2]) {
    prompt = arrowMatch[1].trim();
    answerText = arrowMatch[2].trim();
  }

  for (let i = 1; i < meta.contentLines.length; i += 1) {
    const line = meta.contentLines[i] ?? '';
    const answerMatch = line.match(/^(?:đáp\s*án|dap\s*an|answer)\s*:\s*(.+)$/i);
    if (answerMatch && answerMatch[1]) {
      answerText = answerMatch[1].trim();
      continue;
    }

    const explMatch = line.match(/^(?:giải\s*thích|giai\s*thich|explanation)\s*:\s*(.+)$/i);
    if (explMatch && explMatch[1]) {
      explanationText = explMatch[1].trim();
      continue;
    }

    // Continuation of statement before answer
    if (!answerText) {
      prompt = prompt ? `${prompt}\n${line}` : line;
    }
  }

  const correctValue = parseBooleanAnswer(answerText);
  if (correctValue === null) {
    return {
      error:
        'Câu [Đ/S] thiếu đáp án hợp lệ (dùng "-> Đúng" / "-> Sai" hoặc dòng "Đáp án: Đúng|Sai").',
    };
  }

  return {
    candidate: {
      itemType: 'true_false',
      topic: meta.topic,
      difficulty: meta.difficulty,
      tags: meta.tags,
      prompt,
      publicPayload: {},
      answerPayload: { correctValue },
      explanation: explanationText,
    },
  };
}

function parseFillBlankTextBlock(
  meta: BlockMetadata
): { candidate?: Record<string, unknown>; error?: string } {
  const firstLine = (meta.contentLines[0] ?? '')
    .replace(/^\[(?:điền\s*từ|dien\s*tu|fill|fill_blank)\]\s*/i, '')
    .trim();

  let template = firstLine;
  const answerLines: string[] = [];
  let hintRaw = '';
  let explanation: string | null = null;

  const pipeIdx = firstLine.indexOf('|');
  if (pipeIdx > 0) {
    template = firstLine.slice(0, pipeIdx).trim();
    const inlineAnswers = firstLine.slice(pipeIdx + 1).trim();
    if (inlineAnswers) {
      answerLines.push(inlineAnswers);
    }
  }

  for (let i = 1; i < meta.contentLines.length; i += 1) {
    const line = meta.contentLines[i] ?? '';
    const explMatch = line.match(/^(?:giải\s*thích|giai\s*thich|explanation)\s*:\s*(.+)$/i);
    if (explMatch && explMatch[1]) {
      explanation = explMatch[1].trim();
      continue;
    }

    const hintMatch = line.match(/^(?:gợi\s*ý|goi\s*y|hint)\s*:\s*(.+)$/i);
    if (hintMatch && hintMatch[1]) {
      hintRaw = hintRaw ? `${hintRaw}; ${hintMatch[1].trim()}` : hintMatch[1].trim();
      continue;
    }

    const answerPrefixMatch = line.match(/^(?:đáp\s*án|dap\s*an|answer)\s*:\s*(.+)$/i);
    if (answerPrefixMatch && answerPrefixMatch[1]) {
      answerLines.push(answerPrefixMatch[1].trim());
      continue;
    }

    if (/^[a-zA-Z0-9_-]+(?:\[[^\]]+\])?\s*:/.test(line)) {
      answerLines.push(line);
      continue;
    }

    template = template ? `${template}\n${line}` : line;
  }

  const templateBlankIds = Array.from(
    new Set(extractBlankIdsFromTemplate(template))
  );
  const combinedAnswerSpec = answerLines.join(';');
  const parsedRules = parseFillBlankAnswerSpec(
    combinedAnswerSpec,
    templateBlankIds,
    /\s*[/|]\s*/
  );
  const hintMap = parseFillBlankHints(hintRaw, templateBlankIds);

  const publicBlanks: FillBlankPublicBlank[] = templateBlankIds.map((id) => {
    const blankHint = hintMap.get(id);
    return blankHint ? { id, hint: blankHint } : { id };
  });

  const answerBlanks: FillBlankAnswerRule[] = parsedRules.map((rule) => ({
    id: rule.id,
    accepted: rule.accepted,
    caseSensitive: rule.caseSensitive,
    ignoreDiacritics: rule.ignoreDiacritics,
  }));

  return {
    candidate: {
      itemType: 'fill_blank',
      topic: meta.topic,
      difficulty: meta.difficulty,
      tags: meta.tags,
      prompt: template,
      publicPayload: {
        template,
        blanks: publicBlanks,
      },
      answerPayload: {
        blanks: answerBlanks,
      },
      explanation,
    },
  };
}

function parseFlashcardTextBlock(
  meta: BlockMetadata
): { candidate?: Record<string, unknown>; error?: string } {
  const firstLine = (meta.contentLines[0] ?? '')
    .replace(/^\[(?:thẻ|the|flashcard|card)\]\s*/i, '')
    .trim();

  let front = '';
  let back = '';
  let hint = '';
  let example = '';
  let explanation: string | null = null;

  const frontPrefix = firstLine.match(/^(?:mặt\s*trước|mat\s*truoc|front)\s*:\s*(.+)$/i);
  if (frontPrefix && frontPrefix[1]) {
    front = frontPrefix[1].trim();
  } else {
    const pipeIdx = firstLine.indexOf('|');
    if (pipeIdx > 0) {
      front = firstLine.slice(0, pipeIdx).trim();
      back = firstLine.slice(pipeIdx + 1).trim();
    } else {
      front = firstLine;
    }
  }

  for (let i = 1; i < meta.contentLines.length; i += 1) {
    const line = meta.contentLines[i] ?? '';

    const backMatch = line.match(/^(?:mặt\s*sau|mat\s*sau|back|đáp\s*án|dap\s*an)\s*:\s*(.+)$/i);
    if (backMatch && backMatch[1]) {
      back = backMatch[1].trim();
      continue;
    }

    const hintMatch = line.match(/^(?:gợi\s*ý|goi\s*y|hint)\s*:\s*(.+)$/i);
    if (hintMatch && hintMatch[1]) {
      hint = hintMatch[1].trim();
      continue;
    }

    const exampleMatch = line.match(/^(?:ví\s*dụ|vi\s*du|example)\s*:\s*(.+)$/i);
    if (exampleMatch && exampleMatch[1]) {
      example = exampleMatch[1].trim();
      continue;
    }

    const explMatch = line.match(/^(?:giải\s*thích|giai\s*thich|explanation)\s*:\s*(.+)$/i);
    if (explMatch && explMatch[1]) {
      explanation = explMatch[1].trim();
      continue;
    }
  }

  const publicPayload: { front: string; hint?: string } = { front };
  if (hint.length > 0) publicPayload.hint = hint;

  const answerPayload: { back: string; example?: string } = { back };
  if (example.length > 0) answerPayload.example = example;

  return {
    candidate: {
      itemType: 'flashcard',
      topic: meta.topic,
      difficulty: meta.difficulty,
      tags: meta.tags,
      prompt: front,
      publicPayload,
      answerPayload,
      explanation,
    },
  };
}

function parseMcqTextBlock(
  meta: BlockMetadata
): { candidate?: Record<string, unknown>; error?: string } {
  const stemLines: string[] = [];
  const optionsMap = new Map<McqOptionIndex, string>();
  const starredIndices: McqOptionIndex[] = [];
  let explicitAnswer: McqOptionIndex | null = null;
  let explanation: string | null = null;
  let startedOptions = false;

  for (let i = 0; i < meta.contentLines.length; i += 1) {
    let line = meta.contentLines[i] ?? '';
    if (i === 0) {
      line = line
        .replace(/^\[(?:trắc\s*nghiệm|trac\s*nghiem|mcq)\]\s*/i, '')
        .replace(/^(?:câu\s*)?\d+\s*[.):]\s*/i, '')
        .trim();
    }

    const explMatch = line.match(/^(?:giải\s*thích|giai\s*thich|explanation)\s*:\s*(.+)$/i);
    if (explMatch && explMatch[1]) {
      explanation = explMatch[1].trim();
      continue;
    }

    const ansMatch = line.match(/^(?:đáp\s*án|dap\s*an|answer)\s*:\s*([A-Da-d0-3])$/i);
    if (ansMatch && ansMatch[1]) {
      explicitAnswer = parseMcqCorrectIndex(ansMatch[1]);
      continue;
    }

    const optMatch = line.match(
      /^(\*|\[x\]\s*)?([A-Da-d])(\*)?\s*[.):]\s*(.+)$/i
    );
    if (optMatch && optMatch[2] && optMatch[4]) {
      startedOptions = true;
      const letterIdx = parseMcqCorrectIndex(optMatch[2]);
      if (letterIdx !== null) {
        optionsMap.set(letterIdx, optMatch[4].trim());
        if (optMatch[1] || optMatch[3]) {
          starredIndices.push(letterIdx);
        }
      }
      continue;
    }

    if (!startedOptions && line.length > 0) {
      stemLines.push(line);
    }
  }

  const prompt = stemLines.join('\n').trim();
  const optA = optionsMap.get(0) ?? '';
  const optB = optionsMap.get(1) ?? '';
  const optC = optionsMap.get(2) ?? '';
  const optD = optionsMap.get(3) ?? '';

  if (optionsMap.size !== 4) {
    return {
      error:
        'Câu Trắc nghiệm phải có đủ 4 lựa chọn A., B., C., D.',
    };
  }

  let correctIndex: McqOptionIndex | null = null;
  if (starredIndices.length > 1) {
    return {
      error:
        'Câu Trắc nghiệm chỉ được đánh dấu duy nhất 1 đáp án đúng (dấu *).',
    };
  } else if (starredIndices.length === 1 && starredIndices[0] !== undefined) {
    correctIndex = starredIndices[0];
  } else if (explicitAnswer !== null) {
    correctIndex = explicitAnswer;
  }

  if (correctIndex === null) {
    return {
      error:
        'Câu Trắc nghiệm thiếu đáp án đúng (đánh dấu * trước đáp án như "*B." hoặc thêm dòng "Đáp án: B").',
    };
  }

  return {
    candidate: {
      itemType: 'mcq',
      topic: meta.topic,
      difficulty: meta.difficulty,
      tags: meta.tags,
      prompt,
      publicPayload: {
        options: [optA, optB, optC, optD],
      },
      answerPayload: {
        correctIndex,
      },
      explanation,
    },
  };
}

function parseTextBulk(rawContent: string): BulkImportPreviewResult {
  const normalized = stripBom(rawContent).replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return {
      validItems: [],
      errors: [{ index: 1, message: 'Nội dung văn bản trống.' }],
    };
  }

  const blocks = normalized
    .split(/\n[ \t]*\n+/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);

  const validItems: CreateQuestionInput[] = [];
  const errors: BulkImportError[] = [];

  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i] ?? '';
    const blockIndex = i + 1;
    const lines = block
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    const meta = extractBlockMetadata(lines);
    const firstLine = meta.contentLines[0] ?? '';

    if (!firstLine) {
      errors.push({
        index: blockIndex,
        message: 'Khối câu hỏi không có nội dung.',
      });
      continue;
    }

    let extracted: { candidate?: Record<string, unknown>; error?: string };

    if (/^\[(?:đ\/s|d\/s|đúng\/sai|dung\/sai|tf|true_false)\]/i.test(firstLine)) {
      extracted = parseTrueFalseTextBlock(meta);
    } else if (/^\[(?:điền\s*từ|dien\s*tu|fill|fill_blank)\]/i.test(firstLine)) {
      extracted = parseFillBlankTextBlock(meta);
    } else if (/^\[(?:thẻ|the|flashcard|card)\]/i.test(firstLine)) {
      extracted = parseFlashcardTextBlock(meta);
    } else {
      extracted = parseMcqTextBlock(meta);
    }

    if (extracted.error || !extracted.candidate) {
      errors.push({
        index: blockIndex,
        message: extracted.error ?? 'Không thể phân tích khối câu hỏi.',
      });
      continue;
    }

    const parsed = createQuestionSchema.safeParse(extracted.candidate);
    if (parsed.success) {
      validItems.push(parsed.data);
    } else {
      errors.push({
        index: blockIndex,
        message: formatZodIssues(parsed.error.issues),
      });
    }
  }

  return { validItems, errors };
}

/**
 * Pure bulk question parser supporting JSON, RFC-4180 CSV, and Vietnamese quick-paste text.
 * Collects per-item errors with 1-based indices without aborting valid rows.
 */
export function parseBulkQuestions(
  format: BulkImportFormat,
  rawContent: string
): BulkImportPreviewResult {
  switch (format) {
    case 'json':
      return parseJsonBulk(rawContent);
    case 'csv':
      return parseCsvBulk(rawContent);
    case 'text':
      return parseTextBulk(rawContent);
  }
}

export function formatQuestionsToJson(items: QuestionBankItem[]): string {
  const portable = items.map((item) => {
    const base = {
      itemType: item.itemType,
      topic: item.topic,
      difficulty: item.difficulty,
      tags: item.tags,
      prompt: item.prompt,
      publicPayload: item.publicPayload,
      answerPayload: item.answerPayload,
    };

    if (item.itemType === 'mcq' || item.itemType === 'fill_blank') {
      return {
        ...base,
        explanation: item.explanation,
      };
    }

    return base;
  });

  return JSON.stringify(portable, null, 2);
}

function escapeCsvCell(value: string): string {
  if (
    value.includes(',') ||
    value.includes('"') ||
    value.includes('\n') ||
    value.includes('\r')
  ) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatFillBlankAnswerForCsv(blanks: FillBlankAnswerRule[]): string {
  return blanks
    .map((blank) => {
      const hasNonDefaultFlags = blank.caseSensitive || blank.ignoreDiacritics;
      const flagsSuffix = hasNonDefaultFlags
        ? `[cs=${blank.caseSensitive ? 1 : 0},id=${blank.ignoreDiacritics ? 1 : 0}]`
        : '';
      return `${blank.id}${flagsSuffix}:${blank.accepted.join('|')}`;
    })
    .join(';');
}

function formatFillBlankHintsForCsv(blanks: FillBlankPublicBlank[]): string {
  return blanks
    .filter((blank) => blank.hint && blank.hint.trim().length > 0)
    .map((blank) => `${blank.id}:${blank.hint?.trim() ?? ''}`)
    .join(';');
}

export function formatQuestionsToCsv(items: QuestionBankItem[]): string {
  const lines: string[] = [CSV_EXPORT_HEADERS.join(',')];

  for (const item of items) {
    const tagsCell = item.tags.join(';');
    let promptCell = item.prompt;
    let optA = '';
    let optB = '';
    let optC = '';
    let optD = '';
    let correctAnswer = '';
    let explanation = '';
    let hint = '';
    let example = '';

    switch (item.itemType) {
      case 'mcq': {
        optA = item.publicPayload.options[0];
        optB = item.publicPayload.options[1];
        optC = item.publicPayload.options[2];
        optD = item.publicPayload.options[3];
        correctAnswer = MCQ_LETTERS[item.answerPayload.correctIndex];
        explanation = item.explanation ?? '';
        break;
      }
      case 'true_false': {
        correctAnswer = item.answerPayload.correctValue ? 'true' : 'false';
        explanation = '';
        break;
      }
      case 'fill_blank': {
        promptCell = item.publicPayload.template;
        correctAnswer = formatFillBlankAnswerForCsv(item.answerPayload.blanks);
        hint = formatFillBlankHintsForCsv(item.publicPayload.blanks);
        explanation = item.explanation ?? '';
        break;
      }
      case 'flashcard': {
        promptCell = item.publicPayload.front;
        correctAnswer = item.answerPayload.back;
        hint = item.publicPayload.hint ?? '';
        example = item.answerPayload.example ?? '';
        explanation = '';
        break;
      }
    }

    const row = [
      item.itemType,
      item.topic,
      item.difficulty,
      tagsCell,
      promptCell,
      optA,
      optB,
      optC,
      optD,
      correctAnswer,
      explanation,
      hint,
      example,
    ];

    lines.push(row.map(escapeCsvCell).join(','));
  }

  return lines.join('\r\n');
}
