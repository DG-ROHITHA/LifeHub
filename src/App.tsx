import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './app/ErrorBoundary';
import { ThemeProvider } from './app/ThemeContext';
import { AppShell } from './app/AppShell';
import { NotFoundPage } from './app/NotFoundPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { RoadmapPage } from './features/roadmap/RoadmapPage';
import { SettingsPage } from './features/settings/SettingsPage';

export function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <BrowserRouter>
          <AppShell>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/roadmap" element={<RoadmapPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </AppShell>
        </BrowserRouter>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
