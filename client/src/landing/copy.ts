// Every string on the landing, final. Change copy here and nowhere else. Case follows meaning
// (CLAUDE.md): lowercase for labels, controls and the system voice; proper case for names and
// the headline. No other copy belongs on the page.

export const COPY = {
  meta: {
    fig: 'fig 1 · the sorting room',
    center: 'personal expense tracker',
    page: '01 / 01',
  },
  /** One sentence, no full stop. Desktop breaks after "all"; only "home" takes the accent. */
  headline: 'The home for all your transactions',
  headlineBreakAfter: 'all',
  headlineAccent: 'home',
  subline:
    'Haven reads your bank alert emails, sorts every payment, and remembers how you tag each vendor.',
  cta: { primary: 'get started', secondary: 'log in', signedIn: 'open haven' },
  /** The caption under the stage: the demo's live instruction and its result. */
  caption: {
    start: 'click an envelope, then a tray',
    pick: 'now pick a tray',
    sorted: 'sorted.',
    followed: (n: number) => `tagged once. ${String(n)} more followed.`,
    done: "everything sorted. that's the idea.",
  },
  counter: 'sorted',
  reset: 'reset',
  /** Labels in the drawing. */
  inbox: 'inbox',
  gate: 'haven',
  /**
   * The footer: the ONE place for trust claims, and each must stay literally true (the Gmail
   * scope is gmail.readonly, only the last 4 digits of an account or card are ever stored, and
   * disconnecting revokes the token at Google). Add no other claims.
   */
  trust: 'read-only gmail · last 4 digits only · disconnect anytime',
  legal: '© 2026 haven · not affiliated with any bank',
} as const;
