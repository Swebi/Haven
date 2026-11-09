import { ArrowRight, LogOut } from '@/components/icons/lucide';
import { memo, useState, type ReactNode } from 'react';
import { AppLink } from '@/components/AppLink';
import { Avatar, type AvatarExpression } from '@/components/Avatar';
import { Dot } from '@/components/Dot';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useAuth } from '@/context/auth-context';
import { useTheme, type ThemePreference } from '@/context/theme-context';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useNow } from '@/hooks/useNow';
import { staticDemo } from '@/lib/demo';
import { relativeTime } from '@/lib/format';
import type { GoogleStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

interface Props {
  google: GoogleStatus | null;
  /** A sync is running: the avatar looks busy. */
  syncing: boolean;
  /** A sync just finished: the avatar is pleased for a couple of seconds. */
  celebrating: boolean;
  /** The last sync failed: the avatar droops, then recovers. */
  failed: boolean;
  onConnect: () => void;
  onDisconnect: () => Promise<void>;
}

/**
 * The avatar button and the profile panel it opens (popover on desktop, bottom drawer on
 * mobile). The panel owns the Gmail connection UI: status, connect, reconnect, disconnect.
 */
export const ProfilePanel = memo(function ProfilePanel({
  google,
  syncing,
  celebrating,
  failed,
  onConnect,
  onDisconnect,
}: Props) {
  const wide = useMediaQuery('(min-width: 768px)');
  const { user } = useAuth();
  const isDemo = user?.isDemo === true;
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const email = user?.email ?? '';
  const expression: AvatarExpression = syncing ? 'thinking' : celebrating ? 'happy' : 'idle';
  const needsReconnect = !isDemo && google?.status === 'NEEDS_RECONNECT';

  const trigger = (
    <Button
      variant="ghost"
      size="icon"
      aria-label={needsReconnect ? 'Profile, gmail needs reconnecting' : 'Profile'}
      className="relative size-11 p-0"
    >
      <Avatar
        email={email}
        size={44}
        expression={expression}
        live={{ syncing, celebrating, failed }}
        className="size-11"
      />
      {needsReconnect && (
        <span
          aria-hidden="true"
          className="bg-brand ring-background absolute top-1 right-1 size-2 rounded-full ring-2"
        />
      )}
    </Button>
  );

  const body = (
    <PanelBody
      email={email}
      isDemo={isDemo}
      expression={expression}
      google={google}
      onConnect={() => {
        setOpen(false);
        onConnect();
      }}
      onAskDisconnect={() => {
        setOpen(false);
        setConfirming(true);
      }}
    />
  );

  return (
    <>
      {wide ? (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>{trigger}</PopoverTrigger>
          <PopoverContent align="end" sideOffset={8} className="w-80 p-0">
            {body}
          </PopoverContent>
        </Popover>
      ) : (
        <Drawer open={open} onOpenChange={setOpen}>
          <DrawerTrigger asChild>{trigger}</DrawerTrigger>
          <DrawerContent>
            <DrawerTitle className="sr-only">Profile</DrawerTitle>
            <DrawerDescription className="sr-only">
              {isDemo ? 'the demo profile.' : 'your account, your Gmail connection and log out.'}
            </DrawerDescription>
            <div className="pb-[max(1rem,env(safe-area-inset-bottom))]">{body}</div>
          </DrawerContent>
        </Drawer>
      )}
      {!isDemo && (
        <DisconnectDialog
          open={confirming}
          googleEmail={google?.googleEmail ?? null}
          onOpenChange={setConfirming}
          onConfirm={onDisconnect}
        />
      )}
    </>
  );
});

function PanelBody({
  email,
  isDemo,
  expression,
  google,
  onConnect,
  onAskDisconnect,
}: {
  email: string;
  isDemo: boolean;
  expression: AvatarExpression;
  google: GoogleStatus | null;
  onConnect: () => void;
  onAskDisconnect: () => void;
}) {
  const { logout } = useAuth();

  return (
    <div className="divide-hairline divide-y">
      <div className="flex items-center gap-4 p-4">
        <Avatar email={email} size={64} animate="hover" gaze expression={expression} />
        <div className="min-w-0">
          <p className="label-mono">signed in as</p>
          <p className="truncate text-sm">{isDemo ? 'demo' : email}</p>
        </div>
      </div>
      {isDemo ? (
        <DemoGmail />
      ) : (
        <GmailBlock google={google} onConnect={onConnect} onAskDisconnect={onAskDisconnect} />
      )}
      <ThemeRow />
      <div className="p-2">
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start"
          onClick={() => {
            void logout();
          }}
        >
          <LogOut strokeWidth={1.5} /> {isDemo ? 'exit demo' : 'log out'}
        </Button>
      </div>
    </div>
  );
}

function DemoGmail() {
  return (
    <div className="space-y-3 p-4">
      <p className="label-mono">gmail</p>
      <p className="text-muted-foreground font-mono text-xs">
        gmail is turned off in the demo. nothing here is connected to an inbox.
      </p>
      {!staticDemo && (
        <Button size="sm" asChild>
          <AppLink to="/register">
            sign up
            <ArrowRight aria-hidden="true" className="size-3.5" strokeWidth={1.5} />
          </AppLink>
        </Button>
      )}
    </div>
  );
}

function GmailBlock({
  google,
  onConnect,
  onAskDisconnect,
}: {
  google: GoogleStatus | null;
  onConnect: () => void;
  onAskDisconnect: () => void;
}) {
  const now = useNow();
  let status: ReactNode;
  let action: ReactNode;

  if (!google) {
    status = <span className="text-muted-foreground">checking gmail connection…</span>;
  } else if (!google.connected) {
    status = (
      <span className="text-muted-foreground flex items-center gap-2">
        <Dot tone="neutral" /> not connected
      </span>
    );
    action = (
      <Button size="sm" onClick={onConnect}>
        connect gmail
      </Button>
    );
  } else {
    const reconnect = google.status === 'NEEDS_RECONNECT';
    status = (
      <>
        <span className="flex min-w-0 items-center gap-2">
          <Dot tone={reconnect ? 'accent' : 'solid'} />
          <span className="min-w-0 truncate">
            {reconnect ? 'needs reconnecting: ' : 'connected as '}
            <span className="text-foreground">{google.googleEmail}</span>
          </span>
        </span>
        <span className="text-muted-foreground pl-3.5">
          {google.lastSyncAt
            ? `last synced ${relativeTime(google.lastSyncAt, now)}`
            : 'first sync pending'}
        </span>
      </>
    );
    action = (
      <>
        {reconnect && (
          <Button size="sm" onClick={onConnect}>
            reconnect
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={onAskDisconnect}>
          disconnect
        </Button>
      </>
    );
  }

  return (
    <div className="space-y-3 p-4">
      <p className="label-mono">gmail</p>
      <div className="text-muted-foreground flex flex-col gap-1 font-mono text-xs">{status}</div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}

const THEMES: ThemePreference[] = ['system', 'light', 'dark'];

/** Kept from the old account menu: the navbar toggle only flips light and dark. */
function ThemeRow() {
  const { preference, setPreference } = useTheme();
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <p className="label-mono">theme</p>
      <div className="flex gap-1" role="radiogroup" aria-label="theme">
        {THEMES.map((t) => (
          <Button
            key={t}
            size="xs"
            variant="ghost"
            role="radio"
            aria-checked={preference === t}
            className={cn('px-2', preference === t && 'bg-accent text-foreground')}
            onClick={() => {
              setPreference(t);
            }}
          >
            {t}
          </Button>
        ))}
      </div>
    </div>
  );
}

function DisconnectDialog({
  open,
  googleEmail,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  googleEmail: string | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="max-w-sm">
        <DialogTitle className="type-subheading text-xl">Disconnect Gmail?</DialogTitle>
        <DialogDescription>
          Haven revokes its Google access{googleEmail ? ` to ${googleEmail}` : ''} and stops
          syncing. imported transactions are kept.
        </DialogDescription>
        <DialogFooter>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            cancel
          </Button>
          <Button
            size="sm"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void onConfirm().finally(() => {
                setBusy(false);
                onOpenChange(false);
              });
            }}
          >
            {busy ? 'disconnecting…' : 'disconnect'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
