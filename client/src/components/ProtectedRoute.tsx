import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/auth-context';
import { FullPageStatus } from './FullPageStatus';

export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullPageStatus label="checking your session" />;
  if (status === 'anonymous')
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

/** How long a fresh sign-in lingers on the form so the avatar can smile. */
const SIGN_IN_HOLD_MS = 900;

/**
 * Login/register: bounce signed-in users to the ledger. A user who signs in on this page
 * stays for a moment first, so the avatar can react; someone already signed in leaves at once.
 */
export function PublicOnlyRoute() {
  const { status } = useAuth();
  const [sawAnonymous, setSawAnonymous] = useState(false);
  const [released, setReleased] = useState(false);
  if (status === 'anonymous' && !sawAnonymous) setSawAnonymous(true);

  useEffect(() => {
    if (status !== 'authenticated' || !sawAnonymous) return;
    const id = setTimeout(() => {
      setReleased(true);
    }, SIGN_IN_HOLD_MS);
    return () => {
      clearTimeout(id);
    };
  }, [status, sawAnonymous]);

  if (status === 'loading') return <FullPageStatus label="checking your session" />;
  if (status === 'authenticated' && (!sawAnonymous || released)) return <Navigate to="/" replace />;
  return <Outlet />;
}
