/**
 * SharedContextEngine — TypeScript port of SharedContextEngine.swift.
 *
 * Builds the health context string injected into every AI prompt.
 * Reads from WatermelonDB (replaces NSManagedObjectContext queries).
 *
 * Output format is identical to the Swift version — the AI prompts
 * were written to parse this exact string structure.
 */

import {getUser, generateGoals, getBMICategory, calculateBMI} from '../../models/stores/UserStore';
import {getOrCreateTodayContext, getLastNDaysContexts} from '../../models/stores/DailyContextStore';
import {getFoodLogsForContext, getFoodLogsForDates} from '../../models/stores/FoodLogStore';
import {getSymptomsForContext, getSymptomFrequency} from '../../models/stores/SymptomLogStore';
import {getCurrentCyclePhase, getRecentCompletedCycles, getPhaseName} from '../../models/stores/CycleDataStore';
import {DailyContext, FoodLog, SymptomLog, CompletedWorkout} from '../../models/index';

// ── Types (mirror Swift private structs) ─────────────────────────────────

interface FoodLogSnapshot {
  name: string;
  protein: number;
  carbs: number;
  fats: number;
  calories: number;
  mealType: string | null;
  tags: string[];
}

interface WorkoutSnapshot {
  routineName: string;
  durationSeconds: number;
  caloriesBurned: number;
}

interface TodayContext {
  sleepTime: string | null;
  wakeTime: string | null;
  sleepQuality: string | null;
  sleepDurationHours: number;
  steps: number;
  caloriesBurned: number;
  waterLitres: number;
  cyclePhase: string;
  cycleDay: number;
  foodLogs: FoodLogSnapshot[];
  symptoms: string[];
  completedWorkouts: WorkoutSnapshot[];
}

interface SevenDayPatterns {
  avgSleepHours: number;
  highGIMealCount: number;
  avgProteinPerMeal: number;
  totalWorkoutSessions: number;
  strengthSessions: number;
  recurringSymptoms: string[];
  avgSteps: number;
  avgWaterLitres: number;
}

// ── High-GI tags (mirrors highGITags in Swift) ────────────────────────────
const HIGH_GI_TAGS = new Set(['highGlycemic', 'insulinSpiking', 'highInsulinLoad']);

// ── BMI display names (mirrors BMICategory.displayName extension) ─────────
function bmiDisplayName(category: string): string {
  const map: Record<string, string> = {
    underweight: 'Underweight',
    normal: 'Normal weight',
    overweight: 'Overweight',
    obese: 'Obese',
  };
  return map[category] ?? category;
}

// ── Activity display names ────────────────────────────────────────────────
function activityDisplayName(level: string): string {
  const map: Record<string, string> = {
    sedentary: 'Sedentary',
    lightlyActive: 'Lightly Active',
    active: 'Active',
    veryActive: 'Very Active',
  };
  return map[level] ?? level;
}

// ── Diet pattern display names ────────────────────────────────────────────
function dietDisplayName(pattern: string): string {
  const map: Record<string, string> = {
    balanced: 'Balanced',
    highSugar: 'High Sugar',
    irregular: 'Irregular',
    unsure: 'Unsure',
  };
  return map[pattern] ?? pattern;
}

// ── Round to N decimal places (mirrors Double.rounded(toPlaces:)) ─────────
function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

// ── Sleep duration from time strings ─────────────────────────────────────
function sleepDurationHours(sleepTime: string | null, wakeTime: string | null): number {
  if (!sleepTime || !wakeTime) return 0;
  // Times stored as "HH:mm"
  const [sh, sm] = sleepTime.split(':').map(Number);
  let [wh, wm] = wakeTime.split(':').map(Number);
  // If wake is before sleep, it crossed midnight
  const sleepMins = sh * 60 + sm;
  let wakeMins = wh * 60 + wm;
  if (wakeMins <= sleepMins) wakeMins += 24 * 60;
  return round1((wakeMins - sleepMins) / 60);
}

// ── Date helpers ──────────────────────────────────────────────────────────
function formatDate(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toLocaleDateString('en-IN', {day: 'numeric', month: 'long', year: 'numeric'});
}

