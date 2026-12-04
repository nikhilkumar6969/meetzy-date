import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import Layout from './components/Layout';
import LandingPage from './pages/LandingPage';

const BrowsePage = lazy(() => import('./pages/BrowsePage'));
const CompanionProfilePage = lazy(() => import('./pages/CompanionProfilePage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const ClientDashboard = lazy(() => import('./pages/ClientDashboard'));
const CompanionDashboard = lazy(() => import('./pages/CompanionDashboard'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const HowItWorksPage = lazy(() => import('./pages/HowItWorksPage'));
const TermsPage = lazy(() => import('./pages/TermsPage'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'));

function PageLoader() {
  return (
    <div className="max-w-5xl mx-auto px-4 py-16 text-center text-sm text-[var(--muted)]" role="status">
      Loading Meetzy...
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route element={<Layout />}>
                <Route path="/" element={<LandingPage />} />
                <Route path="/browse" element={<BrowsePage />} />
                <Route path="/how-it-works" element={<HowItWorksPage />} />
                <Route path="/terms" element={<TermsPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="/companions/:id" element={<CompanionProfilePage />} />
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/dashboard/client" element={<ClientDashboard />} />
                <Route path="/dashboard/companion" element={<CompanionDashboard />} />
                <Route path="/dashboard/admin" element={<AdminDashboard />} />
                <Route path="/admin" element={<AdminDashboard />} />
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
