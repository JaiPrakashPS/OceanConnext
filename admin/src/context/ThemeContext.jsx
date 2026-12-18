import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../api/axios';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => localStorage.getItem('oc_theme') || 'deep-sea');
  const [dataHealth, setDataHealth] = useState({
    realCount: 0,
    syntheticCount: 0,
    flaggedCount: 0,
    cellCount: 0,
    hasSynthetic: false,
    lastAggregation: null,
    jobVersion: 'v1.0',
    borderSuppression: true,
    loading: true,
  });
  const [globalSearch, setGlobalSearch] = useState('');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('oc_theme', theme);
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'deep-sea' ? 'shore' : 'deep-sea'));

  const refreshHealth = useCallback(async () => {
    if (!localStorage.getItem('adminToken')) {
      setDataHealth((prev) => ({ ...prev, loading: false }));
      return;
    }
    try {
      const [summaryRes, recRes] = await Promise.all([
        api.get('/admin/catches/summary').catch(() => null),
        api.get('/recommendations/file').catch(() => null),
      ]);
      const totals = summaryRes?.data?.data?.totals || { real: 0, synthetic: 0, flagged: 0 };
      const cells = summaryRes?.data?.data?.cells || [];
      const recs = recRes?.data?.data || [];
      const latestRec = recs[0];

      setDataHealth({
        realCount: totals.real,
        syntheticCount: totals.synthetic,
        flaggedCount: totals.flagged,
        cellCount: cells.length,
        hasSynthetic: totals.synthetic > 0 || Boolean(recRes?.data?.hasSynthetic),
        lastAggregation: latestRec?.computed_at || recRes?.data?.generatedAt || null,
        jobVersion: latestRec?.job_version || 'v1.0',
        borderSuppression: true,
        loading: false,
      });
    } catch (_) {
      setDataHealth((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  useEffect(() => {
    refreshHealth();
    const timer = setInterval(refreshHealth, 60000); // 60s background refresh (Section 10)
    return () => clearInterval(timer);
  }, [refreshHealth]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
        dataHealth,
        refreshHealth,
        globalSearch,
        setGlobalSearch,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
};
