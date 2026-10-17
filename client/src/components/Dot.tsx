import { cn } from '@/lib/utils';

const tones = {
  accent: 'bg-brand',
  neutral: 'bg-neutral-dot',
  solid: 'bg-foreground',
  danger: 'bg-danger',
} as const;

/** Status/category marker. Always paired with a text label, never used alone. */
export function Dot({ tone, className }: { tone: keyof typeof tones; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'ease-haven inline-block size-1.5 shrink-0 rounded-full transition-colors duration-200',
        tones[tone],
        className,
      )}
    />
  );
}
