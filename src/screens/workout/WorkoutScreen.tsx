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

import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  FlatList, Alert, RefreshControl, Modal, Pressable, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Timer, Flame, Footprints, Star, Dumbbell, Activity, X, Play, Clock, Edit2, Trash2, CalendarDays } from 'lucide-react-native';
import { Colors, Typography, Spacing } from '../../theme';
import { getCurrentCyclePhase } from '../../models/stores/CycleDataStore';
import { getUser } from '../../models/stores/UserStore';
import { generateGoals } from '../../models/stores/UserStore';
import { syncTodayHealthData } from '../../services/health/HealthConnectService';
import { getOrCreateTodayContext } from '../../models/stores/DailyContextStore';
import { getExercise } from '../../models/stores/ExerciseDataStore';
import { ImageMap } from '../../assets/images/ImageMap';
import WorkoutPlayerScreen, { PlayerExercise } from './WorkoutPlayerScreen';
import CreateRoutineScreen from './CreateRoutineScreen';
import GifImage from '../../components/GifImage';
import { getUserRoutines, deleteUserRoutine, UserRoutine } from '../../models/stores/UserRoutineStore';

// ── Routine type ──────────────────────────────────────────────────────────
type RoutinePhase = 'menstrual' | 'follicular' | 'ovulation' | 'luteal' | 'unknown';
type RoutineType = 'yoga' | 'strength' | 'mixed';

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
  { id: 'm1', name: 'Gentle Flow', tagline: 'Ease back and pelvic tension during your period.', description: 'A restorative yoga flow promoting relaxation and reducing cortisol.', phase: 'menstrual', type: 'yoga', durationMin: 35, exercises: ['Cat Cow', 'Child Pose', 'Butterfly Stretch', 'Downward Dog', 'Bhujangasana'] },
  { id: 'm2', name: 'Restorative Stretch', tagline: 'Soothe cramps and stiffness with deep holds.', description: 'Long-hold stretching targeting hips, pelvis, and lower back.', phase: 'menstrual', type: 'yoga', durationMin: 35, exercises: ['Butterfly Stretch', 'Hip Rotation', 'Child Pose', 'Cat Cow', 'Malasana'] },
  { id: 'm3', name: 'Light Core Activation', tagline: 'Gentle core to support circulation during your period.', description: 'Light stabilizing core session — avoids high-intensity burnout.', phase: 'menstrual', type: 'strength', durationMin: 40, exercises: ['Jumping Jacks', 'Bird Dog', 'Glute Bridge', 'Plank', 'Leg Raises'] },
  { id: 'm4', name: 'Lower Body Ease', tagline: 'Maintain leg strength safely during your period.', description: 'Low-impact strength session for menstrual energy dips.', phase: 'menstrual', type: 'strength', durationMin: 40, exercises: ['Jumping Jacks', 'Glute Bridge', 'Lunges', 'Squats', 'Seated Calf Raises'] },
  { id: 'm5', name: 'Low Energy Movement', tagline: 'Support lymphatic flow when fatigued.', description: 'Extremely gentle routine to help you feel better, not drained.', phase: 'menstrual', type: 'mixed', durationMin: 30, exercises: ['Cat Cow', 'Glute Bridge', 'Bird Dog', 'Incline Treadmill Walk', 'Child Pose'] },
  { id: 'm6', name: 'Calm & Steady', tagline: 'Slow deliberate movements to steady your mind.', description: 'Stabilizing exercises to regulate physical and mental stress.', phase: 'menstrual', type: 'mixed', durationMin: 35, exercises: ['Hip Rotation', 'Face Pulls', 'Cable Row', 'Elliptical Trainer', 'Downward Dog'] },
  { id: 'm7', name: 'Gentle Mobility', tagline: 'Release tight hips and improve functional mobility.', description: 'Blend gentle joint mobility with light cardiovascular movement.', phase: 'menstrual', type: 'mixed', durationMin: 35, exercises: ['Butterfly Stretch', 'Bird Dog', 'Plank', 'Incline Treadmill Walk', 'Cat Cow'] },
  // Follicular
  { id: 'f1', name: 'Energizing Yoga Flow', tagline: 'Build your naturally rising follicular stamina.', description: 'Progressive yoga flow to increase cardiovascular stamina.', phase: 'follicular', type: 'yoga', durationMin: 35, exercises: ['Downward Dog', 'Bhujangasana', 'Bow Pose', 'Malasana', 'Cat Cow'] },
  { id: 'f2', name: 'Sun Salutation Series', tagline: 'Syncing with your rising follicular hormones.', description: 'Heat-building postures that encourage circulation.', phase: 'follicular', type: 'yoga', durationMin: 35, exercises: ['Downward Dog', 'Bhujangasana', 'Plank', 'Child Pose', 'Cat Cow'] },
  { id: 'f3', name: 'Progressive Lower Body', tagline: 'Condition the lower body and build follicular resilience.', description: 'Progressive lower body workout for form, power, and resilience.', phase: 'follicular', type: 'strength', durationMin: 45, exercises: ['Jump Rope', 'Squats', 'Lunges', 'Leg Press', 'Seated Calf Raises'] },
  { id: 'f4', name: 'Upper Body Builder', tagline: 'Sculpt upper body utilizing steady follicular energy.', description: 'Build strong, stable upper body muscles — back and shoulders.', phase: 'follicular', type: 'strength', durationMin: 45, exercises: ['Jumping Jacks', 'Lat Pulldown', 'Cable Row', 'Face Pulls', 'Lateral Raises'] },
  { id: 'f5', name: 'Cardio & Core Combo', tagline: 'Elevate your heart rate using fresh follicular energy.', description: 'Moderate cardiovascular intervals and targeted core work.', phase: 'follicular', type: 'mixed', durationMin: 40, exercises: ['Hip Rotation', 'Electric Bicycle', 'Leg Raises', 'Jump Rope', 'Child Pose'] },
  { id: 'f6', name: 'Dynamic Warm-Up', tagline: 'Warm up using your new building follicular energy.', description: 'Dynamic transition bridging gentle mobility and full strength.', phase: 'follicular', type: 'mixed', durationMin: 40, exercises: ['Jumping Jacks', 'Squats', 'Lunges', 'Treadmill Run', 'Downward Dog'] },
  { id: 'f7', name: 'Full Body Activation', tagline: 'Build solid foundational strength in follicular phase.', description: 'Balanced, moderately intense full-body session.', phase: 'follicular', type: 'mixed', durationMin: 40, exercises: ['Cat Cow', 'Bent Over Row', 'Glute Bridge', 'Elliptical Trainer', 'Plank'] },
  // Ovulation
  { id: 'o1', name: 'Power Yoga', tagline: 'Utilize your absolute peak ovulation energy.', description: 'Demanding power yoga pushing muscular endurance to its limit.', phase: 'ovulation', type: 'yoga', durationMin: 35, exercises: ['Plank', 'Downward Dog', 'Bhujangasana', 'Bow Pose', 'Malasana'] },
  { id: 'o2', name: 'Flexibility Flow', tagline: 'Push your mobility boundaries during ovulation.', description: 'Deep stretch taking advantage of peak hormone-induced ligament laxity.', phase: 'ovulation', type: 'yoga', durationMin: 35, exercises: ['Butterfly Stretch', 'Bow Pose', 'Downward Dog', 'Malasana', 'Bhujangasana'] },
  { id: 'o3', name: 'Build & Burn Legs', tagline: 'Build leg strength confidently during ovulation.', description: 'Heavy compound lower body for your highest energy days.', phase: 'ovulation', type: 'strength', durationMin: 50, exercises: ['Jump Rope', 'Deadlift', 'Leg Press', 'Squats', 'Seated Calf Raises'] },
  { id: 'o4', name: 'Maximum Strength Upper', tagline: 'Push past limits with heavy upper body movements.', description: 'High-intensity upper body to challenge limits and grow muscle.', phase: 'ovulation', type: 'strength', durationMin: 50, exercises: ['Jumping Jacks', 'Bent Over Row', 'Lat Pulldown', 'Hammer Curl', 'Lateral Raises'] },
  { id: 'o5', name: 'HIIT Fusion', tagline: 'Fast-paced intervals matching your peak ovulation energy.', description: 'High-intensity athletic intervals with steady recovery.', phase: 'ovulation', type: 'mixed', durationMin: 40, exercises: ['Jump Rope', 'Squats', 'Electric Bicycle', 'Treadmill Run', 'Butterfly Stretch'] },
  { id: 'o6', name: 'Total Body Challenge', tagline: 'Test your peak stamina and conditioning in ovulation.', description: 'Heavy full-body strength with sustained cardiovascular efforts.', phase: 'ovulation', type: 'mixed', durationMin: 45, exercises: ['Hip Rotation', 'Deadlift', 'Cable Row', 'Elliptical Trainer', 'Plank'] },
  { id: 'o7', name: 'Peak Performance', tagline: 'Train fearlessly at your ovulation peak.', description: 'Push limits across all muscle groups in this peak session.', phase: 'ovulation', type: 'mixed', durationMin: 45, exercises: ['Jumping Jacks', 'Squats', 'Lat Pulldown', 'Treadmill Run', 'Downward Dog'] },
  // Luteal
  { id: 'l1', name: 'Calming Yoga', tagline: 'Soothe luteal PMS and lower your heart rate.', description: 'Soothing yoga flow to combat pre-menstrual anxiety.', phase: 'luteal', type: 'yoga', durationMin: 35, exercises: ['Cat Cow', 'Child Pose', 'Butterfly Stretch', 'Downward Dog', 'Hip Rotation'] },
  { id: 'l2', name: 'Yin Stretch', tagline: 'Deep relaxation releasing tension before your period.', description: 'Long, relaxed holds opening connective tissues.', phase: 'luteal', type: 'yoga', durationMin: 35, exercises: ['Butterfly Stretch', 'Child Pose', 'Malasana', 'Hip Rotation', 'Cat Cow'] },
  { id: 'l3', name: 'Moderate Lower Body', tagline: 'Steady, sustainable lower body for luteal phase.', description: 'Consistent, moderate-intensity workout — no cortisol spikes.', phase: 'luteal', type: 'strength', durationMin: 45, exercises: ['Hip Rotation', 'Squats', 'Glute Bridge', 'Lunges', 'Leg Extension'] },
  { id: 'l4', name: 'Steady Resistance', tagline: 'Controlled resistance safely keeping strength in luteal.', description: 'Machine-based workout providing stimulus without CNS stress.', phase: 'luteal', type: 'strength', durationMin: 45, exercises: ['Cat Cow', 'Cable Row', 'Lat Pulldown', 'Face Pulls', 'Seated Calf Raises'] },
  { id: 'l5', name: 'Slow Burn', tagline: 'Low-impact training prioritizing glute activation.', description: 'Pure slow-burn cardiovascular session with gentle glute work.', phase: 'luteal', type: 'mixed', durationMin: 35, exercises: ['Hip Rotation', 'Glute Bridge', 'Bird Dog', 'Incline Treadmill Walk', 'Cat Cow'] },
  { id: 'l6', name: 'Mindful Movement', tagline: 'Deep focus movements tuning into your body.', description: 'Slow-movement strength combined with deep stretching.', phase: 'luteal', type: 'mixed', durationMin: 40, exercises: ['Butterfly Stretch', 'Squats', 'Plank', 'Elliptical Trainer', 'Downward Dog'] },
  { id: 'l7', name: 'Balanced Recovery', tagline: 'Supportive session promoting recovery before your period.', description: 'Ensures you stay active without making fatigue worse.', phase: 'luteal', type: 'mixed', durationMin: 40, exercises: ['Cat Cow', 'Lunges', 'Electric Bicycle', 'Incline Treadmill Walk', 'Child Pose'] },
  // Unknown
  { id: 'u1', name: 'Gentle Yoga Flow', tagline: 'A yoga flow that feels good at any cycle phase.', description: 'Fail-safe yoga routine — productive movement with deep rest.', phase: 'unknown', type: 'yoga', durationMin: 35, exercises: ['Cat Cow', 'Downward Dog', 'Child Pose', 'Bhujangasana', 'Butterfly Stretch'] },
  { id: 'u2', name: 'Grounding Stretch', tagline: 'Find your calm center balancing any cycle phase.', description: 'Comprehensive stretching to ground yourself physically and mentally.', phase: 'unknown', type: 'yoga', durationMin: 35, exercises: ['Malasana', 'Hip Rotation', 'Butterfly Stretch', 'Cat Cow', 'Child Pose'] },
  { id: 'u3', name: 'General Strength Legs', tagline: 'Reliable lower-body baseline for any phase.', description: 'Safe, foundational exercises that always work well.', phase: 'unknown', type: 'strength', durationMin: 45, exercises: ['Jumping Jacks', 'Squats', 'Glute Bridge', 'Leg Press', 'Seated Calf Raises'] },
  { id: 'u4', name: 'Body Balance Back', tagline: 'Upper body routine designed for any cycle phase.', description: 'Pulling movements and back stability for symmetrical strength.', phase: 'unknown', type: 'strength', durationMin: 45, exercises: ['Hip Rotation', 'Bent Over Row', 'Cable Row', 'Lat Pulldown', 'Face Pulls'] },
  { id: 'u5', name: 'Adaptive Movement', tagline: 'Flexible routine harmonizing with however your cycle feels.', description: 'A moving meditation — you decide the intensity.', phase: 'unknown', type: 'mixed', durationMin: 35, exercises: ['Cat Cow', 'Squats', 'Bird Dog', 'Incline Treadmill Walk', 'Glute Bridge'] },
  { id: 'u6', name: 'Core & Stretch', tagline: 'Strengthen your core through any cycle phase.', description: 'Core engagement alternating with passive stretching.', phase: 'unknown', type: 'mixed', durationMin: 35, exercises: ['Hip Rotation', 'Electric Bicycle', 'Leg Raises', 'Incline Treadmill Walk', 'Butterfly Stretch'] },
  { id: 'u7', name: 'Easy Full Body', tagline: 'A circuit hitting every muscle safely at any time.', description: 'Comprehensive, easy-going full body circuit touching all patterns.', phase: 'unknown', type: 'mixed', durationMin: 35, exercises: ['Jumping Jacks', 'Squats', 'Face Pulls', 'Elliptical Trainer', 'Child Pose'] },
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

