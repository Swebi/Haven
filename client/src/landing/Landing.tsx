import { useEffect, useState, type CSSProperties } from 'react';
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
import { Stage } from './Stage';
import './landing.css';

/** The entrance plays once per page load: coming back to `/` (history) shows the final state. */
let entrancePlayed = false;

/**
 * Haven's landing: one viewport, no scroll (see CLAUDE.md, "Landing page"). It is painted
 * straight from the entry chunk, before the router or any app code, and makes no API calls.
 */
export function Landing() {
  const reduced = useReducedMotion();
  const [play] = useState(() => !entrancePlayed && !reduced);
  // How far the prerendered shell's entrance already got: the stage's timers start from there.
  const [elapsed] = useState(() => (play ? entranceElapsed() : 0));
  useEffect(() => {
    entrancePlayed = true;
  }, []);

  return (
    <div className="landing" data-entrance={play ? '' : undefined}>
      <header
        className="landing-nav landing-enter mx-auto flex w-full max-w-[110rem] items-center gap-4 px-4 py-4 sm:px-8 sm:py-5"
        style={scene(SCENE.nav.at, SCENE.nav.ms)}
      >
        <Wordmark />
        <div className="ml-auto flex items-center gap-1.5">
          <ThemeToggle />
          <div className="hidden items-center gap-1.5 sm:flex">
            <Ctas />
          </div>
        </div>
      </header>

      <main className="landing-main mx-auto w-full max-w-[110rem] px-4 sm:px-8">
        <section className="landing-copy" aria-labelledby="landing-headline">
          <p
            className="label-mono landing-eyebrow landing-enter mb-4 sm:mb-6"
            style={scene(SCENE.nav.at, SCENE.nav.ms)}
          >
            {COPY.eyebrow}
          </p>
          <Headline />
          <p
            className="landing-subline landing-enter text-muted-foreground mt-4 sm:mt-7"
            style={scene(SCENE.subline.at, SCENE.subline.ms)}
          >
            {COPY.subline}
          </p>
          <div className="landing-copy-ctas mt-5 flex gap-2 sm:hidden">
            <Ctas />
          </div>
        </section>
        <Stage play={play} elapsed={elapsed} />
      </main>

      <footer className="landing-footer border-hairline border-t">
        <div className="text-muted-foreground mx-auto flex w-full max-w-[110rem] items-baseline justify-between gap-6 px-4 py-3 font-mono text-[11px] leading-snug lowercase sm:px-8">
          <p className="landing-footer-line">{COPY.trust}</p>
          <p className="hidden shrink-0 sm:block">{COPY.legal}</p>
        </div>
      </footer>
    </div>
  );
}

/**
 * "Know where / it went." Each line is a mask; its words slide up into it, one after another.
 * Only "it went." takes the accent. The visible words are hidden from assistive tech, which
 * reads the heading's label as one sentence.
 */
function Headline() {
  let index = 0;
  return (
    <h1 id="landing-headline" className="landing-headline" aria-label="Know where it went.">
      {COPY.headline.map((line, l) => (
        <span
          key={l}
          aria-hidden="true"
          className={l === 1 ? 'landing-line text-brand' : 'landing-line'}
        >
          {line.map((word, w) => {
            const at = SCENE.headline.at + index++ * SCENE.headline.wordStagger;
            return (
              <span key={w}>
                {w > 0 && ' '}
                <span className="landing-word" style={scene(at, SCENE.headline.ms)}>
                  {word}
                </span>
              </span>
            );
          })}
        </span>
      ))}
    </h1>
  );
}

/** Warms the app chunk on intent, so "log in" and "get started" open without a wait. */
function warmApp() {
  void loadApp();
}

/**
 * The call-to-action pair, once per screen: in the nav from 640px, under the subline below
 * that (each slot is display:none at the other size, so the pair is read and tabbed once).
 * A known session gets "open haven" instead.
 */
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
        className={pill('outline', 'landing-cta')}
        style={ctaScene(0)}
        onPointerEnter={warmApp}
        onFocus={warmApp}
      >
        {COPY.cta.secondary}
      </AppLink>
      <AppLink
        to="/register"
        className={pill('default', 'landing-cta group/cta')}
        style={ctaScene(1)}
        onPointerEnter={warmApp}
        onFocus={warmApp}
      >
        {COPY.cta.primary}
        <ArrowRight aria-hidden="true" className="cta-arrow size-3.5" strokeWidth={1.5} />
      </AppLink>
    </>
  );
}

function ctaScene(i: number): CSSProperties {
  return scene(SCENE.ctas.at + i * SCENE.ctas.stagger, SCENE.ctas.ms);
}
