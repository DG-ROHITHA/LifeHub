import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './app/ErrorBoundary';
import { ThemeProvider } from './app/ThemeContext';
import { AppShell } from './app/AppShell';
import { NotFoundPage } from './app/NotFoundPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { RoadmapPage } from './features/roadmap/RoadmapPage';
import { SettingsPage } from './features/settings/SettingsPage';

// Lazy-loaded feature modules: only downloaded when opened.
const HabitsPage = lazy(() => import('./features/habits/HabitsPage'));
const CuriosityLabPage = lazy(() => import('./features/curiosity/CuriosityLabPage'));
const RebootPage = lazy(() => import('./features/reboot/RebootPage'));
const DocumentReaderPage = lazy(() => import('./features/document-reader/DocumentReaderPage'));
const DropPage = lazy(() => import('./features/drop/DropPage'));
const LibraryPage = lazy(() => import('./features/library/LibraryPage'));

function RouteFallback() {
  return (
    <p style={{ color: 'var(--color-text-muted)', padding: '1.5rem 0' }}>
      Loading module...
    </p>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <BrowserRouter>
          <AppShell>
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/habits" element={<HabitsPage />} />
                <Route path="/reboot" element={<RebootPage />} />
                <Route path="/reader" element={<DocumentReaderPage />} />
                <Route path="/drop" element={<DropPage />} />
                <Route path="/library" element={<LibraryPage />} />
                <Route path="/curiosity" element={<CuriosityLabPage />} />
                <Route path="/roadmap" element={<RoadmapPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </AppShell>
        </BrowserRouter>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
