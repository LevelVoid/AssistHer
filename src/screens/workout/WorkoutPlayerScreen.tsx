/**
 * WorkoutPlayerScreen — full port of WorkoutPlayerViewController.swift.
 *
 * Features:
 *   - Countdown timer per set (strength: reps × pace, cardio: fixed duration)
 *   - Set tracking: Set X of Y display
 *   - Next / Previous exercise buttons
 *   - Pause / Resume
 *   - Per-exercise segmented progress bar
 *   - Rest countdown between sets (15 s default)
 *   - Exercise image + instructions
 *   - End Workout → save CompletedWorkout
 */

import React, {useState, useEffect, useRef, useCallback} from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, Alert, Image, Modal, Platform, StatusBar,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import { X, Turtle, Footprints, Rabbit, Play, Pause, ChevronLeft, ChevronRight, Dumbbell } from 'lucide-react-native';
import {Colors, Typography, Spacing} from '../../theme';
import {getExercise} from '../../models/stores/ExerciseDataStore';
import {ImageMap} from '../../assets/images/ImageMap';
import GifImage from '../../components/GifImage';
import {saveCompletedWorkout, estimateCalories} from '../../models/stores/UserRoutineStore';
import {getOrCreateTodayContext} from '../../models/stores/DailyContextStore';

// ── Types ─────────────────────────────────────────────────────────────────

export interface PlayerExercise {
  name: string;
  sets: number;       // default 3 for strength, 1 for cardio
  reps: number;       // 0 = time-based
  durationSeconds?: number;
}

export interface WorkoutPlayerProps {
  visible: boolean;
  routineName: string;
  exercises: PlayerExercise[];
  onClose: () => void;
  onFinish?: (durationSeconds: number) => void;
}

type Pace = 'low' | 'medium' | 'high';
const PACE_SECS: Record<Pace, number> = {low: 4, medium: 3, high: 2};
const REST_SECONDS = 15;

// ── Segmented progress bar ────────────────────────────────────────────────
function ProgressBar({total, current, completedSets, totalSetsPerEx}: {
  total: number; current: number; completedSets: number[]; totalSetsPerEx: number[];
}) {
  return (
    <View style={pb.row}>
      {Array.from({length: total}).map((_, i) => {
        const totalSets = totalSetsPerEx[i] ?? 1;
        const done = completedSets[i] ?? 0;
        const pct = done / totalSets;
        return (
          <View key={i} style={[pb.seg, i === current && pb.segActive]}>
            <View style={[pb.fill, {width: `${Math.round(pct * 100)}%` as any}]} />
          </View>
        );
      })}
    </View>
  );
}
const pb = StyleSheet.create({
  row: {flexDirection: 'row', gap: 6, marginBottom: Spacing.lg},
  seg: {flex: 1, height: 6, backgroundColor: Colors.divider, borderRadius: 3, overflow: 'hidden'},
  segActive: {borderColor: Colors.primary, borderWidth: 1.5, borderRadius: 3},
  fill: {height: '100%', backgroundColor: Colors.primary, borderRadius: 3},
});

// ── Rest Timer overlay ────────────────────────────────────────────────────
function RestOverlay({seconds, onDone}: {seconds: number; onDone: () => void}) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (left <= 0) { onDone(); return; }
    const t = setTimeout(() => setLeft(l => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left, onDone]);
  return (
    <View style={ro.root}>
      <Text style={ro.label}>Rest</Text>
      <Text style={ro.time}>{left}s</Text>
      <TouchableOpacity style={ro.skip} onPress={onDone}>
        <Text style={ro.skipText}>Skip Rest →</Text>
      </TouchableOpacity>
    </View>
  );
}
const ro = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.82)',
    alignItems: 'center', justifyContent: 'center', zIndex: 99,
  },
  label: {...Typography.title3, color: '#aaa', marginBottom: 8},
  time: {fontSize: 74, fontWeight: '800', color: Colors.white, marginBottom: Spacing.xl},
  skip: {backgroundColor: Colors.primary, borderRadius: 14, paddingHorizontal: 24, paddingVertical: 10},
  skipText: {...Typography.callout, color: Colors.white, fontWeight: '700'},
  endBtn: {flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.divider, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, gap: 4},
  endText: {...Typography.body, fontWeight: '600', color: Colors.textSecondary},
});

