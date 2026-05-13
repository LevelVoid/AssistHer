/**
 * Workout screen — placeholder for Phase 2.
 * Will contain: routine list, explore routines, workout calendar shortcut.
 * Mirrors WorkoutViewController.swift.
 */
import React from 'react';
import {View, Text, StyleSheet, ScrollView} from 'react-native';
import {Colors, Typography, Spacing} from '../../theme';

export default function WorkoutScreen() {
  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}>
      <View style={styles.sectionCard}>
        <Text style={styles.cardTitle}>My Routines</Text>
        <Text style={styles.placeholder}>Custom routines will appear here</Text>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.cardTitle}>Explore Routines</Text>
        <Text style={styles.placeholder}>Phase-based routine suggestions</Text>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.cardTitle}>This Week</Text>
        <Text style={styles.placeholder}>Workout history chart</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.primaryLight,
  },
  content: {
    padding: Spacing.lg,
    paddingBottom: 100,
  },
  sectionCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  cardTitle: {
    ...Typography.title3,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  placeholder: {
    ...Typography.body,
    color: Colors.textTertiary,
    textAlign: 'center',
    paddingVertical: Spacing.xl,
  },
});
