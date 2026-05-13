/**
 * Home screen — placeholder for Phase 2.
 * Will contain: cycle header, symptom logger, daily goals,
 * quick actions, sleep card, cycle chart, symptom patterns.
 * Mirrors HomeViewController.swift's UICollectionView sections.
 */
import React from 'react';
import {View, Text, StyleSheet, ScrollView} from 'react-native';
import {Colors, Typography, Spacing} from '../../theme';

export default function HomeScreen() {
  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}>
      <View style={styles.heroCard}>
        <Text style={styles.heroDay}>Day 14</Text>
        <Text style={styles.heroPhase}>Follicular Phase</Text>
        <Text style={styles.heroSubtitle}>Your body is preparing for ovulation</Text>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Today's Signals</Text>
        <Text style={styles.placeholder}>Symptom chips will appear here</Text>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Quick Actions</Text>
        <Text style={styles.placeholder}>Diet + Workout shortcuts</Text>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Daily Goals</Text>
        <Text style={styles.placeholder}>AI-generated goals will appear here</Text>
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
    paddingBottom: 120,
  },
  heroCard: {
    backgroundColor: Colors.primary,
    borderRadius: 20,
    padding: Spacing.xxl,
    marginBottom: Spacing.lg,
    alignItems: 'center',
  },
  heroDay: {
    ...Typography.largeTitle,
    color: Colors.white,
  },
  heroPhase: {
    ...Typography.title3,
    color: Colors.white,
    opacity: 0.9,
    marginTop: Spacing.xs,
  },
  heroSubtitle: {
    ...Typography.callout,
    color: Colors.white,
    opacity: 0.7,
    marginTop: Spacing.sm,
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
  sectionTitle: {
    ...Typography.title3,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  placeholder: {
    ...Typography.body,
    color: Colors.textTertiary,
  },
});
