// Every string on the landing, final. Change copy here and nowhere else. Case follows meaning
// (CLAUDE.md): lowercase for labels, controls and the system voice; proper case for names and
// the headline. No other copy belongs on the page.

export const COPY = {
  meta: { fig: 'fig 1 · the sorting room', page: '01 / 01' },
  /** The small mono line over the headline. */
  eyebrow: 'personal expense tracker',
  /** One sentence, no full stop. Desktop breaks after "all"; only "home" takes the accent. */
  headline: 'The home for all your transactions',
  headlineBreakAfter: 'all',
  headlineAccent: 'home',
  subline:
    'Haven reads your bank alert emails, sorts every payment, and remembers how you tag each vendor.',
  cta: { primary: 'get started', secondary: 'log in', signedIn: 'open haven' },
  /** The tag that pops over an envelope as it passes under the gate. */
  tag: (vendor: string, tray: string, auto: boolean) =>
    `${vendor.toLowerCase()} · ${auto ? 'auto' : tray}`,
  /** The status line under the machine mirrors the latest event. */
  status: (vendor: string, tray: string, auto: boolean) =>
    `${vendor.toLowerCase()} → ${auto ? 'auto, same as last time' : tray}`,
  /** The status line's one example when nothing moves (reduced motion). */
  statusStill: 'brew & bite → food & drinks',
  counter: 'sorted',
  pause: 'pause',
  play: 'play',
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
  trust: 'read-only gmail · last 4 digits only · disconnect anytime',
  legal: '© 2026 haven · not affiliated with any bank',
} as const;
