import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useNow } from '@/hooks/useNow';
import { relativeTime } from '@/lib/format';
import type { GoogleStatus } from '@/lib/types';
import { Dot } from './Dot';

interface Props {
  status: GoogleStatus | null;
  onConnect: () => void;
  onDisconnect: () => Promise<void>;
}

export function ConnectionLine({ status, onConnect, onDisconnect }: Props) {
  const now = useNow();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!status) {
    return <p className="label-mono h-8 leading-8">checking gmail connection…</p>;
  }

  if (!status.connected) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="text-muted-foreground flex items-center gap-2 font-mono text-xs">
          <Dot tone="neutral" /> gmail not connected
        </p>
        <Button size="sm" variant="outline" onClick={onConnect}>
          connect gmail
        </Button>
      </div>
    );
  }

  if (status.status === 'NEEDS_RECONNECT') {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="flex items-center gap-2 font-mono text-xs">
          <Dot tone="accent" />
          <span>
            gmail access for {status.googleEmail} expired or was revoked. Reconnect to keep syncing.
          </span>
        </p>
        <Button size="sm" onClick={onConnect}>
          reconnect gmail
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p className="text-muted-foreground flex min-w-0 items-center gap-2 font-mono text-xs">
        <Dot tone="solid" />
        <span className="min-w-0 truncate">
          gmail connected as <span className="text-foreground">{status.googleEmail}</span>
          {' · '}
          {status.lastSyncAt
            ? `last synced ${relativeTime(status.lastSyncAt, now)}`
            : 'first sync pending'}
        </span>
      </p>
      <Popover open={confirmOpen} onOpenChange={setConfirmOpen}>
        <PopoverTrigger asChild>
          <Button variant="link" size="sm" className="text-muted-foreground h-auto px-0">
            disconnect
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 space-y-3">
          <p className="text-sm">
            Disconnect {status.googleEmail}? Haven stops syncing and forgets its Gmail access.
            Imported payments stay.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setConfirmOpen(false);
              }}
            >
              cancel
            </Button>
            <Button
              size="sm"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void onDisconnect().finally(() => {
                  setBusy(false);
                  setConfirmOpen(false);
                });
              }}
            >
              {busy ? 'disconnecting…' : 'disconnect'}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
