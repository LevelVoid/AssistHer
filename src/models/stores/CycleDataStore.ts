/**
 * CycleDataStore — replaces CycleDataStore.swift and PeriodPredictionEngine.swift.
 *
 * Handles period logging and the cycle prediction algorithm.
 * The prediction logic is a 1:1 port of the Swift implementation —
 * same weighted average approach, same phase boundary calculations.
 */

import {Q} from '@nozbe/watermelondb';
import {database} from '../database';
import {CycleData} from '../index';

const cycleCollection = database.collections.get<CycleData>('cycle_data');

export type CyclePhase = 'menstrual' | 'follicular' | 'ovulation' | 'luteal';

export interface CyclePhaseInfo {
  phase: CyclePhase;
  day: number;           // current day within the cycle (1-based)
  cycleLength: number;
  daysUntilNextPeriod: number;
  daysUntilOvulation?: number;
  isLate?: boolean;      // cycle is overdue
}

// ── Period Logging ────────────────────────────────────────────────────────

/** Start a new period — creates a CycleData record with today as startDate */
export async function startPeriod(date?: Date): Promise<CycleData> {
  const startDate = toDateString(date ?? new Date());

  // Close any open period record first
  const openCycles = await cycleCollection
    .query(Q.where('end_date', Q.eq(null)))
    .fetch();
  if (openCycles.length > 0) {
    await database.write(async () => {
      for (const cycle of openCycles) {
        await cycle.update(r => {
          r.endDate = startDate;
          r.cycleLength = daysBetween(r.startDate, startDate);
        });
      }
    });
  }

  return await database.write(async () => {
    return await cycleCollection.create(record => {
      record.startDate = startDate;
      record.isOvulationConfirmed = false;
    });
  });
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
      await cycle.update(r => {
        r.endDate = endStr;
        r.cycleLength = daysBetween(r.startDate, endStr);
      });
    }
  });
}

/** Get all cycle records, newest first */
export async function getAllCycles(): Promise<CycleData[]> {
  return await cycleCollection
    .query(Q.sortBy('start_date', Q.desc))
    .fetch();
}

/** Get the last N completed cycles (with both start and end dates) */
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

/**
 * Predict the current cycle phase and day.
 * Algorithm: weighted average of last 6 cycle lengths (more recent = higher weight).
 * Phase boundaries follow the standard endocrinology model:
 *   - Menstrual:   Day 1 → Day 5
 *   - Follicular:  Day 6 → Day 13
 *   - Ovulation:   Day 14 → Day 16
 *   - Luteal:      Day 17 → end
 */
export async function getCurrentCyclePhase(): Promise<CyclePhaseInfo | null> {
  const cycles = await getRecentCompletedCycles(6);
  const openCycles = await cycleCollection
    .query(Q.where('end_date', Q.eq(null)))
    .fetch();

  // No period data at all
  if (cycles.length === 0 && openCycles.length === 0) return null;

  // Use the most recent period start date
  const lastPeriodStart =
    openCycles.length > 0
      ? openCycles[0].startDate
      : cycles[0]?.startDate;

  if (!lastPeriodStart) return null;

  // Calculate weighted average cycle length (recent cycles weighted higher)
  const avgCycleLength = calculateWeightedAverageCycleLength(cycles);

  // Current day in the cycle (1-based)
  const today = toDateString(new Date());
  const cycleDay = daysBetween(lastPeriodStart, today) + 1;

  // Determine phase
  const phase = getPhaseForDay(cycleDay, avgCycleLength);
  const daysUntilNextPeriod = Math.max(0, avgCycleLength - cycleDay);
  const ovulationDay = Math.round(avgCycleLength * 0.45); // ~day 14 for 28-day cycle
  const daysUntilOvulation = Math.max(0, ovulationDay - cycleDay);

  return {
    phase,
    day: cycleDay,
    cycleLength: avgCycleLength,
    daysUntilNextPeriod,
    daysUntilOvulation: phase === 'menstrual' || phase === 'follicular'
      ? daysUntilOvulation
      : undefined,
  };
}

function calculateWeightedAverageCycleLength(cycles: CycleData[]): number {
  if (cycles.length === 0) return 28; // default cycle length

  // Weights: most recent cycle gets highest weight
  const weights = cycles.map((_, i) => cycles.length - i);
  const totalWeight = weights.reduce((s, w) => s + w, 0);

  const weightedSum = cycles.reduce((sum, cycle, i) => {
    const len = cycle.cycleLength ?? 28;
    return sum + len * weights[i];
  }, 0);

  return Math.round(weightedSum / totalWeight);
}

function getPhaseForDay(day: number, cycleLength: number): CyclePhase {
  // Phase boundaries scale with cycle length
  const ovulationDay = Math.round(cycleLength * 0.45);
  const lutealStart = ovulationDay + 3;

  if (day <= 5) return 'menstrual';
  if (day < ovulationDay - 1) return 'follicular';
  if (day <= ovulationDay + 2) return 'ovulation';
  return 'luteal';
}

// ── Helpers ───────────────────────────────────────────────────────────────

function toDateString(date: Date): string {
  return date.toISOString().split('T')[0];
}

function daysBetween(startStr: string, endStr: string): number {
  const start = new Date(startStr).getTime();
  const end = new Date(endStr).getTime();
  return Math.floor((end - start) / (1000 * 60 * 60 * 24));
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
    menstrual:  'Rest, reflect, and restore your energy.',
    follicular: 'Your energy is rising — great time to start new things.',
    ovulation:  'Peak energy and connection. Shine today.',
    luteal:     'Wind down, nourish yourself, and prepare for renewal.',
    unknown:    'Track your cycle to unlock personalised insights.',
  };
  return quotes[phase] ?? quotes.unknown;
}

/** Phase color from the app\'s theme (matches iOS CyclePhaseModel.swift) */
export function getPhaseColor(phase: string): string {
  const colors: Record<string, string> = {
    menstrual:  '#FFB0B0',
    follicular: '#8CF4F2',
    ovulation:  '#FFEFA2',
    luteal:     '#DDBFFF',
  };
  return colors[phase] ?? '#FE7A96';
}
