import React, { useEffect, useState, useCallback } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Database, Trash2, AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
import api from '../api/axios';
import { useTheme } from '../context/ThemeContext';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusChip from '../components/StatusChip';

export default function DataHealthPage() {
  const { dataHealth, refreshHealth } = useTheme();
  const [reports, setReports] = useState([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [banner, setBanner] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api.get('/admin/catches/reports');
      setReports(res.data?.data || []);
      await refreshHealth();
    } catch (_) {}
  }, [refreshHealth]);

  useEffect(() => {
    load();
  }, [load]);

  // Compute sync lag distribution (minutes between reported_at and synced_at)
  const lagBuckets = [
    { bucket: '< 5m', count: 0 },
    { bucket: '5–60m', count: 0 },
    { bucket: '1–12h', count: 0 },
    { bucket: '12–48h', count: 0 },
    { bucket: '> 48h', count: 0 },
  ];
  for (const r of reports) {
    const mins = Math.max(0, (new Date(r.synced_at || r.reported_at) - new Date(r.reported_at)) / 60000);
    if (mins < 5) lagBuckets[0].count += 1;
    else if (mins < 60) lagBuckets[1].count += 1;
    else if (mins < 720) lagBuckets[2].count += 1;
    else if (mins < 2880) lagBuckets[3].count += 1;
    else lagBuckets[4].count += 1;
  }

  const handleRemoveSynthetic = async () => {
    setRemoving(true);
    try {
      const res = await api.delete('/admin/catches?isSynthetic=true');
      setBanner(res.data?.message || 'Synthetic test data removed.');
      setConfirmOpen(false);
      await load();
    } catch (e) {
      setBanner(e?.response?.data?.message || 'Failed to remove synthetic data.');
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {dataHealth.hasSynthetic && (
        <div
          className="ds-card"
          style={{
            borderColor: 'var(--color-test)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <AlertTriangle size={20} color="var(--color-test)" />
            <span>
              <strong>Test Data Active:</strong> {dataHealth.syntheticCount} synthetic catch reports are currently blended into recommendations.
            </span>
          </div>
          <button
            className="ds-btn ds-btn-danger"
            onClick={() => setConfirmOpen(true)}
            disabled={removing}
          >
            <Trash2 size={15} />
            Remove Test Data ({dataHealth.syntheticCount})
          </button>
        </div>
      )}

      {banner && (
        <div className="ds-card" style={{ borderColor: 'var(--color-community)', color: 'var(--color-community)' }}>
          {banner}
        </div>
      )}

      {/* Counts + Job Status */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 20 }}>
        <div className="ds-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>Real Reports</span>
            <CheckCircle2 size={18} color="var(--color-community)" />
          </div>
          <div className="tabular" style={{ fontSize: 32, fontWeight: 600 }}>{dataHealth.realCount}</div>
          <div style={{ marginTop: 8 }}><StatusChip variant="community" label="App Verified" /></div>
        </div>

        <div className="ds-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>Synthetic Test Reports</span>
            <Database size={18} color="var(--color-test)" />
          </div>
          <div className="tabular" style={{ fontSize: 32, fontWeight: 600 }}>{dataHealth.syntheticCount}</div>
          <div style={{ marginTop: 8 }}><StatusChip variant="test" label="dummy-v1" /></div>
        </div>

        <div className="ds-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>Aggregation Job Status</span>
            <RefreshCw size={18} color="var(--color-accent)" />
          </div>
          <div className="tabular" style={{ fontSize: 20, fontWeight: 600 }}>
            {dataHealth.lastAggregation ? new Date(dataHealth.lastAggregation).toLocaleString() : 'Pending'}
          </div>
          <div style={{ fontSize: 13, color: 'var(--color-text-muted)', marginTop: 6 }}>
            Version {dataHealth.jobVersion} · {dataHealth.cellCount} cells · {dataHealth.flaggedCount} flagged
          </div>
        </div>
      </div>

      {/* Sync Lag Chart */}
      <div className="ds-card">
        <h3 style={{ fontSize: 16, marginBottom: 14 }}>Sync Lag Distribution (Report Creation → Server Receipt)</h3>
        <div style={{ height: 240 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={lagBuckets}>
              <XAxis dataKey="bucket" tick={{ fill: 'var(--color-text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: 'var(--color-text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 8,
                  color: 'var(--color-text)',
                }}
              />
              <Bar dataKey="count" fill="#2BB3B1" radius={[6, 6, 0, 0]} name="Reports" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Remove All Synthetic Test Data?"
        message={`This will permanently delete ${dataHealth.syntheticCount} synthetic catch reports (isSynthetic: true) and recompute all grid cell recommendations using only real fisherman reports.`}
        confirmLabel={`Delete ${dataHealth.syntheticCount} Synthetic Reports`}
        loading={removing}
        onConfirm={handleRemoveSynthetic}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
