/**
 * Spacing scale — derived from the iOS app's NSDirectionalEdgeInsets
 * and constraint constants. Uses a 4pt base grid.
 */
export const Spacing = {
  /** 4pt — tight internal padding */
  xs: 4,
  /** 8pt — icon gaps, inline spacing */
  sm: 8,
  /** 12pt — inter-group spacing in horizontal scroll sections */
  md: 12,
  /** 16pt — standard section padding (leading/trailing), card padding */
  lg: 16,
  /** 20pt — between major UI elements */
  xl: 20,
  /** 24pt — screen edge to FAB, generous gaps */
  xxl: 24,
  /** 32pt — large section separators */
  xxxl: 32,
} as const;

/** Standard card/container styling matching iOS rounded rect cards */
export const CardStyle = {
  borderRadius: 16,
  padding: Spacing.lg,
  shadowColor: '#000',
  shadowOffset: {width: 0, height: 2},
  shadowOpacity: 0.08,
  shadowRadius: 8,
  elevation: 3, // Android shadow equivalent
} as const;
