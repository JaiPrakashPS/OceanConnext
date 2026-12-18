import React from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { Compass } from 'lucide-react-native';
import { COLORS, SPACING } from '../../constants/colors';

export function LoadingIndicator({ message = 'Loading OceanConnect...' }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={COLORS.oceanBlue} />
      <Text style={styles.msg}>{message}</Text>
    </View>
  );
}

export function EmptyState({ icon, title, subtitle, action }) {
  return (
    <View style={styles.center}>
      <View style={styles.iconCircle}>
        {icon || <Compass size={28} color={COLORS.oceanBlue} />}
      </View>
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      {action ? <View style={{ marginTop: 14 }}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.seaMist,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  msg: {
    marginTop: 12,
    fontSize: 14,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 19,
  },
});
