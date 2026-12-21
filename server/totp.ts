// Pure RFC 6238 / RFC 4226 TOTP Two-Factor Authentication & Single-Use Backup Codes
// Zero external dependencies — compiles cleanly with native Bun 1.5.0 AOT (`bun compile`).

import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const BACKUP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Unambiguous (no 0/O/1/I)
const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;
const DEFAULT_ISSUER = 'Open OldRune';

export function base32Encode(buf: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 0x1f];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 0x1f];
  }
  return out;
}

export function base32Decode(raw: string): Uint8Array {
  const cleaned = raw.toUpperCase().replace(/[\s=-]+/g, '');
  const bytes: number[] = [];
  let bits = 0;
  let value = 0;
  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) {
      throw new Error('Invalid Base32 character in TOTP secret');
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(bytes);
}

/**
 * Generates a cryptographically secure 20-byte (160-bit) RFC 6238 Base32 secret (32 chars).
 */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

/**
 * Generates a 6-digit RFC 6238 HMAC-SHA1 TOTP code for the given counter step.
 */
export function generateTotpForStep(secretBase32: string, step: number): string {
  const key = base32Decode(secretBase32);
  const msg = Buffer.alloc(8);
  const hi = Math.floor(step / 0x100000000);
  const lo = step >>> 0;
  msg.writeUInt32BE(hi, 0);
  msg.writeUInt32BE(lo, 4);

  const digest = createHmac('sha1', key).update(msg).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binCode =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);

  const otp = binCode % 10 ** TOTP_DIGITS;
  return String(otp).padStart(TOTP_DIGITS, '0');
}

export function generateTotpCode(secretBase32: string, nowMs = Date.now()): string {
  const step = Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);
  return generateTotpForStep(secretBase32, step);
}

function safeEqualStrings(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/**
 * Verifies a 6-digit TOTP code with +/-1 period (30s) clock skew tolerance.
 * Returns the matched step number if valid, or null if invalid.
 */
export function verifyTotpCode(
  secretBase32: string,
  rawCode: string,
  window = 1,
  nowMs = Date.now()
): number | null {
  const code = rawCode.replace(/[\s-]+/g, '').trim();
  if (!/^\d{6}$/.test(code)) return null;

  const currentStep = Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);
  let matchedStep: number | null = null;
  for (let delta = -window; delta <= window; delta++) {
    const step = currentStep + delta;
    if (step < 0) continue;
    const expected = generateTotpForStep(secretBase32, step);
    if (safeEqualStrings(code, expected)) {
      matchedStep = step;
    }
  }
  return matchedStep;
}

export function buildOtpAuthUri(
  username: string,
  secretBase32: string,
  issuer = DEFAULT_ISSUER
): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(username)}`;
  return `otpauth://totp/${label}?secret=${encodeURIComponent(secretBase32)}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_STEP_SECONDS}`;
}

export function normalizeBackupCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function hashBackupCode(raw: string): string {
  const norm = normalizeBackupCode(raw);
  return createHash('sha256').update(`oldrune:2fa:backup:${norm}`).digest('hex');
}

/**
 * Generates `count` (default 8) human-readable single-use recovery codes (`XXXX-XXXX`)
 * alongside their SHA-256 hashes for safe SQLite storage.
 */
export function generateBackupCodes(count = 8): { plain: string[]; hashes: string[] } {
  const plain: string[] = [];
  const hashes: string[] = [];
  const alphabetLen = BACKUP_ALPHABET.length; // 32 (exact power of 2 -> zero modulo bias!)

  for (let i = 0; i < count; i++) {
    const bytes = randomBytes(8);
    let chars = '';
    for (let j = 0; j < 8; j++) {
      chars += BACKUP_ALPHABET[bytes[j] & (alphabetLen - 1)];
    }
    const formatted = `${chars.slice(0, 4)}-${chars.slice(4, 8)}`;
    plain.push(formatted);
    hashes.push(hashBackupCode(formatted));
  }
  return { plain, hashes };
}

/**
 * Checks whether `rawCode` matches one of the stored backup code hashes.
 * If matched, returns `{ matched: true, remainingHashes }` with the used code removed.
 */
export function consumeBackupCode(
  storedHashes: readonly string[],
  rawCode: string
): { matched: boolean; remainingHashes: string[] } {
  const norm = normalizeBackupCode(rawCode);
  if (norm.length !== 8) {
    return { matched: false, remainingHashes: [...storedHashes] };
  }
  const candidate = hashBackupCode(norm);
  let matchedIdx = -1;
  for (let i = 0; i < storedHashes.length; i++) {
    if (safeEqualStrings(storedHashes[i], candidate)) {
      matchedIdx = i;
    }
  }
  if (matchedIdx === -1) {
    return { matched: false, remainingHashes: [...storedHashes] };
  }
  const remainingHashes = storedHashes.filter((_, idx) => idx !== matchedIdx);
  return { matched: true, remainingHashes };
}
