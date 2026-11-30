/**
 * FullCalendarScreen — port of FullCalendarViewController.swift.
 *
 * - 13-month scrollable calendar (6 past + current + 6 future)
 * - Period dates highlighted in pink (#FE7A96)
 * - Today highlighted with pink outline
 * - Grey dot below dates that have logged symptoms
 * - Tap any day to view logged symptoms in a detail sheet
 */

import React, {useEffect, useMemo, useRef, useState, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  ScrollView,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {X, CalendarPlus} from 'lucide-react-native';
import {Colors, Typography, Spacing} from '../../theme';
import {getAllCycles, startPeriod} from '../../models/stores/CycleDataStore';
import {getLastNDaysContexts} from '../../models/stores/DailyContextStore';
import {getSymptomsForContext} from '../../models/stores/SymptomLogStore';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toKey(year: number, monthIdx: number, day: number): string {
  return `${year}-${pad2(monthIdx + 1)}-${pad2(day)}`;
}

interface MonthData {
  key: string;
  year: number;
  month: number; // 0-indexed
  days: (number | null)[];
}

function build13Months(): MonthData[] {
  const now = new Date();
  const list: MonthData[] = [];
  for (let offset = -6; offset <= 6; offset++) {
    const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const year = d.getFullYear();
    const month = d.getMonth();
    const firstWeekday = d.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) cells.push(day);
    list.push({key: `${year}-${month}`, year, month, days: cells});
  }
  return list;
}

