/**
 * Integer Paise Arithmetic Utility for Apna Khata
 * Eliminates IEEE-754 floating-point drift across millions of ledger entries.
 * 1 Rupee = 100 Paise (stored as exact safe integers up to Number.MAX_SAFE_INTEGER).
 */

export function toPaise(rupees: number | string | undefined | null): number {
  if (rupees === undefined || rupees === null || rupees === '') return 0;
  const num = Number(rupees);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromPaise(paise: number | undefined | null): number {
  if (paise === undefined || paise === null) return 0;
  const val = Number(paise);
  if (!Number.isFinite(val)) return 0;
  return Math.round(val) / 100;
}

export function addPaise(...values: (number | undefined | null)[]): number {
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    const v = Number(values[i]);
    if (Number.isFinite(v)) {
      sum += Math.round(v);
    }
  }
  return sum;
}

export function subtractPaise(a: number | undefined | null, b: number | undefined | null): number {
  const numA = Number(a);
  const numB = Number(b);
  const safeA = Number.isFinite(numA) ? Math.round(numA) : 0;
  const safeB = Number.isFinite(numB) ? Math.round(numB) : 0;
  return safeA - safeB;
}

export function multiplyPaise(paise: number | undefined | null, multiplier: number | undefined | null): number {
  const p = Number(paise);
  const m = Number(multiplier);
  if (!Number.isFinite(p) || !Number.isFinite(m)) return 0;
  return Math.round(Math.round(p) * m);
}
