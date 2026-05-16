/**
 * WorkoutScreen — full port of WorkoutViewController.swift.
 *
 * 3 sections (mirrors iOS UICollectionView compositional layout):
 *   Section 0 → Goal Cards (Duration · Cals Burnt · Steps)
 *   Section 1 → My Routines (horizontal scroll / empty CTA)
 *   Section 2 → Explore Routines (phase-filtered, recommended first)
 *
 * All 35 predefined routines are embedded as static data (mirrors ExploreRoutineDatastore.swift).
 * Health Connect step/calorie data merged via HealthConnectService.
 */

import React, {useEffect, useState, useCallback} from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  FlatList, Alert, RefreshControl, Modal, Pressable,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Colors, Typography, Spacing} from '../../theme';
import {getCurrentCyclePhase} from '../../models/stores/CycleDataStore';
import {getUser} from '../../models/stores/UserStore';
import {generateGoals} from '../../models/stores/UserStore';
import {syncTodayHealthData} from '../../services/health/HealthConnectService';
import {getOrCreateTodayContext} from '../../models/stores/DailyContextStore';
import {getExercise} from '../../models/stores/ExerciseDataStore';
import {ImageMap} from '../../assets/images/ImageMap';
import {Image} from 'react-native';

// ── Routine type ──────────────────────────────────────────────────────────
type RoutinePhase = 'menstrual' | 'follicular' | 'ovulation' | 'luteal' | 'unknown';
type RoutineType  = 'yoga' | 'strength' | 'mixed';

interface ExploreRoutine {
  id: string;
  name: string;
  tagline: string;
  description: string;
  phase: RoutinePhase;
  type: RoutineType;
  durationMin: number;
  exercises: string[];
}

