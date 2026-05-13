/**
 * Adira — PCOS Health Companion (Android)
 *
 * Root component — equivalent to AppDelegate.swift + SceneDelegate.swift.
 *
 * Setup order mirrors iOS:
 * 1. GestureHandlerRootView — enables gestures (like iOS gesture recognizers)
 * 2. SafeAreaProvider — handles screen insets (like safeAreaLayoutGuide)
 * 3. StatusBar — matches the light pink theme
 * 4. RootNavigator — conditional onboarding → main tabs (like SceneDelegate)
 */

import React from 'react';
import {StatusBar, StyleSheet} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {SafeAreaProvider} from 'react-native-safe-area-context';

import RootNavigator from './src/navigation/RootNavigator';
import {Colors} from './src/theme';

export default function App(): React.JSX.Element {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StatusBar
          barStyle="dark-content"
          backgroundColor={Colors.primaryLight}
        />
        <RootNavigator />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