function getAge(dateOfBirth: string): number {
  const dob = new Date(dateOfBirth);
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
  return age;
}

// ── Main builder ──────────────────────────────────────────────────────────

/**
 * Build the AI context string. Mirrors SharedContextEngine.buildContext().
 * Called by AIBrain before every chat/meal/goals request.
 */
export async function buildContext(): Promise<string> {
  const [user, todayCtxRecord, sevenDayCtxRecords, cyclePhaseInfo] = await Promise.all([
    getUser(),
    getOrCreateTodayContext(),
    getLastNDaysContexts(7),
    getCurrentCyclePhase(),
  ]);

  const goals = user
    ? generateGoals({
        name: user.name,
        dateOfBirth: user.dateOfBirth,
        heightCm: user.heightCm,
        weightKg: user.weightKg,
        dietPattern: user.dietPattern as any,
        activityLevel: user.activityLevel as any,
        pcosPhenotype: user.pcosPhenotype as any,
      })
    : null;

  const todayCtx = await buildTodayContext(todayCtxRecord);
  const patterns = await buildSevenDayPatterns(sevenDayCtxRecords);

  return formatContext(user, goals, todayCtx, patterns, cyclePhaseInfo);
}

// ── Today context builder ─────────────────────────────────────────────────

async function buildTodayContext(ctx: DailyContext): Promise<TodayContext> {
  const [foodLogs, symptoms, workoutRecords] = await Promise.all([
    getFoodLogsForContext(ctx.id),
    getSymptomsForContext(ctx.id),
    ctx.completedWorkouts.fetch() as Promise<CompletedWorkout[]>,
  ]);

  const foodSnapshots: FoodLogSnapshot[] = foodLogs.map(fl => ({
    name: fl.name,
    protein: fl.proteinG,
    carbs: fl.carbsG,
    fats: fl.fatsG,
    calories: fl.calories,
    mealType: fl.mealType,
    tags: fl.tagsData ? tryParseJSON(fl.tagsData) : [],
  }));

  const symptomStrings = symptoms.map(
    s => `${s.symptomName} (${s.symptomCategory})`,
  );

  const workoutSnapshots: WorkoutSnapshot[] = workoutRecords.map(w => ({
    routineName: w.routineName,
    durationSeconds: w.durationSeconds,
    caloriesBurned: w.caloriesBurned ?? 0,
  }));

  const sleepHours = sleepDurationHours(ctx.sleepTime, ctx.wakeTime);

  return {
    sleepTime: ctx.sleepTime,
    wakeTime: ctx.wakeTime,
    sleepQuality: ctx.sleepQuality,
    sleepDurationHours: sleepHours,
    steps: ctx.steps ?? 0,
    caloriesBurned: ctx.caloriesBurned ?? 0,
    waterLitres: ctx.waterLitres ?? 0,
    cyclePhase: ctx.cyclePhase ?? 'Unknown',
    cycleDay: ctx.cycleDay ?? 0,
    foodLogs: foodSnapshots,
    symptoms: symptomStrings,
    completedWorkouts: workoutSnapshots,
  };
}

// ── 7-day patterns builder ────────────────────────────────────────────────

