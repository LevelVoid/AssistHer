/**
 * DietCalendarScreen — port of DietCalendarLogsViewController + DayLoggedMealViewController.
 *
 * iOS-matched UX:
 * - #FCEEED background, white 20px-radius calendar card
 * - Month navigation arrows, pink dot under dates with logged meals
 * - Selected date highlighted with pink circle (#FE7A96)
 * - Below calendar: selected day's macro summary + logged meals list
 * - Header button → NutritionChartScreen
 */

import React, {useCallback, useEffect, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useNavigation} from '@react-navigation/native';
import {BarChart3, ChevronLeft, ChevronRight, Utensils} from 'lucide-react-native';
import {Q} from '@nozbe/watermelondb';
import {Colors, Typography, Spacing} from '../../theme';
import {database} from '../../models/database';
import {DailyContext, FoodLog} from '../../models';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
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

interface DayMealSummary {
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
}

export default function DietCalendarScreen() {
  const navigation = useNavigation<any>();
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedKey, setSelectedKey] = useState(
    dateKey(now.getFullYear(), now.getMonth(), now.getDate()),
  );
  const [mealsByDate, setMealsByDate] = useState<Record<string, DayMealSummary[]>>({});

  const loadMonthMeals = useCallback(async (year: number, month: number) => {
    try {
      const startStr = `${year}-${pad2(month + 1)}-01`;
      const lastDay = new Date(year, month + 1, 0).getDate();
      const endStr = `${year}-${pad2(month + 1)}-${pad2(lastDay)}`;

      const ctxCol = database.collections.get<DailyContext>('daily_contexts');
      const foodCol = database.collections.get<FoodLog>('food_logs');

      const contexts = await ctxCol
        .query(Q.where('date', Q.gte(startStr)), Q.where('date', Q.lte(endStr)))
        .fetch();

      const map: Record<string, DayMealSummary[]> = {};
      await Promise.all(
        contexts.map(async ctx => {
          const logs = await foodCol.query(Q.where('daily_context_id', ctx.id)).fetch();
          if (logs.length > 0) {
            map[ctx.date] = logs.map(l => ({
              name: l.name,
              calories: Math.round(l.customCalories || 0),
              protein: Math.round(l.proteinContent || 0),
              carbs: Math.round(l.carbsContent || 0),
              fats: Math.round(l.fatsContent || 0),
            }));
          }
        }),
      );
      setMealsByDate(map);
    } catch (e) {
      console.warn('[DietCalendar] load error:', e);
    }
  }, []);

  useEffect(() => {
    loadMonthMeals(viewYear, viewMonth);
  }, [viewYear, viewMonth, loadMonthMeals]);

  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const selectedMeals = mealsByDate[selectedKey] ?? [];
  const totals = selectedMeals.reduce(
    (acc, m) => ({
      cal: acc.cal + m.calories,
      p: acc.p + m.protein,
      c: acc.c + m.carbs,
      f: acc.f + m.fats,
    }),
    {cal: 0, p: 0, c: 0, f: 0},
  );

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
        {/* Quick link to Nutrition Trends Chart */}
        <TouchableOpacity
          style={styles.chartBanner}
          activeOpacity={0.85}
          onPress={() => navigation.navigate('NutritionChart')}>
          <View style={styles.chartIcon}>
            <BarChart3 color={Colors.primary} size={20} />
          </View>
          <View style={{flex: 1}}>
            <Text style={styles.chartBannerTitle}>Nutrition Trends</Text>
            <Text style={styles.chartBannerSub}>View weekly & monthly macro charts</Text>
          </View>
          <ChevronRight color={Colors.textTertiary} size={20} />
        </TouchableOpacity>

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
              const hasMeals = (mealsByDate[k]?.length ?? 0) > 0;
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
                  {hasMeals ? <View style={styles.mealDot} /> : <View style={{height: 7}} />}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Selected Day Summary */}
        <Text style={styles.dayHeading}>
          {new Date(selectedKey).toLocaleDateString('en-IN', {
            weekday: 'short',
            day: 'numeric',
            month: 'long',
          })}
        </Text>

        {selectedMeals.length === 0 ? (
          <View style={styles.emptyCard}>
            <Utensils color={Colors.textTertiary} size={28} />
            <Text style={styles.emptyText}>No meals logged on this day</Text>
          </View>
        ) : (
          <View style={styles.card}>
            <View style={styles.macroSummaryRow}>
              <View style={styles.macroPill}>
                <Text style={styles.macroVal}>{totals.cal}</Text>
                <Text style={styles.macroLbl}>kcal</Text>
              </View>
              <View style={styles.macroPill}>
                <Text style={[styles.macroVal, {color: '#4CAF50'}]}>{totals.p}g</Text>
                <Text style={styles.macroLbl}>Protein</Text>
              </View>
              <View style={styles.macroPill}>
                <Text style={[styles.macroVal, {color: '#F28111'}]}>{totals.c}g</Text>
                <Text style={styles.macroLbl}>Carbs</Text>
              </View>
              <View style={styles.macroPill}>
                <Text style={[styles.macroVal, {color: '#5A4DD9'}]}>{totals.f}g</Text>
                <Text style={styles.macroLbl}>Fats</Text>
              </View>
            </View>

            {selectedMeals.map((m, idx) => (
              <View
                key={`${m.name}-${idx}`}
                style={[styles.mealRow, idx === selectedMeals.length - 1 && {borderBottomWidth: 0}]}>
                <View style={{flex: 1}}>
                  <Text style={styles.mealName}>{m.name}</Text>
                  <Text style={styles.mealMacros}>
                    P {m.protein}g · C {m.carbs}g · F {m.fats}g
                  </Text>
                </View>
                <Text style={styles.mealCal}>{m.calories} kcal</Text>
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
  chartBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  chartIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#fee6f3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartBannerTitle: {...Typography.callout, fontWeight: '700', color: Colors.textPrimary},
  chartBannerSub: {...Typography.caption1, color: Colors.textSecondary},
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
  mealDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#FE7A96',
    marginTop: 2,
  },
  dayHeading: {
    ...Typography.title3,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  emptyCard: {
    backgroundColor: Colors.white,
    borderRadius: 20,
    padding: Spacing.xl,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {...Typography.callout, color: Colors.textTertiary},
  macroSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: Spacing.md,
    marginBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  macroPill: {alignItems: 'center', flex: 1},
  macroVal: {fontSize: 17, fontWeight: '700', color: Colors.textPrimary},
  macroLbl: {...Typography.caption1, color: Colors.textSecondary, marginTop: 2},
  mealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  mealName: {...Typography.callout, fontWeight: '600', color: Colors.textPrimary},
  mealMacros: {...Typography.caption1, color: Colors.textSecondary, marginTop: 2},
  mealCal: {...Typography.callout, fontWeight: '700', color: Colors.primary},
});
