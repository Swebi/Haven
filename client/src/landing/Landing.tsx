import { clsx } from 'clsx';
import { useEffect, useState, type MouseEvent } from 'react';
import { AppLink } from '@/components/AppLink';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Wordmark } from '@/components/Wordmark';
import { ArrowRight } from '@/components/icons/lucide';
import { buttonVariants } from '@/components/ui/button-variants';
import { useAuth } from '@/context/auth-context';
import { useNavigateTo } from '@/context/navigation-context';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { demoEnabled, staticDemo } from '@/lib/demo';
import { SCENE } from '@/lib/motion';
import { loadApp } from '@/appChunk';
import { COPY } from './copy';
import { entranceElapsed, scene } from './scene';
import { SortingRoom } from './SortingRoom';
import './landing.css';

/** The trust line's claims; on phones it wraps only after a separator. */
const TRUST = COPY.trust.split(' · ');
const TRUST_SEP = `${String.fromCharCode(160)}· `;

/** The entrance plays once per page load: coming back to `/` (history) shows the final state. */
let entrancePlayed = false;

/**
 * Haven's landing, "fig 1: the sorting room": one viewport drawn like a technical plate (see
 * CLAUDE.md, "Landing page"). Painted straight from the entry chunk (prerendered into
 * index.html on build), before the router or any app code. It makes no API calls until
 * a visitor chooses "view demo".
 */
export function Landing() {
  const reduced = useReducedMotion();
  const { status, enterDemo } = useAuth();
  const enter = useNavigateTo();
  const authed = status === 'authenticated';
  const showDemo = demoEnabled && !authed;
  // A build with no API has no accounts: "view demo" is the way in, so it takes the primary slot.
  const demoOnly = staticDemo && !authed;
  const [busy, setBusy] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [play] = useState(() => !entrancePlayed && !reduced);
  // How far the prerendered shell's entrance already got: the machine's timers start there.
  const [elapsed] = useState(() => (play ? entranceElapsed() : 0));
  useEffect(() => {
    entrancePlayed = true;
  }, []);

  function onDemo(e: MouseEvent<HTMLAnchorElement>) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setDemoError(null);
    void enterDemo()
      .then(() => {
        enter('/');
      })
      .catch((err: unknown) => {
        setBusy(false);
        setDemoError(err instanceof Error ? err.message : 'the demo did not open.');
      });
  }

  return (
    <div className="landing" data-entrance={play ? '' : undefined}>
      <div className="plate">
        <Frame />

        <header className="plate-nav">
          <div className="landing-enter" style={scene(SCENE.wordmark.at, SCENE.wordmark.ms)}>
            <Wordmark />
          </div>
          <div
            className="plate-actions landing-enter"
            style={scene(SCENE.navControls.at, SCENE.navControls.ms)}
          >
            <ThemeToggle />
            {!authed && !demoOnly && (
              <AppLink
                to="/login"
                className={pill('outline', 'sm')}
                onPointerEnter={warmApp}
                onFocus={warmApp}
              >
                {COPY.cta.login}
              </AppLink>
            )}
          </div>
        </header>

        <main className="plate-main">
          <section className="plate-copy" aria-labelledby="landing-headline">
            <p
              className="plate-eyebrow label-plain landing-enter"
              style={scene(SCENE.eyebrow.at, SCENE.eyebrow.ms)}
            >
              {COPY.eyebrow}
            </p>
            <Headline />
            <p
              className="plate-subline landing-enter text-muted-foreground"
              style={scene(SCENE.subline.at, SCENE.subline.ms)}
            >
              {COPY.subline}
            </p>
            <div className="plate-cta">
              {demoOnly ? (
                <a
                  href="/demo"
                  className={clsx(pill('default', 'lg', 'group/cta'), 'landing-enter')}
                  style={scene(SCENE.cta.at, SCENE.cta.ms)}
                  onPointerEnter={warmApp}
                  onFocus={warmApp}
                  onPointerDown={warmApp}
                  onClick={onDemo}
                  aria-busy={busy || undefined}
                >
                  {busy ? 'opening…' : COPY.cta.demo}
                  <ArrowRight aria-hidden="true" className="cta-arrow size-3.5" strokeWidth={1.5} />
                </a>
              ) : (
                <AppLink
                  to={authed ? '/' : '/register'}
                  className={clsx(pill('default', 'lg', 'group/cta'), 'landing-enter')}
                  style={scene(SCENE.cta.at, SCENE.cta.ms)}
                  onPointerEnter={warmApp}
                  onFocus={warmApp}
                >
                  {authed ? COPY.cta.signedIn : COPY.cta.primary}
                  <ArrowRight aria-hidden="true" className="cta-arrow size-3.5" strokeWidth={1.5} />
                </AppLink>
              )}
              {showDemo && !demoOnly && (
                <a
                  href="/demo"
                  className={clsx(pill('outline', 'lg'), 'landing-enter')}
                  style={scene(SCENE.ctaDemo.at, SCENE.ctaDemo.ms)}
                  onPointerEnter={warmApp}
                  onFocus={warmApp}
                  onPointerDown={warmApp}
                  onClick={onDemo}
                  aria-busy={busy || undefined}
                >
                  {busy ? 'opening…' : COPY.cta.demo}
                </a>
              )}
              {demoError && (
                <p className="text-muted-foreground basis-full font-mono text-xs">{demoError}</p>
              )}
            </div>
          </section>

          <figure className="plate-figure">
            <SortingRoom play={play} elapsed={elapsed} />
          </figure>
        </main>

        <footer className="plate-footer text-muted-foreground font-mono lowercase">
          <p className="plate-footer-line">
            {TRUST.map((part, i) => (
              <span key={part}>
                {i > 0 && TRUST_SEP}
                <span className="whitespace-nowrap">{part}</span>
              </span>
            ))}
          </p>
          <p className="plate-footer-legal">{COPY.legal}</p>
        </footer>
      </div>
    </div>
  );
}

