import { createContext, useContext } from 'react';

/**
 * How an in-app link moves to another path. The landing is painted before the router exists
 * (the router lives in the lazy app chunk), so links ask this instead of react-router: before
 * the app loads, `Root` pushes the path and mounts the app; inside it, the router navigates.
 * The default is a plain page load.
 */
export type Navigate = (to: string) => void;

export const NavigationContext = createContext<Navigate>((to) => {
  window.location.assign(to);
});

export function useNavigateTo(): Navigate {
  return useContext(NavigationContext);
}
