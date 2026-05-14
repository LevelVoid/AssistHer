/**
 * DailyContextStore — replaces CoreData queries in SharedContextEngine.swift
 * and various ViewController DataSources.
 *
 * Handles creating/fetching the single DailyContext record per calendar day.
 * DailyContext is the root record that food logs, symptoms, and workouts link to.
 */

import {Q} from '@nozbe/watermelondb';
import {database} from '../database';
import {DailyContext} from '../index';

const dailyContexts = database.collections.get<DailyContext>('daily_contexts');

/** Format a Date as YYYY-MM-DD for storage/querying */
function toDateString(date: Date): string {
  return date.toISOString().split('T')[0];
}

/**
 * Get today's DailyContext record, creating it if it doesn't exist.
 * Mirrors the iOS pattern of fetching-or-creating a CDDailyContext for today.
 */
export async function getOrCreateTodayContext(): Promise<DailyContext> {
  const today = toDateString(new Date());
  const existing = await dailyContexts
    .query(Q.where('date', today))
    .fetch();

  if (existing.length > 0) {
    return existing[0];
  }

  // Create a new context for today
  return await database.write(async () => {
    return await dailyContexts.create(record => {
      record.date = today;
    });
  });
}

/**
 * Get DailyContext for a specific date string (YYYY-MM-DD).
 * Returns null if no data was logged that day.
 */
export async function getContextForDate(dateStr: string): Promise<DailyContext | null> {
  const records = await dailyContexts.query(Q.where('date', dateStr)).fetch();
  return records.length > 0 ? records[0] : null;
}

/**
 * Fetch DailyContexts for the last N days — used by SharedContextEngine
 * to build the AI context string (mirrors the CoreData fetch in Swift).
 */
export async function getLastNDaysContexts(n: number): Promise<DailyContext[]> {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - n);
  const cutoffStr = toDateString(cutoff);

  return await dailyContexts
    .query(Q.where('date', Q.gte(cutoffStr)), Q.sortBy('date', Q.desc))
    .fetch();
}

/** Update sleep data on today's context */
export async function updateSleepData(
  contextId: string,
  sleepTime: string,
  wakeTime: string,
  quality: 'poor' | 'fair' | 'good' | 'excellent',
  durationHours: number,
): Promise<void> {
  const record = await dailyContexts.find(contextId);
  await database.write(async () => {
    await record.update(r => {
      r.sleepTime = sleepTime;
      r.wakeTime = wakeTime;
      r.sleepQuality = quality;
      r.sleepDurationHours = durationHours;
    });
  });
}

/** Update steps + calories from Health Connect */
export async function updateHealthMetrics(
  contextId: string,
  steps: number,
  caloriesBurned: number,
): Promise<void> {
  const record = await dailyContexts.find(contextId);
  await database.write(async () => {
    await record.update(r => {
      r.steps = steps;
      r.caloriesBurned = caloriesBurned;
    });
  });
}

/** Update cycle phase info (called by PeriodPredictionEngine) */
export async function updateCyclePhase(
  contextId: string,
  phase: string,
  day: number,
): Promise<void> {
  const record = await dailyContexts.find(contextId);
  await database.write(async () => {
    await record.update(r => {
      r.cyclePhase = phase;
      r.cycleDay = day;
    });
  });
}
