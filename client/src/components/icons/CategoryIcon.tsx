import { CategoryGlyph } from './CategoryGlyph';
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
export function CategoryIcon({ icon, ...props }: Props) {
  return <CategoryGlyph glyph={ICONS[icon] ?? FALLBACK_ICON} {...props} />;
}
