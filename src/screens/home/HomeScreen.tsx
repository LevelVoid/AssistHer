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
import {useNavigation} from '@react-navigation/native';
import {Colors, Typography, Spacing} from '../../theme';
import {getCurrentCyclePhase, startPeriod, getPhaseName, getPhaseQuote} from '../../models/stores/CycleDataStore';
import {getOrCreateTodayContext} from '../../models/stores/DailyContextStore';
import {getUser} from '../../models/stores/UserStore';
import {aiBrain} from '../../services/ai/AIBrain';
import type {GoalCard} from '../../services/ai/CloudModelEngine';
import {ALL_SIGNALS, PCOSSignal} from '../../models/stores/SignalDataStore';
import {SignalDetailScreen} from './SignalDetailScreen';
import {ImageMap} from '../../assets/images/ImageMap';
import {MessageCircleHeart} from 'lucide-react-native';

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
// Show only the core subset that has dedicated signal entries
const FEATURED_SIGNAL_NAMES = [
  'Acne', 'Cramps', 'Fatigue', 'Mood Swings', 'Hirsutism',
  'Hair Loss', 'Darkening', 'Bloating', 'Anxiety', 'Depressed',
];
const FEATURED_SIGNALS = ALL_SIGNALS.filter(s =>
  FEATURED_SIGNAL_NAMES.includes(s.symptomName)
);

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
  const bgColor = PHASE_COLORS[phase] ?? Colors.primary;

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
          <Text style={styles.logPeriodText}>📅 Log Period</Text>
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

