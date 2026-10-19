import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react';

function subscribeVisibility(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange);
  return () => {
    document.removeEventListener('visibilitychange', onChange);
  };
}

/**
 * True while the element is on screen and the tab is visible. Everything that keeps moving on
 * the landing (auto-play, envelopes in flight, the reveal) runs only while it is.
 */
export function useActive(ref: RefObject<Element | null>): boolean {
  const hidden = useSyncExternalStore(
    subscribeVisibility,
    () => document.hidden,
    () => false,
  );
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry) setOnScreen(entry.isIntersecting);
    });
    io.observe(el);
    return () => {
      io.disconnect();
    };
  }, [ref]);
  return onScreen && !hidden;
}

/** The reveal circle's radius, px. */
const REVEAL_RADIUS = 80;

/**
 * The texture's cursor reveal: the pointer's position over the stage goes into `--reveal-x` /
 * `--reveal-y` (and `--reveal-r` while it is over the stage), written at most once per frame.
 * Mouse only. The stage's box is read on enter and on resize, never in the move handler; the
 * listeners are passive and scoped to the stage.
 */
export function usePointerReveal(ref: RefObject<HTMLElement | null>, enabled: boolean): void {
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    let box = el.getBoundingClientRect();
    let frame = 0;
    let x = 0;
    let y = 0;
    let on = false;
    const write = () => {
      frame = 0;
      el.style.setProperty('--reveal-x', `${String(Math.round(x))}px`);
      el.style.setProperty('--reveal-y', `${String(Math.round(y))}px`);
      el.style.setProperty('--reveal-r', on ? `${String(REVEAL_RADIUS)}px` : '0px');
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(write);
    };
    const onEnter = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      box = el.getBoundingClientRect();
      on = true;
      x = e.clientX - box.left;
      y = e.clientY - box.top;
      schedule();
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      on = true;
      x = e.clientX - box.left;
      y = e.clientY - box.top;
      schedule();
    };
    const onLeave = () => {
      on = false;
      schedule();
    };
    const ro = new ResizeObserver(() => {
      box = el.getBoundingClientRect();
    });
    ro.observe(el);
    const onScroll = () => {
      box = el.getBoundingClientRect();
    };
    el.addEventListener('pointerenter', onEnter, { passive: true });
    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('pointerenter', onEnter);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('scroll', onScroll);
      ro.disconnect();
      cancelAnimationFrame(frame);
      el.style.removeProperty('--reveal-r');
    };
  }, [ref, enabled]);
}