export default function FullCalendarScreen() {
  const months = useMemo(() => build13Months(), []);
  const listRef = useRef<FlatList<MonthData>>(null);

  const todayKey = useMemo(() => {
    const now = new Date();
    return toKey(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const [periodDates, setPeriodDates] = useState<Set<string>>(new Set());
  const [symptomsByDate, setSymptomsByDate] = useState<Record<string, string[]>>({});
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const loadCalendarData = useCallback(async () => {
    try {
      // Build set of period dates (mark 5 days from each logged cycle startDate)
      const cycles = await getAllCycles();
      const pSet = new Set<string>();
      for (const c of cycles) {
        const start = new Date(c.startDate);
        if (isNaN(start.getTime())) continue;
        for (let i = 0; i < 5; i++) {
          const d = new Date(start);
          d.setDate(start.getDate() + i);
          pSet.add(toKey(d.getFullYear(), d.getMonth(), d.getDate()));
        }
      }
      setPeriodDates(pSet);

      // Load symptoms for the last 180 days
      const contexts = await getLastNDaysContexts(180);
      const map: Record<string, string[]> = {};
      await Promise.all(
        contexts.map(async ctx => {
          const logs = await getSymptomsForContext(ctx.id);
          if (logs.length > 0) {
            map[ctx.date] = Array.from(new Set(logs.map(l => l.symptomName)));
          }
        }),
      );
      setSymptomsByDate(map);
    } catch (e) {
      console.warn('[FullCalendar] load error:', e);
    }
  }, []);

  useEffect(() => {
    loadCalendarData();
    // Auto-scroll to current month (index 6)
    const timer = setTimeout(() => {
      listRef.current?.scrollToIndex({index: 6, animated: false});
    }, 100);
    return () => clearTimeout(timer);
  }, [loadCalendarData]);

  const handleLogPeriodForSelected = useCallback(async () => {
    if (!selectedDate) return;
    await startPeriod(new Date(selectedDate));
    await loadCalendarData();
    setSelectedDate(null);
  }, [selectedDate, loadCalendarData]);

  const selectedSymptoms = selectedDate ? symptomsByDate[selectedDate] ?? [] : [];
  const selectedIsPeriod = selectedDate ? periodDates.has(selectedDate) : false;

  return (
    <SafeAreaView style={styles.root} edges={['bottom']}>
      {/* Legend */}
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, {backgroundColor: '#FE7A96'}]} />
          <Text style={styles.legendText}>Period</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, {borderWidth: 1.5, borderColor: '#FE7A96'}]} />
          <Text style={styles.legendText}>Today</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, {backgroundColor: '#9E9E9E', width: 7, height: 7}]} />
          <Text style={styles.legendText}>Symptoms</Text>
        </View>
      </View>

      <FlatList
        ref={listRef}
        data={months}
        keyExtractor={m => m.key}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        onScrollToIndexFailed={() => {}}
        renderItem={({item}) => (
          <View style={styles.monthCard}>
            <Text style={styles.monthTitle}>
              {MONTH_NAMES[item.month]} {item.year}
            </Text>

            <View style={styles.weekRow}>
              {WEEKDAYS.map((w, idx) => (
                <Text key={idx} style={styles.weekLabel}>
                  {w}
                </Text>
              ))}
            </View>

            <View style={styles.daysGrid}>
              {item.days.map((day, idx) => {
                if (day === null) {
                  return <View key={`empty-${idx}`} style={styles.dayCell} />;
                }
                const dateKey = toKey(item.year, item.month, day);
                const isPeriod = periodDates.has(dateKey);
                const isToday = dateKey === todayKey;
                const hasSymptoms = (symptomsByDate[dateKey]?.length ?? 0) > 0;

                return (
                  <TouchableOpacity
                    key={dateKey}
                    style={styles.dayCell}
                    activeOpacity={0.7}
                    onPress={() => setSelectedDate(dateKey)}>
                    <View
                      style={[
                        styles.dayCircle,
                        isPeriod && styles.dayPeriod,
                        !isPeriod && isToday && styles.dayToday,
                      ]}>
                      <Text
                        style={[
                          styles.dayText,
                          isPeriod && styles.dayTextPeriod,
                          !isPeriod && isToday && styles.dayTextToday,
                        ]}>
                        {day}
                      </Text>
                    </View>
                    {hasSymptoms ? <View style={styles.symptomDot} /> : <View style={styles.dotSpacer} />}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}
      />

      {/* Day Symptom Detail Sheet */}
      <Modal
        visible={selectedDate !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedDate(null)}>
        <View style={styles.sheetBackdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                {selectedDate
                  ? new Date(selectedDate).toLocaleDateString('en-IN', {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })
                  : ''}
              </Text>
              <TouchableOpacity onPress={() => setSelectedDate(null)} style={styles.closeBtn}>
                <X color={Colors.textPrimary} size={18} />
              </TouchableOpacity>
            </View>

            {selectedIsPeriod && (
              <View style={styles.periodBanner}>
                <Text style={styles.periodBannerText}>Period day logged</Text>
              </View>
            )}

            <ScrollView style={{maxHeight: 220}}>
              {selectedSymptoms.length > 0 ? (
                <View style={styles.symptomChipWrap}>
                  {selectedSymptoms.map(s => (
                    <View key={s} style={styles.symptomChip}>
                      <Text style={styles.symptomChipText}>{s}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={styles.noSymptoms}>No symptoms logged on this day.</Text>
              )}
            </ScrollView>

            {!selectedIsPeriod && (
              <TouchableOpacity style={styles.logPeriodBtn} onPress={handleLogPeriodForSelected}>
                <CalendarPlus color={Colors.white} size={16} />
                <Text style={styles.logPeriodBtnText}>Log Period Start on This Date</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: Colors.primaryLight},
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
    paddingVertical: 10,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  legendItem: {flexDirection: 'row', alignItems: 'center', gap: 6},
  legendDot: {width: 11, height: 11, borderRadius: 6},
  legendText: {...Typography.caption1, color: Colors.textSecondary},
  listContent: {padding: Spacing.lg, gap: Spacing.md, paddingBottom: 40},
  monthCard: {
    backgroundColor: Colors.white,
    borderRadius: 20,
    padding: Spacing.lg,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  monthTitle: {
    ...Typography.title3,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  weekLabel: {
    width: '14.28%',
    textAlign: 'center',
    ...Typography.caption1,
    color: Colors.textTertiary,
    fontWeight: '600',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.28%',
    alignItems: 'center',
    paddingVertical: 4,
  },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayPeriod: {
    backgroundColor: '#FE7A96',
  },
  dayToday: {
    borderWidth: 2,
    borderColor: '#FE7A96',
  },
  dayText: {
    fontSize: 16,
    color: Colors.textPrimary,
    fontWeight: '500',
  },
  dayTextPeriod: {
    color: Colors.white,
    fontWeight: '700',
  },
  dayTextToday: {
    color: '#FE7A96',
    fontWeight: '700',
  },
  symptomDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#9E9E9E',
    marginTop: 2,
  },
  dotSpacer: {
    height: 8,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: Spacing.xl,
    paddingBottom: 34,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  sheetTitle: {
    ...Typography.title3,
    color: Colors.textPrimary,
    flex: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodBanner: {
    backgroundColor: '#fee6f3',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: Spacing.md,
  },
  periodBannerText: {
    color: Colors.primary,
    fontWeight: '700',
    fontSize: 15,
  },
  symptomChipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: Spacing.md,
  },
  symptomChip: {
    backgroundColor: Colors.primaryLight,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  symptomChipText: {
    color: Colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  noSymptoms: {
    ...Typography.body,
    color: Colors.textTertiary,
    marginBottom: Spacing.md,
  },
  logPeriodBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FE7A96',
    borderRadius: 16,
    paddingVertical: 14,
    marginTop: Spacing.sm,
  },
  logPeriodBtnText: {
    color: Colors.white,
    fontWeight: '700',
    fontSize: 17,
  },
});