/**
 * The plate's furniture: a dashed hairline frame, identical on all four sides, that draws out
 * from its corners, and a small sage square on each corner. Nothing else on any edge.
 * Decorative only.
 */
function Frame() {
  const edge = (side: string) => (
    <span
      className={`frame-edge frame-${side}`}
      style={scene(SCENE.frame.at, SCENE.frame.ms)}
      aria-hidden="true"
    />
  );
  const corner = (side: string) => (
    <span
      className={`frame-corner frame-corner-${side}`}
      style={scene(SCENE.corners.at, SCENE.corners.ms)}
      aria-hidden="true"
    />
  );
  return (
    <>
      {edge('top')}
      {edge('right')}
      {edge('bottom')}
      {edge('left')}
      {corner('tl')}
      {corner('tr')}
      {corner('br')}
      {corner('bl')}
    </>
  );
}

/**
 * "The home for all your transactions": no full stop, "home" in the accent, exactly three lines
 * from 640px (COPY.headlineLines), free to wrap below. Every word rises inside its own mask, line
 * by line, so the reveal works on any wrap. The visible words are hidden from assistive tech,
 * which reads the heading's label instead.
 */
function Headline() {
  return (
    <h1 id="landing-headline" className="landing-headline" aria-label={COPY.headline}>
      {HEADLINE.map((line, l) => (
        <span key={l} className="landing-line" aria-hidden="true">
          {l > 0 && ' '}
          {line.map(({ word, i }, w) => (
            <span key={i}>
              {w > 0 && ' '}
              <span className="landing-mask">
                <span
                  className={
                    word === COPY.headlineAccent ? 'landing-word text-brand' : 'landing-word'
                  }
                  style={scene(
                    SCENE.headline.at + i * SCENE.headline.wordStagger,
                    SCENE.headline.ms,
                  )}
                >
                  {word}
                </span>
              </span>
            </span>
          ))}
        </span>
      ))}
    </h1>
  );
}

/** The headline's lines as words, each with its place in the whole (for the stagger). */
const HEADLINE = (() => {
  let i = 0;
  return COPY.headlineLines.map((line) => line.split(' ').map((word) => ({ word, i: i++ })));
})();

/** The Button's classes on real links (no class merging, so no tailwind-merge in the entry). */
function pill(variant: 'default' | 'outline', size: 'sm' | 'lg', extra = '') {
  return clsx(buttonVariants({ variant, size }), extra);
}

/** Warms the app chunk on intent, so "log in" and "get started" open without a wait. */
function warmApp() {
  void loadApp();
}
