import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Compass,
  AlertCircle,
  ShieldCheck,
  Fish,
  Radio,
  Landmark,
  Waves,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getFriendlyError } from '../utils/errorHandler';
import styles from './Login.module.css';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email.trim(), password);
      navigate('/dashboard');
    } catch (err) {
      setError(getFriendlyError(err, 'Invalid credentials.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.page}>
      {/* Left Fisheries Showcase & Ocean Animation */}
      <section className={styles.hero} aria-label="Ocean Connect overview">
        <div className={styles.radarPulse} aria-hidden="true" />

        <div className={styles.heroContent}>
          <div className={styles.pill}>
            <Waves size={14} />
            <span>OceanConnect · A Smart Fisheries Resource Management and Fishermen Safety System</span>
          </div>

          <h2 className={styles.heroTitle}>
            Empowering Coastal Communities &amp; Safer Voyages
          </h2>
          <p className={styles.heroSub}>
            A unified digital platform supporting fishermen, coastal officers, and
            marine operations with real-time coordination, weather awareness, and
            sustainable fisheries management.
          </p>

          <div className={styles.featureList}>
            <div className={styles.featureCard}>
              <div className={styles.featureTitle}>
                <ShieldCheck size={16} color="#2BB3B1" />
                <span>Maritime Safety</span>
              </div>
              <div className={styles.featureDesc}>
                Helping fishing crews stay aware of coastal boundaries and sea conditions.
              </div>
            </div>

            <div className={styles.featureCard}>
              <div className={styles.featureTitle}>
                <Fish size={16} color="#3CCB9A" />
                <span>Sustainable Catch</span>
              </div>
              <div className={styles.featureDesc}>
                Supporting data-driven fisheries insights for healthier marine ecosystems.
              </div>
            </div>

            <div className={styles.featureCard}>
              <div className={styles.featureTitle}>
                <Radio size={16} color="#E8B45A" />
                <span>Emergency Response</span>
              </div>
              <div className={styles.featureDesc}>
                Fast coastal SOS coordination and timely weather broadcasts for every boat.
              </div>
            </div>

            <div className={styles.featureCard}>
              <div className={styles.featureTitle}>
                <Landmark size={16} color="#A994F5" />
                <span>Welfare &amp; Governance</span>
              </div>
              <div className={styles.featureDesc}>
                Connecting fishermen with government schemes, officers, and coastal support.
              </div>
            </div>
          </div>
        </div>

        {/* Animated Swimming Fish & Waves */}
        <div className={styles.oceanScene} aria-hidden="true">
          <div className={styles.fishSwim1}>
            <Fish size={28} color="#2BB3B1" />
          </div>
          <div className={styles.fishSwim2}>
            <Fish size={20} color="#3CCB9A" />
          </div>
        </div>

        <div className={styles.waveWrap} aria-hidden="true">
          <svg className={styles.waveSvg} viewBox="0 0 1200 120" preserveAspectRatio="none">
            <path
              d="M0,60 C150,110 350,10 600,60 C850,110 1050,10 1200,60 L1200,120 L0,120 Z"
              fill="rgba(43, 179, 177, 0.14)"
            />
          </svg>
          <svg className={styles.waveSvgSlow} viewBox="0 0 1200 120" preserveAspectRatio="none">
            <path
              d="M0,50 C200,10 400,100 600,50 C800,0 1000,90 1200,50 L1200,120 L0,120 Z"
              fill="rgba(60, 203, 154, 0.12)"
            />
          </svg>
        </div>
      </section>

      {/* Right Sign-In Form */}
      <section className={styles.formPane}>
        <div className="ds-card" style={{ maxWidth: 420, width: '100%', padding: 32 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                background: 'color-mix(in srgb, var(--color-accent) 12%, transparent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
              }}
            >
              <img src="/logo1.png" alt="Ocean Connect Logo" style={{ width: 40, height: 40, objectFit: 'contain' }} />
            </div>
            <div>
              <h1 style={{ fontSize: 22 }}>Ocean Connect</h1>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-muted)' }}>
                Fisheries Admin &amp; Officer Portal
              </p>
            </div>
          </div>

          <svg viewBox="0 0 360 16" style={{ width: '100%', height: 16, margin: '12px 0 18px' }} aria-hidden="true">
            <path
              d="M0 8 Q 30 0, 60 8 T 120 8 T 180 8 T 240 8 T 300 8 T 360 8"
              fill="none"
              stroke="var(--color-border)"
              strokeWidth="1.5"
            />
          </svg>

          {error && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 12px',
                borderRadius: 6,
                marginBottom: 16,
                background: 'color-mix(in srgb, var(--color-danger) 14%, transparent)',
                border: '1px solid var(--color-danger)',
                color: 'var(--color-danger)',
                fontSize: 13,
              }}
            >
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--color-text-muted)' }}>
              Email Address
              <input
                type="email"
                className="ds-input"
                placeholder="admin@kadalthunai.gov.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--color-text-muted)' }}>
              Password
              <input
                type="password"
                className="ds-input"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>

            <button
              type="submit"
              className="ds-btn ds-btn-primary"
              style={{ justifyContent: 'center', padding: '11px 16px', marginTop: 6 }}
              disabled={loading}
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <p style={{ margin: '18px 0 0', fontSize: 12, color: 'var(--color-text-muted)', textAlign: 'center' }}>
            Authorized Fisheries Department &amp; Admin access only
          </p>
        </div>
      </section>
    </div>
  );
}
