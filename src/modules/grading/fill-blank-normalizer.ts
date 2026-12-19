import type { FillBlankAnswerRule, NormalizeFillBlankOptions } from './types';

type ToneIndex = 0 | 1 | 2 | 3 | 4; // grave, acute, hook, tilde, dot-below
type PlainVowel = 'a' | 'e' | 'o' | 'u' | 'y';

const TONED_VOWELS: Record<
  PlainVowel,
  { lower: readonly [string, string, string, string, string]; upper: readonly [string, string, string, string, string] }
> = {
  a: {
    lower: ['à', 'á', 'ả', 'ã', 'ạ'],
    upper: ['À', 'Á', 'Ả', 'Ã', 'Ạ'],
  },
  e: {
    lower: ['è', 'é', 'ẻ', 'ẽ', 'ẹ'],
    upper: ['È', 'É', 'Ẻ', 'Ẽ', 'Ẹ'],
  },
  o: {
    lower: ['ò', 'ó', 'ỏ', 'õ', 'ọ'],
    upper: ['Ò', 'Ó', 'Ỏ', 'Õ', 'Ọ'],
  },
  u: {
    lower: ['ù', 'ú', 'ủ', 'ũ', 'ụ'],
    upper: ['Ù', 'Ú', 'Ủ', 'Ũ', 'Ụ'],
  },
  y: {
    lower: ['ỳ', 'ý', 'ỷ', 'ỹ', 'ỵ'],
    upper: ['Ỳ', 'Ý', 'Ỷ', 'Ỹ', 'Ỵ'],
  },
};

interface TonedCharInfo {
  base: PlainVowel;
  tone: ToneIndex;
  isUpper: boolean;
}

const TONED_CHAR_LOOKUP = new Map<string, TonedCharInfo>();

for (const base of Object.keys(TONED_VOWELS) as PlainVowel[]) {
  const entry = TONED_VOWELS[base];
  for (let i = 0; i < 5; i++) {
    const tone = i as ToneIndex;
    const lowerChar = entry.lower[tone];
    const upperChar = entry.upper[tone];
    TONED_CHAR_LOOKUP.set(lowerChar, { base, tone, isUpper: false });
    TONED_CHAR_LOOKUP.set(upperChar, { base, tone, isUpper: true });
  }
}

function applyTone(base: PlainVowel, tone: ToneIndex, isUpper: boolean): string {
  const entry = TONED_VOWELS[base];
  return isUpper ? entry.upper[tone] : entry.lower[tone];
}

function isUpperAscii(ch: string): boolean {
  return ch >= 'A' && ch <= 'Z';
}

function toPlainVowelCase(base: PlainVowel, isUpper: boolean): string {
  return isUpper ? base.toUpperCase() : base;
}

function transferToneToFirst(
  firstChar: string,
  secondTonedChar: string,
  firstBase: PlainVowel
): string {
  const info = TONED_CHAR_LOOKUP.get(secondTonedChar);
  if (!info) return `${firstChar}${secondTonedChar}`;

  const newFirst = applyTone(firstBase, info.tone, isUpperAscii(firstChar));
  const newSecond = toPlainVowelCase(info.base, info.isUpper);
  return `${newFirst}${newSecond}`;
}

function transferToneToSecond(
  firstTonedChar: string,
  secondChar: string,
  secondBase: PlainVowel
): string {
  const info = TONED_CHAR_LOOKUP.get(firstTonedChar);
  if (!info) return `${firstTonedChar}${secondChar}`;

  const newFirst = toPlainVowelCase(info.base, info.isUpper);
  const newSecond = applyTone(secondBase, info.tone, isUpperAscii(secondChar));
  return `${newFirst}${newSecond}`;
}

// Qu-onset: tone always belongs on the vowel after "qu" (qùy -> quỳ, qúy -> quý, qùa -> quà, qùe -> què)
const QU_TONE_ON_U_REGEX = /([qQ])([ùúủũụÙÚỦŨỤ])([aeyAEY])/gu;

// Open syllables (not followed by any letter): canonicalize to old-style placement (hoà -> hòa, khoẻ -> khỏe, thuỷ -> thủy)
const OPEN_OA_REGEX = /([oO])([àáảãạÀÁẢÃẠ])(?![\p{L}])/gu;
const OPEN_OE_REGEX = /([oO])([èéẻẽẹÈÉẺẼẸ])(?![\p{L}])/gu;
const OPEN_UY_REGEX = /(?<![qQ])([uU])([ỳýỷỹỵỲÝỶỸỴ])(?![\p{L}])/gu;

