/**
 * WatermelonDB Models — replaces CoreData NSManagedObject subclasses.
 *
 * Each class = one CDEntity+CoreDataClass.swift
 * @field('column_name') = @NSManaged var propertyName
 * @relation('table', 'fk_col') = CoreData relationship
 *
 * These are the typed data objects passed throughout the app.
 */

import {Model, Q} from '@nozbe/watermelondb';
import {field, date, readonly, relation, children} from '@nozbe/watermelondb/decorators';

// ── User ──────────────────────────────────────────────────────────────────
// Replaces CDUser+CoreDataClass.swift
export class User extends Model {
  static table = 'users';

  @field('name') name!: string;
  @field('date_of_birth') dateOfBirth!: string;
  @field('height_cm') heightCm!: number;
  @field('weight_kg') weightKg!: number;
  @field('diet_pattern') dietPattern!: string;
  @field('activity_level') activityLevel!: string;
  @field('pcos_phenotype') pcosPhenotype!: string;
  @readonly @date('created_at') createdAt!: Date;
  @date('updated_at') updatedAt!: Date;
}

// ── CycleData ─────────────────────────────────────────────────────────────
// Replaces CDCycleData+CoreDataClass.swift
export class CycleData extends Model {
  static table = 'cycle_data';

  @field('start_date') startDate!: string;
  @field('end_date') endDate!: string | null;
  @field('cycle_length') cycleLength!: number | null;
  @field('is_ovulation_confirmed') isOvulationConfirmed!: boolean;
  @field('notes') notes!: string | null;
  @readonly @date('created_at') createdAt!: Date;
  @date('updated_at') updatedAt!: Date;
}

// ── DailyContext ───────────────────────────────────────────────────────────
// Replaces CDDailyContext+CoreDataClass.swift
// Central hub — child collections accessed via .foodLogs, .symptomLogs, etc.
export class DailyContext extends Model {
  static table = 'daily_contexts';
  static associations = {
    food_logs: {type: 'has_many' as const, foreignKey: 'daily_context_id'},
    symptom_logs: {type: 'has_many' as const, foreignKey: 'daily_context_id'},
    completed_workouts: {type: 'has_many' as const, foreignKey: 'daily_context_id'},
  };

  @field('date') date!: string; // YYYY-MM-DD
  @field('sleep_time') sleepTime!: string | null;
  @field('wake_time') wakeTime!: string | null;
  @field('sleep_quality') sleepQuality!: string | null;
  @field('sleep_duration_hours') sleepDurationHours!: number | null;
  @field('steps') steps!: number | null;
  @field('calories_burned') caloriesBurned!: number | null;
  @field('water_litres') waterLitres!: number | null;
  @field('cycle_phase') cyclePhase!: string | null;
  @field('cycle_day') cycleDay!: number | null;
  @field('stress_level') stressLevel!: number | null;
  @readonly @date('created_at') createdAt!: Date;
  @date('updated_at') updatedAt!: Date;

  // Reactive child collections (like CoreData NSSet relationships)
  @children('food_logs') foodLogs!: any;
  @children('symptom_logs') symptomLogs!: any;
  @children('completed_workouts') completedWorkouts!: any;
}

// ── FoodLog ────────────────────────────────────────────────────────────────
// Replaces CDFoodLog+CoreDataClass.swift
export class FoodLog extends Model {
  static table = 'food_logs';
  static associations = {
    daily_contexts: {type: 'belongs_to' as const, key: 'daily_context_id'},
    food_tags: {type: 'has_many' as const, foreignKey: 'food_log_id'},
  };

  @field('daily_context_id') dailyContextId!: string;
  @field('name') name!: string;
  @field('protein_g') proteinG!: number;
  @field('carbs_g') carbsG!: number;
  @field('fats_g') fatsG!: number;
  @field('fibre_g') fibreG!: number | null;
  @field('calories') calories!: number;
  @field('serving_size') servingSize!: string | null;
  @field('meal_type') mealType!: string | null;
  @date('logged_at') loggedAt!: Date;
  @field('tags_data') tagsData!: string | null;
  @readonly @date('created_at') createdAt!: Date;
  @date('updated_at') updatedAt!: Date;

  @relation('daily_contexts', 'daily_context_id') dailyContext!: DailyContext;
  @children('food_tags') tags!: any;
}

// ── SymptomLog ─────────────────────────────────────────────────────────────
// Replaces CDSymptomLog+CoreDataClass.swift
export class SymptomLog extends Model {
  static table = 'symptom_logs';
  static associations = {
    daily_contexts: {type: 'belongs_to' as const, key: 'daily_context_id'},
  };

  @field('daily_context_id') dailyContextId!: string;
  @field('symptom_name') symptomName!: string;
  @field('symptom_category') symptomCategory!: string;
  @field('severity') severity!: number | null;
  @readonly @date('created_at') createdAt!: Date;
  @date('updated_at') updatedAt!: Date;

  @relation('daily_contexts', 'daily_context_id') dailyContext!: DailyContext;
}

