import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AlertTriangle, ExternalLink, X } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GeminiAssistantWidget } from './components/GeminiAssistantWidget';
import { Navbar } from './components/Navbar';
import { AppProvider, useApp } from './contexts/AppContext';
import { AdminPortalPage } from './pages/AdminPortalPage';
import { FarmerPortalPage } from './pages/FarmerPortalPage';
import { HomePage } from './pages/HomePage';
import { OwnerPortalPage } from './pages/OwnerPortalPage';

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
};

const AppShell: React.FC = () => {
  const {
    mapsQuotaExceeded,
    setMapsQuotaExceeded,
    firestoreUnavailable,
    setFirestoreUnavailable,
    language,
  } = useApp();

  return (
    <div className="min-h-screen bg-[#F8FAF8] text-stone-900 flex flex-col">
      <ScrollToTop />

      {firestoreUnavailable && (
        <div
          role="alert"
          className="bg-amber-50 border-b border-amber-300 text-amber-950 px-4 py-3"
        >
          <div className="max-w-7xl mx-auto flex items-start sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
              <p>
                Cloud Firestore is temporarily unreachable. Please verify your internet connection and reload the page.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFirestoreUnavailable(false)}
              aria-label="Dismiss Firestore setup notice"
              className="p-1 text-amber-800 hover:bg-amber-100 rounded-md shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {mapsQuotaExceeded && (
        <div
          role="alert"
          className="sticky top-0 z-50 bg-amber-50 border-b border-amber-300 text-amber-950 px-4 py-3"
        >
          <div className="max-w-7xl mx-auto flex items-start sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
              <p>
                {language === 'te'
                  ? 'Google Maps డెమో కీ కోటా పరిమితి చేరింది. మ్యాప్‌లు, స్థల శోధన మరియు రూట్ ఫీచర్‌లను కొనసాగించడానికి మీ సొంత Google Cloud API కీని కాన్ఫిగర్ చేయండి.'
                  : 'Google Maps demo key quota has been reached. Configure your own Google Cloud Maps API key to continue using interactive maps, place autocomplete, and driving routes.'}{' '}
                <a
                  href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold underline text-amber-900 hover:text-amber-700"
                >
                  <span>{language === 'te' ? 'మరింత తెలుసుకోండి' : 'Learn how to fix quota errors'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMapsQuotaExceeded(false)}
              aria-label="Dismiss maps quota alert"
              className="p-1 text-amber-800 hover:bg-amber-100 rounded-md shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <Navbar />

      <div className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/farmer-portal" element={<FarmerPortalPage />} />
          <Route path="/owner-portal" element={<OwnerPortalPage />} />
          <Route path="/admin-portal" element={<AdminPortalPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>

      <GeminiAssistantWidget />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <BrowserRouter>
          <AppShell />
        </BrowserRouter>
      </AppProvider>
    </ErrorBoundary>
  );
}
