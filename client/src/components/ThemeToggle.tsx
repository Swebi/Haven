import { Moon, Sun } from '@/components/icons/lucide';
import { buttonVariants } from '@/components/ui/button-variants';
import { useTheme } from '@/context/theme-context';
import { useHydrated } from '@/hooks/useHydrated';

export function ThemeToggle() {
  const { resolved, setPreference } = useTheme();
  // The prerendered landing does not know the visitor's theme: it shows the right icon by CSS
  // (index.html sets the class before paint) until React has taken the page over.
  const hydrated = useHydrated();
  const next = resolved === 'dark' ? 'light' : 'dark';
  const label = hydrated ? `switch to ${next} theme` : 'switch theme';
  return (
    // A plain button with the Button's classes (no class merging needed), so the landing's
    // entry chunk carries no tailwind-merge.
    <button
      type="button"
      data-slot="button"
      className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
      onClick={() => {
        setPreference(next);
      }}
      aria-label={label}
      title={label}
    >
      {!hydrated ? (
        <>
          <Sun strokeWidth={1.5} className="hidden dark:block" />
          <Moon strokeWidth={1.5} className="dark:hidden" />
        </>
      ) : resolved === 'dark' ? (
        <Sun strokeWidth={1.5} />
      ) : (
        <Moon strokeWidth={1.5} />
      )}
    </button>
  );
}
