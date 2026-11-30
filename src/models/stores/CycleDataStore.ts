/**
 * CycleDataStore — replaces CycleDataStore.swift and PeriodPredictionEngine.swift.
 *
 * Handles period logging and the cycle prediction algorithm using local calendar dates
 * (avoiding UTC timezone shifts in toISOString()).
 */

import {Q} from '@nozbe/watermelondb';
import {database} from '../database';
import {CycleData} from '../index';

const cycleCollection = database.collections.get<CycleData>('cycle_data');

export type CyclePhase = 'menstrual' | 'follicular' | 'ovulation' | 'luteal';

export interface CyclePhaseInfo {
  phase: CyclePhase;
  day: number;                  // current day within the cycle (1-based)
  cycleLength: number;
  daysUntilNextPeriod: number;  // positive = upcoming, 0 = today, negative = overdue
  daysUntilOvulation?: number;
  isLate?: boolean;             // cycle > avgCycleLength + 7
}

// ── Local Calendar Date Helpers (no UTC shift!) ──────────────────────────

export function toDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseLocalDate(dateStr: string): Date {
  const parts = dateStr.split('-').map(Number);
  if (parts.length === 3 && !parts.some(isNaN)) {
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  const d = new Date(dateStr);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function daysBetween(startStr: string, endStr: string): number {
  const start = parseLocalDate(startStr);
  const end = parseLocalDate(endStr);
  return Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * Recompute endDate & cycleLength across all stored cycles sorted ascending by startDate.
 * Ensures logging an earlier past period or re-logging never produces negative/zero lengths.
 */
async function recomputeAllCycles(): Promise<CycleData[]> {
  const all = await cycleCollection
    .query(Q.sortBy('start_date', Q.asc))
    .fetch();

  if (all.length === 0) return [];

  await database.write(async () => {
    for (let i = 0; i < all.length; i++) {
      const current = all[i];
      const next = all[i + 1];
      const newEnd = next ? next.startDate : null;
      const newLength = next ? Math.max(1, daysBetween(current.startDate, next.startDate)) : null;

      if (current.endDate !== newEnd || current.cycleLength !== newLength) {
        await current.update(r => {
          r.endDate = newEnd;
          r.cycleLength = newLength;
        });
      }
    }
  });

  return all;
}

// ── Period Logging ────────────────────────────────────────────────────────

/**
 * Log a period start date.
 * - Deduplicates if the exact date is already logged
 * - Recomputes consecutive cycle lengths cleanly in chronological order
 */
export async function startPeriod(date?: Date): Promise<CycleData> {
  const startDate = toDateString(date ?? new Date());

  // Avoid duplicate record for the same start date
  const existing = await cycleCollection
    .query(Q.where('start_date', startDate))
    .fetch();
  if (existing.length > 0) {
    await recomputeAllCycles();
    return existing[0];
  }

  const created = await database.write(async () => {
    return await cycleCollection.create(record => {
      record.startDate = startDate;
      record.endDate = null;
      record.cycleLength = null;
      record.isOvulationConfirmed = false;
    });
  });

  await recomputeAllCycles();
  return created;
}

/** Delete a logged period start date and recompute remaining cycles */
export async function deletePeriod(startDateStr: string): Promise<void> {
  const matches = await cycleCollection
    .query(Q.where('start_date', startDateStr))
    .fetch();
  if (matches.length === 0) return;

  await database.write(async () => {
    for (const m of matches) {
      await m.destroyPermanently();
    }
  });
  await recomputeAllCycles();
}

/** End the current period */
export async function endPeriod(endDate?: Date): Promise<void> {
  const endStr = toDateString(endDate ?? new Date());
  const openCycles = await cycleCollection
    .query(Q.where('end_date', Q.eq(null)))
    .fetch();

  if (openCycles.length === 0) return;

  await database.write(async () => {
    for (const cycle of openCycles) {
      const len = daysBetween(cycle.startDate, endStr);
      if (len > 0) {
        await cycle.update(r => {
          r.endDate = endStr;
          r.cycleLength = len;
        });
      }
    }
  });
}

/** Get all cycle records, newest first */
export async function getAllCycles(): Promise<CycleData[]> {
  return await cycleCollection
    .query(Q.sortBy('start_date', Q.desc))
    .fetch();
}

/** Get the last N completed cycles (with valid cycle length) */
export async function getRecentCompletedCycles(n = 6): Promise<CycleData[]> {
  return await cycleCollection
    .query(
      Q.where('end_date', Q.notEq(null)),
      Q.sortBy('start_date', Q.desc),
      Q.take(n),
    )
    .fetch();
}

// ── Prediction Engine (port of PeriodPredictionEngine.swift) ──────────────

export async function getCurrentCyclePhase(): Promise<CyclePhaseInfo | null> {
  const allDesc = await getAllCycles();
  if (allDesc.length === 0) return null;

  const today = toDateString(new Date());

  // Pick the most recent logged period on or before today (fall back to latest if all are future)
  const latestPastOrToday =
    allDesc.find(c => daysBetween(c.startDate, today) >= 0) ?? allDesc[0];

  const completed = allDesc.filter(
    c => c.endDate !== null && c.cycleLength !== null && c.cycleLength >= 15 && c.cycleLength <= 90,
  ).slice(0, 6);

  const avgCycleLength = calculateWeightedAverageCycleLength(completed);
  const rawDays = daysBetween(latestPastOrToday.startDate, today);
  const cycleDay = Math.max(1, rawDays + 1);

  const phase = getPhaseForDay(cycleDay, avgCycleLength);
  const daysUntilNextPeriod = avgCycleLength - cycleDay;
  const isLate = cycleDay > avgCycleLength + 7;
  const ovulationDay = Math.round(avgCycleLength * 0.45);
  const daysUntilOvulation = Math.max(0, ovulationDay - cycleDay);

  return {
    phase,
    day: cycleDay,
    cycleLength: avgCycleLength,
    daysUntilNextPeriod,
    daysUntilOvulation:
      phase === 'menstrual' || phase === 'follicular' ? daysUntilOvulation : undefined,
    isLate,
  };
}

function calculateWeightedAverageCycleLength(cycles: CycleData[]): number {
  if (cycles.length === 0) return 28;

  const weights = cycles.map((_, i) => cycles.length - i);
  const totalWeight = weights.reduce((s, w) => s + w, 0);

  const weightedSum = cycles.reduce((sum, cycle, i) => {
    const len = cycle.cycleLength ?? 28;
    return sum + len * weights[i];
  }, 0);

  return Math.round(weightedSum / totalWeight);
}

function getPhaseForDay(day: number, cycleLength: number): CyclePhase {
  const ovulationDay = Math.round(cycleLength * 0.45);
  if (day <= 5) return 'menstrual';
  if (day < ovulationDay - 1) return 'follicular';
  if (day <= ovulationDay + 2) return 'ovulation';
  return 'luteal';
}

/** Human-readable phase label (mirrors Phase.displayName in iOS) */
export function getPhaseName(phase: string): string {
  const names: Record<string, string> = {
    menstrual: 'Menstrual Phase',
    follicular: 'Follicular Phase',
    ovulation: 'Ovulation Phase',
    luteal: 'Luteal Phase',
    unknown: 'Unknown Phase',
  };
  return names[phase] ?? phase;
}

/** One-line motivational quote per phase (mirrors Phase.quote in iOS) */
export function getPhaseQuote(phase: string): string {
  const quotes: Record<string, string> = {
    menstrual: 'Rest, reflect, and restore your energy.',
    follicular: 'Your energy is rising — great time to start new things.',
    ovulation: 'Peak energy and connection. Shine today.',
    luteal: 'Wind down, nourish yourself, and prepare for renewal.',
    unknown: 'Track your cycle to unlock personalised insights.',
  };
  return quotes[phase] ?? quotes.unknown;
}

/** Phase color from the app's theme (matches iOS CyclePhaseModel.swift) */
export function getPhaseColor(phase: string): string {
  const colors: Record<string, string> = {
    menstrual: '#FFB0B0',
    follicular: '#8CF4F2',
    ovulation: '#FFEFA2',
    luteal: '#DDBFFF',
  };
  return colors[phase] ?? '#FE7A96';
}
