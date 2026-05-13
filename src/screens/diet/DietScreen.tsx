/**
 * Diet screen — placeholder for Phase 2.
 * Will contain: macro tracker ring, food log list, meal recommendations.
 * Mirrors DietViewController.swift.
 */
import React from 'react';
import {View, Text, StyleSheet, ScrollView} from 'react-native';
import {Colors, Typography, Spacing} from '../../theme';

export default function DietScreen() {
  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}>
      <View style={styles.macroCard}>
        <Text style={styles.cardTitle}>Today's Nutrition</Text>
        <Text style={styles.placeholder}>Macro ring chart will appear here</Text>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.cardTitle}>Meals Logged</Text>
        <Text style={styles.placeholder}>Food log entries will appear here</Text>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.cardTitle}>Recommended for You</Text>
        <Text style={styles.placeholder}>AI meal cards will appear here</Text>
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
  macroCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    padding: Spacing.xl,
    marginBottom: Spacing.lg,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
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
