/**
 * RemindersScreen — port of RemindersViewController.swift.
 *
 * iOS-matched UX:
 * - #FCEEED background, white inset-grouped cards
 * - Meal Reminders (toggle + frequency 1-5 + time steppers)
 * - Workout Reminder (toggle + time stepper)
 * - Sleep Wind-Down Reminder (toggle + time stepper)
 * - Persisted in MMKV (appStorage)
 */

import React, {useEffect, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Switch,
  TouchableOpacity,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Utensils, Dumbbell, Moon, Minus, Plus} from 'lucide-react-native';
import {Colors, Typography, Spacing} from '../../theme';
import {appStorage} from '../../services/storage/mmkv';

const STORAGE_KEY = 'assisther_reminders_v1';

interface ReminderPrefs {
  mealEnabled: boolean;
  mealTimes: number[]; // minutes since midnight
  workoutEnabled: boolean;
  workoutTime: number;
  sleepEnabled: boolean;
  sleepTime: number;
}

const DEFAULT_PREFS: ReminderPrefs = {
  mealEnabled: false,
  mealTimes: [8 * 60, 13 * 60, 19 * 60],
  workoutEnabled: false,
  workoutTime: 17 * 60 + 30,
  sleepEnabled: false,
  sleepTime: 22 * 60,
};

