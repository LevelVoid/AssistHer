/**
 * HealthConnectService — replaces HealthKitManager.swift.
 *
 * Android Health Connect ≈ iOS HealthKit:
 *   HealthKit HKQuantityType.stepCount      → ReadRecordsOptions 'Steps'
 *   HealthKit HKQuantityType.activeEnergy   → ReadRecordsOptions 'ActiveCaloriesBurned'
 *   HealthKit HKCategoryType.sleepAnalysis  → ReadRecordsOptions 'SleepSession'
 *
 * Key difference from iOS:
 *   - Health Connect requires runtime permission grant AND must be installed on device.
 *   - We gracefully degrade if unavailable (emulators, old devices).
 *   - All data is synced into WatermelonDB via updateHealthMetrics/updateSleepData,
 *     then picked up by SharedContextEngine when building AI context.
 *
 * WHY Health Connect over manual entry only:
 *   - User doesn't have to re-log steps/sleep they already track in another app.
 *   - Same motivation as HealthKit integration on iOS.
 */

import {
  initialize,
  requestPermission,
  readRecords,
  getSdkStatus,
  SdkAvailabilityStatus,
} from 'react-native-health-connect';
import {
  getOrCreateTodayContext,
  updateHealthMetrics,
  updateSleepData,
} from '../../models/stores/DailyContextStore';

// ── Permissions (mirrors HKHealthStore.requestAuthorization in iOS) ────────
const HEALTH_CONNECT_PERMISSIONS = [
  {accessType: 'read' as const, recordType: 'Steps' as const},
  {accessType: 'read' as const, recordType: 'ActiveCaloriesBurned' as const},
  {accessType: 'read' as const, recordType: 'SleepSession' as const},
  {accessType: 'read' as const, recordType: 'HeartRate' as const},
  {accessType: 'read' as const, recordType: 'Weight' as const},
];

let isInitialized = false;

// ── Initialization ────────────────────────────────────────────────────────

/**
 * Initialize Health Connect SDK and request permissions.
 * Called once at app startup (after onboarding).
 * Safe to call multiple times — idempotent.
 *
 * Returns true if Health Connect is available and permissions granted.
 */
export async function initHealthConnect(): Promise<boolean> {
  try {
    // Check if Health Connect is available on this device
    const status = await getSdkStatus();
    if (status !== SdkAvailabilityStatus.SDK_AVAILABLE) {
      console.log('[HealthConnect] Not available on this device (status:', status, ')');
      return false;
    }

    // Initialize the SDK
    await initialize();
    isInitialized = true;

    // Request permissions
    const grantedPermissions = await requestPermission(HEALTH_CONNECT_PERMISSIONS);
    console.log('[HealthConnect] Granted permissions:', grantedPermissions.length, '/', HEALTH_CONNECT_PERMISSIONS.length);
    return grantedPermissions.length > 0;
  } catch (error) {
    console.warn('[HealthConnect] Init failed:', error);
    return false;
  }
}

// ── Sync today's data → WatermelonDB ─────────────────────────────────────

/**
 * Sync today's Health Connect data into WatermelonDB.
 * Called on app foreground + after workout completion.
 * Mirrors the HealthKit observer queries in HealthKitManager.swift.
 */
