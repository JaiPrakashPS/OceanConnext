import React, { useState } from 'react';
import { Sun, Moon, ShieldCheck, Sliders } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'admin';

  const [minTrips, setMinTrips] = useState(5);
  const [minDevices, setMinDevices] = useState(3);
  const [borderBufferKm, setBorderBufferKm] = useState(10);
  const [changeLog, setChangeLog] = useState([
    { at: '2026-12-18 09:00', by: 'System Default', note: 'Initial evidence thresholds (5 trips, 3 devices, 10 km IMBL buffer)' },
  ]);

  const handleSave = (e) => {
    e.preventDefault();
    setChangeLog((prev) => [
      {
        at: new Date().toLocaleString(),
        by: user?.name || 'Admin',
        note: `Updated thresholds: ${minTrips} trips, ${minDevices} devices, ${borderBufferKm} km buffer`,
      },
      ...prev,
    ]);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 820 }}>
      {/* Theme Toggle */}
      <div className="ds-card">
        <h3 style={{ fontSize: 16, marginBottom: 8 }}>Appearance Theme</h3>
        <p style={{ color: 'var(--color-text-muted)', fontSize: 14, margin: '0 0 14px' }}>
          Choose between Deep Sea (low-light chart room dark mode) and Shore (daylight mode).
        </p>
        <div style={{ display: 'flex', gap: 12 }}>
          <button
            className={`ds-btn ${theme === 'deep-sea' ? 'ds-btn-primary' : ''}`}
            onClick={() => setTheme('deep-sea')}
          >
            <Moon size={16} /> Deep Sea (Dark)
          </button>
          <button
            className={`ds-btn ${theme === 'shore' ? 'ds-btn-primary' : ''}`}
            onClick={() => setTheme('shore')}
          >
            <Sun size={16} /> Shore (Light)
          </button>
        </div>
      </div>

      {/* Evidence & Border Thresholds */}
      <form className="ds-card" onSubmit={handleSave}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <Sliders size={18} color="var(--color-accent)" />
          <h3 style={{ fontSize: 16 }}>Evidence & Border Suppression Thresholds</h3>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 16 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--color-text-muted)' }}>
            Min Real Trips (Community)
            <input
              type="number"
              className="ds-input tabular"
              value={minTrips}
              disabled={!isSuperAdmin}
              onChange={(e) => setMinTrips(Number(e.target.value))}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--color-text-muted)' }}>
            Min Distinct Devices
            <input
              type="number"
              className="ds-input tabular"
              value={minDevices}
              disabled={!isSuperAdmin}
              onChange={(e) => setMinDevices(Number(e.target.value))}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--color-text-muted)' }}>
            IMBL Border Buffer (km)
            <input
              type="number"
              className="ds-input tabular"
              value={borderBufferKm}
              disabled={!isSuperAdmin}
              onChange={(e) => setBorderBufferKm(Number(e.target.value))}
            />
          </label>
        </div>

        {isSuperAdmin ? (
          <button type="submit" className="ds-btn ds-btn-primary">
            <ShieldCheck size={15} /> Save Thresholds
          </button>
        ) : (
          <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Read-only for Officer accounts.</span>
        )}
      </form>

      {/* Change Log */}
      <div className="ds-card">
        <h3 style={{ fontSize: 16, marginBottom: 10 }}>Configuration Change Log</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {changeLog.map((c, idx) => (
            <div key={idx} style={{ fontSize: 13, color: 'var(--color-text-muted)', padding: '8px 0', borderBottom: '1px solid var(--color-border)' }}>
              <strong style={{ color: 'var(--color-text)' }}>{c.at}</strong> · {c.by} — {c.note}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
