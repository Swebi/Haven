import { useState } from 'react';
import { bankFor } from '@/lib/banks';
import { cn } from '@/lib/utils';

/**
 * A bank's official logo inside a small cream chip. The chip is the same warm cream in light
 * AND dark mode so the logo's own colours (HDFC's red and blue) keep their contrast; a logo is
 * never placed straight on the dark background. Banks without a logo, or a logo that fails to
 * load, get the short name in mono inside the same chip.
 */
export function BankMark({
  bank,
  size = 28,
  className,
}: {
  bank: string;
  /** Chip edge in px. 16 for inline pills, 28 by default, larger on cards. */
  size?: number;
  className?: string;
}) {
  const info = bankFor(bank);
  const [failed, setFailed] = useState(false);
  // About 18% padding on each side; the image gets explicit pixels so nothing shifts on load.
  const pad = Math.max(1, Math.round(size * 0.18));
  const inner = size - pad * 2 - 2; // minus the 1px hairline on each side
  const showLogo = info.logo !== null && !failed;

  return (
    <span
      className={cn(
        'bg-logo-chip text-logo-chip-ink border-hairline inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[6px] border',
        className,
      )}
      style={{ width: size, height: size, padding: pad }}
      role={showLogo ? undefined : 'img'}
      aria-label={showLogo ? undefined : info.name}
    >
      {showLogo ? (
        <img
          src={info.logo ?? undefined}
          alt={info.name}
          width={inner}
          height={inner}
          className="block size-full object-contain"
          draggable={false}
          onError={() => {
            setFailed(true);
          }}
        />
      ) : (
        <span
          aria-hidden="true"
          className="font-mono leading-none font-medium tracking-tight"
          style={{
            fontSize: Math.max(6, Math.round(inner / Math.max(2.2, info.shortName.length * 0.62))),
          }}
        >
          {info.shortName}
        </span>
      )}
    </span>
  );
}
