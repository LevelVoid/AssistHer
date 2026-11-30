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

// ── Groq API key ────────────────────────────────────────────────────────────
// Stored in src/config/env.ts (git-ignored) — mirrors Secrets.xcconfig in iOS.
// If the file doesn't exist yet, AIBrain gracefully falls back or errors.
let GROQ_API_KEY = '';
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  GROQ_API_KEY = require('./src/config/env').GROQ_API_KEY ?? '';
} catch {
  console.warn('[App] env.ts not found — Groq cloud fallback will fail. Create src/config/env.ts');
}

export default function App(): React.JSX.Element {

  useEffect(() => {
    // Initialise AIBrain with cloud API key (local model slot is empty until Phase 3)
    initAIBrain(GROQ_API_KEY);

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