// ── Type Icon ────────────────────────────────────────────────────────────
const TypeIcon = ({ type, color, size = 14 }: { type: string; color: string; size?: number }) => {
  switch (type) {
    case 'yoga': return <Activity color={color} size={size} strokeWidth={2.5} />;
    case 'strength': return <Dumbbell color={color} size={size} strokeWidth={2.5} />;
    case 'mixed': return <Flame color={color} size={size} strokeWidth={2.5} />;
    default: return <Activity color={color} size={size} strokeWidth={2.5} />;
  }
};
const typeColor: Record<string, string> = { yoga: '#5C6BC0', strength: '#E53935', mixed: '#FF9800' };
const phaseColor: Record<string, string> = {
  menstrual: Colors.menstrual, follicular: Colors.follicular,
  ovulation: Colors.ovulation, luteal: Colors.luteal, unknown: Colors.primary,
};

// ── Goal Card ─────────────────────────────────────────────────────────────
function GoalCard({ label, done, goal, unit, icon }: { label: string; done: number; goal: number; unit: string; icon: React.ReactNode }) {
  const pct = goal > 0 ? Math.min(done / goal, 1) : 0;
  return (
    <View style={gc.card}>
      <View style={gc.iconWrap}>{icon}</View>
      <Text style={gc.done}>{Math.round(done)}</Text>
      <Text style={gc.unit}>{unit}</Text>
      <View style={gc.barTrack}>
        <View style={[gc.barFill, { width: `${Math.round(pct * 100)}%` as any }]} />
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
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  iconWrap: { marginBottom: 6, opacity: 0.8 },
  done: { ...Typography.title1, color: Colors.textPrimary },
  unit: { ...Typography.caption1, color: Colors.textTertiary },
  barTrack: { width: '90%', height: 5, borderRadius: 3, backgroundColor: Colors.divider, marginVertical: 6, overflow: 'hidden' },
  barFill: { height: 5, borderRadius: 3, backgroundColor: Colors.primary },
  goal: { ...Typography.caption1, color: Colors.textTertiary },
  label: { ...Typography.caption1, color: Colors.textSecondary, fontWeight: '600', marginTop: 4 },
});

