import React, { useState } from 'react';
import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Compass,
  Map as MapIcon,
  Fish,
  Grid,
  Anchor,
  ShieldCheck,
  Database,
  Settings,
  Bell,
  Siren,
  Landmark,
  Megaphone,
  ClipboardList,
  IndianRupee,
  Search,
  Sun,
  Moon,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  FlaskConical,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import styles from './Layout.module.css';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Overview', Icon: Compass },
  { to: '/coastal-map', label: 'Coastal Map', Icon: MapIcon },
  { to: '/catch-reports', label: 'Catch Reports', Icon: Fish },
  { to: '/cells', label: 'Cells', Icon: Grid },
  { to: '/users', label: 'Crew and Boats', Icon: Anchor },
  { to: '/officers', label: 'Officers', Icon: ShieldCheck },
  { to: '/sos', label: 'Emergency Alerts', Icon: Siren },
  { to: '/schemes', label: 'Gov. Schemes', Icon: Landmark },
  { to: '/notifications', label: 'Broadcasts', Icon: Megaphone },
  { to: '/data-health', label: 'Data Health', Icon: Database },
  { to: '/price-status', label: 'FMPIS Prices', Icon: IndianRupee },
  { to: '/audit-logs', label: 'Audit Logs', Icon: ClipboardList },
  { to: '/settings', label: 'Settings', Icon: Settings },
];

const PAGE_TITLES = {
  '/dashboard': 'Overview',
  '/coastal-map': 'Coastal Map',
  '/catch-reports': 'Catch Reports',
  '/cells': 'Grid Cells',
  '/users': 'Crew and Boats',
  '/officers': 'Officers',
  '/sos': 'Emergency Alerts (SOS)',
  '/schemes': 'Government Schemes',
  '/notifications': 'Broadcasts & Alerts',
  '/data-health': 'Data Health',
  '/price-status': 'FMPIS Daily Price Status',
  '/audit-logs': 'Audit Logs',
  '/settings': 'Settings',
};

export default function Layout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme, dataHealth, globalSearch, setGlobalSearch } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const title = PAGE_TITLES[location.pathname] || 'Ocean Connect';

  const lastAggDate = dataHealth.lastAggregation ? new Date(dataHealth.lastAggregation) : null;
  const hoursOld = lastAggDate ? (Date.now() - lastAggDate.getTime()) / (1000 * 60 * 60) : 0;
  const isStale = lastAggDate ? hoursOld > 12 : false;

  return (
    <div className={styles.shell}>
      {/* Sidebar */}
      <aside className={`${styles.sidebar} ${collapsed ? styles.sidebarCollapsed : ''}`}>
        <div className={styles.brand}>
          <div className={styles.logoMark} aria-hidden="true">
            <img src="/logo1.png" alt="Ocean Connect" style={{ width: 28, height: 28, objectFit: 'contain' }} />
          </div>
          {!collapsed && (
            <div className={styles.brandText}>
              <span className={styles.brandName}>Ocean Connect</span>
              <span className={styles.brandSub}>Fisheries Chart Room</span>
            </div>
          )}
          <button
            className={styles.collapseBtn}
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>

        <nav className={styles.nav} aria-label="Primary navigation">
          {NAV_ITEMS.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => `${styles.navItem} ${isActive ? styles.navItemActive : ''}`}
              title={collapsed ? label : undefined}
            >
              <Icon size={20} aria-hidden="true" />
              {!collapsed && <span>{label}</span>}
            </NavLink>
          ))}
        </nav>

        <div className={styles.sidebarFooter}>
          {!collapsed && (
            <div className={styles.userBox}>
              <div className={styles.userName}>{user?.name || 'Admin Officer'}</div>
              <div className={styles.userRole}>{user?.role || 'admin'}</div>
            </div>
          )}
          <button
            className="ds-btn"
            style={{ width: '100%', justifyContent: collapsed ? 'center' : 'flex-start' }}
            onClick={() => { logout(); navigate('/login'); }}
            title="Sign out"
          >
            <LogOut size={16} />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className={styles.mainWrap}>
        {/* Top Bar */}
        <header className={styles.topbar}>
          <h1 className={styles.pageTitle}>{title}</h1>

          <div className={styles.topControls}>
            <div className={styles.searchWrap}>
              <Search size={15} color="var(--color-text-muted)" />
              <input
                type="search"
                className={styles.searchInput}
                placeholder="Search boat, officer, or cell ID..."
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                aria-label="Global search"
              />
            </div>

            <button
              className="ds-btn"
              onClick={toggleTheme}
              aria-label="Toggle Deep Sea or Shore theme"
              title={`Switch to ${theme === 'deep-sea' ? 'Shore (Light)' : 'Deep Sea (Dark)'}`}
            >
              {theme === 'deep-sea' ? <Sun size={16} /> : <Moon size={16} />}
              <span>{theme === 'deep-sea' ? 'Shore' : 'Deep Sea'}</span>
            </button>

            <button
              className="ds-btn"
              onClick={() => navigate('/sos')}
              aria-label="SOS and notifications"
              title="View SOS & Alerts"
            >
              <Bell size={16} />
            </button>
          </div>
        </header>

        {/* Global Status Strip (Section 7.3) */}
        <div
          className={`${styles.statusStrip} ${isStale ? styles.statusStripStale : ''}`}
          role="status"
          aria-live="polite"
        >
          <div className={styles.stripGroup}>
            {dataHealth.hasSynthetic ? (
              <span className="ds-chip ds-chip-test">
                <FlaskConical size={13} />
                <span>Real + Test data ({dataHealth.syntheticCount} synthetic)</span>
              </span>
            ) : (
              <span className="ds-chip ds-chip-community">
                <CheckCircle2 size={13} />
                <span>Real only ({dataHealth.realCount} reports)</span>
              </span>
            )}

            <span className={styles.stripItem}>
              <Clock size={14} />
              <span>
                Last aggregation:{' '}
                <strong className="tabular">
                  {lastAggDate ? lastAggDate.toLocaleString() : 'Pending'}
                </strong>{' '}
                ({dataHealth.jobVersion})
                {isStale && ' — Stale (>12h)'}
              </span>
            </span>
          </div>

          <div className={styles.stripGroup}>
            <span className="ds-chip ds-chip-suppressed">
              <ShieldCheck size={13} />
              <span>Border suppression: Enabled (10 km IMBL)</span>
            </span>
          </div>
        </div>

        {/* Content Area (12-column max 1440px) */}
        <main className={styles.content}>
          <div className={styles.container}>
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