// Closed syllables (followed by a coda letter): canonicalize to standard second-vowel placement (tóan -> toán, lóet -> loét, hùynh -> huỳnh)
const CLOSED_OA_REGEX = /([òóỏõọÒÓỎÕỌ])([aA])(?=[\p{L}])/gu;
const CLOSED_OE_REGEX = /([òóỏõọÒÓỎÕỌ])([eE])(?=[\p{L}])/gu;
const CLOSED_UY_REGEX = /(?<![qQ])([ùúủũụÙÚỦŨỤ])([yY])(?=[\p{L}])/gu;

// Strip leading/trailing punctuation (plus smart quotes and surrounding whitespace)
const EDGE_PUNCTUATION_REGEX =
  /^[.,;:!?'"()[\]…“”‘’\s]+|[.,;:!?'"()[\]…“”‘’\s]+$/g;

/**
 * Normalizes Vietnamese old-style vs new-style tone placement on diphthongs
 * (e.g., hoà <-> hòa, hoá <-> hóa, toà <-> tòa, khoẻ <-> khỏe, thuỷ <-> thủy,
 * uỳ <-> ùy, oè <-> òe, qùy <-> quỳ, qúy <-> quý) while preserving letter case.
 */
export function normalizeVietnameseTonePlacement(text: string): string {
  let result = text.normalize('NFC');

  result = result.replace(
    QU_TONE_ON_U_REGEX,
    (_match, q: string, tonedU: string, secondVowel: string) => {
      const lowerSecond = secondVowel.toLowerCase() as 'a' | 'e' | 'y';
      return `${q}${transferToneToSecond(tonedU, secondVowel, lowerSecond)}`;
    }
  );

  result = result.replace(OPEN_OA_REGEX, (_match, o: string, tonedA: string) =>
    transferToneToFirst(o, tonedA, 'o')
  );

  result = result.replace(OPEN_OE_REGEX, (_match, o: string, tonedE: string) =>
    transferToneToFirst(o, tonedE, 'o')
  );

  result = result.replace(OPEN_UY_REGEX, (_match, u: string, tonedY: string) =>
    transferToneToFirst(u, tonedY, 'u')
  );

  result = result.replace(
    CLOSED_OA_REGEX,
    (_match, tonedO: string, a: string) => transferToneToSecond(tonedO, a, 'a')
  );

  result = result.replace(
    CLOSED_OE_REGEX,
    (_match, tonedO: string, e: string) => transferToneToSecond(tonedO, e, 'e')
  );

  result = result.replace(
    CLOSED_UY_REGEX,
    (_match, tonedU: string, y: string) => transferToneToSecond(tonedU, y, 'y')
  );

  return result;
}

/**
 * Strips all Vietnamese diacritics and tone marks using Unicode NFD decomposition
 * plus explicit mapping for đ -> d and Đ -> D.
 */
export function stripVietnameseDiacritics(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

/**
 * Single Source of Truth normalizer for all `fill_blank` answer comparisons.
 * Execution order (agent.md Section 2):
 * 1. Unicode NFC normalization
 * 2. Trim outer whitespace
 * 3. Collapse internal whitespace runs to a single space
 * 4. Strip redundant leading/trailing punctuation and trim again
 * 5. Normalize Vietnamese tone placement (old-style vs new-style equivalence)
 * 6. Lowercase in 'vi-VN' locale when caseSensitive is false (default)
 * 7. Strip Vietnamese diacritics when ignoreDiacritics is true (default false)
 */
export function normalizeFillBlankAnswer(
  input: string,
  options?: NormalizeFillBlankOptions
): string {
  const caseSensitive = options?.caseSensitive ?? false;
  const ignoreDiacritics = options?.ignoreDiacritics ?? false;

  let normalized = input
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(EDGE_PUNCTUATION_REGEX, '')
    .trim();

  normalized = normalizeVietnameseTonePlacement(normalized);

  if (!caseSensitive) {
    normalized = normalized.toLocaleLowerCase('vi-VN');
  }

  if (ignoreDiacritics) {
    normalized = stripVietnameseDiacritics(normalized);
  }

  return normalized;
}

/**
 * Checks whether a student's fill-in-the-blank input matches any accepted answer
 * under the blank rule's normalization settings.
 */
export function isFillBlankMatch(
  studentInput: string,
  rule: Pick<FillBlankAnswerRule, 'accepted' | 'caseSensitive' | 'ignoreDiacritics'>
): boolean {
  const options: NormalizeFillBlankOptions = {
    caseSensitive: rule.caseSensitive,
    ignoreDiacritics: rule.ignoreDiacritics,
  };

  const normalizedInput = normalizeFillBlankAnswer(studentInput, options);
  if (normalizedInput.length === 0) {
    return false;
  }

  return rule.accepted.some((candidate) => {
    const normalizedCandidate = normalizeFillBlankAnswer(candidate, options);
    return normalizedCandidate.length > 0 && normalizedCandidate === normalizedInput;
  });
}
