import { type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  BookOpen,
  CheckSquare,
  Compass,
  FileText,
  FlaskConical,
  Home,
  Moon,
  Send,
  Settings,
  Sparkles,
  Sun,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useTheme } from './ThemeContext';
import { useOnlineStatus } from '../shared/hooks/useOnlineStatus';
import { StatusBadge } from '../shared/components/StatusBadge';
import styles from './AppShell.module.css';

const SIDEBAR_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/habits', label: 'Planner', icon: CheckSquare, end: false },
  { to: '/reboot', label: 'Reboot', icon: Sparkles, end: false },
  { to: '/curiosity', label: 'Curiosity Lab', icon: FlaskConical, end: false },
  { to: '/library', label: 'Library', icon: BookOpen, end: false },
  { to: '/drop', label: 'LifeHub Drop', icon: Send, end: false },
  { to: '/reader', label: 'Doc Reader', icon: FileText, end: false },
  { to: '/settings', label: 'Settings', icon: Settings, end: false },
] as const;

const MOBILE_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/habits', label: 'Planner', icon: CheckSquare, end: false },
  { to: '/curiosity', label: 'Explore', icon: FlaskConical, end: false },
  { to: '/library', label: 'Library', icon: BookOpen, end: false },
  { to: '/drop', label: 'Drop', icon: Send, end: false },
] as const;

function getPageTitle(pathname: string): string {
  if (pathname === '/') return 'LifeHub';
  if (pathname.startsWith('/habits')) return 'Habits, Routines & Planner';
  if (pathname.startsWith('/reboot')) return 'LifeHub Reboot';
  if (pathname.startsWith('/curiosity')) return 'Curiosity Lab';
  if (pathname.startsWith('/reader')) return 'Document Reader';
  if (pathname.startsWith('/library')) return 'Library, Books & News';
  if (pathname.startsWith('/drop')) return 'LifeHub Drop';
  if (pathname.startsWith('/roadmap')) return 'Modules';
  if (pathname.startsWith('/settings')) return 'Settings';
  return 'LifeHub';
}

export function AppShell({ children }: { children: ReactNode }) {
  const { resolvedTheme, toggleQuickTheme } = useTheme();
  const isOnline = useOnlineStatus();
  const location = useLocation();
  const pageTitle = getPageTitle(location.pathname);

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar} aria-label="Primary">
        <div className={styles.brandDesktop}>
          <span className={styles.brandMark} aria-hidden="true">
            <Compass size={18} />
          </span>
          <div>
            <div className={styles.brandName}>LifeHub</div>
            <div className={styles.brandTag}>Cozy Personal Hub</div>
          </div>
        </div>

        <nav className={styles.sidebarNav}>
          {SIDEBAR_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `${styles.sidebarLink} ${isActive ? styles.sidebarLinkActive : ''}`
              }
            >
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className={styles.sidebarFooter}>
          <span className={styles.sidebarFooterTitle}>LifeHub v1.0</span>
          <span className={styles.sidebarFooterText}>
            Local-first, zero ads, zero tracking.
          </span>
        </div>
      </aside>

      <div className={styles.mainColumn}>
        <header className={styles.topbar}>
          <div className={styles.brandMobile}>
            <span className={styles.brandMark} aria-hidden="true">
              <Compass size={17} />
            </span>
            <span>{pageTitle}</span>
          </div>

          <h1 className={styles.topbarTitle}>{pageTitle}</h1>

          <div className={styles.topbarActions}>
            <StatusBadge tone={isOnline ? 'success' : 'warning'}>
              {isOnline ? <Wifi size={13} aria-hidden="true" /> : <WifiOff size={13} aria-hidden="true" />}
              <span>{isOnline ? 'Online' : 'Offline'}</span>
            </StatusBadge>

            <NavLink to="/settings" className={styles.iconButton} aria-label="Settings" title="Settings">
              <Settings size={18} aria-hidden="true" />
            </NavLink>

            <button
              type="button"
              className={styles.iconButton}
              onClick={toggleQuickTheme}
              aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
              title={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {resolvedTheme === 'dark' ? (
                <Sun size={18} aria-hidden="true" />
              ) : (
                <Moon size={18} aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        <main className={styles.content}>{children}</main>
      </div>

      <nav className={styles.bottomNav} aria-label="Mobile navigation">
        {MOBILE_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `${styles.bottomNavLink} ${isActive ? styles.bottomNavLinkActive : ''}`
            }
          >
            <Icon size={20} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
