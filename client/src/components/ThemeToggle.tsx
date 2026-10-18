import { Moon, Sun } from '@/components/icons/lucide';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/context/theme-context';

export function ThemeToggle() {
  const { resolved, setPreference } = useTheme();
  const next = resolved === 'dark' ? 'light' : 'dark';
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      onClick={() => {
        setPreference(next);
      }}
      aria-label={`switch to ${next} theme`}
      title={`switch to ${next} theme`}
    >
      {resolved === 'dark' ? <Sun strokeWidth={1.5} /> : <Moon strokeWidth={1.5} />}
    </Button>
  );
}
