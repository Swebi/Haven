// Every string on the landing, final. Change copy here and nowhere else. Case follows meaning
// (CLAUDE.md): lowercase for labels, controls and the system voice; proper case for names and
// the headline. No other copy belongs on the page.

export const COPY = {
  /** The small mono line over the headline. */
  eyebrow: 'not just another expense tracker',
  /** One sentence, no full stop. From 640px it breaks into exactly these lines; only "home"
      takes the accent. */
  headline: 'The home for all your transactions',
  headlineLines: ['The home', 'for all your', 'transactions'],
  headlineAccent: 'home',
  subline:
    'Haven reads your bank alert emails, sorts every payment, and remembers how you tag each vendor.',
  /** "get started" is the primary action. "view demo" sits beside it when the demo is on.
      "log in" is the nav's. */
  cta: { primary: 'get started', demo: 'view demo', login: 'log in', signedIn: 'open haven' },
  /** The tag that pops over an envelope as it passes under the gate. */
  tag: (vendor: string, tray: string, auto: boolean) =>
    `${vendor.toLowerCase()} · ${auto ? 'auto' : tray}`,
  /** The status line under the machine mirrors the latest event. */
  status: (vendor: string, tray: string, auto: boolean) =>
    `${vendor.toLowerCase()} → ${auto ? 'auto, same as last time' : tray}`,
  /** The status line's one example when nothing moves (reduced motion). */
  statusStill: 'brew & bite → food & drinks',
  counter: 'sorted',
  /** The figure's pause control. */
  play: 'play',
  pause: 'pause',

  /** Read by assistive tech in place of the (decorative) drawing. */
  description: 'An animation of payments being sorted into categories automatically.',
  /** Labels in the drawing. */
  inbox: 'inbox',
  gate: 'haven',
  /**
   * The footer: the ONE place for trust claims, and each must stay literally true (the Gmail
   * scope is gmail.readonly, only the last 4 digits of an account or card are ever stored, and
   * disconnecting revokes the token at Google). Add no other claims.
   */
  trust: '·open source ·read-only gmail access ',
  legal: '© 2026 haven',
} as const;