async function buildSevenDayPatterns(
  ctxRecords: DailyContext[],
): Promise<SevenDayPatterns> {
  if (ctxRecords.length === 0) {
    return {
      avgSleepHours: 0,
      highGIMealCount: 0,
      avgProteinPerMeal: 0,
      totalWorkoutSessions: 0,
      strengthSessions: 0,
      recurringSymptoms: [],
      avgSteps: 0,
      avgWaterLitres: 0,
    };
  }

  const ctxIds = ctxRecords.map(c => c.id);

  // Fetch all food logs and symptoms for the week in parallel
  const [allFoodLogs, symptomFreq] = await Promise.all([
    getFoodLogsForDates(ctxIds),
    getSymptomFrequency(ctxIds),
  ]);

  // Sleep average
  let totalSleepH = 0;
  let sleepDayCount = 0;
  for (const ctx of ctxRecords) {
    const h = sleepDurationHours(ctx.sleepTime, ctx.wakeTime);
    if (h > 0) {
      totalSleepH += h;
      sleepDayCount++;
    }
  }

  // High-GI count
  const highGICount = allFoodLogs.filter(fl => {
    const tags: string[] = fl.tagsData ? tryParseJSON(fl.tagsData) : [];
    return tags.some(t => HIGH_GI_TAGS.has(t));
  }).length;

  // Avg protein per meal
  const totalProtein = allFoodLogs.reduce((sum, fl) => sum + fl.proteinG, 0);
  const avgProteinPerMeal = allFoodLogs.length > 0
    ? round1(totalProtein / allFoodLogs.length)
    : 0;

  // Workout stats — fetch completed workouts for each context
  let totalWorkouts = 0;
  let strengthCount = 0;
  for (const ctx of ctxRecords) {
    const workouts = await (ctx.completedWorkouts.fetch() as Promise<CompletedWorkout[]>);
    totalWorkouts += workouts.length;
    for (const w of workouts) {
      const name = w.routineName.toLowerCase();
      if (!name.includes('cardio') && !name.includes('yoga') &&
          !name.includes('walk') && !name.includes('run')) {
        strengthCount++;
      }
    }
  }

  // Recurring symptoms (≥3 days out of 7 — mirrors Swift filter)
  const recurring = Object.entries(symptomFreq)
    .filter(([, count]) => count >= 3)
    .map(([name, count]) => `${name} (${count}/7 days)`)
    .sort();

  // Steps and water averages
  const avgSteps = Math.floor(
    ctxRecords.reduce((s, c) => s + (c.steps ?? 0), 0) / ctxRecords.length,
  );
  const avgWater = round1(
    ctxRecords.reduce((s, c) => s + (c.waterLitres ?? 0), 0) / ctxRecords.length,
  );

  return {
    avgSleepHours: sleepDayCount > 0 ? round1(totalSleepH / sleepDayCount) : 0,
    highGIMealCount: highGICount,
    avgProteinPerMeal,
    totalWorkoutSessions: totalWorkouts,
    strengthSessions: strengthCount,
    recurringSymptoms: recurring,
    avgSteps,
    avgWaterLitres: avgWater,
  };
}

// ── Format (mirrors format(user:goals:todayCtx:patterns:cycleInfo:)) ───────

