import { useEffect, useState } from 'react';
import { LINE_INTERVAL_MS, LineDeck } from '@/lib/deck';
import { COPY } from './copy';

/** The outgoing line's crossfade (landing.css `.line-out`); it unmounts after this. */
const SWAP_MS = 250;

interface Item {
  text: string;
  id: number;
  out: boolean;
}

/**
 * The sync screen's voice under the demo: a new generic line every 2.8s, never the same twice
 * in a row (LineDeck, the sync jokes' rule), crossfading with a 6px rise. `override` replaces
 * it for a moment (the demo's feedback) and pauses the rotation; so does `running` being false
 * (tab hidden, stage off screen). Decorative, so hidden from assistive tech: the demo announces
 * what matters in its own live region.
 */
export function RotatingLine({ override, running }: { override: string | null; running: boolean }) {
  const [deck] = useState(() => new LineDeck(COPY.rotating, COPY.rotating[0]));
  const [line, setLine] = useState(() => deck.next());
  const shown = override ?? line;

  useEffect(() => {
    if (!running || override !== null) return;
    const id = setInterval(() => {
      setLine(deck.next());
    }, LINE_INTERVAL_MS);
    return () => {
      clearInterval(id);
    };
  }, [running, override, deck]);

  // The line on screen and, for one crossfade, the one leaving.
  const [items, setItems] = useState<Item[]>([{ text: shown, id: 0, out: false }]);
  const last = items[items.length - 1];
  if (last && last.text !== shown) {
    setItems([
      { ...last, out: true },
      { text: shown, id: last.id + 1, out: false },
    ]);
  }
  useEffect(() => {
    if (!items.some((i) => i.out)) return;
    const id = setTimeout(() => {
      setItems((all) => all.filter((i) => !i.out));
    }, SWAP_MS);
    return () => {
      clearTimeout(id);
    };
  }, [items]);

  return (
    <p aria-hidden="true" className="landing-rotating text-muted-foreground font-mono">
      {items.map((item) => (
        <span key={item.id} className={item.out ? 'line-out' : item.id > 0 ? 'line-in' : ''}>
          {item.text}
        </span>
      ))}
    </p>
  );
}