function formatTime(mins: number): string {
  const norm = ((mins % 1440) + 1440) % 1440;
  const h24 = Math.floor(norm / 60);
  const m = norm % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

function TimeStepper({
  value,
  onChange,
}: {
  value: number;
  onChange: (next: number) => void;
}) {
  return (
    <View style={ts.wrap}>
      <TouchableOpacity
        style={ts.btn}
        onPress={() => onChange((((value - 15) % 1440) + 1440) % 1440)}>
        <Minus color={Colors.textPrimary} size={14} />
      </TouchableOpacity>
      <Text style={ts.val}>{formatTime(value)}</Text>
      <TouchableOpacity
        style={ts.btn}
        onPress={() => onChange((((value + 15) % 1440) + 1440) % 1440)}>
        <Plus color={Colors.textPrimary} size={14} />
      </TouchableOpacity>
    </View>
  );
}

const ts = StyleSheet.create({
  wrap: {flexDirection: 'row', alignItems: 'center', gap: 8},
  btn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  val: {minWidth: 74, textAlign: 'center', fontWeight: '700', color: Colors.primary, fontSize: 16},
});

export default function RemindersScreen() {
  const [prefs, setPrefs] = useState<ReminderPrefs>(DEFAULT_PREFS);

  useEffect(() => {
    try {
      const raw = appStorage.getString(STORAGE_KEY);
      if (raw) {
        setPrefs({...DEFAULT_PREFS, ...JSON.parse(raw)});
      }
    } catch {
      // use defaults
    }
  }, []);

  const update = (patch: Partial<ReminderPrefs>) => {
    setPrefs(prev => {
      const next = {...prev, ...patch};
      try {
        appStorage.set(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // non-fatal
      }
      return next;
    });
  };

  const setMealCount = (count: number) => {
    const clamped = Math.max(1, Math.min(5, count));
    const times = [...prefs.mealTimes];
    while (times.length < clamped) {
      times.push((times[times.length - 1] ?? 8 * 60) + 180);
    }
    update({mealTimes: times.slice(0, clamped)});
  };

  return (
    <SafeAreaView style={styles.root} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Meal Reminders */}
        <Text style={styles.sectionLabel}>MEALS</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <View style={[styles.iconWrap, {backgroundColor: '#FFF0ED'}]}>
                <Utensils color="#e8624a" size={18} />
              </View>
              <Text style={styles.rowTitle}>Meal Reminders</Text>
            </View>
            <Switch
              value={prefs.mealEnabled}
              onValueChange={v => update({mealEnabled: v})}
              trackColor={{false: '#DDD', true: '#FE7A96'}}
              thumbColor={Colors.white}
            />
          </View>

          {prefs.mealEnabled && (
            <>
              <View style={styles.divider} />
              <View style={styles.row}>
                <Text style={styles.subLabel}>Meals per day</Text>
                <View style={ts.wrap}>
                  <TouchableOpacity
                    style={ts.btn}
                    onPress={() => setMealCount(prefs.mealTimes.length - 1)}>
                    <Minus color={Colors.textPrimary} size={14} />
                  </TouchableOpacity>
                  <Text style={ts.val}>{prefs.mealTimes.length}</Text>
                  <TouchableOpacity
                    style={ts.btn}
                    onPress={() => setMealCount(prefs.mealTimes.length + 1)}>
                    <Plus color={Colors.textPrimary} size={14} />
                  </TouchableOpacity>
                </View>
              </View>

              {prefs.mealTimes.map((t, idx) => (
                <React.Fragment key={idx}>
                  <View style={styles.divider} />
                  <View style={styles.row}>
                    <Text style={styles.subLabel}>Meal {idx + 1}</Text>
                    <TimeStepper
                      value={t}
                      onChange={nextVal => {
                        const copy = [...prefs.mealTimes];
                        copy[idx] = nextVal;
                        update({mealTimes: copy});
                      }}
                    />
                  </View>
                </React.Fragment>
              ))}
            </>
          )}
        </View>

        {/* Workout Reminder */}
        <Text style={styles.sectionLabel}>WORKOUT</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <View style={[styles.iconWrap, {backgroundColor: '#FFF5E6'}]}>
                <Dumbbell color="#F28111" size={18} />
              </View>
              <Text style={styles.rowTitle}>Workout Reminder</Text>
            </View>
            <Switch
              value={prefs.workoutEnabled}
              onValueChange={v => update({workoutEnabled: v})}
              trackColor={{false: '#DDD', true: '#FE7A96'}}
              thumbColor={Colors.white}
            />
          </View>
          {prefs.workoutEnabled && (
            <>
              <View style={styles.divider} />
              <View style={styles.row}>
                <Text style={styles.subLabel}>Time</Text>
                <TimeStepper
                  value={prefs.workoutTime}
                  onChange={v => update({workoutTime: v})}
                />
              </View>
            </>
          )}
        </View>

        {/* Sleep Reminder */}
        <Text style={styles.sectionLabel}>SLEEP</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <View style={[styles.iconWrap, {backgroundColor: '#EDEBFF'}]}>
                <Moon color="#5A4DD9" size={18} />
              </View>
              <Text style={styles.rowTitle}>Sleep Wind-Down</Text>
            </View>
            <Switch
              value={prefs.sleepEnabled}
              onValueChange={v => update({sleepEnabled: v})}
              trackColor={{false: '#DDD', true: '#5A4DD9'}}
              thumbColor={Colors.white}
            />
          </View>
          {prefs.sleepEnabled && (
            <>
              <View style={styles.divider} />
              <View style={styles.row}>
                <Text style={styles.subLabel}>Bedtime nudge</Text>
                <TimeStepper
                  value={prefs.sleepTime}
                  onChange={v => update({sleepTime: v})}
                />
              </View>
            </>
          )}
        </View>

        <Text style={styles.footer}>
          Your reminder schedule is saved locally on your device.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#FCEEED'},
  content: {padding: Spacing.lg, paddingBottom: 40},
  sectionLabel: {
    ...Typography.caption1,
    color: Colors.textTertiary,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: Spacing.xs,
    marginLeft: 4,
  },
  card: {
    backgroundColor: Colors.white,
    borderRadius: 18,
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.lg,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  rowLeft: {flexDirection: 'row', alignItems: 'center', gap: 10},
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: {...Typography.body, color: Colors.textPrimary, fontWeight: '600'},
  subLabel: {...Typography.body, color: Colors.textSecondary},
  divider: {height: 1, backgroundColor: Colors.divider},
  footer: {
    ...Typography.caption1,
    color: Colors.textTertiary,
    textAlign: 'center',
    marginTop: Spacing.sm,
  },
});
