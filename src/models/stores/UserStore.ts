/**
 * UserStore — replaces CDUser CoreData operations + GoalEngine from UserModel.swift.
 *
 * UPDATED to match the current UserModel.swift (commit: "Remove dead code files and warnings"):
 * - DietPattern enum matches iOS exactly: balanced/highSugar/irregular/unsure
 * - fatPct removed as explicit variable; always computed as remainder (1 - carb - protein)
 * - Full 5-step GoalEngine ported: TDEE → macro grid → diet nudge → gram conversion → ramp-up
 *   This is a 1:1 algorithmic port from the Swift GoalEngine struct.
 */

import {database} from '../database';
import {User} from '../index';

const users = database.collections.get<User>('users');

// ── Enums (match iOS UserModel.swift exactly) ────────────────────────────

export type DietPattern = 'balanced' | 'highSugar' | 'irregular' | 'unsure';
export type ActivityLevel = 'sedentary' | 'lightlyActive' | 'active' | 'veryActive';
export type PCOSPhenotype = 'typeA' | 'typeB' | 'typeC' | 'typeD' | 'unknown';
export type BMICategory = 'underweight' | 'normal' | 'overweight' | 'obese';

// ── Display label maps (mirrors init(rawString:) in Swift) ───────────────

export const DIET_PATTERN_LABELS: Record<string, DietPattern> = {
  'Balanced Diet': 'balanced',
  'Frequent Sugar': 'highSugar',
  'Irregular Meals': 'irregular',
  'Unsure': 'unsure',
};

export const ACTIVITY_LEVEL_LABELS: Record<string, ActivityLevel> = {
  'Sedentary Type': 'sedentary',
  'Light Movements': 'lightlyActive',
  'Regular Movements': 'active',
  'Very active on most days': 'veryActive',
};

export const PHENOTYPE_LABELS: Record<string, PCOSPhenotype> = {
  'Type A': 'typeA',
  'Type B': 'typeB',
  'Type C': 'typeC',
  'Type D': 'typeD',
  "I Don't Know": 'unknown',
};

// ── Goal model types (mirror DietGoals/WorkoutGoals/SleepGoals structs) ──

export interface DietGoals {
  dailyCalories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatsGrams: number;
  startingProteinGrams: number;
  startingCarbsGrams: number;
  startingFatsGrams: number;
}

export interface WorkoutGoals {
  workoutMinutesPerDay: number;
  caloriesBurnedPerDay: number;
  stepsPerDay: number;
  startingMinutesPerDay: number;
  startingStepsPerDay: number;
}

export interface SleepGoals {
  sleepHours: number;
  bedtimeRecommendation: string;
}

export interface UserGoals {
  diet: DietGoals;
  workout: WorkoutGoals;
  sleep: SleepGoals;
  rampUpNote: string;
}

// ── UserProfile for CRUD ──────────────────────────────────────────────────

export interface UserProfile {
  name: string;
  dateOfBirth: string; // YYYY-MM-DD
  heightCm: number;
  weightKg: number;
  dietPattern: DietPattern;
  activityLevel: ActivityLevel;
  pcosPhenotype: PCOSPhenotype;
}

// ── CRUD ──────────────────────────────────────────────────────────────────

export async function createUser(profile: UserProfile): Promise<User> {
  return await database.write(async () => {
    return await users.create(record => {
      record.name = profile.name;
      record.dateOfBirth = profile.dateOfBirth;
      record.heightCm = profile.heightCm;
      record.weightKg = profile.weightKg;
      record.dietPattern = profile.dietPattern;
      record.activityLevel = profile.activityLevel;
      record.pcosPhenotype = profile.pcosPhenotype;
    });
  });
}

export async function getUser(): Promise<User | null> {
  const all = await users.query().fetch();
  return all.length > 0 ? all[0] : null;
}

