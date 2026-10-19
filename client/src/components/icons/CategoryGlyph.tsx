import type { ComponentType } from 'react';
import type { IconProps } from '@phosphor-icons/react';
import { clsx } from 'clsx';

interface Props {
  /** The icon component itself (CategoryIcon looks it up in iconMap.ts by key). */
  glyph: ComponentType<IconProps>;
  size?: number;
  /** Sage, for the selected state. Otherwise the muted ink. */
  selected?: boolean;
  className?: string;
}

/**
 * How a category icon is drawn: monochrome, muted ink, sage only when selected. CategoryIcon
 * is the way to render one by key; this half exists so a page that needs only a few icons (the
 * landing's demo) does not pull the whole icon map into its bundle.
 */
export function CategoryGlyph({ glyph: Glyph, size = 18, selected = false, className }: Props) {
  return (
    <Glyph
      size={size}
      weight="regular"
      aria-hidden="true"
      className={clsx(
        'ease-haven shrink-0 transition-colors duration-200',
        selected ? 'text-brand' : 'text-muted-foreground',
        className,
      )}
    />
  );
}
