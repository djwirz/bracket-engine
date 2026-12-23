/** Small guards for input that may not match its types. The engine never throws on it. */

export function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null;
}

export function asList(x: unknown): readonly unknown[] {
  return Array.isArray(x) ? (x as unknown[]) : [];
}

export function positiveInt(x: unknown): number | null {
  return typeof x === 'number' && Number.isInteger(x) && x >= 1 ? x : null;
}

export function finiteNumber(x: unknown): number | null {
  return typeof x === 'number' && Number.isFinite(x) ? x : null;
}
