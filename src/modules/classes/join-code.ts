import { randomInt } from 'node:crypto';

/**
 * Unambiguous uppercase alphanumeric alphabet for 6-char class join codes.
 * Strictly excludes visually confusing characters: 0, O, 1, I, L.
 */
export const JOIN_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const JOIN_CODE_LENGTH = 6;

const JOIN_CODE_REGEX = new RegExp(
  `^[${JOIN_CODE_ALPHABET}]{${JOIN_CODE_LENGTH}}$`
);

/**
 * Normalizes user-entered join codes by trimming, removing whitespace, and uppercasing.
 */
export function normalizeJoinCode(input: string): string {
  return input.trim().replace(/\s+/g, '').toUpperCase();
}

/**
 * Checks whether a normalized join code has exact length 6 and only uses JOIN_CODE_ALPHABET.
 */
export function isValidJoinCodeFormat(code: string): boolean {
  return JOIN_CODE_REGEX.test(code);
}

/**
 * Cryptographically generates a 6-character uppercase join code using crypto.randomInt.
 */
export function generateJoinCode(): string {
  let code = '';
  for (let i = 0; i < JOIN_CODE_LENGTH; i += 1) {
    const index = randomInt(0, JOIN_CODE_ALPHABET.length);
    code += JOIN_CODE_ALPHABET.charAt(index);
  }
  return code;
}
