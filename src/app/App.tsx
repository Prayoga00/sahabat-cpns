import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { type ReactNode, useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { AppLayout } from "@/app/components/AppLayout";
import {
  consumeGoogleOAuthCallbackIfPresent,
  fetchCurrentSession,
} from "@/app/lib/auth-client";
import { buildLoginRedirectUrl } from "@/app/lib/auth-redirect";
import { setActiveScopeUser, subscribeUnauthorized } from "@/app/lib/auth-scope";
import { getClientRuntimeEnv } from "@/app/lib/exam-helpers";
import { AnalyticsPage } from "@/app/pages/AnalyticsPage";
import { DashboardPage } from "@/app/pages/DashboardPage";
import { DrillingPage } from "@/app/pages/DrillingPage";
import { FormationsPage } from "@/app/pages/FormationsPage";
import { LoginPage } from "@/app/pages/LoginPage";
import { MateriPage } from "@/app/pages/MateriPage";
import { OnboardingPage } from "@/app/pages/OnboardingPage";
import { PaketPage } from "@/app/pages/PaketPage";
import { TryoutBundlePage } from "@/app/pages/TryoutBundlePage";
import { TryoutDetailPage } from "@/app/pages/TryoutDetailPage";
import { TryoutHistoryPage } from "@/app/pages/TryoutHistoryPage";
import { TryoutPage } from "@/app/pages/TryoutPage";
import { TryoutPembahasanPage } from "@/app/pages/TryoutPembahasanPage";
import { TryoutResultPage } from "@/app/pages/TryoutResultPage";
import { Toaster } from "@/components/ui/sonner";
import { Spinner } from "@/components/ui/spinner";
import { TooltipProvider } from "@/components/ui/tooltip";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

async function fetchPortalSessionWithOAuthCallback() {
  const search = window.location.search;
  const hash = window.location.hash;
  if (search.includes("code=") || hash.includes("access_token=")) {
    try {
      const oauthOutcome = await consumeGoogleOAuthCallbackIfPresent();
      if (oauthOutcome) {
        if (oauthOutcome.authenticated) {
          return {
            authenticated: true as const,
            googleOAuthEnabled: true,
            aal: oauthOutcome.aal ?? ("aal1" as const),
            mfaEnabled:
              oauthOutcome.mfaEnabled ?? oauthOutcome.aal === "aal2",
            user: oauthOutcome.user,
            appliedRegulation: oauthOutcome.appliedRegulation,
            authMode: "supabase" as const,
          };
        }
        if (oauthOutcome.mfaRequired) {
          return {
            authenticated: false as const,
            mfaRequired: true as const,
            mfaFactorId: oauthOutcome.mfaFactorId,
            pendingEmail: oauthOutcome.pendingEmail,
            googleOAuthEnabled: true,
            user: null,
            appliedRegulation: null,
            authMode: "supabase" as const,
          };
        }
      }
    } catch {
      // Fall through to normal session check
    }
  }
  return fetchCurrentSession();
}

function useUnauthorizedRedirectEffect() {
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();

  useEffect(() => {
    return subscribeUnauthorized(() => {
      setActiveScopeUser(null);
      qc.setQueryData(["auth-session"], {
        authenticated: false,
        user: null,
        appliedRegulation: null,
        authMode: "supabase",
      });
      navigate(
        buildLoginRedirectUrl(`${location.pathname}${location.search}`, {
          expired: true,
        }),
        { replace: true }
      );
    });
  }, [location.pathname, location.search, navigate, qc]);
}

function PortalAuthGuard({ children }: { children: ReactNode }) {
  const location = useLocation();

  const { data: session, isLoading } = useQuery({
    queryKey: ["auth-session"],
    queryFn: fetchPortalSessionWithOAuthCallback,
    staleTime: 30_000,
    retry: false,
  });

  useUnauthorizedRedirectEffect();

  if (isLoading) {
    return (
      <div className="min-h-dvh bg-background text-foreground flex flex-col items-center justify-center gap-3 p-6">
        <Spinner className="size-6 text-primary" />
        <p className="text-sm font-medium text-muted-foreground">
          Memeriksa sesi akun portal...
        </p>
      </div>
    );
  }

  if (!session?.authenticated) {
    return (
      <Navigate
        to={buildLoginRedirectUrl(`${location.pathname}${location.search}`)}
        replace
      />
    );
  }

  return <AppLayout>{children}</AppLayout>;
}

function OptionalPortalPricingRoute() {
  const { data: session, isLoading } = useQuery({
    queryKey: ["auth-session"],
    queryFn: fetchPortalSessionWithOAuthCallback,
    staleTime: 30_000,
    retry: false,
  });

  useUnauthorizedRedirectEffect();

  if (isLoading) {
    return (
      <div className="min-h-dvh bg-background text-foreground flex flex-col items-center justify-center gap-3 p-6">
        <Spinner className="size-6 text-primary" />
        <p className="text-sm font-medium text-muted-foreground">
          Memuat halaman paket belajar...
        </p>
      </div>
    );
  }

  if (session?.authenticated) {
    return (
      <AppLayout>
        <PaketPage isAuthenticated />
      </AppLayout>
    );
  }

  return <PaketPage isAuthenticated={false} />;
}

function resolveAppBasename(): string {
  const rawBase = getClientRuntimeEnv().BASE_URL ?? "/";
  const cleanBase = rawBase.endsWith("/") ? rawBase.slice(0, -1) : rawBase;
  return `${cleanBase}/app`;
}

function ScrollToTopOnRouteChange() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);
  return null;
}

