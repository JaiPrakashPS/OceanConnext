import React, { useEffect, useState, useCallback } from 'react';
import { RefreshCw, Upload, CheckCircle2, AlertTriangle, Clock } from 'lucide-react';
import api from '../api/axios';
import StatusChip from '../components/StatusChip';

export default function PriceStatusPage() {
  const [statusData, setStatusData] = useState(null);
  const [runs, setRuns] = useState([]);
  const [market, setMarket] = useState('Chennai (Kasimedu)');
  const [csvText, setCsvText] = useState('Species,Small,Medium,Large,Price Updated On\nSeer Fish,680,820,960,19/12/2026\nSardine,90,120,150,19/12/2026');
  const [importing, setImporting] = useState(false);
  const [banner, setBanner] = useState('');

  const load = useCallback(async () => {
    try {
      const [stRes, runsRes] = await Promise.all([
        api.get('/admin/price-status'),
        api.get('/admin/price-runs?limit=30'),
      ]);
      const st = stRes.data?.data || null;
      setStatusData(st);
      setRuns(runsRes.data?.data || []);
      if (st?.markets?.[0]?.market) setMarket(st.markets[0].market);
    } catch (_) {}
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleManualImport = async (e) => {
    e.preventDefault();
    setBanner('');
    setImporting(true);
    try {
      const res = await api.post('/admin/harbour-prices', { market, csvText });
      setBanner(res.data?.message || 'CSV imported.');
      await load();
    } catch (err) {
      setBanner(err?.response?.data?.message || 'CSV import failed.');
    } finally {
      setImporting(false);
    }
  };

  const compliance = statusData?.compliance || {};
  const lastRun = statusData?.lastRun;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Summary Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
        <div className="ds-card">
          <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Scraper Status (07:30 IST)</div>
          <div style={{ marginTop: 8 }}>
            {compliance.scraperEnabled ? (
              <StatusChip variant="community" label="Enabled" />
            ) : (
              <StatusChip variant="limited" label="Disabled (Compliance Pending)" />
            )}
          </div>
          <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 8 }}>
            Scope: Tamil Nadu markets only
          </div>
        </div>

        <div className="ds-card">
          <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Last Successful Run</div>
          <div className="tabular" style={{ fontSize: 18, fontWeight: 600, marginTop: 6 }}>
            {statusData?.lastSuccess?.startedAt
              ? new Date(statusData.lastSuccess.startedAt).toLocaleString()
              : 'None yet'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 4 }}>
            Rows saved: <strong className="tabular">{statusData?.lastSuccess?.rowsSaved || 0}</strong>
          </div>
        </div>

        <div className="ds-card">
          <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Latest Run Result</div>
          <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
            {lastRun?.status === 'ok' ? (
              <CheckCircle2 size={18} color="var(--color-community)" />
            ) : (
              <AlertTriangle size={18} color="var(--color-limited)" />
            )}
            <strong style={{ textTransform: 'uppercase' }}>{lastRun?.status || 'No runs'}</strong>
          </div>
          <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 4 }}>
            {lastRun?.lastError || 'No errors'}
          </div>
        </div>
      </div>

      {/* Market Freshness Table */}
      <div className="ds-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ fontSize: 16 }}>Tamil Nadu Markets Freshness</h3>
          <button className="ds-btn" onClick={load}><RefreshCw size={14} /> Refresh</button>
        </div>
        <div className="ds-table-wrap">
          <table className="ds-table">
            <thead>
              <tr>
                <th>State</th>
                <th>Market</th>
                <th>Confirmed</th>
                <th>Saved Rows</th>
                <th>Newest Updated On</th>
                <th>Age (Days)</th>
              </tr>
            </thead>
            <tbody>
              {(statusData?.markets || []).map((m) => (
                <tr key={m.market}>
                  <td>{m.state}</td>
                  <td style={{ fontWeight: 600 }}>{m.market}</td>
                  <td>{m.confirmed ? <StatusChip variant="community" label="Confirmed" /> : <StatusChip variant="limited" label="Pending" />}</td>
                  <td className="tabular">{m.rowCount}</td>
                  <td className="tabular">{m.newestUpdatedOn ? new Date(m.newestUpdatedOn).toLocaleDateString() : '—'}</td>
                  <td className="tabular">{m.ageDays != null ? `${m.ageDays}d` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manual CSV Import (Fallback) */}
      <form className="ds-card" onSubmit={handleManualImport}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <Upload size={18} color="var(--color-accent)" />
          <h3 style={{ fontSize: 16 }}>Manual import (fallback)</h3>
        </div>
        {banner && (
          <div className="alert alert-success" style={{ marginBottom: 12 }}>{banner}</div>
        )}
        <div style={{ display: 'flex', gap: 12, marginBottom: 10, alignItems: 'center' }}>
          <label style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
            Market:{' '}
            <select className="ds-select" value={market} onChange={(e) => setMarket(e.target.value)}>
              {(statusData?.markets || [{ market: 'Chennai (Kasimedu)' }]).map((m) => (
                <option key={m.market} value={m.market}>{m.market}</option>
              ))}
            </select>
          </label>
        </div>
        <textarea
          className="ds-input"
          rows={5}
          style={{ width: '100%', fontFamily: 'monospace', fontSize: 13, marginBottom: 12 }}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
        />
        <button type="submit" className="ds-btn ds-btn-primary" disabled={importing}>
          <Upload size={14} /> {importing ? 'Importing...' : 'Import CSV Prices'}
        </button>
      </form>

      {/* Run Log */}
      <div className="ds-card">
        <h3 style={{ fontSize: 16, marginBottom: 12 }}>Recent FMPIS Scraper Runs</h3>
        <div className="ds-table-wrap">
          <table className="ds-table compact">
            <thead>
              <tr>
                <th>Run ID</th>
                <th>Started</th>
                <th>Status</th>
                <th>Markets</th>
                <th>Saved</th>
                <th>Skipped</th>
                <th>Note / Error</th>
              </tr>
            </thead>
            <tbody>
              {runs.length === 0 ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--color-text-muted)' }}>No scraper runs recorded yet.</td></tr>
              ) : (
                runs.map((r) => (
                  <tr key={r.runId}>
                    <td className="tabular">{r.runId}</td>
                    <td className="tabular">{new Date(r.startedAt).toLocaleString()}</td>
                    <td><StatusChip variant={r.status === 'ok' ? 'community' : r.status === 'failed' ? 'danger' : 'limited'} label={r.status} /></td>
                    <td className="tabular">{r.marketsAttempted}</td>
                    <td className="tabular">{r.rowsSaved}</td>
                    <td className="tabular">{r.rowsSkipped}</td>
                    <td style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{r.lastError || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
