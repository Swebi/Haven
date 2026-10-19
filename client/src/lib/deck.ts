/** A new line every 2.8s (the sync screen's jokes). */
export const LINE_INTERVAL_MS = 2800;

/** Fisher-Yates: a shuffled copy. */
export function shuffle<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/**
 * Deals lines in a shuffled order, a fresh shuffle each pass, never the same line twice in a
 * row (a new pass never opens with the line that closed the last one). The sync screen's
 * QuipDeck (quips.ts) uses this rule.
 */
export function noRepeat(dealt: string[], last: string | null): string[] {
  if (dealt[0] === last && dealt.length > 1) dealt.push(dealt.shift() as string);
  return dealt;
}
