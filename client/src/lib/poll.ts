/**
 * Calls `tick` now and again `intervalMs` after each run settles, until stopped. While the tab
 * is hidden nothing runs; it resumes at once when the tab is shown again. Returns stop().
 */
export function poll(tick: (next: () => void) => void, intervalMs: number, delayFirst = true) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const onVisible = () => {
    if (document.hidden) return;
    document.removeEventListener('visibilitychange', onVisible);
    run();
  };
  const run = () => {
    if (stopped) return;
    if (document.hidden) {
      document.addEventListener('visibilitychange', onVisible);
      return;
    }
    tick(() => {
      if (!stopped) timer = setTimeout(run, intervalMs);
    });
  };
  timer = setTimeout(run, delayFirst ? intervalMs : 0);
  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
