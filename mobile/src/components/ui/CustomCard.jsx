import React from 'react';
import { View, StyleSheet } from 'react-native';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../../constants/colors';

export default function CustomCard({ children, variant = 'default', style }) {
  return (
    <View
      style={[
        styles.card,
        variant === 'mist' && styles.mist,
        variant === 'navy' && styles.navy,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.pureWhite,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.sm,
  },
  mist: {
    backgroundColor: COLORS.seaMist,
    borderColor: '#BCE3E8',
  },
  navy: {
    backgroundColor: COLORS.navy,
    borderColor: COLORS.navy,
  },
});