export async function updateUser(
  userId: string,
  updates: Partial<UserProfile>,
): Promise<void> {
  const record = await users.find(userId);
  await database.write(async () => {
    await record.update(r => {
      if (updates.name !== undefined) r.name = updates.name;
      if (updates.heightCm !== undefined) r.heightCm = updates.heightCm;
      if (updates.weightKg !== undefined) r.weightKg = updates.weightKg;
      if (updates.dietPattern !== undefined) r.dietPattern = updates.dietPattern;
      if (updates.activityLevel !== undefined) r.activityLevel = updates.activityLevel;
      if (updates.pcosPhenotype !== undefined) r.pcosPhenotype = updates.pcosPhenotype;
    });
  });
}

// ── BMI helpers ───────────────────────────────────────────────────────────

export function calculateBMI(weightKg: number, heightCm: number): number {
  const h = heightCm / 100;
  return Math.round((weightKg / (h * h)) * 10) / 10;
}

export function getBMICategory(bmi: number): BMICategory {
  if (bmi < 18.5) return 'underweight';
  if (bmi < 25) return 'normal';
  if (bmi < 30) return 'overweight';
  return 'obese';
}

// ── GoalEngine (1:1 port of GoalEngine.swift + dietGoals/workoutGoals/sleepGoals) ──

interface ComputedProfile {
  weightKg: number;
  heightCm: number;
  age: number;
  phenotype: PCOSPhenotype;
  bmiCategory: BMICategory;
  activityLevel: ActivityLevel;
  dietPattern: DietPattern;
}

function getAge(dateOfBirth: string): number {
  const dob = new Date(dateOfBirth);
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
  return age;
}

/** Mifflin-St Jeor BMR — female formula. Source: UserModel.swift */
function bmr(p: ComputedProfile): number {
  return 10.0 * p.weightKg + 6.25 * p.heightCm - 5.0 * p.age - 161.0;
}

/** TDEE = BMR × PAL. PAL values from ESHRE PCOS Guidelines 2023. */
function tdee(p: ComputedProfile): number {
  const pal: Record<ActivityLevel, number> = {
    sedentary: 1.200,
    lightlyActive: 1.375,
    active: 1.550,
    veryActive: 1.725,
  };
  return bmr(p) * pal[p.activityLevel];
}

function workoutReadiness(level: ActivityLevel): number {
  return {veryActive: 1.00, active: 0.90, lightlyActive: 0.70, sedentary: 0.55}[level];
}

function dietReadiness(pattern: DietPattern): number {
  return {balanced: 1.00, unsure: 1.00, highSugar: 0.85, irregular: 0.80}[pattern];
}

// ── Step 1-5 Diet Goals (mirrors dietGoals(for:) in UserModel.swift) ─────

