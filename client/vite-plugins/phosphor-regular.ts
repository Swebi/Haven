import type { Plugin } from 'vite';

/**
 * Haven draws every Phosphor icon in the `regular` weight (CategoryIcon passes it, and nothing
 * sets another weight or an IconContext). Each icon module still ships all six weights, a
 * `new Map([["bold", …], ["duotone", …], …])`, which made Phosphor 654 KB of the first bundle.
 * This keeps only the `regular` entry of each weight map: the regular icons render exactly as
 * before (checked by rendering all of them, see docs/performance), the other weights are gone.
 * It runs on the build and on the dev server's dependency pre-bundle.
 */
const DEFS = /@phosphor-icons[\\/]react[\\/]dist[\\/]defs[\\/][^\\/]+\.es\.js$/;
const ENTRY = /^ {2}\[\n {4}"(bold|duotone|fill|light|regular|thin)",/gm;

export function keepRegularWeight(code: string): string | null {
  const entries = [...code.matchAll(ENTRY)];
  const regular = entries.findIndex((m) => m[1] === 'regular');
  if (entries.length < 2 || regular === -1) return null;
  const close = code.indexOf('\n]);', entries.at(-1)?.index ?? 0);
  if (close === -1) return null;
  const start = entries[0]?.index ?? 0;
  const from = entries[regular]?.index ?? 0;
  const to = entries[regular + 1]?.index ?? close;
  const entry = code.slice(from, to).replace(/,\s*$/, '');
  return `${code.slice(0, start)}${entry}${code.slice(close)}`;
}

function transform(code: string, id: string) {
  if (!DEFS.test(id)) return null;
  const out = keepRegularWeight(code);
  if (out === null) throw new Error(`phosphor-regular: unexpected icon module ${id}`);
  return { code: out, map: null };
}

/** For `plugins` (the build and dev transforms). */
export function phosphorRegular(): Plugin {
  return { name: 'haven:phosphor-regular', enforce: 'pre', transform };
}

/** For `optimizeDeps.rolldownOptions.plugins` (the dev server's dependency pre-bundle). */
export const phosphorRegularDeps = { name: 'haven:phosphor-regular-deps', transform };
