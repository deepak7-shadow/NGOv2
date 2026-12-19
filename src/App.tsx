import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { ProtectedRoute } from './components/ProtectedRoute';
import { isSupabaseConfigured } from './lib/supabase';
import { AdminDashboard } from './pages/AdminDashboard';
import {
  AuthCallbackPage,
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
} from './pages/AuthPages';
import { DonorDashboard } from './pages/DonorDashboard';
import {
  CampaignDetailsPage,
  ExploreCampaignsPage,
  ExploreNgosPage,
  NgoDetailsPage,
} from './pages/ExplorePages';
import { HomePage } from './pages/HomePage';
import { NgoDashboard } from './pages/NgoDashboard';
import { AdminCoordinationPage } from './pages/coordination/AdminCoordinationPage';
import { ExploreNeedsPage } from './pages/coordination/ExploreNeedsPage';
import { FulfilmentTrackingPage } from './pages/coordination/FulfilmentTrackingPage';
import { NgoCoordinationPage } from './pages/coordination/NgoCoordinationPage';

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <div className="flex min-h-screen flex-col bg-[#FBF7FF] text-[#191322]">
          {!isSupabaseConfigured() && (
            <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-center text-xs font-semibold text-amber-800">
              Supabase environment variables (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) are not configured on this deployment yet.
            </div>
          )}
          <Navbar />
        <main className="flex-1">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
            <Route path="/auth/callback" element={<AuthCallbackPage />} />

            <Route path="/ngos" element={<ExploreNgosPage />} />
            <Route path="/ngos/:id" element={<NgoDetailsPage />} />
            <Route path="/campaigns" element={<ExploreCampaignsPage />} />
            <Route path="/campaigns/:id" element={<CampaignDetailsPage />} />

            <Route
              path="/donor/dashboard"
              element={
                <ProtectedRoute allowedRoles={['DONOR']}>
                  <DonorDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ngo/dashboard"
              element={
                <ProtectedRoute allowedRoles={['NGO']}>
                  <NgoDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/dashboard"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />

            {/* Community Need Coordination Engine Routes */}
            <Route path="/coordination/needs" element={<ExploreNeedsPage />} />
            <Route
              path="/coordination/fulfilment/:contributionId"
              element={
                <ProtectedRoute>
                  <FulfilmentTrackingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/coordination/ngo"
              element={
                <ProtectedRoute allowedRoles={['NGO']}>
                  <NgoCoordinationPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/coordination/admin"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <AdminCoordinationPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
          <Footer />
        </div>
      </BrowserRouter>
    </ErrorBoundary>
  );
};

export default App;
