import { useEffect } from 'react';
import { AppLink } from '@/components/AppLink';
import { ArrowRight } from '@/components/icons/lucide';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/auth-context';
import { staticDemo } from '@/lib/demo';

/** The ledger (including the demo) should not be indexed. The public landing stays as it is. */
export function NoIndex() {
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => {
      meta.remove();
    };
  }, []);
  return null;
}

/** Slim note under the navbar while the shared fictional ledger is open. */
export function DemoBanner() {
  const { logout } = useAuth();
  return (
    <div className="border-hairline bg-muted border-b">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2 sm:px-8">
        <p className="min-w-0 font-mono text-xs lowercase">
          demo mode
          <span className="hidden sm:inline"></span>
        </p>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="xs"
            className="hidden px-2 sm:inline-flex"
            onClick={() => {
              void logout();
            }}
          >
            exit demo
          </Button>
          {/* A build with no API has no accounts to sign up for. */}
          {!staticDemo && (
            <Button size="xs" className="px-3" asChild>
              <AppLink to="/register">
                sign up
                <ArrowRight aria-hidden="true" className="size-3" strokeWidth={1.5} />
              </AppLink>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
