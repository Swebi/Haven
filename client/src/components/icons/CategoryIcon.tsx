import { cn } from '@/lib/utils';
import { FALLBACK_ICON, ICONS } from './iconMap';

interface Props {
  /** The key stored in Category.icon. */
  icon: string;
  size?: number;
  /** Sage, for the selected state. Otherwise the muted ink. */
  selected?: boolean;
  className?: string;
}

/**
 * A category icon: monochrome by design. No per-category colours; sage is the single accent
 * and only marks selection.
 */
export function CategoryIcon({ icon, size = 18, selected = false, className }: Props) {
  const Glyph = ICONS[icon] ?? FALLBACK_ICON;
  return (
    <Glyph
      size={size}
      weight="regular"
      aria-hidden="true"
      className={cn(
        'ease-haven shrink-0 transition-colors duration-200',
        selected ? 'text-brand' : 'text-muted-foreground',
        className,
      )}
    />
  );
}