export async function syncTodayHealthData(): Promise<void> {
  if (!isInitialized) {
    console.log('[HealthConnect] Not initialized — skipping sync');
    return;
  }

  try {
    const [todayStart, todayEnd] = getTodayRange();
    const contextRecord = await getOrCreateTodayContext();

    // Fetch steps and calories in parallel
    const [stepsResult, caloriesResult] = await Promise.all([
      readRecords('Steps', {
        timeRangeFilter: {operator: 'between', startTime: todayStart, endTime: todayEnd},
      }).catch(() => ({records: []})),
      readRecords('ActiveCaloriesBurned', {
        timeRangeFilter: {operator: 'between', startTime: todayStart, endTime: todayEnd},
      }).catch(() => ({records: []})),
    ]);

    // Aggregate steps (sum all step records for the day)
    const totalSteps = (stepsResult.records ?? []).reduce(
      (sum: number, r: any) => sum + (r.count ?? 0),
      0,
    );

    // Aggregate active calories
    const totalCalories = (caloriesResult.records ?? []).reduce(
      (sum: number, r: any) => sum + (r.energy?.inKilocalories ?? 0),
      0,
    );

    // Write to WatermelonDB
    await updateHealthMetrics(contextRecord.id, totalSteps, Math.round(totalCalories));
    console.log(`[HealthConnect] Synced — steps: ${totalSteps}, calories: ${Math.round(totalCalories)}`);
  } catch (error) {
    console.warn('[HealthConnect] Sync error:', error);
  }
}

/**
 * Sync last night's sleep data.
 * Called on morning app open (mirrors HealthKitManager.swift sleep query).
 * Looks at the 24h window ending at noon today to catch all sleep segments.
 */
export async function syncSleepData(): Promise<void> {
  if (!isInitialized) return;

  try {
    const now = new Date();
    const noonToday = new Date(now);
    noonToday.setHours(12, 0, 0, 0);
    const noonYesterday = new Date(noonToday);
    noonYesterday.setDate(noonYesterday.getDate() - 1);

    const result = await readRecords('SleepSession', {
      timeRangeFilter: {
        operator: 'between',
        startTime: noonYesterday.toISOString(),
        endTime: noonToday.toISOString(),
      },
    }).catch(() => ({records: []}));

    if (!result.records || result.records.length === 0) return;

    // Use the longest sleep session (mirrors iOS main sleep interval detection)
    const longestSession = (result.records as any[]).reduce((a: any, b: any) => {
      const aDur = new Date(a.endTime).getTime() - new Date(a.startTime).getTime();
      const bDur = new Date(b.endTime).getTime() - new Date(b.startTime).getTime();
      return aDur >= bDur ? a : b;
    });

    const start = new Date(longestSession.startTime);
    const end = new Date(longestSession.endTime);
    const durationHours = (end.getTime() - start.getTime()) / (1000 * 60 * 60);

    // Format as "HH:mm" for storage (mirrors iOS DateFormatter("HH:mm"))
    const sleepTime = formatHHMM(start);
    const wakeTime = formatHHMM(end);

    // Estimate quality from duration (mirrors iOS sleep quality heuristic)
    const quality = durationHours >= 8 ? 'excellent'
      : durationHours >= 7 ? 'good'
      : durationHours >= 6 ? 'fair'
      : 'poor';

    const contextRecord = await getOrCreateTodayContext();
    await updateSleepData(contextRecord.id, sleepTime, wakeTime, quality as any, durationHours);
    console.log(`[HealthConnect] Sleep synced — ${sleepTime} → ${wakeTime} (${durationHours.toFixed(1)}h, ${quality})`);
  } catch (error) {
    console.warn('[HealthConnect] Sleep sync error:', error);
  }
}

// ── Weight (for BMI recalculation) ───────────────────────────────────────

/**
 * Read latest weight from Health Connect.
 * Used during onboarding to pre-fill the weight field.
 */
export async function readLatestWeight(): Promise<number | null> {
  if (!isInitialized) return null;
  try {
    const now = new Date();
    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const result = await readRecords('Weight', {
      timeRangeFilter: {
        operator: 'between',
        startTime: thirtyDaysAgo.toISOString(),
        endTime: now.toISOString(),
      },
    });

    if (!result.records || result.records.length === 0) return null;
    const latest = (result.records as any[]).at(-1);
    return latest?.weight?.inKilograms ?? null;
  } catch {
    return null;
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────

function getTodayRange(): [string, string] {
  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  return [start.toISOString(), end.toISOString()];
}

function formatHHMM(date: Date): string {
  const h = date.getHours().toString().padStart(2, '0');
  const m = date.getMinutes().toString().padStart(2, '0');
  return `${h}:${m}`;
}
