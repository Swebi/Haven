import { useMemo, useState, type SyntheticEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { errorMessage } from '@/lib/api';
import type { Catalog } from '@/lib/categories';
import type { CategoryNode } from '@/lib/types';
import { cn } from '@/lib/utils';
import { CategoryIcon } from './icons/CategoryIcon';
import { ICON_CHOICES } from './icons/iconChoices';

export interface NewCategoryInput {
  name: string;
  parentId: string | null;
  icon: string;
}

interface Props {
  catalog: Catalog;
  initialName?: string;
  /** Creates the category and resolves with it. Rejects with the API's message. */
  onCreate: (input: NewCategoryInput) => Promise<CategoryNode>;
  onCreated: (node: CategoryNode) => void;
  onCancel: () => void;
  submitLabel?: string;
  className?: string;
}

/**
 * The inline mini-form for custom categories: a name, a parent (a group or top level) and an
 * icon from a curated grid. Enter in the name field saves with whatever is picked, so the
 * quick path is: type the name, press Enter.
 */
export function CreateCategoryForm({
  catalog,
  initialName = '',
  onCreate,
  onCreated,
  onCancel,
  submitLabel = 'create and tag',
  className,
}: Props) {
  const [name, setName] = useState(initialName);
  const [parentId, setParentId] = useState('');
  const [icon, setIcon] = useState('tag');
  const [iconQuery, setIconQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choices = useMemo(() => {
    const q = iconQuery.trim().toLowerCase();
    return q ? ICON_CHOICES.filter((c) => `${c.key} ${c.label}`.includes(q)) : ICON_CHOICES;
  }, [iconQuery]);

  async function submit(e: SyntheticEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('give the category a name.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onCreated(await onCreate({ name: trimmed, parentId: parentId || null, icon }));
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        void submit(e);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onCancel();
        }
      }}
      className={cn('space-y-4', className)}
      aria-label="create a category"
    >
      <div className="space-y-1.5">
        <label htmlFor="new-category-name" className="label-mono">
          name
        </label>
        <Input
          id="new-category-name"
          autoFocus
          value={name}
          maxLength={40}
          onChange={(e) => {
            setName(e.target.value);
          }}
          placeholder="e.g. chai breaks"
          aria-invalid={error !== null}
          aria-describedby={error ? 'new-category-error' : undefined}
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="new-category-parent" className="label-mono">
          inside
        </label>
        <select
          id="new-category-parent"
          value={parentId}
          onChange={(e) => {
            setParentId(e.target.value);
          }}
          className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-2.5 text-sm outline-none focus-visible:ring-[3px]"
        >
          <option value="">top level</option>
          {catalog.tree
            .filter((g) => g.kind !== 'INCOME')
            .map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="new-category-icon-search" className="label-mono">
          icon
        </label>
        <Input
          id="new-category-icon-search"
          type="search"
          value={iconQuery}
          onChange={(e) => {
            setIconQuery(e.target.value);
          }}
          placeholder="search icons"
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
        />
        <div
          role="radiogroup"
          aria-label="icon"
          className="grid max-h-36 grid-cols-6 gap-1 overflow-y-auto pt-1"
        >
          {choices.map((c) => {
            const selected = c.key === icon;
            return (
              <button
                key={c.key}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={c.label}
                title={c.label}
                onClick={() => {
                  setIcon(c.key);
                }}
                className={cn(
                  'focus-visible:ring-ring/50 flex aspect-square items-center justify-center rounded-full border outline-none focus-visible:ring-[3px]',
                  selected ? 'border-brand' : 'hover:bg-muted border-transparent',
                )}
              >
                <CategoryIcon icon={c.key} size={20} selected={selected} />
              </button>
            );
          })}
          {choices.length === 0 && (
            <p className="text-muted-foreground col-span-6 py-2 font-mono text-xs">
              no icon called “{iconQuery}”
            </p>
          )}
        </div>
      </div>

      {error && (
        <p id="new-category-error" role="alert" className="text-danger text-sm">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          cancel
        </Button>
        <Button type="submit" size="sm" disabled={busy}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