/** Signal Cards with illustrations — mirrors iOS SymptomLoggerViewController */
function SignalCards({
  onSignalPress,
  onSymptomLog,
}: {
  onSignalPress: (signal: PCOSSignal) => void;
  onSymptomLog: (name: string) => void;
}) {
  const [logged, setLogged] = useState<Set<string>>(new Set());

  const handlePress = (signal: PCOSSignal) => {
    onSignalPress(signal);
  };

  const handleLog = (signal: PCOSSignal) => {
    setLogged(prev => {
      const next = new Set(prev);
      if (next.has(signal.symptomName)) {
        next.delete(signal.symptomName);
      } else {
        next.add(signal.symptomName);
        onSymptomLog(signal.symptomName);
      }
      return next;
    });
  };

  return (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionTitle}>Today's Signals</Text>
      <Text style={styles.sectionSubtitle}>Tap to learn more · Hold to log</Text>
      <FlatList
        data={FEATURED_SIGNALS}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={s => s.symptomName}
        contentContainerStyle={sc.listContent}
        renderItem={({item: signal}) => {
          const imgKey = signal.illustration?.replace(/ /g, '_');
          const imgSrc = imgKey && ImageMap[imgKey] ? ImageMap[imgKey] : null;
          const isLogged = logged.has(signal.symptomName);
          return (
            <TouchableOpacity
              style={[sc.card, isLogged && sc.cardLogged]}
              onPress={() => handlePress(signal)}
              onLongPress={() => handleLog(signal)}
              activeOpacity={0.8}>
              {imgSrc
                ? <Image source={imgSrc} style={sc.img} resizeMode="contain" />
                : <View style={sc.imgPlaceholder}><Text style={sc.imgEmoji}>💊</Text></View>}
              <Text style={sc.label} numberOfLines={1}>{signal.symptomName}</Text>
              {isLogged && <View style={sc.loggedBadge}><Text style={sc.loggedText}>✓</Text></View>}
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}

const sc = StyleSheet.create({
  listContent: {paddingBottom: 4, gap: 10},
  card: {
    width: 88, alignItems: 'center', backgroundColor: Colors.primaryLight,
    borderRadius: 16, padding: Spacing.sm, borderWidth: 1.5, borderColor: Colors.primaryBorder,
  },
  cardLogged: {borderColor: Colors.primary, backgroundColor: `${Colors.primary}12`},
  img: {width: 58, height: 58, marginBottom: 6},
  imgPlaceholder: {width: 58, height: 58, borderRadius: 10, backgroundColor: Colors.divider,
    alignItems: 'center', justifyContent: 'center', marginBottom: 6},
  imgEmoji: {fontSize: 28},
  label: {...Typography.caption1, color: Colors.textSecondary, fontWeight: '600', textAlign: 'center'},
  loggedBadge: {
    position: 'absolute', top: 6, right: 6, width: 18, height: 18, borderRadius: 9,
    backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  loggedText: {color: Colors.white, fontSize: 10, fontWeight: '700'},
});

/** Quick action buttons — Diet, Workout, Sleep, Chat */
function QuickActions({navigation}: {navigation: any}) {
  const actions = [
    {label: 'Diet', emoji: '🥗', tab: 'Diet'},
    {label: 'Workout', emoji: '🏃', tab: 'Workout'},
    {label: 'Chat', emoji: '💬', tab: 'Chat'},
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
            <Text style={styles.quickActionEmoji}>{a.emoji}</Text>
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
        <Text style={styles.goalsEmpty}>Goals will appear once your profile is set up.</Text>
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

/** Log Period modal — simplified replacement for LogPeriodCalendarViewController */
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
  const [day, setDay] = useState(today.getDate().toString());
  const [month, setMonth] = useState((today.getMonth() + 1).toString());
  const [year, setYear] = useState(today.getFullYear().toString());

  const isValid = () => {
    const d = parseInt(day, 10);
    const m = parseInt(month, 10);
    const y = parseInt(year, 10);
    return d >= 1 && d <= 31 && m >= 1 && m <= 12 && y >= 2020;
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <SafeAreaView style={styles.modalRoot}>
        <View style={styles.modalHeader}>
          <TouchableOpacity onPress={onClose}>
            <Text style={styles.modalCancel}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.modalTitle}>Log Period</Text>
          <TouchableOpacity
            onPress={() => {
              const date = new Date(`${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`);
              onSave(date);
              onClose();
            }}
            disabled={!isValid()}>
            <Text style={[styles.modalDone, !isValid() && {opacity: 0.4}]}>Done</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.modalSubtitle}>
          When did your period start?
        </Text>

        <View style={styles.modalDateRow}>
          <TextInput
            style={styles.modalDateInput}
            placeholder="DD"
            placeholderTextColor={Colors.textTertiary}
            keyboardType="number-pad"
            maxLength={2}
            value={day}
            onChangeText={setDay}
          />
          <TextInput
            style={styles.modalDateInput}
            placeholder="MM"
            placeholderTextColor={Colors.textTertiary}
            keyboardType="number-pad"
            maxLength={2}
            value={month}
            onChangeText={setMonth}
          />
          <TextInput
            style={[styles.modalDateInput, {flex: 1.5}]}
            placeholder="YYYY"
            placeholderTextColor={Colors.textTertiary}
            keyboardType="number-pad"
            maxLength={4}
            value={year}
            onChangeText={setYear}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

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
  const [showLogPeriodModal, setShowLogPeriodModal] = useState(false);
  const [selectedSignal, setSelectedSignal] = useState<PCOSSignal | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [userName, setUserName] = useState('');

  const loadData = useCallback(async () => {
    try {
      // Load cycle phase
      const phaseInfo = await getCurrentCyclePhase();
      if (phaseInfo) {
        setCycleDay(phaseInfo.day);
        setPhase(phaseInfo.phase);
        setDaysUntilPeriod(phaseInfo.daysUntilNextPeriod);
        setIsLate(phaseInfo.isLate ?? false);
      }

      // Load user name for greeting
      const user = await getUser();
      if (user) setUserName(user.name.split(' ')[0]);

      // Ensure today's context row exists
      await getOrCreateTodayContext();
    } catch (e) {
      console.warn('[HomeScreen] loadData error:', e);
    }
  }, []);

  const loadGoals = useCallback(async () => {
    setGoalsLoading(true);
    try {
      const result = await aiBrain.getDailyGoals();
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
    loadGoals();
  }, [loadData, loadGoals]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    await loadGoals();
    setRefreshing(false);
  }, [loadData, loadGoals]);

  const handleSymptomLog = useCallback(async (name: string) => {
    try {
      const {logSymptom} = await import('../../models/stores/SymptomLogStore');
      const ctx = await getOrCreateTodayContext();
      await logSymptom(ctx.id, name, 'other' as any);
    } catch (e) {
      console.warn('[HomeScreen] logSymptom error:', e);
    }
  }, []);

  const handleLogPeriod = useCallback(async (date: Date) => {
    try {
      await startPeriod(date);
      await loadData(); // Refresh cycle data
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

        {/* Greeting */}
        <Text style={styles.greeting}>
          {userName ? `Good morning, ${userName} 👋` : 'Good morning 👋'}
        </Text>

        {/* Cycle Header Card */}
        <CycleHeader
          cycleDay={cycleDay}
          phase={phase}
          phaseName={phaseName}
          quote={quote}
          daysUntilPeriod={daysUntilPeriod}
          isLate={isLate}
          onLogPeriod={() => setShowLogPeriodModal(true)}
        />

        {/* Signal cards with illustrations */}
        <SignalCards
          onSignalPress={signal => setSelectedSignal(signal)}
          onSymptomLog={handleSymptomLog}
        />

        {/* Quick actions */}
        <QuickActions navigation={navigation} />

        {/* AI Daily Goals */}
        <DailyGoalsCard goals={goals} loading={goalsLoading} />

      </ScrollView>

      {/* Log Period Modal */}
      <LogPeriodModal
        visible={showLogPeriodModal}
        onClose={() => setShowLogPeriodModal(false)}
        onSave={handleLogPeriod}
      />

      {/* Signal Detail Modal */}
      <Modal
        visible={!!selectedSignal}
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
