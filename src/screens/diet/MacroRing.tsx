/**
 * MacroRing — 1:1 iOS parity port of NutritionHeaderCollectionViewCell.swift (diet.png).
 *
 * Layout:
 *   Top row: Calories label + large "390 / 1930 kcal" on the left,
 *            circular SVG completion ring with fork & knife icon on the right.
 *   Bottom inset tray: 3-column horizontal stack of Protein, Carbohydrates, Fats
 *                      with thin colored progress bars.
 */

import React from 'react';
import {View, Text, StyleSheet} from 'react-native';
import Svg, {Circle} from 'react-native-svg';
import {Utensils} from 'lucide-react-native';
import {Colors, Spacing} from '../../theme';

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

const RING_SIZE = 84;
const STROKE = 9;
const R = (RING_SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * R;

function CompletionCircle({calories, goal}: {calories: number; goal: number}) {
  const pct = goal > 0 ? Math.min(Math.max(calories / goal, 0), 1) : 0;
  const dash = pct * CIRCUMFERENCE;
  const gap = CIRCUMFERENCE - dash;

  return (
    <View style={styles.ringWrap}>
      <Svg
        width={RING_SIZE}
        height={RING_SIZE}
        style={{position: 'absolute', transform: [{rotate: '-90deg'}]}}>
        <Circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={R}
          stroke="#E5E5EA"
          strokeWidth={STROKE}
          fill="none"
        />
        {pct > 0 && (
          <Circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={R}
            stroke="#FE7A96"
            strokeWidth={STROKE}
            fill="none"
            strokeDasharray={`${dash} ${gap}`}
            strokeLinecap="round"
          />
        )}
      </Svg>
      <Utensils color="#FE7A96" size={26} strokeWidth={2.2} />
    </View>
  );
}

function MacroColumn({
  label,
  value,
  goal,
  color,
}: {
  label: string;
  value: number;
  goal: number;
  color: string;
}) {
  const pct = goal > 0 ? Math.min(Math.max(value / goal, 0), 1) : 0;
  return (
    <View style={styles.macroCol}>
      <Text style={styles.macroNums} numberOfLines={1}>
        <Text style={styles.macroVal}>{value}</Text>
        <Text style={styles.macroGoal}> / {goal} g</Text>
      </Text>
      <Text style={styles.macroLabel} numberOfLines={1}>
        {label}
      </Text>
      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            {
              width: `${Math.max(pct > 0 ? 6 : 0, Math.round(pct * 100))}%` as any,
              backgroundColor: color,
            },
          ]}
        />
      </View>
    </View>
  );
}

export function MacroRing({
  calories,
  goalCalories,
  protein,
  goalProtein,
  carbs,
  goalCarbs,
  fats,
  goalFats,
}: MacroRingProps) {
  return (
    <View style={styles.card}>
      {/* Top row: Calories left, completion circle right */}
      <View style={styles.topRow}>
        <View style={styles.calBlock}>
          <Text style={styles.calHeading}>Calories</Text>
          <View style={styles.calNumbersRow}>
            <Text style={styles.calValue}>{calories}</Text>
            <Text style={styles.calGoal}> / {goalCalories} kcal</Text>
          </View>
        </View>
        <CompletionCircle calories={calories} goal={goalCalories} />
      </View>

      {/* Bottom horizontal stack: Protein, Carbohydrates, Fats */}
      <View style={styles.macroTray}>
        <MacroColumn label="Protein" value={protein} goal={goalProtein} color="#34C759" />
        <MacroColumn label="Carbohydrates" value={carbs} goal={goalCarbs} color="#FF9500" />
        <MacroColumn label="Fats" value={fats} goal={goalFats} color="#5856D6" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.white,
    borderRadius: 22,
    padding: 18,
    marginBottom: Spacing.lg,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  calBlock: {
    flex: 1,
    paddingRight: 12,
  },
  calHeading: {
    fontSize: 17,
    fontWeight: '500',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  calNumbersRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
  },
  calValue: {
    fontSize: 36,
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: -0.6,
  },
  calGoal: {
    fontSize: 20,
    fontWeight: '400',
    color: '#6E6E73',
  },
  ringWrap: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  macroTray: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 14,
    backgroundColor: '#F7F7F9',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  macroCol: {
    flex: 1,
  },
  macroNums: {
    marginBottom: 3,
  },
  macroVal: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  macroGoal: {
    fontSize: 14,
    fontWeight: '400',
    color: '#6E6E73',
  },
  macroLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.textPrimary,
    marginBottom: 7,
  },
  track: {
    height: 4.5,
    borderRadius: 3,
    backgroundColor: '#E5E5EA',
    overflow: 'hidden',
  },
  fill: {
    height: 4.5,
    borderRadius: 3,
  },
});
