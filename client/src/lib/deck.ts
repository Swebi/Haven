/** A new line every 2.8s (the sync screen's jokes and the landing's rotating line). */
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
 * QuipDeck (quips.ts) and the landing's rotating line share this rule.
 */
export function noRepeat(dealt: string[], last: string | null): string[] {
  if (dealt[0] === last && dealt.length > 1) dealt.push(dealt.shift() as string);
  return dealt;
}

/**
 * A plain deck of fixed lines (the landing's rotating line). With `opening`, the first line is
 * fixed (the prerendered page and the live one then agree), and shuffled passes follow.
 */
export class LineDeck {
  private queue: string[];
  private last: string | null = null;

  constructor(
    private readonly lines: readonly string[],
    opening?: string,
  ) {
    this.queue = opening === undefined ? [] : [opening];
  }

  next(): string {
    if (this.queue.length === 0) this.queue = noRepeat(shuffle(this.lines), this.last);
    const line = this.queue.shift() ?? this.lines[0] ?? '';
    this.last = line;
    return line;
  }
}