// ── CompletedWorkout ────────────────────────────────────────────────────────
// Replaces CDCompletedWorkout+CoreDataClass.swift
export class CompletedWorkout extends Model {
  static table = 'completed_workouts';
  static associations = {
    daily_contexts: {type: 'belongs_to' as const, key: 'daily_context_id'},
    workout_exercises: {type: 'has_many' as const, foreignKey: 'completed_workout_id'},
  };

  @field('daily_context_id') dailyContextId!: string;
  @field('routine_name') routineName!: string;
  @field('routine_category') routineCategory!: string | null;
  @field('duration_seconds') durationSeconds!: number;
  @field('calories_burned') caloriesBurned!: number | null;
  @field('avg_heart_rate') avgHeartRate!: number | null;
  @date('completed_at') completedAt!: Date;
  @readonly @date('created_at') createdAt!: Date;
  @date('updated_at') updatedAt!: Date;

  @relation('daily_contexts', 'daily_context_id') dailyContext!: DailyContext;
  @children('workout_exercises') exercises!: any;
}

// ── WorkoutExercise ────────────────────────────────────────────────────────
// Replaces CDWorkoutExercise+CoreDataClass.swift
export class WorkoutExercise extends Model {
  static table = 'workout_exercises';
  static associations = {
    completed_workouts: {type: 'belongs_to' as const, key: 'completed_workout_id'},
  };

  @field('completed_workout_id') completedWorkoutId!: string;
  @field('name') name!: string;
  @field('sets_completed') setsCompleted!: number;
  @field('reps_per_set') repsPerSet!: number;
  @field('weight_kg') weightKg!: number | null;
  @field('rest_seconds') restSeconds!: number | null;
  @readonly @date('created_at') createdAt!: Date;
  @date('updated_at') updatedAt!: Date;

  @relation('completed_workouts', 'completed_workout_id') completedWorkout!: CompletedWorkout;
}

// ── Routine ────────────────────────────────────────────────────────────────
// Replaces CDRoutine+CoreDataClass.swift
export class Routine extends Model {
  static table = 'routines';
  static associations = {
    routine_exercises: {type: 'has_many' as const, foreignKey: 'routine_id'},
  };

  @field('name') name!: string;
  @field('category') category!: string;
  @field('is_custom') isCustom!: boolean;
  @field('recommended_phase') recommendedPhase!: string | null;
  @field('estimated_duration_minutes') estimatedDurationMinutes!: number | null;
  @readonly @date('created_at') createdAt!: Date;
  @date('updated_at') updatedAt!: Date;

  @children('routine_exercises') exercises!: any;
}

// ── RoutineExercise ─────────────────────────────────────────────────────────
// Replaces CDRoutineExercise+CoreDataClass.swift
export class RoutineExercise extends Model {
  static table = 'routine_exercises';
  static associations = {
    routines: {type: 'belongs_to' as const, key: 'routine_id'},
  };

  @field('routine_id') routineId!: string;
  @field('name') name!: string;
  @field('sets') sets!: number;
  @field('reps') reps!: number;
  @field('rest_seconds') restSeconds!: number;
  @field('sort_order') sortOrder!: number;
  @field('notes') notes!: string | null;
  @readonly @date('created_at') createdAt!: Date;
  @date('updated_at') updatedAt!: Date;

  @relation('routines', 'routine_id') routine!: Routine;
}

// ── CustomFood ─────────────────────────────────────────────────────────────
// Replaces CDCustomFood+CoreDataClass.swift
export class CustomFood extends Model {
  static table = 'custom_foods';

  @field('name') name!: string;
  @field('protein_g') proteinG!: number;
  @field('carbs_g') carbsG!: number;
  @field('fats_g') fatsG!: number;
  @field('fibre_g') fibreG!: number | null;
  @field('calories') calories!: number;
  @field('serving_size') servingSize!: string | null;
  @field('serving_unit') servingUnit!: string | null;
  @field('is_indian_food') isIndianFood!: boolean;
  @readonly @date('created_at') createdAt!: Date;
  @date('updated_at') updatedAt!: Date;
}

// ── ChatMessage ────────────────────────────────────────────────────────────
// Replaces CDChatMessage+CoreDataClass.swift
export class ChatMessage extends Model {
  static table = 'chat_messages';

  @field('role') role!: 'user' | 'assistant' | 'system';
  @field('content') content!: string;
  @date('sent_at') sentAt!: Date;
  @field('is_error') isError!: boolean;
  @field('engine_used') engineUsed!: string | null;
  @readonly @date('created_at') createdAt!: Date;
  @date('updated_at') updatedAt!: Date;
}

// ── FoodTag ────────────────────────────────────────────────────────────────
// Replaces CDFoodTag+CoreDataClass.swift
export class FoodTag extends Model {
  static table = 'food_tags';
  static associations = {
    food_logs: {type: 'belongs_to' as const, key: 'food_log_id'},
  };

  @field('food_log_id') foodLogId!: string;
  @field('tag_name') tagName!: string;
  @readonly @date('created_at') createdAt!: Date;
  @date('updated_at') updatedAt!: Date;

  @relation('food_logs', 'food_log_id') foodLog!: FoodLog;
}
