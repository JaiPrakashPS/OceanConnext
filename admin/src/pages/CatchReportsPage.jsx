import React, { useEffect, useState, useCallback } from 'react';
import { Download, Flag, RefreshCw } from 'lucide-react';
import api from '../api/axios';
import { useTheme } from '../context/ThemeContext';
import StatusChip from '../components/StatusChip';

export default function CatchReportsPage() {
  const { globalSearch, refreshHealth } = useTheme();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [species, setSpecies] = useState('All');
  const [status, setStatus] = useState('All');
  const [source, setSource] = useState('All');
  const [compact, setCompact] = useState(false);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/catches/reports', {
        params: { species, status, source },
      });
      setReports(res.data?.data || []);
    } catch (_) {
    } finally {
      setLoading(false);
    }
  }, [species, status, source]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const visible = reports.filter((r) => {
    if (!globalSearch) return true;
    const q = globalSearch.toLowerCase();
    return (
      r.cell_id?.toLowerCase().includes(q) ||
      r.species?.toLowerCase().includes(q) ||
      r.fisherman_id?.name?.toLowerCase().includes(q) ||
      r.boat_id?.name?.toLowerCase().includes(q)
    );
  });

  const handleFlag = async (r) => {
    const next = r.status === 'flagged' ? 'valid' : 'flagged';
    try {
      await api.patch(`/catches/${r.uuid}`, { status: next });
      setReports((prev) => prev.map((item) => (item.uuid === r.uuid ? { ...item, status: next } : item)));
      refreshHealth();
    } catch (_) {}
  };

  const exportCsv = () => {
    const headers = ['Reported At', 'Species', 'Quantity (kg)', 'Trip Hours', 'Gear', 'Cell ID', 'Source', 'Status'];
    const rows = visible.map((r) => [
      new Date(r.reported_at).toISOString(),
      r.species,
      r.quantity_kg,
      r.trip_hours,
      r.gear,
      r.cell_id,
      r.source,
      r.status,
    ]);
    const csv = [headers, ...rows].map((row) => row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `catch-reports-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Filters & Actions */}
      <div className="ds-card" style={{ padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <select className="ds-select" value={species} onChange={(e) => setSpecies(e.target.value)} aria-label="Filter by species">
            <option value="All">All Species</option>
            {['Mackerel', 'Sardine', 'Tuna', 'Pomfret', 'Seer Fish', 'Prawn', 'Squid', 'Anchovy'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select className="ds-select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
            <option value="All">All Statuses</option>
            <option value="valid">Valid</option>
            <option value="flagged">Flagged</option>
            <option value="rejected">Rejected</option>
          </select>

          <select className="ds-select" value={source} onChange={(e) => setSource(e.target.value)} aria-label="Filter by source">
            <option value="All">All Sources</option>
            <option value="app">Real (App)</option>
            <option value="dummy-v1">Test (dummy-v1)</option>
          </select>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button className="ds-btn" onClick={() => setCompact(!compact)}>
            {compact ? 'Comfortable' : 'Compact'}
          </button>
          <button className="ds-btn" onClick={loadReports}>
            <RefreshCw size={14} /> Refresh
          </button>
          <button className="ds-btn ds-btn-primary" onClick={exportCsv} disabled={visible.length === 0}>
            <Download size={14} /> Export CSV ({visible.length})
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="ds-table-wrap">
        <table className={`ds-table ${compact ? 'compact' : ''}`}>
          <thead>
            <tr>
              <th>Time</th>
              <th>Species</th>
              <th>Quantity</th>
              <th>Trip Hours</th>
              <th>Gear</th>
              <th>Cell</th>
              <th>Source</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={9}><div className="ds-skeleton" style={{ height: 40 }} /></td></tr>
            ) : visible.length === 0 ? (
              <tr><td colSpan={9} style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 32 }}>No catch reports match the selected filters.</td></tr>
            ) : (
              visible.map((r) => (
                <tr key={r.uuid}>
                  <td className="tabular">{new Date(r.reported_at).toLocaleString()}</td>
                  <td style={{ fontWeight: 500 }}>{r.species}</td>
                  <td className="tabular">{r.quantity_kg} kg</td>
                  <td className="tabular">{r.trip_hours} h</td>
                  <td>{r.gear}</td>
                  <td className="tabular">{r.cell_id}</td>
                  <td>
                    {r.isSynthetic ? (
                      <StatusChip variant="test" label="Test" />
                    ) : (
                      <StatusChip variant="community" label="App" />
                    )}
                  </td>
                  <td>
                    {r.status === 'flagged' ? (
                      <StatusChip variant="danger" label="Flagged" />
                    ) : r.status === 'rejected' ? (
                      <StatusChip variant="suppressed" label="Rejected" />
                    ) : (
                      <StatusChip variant="community" label="Valid" />
                    )}
                  </td>
                  <td>
                    <button
                      className={`ds-btn ${r.status === 'flagged' ? 'ds-btn-danger' : ''}`}
                      style={{ padding: '4px 10px', fontSize: 12 }}
                      onClick={() => handleFlag(r)}
                    >
                      <Flag size={13} />
                      {r.status === 'flagged' ? 'Restore' : 'Flag'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
