import { useEffect, useState } from 'react';
import { AppLink } from '@/components/AppLink';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Wordmark } from '@/components/Wordmark';
import { ArrowRight } from '@/components/icons/lucide';
import { buttonVariants } from '@/components/ui/button-variants';
import { useAuth } from '@/context/auth-context';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { SCENE } from '@/lib/motion';
import { loadApp } from '@/appChunk';
import { COPY } from './copy';
import { entranceElapsed, scene } from './scene';
import { SortingRoom } from './SortingRoom';
import './landing.css';

/** The entrance plays once per page load: coming back to `/` (history) shows the final state. */
let entrancePlayed = false;

/**
 * Haven's landing, "fig 1: the sorting room": one viewport drawn like a technical plate (see
 * CLAUDE.md, "Landing page"). Painted straight from the entry chunk (prerendered into
 * index.html on build), before the router or any app code. It makes no API calls.
 */
export function Landing() {
  const reduced = useReducedMotion();
  const [play] = useState(() => !entrancePlayed && !reduced);
  // How far the prerendered shell's entrance already got: the machine's timers start there.
  const [elapsed] = useState(() => (play ? entranceElapsed() : 0));
  useEffect(() => {
    entrancePlayed = true;
  }, []);

  return (
    <div className="landing" data-entrance={play ? '' : undefined}>
      <div className="plate">
        <Frame />

        <header className="plate-nav landing-enter" style={scene(SCENE.nav.at, SCENE.nav.ms)}>
          <Wordmark />
          <div className="plate-actions">
            <ThemeToggle />
            <Ctas />
          </div>
        </header>

        <div
          className="plate-meta label-mono landing-enter"
          style={scene(SCENE.meta.at, SCENE.meta.ms)}
        >
          <span>{COPY.meta.fig}</span>
          <span>{COPY.meta.page}</span>
        </div>

        <SortingRoom play={play} elapsed={elapsed} />

        <section className="plate-headline" aria-labelledby="landing-headline">
          <div>
            <p
              className="plate-eyebrow label-plain landing-enter"
              style={scene(SCENE.meta.at, SCENE.meta.ms)}
            >
              {COPY.eyebrow}
            </p>
            <Headline />
          </div>
          <p
            className="plate-subline landing-enter text-muted-foreground"
            style={scene(SCENE.subline.at, SCENE.subline.ms)}
          >
            {COPY.subline}
          </p>
        </section>

        <footer className="plate-footer text-muted-foreground font-mono lowercase">
          <p className="plate-footer-line">{COPY.trust}</p>
          <p className="plate-footer-legal">{COPY.legal}</p>
        </footer>
      </div>
    </div>
  );
}

/**
 * The plate's furniture: a dashed hairline frame that draws out from its corners, a small sage
 * square on each corner, and faint ruler ticks along the top and bottom (an SVG pattern: 1px
 * every 12px, every tenth taller). Decorative only.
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
      <svg className="frame-ruler-defs" aria-hidden="true" width="0" height="0">
        <defs>
          <pattern id="plate-ticks" width="120" height="7" patternUnits="userSpaceOnUse">
            {Array.from({ length: 10 }, (_, i) => (
              <line key={i} x1={i * 12 + 0.5} x2={i * 12 + 0.5} y1="0" y2={i === 0 ? 7 : 4} />
            ))}
          </pattern>
        </defs>
      </svg>
      {(['top', 'bottom'] as const).map((side) => (
        <svg
          key={side}
          className={`frame-ruler frame-ruler-${side}`}
          style={scene(SCENE.rulers.at, SCENE.rulers.ms)}
          aria-hidden="true"
        >
          <rect width="100%" height="100%" fill="url(#plate-ticks)" />
        </svg>
      ))}
      {corner('tl')}
      {corner('tr')}
      {corner('br')}
      {corner('bl')}
    </>
  );
}

/**
 * "The home for all your transactions": no full stop, "home" in the accent, a break after
 * "all" from 640px. Every word rises inside its own mask, so the reveal works on any wrap. The
 * visible words are hidden from assistive tech, which reads the heading's label instead.
 */
function Headline() {
  const words = COPY.headline.split(' ');
  return (
    <h1 id="landing-headline" className="landing-headline" aria-label={COPY.headline}>
      {words.map((word, i) => (
        <span key={i} aria-hidden="true">
          {i > 0 && ' '}
          <span className="landing-mask">
            <span
              className={word === COPY.headlineAccent ? 'landing-word text-brand' : 'landing-word'}
              style={scene(SCENE.headline.at + i * SCENE.headline.wordStagger, SCENE.headline.ms)}
            >
              {word}
            </span>
          </span>
          {word === COPY.headlineBreakAfter && <br className="landing-break" />}
        </span>
      ))}
    </h1>
  );
}

/** Warms the app chunk on intent, so "log in" and "get started" open without a wait. */
function warmApp() {
  void loadApp();
}

/** The call-to-action pair; a known session gets "open haven" instead. */
function Ctas() {
  const { status } = useAuth();
  // The Button's classes on real links (no class merging, so no tailwind-merge in the entry).
  const pill = (variant: 'default' | 'outline', extra: string) =>
    `${buttonVariants({ variant, size: 'sm' })} ${extra}`;
  if (status === 'authenticated') {
    return (
      <AppLink to="/" className={pill('default', '')} onPointerEnter={warmApp} onFocus={warmApp}>
        {COPY.cta.signedIn}
      </AppLink>
    );
  }
  return (
    <>
      <AppLink
        to="/login"
        className={pill('outline', 'plate-pill')}
        onPointerEnter={warmApp}
        onFocus={warmApp}
      >
        {COPY.cta.secondary}
      </AppLink>
      <AppLink
        to="/register"
        className={pill('default', 'plate-pill group/cta')}
        onPointerEnter={warmApp}
        onFocus={warmApp}
      >
        {COPY.cta.primary}
        <ArrowRight aria-hidden="true" className="cta-arrow size-3.5" strokeWidth={1.5} />
      </AppLink>
    </>
  );
}
