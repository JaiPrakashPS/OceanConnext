import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { COLORS, RADIUS } from '../../constants/colors';

const VARIANTS = {
  safe: { bg: '#DCFCE7', text: '#166534', border: '#86EFAC' },
  caution: { bg: '#FEF3C7', text: '#92400E', border: '#FCD34D' },
  danger: { bg: '#FEE2E2', text: '#991B1B', border: '#FCA5A5' },
  info: { bg: COLORS.seaMist, text: COLORS.navy, border: '#99D5DE' },
  neutral: { bg: '#F1F5F9', text: '#475569', border: '#CBD5E1' },
};

export default function StatusBadge({ label, variant = 'info', icon }) {
  const palette = VARIANTS[variant] || VARIANTS.info;
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      {icon}
      <Text style={[styles.text, { color: palette.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 12,
    fontWeight: '700',
  },
});
