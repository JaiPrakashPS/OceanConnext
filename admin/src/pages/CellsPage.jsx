import React, { useEffect, useState, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';
import api from '../api/axios';
import { useTheme } from '../context/ThemeContext';
import StatusChip from '../components/StatusChip';
import EvidenceDrawer from '../components/EvidenceDrawer';

export default function CellsPage() {
  const { globalSearch } = useTheme();
  const [recs, setRecs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [confidenceFilter, setConfidenceFilter] = useState('All');
  const [selectedCell, setSelectedCell] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/recommendations/file');
      setRecs(res.data?.data || []);
    } catch (_) {
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = recs.filter((c) => {
    if (confidenceFilter === 'suppressed' && !c.border_suppressed) return false;
    if (confidenceFilter === 'community' && (c.border_suppressed || c.confidence !== 'community')) return false;
    if (confidenceFilter === 'limited' && (c.border_suppressed || c.confidence !== 'limited')) return false;
    if (globalSearch) {
      const q = globalSearch.toLowerCase();
      return c.cell_id?.toLowerCase().includes(q) || c.species?.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="ds-card" style={{ padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <label style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
            Confidence:{' '}
            <select className="ds-select" value={confidenceFilter} onChange={(e) => setConfidenceFilter(e.target.value)}>
              <option value="All">All Cells</option>
              <option value="community">Community (≥5 trips, ≥3 devices)</option>
              <option value="limited">Limited Data</option>
              <option value="suppressed">Border Suppressed (&lt;10 km)</option>
            </select>
          </label>
          <span className="tabular" style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
            Showing {visible.length} cell-species rows
          </span>
        </div>
        <button className="ds-btn" onClick={load}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <div className="ds-table-wrap">
        <table className="ds-table">
          <thead>
            <tr>
              <th>Cell ID</th>
              <th>Species</th>
              <th>Catch / Hr</th>
              <th>Confidence</th>
              <th>Real Trips</th>
              <th>Real Devices</th>
              <th>Synthetic Weight</th>
              <th>Last Update</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8}><div className="ds-skeleton" style={{ height: 40 }} /></td></tr>
            ) : visible.length === 0 ? (
              <tr><td colSpan={8} style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 32 }}>No grid cells match the filter.</td></tr>
            ) : (
              visible.map((c) => (
                <tr
                  key={`${c.cell_id}_${c.species}`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setSelectedCell(c)}
                >
                  <td className="tabular" style={{ fontWeight: 600 }}>{c.cell_id}</td>
                  <td>{c.species}</td>
                  <td className="tabular">{c.border_suppressed ? '—' : `${c.catch_per_hour_kg} kg/h`}</td>
                  <td>
                    {c.border_suppressed ? (
                      <StatusChip variant="suppressed" label="Suppressed" />
                    ) : c.confidence === 'community' ? (
                      <StatusChip variant="community" label="Community" />
                    ) : (
                      <StatusChip variant="limited" label="Limited" />
                    )}
                  </td>
                  <td className="tabular">{c.real_trips}</td>
                  <td className="tabular">{c.real_devices}</td>
                  <td className="tabular">
                    {c.synthetic_weight > 0 ? (
                      <StatusChip variant="test" label={`${Math.round(c.synthetic_weight * 100)}%`} />
                    ) : '0%'}
                  </td>
                  <td className="tabular">{c.computed_at ? new Date(c.computed_at).toLocaleString() : '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <EvidenceDrawer cell={selectedCell} onClose={() => setSelectedCell(null)} onFlagUpdated={load} />
    </div>
  );
}
