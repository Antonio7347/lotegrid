import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { MotionConfig } from "motion/react";
import { AuthProvider } from "@/context/AuthContext";
import { ToastProvider } from "@/components/ui/toast";
import { ErrorBoundary } from "@/components/layout/ErrorBoundary";
import { AppShell } from "@/components/layout/AppShell";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { FeedPage } from "@/features/feed/FeedPage";
import { PoolDetailPage } from "@/features/pool-detail/PoolDetailPage";
import { AuthPage } from "@/features/auth/AuthPage";
import { WalletPage } from "@/features/wallet/WalletPage";
import { SupplierStudioPage } from "@/features/supplier/SupplierStudioPage";
import { CommunityNewPage } from "@/features/community/CommunityNewPage";
import { AdminConsolePage } from "@/features/admin/AdminConsolePage";
import { ProfilePage } from "@/features/profile/ProfilePage";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);
  return null;
}

export function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <ScrollToTop />
          <ToastProvider>
            <AuthProvider>
              <AppShell>
                <Routes>
                  <Route path="/" element={<FeedPage />} />
                  <Route path="/pools/:id" element={<PoolDetailPage />} />
                  <Route path="/auth" element={<AuthPage />} />
                  <Route
                    path="/wallet"
                    element={
                      <ProtectedRoute allowedRoles={["MERCHANT", "SUPPLIER", "ADMIN"]}>
                        <WalletPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/community/new"
                    element={
                      <ProtectedRoute allowedRoles={["MERCHANT"]}>
                        <CommunityNewPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/supplier/studio"
                    element={
                      <ProtectedRoute allowedRoles={["SUPPLIER", "ADMIN"]}>
                        <SupplierStudioPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin"
                    element={
                      <ProtectedRoute allowedRoles={["ADMIN"]}>
                        <AdminConsolePage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/profile"
                    element={
                      <ProtectedRoute allowedRoles={["MERCHANT", "SUPPLIER", "ADMIN"]}>
                        <ProfilePage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </AppShell>
            </AuthProvider>
          </ToastProvider>
        </BrowserRouter>
      </MotionConfig>
    </ErrorBoundary>
  );
}

export default App;
