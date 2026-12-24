import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "@/app/components/AppLayout";
import { AnalyticsPage } from "@/app/pages/AnalyticsPage";
import { DashboardPage } from "@/app/pages/DashboardPage";
import { DrillingPage } from "@/app/pages/DrillingPage";
import { FormationsPage } from "@/app/pages/FormationsPage";
import { MateriPage } from "@/app/pages/MateriPage";
import { OnboardingPage } from "@/app/pages/OnboardingPage";
import { TryoutBundlePage } from "@/app/pages/TryoutBundlePage";
import { TryoutHistoryPage } from "@/app/pages/TryoutHistoryPage";
import { TryoutPage } from "@/app/pages/TryoutPage";
import { TryoutPembahasanPage } from "@/app/pages/TryoutPembahasanPage";
import { TryoutResultPage } from "@/app/pages/TryoutResultPage";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
      disableTransitionOnChange
    >
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={200}>
          <HashRouter>
            <AppLayout>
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
                <Route path="/tryout/hasil/:packageId" element={<TryoutResultPage />} />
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
            </AppLayout>
          </HashRouter>
          <Toaster position="bottom-right" richColors closeButton />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