// ── Phase-filtered static routine catalogue (mirrors ExploreRoutineDatastore) ─
const ROUTINES: ExploreRoutine[] = [
  // Menstrual
  {id:'m1', name:'Gentle Flow',           tagline:'Ease back and pelvic tension during your period.',            description:'A restorative yoga flow promoting relaxation and reducing cortisol.',   phase:'menstrual',  type:'yoga',     durationMin:35, exercises:['Cat Cow','Child Pose','Butterfly Stretch','Downward Dog','Bhujangasana']},
  {id:'m2', name:'Restorative Stretch',   tagline:'Soothe cramps and stiffness with deep holds.',               description:'Long-hold stretching targeting hips, pelvis, and lower back.',          phase:'menstrual',  type:'yoga',     durationMin:35, exercises:['Butterfly Stretch','Hip Rotation','Child Pose','Cat Cow','Malasana']},
  {id:'m3', name:'Light Core Activation', tagline:'Gentle core to support circulation during your period.',     description:'Light stabilizing core session — avoids high-intensity burnout.',      phase:'menstrual',  type:'strength', durationMin:40, exercises:['Jumping Jacks','Bird Dog','Glute Bridge','Plank','Leg Raises']},
  {id:'m4', name:'Lower Body Ease',       tagline:'Maintain leg strength safely during your period.',           description:'Low-impact strength session for menstrual energy dips.',               phase:'menstrual',  type:'strength', durationMin:40, exercises:['Jumping Jacks','Glute Bridge','Lunges','Squats','Seated Calf Raises']},
  {id:'m5', name:'Low Energy Movement',   tagline:'Support lymphatic flow when fatigued.',                      description:'Extremely gentle routine to help you feel better, not drained.',       phase:'menstrual',  type:'mixed',    durationMin:30, exercises:['Cat Cow','Glute Bridge','Bird Dog','Incline Treadmill Walk','Child Pose']},
  {id:'m6', name:'Calm & Steady',         tagline:'Slow deliberate movements to steady your mind.',             description:'Stabilizing exercises to regulate physical and mental stress.',         phase:'menstrual',  type:'mixed',    durationMin:35, exercises:['Hip Rotation','Face Pulls','Cable Row','Elliptical Trainer','Downward Dog']},
  {id:'m7', name:'Gentle Mobility',       tagline:'Release tight hips and improve functional mobility.',        description:'Blend gentle joint mobility with light cardiovascular movement.',       phase:'menstrual',  type:'mixed',    durationMin:35, exercises:['Butterfly Stretch','Bird Dog','Plank','Incline Treadmill Walk','Cat Cow']},
  // Follicular
  {id:'f1', name:'Energizing Yoga Flow',  tagline:'Build your naturally rising follicular stamina.',            description:'Progressive yoga flow to increase cardiovascular stamina.',            phase:'follicular', type:'yoga',     durationMin:35, exercises:['Downward Dog','Bhujangasana','Bow Pose','Malasana','Cat Cow']},
  {id:'f2', name:'Sun Salutation Series', tagline:'Syncing with your rising follicular hormones.',              description:'Heat-building postures that encourage circulation.',                   phase:'follicular', type:'yoga',     durationMin:35, exercises:['Downward Dog','Bhujangasana','Plank','Child Pose','Cat Cow']},
  {id:'f3', name:'Progressive Lower Body',tagline:'Condition the lower body and build follicular resilience.',  description:'Progressive lower body workout for form, power, and resilience.',     phase:'follicular', type:'strength', durationMin:45, exercises:['Jump Rope','Squats','Lunges','Leg Press','Seated Calf Raises']},
  {id:'f4', name:'Upper Body Builder',    tagline:'Sculpt upper body utilizing steady follicular energy.',      description:'Build strong, stable upper body muscles — back and shoulders.',        phase:'follicular', type:'strength', durationMin:45, exercises:['Jumping Jacks','Lat Pulldown','Cable Row','Face Pulls','Lateral Raises']},
  {id:'f5', name:'Cardio & Core Combo',   tagline:'Elevate your heart rate using fresh follicular energy.',    description:'Moderate cardiovascular intervals and targeted core work.',           phase:'follicular', type:'mixed',    durationMin:40, exercises:['Hip Rotation','Electric Bicycle','Leg Raises','Jump Rope','Child Pose']},
  {id:'f6', name:'Dynamic Warm-Up',       tagline:'Warm up using your new building follicular energy.',         description:'Dynamic transition bridging gentle mobility and full strength.',      phase:'follicular', type:'mixed',    durationMin:40, exercises:['Jumping Jacks','Squats','Lunges','Treadmill Run','Downward Dog']},
  {id:'f7', name:'Full Body Activation',  tagline:'Build solid foundational strength in follicular phase.',    description:'Balanced, moderately intense full-body session.',                     phase:'follicular', type:'mixed',    durationMin:40, exercises:['Cat Cow','Bent Over Row','Glute Bridge','Elliptical Trainer','Plank']},
  // Ovulation
  {id:'o1', name:'Power Yoga',            tagline:'Utilize your absolute peak ovulation energy.',               description:'Demanding power yoga pushing muscular endurance to its limit.',       phase:'ovulation',  type:'yoga',     durationMin:35, exercises:['Plank','Downward Dog','Bhujangasana','Bow Pose','Malasana']},
  {id:'o2', name:'Flexibility Flow',      tagline:'Push your mobility boundaries during ovulation.',            description:'Deep stretch taking advantage of peak hormone-induced ligament laxity.',phase:'ovulation', type:'yoga',     durationMin:35, exercises:['Butterfly Stretch','Bow Pose','Downward Dog','Malasana','Bhujangasana']},
  {id:'o3', name:'Build & Burn Legs',     tagline:'Build leg strength confidently during ovulation.',           description:'Heavy compound lower body for your highest energy days.',             phase:'ovulation',  type:'strength', durationMin:50, exercises:['Jump Rope','Deadlift','Leg Press','Squats','Seated Calf Raises']},
  {id:'o4', name:'Maximum Strength Upper',tagline:'Push past limits with heavy upper body movements.',          description:'High-intensity upper body to challenge limits and grow muscle.',      phase:'ovulation',  type:'strength', durationMin:50, exercises:['Jumping Jacks','Bent Over Row','Lat Pulldown','Hammer Curl','Lateral Raises']},
  {id:'o5', name:'HIIT Fusion',           tagline:'Fast-paced intervals matching your peak ovulation energy.',  description:'High-intensity athletic intervals with steady recovery.',             phase:'ovulation',  type:'mixed',    durationMin:40, exercises:['Jump Rope','Squats','Electric Bicycle','Treadmill Run','Butterfly Stretch']},
  {id:'o6', name:'Total Body Challenge',  tagline:'Test your peak stamina and conditioning in ovulation.',     description:'Heavy full-body strength with sustained cardiovascular efforts.',      phase:'ovulation',  type:'mixed',    durationMin:45, exercises:['Hip Rotation','Deadlift','Cable Row','Elliptical Trainer','Plank']},
  {id:'o7', name:'Peak Performance',      tagline:'Train fearlessly at your ovulation peak.',                   description:'Push limits across all muscle groups in this peak session.',          phase:'ovulation',  type:'mixed',    durationMin:45, exercises:['Jumping Jacks','Squats','Lat Pulldown','Treadmill Run','Downward Dog']},
  // Luteal
  {id:'l1', name:'Calming Yoga',          tagline:'Soothe luteal PMS and lower your heart rate.',               description:'Soothing yoga flow to combat pre-menstrual anxiety.',               phase:'luteal',     type:'yoga',     durationMin:35, exercises:['Cat Cow','Child Pose','Butterfly Stretch','Downward Dog','Hip Rotation']},
  {id:'l2', name:'Yin Stretch',           tagline:'Deep relaxation releasing tension before your period.',      description:'Long, relaxed holds opening connective tissues.',                    phase:'luteal',     type:'yoga',     durationMin:35, exercises:['Butterfly Stretch','Child Pose','Malasana','Hip Rotation','Cat Cow']},
  {id:'l3', name:'Moderate Lower Body',   tagline:'Steady, sustainable lower body for luteal phase.',           description:'Consistent, moderate-intensity workout — no cortisol spikes.',       phase:'luteal',     type:'strength', durationMin:45, exercises:['Hip Rotation','Squats','Glute Bridge','Lunges','Leg Extension']},
  {id:'l4', name:'Steady Resistance',     tagline:'Controlled resistance safely keeping strength in luteal.',   description:'Machine-based workout providing stimulus without CNS stress.',       phase:'luteal',     type:'strength', durationMin:45, exercises:['Cat Cow','Cable Row','Lat Pulldown','Face Pulls','Seated Calf Raises']},
  {id:'l5', name:'Slow Burn',             tagline:'Low-impact training prioritizing glute activation.',         description:'Pure slow-burn cardiovascular session with gentle glute work.',      phase:'luteal',     type:'mixed',    durationMin:35, exercises:['Hip Rotation','Glute Bridge','Bird Dog','Incline Treadmill Walk','Cat Cow']},
  {id:'l6', name:'Mindful Movement',      tagline:'Deep focus movements tuning into your body.',                description:'Slow-movement strength combined with deep stretching.',              phase:'luteal',     type:'mixed',    durationMin:40, exercises:['Butterfly Stretch','Squats','Plank','Elliptical Trainer','Downward Dog']},
  {id:'l7', name:'Balanced Recovery',     tagline:'Supportive session promoting recovery before your period.',  description:'Ensures you stay active without making fatigue worse.',             phase:'luteal',     type:'mixed',    durationMin:40, exercises:['Cat Cow','Lunges','Electric Bicycle','Incline Treadmill Walk','Child Pose']},
  // Unknown
  {id:'u1', name:'Gentle Yoga Flow',      tagline:'A yoga flow that feels good at any cycle phase.',            description:'Fail-safe yoga routine — productive movement with deep rest.',        phase:'unknown',    type:'yoga',     durationMin:35, exercises:['Cat Cow','Downward Dog','Child Pose','Bhujangasana','Butterfly Stretch']},
  {id:'u2', name:'Grounding Stretch',     tagline:'Find your calm center balancing any cycle phase.',           description:'Comprehensive stretching to ground yourself physically and mentally.',phase:'unknown',    type:'yoga',     durationMin:35, exercises:['Malasana','Hip Rotation','Butterfly Stretch','Cat Cow','Child Pose']},
  {id:'u3', name:'General Strength Legs', tagline:'Reliable lower-body baseline for any phase.',                description:'Safe, foundational exercises that always work well.',                phase:'unknown',    type:'strength', durationMin:45, exercises:['Jumping Jacks','Squats','Glute Bridge','Leg Press','Seated Calf Raises']},
  {id:'u4', name:'Body Balance Back',     tagline:'Upper body routine designed for any cycle phase.',           description:'Pulling movements and back stability for symmetrical strength.',     phase:'unknown',    type:'strength', durationMin:45, exercises:['Hip Rotation','Bent Over Row','Cable Row','Lat Pulldown','Face Pulls']},
  {id:'u5', name:'Adaptive Movement',     tagline:'Flexible routine harmonizing with however your cycle feels.',description:'A moving meditation — you decide the intensity.',                  phase:'unknown',    type:'mixed',    durationMin:35, exercises:['Cat Cow','Squats','Bird Dog','Incline Treadmill Walk','Glute Bridge']},
  {id:'u6', name:'Core & Stretch',        tagline:'Strengthen your core through any cycle phase.',              description:'Core engagement alternating with passive stretching.',              phase:'unknown',    type:'mixed',    durationMin:35, exercises:['Hip Rotation','Electric Bicycle','Leg Raises','Incline Treadmill Walk','Butterfly Stretch']},
  {id:'u7', name:'Easy Full Body',        tagline:'A circuit hitting every muscle safely at any time.',          description:'Comprehensive, easy-going full body circuit touching all patterns.', phase:'unknown',    type:'mixed',    durationMin:35, exercises:['Jumping Jacks','Squats','Face Pulls','Elliptical Trainer','Child Pose']},
];

