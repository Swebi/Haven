import { AppLink } from './AppLink';
import { HavenMark } from './HavenMark';

const MARK_SIZE = 30;
/** Heavier than the default 1.8 so the arches match the stems of the semibold lettering. */
const MARK_STROKE = 2.6;

/** The identity anchor shown top-left on every screen: accent mark plus display-sans name. */
export function Wordmark() {
  return (
    <AppLink
      to="/"
      className="focus-visible:ring-ring/50 inline-flex items-center gap-2.5 rounded-full outline-none focus-visible:ring-[3px]"
      aria-label="Haven, home"
    >
      <HavenMark size={MARK_SIZE} strokeWidth={MARK_STROKE} className="text-brand" />
      <span
        className="font-display leading-none font-semibold tracking-[-0.04em]"
        style={{ fontSize: MARK_SIZE * 1.1 }}
      >
        Haven
      </span>
    </AppLink>
  );
}
