/**
 * WorkoutCalendarScreen — port of WorkoutCalendarViewController + MetricsViewController.
 *
 * iOS-matched UX:
 * - #FCEEED background, white 20px-radius calendar card
 * - Pink dot under dates with completed workouts
 * - 7-day workout duration SVG bar chart
 * - Selected date's completed workouts + daily steps/calories
 */

import React, {useCallback, useEffect, useState} from 'react';
import {View, Text, StyleSheet, ScrollView, TouchableOpacity} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Svg, {Rect, Text as SvgText} from 'react-native-svg';
import {ChevronLeft, ChevronRight, Dumbbell, Flame, Timer, Footprints} from 'lucide-react-native';
import {Q} from '@nozbe/watermelondb';
import {Colors, Typography, Spacing} from '../../theme';
import {database} from '../../models/database';
import {CompletedWorkout, DailyContext} from '../../models';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

function dateKey(year: number, monthIdx: number, day: number) {
  return `${year}-${pad2(monthIdx + 1)}-${pad2(day)}`;
}

interface WorkoutItem {
  id: string;
  routineName: string;
  durationMin: number;
  calories: number;
}

export default function WorkoutCalendarScreen() {
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedKey, setSelectedKey] = useState(
    dateKey(now.getFullYear(), now.getMonth(), now.getDate()),
  );
  const [workoutsByDate, setWorkoutsByDate] = useState<Record<string, WorkoutItem[]>>({});
  const [activityByDate, setActivityByDate] = useState<Record<string, {steps: number; cals: number}>>({});
  const [weekBars, setWeekBars] = useState<{label: string; mins: number}[]>([]);

  const loadMonth = useCallback(async (year: number, month: number) => {
    try {
      const startStr = `${year}-${pad2(month + 1)}-01`;
      const lastDay = new Date(year, month + 1, 0).getDate();
      const endStr = `${year}-${pad2(month + 1)}-${pad2(lastDay)}`;

      const ctxCol = database.collections.get<DailyContext>('daily_contexts');
      const wkCol = database.collections.get<CompletedWorkout>('completed_workouts');

      const contexts = await ctxCol
        .query(Q.where('date', Q.gte(startStr)), Q.where('date', Q.lte(endStr)))
        .fetch();

      const wMap: Record<string, WorkoutItem[]> = {};
      const aMap: Record<string, {steps: number; cals: number}> = {};

      await Promise.all(
        contexts.map(async ctx => {
          aMap[ctx.date] = {
            steps: Math.round(ctx.stepsCount || 0),
            cals: Math.round(ctx.caloriesBurned || 0),
          };
          const logs = await wkCol.query(Q.where('daily_context_id', ctx.id)).fetch();
          if (logs.length > 0) {
            wMap[ctx.date] = logs.map(w => ({
              id: w.id,
              routineName: w.routineName,
              durationMin: Math.max(1, Math.round((w.durationSeconds || 0) / 60)),
              calories: Math.round(w.caloriesBurned || 0),
            }));
          }
        }),
      );

      setWorkoutsByDate(wMap);
      setActivityByDate(aMap);

      // Build 7-day duration bars
      const bars: {label: string; mins: number}[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const k = dateKey(d.getFullYear(), d.getMonth(), d.getDate());
        const totalMin = (wMap[k] ?? []).reduce((s, w) => s + w.durationMin, 0);
        bars.push({label: DAY_SHORT[d.getDay()], mins: totalMin});
      }
      setWeekBars(bars);
    } catch (e) {
      console.warn('[WorkoutCalendar] load error:', e);
    }
  }, []);

  useEffect(() => {
    loadMonth(viewYear, viewMonth);
  }, [viewYear, viewMonth, loadMonth]);

  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const selectedWorkouts = workoutsByDate[selectedKey] ?? [];
  const selectedActivity = activityByDate[selectedKey] ?? {steps: 0, cals: 0};

  const chartW = 320;
  const chartH = 110;
  const maxMins = Math.max(30, ...weekBars.map(b => b.mins));
  const barW = 24;
  const step = weekBars.length > 0 ? (chartW - 24) / weekBars.length : 40;

  const goPrev = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(y => y - 1);
    } else {
      setViewMonth(m => m - 1);
    }
  };
  const goNext = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(y => y + 1);
    } else {
      setViewMonth(m => m + 1);
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Calendar Card */}
        <View style={styles.card}>
          <View style={styles.monthHeader}>
            <TouchableOpacity onPress={goPrev} style={styles.navArrow}>
              <ChevronLeft color={Colors.textPrimary} size={20} />
            </TouchableOpacity>
            <Text style={styles.monthLabel}>
              {MONTHS[viewMonth]} {viewYear}
            </Text>
            <TouchableOpacity onPress={goNext} style={styles.navArrow}>
              <ChevronRight color={Colors.textPrimary} size={20} />
            </TouchableOpacity>
          </View>

          <View style={styles.weekRow}>
            {WEEKDAYS.map((w, idx) => (
              <Text key={idx} style={styles.weekLabel}>
                {w}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {cells.map((day, idx) => {
              if (day === null) return <View key={`e-${idx}`} style={styles.cell} />;
              const k = dateKey(viewYear, viewMonth, day);
              const isSelected = k === selectedKey;
              const hasWorkouts = (workoutsByDate[k]?.length ?? 0) > 0;
              return (
                <TouchableOpacity
                  key={k}
                  style={styles.cell}
                  onPress={() => setSelectedKey(k)}>
                  <View style={[styles.dayCircle, isSelected && styles.daySelected]}>
                    <Text style={[styles.dayText, isSelected && styles.dayTextSelected]}>
                      {day}
                    </Text>
                  </View>
                  {hasWorkouts ? <View style={styles.workoutDot} /> : <View style={{height: 7}} />}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Weekly Minutes Bar Chart */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Last 7 Days · Active Minutes</Text>
          <Svg width="100%" height={chartH + 24} viewBox={`0 0 ${chartW} ${chartH + 24}`}>
            {weekBars.map((b, i) => {
              const h = b.mins > 0 ? Math.max(8, (b.mins / maxMins) * (chartH - 18)) : 4;
              const x = 12 + i * step + (step - barW) / 2;
              const y = chartH - h;
              return (
                <React.Fragment key={`${b.label}-${i}`}>
                  <Rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx={6}
                    fill={b.mins > 0 ? '#00BFA5' : '#E8EEF0'}
                  />
                  {b.mins > 0 && (
                    <SvgText
                      x={x + barW / 2}
                      y={y - 5}
                      fontSize={9}
                      fontWeight="700"
                      fill="#333"
                      textAnchor="middle">
                      {`${b.mins}m`}
                    </SvgText>
                  )}
                  <SvgText
                    x={x + barW / 2}
                    y={chartH + 16}
                    fontSize={10}
                    fill="#777"
                    textAnchor="middle">
                    {b.label}
                  </SvgText>
                </React.Fragment>
              );
            })}
          </Svg>
        </View>

        {/* Selected Day Details */}
        <Text style={styles.dayHeading}>
          {new Date(selectedKey).toLocaleDateString('en-IN', {
            weekday: 'short',
            day: 'numeric',
            month: 'long',
          })}
        </Text>

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Footprints color="#3B82F6" size={18} />
            <Text style={styles.statVal}>{selectedActivity.steps.toLocaleString()}</Text>
            <Text style={styles.statLbl}>Steps</Text>
          </View>
          <View style={styles.statCard}>
            <Flame color="#FF5252" size={18} />
            <Text style={styles.statVal}>{selectedActivity.cals}</Text>
            <Text style={styles.statLbl}>kcal burnt</Text>
          </View>
        </View>

        {selectedWorkouts.length === 0 ? (
          <View style={styles.emptyCard}>
            <Dumbbell color={Colors.textTertiary} size={26} />
            <Text style={styles.emptyText}>No completed workouts on this day</Text>
          </View>
        ) : (
          <View style={styles.card}>
            {selectedWorkouts.map((w, idx) => (
              <View
                key={w.id}
                style={[
                  styles.workoutRow,
                  idx === selectedWorkouts.length - 1 && {borderBottomWidth: 0},
                ]}>
                <View style={styles.workoutIcon}>
                  <Dumbbell color={Colors.primary} size={18} />
                </View>
                <View style={{flex: 1}}>
                  <Text style={styles.workoutName}>{w.routineName}</Text>
                  <View style={styles.metaRow}>
                    <Timer color={Colors.textSecondary} size={13} />
                    <Text style={styles.metaText}>{w.durationMin} min</Text>
                    <Flame color="#FF5252" size={13} style={{marginLeft: 8}} />
                    <Text style={styles.metaText}>{w.calories} kcal</Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: Colors.primaryLight},
  content: {padding: Spacing.lg, paddingBottom: 40},
  card: {
    backgroundColor: Colors.white,
    borderRadius: 20,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  navArrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: {...Typography.title3, color: Colors.textPrimary},
  weekRow: {flexDirection: 'row', marginBottom: 8},
  weekLabel: {
    width: '14.28%',
    textAlign: 'center',
    ...Typography.caption1,
    color: Colors.textTertiary,
    fontWeight: '600',
  },
  grid: {flexDirection: 'row', flexWrap: 'wrap'},
  cell: {width: '14.28%', alignItems: 'center', paddingVertical: 4},
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  daySelected: {backgroundColor: '#FE7A96'},
  dayText: {fontSize: 14, color: Colors.textPrimary, fontWeight: '500'},
  dayTextSelected: {color: Colors.white, fontWeight: '700'},
  workoutDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#00BFA5',
    marginTop: 2,
  },
  sectionTitle: {
    ...Typography.callout,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  dayHeading: {
    ...Typography.title3,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  statsRow: {flexDirection: 'row', gap: 12, marginBottom: Spacing.md},
  statCard: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: Spacing.md,
    alignItems: 'center',
    gap: 4,
  },
  statVal: {fontSize: 20, fontWeight: '700', color: Colors.textPrimary},
  statLbl: {...Typography.caption1, color: Colors.textSecondary},
  emptyCard: {
    backgroundColor: Colors.white,
    borderRadius: 20,
    padding: Spacing.xl,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {...Typography.callout, color: Colors.textTertiary},
  workoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  workoutIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#fee6f3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  workoutName: {...Typography.callout, fontWeight: '700', color: Colors.textPrimary},
  metaRow: {flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3},
  metaText: {...Typography.caption1, color: Colors.textSecondary},
});
