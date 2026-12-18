import React, { useEffect, useState, useCallback } from 'react';
import {
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Fish, CheckCircle2, Anchor, ShieldCheck, RefreshCw, AlertCircle, Flag } from 'lucide-react';
import api from '../api/axios';
import { useTheme } from '../context/ThemeContext';
import StatusChip from '../components/StatusChip';

const KpiCard = ({ label, value, delta, Icon, sparkData, colorVar }) => (
  <div className="ds-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <span style={{ fontSize: 13, color: 'var(--color-text-muted)', fontWeight: 500 }}>{label}</span>
      <Icon size={18} color={colorVar || 'var(--color-accent)'} />
    </div>
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
      <div>
        <div className="tabular" style={{ fontSize: 28, fontWeight: 600, lineHeight: 1.1 }}>{value}</div>
        <div className="tabular" style={{ fontSize: 12, color: 'var(--color-community)', marginTop: 4 }}>{delta}</div>
      </div>
      <div style={{ width: 88, height: 34 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={sparkData}>
            <Line
              type="monotone"
              dataKey="v"
              stroke={colorVar || 'var(--color-accent)'}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  </div>
);

export default function DashboardPage() {
  const { dataHealth, refreshHealth } = useTheme();
  const [reports, setReports] = useState([]);
  const [recs, setRecs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [errorAt, setErrorAt] = useState(null);

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [repRes, recRes] = await Promise.all([
        api.get('/admin/catches/reports'),
        api.get('/recommendations/file'),
      ]);
      setReports(repRes.data?.data || []);
      setRecs(recRes.data?.data || []);
      await refreshHealth();
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to load dashboard analytics.');
      setErrorAt(new Date().toLocaleTimeString());
    } finally {
      setLoading(false);
    }
  }, [refreshHealth]);

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 60000);
    return () => clearInterval(timer);
  }, [loadData]);

  // Compute KPIs & 30-day series
  const totalReports = reports.length;
  const realReports = reports.filter((r) => !r.isSynthetic);
  const synthReports = reports.filter((r) => r.isSynthetic);
  const activeDevices = new Set(reports.map((r) => r.device_hash)).size;
  const communityCells = new Set(recs.filter((r) => r.confidence === 'community').map((r) => r.cell_id)).size;

  const daysMap = new Map();
  for (let i = 29; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const key = d.toISOString().slice(0, 10);
    daysMap.set(key, { date: key.slice(5), real: 0, synthetic: 0 });
  }
  for (const r of reports) {
    const key = new Date(r.reported_at).toISOString().slice(0, 10);
    if (daysMap.has(key)) {
      const entry = daysMap.get(key);
      if (r.isSynthetic) entry.synthetic += 1;
      else entry.real += 1;
    }
  }
  const areaSeries = Array.from(daysMap.values());
  const sparkTotal = areaSeries.slice(-10).map((d) => ({ v: d.real + d.synthetic }));
  const sparkReal = areaSeries.slice(-10).map((d) => ({ v: d.real }));

  const donutData = [
    { name: 'Real', value: realReports.length, color: 'var(--color-community)' },
    { name: 'Test (Synthetic)', value: synthReports.length, color: 'var(--color-test)' },
  ];

  const recentFeed = reports.slice(0, 8);

  if (loading) {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 20 }}>
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="ds-skeleton" style={{ height: 112 }} />
        ))}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {error && (
        <div
          className="ds-card"
          style={{
            borderColor: 'var(--color-danger)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--color-danger)' }}>
            <AlertCircle size={18} />
            <span>{error} ({errorAt})</span>
          </div>
          <button className="ds-btn" onClick={loadData}>
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      )}

      {/* 4 KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 20 }}>
        <KpiCard
          label="Total Catch Reports"
          value={totalReports.toLocaleString()}
          delta="30-day window"
          Icon={Fish}
          sparkData={sparkTotal}
          colorVar="var(--color-accent)"
        />
        <KpiCard
          label="Real Reports"
          value={realReports.length.toLocaleString()}
          delta={`${totalReports ? Math.round((realReports.length / totalReports) * 100) : 0}% of total`}
          Icon={CheckCircle2}
          sparkData={sparkReal}
          colorVar="var(--color-community)"
        />
        <KpiCard
          label="Active Devices"
          value={activeDevices.toLocaleString()}
          delta="Unique hashed devices"
          Icon={Anchor}
          sparkData={sparkTotal}
          colorVar="var(--color-accent)"
        />
        <KpiCard
          label="Community Confidence Cells"
          value={communityCells.toLocaleString()}
          delta={`Out of ${dataHealth.cellCount || 0} active cells`}
          Icon={ShieldCheck}
          sparkData={sparkReal}
          colorVar="var(--color-community)"
        />
      </div>

      {/* Charts Row */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 20 }}>
        <div className="ds-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h3 style={{ fontSize: 16 }}>Reports Per Day (Last 30 Days)</h3>
            <div style={{ display: 'flex', gap: 8 }}>
              <StatusChip variant="community" label="Real" />
              <StatusChip variant="test" label="Synthetic" />
            </div>
          </div>
          <div style={{ height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={areaSeries}>
                <XAxis dataKey="date" tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    background: 'var(--color-surface)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 8,
                    color: 'var(--color-text)',
                  }}
                />
                <Area type="monotone" dataKey="real" stroke="#3CCB9A" fill="#3CCB9A" fillOpacity={0.25} name="Real" />
                <Area type="monotone" dataKey="synthetic" stroke="#A994F5" fill="#A994F5" fillOpacity={0.25} name="Synthetic" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Donut Chart */}
        <div className="ds-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <h3 style={{ fontSize: 16 }}>Real vs Synthetic Share</h3>
          <div style={{ height: 210, position: 'relative' }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={donutData}
                  dataKey="value"
                  innerRadius={58}
                  outerRadius={82}
                  paddingAngle={2}
                >
                  {donutData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: 'var(--color-surface)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 8,
                    color: 'var(--color-text)',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
              }}
            >
              <span className="tabular" style={{ fontSize: 24, fontWeight: 600 }}>{totalReports}</span>
              <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>Total</span>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-around', fontSize: 13 }}>
            <span className="tabular">Real: <strong>{realReports.length}</strong></span>
            <span className="tabular">Test: <strong>{synthReports.length}</strong></span>
          </div>
        </div>
      </div>

      {/* Live Activity Feed */}
      <div className="ds-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 style={{ fontSize: 16 }}>Live Activity Feed (Recent Syncs & Flags)</h3>
          <button className="ds-btn" onClick={loadData}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
        {recentFeed.length === 0 ? (
          <p style={{ color: 'var(--color-text-muted)', fontSize: 14 }}>No recent catch report activity.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {recentFeed.map((r) => (
              <div
                key={r.uuid}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 14px',
                  borderRadius: 6,
                  background: 'var(--color-surface-2)',
                  border: '1px solid var(--color-border)',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {r.status === 'flagged' ? (
                    <Flag size={16} color="var(--color-danger)" />
                  ) : (
                    <Fish size={16} color="var(--color-accent)" />
                  )}
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 500 }}>
                      {r.species} · <span className="tabular">{r.quantity_kg} kg</span> in Cell <span className="tabular">{r.cell_id}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                      Synced {new Date(r.synced_at || r.reported_at).toLocaleString()}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {r.isSynthetic && <StatusChip variant="test" label="Test" />}
                  {r.status === 'flagged' ? (
                    <StatusChip variant="danger" label="Flagged" />
                  ) : (
                    <StatusChip variant="community" label="Valid" />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
