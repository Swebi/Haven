interface HavenMarkProps {
  size?: number;
  className?: string;
  /** When set, the mark is exposed to assistive tech with this name instead of being hidden. */
  title?: string;
  /** Stroke width in viewBox units. Defaults to 1.8; the wordmark thickens it to sit with heavy type. */
  strokeWidth?: number;
}

/** The Haven mark: two nested arches, stroked in currentColor. */
export function HavenMark({ size = 28, className, title, strokeWidth = 1.8 }: HavenMarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      aria-label={title}
    >
      {title ? <title>{title}</title> : null}
      <path d="M6 26 V14 A10 10 0 0 1 26 14 V26" />
      <path d="M11 26 V15 A5 5 0 0 1 21 15 V26" />
    </svg>
  );
}
