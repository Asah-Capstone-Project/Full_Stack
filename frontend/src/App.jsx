import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import MainLayout from './components/layout/MainLayout';
import { AuthProvider, ProtectedRoute } from './context/AuthContext';
import AssistantPage from './pages/AssistantPage';
import DashboardPage from './pages/DashboardPage';
import HistoryPage from './pages/HistoryPage';
import LoginPage from './pages/LoginPage';
import PredictionPage from './pages/PredictionPage';
import SalesDataPage from './pages/SalesDataPage';

const ENABLE_AI_ASSISTANT =
  import.meta.env.VITE_ENABLE_AI_ASSISTANT !== 'false';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route
            element={
              <ProtectedRoute>
                <MainLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="/data-penjualan" element={<SalesDataPage />} />
            <Route path="/prediksi" element={<PredictionPage />} />
            <Route path="/riwayat" element={<HistoryPage />} />
            {ENABLE_AI_ASSISTANT && (
              <Route path="/asisten-ai" element={<AssistantPage />} />
            )}
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
