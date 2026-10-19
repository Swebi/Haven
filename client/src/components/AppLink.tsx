import type { ComponentProps, MouseEvent } from 'react';
import { useNavigateTo } from '@/context/navigation-context';

/**
 * A link inside Haven that works with or without the router (see navigation-context.ts). A
 * real <a href>, so modified clicks (new tab, copy link) behave as links always do.
 */
export function AppLink({ to, onClick, ...props }: ComponentProps<'a'> & { to: string }) {
  const navigate = useNavigateTo();
  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
      return;
    e.preventDefault();
    if (to !== window.location.pathname + window.location.search) navigate(to);
  }
  return <a href={to} onClick={handleClick} {...props} />;
}
