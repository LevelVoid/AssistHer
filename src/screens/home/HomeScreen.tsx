/**
 * HomeScreen — full port of HomeViewController.swift.
 *
 * Sections (mirrors UICollectionView compositional layout sections):
 *   1. Cycle Header    → HomeHeaderCollectionViewCell (gradient card, period prediction)
 *   2. Signals         → SymptomLoggerViewController quick-add chips
 *   3. Quick Actions   → Diet / Workout / Sleep shortcuts
 *   4. Daily Goals     → DailyGoalsCollectionViewCell (AI-generated, 2 goals)
 *   5. Log Period CTA  → taps into LogPeriodCalendarViewController equivalent
 *
 * Data: WatermelonDB via CycleDataStore + DailyContextStore + AIBrain.getDailyGoals()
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
  TextInput,
  Image,
  FlatList,
  RefreshControl,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useNavigation, useFocusEffect} from '@react-navigation/native';
import {Colors, Typography, Spacing} from '../../theme';
import {getCurrentCyclePhase, startPeriod, getPhaseName, getPhaseQuote, getRecentCompletedCycles} from '../../models/stores/CycleDataStore';
import {getOrCreateTodayContext, getLastNDaysContexts} from '../../models/stores/DailyContextStore';
import {getUser} from '../../models/stores/UserStore';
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
import {MessageCircleHeart, CalendarPlus, Pill, Utensils, Dumbbell, MessageCircle, Check, Hand, Plus} from 'lucide-react-native';

// ── Phase colour map (mirrors Phase+UIColor extension in iOS) ─────────────
const PHASE_COLORS: Record<string, string> = {
  menstrual:  Colors.menstrual,
  follicular: Colors.follicular,
  ovulation:  Colors.ovulation,
  luteal:     Colors.luteal,
  unknown:    Colors.primary,
};

// ── Category colours (mirrors categoryColor() in DailyGoalsCollectionViewCell) ──
function categoryColor(category: string): string {
  const c = category.toLowerCase();
  if (c.includes('nutrition') || c.includes('diet')) return '#e8624a';
  if (c.includes('exercise') || c.includes('workout'))  return '#F28111';
  if (c.includes('sleep'))    return '#5A4DD9';
  if (c.includes('symptom'))  return Colors.primary;
  return Colors.primary;
}

// ── Signal cards (from iOS SignalDataStore) ───────────────────────────────
// Showing all signals instead of a limited subset as requested
const FEATURED_SIGNALS = ALL_SIGNALS;

// ── Sub-components ────────────────────────────────────────────────────────

/** Gradient cycle header — mirrors HomeHeaderCollectionViewCell */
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
  // Use static pink background matching iOS
  const bgColor = '#FE7A96';

  // Period prediction label (mirrors configurePrediction in iOS)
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
      predictionValue = `Period ${Math.abs(daysUntilPeriod)} day${Math.abs(daysUntilPeriod) === 1 ? '' : 's'} late`;
    } else {
      const d = new Date();
      d.setDate(d.getDate() + daysUntilPeriod);
      const dateStr = d.toLocaleDateString('en-IN', {month: 'short', day: 'numeric'});
      predictionTitle = 'Expected Period';
      predictionValue = dateStr;
    }
  } else if (cycleDay === 0) {
    predictionTitle = 'Get Started';
    predictionValue = 'Log your first period';
  }

  return (
    <View style={[styles.headerCard, {backgroundColor: bgColor}]}>
      {/* Cycle day + phase */}
      <View style={styles.headerTop}>
        <View>
          <Text style={styles.headerCycleDay}>
            {cycleDay > 0 ? `Cycle Day ${cycleDay}` : 'No Cycle Logged'}
          </Text>
          {phase !== 'unknown' && (
            <Text style={styles.headerPhase}>{phaseName}</Text>
          )}
          <Text style={styles.headerQuote} numberOfLines={2}>{quote}</Text>
        </View>

        {/* Log Period pill button */}
        <TouchableOpacity style={styles.logPeriodPill} onPress={onLogPeriod}>
          <CalendarPlus color={Colors.white} size={16} style={{marginRight: 6}} />
          <Text style={styles.logPeriodText}>Log Period</Text>
        </TouchableOpacity>
      </View>

      {/* Separator */}
      <View style={styles.headerSeparator} />

      {/* Prediction row */}
      <View style={styles.predictionRow}>
        <Text style={styles.predictionTitle}>{predictionTitle}</Text>
        <Text style={styles.predictionValue}>{predictionValue}</Text>
      </View>
    </View>
  );
}

