/**
 * GifImage — animated GIF component.
 *
 * iOS:   renders GIF inside a transparent WebView (the only reliable way
 *        to get frame-by-frame animation on iOS without extra native libs).
 * Android: uses the standard <Image> — Fresco handles GIF animation natively.
 */

import React from 'react';
import { Image, Platform, StyleProp, ImageStyle, ViewStyle } from 'react-native';
import WebView from 'react-native-webview';

interface GifImageProps {
  source: ReturnType<typeof require>;
  style?: StyleProp<ImageStyle>;
  resizeMode?: 'contain' | 'cover' | 'stretch' | 'center';
}

export default function GifImage({ source, style, resizeMode = 'contain' }: GifImageProps) {
  // Android: Fresco handles GIF animation natively via Image component
  if (Platform.OS === 'android') {
    return <Image source={source} style={style} resizeMode={resizeMode} />;
  }

  // iOS: resolve the bundled asset URI and render inside a WebView
  const resolved = Image.resolveAssetSource(source);
  const uri = resolved?.uri ?? '';
  const objectFit = resizeMode === 'cover' ? 'cover' : 'contain';

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0">
        <style>
          html, body {
            margin: 0; padding: 0;
            width: 100%; height: 100%;
            background: transparent;
            overflow: hidden;
            display: flex;
            align-items: center;
            justify-content: center;
          }
          img {
            width: 100%;
            height: 100%;
            object-fit: ${objectFit};
            display: block;
          }
        </style>
      </head>
      <body>
        <img src="${uri}" />
      </body>
    </html>
  `;

  return (
    <WebView
      source={{ html }}
      style={[{ flex: 1, backgroundColor: 'transparent' }, style as StyleProp<ViewStyle>]}
      scrollEnabled={false}
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      bounces={false}
      originWhitelist={['*']}
      backgroundColor="transparent"
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      automaticallyAdjustContentInsets={false}
    />
  );
}