// ── Main Component ────────────────────────────────────────────────────────
export default function WorkoutPlayerScreen({
  visible, routineName, exercises, onClose, onFinish,
}: WorkoutPlayerProps) {
  const [exIdx,       setExIdx]       = useState(0);
  const [setIdx,      setSetIdx]      = useState(0);
  const [timeLeft,    setTimeLeft]    = useState(0);
  const [isPaused,    setIsPaused]    = useState(false);
  const [showRest,    setShowRest]    = useState(false);
  const [pace,        setPace]        = useState<Pace>('medium');
  // completedSets[exIdx] = count of completed sets for that exercise
  const [completedSets, setCompletedSets] = useState<number[]>([]);
  const startTime = useRef(Date.now());
  const timerRef  = useRef<ReturnType<typeof setInterval> | null>(null);

  // Derived
  const ex = exercises[exIdx] ?? exercises[0];
  const exData = ex ? getExercise(ex.name) : null;
  const isCardio = (ex?.reps === 0) || (!!ex?.durationSeconds);
  const totalSets = ex?.sets ?? (isCardio ? 1 : 3);
  const totalSetsPerEx = exercises.map(e => e.sets ?? (e.reps === 0 ? 1 : 3));

  const initialTimer = useCallback(() => {
    if (isCardio) return ex?.durationSeconds ?? 30;
    return (ex?.reps ?? 10) * PACE_SECS[pace];
  }, [isCardio, ex, pace]);

  // Reset when exercise or set changes
  useEffect(() => {
    if (!visible) return;
    const t = initialTimer();
    setTimeLeft(t);
    setIsPaused(false);
  }, [exIdx, setIdx, pace, visible, initialTimer]);

  // Init on open
  useEffect(() => {
    if (visible) {
      setExIdx(0); setSetIdx(0); setIsPaused(false); setShowRest(false);
      setCompletedSets(exercises.map(() => 0));
      startTime.current = Date.now();
    } else {
      timerRef.current && clearInterval(timerRef.current);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const hasTimeLeft = timeLeft > 0;
  // Countdown timer
  useEffect(() => {
    timerRef.current && clearInterval(timerRef.current);
    if (!visible || isPaused || showRest || !hasTimeLeft) return;
    timerRef.current = setInterval(() => {
      setTimeLeft(t => {
        if (t <= 1) { clearInterval(timerRef.current!); handleTimerDone(); return 0; }
        return t - 1;
      });
    }, 1000);
    return () => { timerRef.current && clearInterval(timerRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, isPaused, showRest, exIdx, setIdx, hasTimeLeft]);

  const markSetComplete = useCallback(() => {
    setCompletedSets(prev => {
      const updated = [...prev];
      updated[exIdx] = (updated[exIdx] ?? 0) + 1;
      return updated;
    });
  }, [exIdx]);

  const handleTimerDone = useCallback(() => {
    markSetComplete();
    // Last set of last exercise → finish
    if (setIdx >= totalSets - 1 && exIdx >= exercises.length - 1) {
      finishWorkout();
      return;
    }
    // Last set of current exercise → go to next exercise
    if (setIdx >= totalSets - 1) {
      advanceExercise();
      return;
    }
    // More sets — show rest
    setShowRest(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setIdx, totalSets, exIdx, exercises.length]);

  const handleRestDone = useCallback(() => {
    setShowRest(false);
    setSetIdx(s => s + 1);
  }, []);

  const advanceExercise = useCallback(() => {
    if (exIdx < exercises.length - 1) {
      setExIdx(i => i + 1);
      setSetIdx(0);
    } else {
      finishWorkout();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exIdx, exercises.length]);

  const goBack = useCallback(() => {
    timerRef.current && clearInterval(timerRef.current);
    if (setIdx > 0) {
      setSetIdx(s => s - 1);
    } else if (exIdx > 0) {
      setExIdx(i => i - 1);
      setSetIdx(0);
    }
  }, [setIdx, exIdx]);

  const skipSet = useCallback(() => {
    timerRef.current && clearInterval(timerRef.current);
    if (setIdx >= totalSets - 1) {
      advanceExercise();
    } else {
      setShowRest(true);
      setSetIdx(s => s + 1);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setIdx, totalSets]);

  const finishWorkout = useCallback(async () => {
    timerRef.current && clearInterval(timerRef.current);
    const elapsed = Math.round((Date.now() - startTime.current) / 1000);
    try {
      // Bump DailyContext minutes
      const ctx = await getOrCreateTodayContext();
      // Save to completed workouts
      await saveCompletedWorkout({
        routineName,
        date: Date.now(),
        durationSeconds: elapsed,
        exercisesDone: exIdx + 1,
        totalExercises: exercises.length,
        caloriesEstimate: estimateCalories(elapsed),
      });
    } catch {}
    onFinish?.(elapsed);
    onClose();
    Alert.alert(
      '🎉 Workout Complete!',
      `${routineName} done in ${Math.round(elapsed / 60)} min. Great work!`,
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exIdx, exercises.length, routineName]);

  const confirmEnd = () => {
    Alert.alert('End Workout?', 'Your progress will be saved.', [
      {text: 'Cancel', style: 'cancel'},
      {text: 'End Workout', style: 'destructive', onPress: finishWorkout},
    ]);
  };

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m > 0 ? `${m}:` : ''}${String(sec).padStart(2, '0')}`;
  };

  // Use GIF as primary (animated), fall back to static PNG
  const gifKey = exData?.gifUrl ? exData.gifUrl.replace('.gif', '') : null;
  const staticKey = exData?.image ? exData.image.replace(/ /g, '_') : null;
  const gifSrc = gifKey && ImageMap[gifKey] ? ImageMap[gifKey] : null;
  const staticSrc = staticKey && ImageMap[staticKey] ? ImageMap[staticKey] : null;
  const imgSrc = gifSrc ?? staticSrc;

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent>
      <SafeAreaView style={[s.root, {paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0}]} edges={['top']}>
        {/* Header */}
        <View style={s.header}>
          <TouchableOpacity onPress={confirmEnd} style={ro.endBtn}>
            <X color={Colors.textSecondary} size={18} />
            <Text style={ro.endText}>End</Text>
          </TouchableOpacity>
          <Text style={s.routineTitle} numberOfLines={1}>{routineName}</Text>
          <View style={{width: 60}} />
        </View>

        {/* Segmented progress bar */}
        <View style={s.progressWrap}>
          <ProgressBar
            total={exercises.length}
            current={exIdx}
            completedSets={completedSets}
            totalSetsPerEx={totalSetsPerEx}
          />
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
          {/* Exercise GIF / image */}
          <View style={s.exImageCard}>
            {imgSrc ? (
              gifSrc ? (
                <GifImage source={imgSrc} style={s.exImage} resizeMode="contain" />
              ) : (
                <Image source={imgSrc} style={s.exImage} resizeMode="contain" />
              )
            ) : (
              <View style={[s.exImage, s.exImagePlaceholder]}>
                <Dumbbell color={Colors.textTertiary} size={64} />
              </View>
            )}
          </View>

          {/* Exercise name + position */}
          <Text style={s.exName}>{ex?.name}</Text>
          <Text style={s.exPosition}>
            Exercise {exIdx + 1} of {exercises.length}
          </Text>

          {/* Set / Reps info */}
          <View style={s.statsRow}>
            {!isCardio && (
              <View style={s.statBox}>
                <Text style={s.statVal}>Set {setIdx + 1}</Text>
                <Text style={s.statLabel}>of {totalSets}</Text>
              </View>
            )}
            <View style={s.statBox}>
              <Text style={s.statVal}>
                {isCardio ? formatTime(ex?.durationSeconds ?? 30) : ex?.reps ?? 10}
              </Text>
              <Text style={s.statLabel}>{isCardio ? 'Duration' : 'Reps'}</Text>
            </View>
          </View>

          {/* Countdown timer */}
          <View style={s.timerBox}>
            <Text style={s.timerText}>{formatTime(timeLeft)}</Text>
            <Text style={s.timerLabel}>remaining</Text>
          </View>

          {/* Pace selector (strength only) */}
          {!isCardio && (
            <View style={s.paceRow}>
              {(['low', 'medium', 'high'] as Pace[]).map(p => (
                <TouchableOpacity
                  key={p}
                  style={[s.paceBtn, pace === p && s.paceBtnActive]}
                  onPress={() => setPace(p)}>
                  <View style={{flexDirection: 'row', alignItems: 'center', gap: 4}}>
                    {p === 'low' && <Turtle color={pace === p ? Colors.white : Colors.textSecondary} size={16} />}
                    {p === 'medium' && <Footprints color={pace === p ? Colors.white : Colors.textSecondary} size={16} />}
                    {p === 'high' && <Rabbit color={pace === p ? Colors.white : Colors.textSecondary} size={16} />}
                    <Text style={[s.paceTxt, pace === p && s.paceTxtActive]}>
                      {p === 'low' ? 'Low' : p === 'medium' ? 'Med' : 'High'}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Instructions */}
          {exData?.instructions && (
            <Text style={s.instructions} numberOfLines={3}>{exData.instructions}</Text>
          )}
        </ScrollView>

        {/* Controls */}
        <View style={s.controls}>
          <TouchableOpacity
            style={[s.ctrlBtn, exIdx === 0 && setIdx === 0 && s.ctrlBtnDisabled]}
            onPress={goBack}
            disabled={exIdx === 0 && setIdx === 0}>
            <ChevronLeft color={exIdx === 0 && setIdx === 0 ? Colors.divider : Colors.textSecondary} size={24} />
            <Text style={s.ctrlIcon}>Prev</Text>
          </TouchableOpacity>

          <TouchableOpacity style={s.pauseBtn} onPress={() => setIsPaused(p => !p)}>
            {isPaused ? <Play color={Colors.white} size={28} fill={Colors.white} /> : <Pause color={Colors.white} size={28} fill={Colors.white} />}
          </TouchableOpacity>

          <TouchableOpacity style={s.ctrlBtn} onPress={skipSet}>
            <Text style={s.ctrlIcon}>Next</Text>
            <ChevronRight color={Colors.textSecondary} size={24} />
          </TouchableOpacity>
        </View>

        {/* Rest overlay */}
        {showRest && <RestOverlay seconds={REST_SECONDS} onDone={handleRestDone} />}
      </SafeAreaView>
    </Modal>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  root: {flex: 1, backgroundColor: Colors.primaryLight},
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg, paddingTop: Spacing.md, paddingBottom: Spacing.sm,
  },
  routineTitle: {...Typography.title3, color: Colors.textPrimary, flex: 1, textAlign: 'center'},
  progressWrap: {paddingHorizontal: Spacing.lg},

  content: {paddingHorizontal: Spacing.lg, paddingBottom: 20, alignItems: 'center'},

  exImageCard: {
    width: '100%',
    height: 240,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: Colors.cardBackground,
    marginBottom: Spacing.lg,
    marginTop: Spacing.sm,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  exImage: {width: '100%', height: '100%'},
  exImagePlaceholder: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
  },

  exName: {...Typography.largeTitle, color: Colors.textPrimary, textAlign: 'center', marginBottom: 4},
  exPosition: {...Typography.caption1, color: Colors.textTertiary, marginBottom: Spacing.lg},

  statsRow: {flexDirection: 'row', gap: Spacing.xl, marginBottom: Spacing.lg},
  statBox: {alignItems: 'center', backgroundColor: Colors.cardBackground,
    borderRadius: 16, paddingHorizontal: 24, paddingVertical: 12,
    shadowColor: '#000', shadowOffset: {width: 0, height: 2}, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2},
  statVal: {...Typography.largeTitle, color: Colors.textPrimary},
  statLabel: {...Typography.caption1, color: Colors.textTertiary},

  timerBox: {
    alignItems: 'center', backgroundColor: Colors.cardBackground, borderRadius: 24,
    paddingHorizontal: 40, paddingVertical: 20, marginBottom: Spacing.lg,
    borderWidth: 2, borderColor: Colors.primaryBorder,
    shadowColor: Colors.primary, shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.1, shadowRadius: 10, elevation: 3,
  },
  timerText: {fontSize: 58, fontWeight: '800', color: Colors.primary, letterSpacing: -2},
  timerLabel: {...Typography.caption1, color: Colors.textTertiary, marginTop: 2},

  paceRow: {flexDirection: 'row', gap: 8, marginBottom: Spacing.lg},
  paceBtn: {borderRadius: 10, paddingHorizontal: 14, paddingVertical: 7,
    backgroundColor: Colors.cardBackground, borderWidth: 1.5, borderColor: Colors.divider},
  paceBtnActive: {borderColor: Colors.primary, backgroundColor: `${Colors.primary}15`},
  paceTxt: {...Typography.caption1, color: Colors.textSecondary, fontWeight: '600'},
  paceTxtActive: {color: Colors.primary},

  instructions: {...Typography.caption1, color: Colors.textSecondary, textAlign: 'center',
    lineHeight: 18, paddingHorizontal: Spacing.md, marginBottom: Spacing.xl},

  controls: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl, paddingBottom: Spacing.xl, paddingTop: Spacing.md,
    borderTopWidth: 1, borderTopColor: Colors.divider, backgroundColor: Colors.cardBackground,
  },
  ctrlBtn: {flexDirection: 'row', alignItems: 'center', padding: Spacing.md, gap: 4},
  ctrlBtnDisabled: {opacity: 0.3},
  ctrlIcon: {...Typography.title3, color: Colors.textSecondary},
  pauseBtn: {width: 64, height: 64, borderRadius: 32, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center',
    shadowColor: Colors.primary, shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.3, shadowRadius: 8, elevation: 4},
});
