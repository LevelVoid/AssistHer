/**
 * GifImage — animated GIF component.
 *
 * Android: uses the standard <Image> — Fresco handles GIF animation natively.
 */

import React from 'react';
import { Image, StyleProp, ImageStyle } from 'react-native';

interface GifImageProps {
  source: ReturnType<typeof require>;
  style?: StyleProp<ImageStyle>;
  resizeMode?: 'contain' | 'cover' | 'stretch' | 'center';
}

export default function GifImage({ source, style, resizeMode = 'contain' }: GifImageProps) {
  // Android: Fresco handles GIF animation natively via Image component
  return <Image source={source} style={style} resizeMode={resizeMode} />;
}