function computeDietGoals(p: ComputedProfile): DietGoals {
  // Step 1: Calorie target
  const rawCalories =
    p.bmiCategory === 'underweight' ? tdee(p) + 150 :
    p.bmiCategory === 'normal'      ? tdee(p) :
    p.bmiCategory === 'overweight'  ? tdee(p) - 300 :
    /* obese */                       tdee(p) - 500;
  const dailyCalories = Math.max(1200, rawCalories);

  // Step 2: Macro % split (phenotype × BMI grid)
  // fatPct removed as explicit variable — computed as remainder (matches updated Swift)
  let carbPct: number;
  let proteinPct: number;

  const ph = p.phenotype;
  const bmi = p.bmiCategory;

  if ((ph === 'typeA' || ph === 'typeB') && (bmi === 'obese' || bmi === 'overweight')) {
    carbPct = 0.25; proteinPct = 0.30;
  } else if ((ph === 'typeA' || ph === 'typeB') && (bmi === 'normal' || bmi === 'underweight')) {
    carbPct = 0.35; proteinPct = 0.28;
  } else if (ph === 'typeC' && (bmi === 'obese' || bmi === 'overweight')) {
    carbPct = 0.32; proteinPct = 0.27;
  } else if (ph === 'typeC' && (bmi === 'normal' || bmi === 'underweight')) {
    carbPct = 0.42; proteinPct = 0.23;
  } else if (ph === 'typeD' && (bmi === 'obese' || bmi === 'overweight')) {
    carbPct = 0.35; proteinPct = 0.25;
  } else {
    // typeD normal/underweight + unknown — default
    carbPct = 0.42; proteinPct = 0.23;
  }

  // Step 3: Diet-pattern nudge
  if (p.dietPattern === 'highSugar') {
    carbPct -= 0.05;
    proteinPct += 0.03;
  } else if (p.dietPattern === 'irregular') {
    carbPct -= 0.02;
    proteinPct += 0.02;
  }

  // Clamp to physiologically safe ranges
  const finalCarbPct = Math.min(0.55, Math.max(0.20, carbPct));
  const finalProteinPct = Math.min(0.40, Math.max(0.20, proteinPct));
  // Fat is always the remainder — mirrors updated Swift (fatPct removed as explicit var)
  const finalFatPct = Math.max(0.25, 1.0 - finalCarbPct - finalProteinPct);

  // Step 4: Convert % → grams (Protein=4kcal/g, Carbs=4kcal/g, Fat=9kcal/g)
  const protein = Math.floor(dailyCalories * finalProteinPct / 4.0);
  const carbs   = Math.floor(dailyCalories * finalCarbPct / 4.0);
  const fats    = Math.floor(dailyCalories * finalFatPct / 9.0);

  // Step 5: Apply diet-readiness ramp-up
  const r = dietReadiness(p.dietPattern);
  return {
    dailyCalories: Math.round(dailyCalories),
    proteinGrams: protein,
    carbsGrams: carbs,
    fatsGrams: fats,
    startingProteinGrams: Math.floor(protein * r),
    startingCarbsGrams: Math.floor(carbs * r),
    startingFatsGrams: Math.floor(fats * r),
  };
}

// ── Workout Goals (mirrors workoutGoals(for:) in UserModel.swift) ─────────

function computeWorkoutGoals(p: ComputedProfile): WorkoutGoals {
  // Step 1: Base from activity level
  let minutes: number;
  let steps: number;

  switch (p.activityLevel) {
    case 'sedentary':     minutes = 20; steps = 4000;  break;
    case 'lightlyActive': minutes = 30; steps = 6000;  break;
    case 'active':        minutes = 40; steps = 8000;  break;
    case 'veryActive':    minutes = 50; steps = 10000; break;
  }

  // Step 2: BMI adjustments
  if (p.bmiCategory === 'overweight') {
    minutes += 10; steps += 2000;
  } else if (p.bmiCategory === 'obese') {
    steps = Math.max(steps, 6000);
    minutes = Math.min(minutes + 10, 45);
  } else if (p.bmiCategory === 'underweight') {
    minutes = Math.min(minutes, 30);
    steps = Math.min(steps, 6000);
  }

  // Step 3: Phenotype adjustments
  if (p.phenotype === 'typeA') {
    minutes = Math.min(minutes + 5, 60);
    steps += 1000;
  } else if (p.phenotype === 'typeB') {
    minutes = Math.min(minutes, 40);
    steps = Math.min(steps, 8000);
  }

  // Step 4: Calorie burn estimate (MET proxy)
  const met = (p.activityLevel === 'sedentary' || p.activityLevel === 'lightlyActive') ? 3.5 :
              p.activityLevel === 'active' ? 5.0 : 7.0;
  const caloriesBurned = Math.floor(met * p.weightKg * (minutes / 60.0));

  // Step 5: Ramp-up
  const w = workoutReadiness(p.activityLevel);
  return {
    workoutMinutesPerDay: minutes,
    caloriesBurnedPerDay: caloriesBurned,
    stepsPerDay: steps,
    startingMinutesPerDay: Math.max(10, Math.floor(minutes * w)),
    startingStepsPerDay: Math.max(2000, Math.floor(steps * w)),
  };
}

