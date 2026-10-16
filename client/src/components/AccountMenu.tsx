import { LogOut, Monitor, Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/context/auth-context';
import { useTheme, type ThemePreference } from '@/context/theme-context';

export function AccountMenu() {
  const { user, logout } = useAuth();
  const { preference, setPreference } = useTheme();
  const initial = user?.email.charAt(0).toUpperCase() ?? '?';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon-sm" aria-label="Account menu" className="font-mono">
          {initial}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel className="text-muted-foreground truncate font-mono text-xs font-normal">
          {user?.email}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="label-mono">theme</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={preference}
          onValueChange={(v) => {
            setPreference(v as ThemePreference);
          }}
        >
          <DropdownMenuRadioItem value="system" className="font-mono text-xs">
            <Monitor strokeWidth={1.5} /> system
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="light" className="font-mono text-xs">
            <Sun strokeWidth={1.5} /> light
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark" className="font-mono text-xs">
            <Moon strokeWidth={1.5} /> dark
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="font-mono text-xs"
          onSelect={() => {
            void logout();
          }}
        >
          <LogOut strokeWidth={1.5} /> log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
