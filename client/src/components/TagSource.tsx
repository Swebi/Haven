import { User, Workflow } from '@/components/icons/lucide';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { Transaction } from '@/lib/types';
import { HavenMark } from './HavenMark';

const LABELS = {
  AI: 'Tagged by Haven AI',
  RULE: 'Tagged by a rule',
  USER: 'Tagged by you',
} as const;

/**
 * Who tagged a payment, as a 14px muted glyph at the far right of the category cell: the Haven
 * mark for AI, a workflow glyph for a vendor rule, a person for a hand tag, nothing when untagged.
 * The slot is always 14px wide so the rows stay aligned. Brightens to full ink on row hover (`.tag-source`).
 */
export function TagSource({ taggedBy }: { taggedBy: Transaction['taggedBy'] }) {
  if (!taggedBy) {
    return <span className="size-3.5 shrink-0" aria-hidden="true" />;
  }
  const label = LABELS[taggedBy];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          role="img"
          aria-label={label}
          className="tag-source text-muted-foreground inline-flex size-3.5 shrink-0 items-center justify-center"
        >
          {taggedBy === 'AI' && <HavenMark size={14} strokeWidth={2.2} />}
          {taggedBy === 'RULE' && <Workflow aria-hidden="true" className="size-3.5" />}
          {taggedBy === 'USER' && <User aria-hidden="true" className="size-3.5" />}
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