// ── Sleep Goals (mirrors sleepGoals(for:) in UserModel.swift) ────────────

function computeSleepGoals(p: ComputedProfile): SleepGoals {
  let sleepHours: number;
  let recommendation: string;

  switch (p.phenotype) {
    case 'typeA':
      sleepHours = 8.5;
      recommendation = 'Prioritise 8–9 hours. Deep sleep is when cortisol clears and insulin sensitivity resets — both critical for Type A. Keep a strict wake time even on weekends.';
      break;
    case 'typeB':
      sleepHours = 8.0;
      recommendation = 'Consistent bed and wake times stabilise your adrenal rhythm. Irregular sleep directly raises adrenal androgens in Type B — treat sleep timing as part of your treatment.';
      break;
    case 'typeC':
      sleepHours = 7.5;
      recommendation = 'Aim for 7–8 hours with a consistent schedule. Avoid late-night eating, as it disrupts the insulin-cortisol rhythm overnight.';
      break;
    case 'typeD':
      sleepHours = 7.5;
      recommendation = 'Focus on stress reduction and a steady bedtime. Chronic stress worsens anovulation even without elevated androgens — quality sleep is a key regulator.';
      break;
    default:
      sleepHours = 8.0;
      recommendation = 'Aim for 7.5–8.5 hours with consistent timing. Irregular sleep disrupts reproductive hormones regardless of PCOS type.';
  }

  // Age guard — adolescents need 9+ hours
  if (p.age < 20) {
    sleepHours = Math.max(sleepHours, 9.0);
    recommendation += ' As a teenager, aim for 9–10 hours — your hormonal system is still maturing and needs the extra recovery.';
  }

  // Obesity sleep-apnoea note
  if (p.bmiCategory === 'obese') {
    recommendation += ' If you snore or wake unrefreshed, discuss sleep apnoea screening with your doctor — it\'s common in PCOS and worsens insulin resistance.';
  }

  return {sleepHours, bedtimeRecommendation: recommendation};
}

// ── Ramp-up note (mirrors rampUpNote(for:) in UserModel.swift) ───────────

function rampUpNote(p: ComputedProfile): string {
  const activityRamped = p.activityLevel === 'sedentary' || p.activityLevel === 'lightlyActive';
  const dietRamped = p.dietPattern === 'irregular' || p.dietPattern === 'highSugar';

  if (activityRamped && dietRamped) {
    return 'Your goals are set to a gentler starting level because both your current activity and eating patterns suggest a gradual approach will be more sustainable. Expect your daily targets to increase every 2–3 weeks as your habits build.';
  } else if (activityRamped) {
    return 'Your workout targets start a little lower than the ideal to help you build a lasting habit. They\'ll progress upward as your fitness grows.';
  } else if (dietRamped) {
    return 'Your nutrition targets are slightly eased for the first few weeks to give your body time to adjust. They\'ll move toward the full PCOS-optimised goal as your eating patterns stabilise.';
  }
  return '';
}

// ── Public GoalEngine entry point ─────────────────────────────────────────

/** Generate all goals for a user. Mirrors GoalEngine.generateGoals(for:) */
export function generateGoals(profile: UserProfile): UserGoals {
  const bmi = calculateBMI(profile.weightKg, profile.heightCm);
  const p: ComputedProfile = {
    weightKg: profile.weightKg,
    heightCm: profile.heightCm,
    age: getAge(profile.dateOfBirth),
    phenotype: profile.pcosPhenotype,
    bmiCategory: getBMICategory(bmi),
    activityLevel: profile.activityLevel,
    dietPattern: profile.dietPattern,
  };

  return {
    diet: computeDietGoals(p),
    workout: computeWorkoutGoals(p),
    sleep: computeSleepGoals(p),
    rampUpNote: rampUpNote(p),
  };
}