// ── Categorized Symptom Logger (mirrors SymptomLoggerViewController) ────────

const SYMPTOM_CATEGORIES = [
  { title: 'Flow', items: [
    { name: 'Light', icon: 'LightFlow' },
    { name: 'Medium', icon: 'MediumFlow' },
    { name: 'Heavy', icon: 'HeavyFlow' },
    { name: 'Super Heavy', icon: 'SuperHeavyFlow' }
  ]},
  { title: 'Spotting', items: [
    { name: 'Red', icon: 'RedSpottingIcon' },
    { name: 'Brown', icon: 'BrownSpottingIcon' }
  ]},
  { title: 'Skin and Hair', items: [
    { name: 'Acne', icon: 'AcneIcon' },
    { name: 'Hair Loss', icon: 'HairLossIcon' },
    { name: 'Darkening', icon: 'SkinDarkeningIcon' },
    { name: 'Hirsutism', icon: 'HirsuitismIcon' },
    { name: 'Skin Tags', icon: 'SkinTagsIcon' }
  ]},
  { title: 'Lifestyle', items: [
    { name: 'Fatigue', icon: 'FatigueIcon' },
    { name: 'Mood Swings', icon: 'MoodSwingIcon' },
    { name: 'Depressed', icon: 'DepressedIcon' },
    { name: 'Anxiety', icon: 'AnxietyIcon' }
  ]},
  { title: 'Pain', items: [
    { name: 'Cramps', icon: 'AbdominalCrampsIcon' },
    { name: 'Tender Breasts', icon: 'ChestPainIcon' },
    { name: 'Lower Back', icon: 'BackPainIcon' },
    { name: 'Headache', icon: 'HeadacheIcon' },
    { name: 'Vulvar Pain', icon: 'VulvarPainIcon' }
  ]},
  { title: 'Discharge', items: [
    { name: 'Dry', icon: 'DryIcon' },
    { name: 'Sticky', icon: 'StickyIcon' },
    { name: 'Creamy', icon: 'CreamyIcon' },
    { name: 'Watery', icon: 'WateryIcon' },
    { name: 'Egg White', icon: 'EggWhiteIcon' },
    { name: 'Unusual', icon: 'UnusualIcon' }
  ]},
  { title: 'Gut Health', items: [
    { name: 'Bloating', icon: 'BloatingIcon' },
    { name: 'Constipated', icon: 'ConstipationIcon' },
    { name: 'Diarrhea', icon: 'DiarrheaIcon' },
    { name: 'Gas', icon: 'GasIcon' }
  ]}
];

