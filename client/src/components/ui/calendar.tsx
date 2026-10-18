import { ChevronLeft, ChevronRight } from '@/components/icons/lucide';
import * as React from 'react';
import { DayPicker } from 'react-day-picker';

import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

// HAVEN: restyled onto the palette. Mono numerals and lowercase mono captions; selected ends
// filled sage, the range middle a soft sage tint, today's dot sage, hover the warm muted wash.
// Focus is the 2px offset outline (FOCUS_RING). No zinc, no blue, no shadows.
function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  components: userComponents,
  ...props
}: CalendarProps) {
  const defaultClassNames = {
    months: 'relative flex flex-col sm:flex-row gap-6',
    month: 'w-full',
    month_caption: 'relative mx-10 mb-1 flex h-9 items-center justify-center z-20',
    caption_label: 'font-mono text-xs lowercase tracking-wide',
    nav: 'absolute top-0 flex w-full justify-between z-10',
    button_previous: cn(
      buttonVariants({ variant: 'ghost', size: 'icon-sm' }),
      'size-9 text-muted-foreground hover:text-foreground p-0',
    ),
    button_next: cn(
      buttonVariants({ variant: 'ghost', size: 'icon-sm' }),
      'size-9 text-muted-foreground hover:text-foreground p-0',
    ),
    weekday: 'size-9 p-0 font-mono text-[11px] font-normal lowercase text-muted-foreground',
    day_button:
      'relative flex size-9 items-center justify-center whitespace-nowrap rounded-full p-0 font-mono text-xs tabular-nums text-foreground outline-hidden transition-[color,background-color,border-radius] duration-120 ease-haven focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring group-data-[disabled]:pointer-events-none group-data-[disabled]:text-foreground/30 group-data-[outside]:text-foreground/30 group-data-[selected]:bg-brand group-data-[selected]:text-brand-foreground group-data-[outside]:group-data-[selected]:text-brand-foreground group-[.range-start:not(.range-end)]:rounded-e-none group-[.range-end:not(.range-start)]:rounded-s-none group-[.range-middle]:rounded-none group-data-[selected]:group-[.range-middle]:bg-brand/15 group-data-[selected]:group-[.range-middle]:text-foreground',
    // Hover washes only unselected days, so a selected end keeps its sage under the pointer.
    day: 'group size-9 px-0 text-sm [&:not([data-selected])>button:hover]:bg-muted',
    range_start: 'range-start',
    range_end: 'range-end',
    range_middle: 'range-middle',
    today:
      '*:after:pointer-events-none *:after:absolute *:after:bottom-1 *:after:start-1/2 *:after:z-10 *:after:size-[3px] *:after:-translate-x-1/2 *:after:rounded-full *:after:bg-brand [&[data-selected]:not(.range-middle)>*]:after:bg-brand-foreground [&[data-disabled]>*]:after:bg-foreground/30 *:after:transition-colors',
    outside: 'text-muted-foreground',
    hidden: 'invisible',
    week_number: 'size-9 p-0 font-mono text-[11px] text-muted-foreground',
  };

  // HAVEN: merged with a plain loop (the reduce's enum-keyed casts trip strict lint).
  const mergedClassNames: Record<string, string> = { ...defaultClassNames };
  for (const [key, value] of Object.entries(classNames ?? {})) {
    mergedClassNames[key] = cn(mergedClassNames[key], value);
  }

  const defaultComponents = {
    // HAVEN: typed props instead of `any` (strict lint).
    Chevron: (chevron: { orientation?: 'up' | 'down' | 'left' | 'right'; className?: string }) => {
      if (chevron.orientation === 'left') {
        return <ChevronLeft size={16} className={chevron.className} aria-hidden="true" />;
      }
      return <ChevronRight size={16} className={chevron.className} aria-hidden="true" />;
    },
  };

  const mergedComponents = {
    ...defaultComponents,
    ...userComponents,
  };

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn('w-fit', className)}
      classNames={mergedClassNames}
      components={mergedComponents}
      {...props}
    />
  );
}
Calendar.displayName = 'Calendar';

export { Calendar };
