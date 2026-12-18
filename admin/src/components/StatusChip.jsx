import React from 'react';
import { CheckCircle2, AlertTriangle, ShieldCheck, FlaskConical, AlertOctagon } from 'lucide-react';

const VARIANTS = {
  community: { cls: 'ds-chip-community', Icon: CheckCircle2, defaultLabel: 'Community' },
  limited: { cls: 'ds-chip-limited', Icon: AlertTriangle, defaultLabel: 'Limited' },
  suppressed: { cls: 'ds-chip-suppressed', Icon: ShieldCheck, defaultLabel: 'Suppressed' },
  test: { cls: 'ds-chip-test', Icon: FlaskConical, defaultLabel: 'Test Data' },
  danger: { cls: 'ds-chip-danger', Icon: AlertOctagon, defaultLabel: 'Flagged' },
};

export default function StatusChip({ variant = 'community', label }) {
  const cfg = VARIANTS[variant] || VARIANTS.community;
  const Icon = cfg.Icon;
  return (
    <span className={`ds-chip ${cfg.cls}`}>
      <Icon size={13} aria-hidden="true" />
      <span>{label || cfg.defaultLabel}</span>
    </span>
  );
}