function SymptomLoggerModal({
  visible,
  onClose,
  onLog,
  isPeriod,
  initialLogged,
}: {
  visible: boolean;
  onClose: () => void;
  onLog: (name: string, category: string) => void;
  isPeriod: boolean;
  initialLogged: string[];
}) {
  const [logged, setLogged] = useState<Set<string>>(new Set(initialLogged));

  useEffect(() => {
    if (visible) {
      setLogged(new Set(initialLogged));
    }
  }, [visible, initialLogged]);
  
  const handleToggle = (name: string, category: string) => {
    setLogged(prev => {
      const next = new Set(prev);
      if (next.has(name)) {
        next.delete(name);
      } else {
        // Mutually exclusive categories
        if (category === 'Flow' || category === 'Discharge') {
          const categoryItemNames = SYMPTOM_CATEGORIES.find(c => c.title === category)?.items.map(i => i.name) || [];
          for (const item of categoryItemNames) {
            next.delete(item);
          }
        }
        next.add(name);
        onLog(name, category);
      }
      return next;
    });
  };

  const categoriesToShow = SYMPTOM_CATEGORIES.filter(c => c.title !== 'Flow' || isPeriod);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" statusBarTranslucent>
      <SafeAreaView style={[sl.root, {paddingTop: 10}]} edges={['top']}>
        <View style={sl.header}>
          <TouchableOpacity onPress={onClose}><Text style={sl.closeBtn}>Close</Text></TouchableOpacity>
          <Text style={sl.title}>Log Symptoms</Text>
          <View style={{width: 50}} />
        </View>
        <ScrollView style={sl.scroll} contentContainerStyle={sl.content}>
          <Text style={sl.subtitle}>How are you feeling today?</Text>
          {categoriesToShow.map(cat => (
            <View key={cat.title} style={sl.categoryBlock}>
              <Text style={sl.catTitle}>{cat.title}</Text>
              <View style={sl.grid}>
                {cat.items.map(item => {
                  const isLogged = logged.has(item.name);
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
                        <View style={sl.imgPlaceholder}><Pill color={Colors.textTertiary} size={24} /></View>
                      )}
                      <Text style={[sl.label, isLogged && sl.labelActive]} numberOfLines={1}>
                        {item.name}
                      </Text>
                      {isLogged && (
                        <View style={sl.loggedBadge}>
                          <Check color={Colors.white} size={12} strokeWidth={3} />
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
  header: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: Spacing.lg, borderBottomWidth: 1, borderBottomColor: Colors.divider},
  closeBtn: {...Typography.body, color: Colors.textSecondary},
  title: {...Typography.title3, color: Colors.textPrimary},
  scroll: {flex: 1},
  content: {padding: Spacing.xl, paddingBottom: 60},
  subtitle: {...Typography.title2, color: Colors.textPrimary, marginBottom: Spacing.xl},
  categoryBlock: {marginBottom: Spacing.xl},
  catTitle: {...Typography.callout, color: Colors.textPrimary, fontWeight: '700', marginBottom: Spacing.md},
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: '4%'},
  card: {width: '22%', alignItems: 'center', backgroundColor: Colors.cardBackground, padding: Spacing.sm, borderRadius: 16, borderWidth: 1.5, borderColor: Colors.divider},
  cardActive: {borderColor: Colors.primary, backgroundColor: `${Colors.primary}12`},
  img: {width: 48, height: 48, marginBottom: 8},
  imgPlaceholder: {width: 48, height: 48, borderRadius: 12, backgroundColor: Colors.divider, alignItems: 'center', justifyContent: 'center', marginBottom: 8},
  label: {...Typography.caption1, color: Colors.textSecondary, fontWeight: '600', textAlign: 'center'},
  labelActive: {color: Colors.primary},
  loggedBadge: {
    position: 'absolute', top: 6, right: 6, width: 20, height: 20, borderRadius: 10,
    backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: {width: 0, height: 2}, shadowOpacity: 0.1, shadowRadius: 3, elevation: 2,
  },
});

// Helper: map symptom name → {icon, category} from SYMPTOM_CATEGORIES
const SYMPTOM_META: Record<string, {icon: string; category: string}> = (() => {
  const map: Record<string, {icon: string; category: string}> = {};
  for (const cat of SYMPTOM_CATEGORIES) {
    for (const item of cat.items) {
      map[item.name.toLowerCase()] = {icon: item.icon, category: cat.title};
    }
  }
  return map;
})();

/** Horizontal Signal Cards — 1:1 port of iOS SignalsCollectionViewCell */
function Signals({
  todaySymptoms,
  onSelectSignal,
  onOpenLogger,
}: {
  todaySymptoms: string[];
  onSelectSignal: (signal: PCOSSignal) => void;
  onOpenLogger: () => void;
}) {
  const loggedSet = new Set(todaySymptoms.map(s => s.toLowerCase()));

  // Order: today's logged symptoms first, then remaining signals
  const orderedSignals = [
    ...FEATURED_SIGNALS.filter(s => loggedSet.has(s.symptomName.toLowerCase())),
    ...FEATURED_SIGNALS.filter(s => !loggedSet.has(s.symptomName.toLowerCase())),
  ];

  type SignalCardItem =
    | {type: 'signal'; signal: PCOSSignal; isLogged: boolean}
    | {type: 'add'};

  const items: SignalCardItem[] = [
    ...orderedSignals.map(signal => ({
      type: 'signal' as const,
      signal,
      isLogged: loggedSet.has(signal.symptomName.toLowerCase()),
    })),
    {type: 'add'},
  ];

  return (
    <View style={sy.sectionWrap}>
      <View style={sy.sectionHeader}>
        <Text style={styles.sectionTitle}>Daily Symptoms</Text>
        <TouchableOpacity onPress={onOpenLogger} activeOpacity={0.7}>
          <Text style={sy.logAllLink}>Log +</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={items}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item, idx) =>
          item.type === 'add' ? 'add-symptom' : `${item.signal.symptomName}-${idx}`
        }
        contentContainerStyle={sy.listContent}
        renderItem={({item}) => {
          if (item.type === 'add') {
            return (
              <TouchableOpacity
                style={[sy.card, sy.addCard]}
                activeOpacity={0.85}
                onPress={onOpenLogger}>
                <View style={sy.addCircle}>
                  <Plus color={Colors.primary} size={28} strokeWidth={2.5} />
                </View>
                <Text style={sy.addTitle}>Add Symptom</Text>
                <Text style={sy.cardCategory}>Log today</Text>
              </TouchableOpacity>
            );
          }

          const meta = SYMPTOM_META[item.signal.symptomName.toLowerCase()];
          const imgSrc =
            (meta?.icon && ImageMap[meta.icon]) ||
            (item.signal.illustration && ImageMap[item.signal.illustration]) ||
            null;

          return (
            <TouchableOpacity
              style={[sy.card, item.isLogged && sy.cardLogged]}
              activeOpacity={0.85}
              onPress={() => onSelectSignal(item.signal)}>
              <View style={sy.imgWrap}>
                {imgSrc ? (
                  <Image source={imgSrc} style={sy.cardImg} resizeMode="contain" />
                ) : (
                  <Pill color={Colors.primary} size={32} />
                )}
                {item.isLogged && (
                  <View style={sy.loggedPill}>
                    <Check color={Colors.white} size={11} strokeWidth={3} />
                  </View>
                )}
              </View>
              <View style={sy.cardBody}>
                <Text style={sy.cardName} numberOfLines={1}>
                  {item.signal.symptomName}
                </Text>
                <Text style={sy.cardCategory} numberOfLines={1}>
                  {meta?.category ?? 'PCOS Signal'}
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
  sectionWrap: {marginBottom: Spacing.lg},
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  logAllLink: {
    ...Typography.callout,
    color: Colors.primary,
    fontWeight: '700',
  },
  listContent: {
    paddingVertical: 4,
    paddingRight: Spacing.md,
    gap: 12,
  },
  card: {
    width: 132,
    height: 170,
    borderRadius: 20,
    backgroundColor: Colors.white,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  cardLogged: {
    borderColor: Colors.primary,
  },
  imgWrap: {
    height: '58%',
    backgroundColor: '#fee6f3',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  cardImg: {
    width: 64,
    height: 64,
  },
  loggedPill: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    justifyContent: 'center',
  },
  cardName: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  cardCategory: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  addCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderStyle: 'dashed',
    borderColor: '#f5b8d0',
  },
  addCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#fee6f3',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  addTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
  },
});

/** Quick action buttons — Diet, Workout, Sleep, Chat */
function QuickActions({navigation}: {navigation: any}) {
  const actions = [
    {label: 'Diet', icon: <Utensils color="#e8624a" size={24} />, tab: 'Diet'},
    {label: 'Workout', icon: <Dumbbell color="#F28111" size={24} />, tab: 'Workout'},
    {label: 'Chat', icon: <MessageCircle color={Colors.primary} size={24} />, tab: 'Chat'},
  ];

  return (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionTitle}>Quick Actions</Text>
      <View style={styles.quickActionsRow}>
        {actions.map(a => (
          <TouchableOpacity
            key={a.label}
            style={styles.quickActionBtn}
            onPress={() => navigation.navigate(a.tab)}>
            <View style={{marginBottom: 8}}>{a.icon}</View>
            <Text style={styles.quickActionLabel}>{a.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

/** AI Daily Goals card — mirrors DailyGoalsCollectionViewCell */
function DailyGoalsCard({goals, loading}: {goals: GoalCard[]; loading: boolean}) {
  return (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionTitle}>Daily Goals</Text>
      {loading ? (
        <View style={styles.goalsLoading}>
          <ActivityIndicator color={Colors.primary} size="small" />
          <Text style={styles.goalsLoadingText}>Generating your goals…</Text>
        </View>
      ) : goals.length === 0 ? (
        <Text style={styles.goalsEmpty}>Unable to generate daily goals. The on-device AI may still be initialising.</Text>
      ) : (
        <View style={styles.goalsGrid}>
          {goals.map((goal, idx) => (
            <View key={idx} style={styles.goalCard}>
              <View style={[styles.goalIconBg, {backgroundColor: categoryColor(goal.category)}]}>
                <Text style={styles.goalIcon}>
                  {goal.category === 'nutrition' ? '🥗'
                    : goal.category === 'exercise' ? '🏃'
                    : '💊'}
                </Text>
              </View>
              <Text style={[styles.goalCategory, {color: categoryColor(goal.category)}]}>
                {goal.category.charAt(0).toUpperCase() + goal.category.slice(1)}
              </Text>
              <Text style={styles.goalTitle}>{goal.title}</Text>
              <Text style={styles.goalSentence}>{goal.sentence}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/** Visual Calendar Log Period Modal — port of LogPeriodCalendarViewController */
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
      <SafeAreaView style={styles.modalRoot}>
        <View style={styles.modalHeader}>
          <TouchableOpacity onPress={onClose}>
            <Text style={styles.modalCancel}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.modalTitle}>Log Period</Text>
          <TouchableOpacity
            onPress={() => {
              onSave(selectedDate);
              onClose();
            }}>
            <Text style={styles.modalDone}>Done</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.modalSubtitle}>
          Tap the day your period started
        </Text>

        {/* Month navigation */}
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

        {/* Weekday header */}
        <View style={calSt.weekRow}>
          {weekdays.map((w, i) => (
            <Text key={i} style={calSt.weekLabel}>{w}</Text>
          ))}
        </View>

        {/* Calendar grid */}
        <View style={calSt.grid}>
          {cells.map((day, idx) => {
            if (day === null) return <View key={`e-${idx}`} style={calSt.cell} />;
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
                onPress={() => setSelectedDate(new Date(viewYear, viewMonth, day))}>
                <View
                  style={[
                    calSt.dayCircle,
                    isSelected && calSt.daySelected,
                    !isSelected && isToday && calSt.dayToday,
                  ]}>
                  <Text
                    style={[
                      calSt.dayText,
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
      </SafeAreaView>
    </Modal>
  );
}

const calSt = StyleSheet.create({
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  arrowBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowText: {fontSize: 22, color: Colors.primary, fontWeight: '700'},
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
  dayText: {fontSize: 15, color: Colors.textPrimary, fontWeight: '500'},
  dayTextSelected: {color: Colors.white, fontWeight: '700'},
  dayTextToday: {color: '#FE7A96', fontWeight: '700'},
});

// ── Main Screen ───────────────────────────────────────────────────────────

export default function HomeScreen() {
  const navigation = useNavigation<any>();

  // State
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
  const [refreshing, setRefreshing] = useState(false);
  const [userName, setUserName] = useState('');

  const loadData = useCallback(async () => {
    try {
      const phaseInfo = await getCurrentCyclePhase();
      if (phaseInfo) {
        setCycleDay(phaseInfo.day);
        setPhase(phaseInfo.phase);
        setDaysUntilPeriod(phaseInfo.daysUntilNextPeriod);
        setIsLate(phaseInfo.isLate ?? false);
      }

      const user = await getUser();
      if (user) setUserName(user.name.split(' ')[0]);

      const ctx = await getOrCreateTodayContext();
      setSleepHours(ctx.sleepDurationHours ?? null);
      setSleepQuality(ctx.sleepQuality ?? null);

      const {getSymptomsForContext, getSymptomFrequency} = await import('../../models/stores/SymptomLogStore');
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
      setGoals(result.output.goals);
    } catch (e) {
      console.warn('[HomeScreen] getDailyGoals error:', e);
      setGoals([]);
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

  const handleSymptomLog = useCallback(async (name: string, category: string) => {
    try {
      const {logSymptom} = await import('../../models/stores/SymptomLogStore');
      const ctx = await getOrCreateTodayContext();
      await logSymptom(ctx.id, name, category.toLowerCase() as any);
      setTodaySymptoms(prev => (prev.includes(name) ? prev : [...prev, name]));
    } catch (e) {
      console.warn('[HomeScreen] logSymptom error:', e);
    }
  }, []);

  const handleLogPeriod = useCallback(async (date: Date) => {
    try {
      await startPeriod(date);
      await loadData();
    } catch (e) {
      console.warn('[HomeScreen] startPeriod error:', e);
    }
  }, [loadData]);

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

        <View style={{flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.md}}>
          <Text style={styles.greeting}>
            {userName ? `Good morning, ${userName}` : 'Good morning'}
          </Text>
          <Hand color="#FFD54F" size={24} fill="#FFD54F" style={{marginLeft: 8}} />
        </View>

        <CycleHeader
          cycleDay={cycleDay}
          phase={phase}
          phaseName={phaseName}
          quote={quote}
          daysUntilPeriod={daysUntilPeriod}
          isLate={isLate}
          onLogPeriod={() => setShowLogPeriodModal(true)}
        />

        {/* Horizontal Signal Cards */}
        <Signals
          todaySymptoms={todaySymptoms}
          onSelectSignal={setSelectedSignal}
          onOpenLogger={() => setShowLoggerModal(true)}
        />

        <QuickActions navigation={navigation} />

        <DailyGoalsCard goals={goals} loading={goalsLoading} />

        {/* Section 4 — Sleep Card */}
        <SleepCard
          sleepHours={sleepHours}
          sleepQuality={sleepQuality}
          onPressReport={() => navigation.navigate('SleepReport')}
          onPressLogSleep={() => navigation.navigate('SleepLogger')}
        />

        {/* Section 5 — Cycle Patterns */}
        <CyclePatternsCard
          cycles={cycleBars}
          onPressCalendar={() => navigation.navigate('FullCalendar')}
        />

        {/* Section 6 — Symptom Patterns */}
        <SymptomPatternsSection
          patterns={symptomPatterns}
          onPressLog={() => setShowLoggerModal(true)}
        />

      </ScrollView>

      {/* Log Period Modal */}
      <LogPeriodModal
        visible={showLogPeriodModal}
        onClose={() => setShowLogPeriodModal(false)}
        onSave={handleLogPeriod}
      />

      {/* Full Screen Symptom Logger Modal */}
      <SymptomLoggerModal
        visible={showLoggerModal}
        onClose={() => setShowLoggerModal(false)}
        onLog={handleSymptomLog}
        isPeriod={phase === 'menstrual'}
        initialLogged={todaySymptoms}
      />

      {/* PCOS Signal Story Detail Modal */}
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

      {/* Chat FAB — bottom right */}
      <TouchableOpacity
        style={styles.fab}
        activeOpacity={0.85}
        onPress={() => (navigation as any).navigate('Chatbot')}>
        <MessageCircleHeart size={26} color={Colors.white} />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: Colors.primaryLight},
  scroll: {flex: 1},
  content: {padding: Spacing.lg, paddingBottom: 100},

  // ── Chat FAB ──────────────────────────────────────────────────────────
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.primary,
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
  },

  greeting: {
    ...Typography.title1,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },

  // ── Cycle Header ────────────────────────────────────────────────────────
  headerCard: {
    borderRadius: 24,
    padding: Spacing.xl,
    marginBottom: Spacing.lg,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  headerCycleDay: {
    ...Typography.largeTitle,
    color: Colors.white,
  },
  headerPhase: {
    ...Typography.title3,
    color: Colors.white,
    opacity: 0.9,
    marginTop: 2,
  },
  headerQuote: {
    ...Typography.callout,
    color: Colors.white,
    opacity: 0.75,
    marginTop: Spacing.sm,
    maxWidth: 200,
  },
  logPeriodPill: {
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderRadius: 20,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  logPeriodText: {
    ...Typography.caption1,
    color: Colors.white,
    fontWeight: '600',
  },
  headerSeparator: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.3)',
    marginVertical: Spacing.md,
  },
  predictionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  predictionTitle: {
    ...Typography.footnote,
    color: 'rgba(255,255,255,0.7)',
  },
  predictionValue: {
    ...Typography.title3,
    color: Colors.white,
  },

  // ── Section card ────────────────────────────────────────────────────────
  sectionCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 20,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  sectionTitle: {
    ...Typography.title3,
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  sectionSubtitle: {
    ...Typography.caption1,
    color: Colors.textTertiary,
    marginBottom: Spacing.md,
  },

  // ── Symptom chips ────────────────────────────────────────────────────────
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderRadius: 20,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1.5,
    borderColor: Colors.primaryBorder,
  },
  chipSelected: {
    backgroundColor: `${Colors.primary}20`,
    borderColor: Colors.primary,
  },
  chipText: {
    ...Typography.caption1,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  chipTextSelected: {
    color: Colors.primaryDark,
    fontWeight: '700',
  },

  // ── Quick actions ────────────────────────────────────────────────────────
  quickActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: Spacing.sm,
  },
  quickActionBtn: {
    alignItems: 'center',
    backgroundColor: Colors.primaryLight,
    borderRadius: 16,
    padding: Spacing.md,
    flex: 1,
    marginHorizontal: 4,
  },
  quickActionEmoji: {fontSize: 24, marginBottom: 4},
  quickActionLabel: {
    ...Typography.caption1,
    color: Colors.textSecondary,
    fontWeight: '600',
  },

  // ── Goals ────────────────────────────────────────────────────────────────
  goalsLoading: {flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: Spacing.md},
  goalsLoadingText: {...Typography.footnote, color: Colors.textTertiary},
  goalsEmpty: {...Typography.body, color: Colors.textTertiary, textAlign: 'center', padding: Spacing.lg},
  goalsGrid: {flexDirection: 'row', gap: Spacing.sm},
  goalCard: {
    flex: 1,
    backgroundColor: Colors.primaryLight,
    borderRadius: 16,
    padding: Spacing.md,
  },
  goalIconBg: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  goalIcon: {fontSize: 16},
  goalCategory: {
    ...Typography.caption1,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  goalTitle: {
    ...Typography.callout,
    color: Colors.textPrimary,
    fontWeight: '600',
    marginBottom: 4,
  },
  goalSentence: {
    ...Typography.caption1,
    color: Colors.textSecondary,
    lineHeight: 16,
  },

  // ── Log Period Modal ──────────────────────────────────────────────────────
  modalRoot: {flex: 1, backgroundColor: Colors.white},
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  modalCancel: {...Typography.body, color: Colors.textSecondary},
  modalTitle: {...Typography.title3, color: Colors.textPrimary},
  modalDone: {...Typography.body, color: Colors.primary, fontWeight: '700'},
  modalSubtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    padding: Spacing.xl,
    paddingBottom: Spacing.md,
  },
  modalDateRow: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.xl,
    gap: Spacing.sm,
  },
  modalDateInput: {
    flex: 1,
    backgroundColor: Colors.primaryLight,
    borderRadius: 12,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    ...Typography.body,
    color: Colors.textPrimary,
    textAlign: 'center',
    borderWidth: 1.5,
    borderColor: Colors.primaryBorder,
  },
});
