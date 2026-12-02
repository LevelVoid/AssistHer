/**
 * HomeScreen — 1:1 iOS parity port of HomeViewController.swift (matching home.png).
 *
 * Layout:
 *   - Edge-to-edge #FCEEED canvas (zero sticky opaque top bar)
 *   - Floating white Calendar + Profile pill top-right inside ScrollView
 *   - Hero Cycle Card (pink rounded card, bold title, italic subtitle, Log Period pill)
 *   - "Today's PCOS Signals" — shows ONLY today's logged symptoms + "Log Symptoms +" card
 *   - "Quick Actions" — 2 side-by-side live progress cards (Diet P/C/F + Workout min/kcal/steps)
 *   - "Today's Focus" — AI daily goals (cached per day)
 *   - Sleep Card, Cycle Patterns chart, Symptom Patterns cards
 *   - SymptomLoggerModal with top-right ✓ Save button
 */

import React, {useEffect, useState, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Image,
  FlatList,
  RefreshControl,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useNavigation, useFocusEffect} from '@react-navigation/native';
import {
  MessageCircle,
  CalendarDays,
  CircleUserRound,
  Pill,
  Check,
  Plus,
  X,
  Clock,
  Flame,
  Footprints,
} from 'lucide-react-native';
import {Colors, Typography, Spacing} from '../../theme';
import {
  getCurrentCyclePhase,
  startPeriod,
  getPhaseName,
  getPhaseQuote,
  getRecentCompletedCycles,
} from '../../models/stores/CycleDataStore';
import {getOrCreateTodayContext, getLastNDaysContexts} from '../../models/stores/DailyContextStore';
import {getTodayFoodLogs} from '../../models/stores/FoodLogStore';
import {getUser, generateGoals} from '../../models/stores/UserStore';
import {
  getSymptomsForContext,
  getSymptomFrequency,
  replaceSymptomsForContext,
} from '../../models/stores/SymptomLogStore';
import {aiBrain} from '../../services/ai/AIBrain';
import type {GoalCard} from '../../services/ai/FirebaseAIHybridEngine';
import {ALL_SIGNALS, PCOSSignal} from '../../models/stores/SignalDataStore';
import {SignalDetailScreen} from './SignalDetailScreen';
import {
  SleepCard,
  CyclePatternsCard,
  SymptomPatternsSection,
  type CycleBarPoint,
  type SymptomPatternItem,
} from './HomePatternCards';
import {ImageMap} from '../../assets/images/ImageMap';

// ── Categorized Symptom Logger (matches SymptomCategory.swift) ─────────────

const SYMPTOM_CATEGORIES = [
  {
    title: 'Flow',
    items: [
      {name: 'Light', icon: 'LightFlow'},
      {name: 'Medium', icon: 'MediumFlow'},
      {name: 'Heavy', icon: 'HeavyFlow'},
      {name: 'Super Heavy', icon: 'SuperHeavyFlow'},
    ],
  },
  {
    title: 'Spotting',
    items: [
      {name: 'Red', icon: 'RedSpottingIcon'},
      {name: 'Brown', icon: 'BrownSpottingIcon'},
    ],
  },
  {
    title: 'Skin and Hair',
    items: [
      {name: 'Acne', icon: 'AcneIcon'},
      {name: 'Hair Loss', icon: 'HairLossIcon'},
      {name: 'Darkening', icon: 'SkinDarkeningIcon'},
      {name: 'Hirsutism', icon: 'HirsuitismIcon'},
      {name: 'Skin Tags', icon: 'SkinTagsIcon'},
    ],
  },
  {
    title: 'Lifestyle',
    items: [
      {name: 'Fatigue', icon: 'FatigueIcon'},
      {name: 'Mood Swings', icon: 'MoodSwingIcon'},
      {name: 'Depressed', icon: 'DepressedIcon'},
      {name: 'Anxiety', icon: 'AnxietyIcon'},
    ],
  },
  {
    title: 'Pain',
    items: [
      {name: 'Cramps', icon: 'AbdominalCrampsIcon'},
      {name: 'Tender Breasts', icon: 'ChestPainIcon'},
      {name: 'Lower Back', icon: 'BackPainIcon'},
      {name: 'Headache', icon: 'HeadacheIcon'},
      {name: 'Vulvar Pain', icon: 'VulvarPainIcon'},
    ],
  },
  {
    title: 'Discharge',
    items: [
      {name: 'Dry', icon: 'DryIcon'},
      {name: 'Sticky', icon: 'StickyIcon'},
      {name: 'Creamy', icon: 'CreamyIcon'},
      {name: 'Watery', icon: 'WateryIcon'},
      {name: 'Egg White', icon: 'EggWhiteIcon'},
      {name: 'Unusual', icon: 'UnusualIcon'},
    ],
  },
  {
    title: 'Gut Health',
    items: [
      {name: 'Bloating', icon: 'BloatingIcon'},
      {name: 'Constipated', icon: 'ConstipationIcon'},
      {name: 'Diarrhea', icon: 'DiarrheaIcon'},
      {name: 'Gas', icon: 'GasIcon'},
    ],
  },
];