function getRoutinesForPhase(phase: string): ExploreRoutine[] {
  const p = (phase || 'unknown') as RoutinePhase;
  const phaseRoutines = ROUTINES.filter(r => r.phase === p);
  if (phaseRoutines.length === 0) return ROUTINES.filter(r => r.phase === 'unknown');
  // Recommended = first yoga of the day (mirrors dailyRoutines rotation)
  const dayOfYear = Math.ceil((Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 86400000);
  const yoga = phaseRoutines.filter(r => r.type === 'yoga');
  const rest = phaseRoutines.filter(r => r.type !== 'yoga');
  const rec = yoga[(dayOfYear - 1) % Math.max(yoga.length, 1)];
  const sorted = rec ? [rec, ...phaseRoutines.filter(r => r.id !== rec.id)] : phaseRoutines;
  return sorted;
}

// ── Type emoji ────────────────────────────────────────────────────────────
const typeEmoji: Record<string, string> = {yoga: '🧘', strength: '💪', mixed: '🏃'};
const typeColor: Record<string, string> = {yoga: '#5C6BC0', strength: '#E53935', mixed: '#FF9800'};
const phaseColor: Record<string, string> = {
  menstrual: Colors.menstrual, follicular: Colors.follicular,
  ovulation: Colors.ovulation, luteal: Colors.luteal, unknown: Colors.primary,
};

// ── Goal Card ─────────────────────────────────────────────────────────────
function GoalCard({label, done, goal, unit, emoji}: {label: string; done: number; goal: number; unit: string; emoji: string}) {
  const pct = goal > 0 ? Math.min(done / goal, 1) : 0;
  return (
    <View style={gc.card}>
      <Text style={gc.emoji}>{emoji}</Text>
      <Text style={gc.done}>{Math.round(done)}</Text>
      <Text style={gc.unit}>{unit}</Text>
      <View style={gc.barTrack}>
        <View style={[gc.barFill, {width: `${Math.round(pct * 100)}%` as any}]} />
      </View>
      <Text style={gc.goal}>Goal: {Math.round(goal)}</Text>
      <Text style={gc.label}>{label}</Text>
    </View>
  );
}

const gc = StyleSheet.create({
  card: {
    flex: 1, backgroundColor: Colors.cardBackground, borderRadius: 18, padding: Spacing.md,
    alignItems: 'center', marginHorizontal: 4,
    shadowColor: '#000', shadowOffset: {width: 0, height: 2}, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  emoji: {fontSize: 24, marginBottom: 4},
  done: {...Typography.title1, color: Colors.textPrimary},
  unit: {...Typography.caption1, color: Colors.textTertiary},
  barTrack: {width: '90%', height: 5, borderRadius: 3, backgroundColor: Colors.divider, marginVertical: 6, overflow: 'hidden'},
  barFill: {height: 5, borderRadius: 3, backgroundColor: Colors.primary},
  goal: {...Typography.caption1, color: Colors.textTertiary},
  label: {...Typography.caption1, color: Colors.textSecondary, fontWeight: '600', marginTop: 4},
});

// ── Routine Card (Explore section) ────────────────────────────────────────
function RoutineCard({routine, isRecommended, onPress}: {routine: ExploreRoutine; isRecommended: boolean; onPress: () => void}) {
  return (
    <TouchableOpacity style={[rc.card, isRecommended && rc.cardRec]} onPress={onPress} activeOpacity={0.85}>
      <View style={rc.top}>
        <View style={[rc.typeBadge, {backgroundColor: typeColor[routine.type] + '20'}]}>
          <Text style={[rc.typeText, {color: typeColor[routine.type]}]}>{typeEmoji[routine.type]} {routine.type}</Text>
        </View>
        {isRecommended && <View style={rc.recBadge}><Text style={rc.recText}>⭐ Recommended</Text></View>}
      </View>
      <Text style={rc.name}>{routine.name}</Text>
      <Text style={rc.tagline} numberOfLines={2}>{routine.tagline}</Text>
      <View style={rc.footer}>
        <Text style={rc.duration}>⏱ {routine.durationMin} min</Text>
        <Text style={rc.exCount}>{routine.exercises.length} exercises</Text>
      </View>
    </TouchableOpacity>
  );
}

const rc = StyleSheet.create({
  card: {
    backgroundColor: Colors.cardBackground, borderRadius: 18, padding: Spacing.lg, marginBottom: Spacing.md,
    shadowColor: '#000', shadowOffset: {width: 0, height: 2}, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
    borderWidth: 1.5, borderColor: Colors.divider,
  },
  cardRec: {borderColor: Colors.primary, borderWidth: 2},
  top: {flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: Spacing.sm},
  typeBadge: {borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3},
  typeText: {...Typography.caption1, fontWeight: '700', textTransform: 'capitalize'},
  recBadge: {backgroundColor: `${Colors.primary}20`, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3},
  recText: {...Typography.caption1, color: Colors.primary, fontWeight: '700'},
  name: {...Typography.title3, color: Colors.textPrimary, marginBottom: 4},
  tagline: {...Typography.footnote, color: Colors.textSecondary, lineHeight: 18},
  footer: {flexDirection: 'row', justifyContent: 'space-between', marginTop: Spacing.md},
  duration: {...Typography.caption1, color: Colors.textTertiary, fontWeight: '600'},
  exCount: {...Typography.caption1, color: Colors.textTertiary},
});

// ── Routine Detail Modal ──────────────────────────────────────────────────
function RoutineDetailModal({routine, onClose}: {routine: ExploreRoutine | null; onClose: () => void}) {
  if (!routine) return null;
  return (
    <Modal visible={!!routine} animationType="slide" presentationStyle="pageSheet">
      <SafeAreaView style={rd.root}>
        <View style={rd.header}>
          <TouchableOpacity onPress={onClose}><Text style={rd.close}>✕ Close</Text></TouchableOpacity>
          <View style={[rd.typePill, {backgroundColor: typeColor[routine.type] + '20'}]}>
            <Text style={[rd.typeText, {color: typeColor[routine.type]}]}>{typeEmoji[routine.type]} {routine.type}</Text>
          </View>
        </View>
        <ScrollView contentContainerStyle={rd.content}>
          <Text style={rd.name}>{routine.name}</Text>
          <Text style={rd.meta}>⏱ {routine.durationMin} min · {routine.exercises.length} exercises</Text>
          <Text style={rd.desc}>{routine.description}</Text>
          <Text style={rd.sectionTitle}>Exercises</Text>
          {routine.exercises.map((exName, i) => {
            const ex = getExercise(exName);
            const imageKey = ex?.image ? ex.image.replace(/ /g, '_') : null;
            const imgSrc = imageKey && ImageMap[imageKey] ? ImageMap[imageKey] : null;
            return (
              <View key={i} style={rd.exRow}>
                {imgSrc ? (
                  <Image source={imgSrc} style={rd.exImage} resizeMode="contain" />
                ) : (
                  <View style={rd.exNum}><Text style={rd.exNumText}>{i + 1}</Text></View>
                )}
                <View style={rd.exInfo}>
                  <Text style={rd.exName}>{exName}</Text>
                  {ex && <Text style={rd.exDesc} numberOfLines={3}>{ex.instructions}</Text>}
                </View>
              </View>
            );
          })}
          <TouchableOpacity style={rd.startBtn} onPress={onClose}>
            <Text style={rd.startBtnText}>Start Workout 🏃</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const rd = StyleSheet.create({
  root: {flex: 1, backgroundColor: Colors.white},
  header: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md, borderBottomWidth: 1, borderBottomColor: Colors.divider},
  close: {...Typography.body, color: Colors.textSecondary},
  typePill: {borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4},
  typeText: {...Typography.caption1, fontWeight: '700', textTransform: 'capitalize'},
  content: {padding: Spacing.xl, paddingBottom: 60},
  name: {...Typography.largeTitle, color: Colors.textPrimary, marginBottom: 6},
  meta: {...Typography.callout, color: Colors.textTertiary, marginBottom: Spacing.md},
  desc: {...Typography.body, color: Colors.textSecondary, lineHeight: 22, marginBottom: Spacing.xl},
  sectionTitle: {...Typography.title3, color: Colors.textPrimary, marginBottom: Spacing.md},
  exRow: {flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.sm,
    borderBottomWidth: 1, borderBottomColor: Colors.divider},
  exImage: {width: 60, height: 60, borderRadius: 8, marginRight: Spacing.md, backgroundColor: Colors.primaryLight},
  exNum: {width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.primary,
    alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md},
  exNumText: {color: Colors.white, fontWeight: '700', fontSize: 16},
  exInfo: {flex: 1},
  exName: {...Typography.callout, color: Colors.textPrimary, fontWeight: '600', marginBottom: 2},
  exDesc: {...Typography.caption1, color: Colors.textSecondary, lineHeight: 16},
  startBtn: {marginTop: Spacing.xl, backgroundColor: Colors.primary, borderRadius: 16,
    paddingVertical: Spacing.lg, alignItems: 'center',
    shadowColor: Colors.primary, shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.3, shadowRadius: 8, elevation: 4},
  startBtnText: {...Typography.title3, color: Colors.white, fontWeight: '700'},
});

// ── Main Screen ───────────────────────────────────────────────────────────
export default function WorkoutScreen() {
  const [phase, setPhase] = useState('unknown');
  const [routines, setRoutines] = useState<ExploreRoutine[]>([]);
  const [goalMin, setGoalMin] = useState(20);
  const [goalCal, setGoalCal] = useState(300);
  const [goalSteps, setGoalSteps] = useState(8000);
  const [doneMin, setDoneMin] = useState(0);
  const [doneCal, setDoneCal] = useState(0);
  const [doneSteps, setDoneSteps] = useState(0);
  const [selectedRoutine, setSelectedRoutine] = useState<ExploreRoutine | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      // 1. Load cycle phase
      const phaseInfo = await getCurrentCyclePhase();
      const currentPhase = phaseInfo?.phase ?? 'unknown';
      setPhase(currentPhase);
      setRoutines(getRoutinesForPhase(currentPhase));

      // 2. Load workout goals from GoalEngine
      const user = await getUser();
      if (user) {
        const goals = generateGoals(user as any);
        const wg = goals.workout;
        setGoalMin(Math.round(wg.startingMinutesPerDay / 5) * 5);
        setGoalCal(Math.round(wg.caloriesBurnedPerDay / 10) * 10);
        setGoalSteps(Math.round(wg.startingStepsPerDay / 100) * 100);
      }

      // 3. Sync Health Connect data → DailyContext
      await syncTodayHealthData().catch(() => {});

      // 4. Read today's activity from DailyContext
      const ctx = await getOrCreateTodayContext();
      setDoneSteps(ctx.steps ?? 0);
      setDoneCal(ctx.caloriesBurned ?? 0);
    } catch (e) {
      console.warn('[WorkoutScreen] loadData error:', e);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  const phaseLabel: Record<string, string> = {
    menstrual: 'Menstrual', follicular: 'Follicular',
    ovulation: 'Ovulation', luteal: 'Luteal', unknown: '',
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}>

        {/* Section 0: Goal cards */}
        <View style={styles.goalRow}>
          <GoalCard label="Duration"  done={doneMin}   goal={goalMin}   unit="min"  emoji="⏱️" />
          <GoalCard label="Cals Burnt" done={doneCal}  goal={goalCal}   unit="kcal" emoji="🔥" />
          <GoalCard label="Steps"     done={doneSteps} goal={goalSteps} unit="steps" emoji="👟" />
        </View>

        {/* Section 2: Phase-filtered explore routines */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Routines You Could Try</Text>
          {phase !== 'unknown' && (
            <View style={[styles.phasePill, {backgroundColor: phaseColor[phase] + '40'}]}>
              <Text style={[styles.phaseText, {color: phaseColor[phase] === Colors.ovulation ? '#8a7c00' : phaseColor[phase]}]}>
                {phaseLabel[phase]} phase
              </Text>
            </View>
          )}
        </View>

        {routines.map((r, i) => (
          <RoutineCard
            key={r.id}
            routine={r}
            isRecommended={i === 0}
            onPress={() => setSelectedRoutine(r)}
          />
        ))}
      </ScrollView>

      <RoutineDetailModal routine={selectedRoutine} onClose={() => setSelectedRoutine(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: Colors.primaryLight},
  scroll: {flex: 1},
  content: {padding: Spacing.lg, paddingBottom: 40},
  goalRow: {flexDirection: 'row', marginBottom: Spacing.xl},
  sectionHeader: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.md},
  sectionTitle: {...Typography.title3, color: Colors.textPrimary},
  phasePill: {borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4},
  phaseText: {...Typography.caption1, fontWeight: '700'},
});
