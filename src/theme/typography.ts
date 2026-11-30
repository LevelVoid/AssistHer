import {TextStyle} from 'react-native';

/**
 * Global font-size adjustment applied to all Typography tokens.
 * Change this single number to scale text across the entire app.
 */
export const FONT_SIZE_OFFSET = 2;

const sz = (base: number) => base + FONT_SIZE_OFFSET;

/**
 * Typography scale matching the iOS app's font usage patterns.
 * iOS uses SF Pro (system font); Android default is Roboto — both are
 * geometric sans-serifs, so visual parity is maintained without a custom font.
 */
export const Typography = {
  /** Large titles — cycle day hero, workout timer */
  largeTitle: {
    fontSize: sz(34),
    fontWeight: '700',
    letterSpacing: 0.37,
  } as TextStyle,

  /** Section headers — "Today's Signals", "Quick Actions" */
  title1: {
    fontSize: sz(22),
    fontWeight: '700',
    letterSpacing: 0.35,
  } as TextStyle,

  /** Card titles — food card name, goal title */
  title2: {
    fontSize: sz(20),
    fontWeight: '600',
    letterSpacing: 0.38,
  } as TextStyle,

  /** Sub-headings — meal macro labels, stat labels */
  title3: {
    fontSize: sz(17),
    fontWeight: '600',
    letterSpacing: -0.41,
  } as TextStyle,

  /** Body text — chat messages, descriptions */
  body: {
    fontSize: sz(16),
    fontWeight: '400',
    letterSpacing: -0.32,
  } as TextStyle,

  /** Secondary body — observation lines, sub-labels */
  callout: {
    fontSize: sz(15),
    fontWeight: '400',
    letterSpacing: -0.24,
  } as TextStyle,

  /** Small labels — tags, timestamps, unit labels */
  footnote: {
    fontSize: sz(13),
    fontWeight: '400',
    letterSpacing: -0.08,
  } as TextStyle,

  /** Tiny captions — chart axes, disclaimers */
  caption: {
    fontSize: sz(11),
    fontWeight: '400',
    letterSpacing: 0.07,
  } as TextStyle,

  /** Button text */
  button: {
    fontSize: sz(17),
    fontWeight: '600',
    letterSpacing: -0.41,
  } as TextStyle,

  /** Subheading — toggle labels, skip text (iOS .subheadline) */
  subhead: {
    fontSize: sz(15),
    fontWeight: '500',
    letterSpacing: -0.24,
  } as TextStyle,

  /** Small captions — selection card descriptions (iOS .caption1) */
  caption1: {
    fontSize: sz(12),
    fontWeight: '400',
    letterSpacing: 0.0,
  } as TextStyle,
} as const;
