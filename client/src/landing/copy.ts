// Every string on the landing, final. Change copy here and nowhere else. Case follows meaning
// (CLAUDE.md): lowercase for labels, controls and the system voice; proper case for names and
// the headline. No other copy belongs on the page.

export const COPY = {
  eyebrow: 'personal expense tracker',
  /** Two lines. Only the second ("it went.") is drawn in the accent. */
  headline: [
    ['Know', 'where'],
    ['it', 'went.'],
  ] as const,
  subline:
    'Haven reads your bank alert emails, sorts every payment, and remembers how you tag each vendor.',
  cta: { primary: 'get started', secondary: 'log in', signedIn: 'open haven' },
  demoHint: 'try it: tag one',
  reset: 'reset',
  /** Shown for about 3s in place of the rotating line after a tag spreads to other rows. */
  taggedEverywhere: 'tagged once. tagged everywhere.',
  /** The rotating line under the demo: the sync screen's voice, generic lines only. */
  rotating: [
    'reading your emails. judging gently.',
    "another coffee. of course there's another coffee.",
    'counting the small payments. they add up, you know.',
    'i see another pair of sneakers in there.',
    'doing math. regretting nothing.',
    'asking your bank nicely.',
    'sorting upi refs. fun is relative.',
    'almost done. the suspense is mostly mine.',
  ],
  /**
   * The footer: the ONE place for trust claims, and each must stay literally true (the Gmail
   * scope is gmail.readonly, only the last 4 digits of an account or card are ever stored, and
   * disconnecting revokes the token at Google). Add no other claims.
   */
  trust: 'read-only gmail · last 4 digits only · disconnect anytime',
  legal: '© 2026 haven · not affiliated with any bank',
} as const;

/** The document head (index.html carries the same strings for the first paint). */
export const META = {
  title: 'Haven: know where it went',
} as const;