// ── Routine Card (Explore section) ────────────────────────────────────────
function RoutineCard({ routine, isRecommended, onPress }: { routine: ExploreRoutine; isRecommended: boolean; onPress: () => void }) {
  const hash = routine.id.charCodeAt(0) + routine.id.charCodeAt(1);
  const imgs = ['routine_9', 'routine_10', 'routine_11', 'routine_12', 'routine_13', 'routine_14', 'routine_15'];
  const imgKey = imgs[hash % imgs.length];
  const imgSrc = ImageMap[imgKey];

  return (
    <TouchableOpacity style={rc.card} onPress={onPress} activeOpacity={0.85}>
      <Image source={imgSrc} style={rc.image} resizeMode="cover" />
      <View style={rc.content}>
        <Text style={rc.name} numberOfLines={2}>{routine.name}</Text>
        <Text style={rc.tagline} numberOfLines={3}>{routine.tagline}</Text>
        <View style={rc.footer}>
          <View style={rc.timeTag}>
            <Clock color="#8A5A5E" size={10} strokeWidth={3} />
            <Text style={rc.timeText}>{routine.durationMin} min</Text>
          </View>
          {isRecommended && (
            <View style={rc.recTag}>
              <Star color="#D4516A" size={10} fill="#D4516A" />
              <Text style={rc.recText}>Recommended</Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const rc = StyleSheet.create({
  card: {
    backgroundColor: Colors.cardBackground, // White (systemBackground)
    borderRadius: 20,
    marginBottom: Spacing.lg,
    flexDirection: 'row',
    height: 140, // Match iOS layout height
    overflow: 'hidden',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 10, elevation: 3,
  },
  image: {
    width: 120,
    height: 120,
    marginLeft: 10,
    marginTop: 10,
    marginBottom: 10,
    borderRadius: 20, // iOS rounded corner
    backgroundColor: Colors.divider,
  },
  content: {
    flex: 1,
    paddingLeft: 8,
    paddingRight: 8,
    paddingTop: 16,
    paddingBottom: 12,
  },
  name: {
    ...Typography.body, // System 15pt
    color: Colors.textPrimary,
    fontWeight: '500',
    marginBottom: 4,
  },
  tagline: {
    ...Typography.caption1, // System 12pt
    color: Colors.textSecondary,
    marginBottom: 'auto',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  timeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5EDED',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    height: 20,
  },
  timeIcon: {
    fontSize: 10,
    marginRight: 4,
    color: '#8A5A5E',
  },
  timeText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#8A5A5E',
  },
  recTag: {
    backgroundColor: '#FDEEF1',
    borderWidth: 0.8,
    borderColor: '#F2C0CB',
    paddingHorizontal: 8,
    borderRadius: 9,
    height: 20,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  recText: {
    fontSize: 10,
    fontWeight: '500',
    color: '#D4516A',
  },
});

// ── Routine Detail Modal ──────────────────────────────────────────────────
function RoutineDetailModal({ routine, onClose, onStart }: {
  routine: ExploreRoutine | null;
  onClose: () => void;
  onStart: (exercises: PlayerExercise[]) => void;
}) {
  if (!routine) return null;
  return (
    <Modal visible={!!routine} animationType="slide" presentationStyle="pageSheet">
      <SafeAreaView style={rd.root}>
        <View style={rd.header}>
          <TouchableOpacity onPress={onClose} style={rd.closeBtn}>
            <X color={Colors.textSecondary} size={20} />
            <Text style={rd.close}>Close</Text>
          </TouchableOpacity>
          <View style={[rd.typePill, { backgroundColor: typeColor[routine.type] + '20' }]}>
            <TypeIcon type={routine.type} color={typeColor[routine.type]} size={12} />
            <Text style={[rd.typeText, { color: typeColor[routine.type] }]}>{routine.type}</Text>
          </View>
        </View>
        <ScrollView contentContainerStyle={rd.content}>
          <Text style={rd.name}>{routine.name}</Text>
          <View style={rd.metaRow}>
            <Clock color={Colors.textSecondary} size={14} />
            <Text style={rd.meta}>{routine.durationMin} min · {routine.exercises.length} exercises</Text>
          </View>
          <Text style={rd.desc}>{routine.description}</Text>
          <Text style={rd.sectionTitle}>Exercises</Text>
          {routine.exercises.map((exName, i) => {
            const ex = getExercise(exName);
            const gifKey = ex?.gifUrl ? ex.gifUrl.replace('.gif', '') : null;
            const staticKey = ex?.image ? ex.image.replace(/ /g, '_') : null;
            const gifSrc = gifKey && ImageMap[gifKey] ? ImageMap[gifKey] : null;
            const staticSrc = staticKey && ImageMap[staticKey] ? ImageMap[staticKey] : null;
            const imgSrc = gifSrc ?? staticSrc;
            return (
              <View key={i} style={rd.exRow}>
                {imgSrc ? (
                  gifSrc ? (
                    <GifImage source={imgSrc} style={rd.exImage} resizeMode="contain" />
                  ) : (
                    <Image source={imgSrc} style={rd.exImage} resizeMode="contain" />
                  )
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
          <TouchableOpacity
            style={rd.startBtn}
            onPress={() => {
              const players: PlayerExercise[] = routine.exercises.map(name => {
                const info = getExercise(name);
                const isCardio = info?.muscleGroup === 'cardio';
                return isCardio
                  ? { name, sets: 1, reps: 0, durationSeconds: 30 }
                  : { name, sets: 3, reps: 12 };
              });
              onClose();
              onStart(players);
            }}>
            <Text style={rd.startBtnText}>Start Workout</Text>
            <Play color={Colors.white} size={18} fill={Colors.white} style={{ marginLeft: 8 }} />
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const rd = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.white },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: Spacing.lg, borderBottomWidth: 1, borderBottomColor: Colors.divider },
  closeBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  close: { ...Typography.body, color: Colors.textSecondary },
  typePill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  typeText: { ...Typography.caption1, fontWeight: '700', textTransform: 'capitalize' },
  content: { padding: Spacing.xl, paddingBottom: 60 },
  name: { ...Typography.title2, color: Colors.textPrimary, marginBottom: 8 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: Spacing.md },
  meta: { ...Typography.callout, color: Colors.textSecondary, fontWeight: '600' },
  desc: { ...Typography.body, color: Colors.textSecondary, lineHeight: 22, marginBottom: Spacing.xl },
  sectionTitle: { ...Typography.title3, color: Colors.textPrimary, marginBottom: Spacing.md },
  exRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: Spacing.md, borderBottomWidth: 1, borderBottomColor: Colors.divider },
  exImage: { width: 60, height: 60, borderRadius: 8, marginRight: Spacing.md, backgroundColor: Colors.primaryLight },
  exNum: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md, marginTop: 4 },
  exNumText: { color: Colors.white, fontWeight: '700', fontSize: 16 },
  exInfo: { flex: 1, paddingTop: 4 },
  exName: { ...Typography.callout, color: Colors.textPrimary, fontWeight: '600', marginBottom: 4 },
  exDesc: { ...Typography.caption1, color: Colors.textSecondary, lineHeight: 16 },
  startBtn: { flexDirection: 'row', backgroundColor: Colors.primary, marginHorizontal: Spacing.xl, marginTop: Spacing.xl, padding: 16, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  startBtnText: { ...Typography.title3, color: Colors.white, fontWeight: '600' },
});

// ── My Routines section ───────────────────────────────────────────────────
function MyRoutineCard({ routine, onStart, onEdit, onDelete }: {
  routine: UserRoutine;
  onStart: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const hash = routine.id.charCodeAt(0) + routine.id.charCodeAt(1);
  const imgs = ['routine_91', 'routine_101', 'routine_111', 'routine_121', 'routine_131', 'routine_141', 'routine_151'];
  const imgKey = imgs[hash % imgs.length];
  const imgSrc = ImageMap[imgKey] || ImageMap['routine_91'];

  const estSec = routine.exercises.reduce((acc, ex) => acc + (ex.durationSeconds ? ex.durationSeconds : (ex.sets * ex.reps * 4)), 0);
  const durationMin = Math.max(1, Math.round(estSec / 60));

  return (
    <TouchableOpacity style={mr.card} activeOpacity={0.85} onPress={onEdit}>
      <Image source={imgSrc} style={mr.image} resizeMode="cover" />
      <View style={mr.content}>
        <Text style={mr.name} numberOfLines={1}>{routine.name}</Text>
        <View style={mr.timeTag}>
          <Clock color="#8A5A5E" size={10} strokeWidth={3} />
          <Text style={mr.timeText}>{durationMin} min</Text>
        </View>
        <View style={mr.actions}>
          <TouchableOpacity style={mr.startBtn} onPress={onStart}>
            <Play color={Colors.white} size={14} fill={Colors.white} style={{ marginRight: 4 }} />
            <Text style={mr.startTxt}>Start</Text>
          </TouchableOpacity>
          <TouchableOpacity style={mr.iconBtn} onPress={onEdit}>
            <Edit2 color={Colors.textSecondary} size={16} />
          </TouchableOpacity>
          <TouchableOpacity style={mr.iconBtn} onPress={onDelete}>
            <Trash2 color={Colors.textSecondary} size={16} />
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const mr = StyleSheet.create({
  card: {
    backgroundColor: Colors.white, borderRadius: 20, width: 170,
    marginRight: Spacing.md, overflow: 'hidden',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2,
    borderWidth: 1, borderColor: Colors.divider,
  },
  image: {
    width: 162, height: 85, marginLeft: 4, marginTop: 4, borderRadius: 16,
    backgroundColor: Colors.divider,
  },
  content: {
    paddingHorizontal: 12, paddingTop: 6, paddingBottom: 12,
  },
  name: {
    ...Typography.body, fontSize: 16, color: Colors.textPrimary,
    fontWeight: '600', marginBottom: 4,
  },
  timeTag: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#F5EDED',
    paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, alignSelf: 'flex-start',
    gap: 4, height: 20, marginBottom: 8,
  },
  timeText: {
    fontSize: 11, fontWeight: '500', color: '#8A5A5E',
  },
  actions: {
    flexDirection: 'row', gap: 6, alignItems: 'center',
  },
  startBtn: {
    flex: 1, flexDirection: 'row', backgroundColor: Colors.primary, borderRadius: 10,
    paddingVertical: 6, alignItems: 'center', justifyContent: 'center',
  },
  startTxt: {
    ...Typography.caption1, color: Colors.white, fontWeight: '700',
  },
  iconBtn: {
    backgroundColor: Colors.primaryLight, borderRadius: 10,
    paddingHorizontal: 8, paddingVertical: 6, alignItems: 'center', justifyContent: 'center',
  },
});



// ── Main Screen ───────────────────────────────────────────────────────────
export default function WorkoutScreen() {
  const navigation = useNavigation<any>();
  const [phase, setPhase] = useState('unknown');
  const [routines, setRoutines] = useState<ExploreRoutine[]>([]);
  const [myRoutines, setMyRoutines] = useState<UserRoutine[]>([]);
  const [goalMin, setGoalMin] = useState(20);
  const [goalCal, setGoalCal] = useState(300);
  const [goalSteps, setGoalSteps] = useState(8000);
  const [doneMin, setDoneMin] = useState(0);
  const [doneCal, setDoneCal] = useState(0);
  const [doneSteps, setDoneSteps] = useState(0);
  const [selectedRoutine, setSelectedRoutine] = useState<ExploreRoutine | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [playerVisible, setPlayerVisible] = useState(false);
  const [playerExercises, setPlayerExercises] = useState<PlayerExercise[]>([]);
  const [playerRoutineName, setPlayerRoutineName] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<UserRoutine | null>(null);

  const loadData = useCallback(async () => {
    try {
      const phaseInfo = await getCurrentCyclePhase();
      const currentPhase = phaseInfo?.phase ?? 'unknown';
      setPhase(currentPhase);
      setRoutines(getRoutinesForPhase(currentPhase));
      const user = await getUser();
      if (user) {
        const goals = generateGoals(user as any);
        const wg = goals.workout;
        setGoalMin(Math.round(wg.startingMinutesPerDay / 5) * 5);
        setGoalCal(Math.round(wg.caloriesBurnedPerDay / 10) * 10);
        setGoalSteps(Math.round(wg.startingStepsPerDay / 100) * 100);
      }
      await syncTodayHealthData().catch(() => { });
      const ctx = await getOrCreateTodayContext();
      setDoneSteps(ctx.steps ?? 0);
      setDoneCal(ctx.caloriesBurned ?? 0);
      const saved = await getUserRoutines();
      setMyRoutines(saved);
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

  const launchPlayer = useCallback((name: string, exs: PlayerExercise[]) => {
    setPlayerRoutineName(name);
    setPlayerExercises(exs);
    setPlayerVisible(true);
  }, []);

  const handleDeleteMyRoutine = useCallback((id: string, name: string) => {
    Alert.alert('Delete Routine', `Remove "${name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          await deleteUserRoutine(id);
          setMyRoutines(prev => prev.filter(r => r.id !== id));
        }
      },
    ]);
  }, []);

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

        {/* iOS-matched scrollable top header: Calendar circle + large Workout title */}
        <View style={styles.topActionRow}>
          <TouchableOpacity
            style={styles.topCircleBtn}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('WorkoutCalendar')}>
            <CalendarDays size={20} color={Colors.textPrimary} />
          </TouchableOpacity>
        </View>
        <Text style={styles.largeTitle}>Workout</Text>

        <View style={styles.goalRow}>
          <GoalCard label="Activity" done={doneMin} goal={goalMin} unit="min" icon={<Timer color={Colors.primary} size={22} />} />
          <GoalCard label="Burn" done={doneCal} goal={goalCal} unit="kcal" icon={<Flame color="#FF9800" size={22} />} />
          <GoalCard label="Movement" done={doneSteps} goal={goalSteps} unit="steps" icon={<Footprints color="#4CAF50" size={22} />} />
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>My Routines</Text>
          <TouchableOpacity
            style={styles.createBtn}
            onPress={() => { setEditingRoutine(null); setShowCreate(true); }}>
            <Text style={styles.createBtnText}>+ Create</Text>
          </TouchableOpacity>
        </View>
        {myRoutines.length === 0 ? (
          <TouchableOpacity
            style={styles.emptyMyRoutines}
            onPress={() => { setEditingRoutine(null); setShowCreate(true); }}>
            <View style={styles.emptyIconWrap}>
              {/* <Dumbbell color={Colors.primary} size={28} /> */}
              <Text style={{ color: '#fe7a96', fontSize: 28 }}>+</Text>
            </View>
            <Text style={styles.emptyText}>Create your first routine</Text>
          </TouchableOpacity>
        ) : (
          <FlatList
            horizontal
            data={myRoutines}
            keyExtractor={r => r.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: Spacing.md }}
            renderItem={({ item }) => (
              <MyRoutineCard
                routine={item}
                onStart={() => launchPlayer(
                  item.name,
                  item.exercises.map(e => ({ name: e.exerciseName, sets: e.sets, reps: e.reps, durationSeconds: e.durationSeconds }))
                )}
                onEdit={() => { setEditingRoutine(item); setShowCreate(true); }}
                onDelete={() => handleDeleteMyRoutine(item.id, item.name)}
              />
            )}
          />
        )}

        {/* Section 2: Phase-filtered explore routines */}
        <View style={[styles.sectionHeader, { marginTop: Spacing.sm }]}>
          <Text style={styles.sectionTitle}>Routines You Could Try</Text>
          {phase !== 'unknown' && (
            <View style={[styles.phasePill, { backgroundColor: phaseColor[phase] + '40' }]}>
              <Text style={[styles.phaseText, { color: phaseColor[phase] === Colors.ovulation ? '#8a7c00' : phaseColor[phase] }]}>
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

      <RoutineDetailModal
        routine={selectedRoutine}
        onClose={() => setSelectedRoutine(null)}
        onStart={(exs) => launchPlayer(selectedRoutine!.name, exs)}
      />

      <WorkoutPlayerScreen
        visible={playerVisible}
        routineName={playerRoutineName}
        exercises={playerExercises}
        onClose={() => setPlayerVisible(false)}
        onFinish={() => loadData()}
      />

      <CreateRoutineScreen
        visible={showCreate}
        editRoutine={editingRoutine}
        onClose={() => setShowCreate(false)}
        onSaved={() => loadData()}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.primaryLight },
  scroll: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, paddingBottom: 120 },
  topActionRow: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 4 },
  topCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  largeTitle: {
    fontSize: 32,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
    letterSpacing: -0.5,
  },
  goalRow: { flexDirection: 'row', marginBottom: Spacing.xl },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.md },
  sectionTitle: { ...Typography.title3, color: Colors.textPrimary },
  phasePill: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  phaseText: { ...Typography.caption1, fontWeight: '700' },
  createBtn: { backgroundColor: Colors.primary, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 6 },
  createBtnText: { ...Typography.caption1, color: Colors.white, fontWeight: '700' },
  emptyMyRoutines: {
    backgroundColor: Colors.white, borderRadius: 16,
    padding: Spacing.xl, alignItems: 'center', marginBottom: Spacing.lg,
    borderWidth: 1, borderColor: Colors.divider,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2,
    width: 170
  },
  emptyIconWrap: { width: 56, height: 56, borderRadius: 28, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.md },
  emptyText: { ...Typography.callout, color: Colors.textSecondary, textAlign: 'center' },
});
