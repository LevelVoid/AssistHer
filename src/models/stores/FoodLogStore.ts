/**
 * FoodLogStore — replaces CoreData food log queries in DietViewController.swift
 * and the macro aggregation in SharedContextEngine.swift.
 *
 * Handles CRUD for FoodLog records and computes daily macro totals.
 */

import {Q} from '@nozbe/watermelondb';
import {database} from '../database';
import {FoodLog} from '../index';
import {appStorage} from '../../services/storage/mmkv';

const foodLogs = database.collections.get<FoodLog>('food_logs');
const FOOD_IMAGE_KEY_PREFIX = 'food_log_image_';

export function setFoodLogImage(logId: string, imageUri?: string | null): void {
  if (!imageUri) return;
  try {
    appStorage.set(`${FOOD_IMAGE_KEY_PREFIX}${logId}`, imageUri);
  } catch {
    // Non-fatal
  }
}

export function getFoodLogImage(logId: string): string | null {
  try {
    return appStorage.getString(`${FOOD_IMAGE_KEY_PREFIX}${logId}`) ?? null;
  } catch {
    return null;
  }
}

export function deleteFoodLogImage(logId: string): void {
  try {
    appStorage.delete(`${FOOD_IMAGE_KEY_PREFIX}${logId}`);
  } catch {
    // Non-fatal
  }
}

export interface FoodEntry {
  name: string;
  proteinG: number;
  carbsG: number;
  fatsG: number;
  fibreG?: number;
  calories: number;
  servingSize?: string;
  mealType?: 'breakfast' | 'lunch' | 'dinner' | 'snack';
}

export interface MacroTotals {
  protein: number;
  carbs: number;
  fats: number;
  calories: number;
  fibre: number;
}

/**
 * Log a food entry for a given daily context.
 * Equivalent to inserting a CDFoodLog in DietViewController.swift.
 */
export async function logFoodEntry(
  dailyContextId: string,
  entry: FoodEntry,
): Promise<FoodLog> {
  return await database.write(async () => {
    return await foodLogs.create(record => {
      record.dailyContextId = dailyContextId;
      record.name = entry.name;
      record.proteinG = entry.proteinG;
      record.carbsG = entry.carbsG;
      record.fatsG = entry.fatsG;
      record.fibreG = entry.fibreG ?? null;
      record.calories = entry.calories;
      record.servingSize = entry.servingSize ?? null;
      record.mealType = entry.mealType ?? null;
      record.loggedAt = new Date();
    });
  });
}

/**
 * Fetch all food logs for a specific daily context.
 * Used by DietViewController to populate the meal list.
 */
export async function getFoodLogsForContext(
  dailyContextId: string,
): Promise<FoodLog[]> {
  return await foodLogs
    .query(
      Q.where('daily_context_id', dailyContextId),
      Q.sortBy('logged_at', Q.asc),
    )
    .fetch();
}

/**
 * Compute macro totals for a day — used by the macro ring chart
 * and by SharedContextEngine to build AI context.
 * Mirrors the macro aggregation logic in SharedContextEngine.swift.
 */
export async function getMacroTotalsForContext(
  dailyContextId: string,
): Promise<MacroTotals> {
  const logs = await getFoodLogsForContext(dailyContextId);
  return logs.reduce(
    (totals, log) => ({
      protein: totals.protein + log.proteinG,
      carbs: totals.carbs + log.carbsG,
      fats: totals.fats + log.fatsG,
      calories: totals.calories + log.calories,
      fibre: totals.fibre + (log.fibreG ?? 0),
    }),
    {protein: 0, carbs: 0, fats: 0, calories: 0, fibre: 0},
  );
}

/**
 * Get food logs for the last N days — used by SharedContextEngine
 * to summarise recent diet patterns for AI context.
 */
export async function getFoodLogsForDates(
  dateIds: string[],
): Promise<FoodLog[]> {
  if (dateIds.length === 0) return [];
  return await foodLogs
    .query(Q.where('daily_context_id', Q.oneOf(dateIds)))
    .fetch();
}

/** Delete a food log entry */
export async function deleteFoodLog(logId: string): Promise<void> {
  const record = await foodLogs.find(logId);
  await database.write(async () => {
    await record.destroyPermanently();
  });
  deleteFoodLogImage(logId);
}

// ── DietScreen convenience API ─────────────────────────────────────────
// Mirrors FoodLogDataStore.todaysMeal from iOS.

import {getOrCreateTodayContext} from './DailyContextStore';

/** Get today's food logs as flat objects (DietScreen-friendly) */
export async function getTodayFoodLogs() {
  const ctx = await getOrCreateTodayContext();
  const logs = await getFoodLogsForContext(ctx.id);
  // Map WatermelonDB field names to iOS-compatible field names used by DietScreen
  return logs.map(l => ({
    id: l.id,
    name: l.name,
    proteinContent: l.proteinG,
    carbsContent: l.carbsG,
    fatsContent: l.fatsG,
    customCalories: l.calories,
    timeStamp: l.loggedAt,
    imageUri: getFoodLogImage(l.id),
  }));
}

/**
 * Simplified logFood signature used by DietScreen AddMealModal.
 * Wraps the existing logFood function.
 */
export async function logFood(
  ctxId: string,
  name: string,
  protein: number,
  carbs: number,
  fats: number,
  calories: number,
  imageUri?: string | null,
): Promise<FoodLog> {
  const created = await database.write(async () =>
    foodLogs.create(r => {
      r.dailyContextId = ctxId;
      r.name = name;
      r.proteinG = protein;
      r.carbsG = carbs;
      r.fatsG = fats;
      r.calories = calories;
      r.loggedAt = new Date();
    }),
  );
  if (imageUri) {
    setFoodLogImage(created.id, imageUri);
  }
  return created;
}

/** Delete a food log by id — alias used by DietScreen */
export const deleteFood = deleteFoodLog;
