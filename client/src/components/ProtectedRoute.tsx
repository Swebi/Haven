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

/** Login/register: bounce signed-in users to the ledger. */
export function PublicOnlyRoute() {
  const { status } = useAuth();
  if (status === 'loading') return <FullPageStatus label="checking your session" />;
  if (status === 'authenticated') return <Navigate to="/" replace />;
  return <Outlet />;
}
