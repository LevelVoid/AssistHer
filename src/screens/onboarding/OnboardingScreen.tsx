/**
 * Onboarding screen — placeholder for the 8-step onboarding flow.
 * Will be replaced with a paged flow matching the iOS Onboarding.storyboard:
 * Name → DOB → Height → Weight → Diet Pattern → Activity Level → PCOS Phenotype → Period Log
 *
 * For now, this is a simple "Get Started" screen to unblock navigation testing.
 */
import React from 'react';
import {View, Text, StyleSheet, TouchableOpacity} from 'react-native';
import {Colors, Typography, Spacing} from '../../theme';
import {useAppStore} from '../../stores/appStore';

export default function OnboardingScreen() {
  const setOnboardingComplete = useAppStore(s => s.setOnboardingComplete);

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>Welcome to Adira</Text>
        <Text style={styles.subtitle}>
          Your personal PCOS health companion.{'\n'}
          Track cycles, nutrition, workouts, and get{'\n'}
          AI-powered health insights — all offline.
        </Text>
      </View>

      <TouchableOpacity
        style={styles.button}
        onPress={setOnboardingComplete}
        activeOpacity={0.8}>
        <Text style={styles.buttonText}>Get Started</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.primaryLight,
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xxl,
    paddingTop: 120,
    paddingBottom: 60,
  },
  content: {
    alignItems: 'center',
  },
  title: {
    ...Typography.largeTitle,
    color: Colors.primary,
    marginBottom: Spacing.lg,
  },
  subtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
  },
  button: {
    backgroundColor: Colors.primary,
    borderRadius: 16,
    paddingVertical: Spacing.lg,
    alignItems: 'center',
    shadowColor: Colors.primary,
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  buttonText: {
    ...Typography.button,
    color: Colors.white,
  },
});
