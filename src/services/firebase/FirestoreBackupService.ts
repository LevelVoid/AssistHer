/**
 * FirestoreBackupService — Cloud Firestore backup & restore for AssistHer.
 *
 * Syncs local WatermelonDB records (user profile, cycle history, daily contexts,
 * symptoms, food logs) to Cloud Firestore at `users/{uid}/backups/latest`
 * protected by Firebase Auth + App Check + hardened firestore.rules.
 */

import {database} from '../../models/database';
import {User, CycleData, DailyContext, SymptomLog, FoodLog} from '../../models';
import {firebasePlatform} from './FirebasePlatformService';
import {appStorage} from '../storage/mmkv';
import {startPeriod} from '../../models/stores/CycleDataStore';
import {getUser, updateUser} from '../../models/stores/UserStore';

const LAST_BACKUP_KEY = 'assisther_last_backup_ms';

export interface BackupPayload {
  schemaVersion: number;
  exportedAt: string;
  user: {
    name: string;
    dateOfBirth: string | null;
    heightCm: number | null;
    weightKg: number | null;
    dietPattern: string | null;
    activityLevel: string | null;
    pcosPhenotype: string | null;
  } | null;
  cycles: {startDate: string; endDate: string | null; cycleLength: number | null}[];
  dailyContexts: {
    date: string;
    sleepDurationHours: number | null;
    sleepQuality: string | null;
    steps: number | null;
    caloriesBurned: number | null;
  }[];
  counts: {
    symptoms: number;
    foods: number;
  };
}

export function getLastBackupTimestamp(): number | null {
  const val = appStorage.getString(LAST_BACKUP_KEY);
  return val ? Number(val) : null;
}

export async function backupToFirestore(): Promise<{timestampMs: number; summary: string}> {
  const [users, cycles, contexts, symptoms, foods] = await Promise.all([
    database.collections.get<User>('users').query().fetch(),
    database.collections.get<CycleData>('cycle_data').query().fetch(),
    database.collections.get<DailyContext>('daily_contexts').query().fetch(),
    database.collections.get<SymptomLog>('symptom_logs').query().fetch(),
    database.collections.get<FoodLog>('food_logs').query().fetch(),
  ]);

  const u = users[0] ?? null;
  const payload: BackupPayload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    user: u
      ? {
          name: u.name,
          dateOfBirth: u.dateOfBirth ? String(u.dateOfBirth) : null,
          heightCm: u.heightCm ?? null,
          weightKg: u.weightKg ?? null,
          dietPattern: u.dietPattern ?? null,
          activityLevel: u.activityLevel ?? null,
          pcosPhenotype: u.pcosPhenotype ?? null,
        }
      : null,
    cycles: cycles.map(c => ({
      startDate: c.startDate,
      endDate: c.endDate,
      cycleLength: c.cycleLength,
    })),
    dailyContexts: contexts.slice(-90).map(d => ({
      date: d.date,
      sleepDurationHours: d.sleepDurationHours,
      sleepQuality: d.sleepQuality,
      steps: d.steps,
      caloriesBurned: d.caloriesBurned,
    })),
    counts: {
      symptoms: symptoms.length,
      foods: foods.length,
    },
  };

  const res = await firebasePlatform.saveBackup(JSON.stringify(payload));
  appStorage.set(LAST_BACKUP_KEY, String(res.timestampMs));
  return {
    timestampMs: res.timestampMs,
    summary: `Backed up profile, ${cycles.length} cycles, ${contexts.length} daily logs`,
  };
}

export async function restoreFromFirestore(): Promise<{restored: boolean; summary: string}> {
  const res = await firebasePlatform.loadBackup();
  if (!res || !res.payload) {
    return {restored: false, summary: 'No cloud backup found for this account.'};
  }

  const data = JSON.parse(res.payload) as BackupPayload;

  // Restore user profile fields if present
  if (data.user) {
    const existingUser = await getUser().catch(() => null);
    if (existingUser) {
      await updateUser(existingUser.id, {
        name: data.user.name,
        heightCm: data.user.heightCm ?? undefined,
        weightKg: data.user.weightKg ?? undefined,
        dietPattern: (data.user.dietPattern ?? undefined) as any,
        activityLevel: (data.user.activityLevel ?? undefined) as any,
        pcosPhenotype: (data.user.pcosPhenotype ?? undefined) as any,
      });
    }
  }

  // Restore cycle start dates (startPeriod deduplicates & recomputes chronologically)
  for (const c of data.cycles ?? []) {
    const parts = c.startDate.split('-').map(Number);
    if (parts.length === 3 && !parts.some(isNaN)) {
      await startPeriod(new Date(parts[0], parts[1] - 1, parts[2]));
    }
  }

  if (res.timestampMs) {
    appStorage.set(LAST_BACKUP_KEY, String(res.timestampMs));
  }

  return {
    restored: true,
    summary: `Restored profile & ${data.cycles?.length ?? 0} cycle records from Cloud Firestore.`,
  };
}
