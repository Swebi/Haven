import { MotionConfig } from 'motion/react';
import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { Toaster } from 'sonner';
import { DemoRoute, HomeRoute, PublicOnlyRoute } from '@/components/routes';
import { useAuth } from '@/context/auth-context';
import { NavigationContext } from '@/context/navigation-context';
import { useTheme } from '@/context/theme-context';
import { AuthPage } from '@/pages/AuthPage';

function ThemedToaster() {
  const { resolved } = useTheme();
  return (
    <Toaster
      theme={resolved}
      position="bottom-right"
      toastOptions={{
        classNames: {
          toast:
            '!rounded-lg !border !border-hairline !bg-popover !text-popover-foreground !shadow-none !font-sans',
          description: '!text-muted-foreground !font-mono !text-xs',
        },
      }}
    />
  );
}

/** Inside the router, in-app links (AppLink, the wordmark, the landing's pills) use it. */
function RouterNavigation({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  return (
    <NavigationContext
      value={(to) => {
        void navigate(to);
      }}
    >
      {children}
    </NavigationContext>
  );
}

/** The app: everything past the landing. Loaded as its own chunk (appChunk.ts). */
export default function App() {
  const { ensureSession } = useAuth();
  // Arriving from the landing, which made no API calls: check the session once.
  useEffect(() => {
    ensureSession();
  }, [ensureSession]);

  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <RouterNavigation>
          <Routes>
            <Route element={<PublicOnlyRoute />}>
              <Route path="/login" element={<AuthPage mode="login" />} />
              <Route path="/register" element={<AuthPage mode="register" />} />
            </Route>
            <Route path="/" element={<HomeRoute />} />
            <Route path="/demo" element={<DemoRoute />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </RouterNavigation>
      </BrowserRouter>
      <ThemedToaster />
    </MotionConfig>
  );
}
