import React, { useEffect, useState } from 'react';
import { X, ThumbsUp, ThumbsDown, ShieldCheck, Fish, Anchor, Flag } from 'lucide-react';
import api from '../api/axios';
import StatusChip from './StatusChip';

export default function EvidenceDrawer({ cell, onClose, onFlagUpdated }) {
  const [feedback, setFeedback] = useState({ accurate: 0, notAccurate: 0 });
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!cell?.cell_id) return;
    let active = true;
    setLoading(true);
    Promise.all([
      api.get(`/admin/catches/feedback/${cell.cell_id}`).then((r) => r.data?.data).catch(() => null),
      api.get('/admin/catches/reports', { params: { cell_id: cell.cell_id } }).then((r) => r.data?.data || []).catch(() => []),
    ]).then(([fb, reps]) => {
      if (!active) return;
      if (fb) setFeedback({ accurate: fb.accurate || 0, notAccurate: fb.notAccurate || 0 });
      setReports(reps);
      setLoading(false);
    });
    return () => { active = false; };
  }, [cell?.cell_id]);

  if (!cell) return null;

  const handleFlag = async (uuid, currentStatus) => {
    const next = currentStatus === 'flagged' ? 'valid' : 'flagged';
    try {
      await api.patch(`/catches/${uuid}`, { status: next });
      setReports((prev) => prev.map((r) => (r.uuid === uuid ? { ...r, status: next } : r)));
      if (onFlagUpdated) onFlagUpdated();
    } catch (_) {}
  };

  return (
    <aside
      aria-label="Cell evidence drawer"
      style={{
        position: 'fixed',
        top: 0,
        right: 0,
        bottom: 0,
        width: 420,
        maxWidth: '100vw',
        background: 'var(--color-surface)',
        borderLeft: '1px solid var(--color-border)',
        boxShadow: 'var(--shadow-drawer)',
        zIndex: 90,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div style={{ padding: 20, borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h3 style={{ fontSize: 18 }}>Cell {cell.cell_id}</h3>
          <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
            {cell.species} · {Number(cell.center_lat).toFixed(3)}, {Number(cell.center_lon).toFixed(3)}
          </span>
        </div>
        <button className="ds-btn" style={{ padding: 6 }} onClick={onClose} aria-label="Close drawer">
          <X size={16} />
        </button>
      </div>

      <div style={{ padding: 20, overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Status Chips */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {cell.border_suppressed ? (
            <StatusChip variant="suppressed" label="Border Suppressed (< 10 km IMBL)" />
          ) : cell.confidence === 'community' ? (
            <StatusChip variant="community" label="Community Confidence" />
          ) : (
            <StatusChip variant="limited" label="Limited Data" />
          )}
          {cell.synthetic_weight > 0 && (
            <StatusChip variant="test" label={`Test Data (${Math.round(cell.synthetic_weight * 100)}%)`} />
          )}
        </div>

        {/* Metrics Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div className="ds-card" style={{ padding: 14, background: 'var(--color-surface-2)' }}>
            <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Catch Rate</div>
            <div className="tabular" style={{ fontSize: 22, fontWeight: 600, color: 'var(--color-accent)' }}>
              {cell.border_suppressed ? 'Suppressed' : `${cell.catch_per_hour_kg} kg/hr`}
            </div>
          </div>
          <div className="ds-card" style={{ padding: 14, background: 'var(--color-surface-2)' }}>
            <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>IMBL Distance</div>
            <div className="tabular" style={{ fontSize: 22, fontWeight: 600 }}>
              {cell.border_distance_km != null ? `${cell.border_distance_km} km` : '—'}
            </div>
          </div>
          <div className="ds-card" style={{ padding: 14, background: 'var(--color-surface-2)' }}>
            <div style={{ fontSize: 12, color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
              <Fish size={13} /> Real Trips
            </div>
            <div className="tabular" style={{ fontSize: 20, fontWeight: 600 }}>{cell.real_trips || 0}</div>
          </div>
          <div className="ds-card" style={{ padding: 14, background: 'var(--color-surface-2)' }}>
            <div style={{ fontSize: 12, color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
              <Anchor size={13} /> Boats / Devices
            </div>
            <div className="tabular" style={{ fontSize: 20, fontWeight: 600 }}>{cell.real_devices || 0}</div>
          </div>
        </div>

        {/* Feedback Votes */}
        <div className="ds-card" style={{ padding: 14 }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Fisherman Feedback Votes</div>
          <div style={{ display: 'flex', gap: 16 }}>
            <span className="tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--color-community)', fontSize: 14 }}>
              <ThumbsUp size={15} /> {feedback.accurate} Accurate
            </span>
            <span className="tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--color-danger)', fontSize: 14 }}>
              <ThumbsDown size={15} /> {feedback.notAccurate} Not Accurate
            </span>
          </div>
        </div>

        {/* Underlying Reports with Flag Control */}
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
            Contributing Reports ({reports.length})
          </div>
          {loading ? (
            <div className="ds-skeleton" style={{ height: 80 }} />
          ) : reports.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>No reports found for this cell.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {reports.slice(0, 15).map((r) => (
                <div
                  key={r.uuid}
                  style={{
                    padding: 10,
                    borderRadius: 6,
                    background: 'var(--color-surface-2)',
                    border: '1px solid var(--color-border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>
                      {r.species} · <span className="tabular">{r.quantity_kg} kg</span> / <span className="tabular">{r.trip_hours}h</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                      {r.isSynthetic ? 'Test (dummy-v1)' : 'App'} · {new Date(r.reported_at).toLocaleDateString()}
                    </div>
                  </div>
                  <button
                    className={`ds-btn ${r.status === 'flagged' ? 'ds-btn-danger' : ''}`}
                    style={{ padding: '4px 10px', fontSize: 12 }}
                    onClick={() => handleFlag(r.uuid, r.status)}
                  >
                    <Flag size={12} />
                    {r.status === 'flagged' ? 'Flagged' : 'Flag'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
