/**
 * NutritionChartScreen — port of ChartViewController.swift.
 *
 * - #FCEEED background
 * - Metric selector pills (Calories / Protein / Carbs / Fats)
 * - 7-day SVG bar chart with daily goal dashed line & average summary
 */

import React, {useCallback, useEffect, useState} from 'react';
import {View, Text, StyleSheet, ScrollView, TouchableOpacity} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Svg, {Rect, Line, Text as SvgText} from 'react-native-svg';
import {Q} from '@nozbe/watermelondb';
import {Colors, Typography, Spacing} from '../../theme';
import {database} from '../../models/database';
import {DailyContext, FoodLog} from '../../models';
import {getUser, generateGoals} from '../../models/stores/UserStore';

type MetricKey = 'calories' | 'protein' | 'carbs' | 'fats';

const METRICS: {key: MetricKey; label: string; unit: string; color: string}[] = [
  {key: 'calories', label: 'Calories', unit: 'kcal', color: '#FE7A96'},
  {key: 'protein', label: 'Protein', unit: 'g', color: '#4CAF50'},
  {key: 'carbs', label: 'Carbs', unit: 'g', color: '#F28111'},
  {key: 'fats', label: 'Fats', unit: 'g', color: '#5A4DD9'},
];

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface DayTotals {
  label: string;
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
}

export default function NutritionChartScreen() {
  const [metric, setMetric] = useState<MetricKey>('calories');
  const [daysData, setDaysData] = useState<DayTotals[]>([]);
  const [targets, setTargets] = useState({calories: 1800, protein: 90, carbs: 180, fats: 60});

  const load = useCallback(async () => {
    try {
      const user = await getUser();
      if (user) {
        const g = generateGoals(user as any);
        setTargets({
          calories: Math.round(g.diet.dailyCalories / 10) * 10,
          protein: Math.round(g.diet.startingProteinGrams / 5) * 5,
          carbs: Math.round(g.diet.startingCarbsGrams / 5) * 5,
          fats: Math.round(g.diet.startingFatsGrams / 5) * 5,
        });
      }

      const now = new Date();
      const cutoff = new Date(now);
      cutoff.setDate(now.getDate() - 6);
      const cutoffStr = cutoff.toISOString().split('T')[0];

      const ctxCol = database.collections.get<DailyContext>('daily_contexts');
      const foodCol = database.collections.get<FoodLog>('food_logs');
      const contexts = await ctxCol.query(Q.where('date', Q.gte(cutoffStr))).fetch();

      const totalsByDate = new Map<string, {cal: number; p: number; c: number; f: number}>();
      await Promise.all(
        contexts.map(async ctx => {
          const logs = await foodCol.query(Q.where('daily_context_id', ctx.id)).fetch();
          const t = logs.reduce(
            (acc, l) => ({
              cal: acc.cal + (l.customCalories || 0),
              p: acc.p + (l.proteinContent || 0),
              c: acc.c + (l.carbsContent || 0),
              f: acc.f + (l.fatsContent || 0),
            }),
            {cal: 0, p: 0, c: 0, f: 0},
          );
          totalsByDate.set(ctx.date, t);
        }),
      );

      const list: DayTotals[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(now.getDate() - i);
        const key = d.toISOString().split('T')[0];
        const t = totalsByDate.get(key) ?? {cal: 0, p: 0, c: 0, f: 0};
        list.push({
          label: DAYS[d.getDay()],
          calories: Math.round(t.cal),
          protein: Math.round(t.p),
          carbs: Math.round(t.c),
          fats: Math.round(t.f),
        });
      }
      setDaysData(list);
    } catch (e) {
      console.warn('[NutritionChart] load error:', e);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const activeMeta = METRICS.find(m => m.key === metric)!;
  const targetVal = targets[metric];
  const values = daysData.map(d => d[metric]);
  const nonZero = values.filter(v => v > 0);
  const avg = nonZero.length > 0 ? Math.round(nonZero.reduce((a, b) => a + b, 0) / nonZero.length) : 0;

  const chartW = 320;
  const chartH = 160;
  const maxVal = Math.max(targetVal * 1.15, ...values, 10);
  const barW = 24;
  const step = daysData.length > 0 ? (chartW - 24) / daysData.length : 40;
  const targetY = chartH - (targetVal / maxVal) * (chartH - 20);

  return (
    <SafeAreaView style={styles.root} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Metric Selector Pills */}
        <View style={styles.pillRow}>
          {METRICS.map(m => {
            const active = m.key === metric;
            return (
              <TouchableOpacity
                key={m.key}
                style={[styles.pill, active && {backgroundColor: m.color}]}
                onPress={() => setMetric(m.key)}>
                <Text style={[styles.pillText, active && {color: Colors.white}]}>
                  {m.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Chart Card */}
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.subLabel}>7-Day Daily Average</Text>
              <Text style={[styles.bigVal, {color: activeMeta.color}]}>
                {avg} {activeMeta.unit}
              </Text>
            </View>
            <View style={{alignItems: 'flex-end'}}>
              <Text style={styles.subLabel}>Daily Target</Text>
              <Text style={styles.targetVal}>
                {targetVal} {activeMeta.unit}
              </Text>
            </View>
          </View>

          <Svg width="100%" height={chartH + 28} viewBox={`0 0 ${chartW} ${chartH + 28}`}>
            <Line
              x1={8}
              y1={targetY}
              x2={chartW - 8}
              y2={targetY}
              stroke={activeMeta.color}
              strokeOpacity={0.45}
              strokeDasharray="4,4"
              strokeWidth={1.2}
            />
            {daysData.map((d, i) => {
              const val = d[metric];
              const h = val > 0 ? Math.max(8, (val / maxVal) * (chartH - 20)) : 4;
              const x = 12 + i * step + (step - barW) / 2;
              const y = chartH - h;
              return (
                <React.Fragment key={`${d.label}-${i}`}>
                  <Rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx={7}
                    fill={val > 0 ? activeMeta.color : '#EFE5E8'}
                  />
                  {val > 0 && (
                    <SvgText
                      x={x + barW / 2}
                      y={y - 5}
                      fontSize={9}
                      fontWeight="600"
                      fill="#444"
                      textAnchor="middle">
                      {`${val}`}
                    </SvgText>
                  )}
                  <SvgText
                    x={x + barW / 2}
                    y={chartH + 18}
                    fontSize={10}
                    fill="#777"
                    textAnchor="middle">
                    {d.label}
                  </SvgText>
                </React.Fragment>
              );
            })}
          </Svg>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: Colors.primaryLight},
  content: {padding: Spacing.lg, paddingBottom: 40},
  pillRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: Spacing.lg,
  },
  pill: {
    flex: 1,
    backgroundColor: Colors.white,
    paddingVertical: 10,
    borderRadius: 16,
    alignItems: 'center',
  },
  pillText: {fontSize: 12, fontWeight: '700', color: Colors.textSecondary},
  card: {
    backgroundColor: Colors.white,
    borderRadius: 20,
    padding: Spacing.lg,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: Spacing.lg,
  },
  subLabel: {...Typography.caption1, color: Colors.textSecondary},
  bigVal: {fontSize: 26, fontWeight: '700', marginTop: 2},
  targetVal: {fontSize: 16, fontWeight: '700', color: Colors.textPrimary, marginTop: 2},
});
