import { forwardRef, useRef, useState, type KeyboardEvent } from 'react';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { Transaction } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Dot } from './Dot';

interface Props {
  transaction: Transaction;
  categories: string[];
  onSave: (category: string) => void;
  /** Move focus to the previous/next row's category cell. */
  onNavigate: (direction: -1 | 1) => void;
}

const CLEAR = '__clear__';
const CREATE_PREFIX = 'create:';

/** Existing categories outrank "create", so typing "sho" picks "Shopping" on Enter. */
function rankCategories(value: string, search: string, keywords?: string[]): number {
  if (value.startsWith(CREATE_PREFIX)) return 0.01;
  const q = search.trim().toLowerCase();
  if (!q) return 1;
  const haystack = [value, ...(keywords ?? [])].map((v) => v.toLowerCase());
  if (haystack.some((v) => v.startsWith(q))) return 1;
  if (haystack.some((v) => v.includes(q))) return 0.5;
  return 0;
}

/**
 * The category cell. Focus it and start typing (or press Enter) to open; Enter saves
 * the highlighted suggestion, or creates the typed category.
 */
export const CategoryCombobox = forwardRef<HTMLButtonElement, Props>(function CategoryCombobox(
  { transaction, categories, onSave, onNavigate },
  ref,
) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  // Set when a save moves focus to the next row, so the popover does not pull it back.
  const handingOffFocus = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const trimmed = query.trim().replace(/\s+/g, ' ');
  const exact = categories.some((c) => c.toLowerCase() === trimmed.toLowerCase());

  function openWith(initial: string) {
    setQuery(initial);
    setOpen(true);
  }

  function select(value: string) {
    handingOffFocus.current = true;
    setOpen(false);
    setQuery('');
    if (value === CLEAR) {
      onSave('');
      return;
    }
    if (value !== transaction.category) onSave(value);
    else onNavigate(1);
  }

  function onTriggerKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      onNavigate(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      onNavigate(-1);
    } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey && e.key !== ' ') {
      // Typing on a focused cell opens the picker with that character already entered.
      e.preventDefault();
      openWith(e.key);
    }
  }

  const tagged = transaction.category !== null;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery('');
      }}
    >
      <PopoverTrigger asChild>
        <button
          ref={ref}
          type="button"
          onKeyDown={onTriggerKeyDown}
          aria-label={
            tagged
              ? `Category for ${transaction.merchant}: ${transaction.category ?? ''}. Press Enter to change.`
              : `${transaction.merchant} is untagged. Press Enter or start typing to tag it.`
          }
          className={cn(
            'group flex h-8 w-full min-w-0 items-center gap-2 rounded-full px-2.5 text-left text-sm outline-none',
            'hover:bg-muted focus-visible:ring-ring/50 data-[state=open]:bg-muted focus-visible:ring-[3px]',
          )}
        >
          <Dot tone={tagged ? 'neutral' : 'accent'} />
          {tagged ? (
            <span className="min-w-0 truncate">{transaction.category}</span>
          ) : (
            <span className="text-muted-foreground font-mono text-xs">untagged</span>
          )}
          {transaction.taggedBy === 'RULE' && (
            <span
              className="text-muted-foreground font-mono text-[10px] tracking-wide"
              title="Tagged automatically from an earlier choice for this vendor"
            >
              auto
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-64 p-0"
        onOpenAutoFocus={(e) => {
          // Radix would focus with the text selected, so the next keystroke would replace the
          // character that opened the picker. Put the caret at the end instead.
          e.preventDefault();
          const input = inputRef.current;
          if (input) {
            input.focus();
            input.setSelectionRange(input.value.length, input.value.length);
          }
        }}
        onCloseAutoFocus={(e) => {
          if (handingOffFocus.current) {
            e.preventDefault();
            handingOffFocus.current = false;
          }
        }}
      >
        <Command loop filter={rankCategories}>
          <CommandInput
            ref={inputRef}
            value={query}
            onValueChange={setQuery}
            placeholder="type a category…"
            aria-label={`Category for ${transaction.merchant}`}
          />
          <CommandList>
            <CommandEmpty className="text-muted-foreground px-3 py-4 font-mono text-xs">
              type a name, then press enter to create it
            </CommandEmpty>
            {categories.length > 0 && (
              <CommandGroup heading="categories">
                {categories.map((c) => (
                  <CommandItem
                    key={c}
                    value={c}
                    onSelect={() => {
                      select(c);
                    }}
                  >
                    <Dot tone="neutral" />
                    {c}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {trimmed && !exact && (
              <CommandGroup>
                <CommandItem
                  value={`${CREATE_PREFIX}${trimmed}`}
                  onSelect={() => {
                    select(trimmed);
                  }}
                  className="font-mono text-xs"
                >
                  create <span className="text-foreground">“{trimmed}”</span>
                </CommandItem>
              </CommandGroup>
            )}
            {tagged && (
              <CommandGroup>
                <CommandItem
                  value={CLEAR}
                  keywords={['clear', 'remove', 'untag']}
                  onSelect={() => {
                    select(CLEAR);
                  }}
                  className="text-muted-foreground font-mono text-xs"
                >
                  clear this payment's category
                </CommandItem>
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
});
