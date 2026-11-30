/**
 * SymptomLogStore — replaces CoreData symptom queries in HomeViewController.swift
 * and SymptomInsightModel.swift.
 *
 * Handles logging symptoms and computing 7-day pattern analysis
 * used by the "Symptom Patterns" chart on the Home screen.
 */

import {Q} from '@nozbe/watermelondb';
import {database} from '../database';
import {SymptomLog} from '../index';

const symptomLogs = database.collections.get<SymptomLog>('symptom_logs');

export const SYMPTOM_CATEGORIES = {
  physical: ['Cramps', 'Bloating', 'Headache', 'Fatigue', 'Back Pain', 'Breast Tenderness', 'Nausea'],
  emotional: ['Mood Swings', 'Anxiety', 'Irritability', 'Depression', 'Brain Fog'],
  skin: ['Acne', 'Oily Skin', 'Dry Skin', 'Hair Loss'],
  hair: ['Excessive Hair Growth', 'Hair Thinning'],
} as const;

export type SymptomCategory = keyof typeof SYMPTOM_CATEGORIES;

/**
 * Log a symptom for a given daily context.
 * Multiple symptoms can be logged per day (like CDSymptomLog entries).
 */
export async function logSymptom(
  dailyContextId: string,
  symptomName: string,
  category: SymptomCategory,
  severity?: number,
): Promise<SymptomLog> {
  return await database.write(async () => {
    return await symptomLogs.create(record => {
      record.dailyContextId = dailyContextId;
      record.symptomName = symptomName;
      record.symptomCategory = category;
      record.severity = severity ?? null;
    });
  });
}

/**
 * Get symptoms logged for a specific daily context.
 * Used by the Home screen symptom chip row.
 */
export async function getSymptomsForContext(
  dailyContextId: string,
): Promise<SymptomLog[]> {
  return await symptomLogs
    .query(Q.where('daily_context_id', dailyContextId))
    .fetch();
}

/**
 * Replace all logged symptoms for a given daily context with the newly saved set.
 * Used when tapping the Save (✓) button in SymptomLoggerModal.
 */
export async function replaceSymptomsForContext(
  dailyContextId: string,
  items: {name: string; category: string}[],
): Promise<void> {
  const existing = await symptomLogs
    .query(Q.where('daily_context_id', dailyContextId))
    .fetch();

  await database.write(async () => {
    for (const record of existing) {
      await record.destroyPermanently();
    }
    for (const item of items) {
      await symptomLogs.create(record => {
        record.dailyContextId = dailyContextId;
        record.symptomName = item.name;
        record.symptomCategory = item.category;
        record.severity = null;
      });
    }
  });
}

/**
 * Get symptom frequency over the last N days.
 * Replaces SymptomInsightModel.swift's pattern analysis.
 * Returns a map of symptom name → occurrence count.
 */
export async function getSymptomFrequency(
  contextIds: string[],
): Promise<Record<string, number>> {
  if (contextIds.length === 0) return {};

  const logs = await symptomLogs
    .query(Q.where('daily_context_id', Q.oneOf(contextIds)))
    .fetch();

  const freq: Record<string, number> = {};
  for (const log of logs) {
    freq[log.symptomName] = (freq[log.symptomName] ?? 0) + 1;
  }
  return freq;
}

/**
 * Get top N most frequent symptoms — used by SharedContextEngine
 * to inject symptom patterns into AI context.
 */
export async function getTopSymptoms(
  contextIds: string[],
  limit = 5,
): Promise<Array<{name: string; count: number}>> {
  const freq = await getSymptomFrequency(contextIds);
  return Object.entries(freq)
    .map(([name, count]) => ({name, count}))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

/** Remove a symptom log entry */
export async function deleteSymptomLog(logId: string): Promise<void> {
  const record = await symptomLogs.find(logId);
  await database.write(async () => {
    await record.destroyPermanently();
  });
}
