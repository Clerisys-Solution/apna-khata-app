/**
 * Security & Sanitization Utilities for Apna Khata
 * Provides cryptographic ID generation, input sanitization, safe search regex escaping,
 * and SHA-256 client-side PIN hashing.
 */

/**
 * Generates an unpredictable cryptographic ID using window.crypto.randomUUID()
 * with fallbacks for environments without randomUUID support.
 */
export function generateSecureId(prefix: string = 'id'): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      const uuid = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
      return `${prefix}_${Date.now()}_${uuid}`;
    }
  } catch {
    // Fallback to getRandomValues
  }

  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(6);
      crypto.getRandomValues(bytes);
      const hex = Array.from(bytes)
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
      return `${prefix}_${Date.now()}_${hex}`;
    }
  } catch {
    // Fallback if crypto is unavailable
  }

  const timestamp = Date.now().toString(36);
  const randomPart = Math.random().toString(36).substring(2, 8);
  return `${prefix}_${timestamp}_${randomPart}`;
}

/**
 * Trims whitespace, strips dangerous script/tag characters (<, >, {, }, control codes),
 * and caps maximum string length to prevent UI freezes or PDF layout corruption.
 */
export function sanitizeText(input: string | undefined | null, maxLength = 120): string {
  if (!input) return '';
  let clean = input.trim();
  // Strip control characters, tags, script delimiters
  clean = clean.replace(/[<>{}\\\0-\x1F\x7F]/g, '');
  if (clean.length > maxLength) {
    clean = clean.slice(0, maxLength);
  }
  return clean;
}

/**
 * Escapes all regular expression metacharacters in search queries to prevent
 * ReDoS attacks or syntax errors when filtering lists.
 */
export function escapeRegex(query: string): string {
  if (!query) return '';
  return query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Computes a SHA-256 hash of a string using the Web Cryptography API.
 */
export async function computeSha256(text: string): Promise<string> {
  const enc = new TextEncoder().encode(text);
  const buffer = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(buffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Computes a SHA-256 hash of a 4-digit PIN string using the Web Cryptography API.
 * The plain PIN is never stored or transmitted.
 */
export async function hashPin(pin: string): Promise<string> {
  return computeSha256(pin.trim());
}

/**
 * Verifies if an entered PIN matches the stored SHA-256 hash.
 */
export async function verifyPin(enteredPin: string, storedHash: string): Promise<boolean> {
  if (!storedHash || !enteredPin) return false;
  const hash = await hashPin(enteredPin);
  return hash === storedHash;
}

/**
 * Generates an 8-character Master Recovery Key (format: AK-XXXX-XX)
 * using unambiguous alphanumeric characters.
 */
export function generateRecoveryKey(): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let p1 = '';
  let p2 = '';
  for (let i = 0; i < 4; i++) {
    p1 += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  for (let i = 0; i < 2; i++) {
    p2 += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `AK-${p1}-${p2}`;
}

/**
 * Verifies an entered Recovery Key against its stored SHA-256 hash.
 */
export async function verifyRecoveryKey(enteredKey: string, storedHash: string): Promise<boolean> {
  if (!enteredKey || !storedHash) return false;
  const normalized = enteredKey.trim().toUpperCase();
  const hash = await computeSha256(normalized);
  return hash === storedHash;
}