export function App() {
  const basename = resolveAppBasename();

  useEffect(() => {
    const hash = window.location.hash;
    if (hash.startsWith("#/")) {
      const target = `${basename}${hash.slice(1)}`;
      window.history.replaceState(null, "", target);
    }
  }, [basename]);

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
      disableTransitionOnChange
    >
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={200}>
          <BrowserRouter basename={basename}>
            <ScrollToTopOnRouteChange />
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<LoginPage />} />
              <Route path="/paket" element={<OptionalPortalPricingRoute />} />
              <Route path="/pricing" element={<OptionalPortalPricingRoute />} />
              <Route
                path="/*"
                element={
                  <PortalAuthGuard>
                    <Routes>
                      <Route path="/" element={<Navigate to="/dashboard" replace />} />
                      <Route path="/dashboard" element={<DashboardPage />} />
                      <Route path="/onboarding" element={<OnboardingPage />} />
                      <Route path="/materi" element={<MateriPage />} />
                      <Route path="/materi/:slug" element={<MateriPage />} />
                      <Route path="/tryout" element={<TryoutPage />} />
                      <Route
                        path="/tryout/bundling/:bundleId"
                        element={<TryoutBundlePage />}
                      />
                      <Route path="/tryout/riwayat" element={<TryoutHistoryPage />} />
                      <Route
                        path="/tryout/detail/:packageId"
                        element={<TryoutDetailPage />}
                      />
                      <Route
                        path="/tryout/hasil/:packageId"
                        element={<TryoutResultPage />}
                      />
                      <Route
                        path="/tryout/hasil/:packageId/:attemptId"
                        element={<TryoutResultPage />}
                      />
                      <Route
                        path="/tryout/pembahasan/:attemptId"
                        element={<TryoutPembahasanPage />}
                      />
                      <Route path="/tryout/:packageId" element={<TryoutPage />} />
                      <Route path="/drilling" element={<DrillingPage />} />
                      <Route path="/drilling/:sessionId" element={<DrillingPage />} />
                      <Route path="/analisa" element={<AnalyticsPage />} />
                      <Route path="/analisa/:attemptId" element={<AnalyticsPage />} />
                      <Route path="/formasi" element={<FormationsPage />} />
                      <Route
                        path="*"
                        element={<Navigate to="/dashboard" replace />}
                      />
                    </Routes>
                  </PortalAuthGuard>
                }
              />
            </Routes>
          </BrowserRouter>
          <Toaster position="bottom-right" richColors closeButton />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
