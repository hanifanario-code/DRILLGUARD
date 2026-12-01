import { useEffect, type ReactNode } from 'react';
import { HashRouter, MemoryRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';

/** Build Artifact memakai router memori (link Artifact tidak membawa path #/...). */
const Router = import.meta.env.VITE_ROUTER === 'memory' ? MemoryRouter : HashRouter;
import { AppLayout } from './components/Layout';
import { useAuth } from './store/auth';
import { useUi } from './store/ui';
import LoginPage from './pages/Login';
import WelcomePage from './pages/Welcome';
import DashboardPage from './pages/Dashboard';
import MonitoringPage from './pages/Monitoring';
import PredictionPage from './pages/Prediction';
import AlertsPage from './pages/Alerts';
import MitigationPage from './pages/Mitigation';
import ImpactPage from './pages/Impact';
import HssePage from './pages/Hsse';
import DataPage from './pages/DataModel';
import GuidePage from './pages/Guide';
import EvaluationPage from './pages/Evaluation';
import WatchModePage from './pages/WatchMode';

function RequireAuth({ children }: { children: ReactNode }) {
  const user = useAuth((s) => s.user);
  const loc = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  return <>{children}</>;
}

function ThemeSync() {
  const theme = useUi((s) => s.theme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  return null;
}

export default function App() {
  return (
    <Router>
      <ThemeSync />
      <Routes>
        <Route path="/login" element={<LoginPage mode="login" />} />
        <Route path="/daftar" element={<LoginPage mode="register" />} />
        {/* Mode Jam dibuka di HP pekerja lewat tautan kanal; tidak perlu login */}
        <Route path="/jam" element={<WatchModePage />} />
        <Route
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route path="/selamat-datang" element={<WelcomePage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/monitoring" element={<MonitoringPage />} />
          <Route path="/prediksi" element={<PredictionPage />} />
          <Route path="/peringatan" element={<AlertsPage />} />
          <Route path="/evaluasi" element={<EvaluationPage />} />
          <Route path="/mitigasi" element={<MitigationPage />} />
          <Route path="/dampak" element={<ImpactPage />} />
          <Route path="/hsse" element={<HssePage />} />
          <Route path="/data" element={<DataPage />} />
          <Route path="/panduan" element={<GuidePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/selamat-datang" replace />} />
      </Routes>
    </Router>
  );
}
