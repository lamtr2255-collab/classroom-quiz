import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * Constant-time verification for TEACHER_INVITE_CODE.
 * Both strings are normalized (trimmed) and hashed with SHA-256 into fixed
 * 32-byte digests before `crypto.timingSafeEqual`, preventing length and
 * character-prefix timing side-channels. Empty or whitespace-only values
 * always fail.
 */
export function verifyTeacherInviteCode(input: string, expected: string): boolean {
  if (typeof input !== 'string' || typeof expected !== 'string') {
    return false;
  }

  const normalizedInput = input.trim();
  const normalizedExpected = expected.trim();

  if (normalizedInput.length === 0 || normalizedExpected.length === 0) {
    return false;
  }

  const inputDigest = createHash('sha256')
    .update(normalizedInput, 'utf8')
    .digest();
  const expectedDigest = createHash('sha256')
    .update(normalizedExpected, 'utf8')
    .digest();

  return timingSafeEqual(inputDigest, expectedDigest);
}
