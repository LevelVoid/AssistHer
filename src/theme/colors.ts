/**
 * Color palette — exact values extracted from the iOS PCOS_App codebase.
 * Every hex value here maps to a UIColor(hex: "...") call in Swift.
 */
export const Colors = {
  // ── Primary brand ──────────────────────────────────────────────────────
  primary: '#FE7A96', // Buttons, FAB, accents, chat user bubble
  primaryLight: '#FCEEED', // Screen backgrounds
  primaryFaded: '#FEE6F3', // Icon pill backgrounds
  primaryBorder: '#F2C0CB', // Card borders, tag outlines
  primaryDark: '#D4516A', // Tags/labels text
  primaryTag: '#FDEEF1', // Tag background

  // ── Cycle phases ───────────────────────────────────────────────────────
  menstrual: '#FFB0B0',
  follicular: '#8CF4F2',
  ovulation: '#FFEFA2',
  luteal: '#DDBFFF',

  // ── Metrics ────────────────────────────────────────────────────────────
  caloriesRed: '#FF5C5C',
  stepsBlue: '#3D8BFF',
  durationTeal: '#00D4C8',
  dietOrange: '#E8624A',

  // ── Sleep quality ──────────────────────────────────────────────────────
  sleepPoor: '#FF6B6B',
  sleepFair: '#FFB347',
  sleepGood: '#4CAF50',
  sleepExcellent: '#7BC8F6',

  // ── Food card color hints ──────────────────────────────────────────────
  foodRed: '#FF5C5C',
  foodGreen: '#4CAF50',
  foodYellow: '#FFB347',

  // ── Chat ───────────────────────────────────────────────────────────────
  userBubble: '#FE7A96',
  botBubble: '#F5F5F5',

  // ── Base ───────────────────────────────────────────────────────────────
  white: '#FFFFFF',
  black: '#000000',
  textPrimary: '#1C1C1E',
  textSecondary: '#8E8E93',
  textTertiary: '#AEAEB2',
  separator: '#E5E5EA',
  divider: '#E5E5EA',    // alias — some screens use divider, some use separator
  cardBackground: '#FFFFFF',
  overlay: 'rgba(0,0,0,0.5)',
} as const;

export type ColorKey = keyof typeof Colors;
