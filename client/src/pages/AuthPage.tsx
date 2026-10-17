import { useState, type SubmitEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Avatar, type AvatarExpression } from '@/components/Avatar';
import { Wordmark } from '@/components/Wordmark';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/auth-context';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { errorMessage } from '@/lib/api';

interface Props {
  mode: 'login' | 'register';
}

const copy = {
  login: {
    title: 'Welcome back.',
    lede: 'Sign in to review and tag your payments.',
    submit: 'sign in',
    busy: 'signing in…',
    switchText: 'New here?',
    switchLink: 'create an account',
    switchTo: '/register',
    passwordHint: undefined,
  },
  register: {
    title: 'Start a ledger.',
    lede: 'Create an account, then connect Gmail to import your HDFC UPI alerts.',
    submit: 'create account',
    busy: 'creating account…',
    switchText: 'Already have an account?',
    switchLink: 'sign in',
    switchTo: '/login',
    passwordHint: 'at least 8 characters',
  },
} as const;

export function AuthPage({ mode }: Props) {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  // The creature follows the email as it is typed, a beat behind the keystrokes.
  const avatarSeed = useDebouncedValue(email, 250);
  const expression: AvatarExpression = signedIn ? 'happy' : passwordFocused ? 'shy' : 'idle';
  const c = copy[mode];

  async function onSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'login') await login(email, password);
      else await register(email, password);
      setSignedIn(true);
      const from = (location.state as { from?: string } | null)?.from;
      void navigate(from ?? '/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col px-4 py-5 sm:px-8">
      <header className="flex items-center justify-between">
        <Wordmark />
        <ThemeToggle />
      </header>

      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-16">
        <div className="mb-8 flex justify-center">
          <Avatar email={avatarSeed} size={136} animate="always" gaze expression={expression} />
        </div>
        <h1 className="type-heading text-5xl">{c.title}</h1>
        <p className="text-muted-foreground mt-3">{c.lede}</p>

        <form className="mt-10 space-y-6" onSubmit={(e) => void onSubmit(e)} noValidate>
          <div className="space-y-2">
            <Label htmlFor="email" className="label-mono">
              email
            </Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              autoFocus
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
              }}
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="password" className="label-mono">
                password
              </Label>
              {c.passwordHint && <span className="label-mono">{c.passwordHint}</span>}
            </div>
            <Input
              id="password"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
              value={password}
              onFocus={() => {
                setPasswordFocused(true);
              }}
              onBlur={() => {
                setPasswordFocused(false);
              }}
              onChange={(e) => {
                setPassword(e.target.value);
              }}
            />
          </div>

          {error && (
            <p role="alert" className="text-danger flex items-start gap-2 text-sm">
              <span
                className="bg-danger mt-1.5 size-1.5 shrink-0 rounded-full"
                aria-hidden="true"
              />
              {error}
            </p>
          )}

          <Button type="submit" className="w-full" size="lg" disabled={busy}>
            {busy ? c.busy : c.submit}
          </Button>
        </form>

        <p className="text-muted-foreground mt-8 text-sm">
          {c.switchText}{' '}
          <Link
            to={c.switchTo}
            className="text-foreground decoration-hairline hover:decoration-foreground font-mono text-xs underline underline-offset-4"
          >
            {c.switchLink}
          </Link>
        </p>
      </main>
    </div>
  );
}
