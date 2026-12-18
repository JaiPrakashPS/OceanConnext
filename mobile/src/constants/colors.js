// ─── OceanConnect Official Marine-Tech Color Palette ─────────────────────────
export const COLORS = {
  // Primary Colors
  navy: '#073B5C',          // Deep Ocean Navy: main headers, nav bars, important headings
  oceanBlue: '#087EAD',     // Ocean Blue: primary buttons, links, active indicators
  teal: '#12A6A6',          // Marine Teal: highlighted info, active status, secondary buttons

  // Aliases for existing screens
  primary: '#087EAD',
  primaryDark: '#073B5C',
  primaryLight: '#12A6A6',
  primaryMuted: '#DFF3F5',
  accent: '#12A6A6',
  accentLight: '#12A6A6',

  // Secondary
  secondary: '#F4A340',     // Safety Amber
  secondaryDark: '#D97706',
  secondaryLight: '#FEF3C7',

  // Background Colors
  iceWhite: '#F4F8FB',      // Ice White: main screen backgrounds
  pureWhite: '#FFFFFF',     // Pure White: cards, inputs, sheets
  seaMist: '#DFF3F5',       // Sea Mist: info cards, highlighted panels
  background: '#F4F8FB',
  backgroundMid: '#FFFFFF',
  backgroundLight: '#DFF3F5',
  surface: '#FFFFFF',
  surfaceLight: '#DFF3F5',

  // Supporting Colors
  amber: '#F4A340',
  success: '#16A36A',
  successLight: '#DCFCE7',
  danger: '#E5484D',
  dangerLight: '#FEE2E2',
  warning: '#F4A340',
  warningLight: '#FEF3C7',
  info: '#087EAD',
  infoLight: '#DFF3F5',
  slate: '#64748B',

  // SOS emergency
  sos: '#E5484D',
  sosDark: '#B91C1C',
  sosGlow: 'rgba(229, 72, 77, 0.25)',

  // Text
  textPrimary: '#102A43',
  text: '#102A43',
  textSecondary: '#64748B',
  textMuted: '#64748B',
  textInverse: '#FFFFFF',

  // Borders
  border: '#E2E8F0',
  borderLight: '#CBD5E1',

  // Map zone safety colors
  zonesSafe: '#16A36A',
  zonesCaution: '#F4A340',
  zonesRestricted: '#E5484D',
  zonesDanger: '#E5484D',

  // Misc
  white: '#FFFFFF',
  black: '#000000',
  transparent: 'transparent',
  overlay: 'rgba(7, 59, 92, 0.52)',
  cardGlass: 'rgba(255, 255, 255, 0.94)',
};

// ─── Spacing ────────────────────────────────────────────────────────────────
export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

// ─── Border Radius ──────────────────────────────────────────────────────────
export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
};

// ─── Font Sizes ─────────────────────────────────────────────────────────────
export const FONT_SIZE = {
  xs: 11,
  sm: 12,
  md: 14,
  base: 16,
  lg: 18,
  xl: 20,
  xxl: 24,
  xxxl: 28,
  display: 34,
};

// ─── Font Families ──────────────────────────────────────────────────────────
export const FONTS = {
  regular: 'System',
  medium: 'System',
  bold: 'System',
  tamilRegular: 'NotoSansTamil-Regular',
  tamilBold: 'NotoSansTamil-Bold',
};

// ─── Subtle Marine Shadows ──────────────────────────────────────────────────
export const SHADOWS = {
  sm: {
    shadowColor: '#073B5C',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  small: {
    shadowColor: '#073B5C',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  md: {
    shadowColor: '#073B5C',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  medium: {
    shadowColor: '#073B5C',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  lg: {
    shadowColor: '#073B5C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 7,
  },
  primary: {
    shadowColor: '#087EAD',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 5,
  },
  sos: {
    shadowColor: '#E5484D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 8,
  },
};
