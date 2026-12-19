import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import CoastalMapPage from './pages/CoastalMapPage';
import CatchReportsPage from './pages/CatchReportsPage';
import CellsPage from './pages/CellsPage';
import UsersPage from './pages/UsersPage';
import OfficersPage from './pages/OfficersPage';
import DataHealthPage from './pages/DataHealthPage';
import PriceStatusPage from './pages/PriceStatusPage';
import SettingsPage from './pages/SettingsPage';
import SOSPage from './pages/SOSPage';
import SchemesPage from './pages/SchemesPage';
import NotificationsPage from './pages/NotificationsPage';
import AuditLogsPage from './pages/AuditLogsPage';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', flexDirection: 'column', gap: 16 }}>
        <img src="/logo1.png" alt="OceanConnect" style={{ width: 64, height: 64, objectFit: 'contain' }} />
        <div className="spinner" />
        <span style={{ color: 'var(--color-text-muted)', fontSize: 14 }}>Loading OceanConnect...</span>
      </div>
    );
  }
  return user ? children : <Navigate to="/login" replace />;
}

function AppRoutes() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <LoginPage />} />
      <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="coastal-map" element={<CoastalMapPage />} />
        <Route path="catch-reports" element={<CatchReportsPage />} />
        <Route path="cells" element={<CellsPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="officers" element={<OfficersPage />} />
        <Route path="data-health" element={<DataHealthPage />} />
        <Route path="price-status" element={<PriceStatusPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="sos" element={<SOSPage />} />
        <Route path="schemes" element={<SchemesPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="audit-logs" element={<AuditLogsPage />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
