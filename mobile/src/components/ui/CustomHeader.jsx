import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { ArrowLeft } from 'lucide-react-native';
import { COLORS, SPACING } from '../../constants/colors';

export default function CustomHeader({
  title,
  subtitle,
  onBack,
  rightAction,
  dark = true,
}) {
  return (
    <View style={[styles.header, dark ? styles.dark : styles.light]}>
      {onBack ? (
        <TouchableOpacity
          onPress={onBack}
          style={[styles.backBtn, dark ? styles.backBtnDark : styles.backBtnLight]}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <ArrowLeft size={20} color={dark ? '#FFFFFF' : COLORS.navy} />
        </TouchableOpacity>
      ) : (
        <View style={{ width: 38 }} />
      )}

      <View style={styles.titleWrap}>
        <Text style={[styles.title, dark ? styles.titleDark : styles.titleLight]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, dark ? styles.subDark : styles.subLight]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View style={styles.right}>{rightAction || <View style={{ width: 38 }} />}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: 14,
    gap: 12,
  },
  dark: {
    backgroundColor: COLORS.navy,
  },
  light: {
    backgroundColor: COLORS.pureWhite,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnDark: {
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  backBtnLight: {
    backgroundColor: COLORS.iceWhite,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  titleWrap: {
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  titleDark: {
    color: '#FFFFFF',
  },
  titleLight: {
    color: COLORS.navy,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  subDark: {
    color: '#BCE3E8',
  },
  subLight: {
    color: COLORS.textSecondary,
  },
  right: {
    minWidth: 38,
    alignItems: 'flex-end',
  },
});
