/**
 * UserRoutineStore — persists user-created routines and completed workout history.
 * Mirrors CDRoutine + UserRoutineDataStore.swift + CompletedWorkoutsDataStore.swift
 *
 * Storage: AsyncStorage (JSON serialization — no native DB needed for this feature)
 */

import {createMMKV} from 'react-native-mmkv';

const storage = createMMKV({id: 'user-routines'});

// ── Types ─────────────────────────────────────────────────────────────────

export interface RoutineExercise {
  exerciseName: string;
  sets: number;
  reps: number;               // 0 = time-based
  durationSeconds?: number;   // for cardio/time-based
}

export interface UserRoutine {
  id: string;
  name: string;
  exercises: RoutineExercise[];
  createdAt: number;          // epoch ms
}

export interface CompletedWorkout {
  id: string;
  routineName: string;
  date: number;               // epoch ms
  durationSeconds: number;
  exercisesDone: number;
  totalExercises: number;
  caloriesEstimate: number;   // rough estimate: 5 kcal/min
}

// ── Storage keys ──────────────────────────────────────────────────────────

const ROUTINES_KEY = 'user_routines';
const COMPLETED_KEY = 'completed_workouts';

// ── User Routines ─────────────────────────────────────────────────────

export async function getUserRoutines(): Promise<UserRoutine[]> {
  try {
    const raw = storage.getString(ROUTINES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export async function saveUserRoutine(routine: UserRoutine): Promise<void> {
  const list = await getUserRoutines();
  const idx = list.findIndex(r => r.id === routine.id);
  if (idx >= 0) { list[idx] = routine; } else { list.unshift(routine); }
  storage.set(ROUTINES_KEY, JSON.stringify(list));
}

export async function deleteUserRoutine(id: string): Promise<void> {
  const list = await getUserRoutines();
  storage.set(ROUTINES_KEY, JSON.stringify(list.filter(r => r.id !== id)));
}

// ── Completed Workouts ──────────────────────────────────────────────────

export async function getCompletedWorkouts(): Promise<CompletedWorkout[]> {
  try {
    const raw = storage.getString(COMPLETED_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export async function saveCompletedWorkout(w: Omit<CompletedWorkout, 'id'>): Promise<void> {
  const list = await getCompletedWorkouts();
  const entry: CompletedWorkout = {
    ...w,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  };
  list.unshift(entry);
  storage.set(COMPLETED_KEY, JSON.stringify(list.slice(0, 180)));
}

// ── Helpers ───────────────────────────────────────────────────────────────

export function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Rough calorie estimate: ~5 kcal/min of active exercise */
export function estimateCalories(durationSeconds: number): number {
  return Math.round((durationSeconds / 60) * 5);
}