const SYMPTOM_META: Record<string, {icon: string; category: string}> = (() => {
  const map: Record<string, {icon: string; category: string}> = {};
  for (const cat of SYMPTOM_CATEGORIES) {
    for (const item of cat.items) {
      map[item.name.toLowerCase()] = {icon: item.icon, category: cat.title};
    }
  }
  return map;
})();

function categoryColor(category: string): string {
  const c = category.toLowerCase();
  if (c.includes('nutrition') || c.includes('diet')) return '#e8624a';
  if (c.includes('exercise') || c.includes('workout')) return '#F28111';
  if (c.includes('sleep')) return '#5A4DD9';
  return Colors.primary;
}

// ── 1. Hero Cycle Card (matches home.png) ──────────────────────────────────

function CycleHeader({
  cycleDay,
  phase,
  phaseName,
  quote,
  daysUntilPeriod,
  isLate,
  onLogPeriod,
}: {
  cycleDay: number;
  phase: string;
  phaseName: string;
  quote: string;
  daysUntilPeriod: number | null;
  isLate: boolean;
  onLogPeriod: () => void;
}) {
  let predictionTitle = 'Period Prediction';
  let predictionValue = 'Log a second period to predict';

  if (daysUntilPeriod !== null) {
    if (isLate) {
      predictionTitle = 'Cycle Update';
      predictionValue = 'Cycle may be irregular';
    } else if (daysUntilPeriod === 0) {
      predictionTitle = 'Expected Period';
      predictionValue = 'Today';
    } else if (daysUntilPeriod < 0) {
      predictionTitle = 'Overdue';
      predictionValue = `${Math.abs(daysUntilPeriod)} day${Math.abs(daysUntilPeriod) === 1 ? '' : 's'} late`;
    } else {
      const d = new Date();
      d.setDate(d.getDate() + daysUntilPeriod);
      predictionTitle = 'Expected Period';
      predictionValue = d.toLocaleDateString('en-IN', {month: 'short', day: 'numeric'});
    }
  } else if (cycleDay === 0) {
    predictionTitle = 'Get Started';
    predictionValue = 'Log your first period';
  }

  return (
    <View style={styles.heroCard}>
      <Text style={styles.heroTitle}>
        {cycleDay > 0 ? `Cycle Day ${cycleDay}` : 'No Cycle Logged'}
      </Text>
      {phase !== 'unknown' && (
        <Text style={styles.heroPhase}>{phaseName}</Text>
      )}
      <Text style={styles.heroQuote} numberOfLines={2}>
        {cycleDay > 0 ? quote : 'Track your cycle to get personalised insights'}
      </Text>

      <View style={styles.heroDivider} />

      <View style={styles.heroBottomRow}>
        <View style={{flex: 1, marginRight: 12}}>
          <View style={styles.heroPredLabelRow}>
            <CalendarDays color="rgba(255,255,255,0.85)" size={14} />
            <Text style={styles.heroPredLabel}>{predictionTitle}</Text>
          </View>
          <Text style={styles.heroPredValue} numberOfLines={1}>
            {predictionValue}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.logPeriodPill}
          activeOpacity={0.85}
          onPress={onLogPeriod}>
          <Text style={styles.logPeriodPillText}>Log Period</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ── 2. Today's PCOS Signals (ONLY logged symptoms + Log Symptoms card) ─────

function TodaySignalsSection({
  todaySymptoms,
  onSelectSignal,
  onOpenLogger,
}: {
  todaySymptoms: string[];
  onSelectSignal: (signal: PCOSSignal) => void;
  onOpenLogger: () => void;
}) {
  const loggedCards = todaySymptoms.map(name => {
    const signal = ALL_SIGNALS.find(
      s => s.symptomName.toLowerCase() === name.toLowerCase(),
    );
    const meta = SYMPTOM_META[name.toLowerCase()];
    return {name, signal, meta};
  });

  type Item =
    | {type: 'logged'; name: string; signal?: PCOSSignal; meta?: {icon: string; category: string}}
    | {type: 'add'};

  const items: Item[] = [
    ...loggedCards.map(c => ({type: 'logged' as const, ...c})),
    {type: 'add'},
  ];

  return (
    <View style={styles.sectionBlock}>
      <Text style={styles.sectionHeading}>Today&apos;s PCOS Signals</Text>
      <FlatList
        data={items}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item, idx) =>
          item.type === 'add' ? 'add-card' : `${item.name}-${idx}`
        }
        contentContainerStyle={sy.list}
        renderItem={({item}) => {
          if (item.type === 'add') {
            return (
              <TouchableOpacity
                style={sy.addCard}
                activeOpacity={0.85}
                onPress={onOpenLogger}>
                <Text style={sy.addTitle}>{'Log\nSymptoms'}</Text>
                <Plus color="#FE7A96" size={28} strokeWidth={2} />
              </TouchableOpacity>
            );
          }

          const imgSrc =
            (item.meta?.icon && ImageMap[item.meta.icon]) ||
            (item.signal?.illustration && ImageMap[item.signal.illustration]) ||
            null;

          return (
            <TouchableOpacity
              style={sy.signalCard}
              activeOpacity={0.85}
              onPress={() => {
                if (item.signal) onSelectSignal(item.signal);
                else onOpenLogger();
              }}>
              <View style={sy.imgWrap}>
                {imgSrc ? (
                  <Image source={imgSrc} style={sy.img} resizeMode="contain" />
                ) : (
                  <Pill color={Colors.primary} size={28} />
                )}
              </View>
              <View style={sy.body}>
                <Text style={sy.name} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={sy.cat} numberOfLines={1}>
                  {item.meta?.category ?? 'Logged'}
                </Text>
              </View>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}

const sy = StyleSheet.create({
  list: {gap: 12, paddingVertical: 4},
  addCard: {
    width: 112,
    height: 146,
    borderRadius: 22,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 22,
    paddingHorizontal: 12,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  addTitle: {
    fontSize: 16,
    fontWeight: '500',
    color: Colors.textPrimary,
    textAlign: 'center',
    lineHeight: 19,
  },
  signalCard: {
    width: 116,
    height: 146,
    borderRadius: 22,
    backgroundColor: Colors.white,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  imgWrap: {
    height: '58%',
    backgroundColor: '#fee6f3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  img: {width: 52, height: 52},
  body: {
    flex: 1,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  name: {fontSize: 15, fontWeight: '600', color: Colors.textPrimary},
  cat: {fontSize: 13, color: Colors.textSecondary, marginTop: 2},
});

// ── 3. Quick Actions (2-column live Diet & Workout cards matching home.png) ─

function QuickActionsSection({
  dietStats,
  workoutStats,
  onAddMeal,
  onStartWorkout,
}: {
  dietStats: {p: number; pGoal: number; c: number; cGoal: number; f: number; fGoal: number};
  workoutStats: {min: number; minGoal: number; kcal: number; kcalGoal: number; steps: number; stepsGoal: number};
  onAddMeal: () => void;
  onStartWorkout: () => void;
}) {
  return (
    <View style={styles.sectionBlock}>
      <Text style={styles.sectionHeading}>Quick Actions</Text>
      <View style={qa.row}>
        {/* Diet Card */}
        <View style={qa.card}>
          <Text style={qa.cardTitle}>Diet</Text>

          <View style={qa.metricRow}>
            <View style={[qa.badge, {backgroundColor: '#7BD87E'}]}>
              <Text style={qa.badgeLetter}>P</Text>
            </View>
            <Text style={qa.metricNum}>{dietStats.p}</Text>
            <Text style={qa.metricGoal}> / {dietStats.pGoal} g</Text>
          </View>

          <View style={qa.metricRow}>
            <View style={[qa.badge, {backgroundColor: '#F6B13E'}]}>
              <Text style={qa.badgeLetter}>C</Text>
            </View>
            <Text style={qa.metricNum}>{dietStats.c}</Text>
            <Text style={qa.metricGoal}> / {dietStats.cGoal} g</Text>
          </View>

          <View style={qa.metricRow}>
            <View style={[qa.badge, {backgroundColor: '#A678F2'}]}>
              <Text style={qa.badgeLetter}>F</Text>
            </View>
            <Text style={qa.metricNum}>{dietStats.f}</Text>
            <Text style={qa.metricGoal}> / {dietStats.fGoal} g</Text>
          </View>

          <TouchableOpacity style={qa.ctaBtn} activeOpacity={0.8} onPress={onAddMeal}>
            <Text style={qa.ctaText}>Add Meal</Text>
          </TouchableOpacity>
        </View>

        {/* Workout Card */}
        <View style={qa.card}>
          <Text style={qa.cardTitle}>Workout</Text>

          <View style={qa.metricRow}>
            <View style={[qa.badge, {backgroundColor: '#37C8C3'}]}>
              <Clock color={Colors.white} size={13} />
            </View>
            <Text style={qa.metricNum}>{workoutStats.min}</Text>
            <Text style={qa.metricGoal}> / {workoutStats.minGoal} min</Text>
          </View>

          <View style={qa.metricRow}>
            <View style={[qa.badge, {backgroundColor: '#FF6B6B'}]}>
              <Flame color={Colors.white} size={13} />
            </View>
            <Text style={qa.metricNum}>{workoutStats.kcal}</Text>
            <Text style={qa.metricGoal}> / {workoutStats.kcalGoal} kcal</Text>
          </View>

          <View style={qa.metricRow}>
            <View style={[qa.badge, {backgroundColor: '#4A90E2'}]}>
              <Footprints color={Colors.white} size={13} />
            </View>
            <Text style={qa.metricNum}>{workoutStats.steps}</Text>
            <Text style={qa.metricGoal}> / {workoutStats.stepsGoal}</Text>
          </View>

          <TouchableOpacity style={qa.ctaBtn} activeOpacity={0.8} onPress={onStartWorkout}>
            <Text style={qa.ctaText}>Start Workout</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const qa = StyleSheet.create({
  row: {flexDirection: 'row', gap: 12},
  card: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: 22,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 14,
  },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  badge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  badgeLetter: {color: Colors.white, fontSize: 14, fontWeight: '800'},
  metricNum: {fontSize: 18, fontWeight: '700', color: Colors.textPrimary},
  metricGoal: {fontSize: 14, color: Colors.textSecondary},
  ctaBtn: {
    marginTop: 6,
    backgroundColor: '#FCEEED',
    borderRadius: 16,
    paddingVertical: 10,
    alignItems: 'center',
  },
  ctaText: {color: '#FE7A96', fontSize: 16, fontWeight: '700'},
});

// ── 4. Today's Focus (AI Daily Goals, heading outside card) ────────────────

function TodaysFocusSection({goals, loading}: {goals: GoalCard[]; loading: boolean}) {
  return (
    <View style={styles.sectionBlock}>
      <Text style={styles.sectionHeading}>Today&apos;s Focus</Text>
      <View style={styles.whiteCard}>
        {loading ? (
          <View style={styles.goalsLoading}>
            <ActivityIndicator color={Colors.primary} size="small" />
            <Text style={styles.goalsLoadingText}>Personalising your focus…</Text>
          </View>
        ) : goals.length === 0 ? (
          <Text style={styles.goalsEmpty}>Pull down to refresh your daily PCOS focus.</Text>
        ) : (
          <View style={styles.goalsList}>
            {goals.map((goal, idx) => (
              <View
                key={idx}
                style={[
                  styles.goalRow,
                  idx === goals.length - 1 && {borderBottomWidth: 0, paddingBottom: 0},
                ]}>
                <View style={[styles.goalDot, {backgroundColor: categoryColor(goal.category)}]} />
                <View style={{flex: 1}}>
                  <Text style={[styles.goalCategory, {color: categoryColor(goal.category)}]}>
                    {goal.category.toUpperCase()}
                  </Text>
                  <Text style={styles.goalTitle}>{goal.title}</Text>
                  <Text style={styles.goalSentence}>{goal.sentence}</Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

// ── 5. Symptom Logger Modal (with top-right ✓ Save tick button) ────────────

function SymptomLoggerModal({
  visible,
  onClose,
  onSave,
  isPeriod,
  initialLogged,
}: {
  visible: boolean;
  onClose: () => void;
  onSave: (selected: {name: string; category: string}[]) => Promise<void>;
  isPeriod: boolean;
  initialLogged: string[];
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set(initialLogged));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setSelected(new Set(initialLogged));
    }
  }, [visible, initialLogged]);

  const handleToggle = (name: string, category: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(name)) {
        next.delete(name);
      } else {
        if (category === 'Flow' || category === 'Discharge') {
          const catNames =
            SYMPTOM_CATEGORIES.find(c => c.title === category)?.items.map(i => i.name) || [];
          for (const item of catNames) next.delete(item);
        }
        next.add(name);
      }
      return next;
    });
  };

  const handleSavePress = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const payload = Array.from(selected).map(name => ({
        name,
        category: (SYMPTOM_META[name.toLowerCase()]?.category ?? 'other').toLowerCase(),
      }));
      await onSave(payload);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const categoriesToShow = SYMPTOM_CATEGORIES.filter(c => c.title !== 'Flow' || isPeriod);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={sl.root} edges={['top', 'bottom']}>
        {/* iOS glassmorphism nav bar with X (close) and ✓ (save) */}
        <View style={sl.header}>
          <TouchableOpacity style={sl.circleBtn} onPress={onClose}>
            <X color={Colors.textPrimary} size={20} />
          </TouchableOpacity>
          <Text style={sl.title}>Log Symptoms</Text>
          <TouchableOpacity
            style={[sl.circleBtn, sl.saveBtn]}
            onPress={handleSavePress}
            disabled={saving}>
            {saving ? (
              <ActivityIndicator color={Colors.white} size="small" />
            ) : (
              <Check color={Colors.white} size={20} strokeWidth={2.8} />
            )}
          </TouchableOpacity>
        </View>

        <ScrollView style={sl.scroll} contentContainerStyle={sl.content} showsVerticalScrollIndicator={false}>
          <Text style={sl.subtitle}>How are you feeling today?</Text>
          {categoriesToShow.map(cat => (
            <View key={cat.title} style={sl.categoryBlock}>
              <Text style={sl.catTitle}>{cat.title}</Text>
              <View style={sl.grid}>
                {cat.items.map(item => {
                  const isLogged = selected.has(item.name);
                  const imgSrc = ImageMap[item.icon];
                  return (
                    <TouchableOpacity
                      key={item.name}
                      style={[sl.card, isLogged && sl.cardActive]}
                      activeOpacity={0.8}
                      onPress={() => handleToggle(item.name, cat.title)}>
                      {imgSrc ? (
                        <Image source={imgSrc} style={sl.img} resizeMode="contain" />
                      ) : (
                        <View style={sl.imgPlaceholder}>
                          <Pill color={Colors.textTertiary} size={22} />
                        </View>
                      )}
                      <Text style={[sl.label, isLogged && sl.labelActive]} numberOfLines={2}>
                        {item.name}
                      </Text>
                      {isLogged && (
                        <View style={sl.loggedBadge}>
                          <Check color={Colors.white} size={11} strokeWidth={3} />
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ))}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const sl = StyleSheet.create({
  root: {flex: 1, backgroundColor: Colors.primaryLight},
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  saveBtn: {backgroundColor: '#FE7A96'},
  title: {...Typography.title3, color: Colors.textPrimary, fontWeight: '700'},
  scroll: {flex: 1},
  content: {paddingHorizontal: Spacing.lg, paddingBottom: 50},
  subtitle: {fontSize: 18, color: Colors.textSecondary, marginBottom: Spacing.lg},
  categoryBlock: {marginBottom: Spacing.xl},
  catTitle: {fontSize: 18, color: Colors.textPrimary, fontWeight: '700', marginBottom: Spacing.md},
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
  card: {
    width: '22.5%',
    alignItems: 'center',
    backgroundColor: Colors.white,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'transparent',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  cardActive: {borderColor: '#FE7A96', backgroundColor: '#FFF3F7'},
  img: {width: 44, height: 44, marginBottom: 6},
  imgPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: Colors.divider,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  label: {fontSize: 13, color: Colors.textSecondary, fontWeight: '600', textAlign: 'center'},
  labelActive: {color: '#FE7A96'},
  loggedBadge: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#FE7A96',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

// ── 6. Visual Calendar Log Period Modal ────────────────────────────────────

function LogPeriodModal({
  visible,
  onClose,
  onSave,
}: {
  visible: boolean;
  onClose: () => void;
  onSave: (date: Date) => void;
}) {
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState<Date>(today);

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const weekdays = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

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
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={calSt.root} edges={['top', 'bottom']}>
        <View style={calSt.header}>
          <TouchableOpacity style={sl.circleBtn} onPress={onClose}>
            <X color={Colors.textPrimary} size={20} />
          </TouchableOpacity>
          <Text style={sl.title}>Log Period</Text>
          <TouchableOpacity
            style={[sl.circleBtn, sl.saveBtn]}
            onPress={() => {
              onSave(selectedDate);
              onClose();
            }}>
            <Check color={Colors.white} size={20} strokeWidth={2.8} />
          </TouchableOpacity>
        </View>

        <View style={calSt.body}>
          <Text style={calSt.subtitle}>Tap the day your period started</Text>
          <View style={calSt.card}>
            <View style={calSt.navRow}>
              <TouchableOpacity onPress={goPrev} style={calSt.arrowBtn}>
                <Text style={calSt.arrowText}>‹</Text>
              </TouchableOpacity>
              <Text style={calSt.monthLabel}>
                {monthNames[viewMonth]} {viewYear}
              </Text>
              <TouchableOpacity onPress={goNext} style={calSt.arrowBtn}>
                <Text style={calSt.arrowText}>›</Text>
              </TouchableOpacity>
            </View>

            <View style={calSt.weekRow}>
              {weekdays.map((w, i) => (
                <Text key={i} style={calSt.weekLabel}>{w}</Text>
              ))}
            </View>

            <View style={calSt.grid}>
              {cells.map((day, idx) => {
                if (day === null) return <View key={`e-${idx}`} style={calSt.cell} />;
                const cellDate = new Date(viewYear, viewMonth, day);
                const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
                const isFuture = cellDate.getTime() > todayMidnight.getTime();
                const isSelected =
                  selectedDate.getFullYear() === viewYear &&
                  selectedDate.getMonth() === viewMonth &&
                  selectedDate.getDate() === day;
                const isToday =
                  today.getFullYear() === viewYear &&
                  today.getMonth() === viewMonth &&
                  today.getDate() === day;
                return (
                  <TouchableOpacity
                    key={`${viewYear}-${viewMonth}-${day}`}
                    style={calSt.cell}
                    disabled={isFuture}
                    onPress={() => setSelectedDate(cellDate)}>
                    <View
                      style={[
                        calSt.dayCircle,
                        isSelected && calSt.daySelected,
                        !isSelected && isToday && calSt.dayToday,
                      ]}>
                      <Text
                        style={[
                          calSt.dayText,
                          isFuture && {color: Colors.textTertiary, opacity: 0.45},
                          isSelected && calSt.dayTextSelected,
                          !isSelected && isToday && calSt.dayTextToday,
                        ]}>
                        {day}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const calSt = StyleSheet.create({
  root: {flex: 1, backgroundColor: Colors.primaryLight},
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  body: {paddingHorizontal: Spacing.lg},
  subtitle: {fontSize: 17, color: Colors.textSecondary, marginBottom: Spacing.md},
  card: {backgroundColor: Colors.white, borderRadius: 22, padding: Spacing.lg},
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  arrowBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowText: {fontSize: 24, color: '#FE7A96', fontWeight: '700'},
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
  cell: {width: '14.28%', alignItems: 'center', paddingVertical: 6},
  dayCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  daySelected: {backgroundColor: '#FE7A96'},
  dayToday: {borderWidth: 2, borderColor: '#FE7A96'},
  dayText: {fontSize: 17, color: Colors.textPrimary, fontWeight: '500'},
  dayTextSelected: {color: Colors.white, fontWeight: '700'},
  dayTextToday: {color: '#FE7A96', fontWeight: '700'},
});

// ── Main HomeScreen ────────────────────────────────────────────────────────

export default function HomeScreen() {
  const navigation = useNavigation<any>();

  const [cycleDay, setCycleDay] = useState(0);
  const [phase, setPhase] = useState('unknown');
  const [daysUntilPeriod, setDaysUntilPeriod] = useState<number | null>(null);
  const [isLate, setIsLate] = useState(false);
  const [goals, setGoals] = useState<GoalCard[]>([]);
  const [goalsLoading, setGoalsLoading] = useState(true);
  const [showLoggerModal, setShowLoggerModal] = useState(false);
  const [showLogPeriodModal, setShowLogPeriodModal] = useState(false);
  const [selectedSignal, setSelectedSignal] = useState<PCOSSignal | null>(null);
  const [todaySymptoms, setTodaySymptoms] = useState<string[]>([]);
  const [sleepHours, setSleepHours] = useState<number | null>(null);
  const [sleepQuality, setSleepQuality] = useState<string | null>(null);
  const [cycleBars, setCycleBars] = useState<CycleBarPoint[]>([]);
  const [symptomPatterns, setSymptomPatterns] = useState<SymptomPatternItem[]>([]);
  const [dietStats, setDietStats] = useState({p: 0, pGoal: 110, c: 0, cGoal: 200, f: 0, fGoal: 75});
  const [workoutStats, setWorkoutStats] = useState({
    min: 0,
    minGoal: 20,
    kcal: 0,
    kcalGoal: 90,
    steps: 0,
    stepsGoal: 4200,
  });
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const phaseInfo = await getCurrentCyclePhase();
      if (phaseInfo) {
        setCycleDay(phaseInfo.day);
        setPhase(phaseInfo.phase);
        setDaysUntilPeriod(phaseInfo.daysUntilNextPeriod);
        setIsLate(phaseInfo.isLate ?? false);
      }

      const [user, ctx, todayMeals] = await Promise.all([
        getUser().catch(() => null),
        getOrCreateTodayContext(),
        getTodayFoodLogs().catch(() => []),
      ]);

      setSleepHours(ctx.sleepDurationHours ?? null);
      setSleepQuality(ctx.sleepQuality ?? null);

      // Quick Actions live stats
      let pGoal = 110;
      let cGoal = 200;
      let fGoal = 75;
      let minGoal = 20;
      let kcalGoal = 90;
      let stepsGoal = 4200;

      if (user) {
        const g = generateGoals(user as any);
        pGoal = Math.round(g.diet.startingProteinGrams / 5) * 5;
        cGoal = Math.round(g.diet.startingCarbsGrams / 5) * 5;
        fGoal = Math.round(g.diet.startingFatsGrams / 5) * 5;
        minGoal = Math.round(g.workout.startingMinutesPerDay || 20);
        kcalGoal = Math.round(g.workout.caloriesBurnedPerDay || 90);
        stepsGoal = Math.round(g.workout.startingStepsPerDay || 4200);
      }

      const mealTotals = todayMeals.reduce(
        (acc: {p: number; c: number; f: number}, m: any) => ({
          p: acc.p + (m.proteinContent || m.proteinG || 0),
          c: acc.c + (m.carbsContent || m.carbsG || 0),
          f: acc.f + (m.fatsContent || m.fatsG || 0),
        }),
        {p: 0, c: 0, f: 0},
      );

      setDietStats({
        p: Math.round(mealTotals.p),
        pGoal,
        c: Math.round(mealTotals.c),
        cGoal,
        f: Math.round(mealTotals.f),
        fGoal,
      });

      setWorkoutStats({
        min: 0,
        minGoal,
        kcal: Math.round(ctx.caloriesBurned || 0),
        kcalGoal,
        steps: Math.round(ctx.steps || 0),
        stepsGoal,
      });

      // Today's logged symptoms
      const logs = await getSymptomsForContext(ctx.id);
      setTodaySymptoms(Array.from(new Set(logs.map(l => l.symptomName))));

      // Cycle patterns (last 6 completed cycles)
      const completed = await getRecentCompletedCycles(6);
      const bars: CycleBarPoint[] = completed
        .filter(c => c.cycleLength && c.cycleLength > 0)
        .reverse()
        .map(c => {
          const d = new Date(c.startDate);
          const label = isNaN(d.getTime())
            ? c.startDate.slice(5)
            : d.toLocaleDateString('en-IN', {month: 'short'});
          return {label, length: c.cycleLength!};
        });
      setCycleBars(bars);

      // Symptom patterns (last 90 days across 3 30-day buckets)
      const recentContexts = await getLastNDaysContexts(90);
      const allIds = recentContexts.map(c => c.id);
      const freq = await getSymptomFrequency(allIds);
      const topEntries = Object.entries(freq)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6);

      const nowMs = Date.now();
      const bucketIds: [string[], string[], string[]] = [[], [], []];
      for (const c of recentContexts) {
        const diffDays = Math.floor((nowMs - new Date(c.date).getTime()) / 86400000);
        if (diffDays < 30) bucketIds[2].push(c.id);
        else if (diffDays < 60) bucketIds[1].push(c.id);
        else bucketIds[0].push(c.id);
      }
      const [b0, b1, b2] = await Promise.all([
        getSymptomFrequency(bucketIds[0]),
        getSymptomFrequency(bucketIds[1]),
        getSymptomFrequency(bucketIds[2]),
      ]);

      setSymptomPatterns(
        topEntries.map(([name, count]) => ({
          name,
          count,
          iconKey: SYMPTOM_META[name.toLowerCase()]?.icon,
          trend: [b0[name] ?? 0, b1[name] ?? 0, b2[name] ?? 0],
        })),
      );
    } catch (e) {
      console.warn('[HomeScreen] loadData error:', e);
    }
  }, []);

  const loadGoals = useCallback(async (forceRefresh = false) => {
    setGoalsLoading(true);
    try {
      const result = await aiBrain.getDailyGoals(forceRefresh);
      if (result.output.goals.length > 0) {
        setGoals(result.output.goals);
      }
    } catch (e) {
      console.warn('[HomeScreen] getDailyGoals error:', e);
    } finally {
      setGoalsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    loadGoals(false);
  }, [loadData, loadGoals]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    await loadGoals(true);
    setRefreshing(false);
  }, [loadData, loadGoals]);

  const handleSaveSymptoms = useCallback(
    async (items: {name: string; category: string}[]) => {
      try {
        const ctx = await getOrCreateTodayContext();
        await replaceSymptomsForContext(ctx.id, items);
        setTodaySymptoms(items.map(i => i.name));
        await loadData();
      } catch (e) {
        console.warn('[HomeScreen] saveSymptoms error:', e);
      }
    },
    [loadData],
  );

  const handleLogPeriod = useCallback(
    async (date: Date) => {
      try {
        await startPeriod(date);
        await loadData();
      } catch (e) {
        console.warn('[HomeScreen] startPeriod error:', e);
      }
    },
    [loadData],
  );

  const phaseName = getPhaseName(phase);
  const quote = getPhaseQuote(phase);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.primary}
          />
        }>
        {/* Floating white Calendar + Profile pill (scrolls naturally, zero opaque header bar) */}
        <View style={styles.topRow}>
          <View style={styles.topPill}>
            <TouchableOpacity
              style={styles.topPillBtn}
              onPress={() => navigation.navigate('FullCalendar')}>
              <CalendarDays size={20} color={Colors.textPrimary} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.topPillBtn}
              onPress={() => navigation.navigate('Profile')}>
              <CircleUserRound size={21} color={Colors.textPrimary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Hero Cycle Card */}
        <CycleHeader
          cycleDay={cycleDay}
          phase={phase}
          phaseName={phaseName}
          quote={quote}
          daysUntilPeriod={daysUntilPeriod}
          isLate={isLate}
          onLogPeriod={() => setShowLogPeriodModal(true)}
        />

        {/* Today's PCOS Signals (logged symptoms only + Log Symptoms card) */}
        <TodaySignalsSection
          todaySymptoms={todaySymptoms}
          onSelectSignal={setSelectedSignal}
          onOpenLogger={() => setShowLoggerModal(true)}
        />

        {/* Quick Actions (2-column Diet + Workout live cards) */}
        <QuickActionsSection
          dietStats={dietStats}
          workoutStats={workoutStats}
          onAddMeal={() => navigation.navigate('Diet')}
          onStartWorkout={() => navigation.navigate('Workout')}
        />

        {/* Today's Focus (AI Daily Goals) */}
        <TodaysFocusSection goals={goals} loading={goalsLoading} />

        {/* Sleep Card */}
        <SleepCard
          sleepHours={sleepHours}
          sleepQuality={sleepQuality}
          onPressReport={() => navigation.navigate('SleepReport')}
          onPressLogSleep={() => navigation.navigate('SleepLogger')}
        />

        {/* Cycle Patterns */}
        <CyclePatternsCard
          cycles={cycleBars}
          onPressCalendar={() => navigation.navigate('FullCalendar')}
        />

        {/* Symptom Patterns */}
        <SymptomPatternsSection
          patterns={symptomPatterns}
          onPressLog={() => setShowLoggerModal(true)}
        />
      </ScrollView>

      {/* Modals */}
      <LogPeriodModal
        visible={showLogPeriodModal}
        onClose={() => setShowLogPeriodModal(false)}
        onSave={handleLogPeriod}
      />

      <SymptomLoggerModal
        visible={showLoggerModal}
        onClose={() => setShowLoggerModal(false)}
        onSave={handleSaveSymptoms}
        isPeriod={phase === 'menstrual'}
        initialLogged={todaySymptoms}
      />

      <Modal
        visible={selectedSignal !== null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSelectedSignal(null)}>
        {selectedSignal && (
          <SignalDetailScreen
            signal={selectedSignal}
            onClose={() => setSelectedSignal(null)}
          />
        )}
      </Modal>

      {/* Chat FAB — floating above the pill tab bar matching home.png */}
      <TouchableOpacity
        style={styles.fab}
        activeOpacity={0.85}
        onPress={() => navigation.navigate('Chatbot')}>
        <MessageCircle size={26} color={Colors.white} fill={Colors.white} />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: Colors.primaryLight},
  scroll: {flex: 1},
  content: {paddingHorizontal: Spacing.lg, paddingTop: 8, paddingBottom: 120},

  topRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginBottom: 14,
  },
  topPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: 22,
    paddingHorizontal: 6,
    paddingVertical: 4,
    gap: 4,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  topPillBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Hero Cycle Card
  heroCard: {
    backgroundColor: '#EF6D91',
    borderRadius: 24,
    padding: 20,
    marginBottom: 22,
    shadowColor: '#EF6D91',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 5,
  },
  heroTitle: {
    fontSize: 30,
    fontWeight: '800',
    color: Colors.white,
    letterSpacing: -0.4,
  },
  heroPhase: {
    fontSize: 17,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.92)',
    marginTop: 2,
  },
  heroQuote: {
    fontSize: 15,
    fontStyle: 'italic',
    color: 'rgba(255,255,255,0.88)',
    marginTop: 8,
    lineHeight: 18,
  },
  heroDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.22)',
    marginVertical: 14,
  },
  heroBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroPredLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 3,
  },
  heroPredLabel: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.85)',
    fontWeight: '500',
  },
  heroPredValue: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.white,
  },
  logPeriodPill: {
    backgroundColor: 'rgba(255,255,255,0.26)',
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  logPeriodPillText: {
    color: Colors.white,
    fontSize: 16,
    fontWeight: '700',
  },

  // Sections
  sectionBlock: {marginBottom: 22},
  sectionHeading: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 12,
    letterSpacing: -0.3,
  },
  whiteCard: {
    backgroundColor: Colors.white,
    borderRadius: 22,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  goalsLoading: {flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8},
  goalsLoadingText: {...Typography.callout, color: Colors.textSecondary},
  goalsEmpty: {...Typography.callout, color: Colors.textTertiary},
  goalsList: {gap: 14},
  goalRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  goalDot: {width: 10, height: 10, borderRadius: 5, marginTop: 6},
  goalCategory: {fontSize: 13, fontWeight: '800', letterSpacing: 0.5, marginBottom: 2},
  goalTitle: {fontSize: 17, fontWeight: '700', color: Colors.textPrimary, marginBottom: 2},
  goalSentence: {fontSize: 15, color: Colors.textSecondary, lineHeight: 18},

  // Chat FAB
  fab: {
    position: 'absolute',
    bottom: 92,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FE7A96',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FE7A96',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 8,
  },
});
