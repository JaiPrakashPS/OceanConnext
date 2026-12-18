import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { ShieldCheck, RefreshCw, AlertCircle } from 'lucide-react';
import api from '../api/axios';
import { useTheme } from '../context/ThemeContext';
import EvidenceDrawer from '../components/EvidenceDrawer';
import StatusChip from '../components/StatusChip';

const CELL_SIZE = 0.05;

// Embedded IMBL coordinates (drawn in Sand Amber per Section 8.2)
const IMBL_GEOJSON = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [
          [83.36666667, 11.44333333],
          [82.40666667, 11.26666667],
          [81.93333333, 11.045],
          [81.04166667, 10.695],
          [80.76666667, 10.55],
          [80.15833333, 10.14],
          [80.08333333, 10.09666667],
          [80.05, 10.08333333],
          [79.58333333, 9.95],
          [79.37666667, 9.66916667],
          [79.51166667, 9.36333333],
          [79.53333333, 9.21666667],
          [79.53333333, 9.1],
          [79.52166667, 9.0],
          [79.48833333, 8.89666667],
          [79.30333333, 8.66666667],
          [79.21666667, 8.62],
          [79.07833333, 8.52],
          [78.92333333, 8.37],
          [78.895, 8.20333333],
          [78.76166667, 7.58833333],
          [78.64666667, 7.35],
          [78.20333333, 6.51333333],
          [77.845, 5.89833333],
          [77.17666667, 5.0],
          [77.02333333, 4.784],
        ],
      },
    },
  ],
};

const toCellsGeoJson = (recs) => {
  const byCell = new Map();
  for (const r of recs) {
    if (!byCell.has(r.cell_id)) byCell.set(r.cell_id, r);
  }
  return {
    type: 'FeatureCollection',
    features: Array.from(byCell.values()).map((r) => {
      const [latStr, lonStr] = String(r.cell_id).split('_');
      const minLat = parseFloat(latStr);
      const minLon = parseFloat(lonStr);
      return {
        type: 'Feature',
        properties: {
          ...r,
          fillColor: r.border_suppressed
            ? '#7C8C9B'
            : r.catch_per_hour_kg >= 25
            ? '#2BB3B1'
            : r.catch_per_hour_kg >= 12
            ? '#1E888C'
            : '#145C6E',
          fillOpacity: r.border_suppressed ? 0.65 : r.confidence === 'community' ? 0.72 : 0.45,
        },
        geometry: {
          type: 'Polygon',
          coordinates: [[
            [minLon, minLat],
            [minLon + CELL_SIZE, minLat],
            [minLon + CELL_SIZE, minLat + CELL_SIZE],
            [minLon, minLat + CELL_SIZE],
            [minLon, minLat],
          ]],
        },
      };
    }),
  };
};

export default function CoastalMapPage() {
  const { theme } = useTheme();
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const mapLoadedRef = useRef(false);
  const filteredRef = useRef([]);
  const [recs, setRecs] = useState([]);
  const [species, setSpecies] = useState('All');
  const [selectedCell, setSelectedCell] = useState(null);
  const [error, setError] = useState('');

  const loadRecs = useCallback(async () => {
    setError('');
    try {
      const res = await api.get('/recommendations/file');
      setRecs(res.data?.data || []);
    } catch (e) {
      setError(e?.response?.data?.message || 'Unable to load recommendation grid.');
    }
  }, []);

  useEffect(() => {
    loadRecs();
  }, [loadRecs]);

  const filtered = recs.filter((r) => species === 'All' || r.species === species);
  filteredRef.current = filtered;
  const speciesList = ['All', ...Array.from(new Set(recs.map((r) => r.species)))];

  useEffect(() => {
    if (!mapContainerRef.current) return;
    mapLoadedRef.current = false;

    const isDark = theme === 'deep-sea';
    const style = {
      version: 8,
      sources: {
        osm: {
          type: 'raster',
          tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
          tileSize: 256,
          attribution: '© OpenMapTiles © OpenStreetMap contributors',
        },
      },
      layers: [
        {
          id: 'osm-base',
          type: 'raster',
          source: 'osm',
          paint: isDark
            ? { 'raster-brightness-max': 0.42, 'raster-saturation': -0.55, 'raster-contrast': 0.25 }
            : { 'raster-brightness-max': 0.96, 'raster-saturation': -0.15 },
        },
      ],
    };

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style,
      center: [78.8, 9.8],
      zoom: 6.2,
    });
    mapRef.current = map;

    map.on('load', () => {
      mapLoadedRef.current = true;
      map.addSource('imbl-line', { type: 'geojson', data: IMBL_GEOJSON });
      map.addLayer({
        id: 'imbl-layer',
        type: 'line',
        source: 'imbl-line',
        paint: {
          'line-color': isDark ? '#E8B45A' : '#9A6A12',
          'line-width': 2.5,
          'line-dasharray': [3, 2],
        },
      });

      map.addSource('cells-source', {
        type: 'geojson',
        data: toCellsGeoJson(filteredRef.current),
      });
      map.addLayer({
        id: 'cells-fill',
        type: 'fill',
        source: 'cells-source',
        paint: {
          'fill-color': ['get', 'fillColor'],
          'fill-opacity': ['get', 'fillOpacity'],
        },
      });
      map.addLayer({
        id: 'cells-outline',
        type: 'line',
        source: 'cells-source',
        paint: {
          'line-color': isDark ? '#E8F1F8' : '#0B2540',
          'line-width': 1,
          'line-opacity': 0.55,
        },
      });

      map.on('click', 'cells-fill', (e) => {
        const props = e.features?.[0]?.properties;
        if (props) setSelectedCell(props);
      });
      map.on('mouseenter', 'cells-fill', () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'cells-fill', () => { map.getCanvas().style.cursor = ''; });
    });

    return () => {
      mapLoadedRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, [theme]);

  // Update GeoJSON source whenever recs or species filter change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    const src = map.getSource('cells-source');
    if (src) {
      src.setData(toCellsGeoJson(filtered));
    }
  }, [recs, species]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Filter Bar */}
      <div className="ds-card" style={{ padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <label style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
            Species:{' '}
            <select className="ds-select" value={species} onChange={(e) => setSpecies(e.target.value)}>
              {speciesList.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
          <StatusChip variant="community" label="High Catch Rate (Teal)" />
          <StatusChip variant="suppressed" label="Border Suppressed (<10 km)" />
          <StatusChip variant="limited" label="IMBL Line (Sand Amber)" />
        </div>
        <button className="ds-btn" onClick={loadRecs}>
          <RefreshCw size={14} /> Refresh Grid
        </button>
      </div>

      {error && (
        <div className="ds-card" style={{ borderColor: 'var(--color-danger)', color: 'var(--color-danger)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertCircle size={16} /> {error}
        </div>
      )}

      {/* MapLibre Canvas */}
      <div
        className="ds-card"
        style={{ padding: 0, overflow: 'hidden', height: 'calc(100vh - 260px)', minHeight: 480, position: 'relative' }}
      >
        <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />
        <div
          style={{
            position: 'absolute',
            bottom: 10,
            left: 10,
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            borderRadius: 6,
            padding: '4px 10px',
            fontSize: 11,
            color: 'var(--color-text-muted)',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <ShieldCheck size={13} color="var(--color-accent)" />
          <span>Click any 0.05° cell to inspect evidence</span>
        </div>
      </div>

      <EvidenceDrawer
        cell={selectedCell}
        onClose={() => setSelectedCell(null)}
        onFlagUpdated={loadRecs}
      />
    </div>
  );
}
