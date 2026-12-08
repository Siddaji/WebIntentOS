import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "./auth/ProtectedRoute";
import { AppShell } from "./components/AppShell";

const LoginPage = lazy(() =>
  import("./pages/LoginPage").then(({ LoginPage }) => ({ default: LoginPage })),
);
const OverviewPage = lazy(() =>
  import("./pages/OverviewPage").then(({ OverviewPage }) => ({
    default: OverviewPage,
  })),
);
const TransactionsPage = lazy(() =>
  import("./pages/TransactionsPage").then(({ TransactionsPage }) => ({
    default: TransactionsPage,
  })),
);
const TransactionDetailPage = lazy(() =>
  import("./pages/TransactionDetailPage").then(
    ({ TransactionDetailPage }) => ({ default: TransactionDetailPage }),
  ),
);
const IntentWorkspacePage = lazy(() =>
  import("./pages/IntentWorkspacePage").then(({ IntentWorkspacePage }) => ({
    default: IntentWorkspacePage,
  })),
);
const ExecutionHistoryPage = lazy(() =>
  import("./pages/ExecutionHistoryPage").then(({ ExecutionHistoryPage }) => ({
    default: ExecutionHistoryPage,
  })),
);
const ExecutionDetailPage = lazy(() =>
  import("./pages/ExecutionDetailPage").then(({ ExecutionDetailPage }) => ({
    default: ExecutionDetailPage,
  })),
);
const ReportsPage = lazy(() =>
  import("./pages/ReportsPage").then(({ ReportsPage }) => ({
    default: ReportsPage,
  })),
);
const ReportDetailPage = lazy(() =>
  import("./pages/ReportDetailPage").then(({ ReportDetailPage }) => ({
    default: ReportDetailPage,
  })),
);
const SettingsPage = lazy(() =>
  import("./pages/SettingsPage").then(({ SettingsPage }) => ({
    default: SettingsPage,
  })),
);

export default function App() {
  return (
    <Suspense
      fallback={
        <div className="auth-resolving" role="status" aria-live="polite">
          Opening WebIntentOS
        </div>
      }
    >
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<AppShell />}>
            <Route index element={<Navigate to="/overview" replace />} />
            <Route path="/overview" element={<OverviewPage />} />
            <Route path="/transactions" element={<TransactionsPage />} />
            <Route
              path="/transactions/:id"
              element={<TransactionDetailPage />}
            />
            <Route element={<ProtectedRoute allowedRoles={["ADMIN", "ANALYST"]} />}>
              <Route path="/intent" element={<IntentWorkspacePage />} />
            </Route>
            <Route path="/executions" element={<ExecutionHistoryPage />} />
            <Route path="/executions/:workflowId" element={<ExecutionDetailPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/reports/:reportId" element={<ReportDetailPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/overview" replace />} />
      </Routes>
    </Suspense>
  );
}
