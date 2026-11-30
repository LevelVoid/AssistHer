/**
 * AssistHer — PCOS Health Companion (Android)
 *
 * Root component — equivalent to AppDelegate.swift + SceneDelegate.swift.
 *
 * Startup sequence (mirrors applicationDidFinishLaunching):
 * 1. GestureHandlerRootView — enables gestures
 * 2. SafeAreaProvider — handles screen insets
 * 3. DatabaseProvider — provides WatermelonDB to all screens via context
 * 4. useEffect: initAIBrain → initHealthConnect → syncTodayHealthData
 * 5. RootNavigator — conditional onboarding → main tabs
 */

import React, {useEffect} from 'react';
import {StatusBar, StyleSheet, AppState, AppStateStatus} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {DatabaseProvider} from '@nozbe/watermelondb/react';

import RootNavigator from './src/navigation/RootNavigator';
import {Colors} from './src/theme';
import {database} from './src/models/database';
import {initAIBrain} from './src/services/ai/AIBrain';
import {
  initHealthConnect,
  syncTodayHealthData,
  syncSleepData,
} from './src/services/health/HealthConnectService';

export default function App(): React.JSX.Element {

  useEffect(() => {
    // Initialise AIBrain (Firebase AI Logic Hybrid Inference: Gemini Nano + Gemini 3.5 Flash)
    initAIBrain();

    // Init Health Connect and sync today's data
    // Mirrors -[HealthKitManager requestAuthorisation] in AppDelegate
    initHealthConnect().then(available => {
      if (available) {
        syncTodayHealthData();
        syncSleepData();
      }
    });

    // Re-sync health data whenever the app comes back to foreground
    // Mirrors UIApplicationDidBecomeActiveNotification observer in iOS
    const subscription = AppState.addEventListener(
      'change',
      (nextState: AppStateStatus) => {
        if (nextState === 'active') {
          syncTodayHealthData();
        }
      },
    );

    return () => subscription.remove();
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        {/*
          DatabaseProvider makes `database` available to all child components
          via useDatabase() hook — equivalent to SwiftUI's @Environment(\.managedObjectContext)
          or iOS PersistenceController.shared being globally accessible.
        */}
        <DatabaseProvider database={database}>
          <StatusBar
            barStyle="dark-content"
            backgroundColor={Colors.primaryLight}
          />
          <RootNavigator />
        </DatabaseProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