function formatContext(
  user: any | null,
  goals: any | null,
  todayCtx: TodayContext,
  patterns: SevenDayPatterns,
  cyclePhaseInfo: any | null,
): string {
  // ── Profile block ─────────────────────────────────────────────────────
  let profileBlock: string;
  if (user) {
    const bmi = calculateBMI(user.weightKg, user.heightCm);
    const bmiCat = getBMICategory(bmi);
    const age = getAge(user.dateOfBirth);
    profileBlock = `User: ${user.name}, Age ${age}, BMI ${bmi.toFixed(1)} (${bmiDisplayName(bmiCat)}), PCOS ${user.pcosPhenotype.replace('type', 'Type ')}, ${activityDisplayName(user.activityLevel)}, ${dietDisplayName(user.dietPattern)} diet`;
  } else {
    profileBlock = 'User: No profile';
  }

  // ── Goals block ───────────────────────────────────────────────────────
  const goalsBlock = goals
    ? `Targets: ${goals.diet.dailyCalories}kcal | P${goals.diet.proteinGrams}g C${goals.diet.carbsGrams}g F${goals.diet.fatsGrams}g | ${goals.workout.workoutMinutesPerDay}min workout | ${goals.sleep.sleepHours}h sleep`
    : 'Targets: unavailable';

  // ── Cycle block — calendar date so model never does arithmetic ─────────
  let nextStr: string;
  if (!cyclePhaseInfo) {
    nextStr = 'cannot be predicted yet — not enough cycle history logged';
  } else if (cyclePhaseInfo.daysUntilNextPeriod === 0) {
    nextStr = `predicted to start TODAY (${formatDate(0)})`;
  } else if (cyclePhaseInfo.daysUntilNextPeriod < 0) {
    const abs = Math.abs(cyclePhaseInfo.daysUntilNextPeriod);
    nextStr = `is ${abs} days late (was expected ${formatDate(cyclePhaseInfo.daysUntilNextPeriod)})`;
  } else {
    nextStr = `predicted on ${formatDate(cyclePhaseInfo.daysUntilNextPeriod)} — that is ${cyclePhaseInfo.daysUntilNextPeriod} days from today`;
  }

  const avgCycleNote = cyclePhaseInfo?.cycleLength
    ? ` Average cycle length: ${cyclePhaseInfo.cycleLength} days.`
    : '';

  const phaseName = cyclePhaseInfo ? getPhaseName(cyclePhaseInfo.phase) : 'Unknown';
  const cycleBlock =
    `Current cycle day: ${cyclePhaseInfo?.day ?? 0} (she is on day ${cyclePhaseInfo?.day ?? 0} of her current cycle — NOT the next period date).\n` +
    `Current phase: ${phaseName}.\n` +
    `Next period: ${nextStr}.${avgCycleNote}`;

  // ── Today block ───────────────────────────────────────────────────────
  const foods = todayCtx.foodLogs;
  const totalP = Math.round(foods.reduce((s, f) => s + f.protein, 0));
  const totalC = Math.round(foods.reduce((s, f) => s + f.carbs, 0));
  const totalFat = Math.round(foods.reduce((s, f) => s + f.fats, 0));
  const totalCal = Math.round(foods.reduce((s, f) => s + f.calories, 0));
  const allMealNames = foods.map(f => f.name).join(', ') || 'none';
  const sleepStr = todayCtx.sleepDurationHours > 0
    ? `${todayCtx.sleepDurationHours.toFixed(1)}h`
    : 'not logged';
  const workoutStr = todayCtx.completedWorkouts.length === 0
    ? 'none'
    : todayCtx.completedWorkouts.map(w => w.routineName).join(', ');
  const symptomsStr = todayCtx.symptoms.length === 0
    ? 'none'
    : todayCtx.symptoms.join(', ');

  // Targets — rounded to nearest 5 (mirrors Swift rounding for UI consistency)
  const goalP = goals ? Math.round(goals.diet.startingProteinGrams / 5) * 5 : 0;
  const goalC = goals ? Math.round(goals.diet.startingCarbsGrams / 5) * 5 : 0;
  const goalF = goals ? Math.round(goals.diet.startingFatsGrams / 5) * 5 : 0;
  const goalCal = goals ? Math.round(goals.diet.dailyCalories / 10) * 10 : 0;

  const proteinGap = Math.max(0, goalP - totalP);
  const carbsGap = Math.max(0, goalC - totalC);
  const fatsGap = Math.max(0, goalF - totalFat);
  const calorieGap = Math.max(0, goalCal - totalCal);

  const todayBlock =
    `Today Logs:\n` +
    `- Protein: ${totalP}g (Goal: ${goalP}g, Gap: ${proteinGap}g)\n` +
    `- Carbs: ${totalC}g (Goal: ${goalC}g, Gap: ${carbsGap}g)\n` +
    `- Fats: ${totalFat}g (Goal: ${goalF}g, Gap: ${fatsGap}g)\n` +
    `- Calories: ${totalCal}kcal (Goal: ${goalCal}kcal, Gap: ${calorieGap}kcal)\n` +
    `Meals logged today: ${allMealNames}.\n` +
    `Sleep: ${sleepStr}. Steps: ${todayCtx.steps}. Workout: ${workoutStr}.\n` +
    `Symptoms today: ${symptomsStr}`;

  // ── 7-day patterns block ──────────────────────────────────────────────
  const targetSleep = goals?.sleep.sleepHours ?? 8.0;
  const patternsBlock =
    `7-day: avg sleep ${patterns.avgSleepHours}h (target ${targetSleep}h), ` +
    `${patterns.highGIMealCount} high-GI meals, ` +
    `${patterns.totalWorkoutSessions} workouts (${patterns.strengthSessions} strength).\n` +
    `Recurring symptoms: ${patterns.recurringSymptoms.length === 0 ? 'none' : patterns.recurringSymptoms.join(', ')}`;

  return [profileBlock, goalsBlock, cycleBlock, todayBlock, patternsBlock].join('\n');
}

// ── Utility ───────────────────────────────────────────────────────────────

function tryParseJSON(str: string): string[] {
  try {
    const parsed = JSON.parse(str);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
