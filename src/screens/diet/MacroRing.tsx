/**
 * MacroRing — circular calorie progress + 3 macro progress bars.
 * Mirrors NutritionHeaderCollectionViewCell.swift.
 */
import React from 'react';
import {View, Text, StyleSheet, TouchableOpacity} from 'react-native';
import {Colors, Typography, Spacing} from '../../theme';

interface MacroRingProps {
  calories: number;
  goalCalories: number;
  protein: number;
  goalProtein: number;
  carbs: number;
  goalCarbs: number;
  fats: number;
  goalFats: number;
}

function MacroBar({label, value, goal, color}: {label: string; value: number; goal: number; color: string}) {
  const pct = goal > 0 ? Math.min(value / goal, 1) : 0;
  return (
    <View style={bar.wrapper}>
      <View style={bar.row}>
        <Text style={bar.label}>{label}</Text>
        <Text style={bar.value}>{value}g <Text style={bar.goal}>/ {goal}g</Text></Text>
      </View>
      <View style={bar.track}>
        <View style={[bar.fill, {width: `${Math.round(pct * 100)}%` as any, backgroundColor: color}]} />
      </View>
    </View>
  );
}

export function MacroRing({
  calories, goalCalories,
  protein, goalProtein,
  carbs, goalCarbs,
  fats, goalFats,
}: MacroRingProps) {
  const calPct = goalCalories > 0 ? Math.min(calories / goalCalories, 1) : 0;
  const strokeDash = 2 * Math.PI * 38; // circumference of r=38 circle

  return (
    <View style={ring.card}>
      {/* Calorie ring (SVG-free approximation via border) */}
      <View style={ring.ringWrap}>
        <View style={[ring.ring, {
          borderColor: Colors.divider,
          borderTopColor: Colors.primary,
          transform: [{rotate: `${calPct * 360}deg`}],
        }]} />
        <View style={ring.ringInner}>
          <Text style={ring.calValue}>{calories}</Text>
          <Text style={ring.calLabel}>kcal</Text>
          <Text style={ring.calGoal}>/ {goalCalories}</Text>
        </View>
      </View>

      {/* Macro bars */}
      <View style={ring.bars}>
        <MacroBar label="Protein" value={protein} goal={goalProtein} color="#4CAF50" />
        <MacroBar label="Carbs"   value={carbs}   goal={goalCarbs}   color="#FF9800" />
        <MacroBar label="Fats"    value={fats}     goal={goalFats}    color="#5C6BC0" />
      </View>
    </View>
  );
}

const bar = StyleSheet.create({
  wrapper: {marginBottom: 10},
  row: {flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4},
  label: {...Typography.caption1, color: Colors.textSecondary, fontWeight: '600'},
  value: {...Typography.caption1, color: Colors.textPrimary, fontWeight: '700'},
  goal: {color: Colors.textTertiary, fontWeight: '400'},
  track: {height: 6, borderRadius: 3, backgroundColor: Colors.primaryLight, overflow: 'hidden'},
  fill: {height: 6, borderRadius: 3},
});

const ring = StyleSheet.create({
  card: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 20,
    padding: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.lg,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
    marginBottom: Spacing.md,
  },
  ringWrap: {width: 100, height: 100, alignItems: 'center', justifyContent: 'center'},
  ring: {
    position: 'absolute',
    width: 96, height: 96,
    borderRadius: 48,
    borderWidth: 8,
    borderColor: Colors.divider,
  },
  ringInner: {alignItems: 'center'},
  calValue: {...Typography.title1, color: Colors.textPrimary},
  calLabel: {...Typography.caption1, color: Colors.textTertiary},
  calGoal: {...Typography.caption1, color: Colors.textTertiary},
  bars: {flex: 1},
});
