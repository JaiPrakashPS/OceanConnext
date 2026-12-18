import React from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { COLORS, RADIUS } from '../../constants/colors';

export default function CustomInput({
  label,
  helperText,
  error,
  leftIcon,
  rightIcon,
  style,
  ...props
}) {
  return (
    <View style={styles.wrap}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.box, error && styles.boxError]}>
        {leftIcon}
        <TextInput
          style={[styles.input, style]}
          placeholderTextColor={COLORS.slate}
          {...props}
        />
        {rightIcon}
      </View>
      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : helperText ? (
        <Text style={styles.helper}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: 14,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginBottom: 6,
  },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.pureWhite,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    minHeight: 48,
    gap: 10,
  },
  boxError: {
    borderColor: COLORS.danger,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: COLORS.textPrimary,
    paddingVertical: 10,
  },
  helper: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  error: {
    fontSize: 12,
    color: COLORS.danger,
    marginTop: 4,
    fontWeight: '600',
  },
});
