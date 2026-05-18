/**
 * MacroRing — circular calorie progress (SVG arc) + 3 macro bars.
 * Mirrors NutritionHeaderCollectionViewCell.swift.
 *
 * Uses react-native-svg for a pixel-perfect arc ring now that the
 * native module is available.
 */
import React from 'react';
import {View, Text, StyleSheet} from 'react-native';
import Svg, {Circle} from 'react-native-svg';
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

// ── SVG arc ring ──────────────────────────────────────────────────────────
const RING_SIZE = 100;
const STROKE = 9;
const R = (RING_SIZE - STROKE) / 2;            // radius
const CIRCUMFERENCE = 2 * Math.PI * R;          // full arc length

function CalorieRing({calories, goal}: {calories: number; goal: number}) {
  // clamp 0–1, default 0 when no calories logged
  const pct = goal > 0 ? Math.min(Math.max(calories / goal, 0), 1) : 0;
  const dash = pct * CIRCUMFERENCE;             // filled arc
  const gap  = CIRCUMFERENCE - dash;            // empty arc

  return (
    <View style={{width: RING_SIZE, height: RING_SIZE, alignItems: 'center', justifyContent: 'center'}}>
      <Svg
        width={RING_SIZE}
        height={RING_SIZE}
        style={{position: 'absolute', transform: [{rotate: '-90deg'}]}}>
        {/* Track */}
        <Circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={R}
          stroke={Colors.divider}
          strokeWidth={STROKE}
          fill="none"
        />
        {/* Progress arc */}
        <Circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={R}
          stroke={Colors.primary}
          strokeWidth={STROKE}
          fill="none"
          strokeDasharray={`${dash} ${gap}`}
          strokeLinecap="round"
        />
      </Svg>
      {/* Centre text */}
      <View style={{alignItems: 'center'}}>
        <Text style={ring.calValue}>{calories}</Text>
        <Text style={ring.calLabel}>kcal</Text>
        <Text style={ring.calGoal}>/ {goal}</Text>
      </View>
    </View>
  );
}

// ── Macro progress bar ────────────────────────────────────────────────────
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

// ── Exported component ────────────────────────────────────────────────────
export function MacroRing({
  calories, goalCalories,
  protein, goalProtein,
  carbs, goalCarbs,
  fats, goalFats,
}: MacroRingProps) {
  return (
    <View style={ring.card}>
      <CalorieRing calories={calories} goal={goalCalories} />
      <View style={ring.bars}>
        <MacroBar label="Protein" value={protein} goal={goalProtein} color="#4CAF50" />
        <MacroBar label="Carbs"   value={carbs}   goal={goalCarbs}   color="#FF9800" />
        <MacroBar label="Fats"    value={fats}     goal={goalFats}    color="#5C6BC0" />
      </View>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────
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
  bars: {flex: 1},
  calValue: {...Typography.title2, color: Colors.textPrimary},
  calLabel: {...Typography.caption1, color: Colors.textTertiary},
  calGoal:  {...Typography.caption1, color: Colors.textTertiary},
});
