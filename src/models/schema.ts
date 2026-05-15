/**
 * WatermelonDB Schema — replaces PCOS_App.xcdatamodeld
 *
 * Maps all 12 CoreData entities to WatermelonDB tables.
 * Each `tableSchema` = one CoreData entity.
 * Each `column` = one CoreData attribute (relationships use a _id foreign key column).
 *
 * schemaVersion must be incremented whenever columns are added/removed.
 * WatermelonDB will then run the corresponding migration automatically.
 */

import {appSchema, tableSchema} from '@nozbe/watermelondb';

export const schema = appSchema({
  version: 1,
  tables: [
    // ── CDUser ────────────────────────────────────────────────────────────
    // Stores the onboarded user's profile. One record per app install.
    tableSchema({
      name: 'users',
      columns: [
        {name: 'name', type: 'string'},
        {name: 'date_of_birth', type: 'string'}, // ISO date string
        {name: 'height_cm', type: 'number'},
        {name: 'weight_kg', type: 'number'},
        {name: 'diet_pattern', type: 'string'}, // balanced | highSugar | irregular | unsure
        {name: 'activity_level', type: 'string'}, // sedentary, light, moderate, active
        {name: 'pcos_phenotype', type: 'string'}, // A, B, C, D
        {name: 'created_at', type: 'number'}, // timestamp
        {name: 'updated_at', type: 'number'},
      ],
    }),

    // ── CDCycleData ────────────────────────────────────────────────────────
    // One row per menstrual cycle. Used by PeriodPredictionEngine.
    tableSchema({
      name: 'cycle_data',
      columns: [
        {name: 'start_date', type: 'string'}, // ISO date
        {name: 'end_date', type: 'string', isOptional: true}, // null if period still ongoing
        {name: 'cycle_length', type: 'number', isOptional: true}, // calculated on end_date set
        {name: 'is_ovulation_confirmed', type: 'boolean'},
        {name: 'notes', type: 'string', isOptional: true},
        {name: 'created_at', type: 'number'},
        {name: 'updated_at', type: 'number'},
      ],
    }),

    // ── CDDailyContext ─────────────────────────────────────────────────────
    // One row per calendar day. The central hub — food logs, symptoms, and
    // completed workouts all link back here via daily_context_id.
    // Mirrors CDDailyContext which is the parent entity in CoreData.
    tableSchema({
      name: 'daily_contexts',
      columns: [
        {name: 'date', type: 'string'}, // ISO date (YYYY-MM-DD), unique per day
        {name: 'sleep_time', type: 'string', isOptional: true}, // "22:30"
        {name: 'wake_time', type: 'string', isOptional: true}, // "06:30"
        {name: 'sleep_quality', type: 'string', isOptional: true}, // poor/fair/good/excellent
        {name: 'sleep_duration_hours', type: 'number', isOptional: true},
        {name: 'steps', type: 'number', isOptional: true},
        {name: 'calories_burned', type: 'number', isOptional: true},
        {name: 'water_litres', type: 'number', isOptional: true},
        {name: 'cycle_phase', type: 'string', isOptional: true}, // menstrual/follicular/ovulation/luteal
        {name: 'cycle_day', type: 'number', isOptional: true},
        {name: 'stress_level', type: 'number', isOptional: true}, // 1-5
        {name: 'created_at', type: 'number'},
        {name: 'updated_at', type: 'number'},
      ],
    }),

    // ── CDFoodLog ──────────────────────────────────────────────────────────
    // One row per food entry logged by the user.
    // Linked to a daily_context via daily_context_id (foreign key).
    tableSchema({
      name: 'food_logs',
      columns: [
        {name: 'daily_context_id', type: 'string', isIndexed: true}, // FK → daily_contexts
        {name: 'name', type: 'string'},
        {name: 'protein_g', type: 'number'},
        {name: 'carbs_g', type: 'number'},
        {name: 'fats_g', type: 'number'},
        {name: 'fibre_g', type: 'number', isOptional: true},
        {name: 'calories', type: 'number'},
        {name: 'serving_size', type: 'string', isOptional: true}, // "1 cup", "100g"
        {name: 'meal_type', type: 'string', isOptional: true}, // breakfast/lunch/dinner/snack
        {name: 'logged_at', type: 'number'}, // timestamp of when logged
        {name: 'tags_data', type: 'string', isOptional: true}, // JSON array of tag strings
        {name: 'created_at', type: 'number'},
        {name: 'updated_at', type: 'number'},
      ],
    }),

    // ── CDSymptomLog ───────────────────────────────────────────────────────
    // One row per symptom logged. Multiple symptoms per day possible.
    tableSchema({
      name: 'symptom_logs',
      columns: [
        {name: 'daily_context_id', type: 'string', isIndexed: true}, // FK → daily_contexts
        {name: 'symptom_name', type: 'string'}, // e.g. "Cramps", "Bloating", "Fatigue"
        {name: 'symptom_category', type: 'string'}, // physical/emotional/skin/hair
        {name: 'severity', type: 'number', isOptional: true}, // 1-5
        {name: 'created_at', type: 'number'},
        {name: 'updated_at', type: 'number'},
      ],
    }),

    // ── CDCompletedWorkout ─────────────────────────────────────────────────
    // One row per completed workout session.
    tableSchema({
      name: 'completed_workouts',
      columns: [
        {name: 'daily_context_id', type: 'string', isIndexed: true}, // FK → daily_contexts
        {name: 'routine_name', type: 'string'},
        {name: 'routine_category', type: 'string', isOptional: true}, // yoga/hiit/strength/etc
        {name: 'duration_seconds', type: 'number'},
        {name: 'calories_burned', type: 'number', isOptional: true},
        {name: 'avg_heart_rate', type: 'number', isOptional: true},
        {name: 'completed_at', type: 'number'}, // timestamp
        {name: 'created_at', type: 'number'},
        {name: 'updated_at', type: 'number'},
      ],
    }),

    // ── CDWorkoutExercise ──────────────────────────────────────────────────
    // Individual exercises within a completed workout.
    tableSchema({
      name: 'workout_exercises',
      columns: [
        {name: 'completed_workout_id', type: 'string', isIndexed: true}, // FK → completed_workouts
        {name: 'name', type: 'string'},
        {name: 'sets_completed', type: 'number'},
        {name: 'reps_per_set', type: 'number'},
        {name: 'weight_kg', type: 'number', isOptional: true},
        {name: 'rest_seconds', type: 'number', isOptional: true},
        {name: 'created_at', type: 'number'},
        {name: 'updated_at', type: 'number'},
      ],
    }),

    // ── CDRoutine ──────────────────────────────────────────────────────────
    // Saved workout routines (predefined or user-created).
    tableSchema({
      name: 'routines',
      columns: [
        {name: 'name', type: 'string'},
        {name: 'category', type: 'string'}, // yoga/hiit/strength/cardio/pilates
        {name: 'is_custom', type: 'boolean'}, // false = predefined, true = user-created
        {name: 'recommended_phase', type: 'string', isOptional: true}, // cycle phase recommendation
        {name: 'estimated_duration_minutes', type: 'number', isOptional: true},
        {name: 'created_at', type: 'number'},
        {name: 'updated_at', type: 'number'},
      ],
    }),

    // ── CDRoutineExercise ──────────────────────────────────────────────────
    // Exercises inside a saved routine (the template, not the log).
    tableSchema({
      name: 'routine_exercises',
      columns: [
        {name: 'routine_id', type: 'string', isIndexed: true}, // FK → routines
        {name: 'name', type: 'string'},
        {name: 'sets', type: 'number'},
        {name: 'reps', type: 'number'},
        {name: 'rest_seconds', type: 'number'},
        {name: 'sort_order', type: 'number'}, // exercise ordering within the routine
        {name: 'notes', type: 'string', isOptional: true}, // form tips
        {name: 'created_at', type: 'number'},
        {name: 'updated_at', type: 'number'},
      ],
    }),

    // ── CDCustomFood ───────────────────────────────────────────────────────
    // User-created food entries saved for reuse (like iOS CoreData CDCustomFood).
    tableSchema({
      name: 'custom_foods',
      columns: [
        {name: 'name', type: 'string'},
        {name: 'protein_g', type: 'number'},
        {name: 'carbs_g', type: 'number'},
        {name: 'fats_g', type: 'number'},
        {name: 'fibre_g', type: 'number', isOptional: true},
        {name: 'calories', type: 'number'},
        {name: 'serving_size', type: 'string', isOptional: true},
        {name: 'serving_unit', type: 'string', isOptional: true}, // g/ml/piece
        {name: 'is_indian_food', type: 'boolean'}, // for IndianFoodTool context
        {name: 'created_at', type: 'number'},
        {name: 'updated_at', type: 'number'},
      ],
    }),

    // ── CDChatMessage ──────────────────────────────────────────────────────
    // Chat history with the AI. Persisted so user can scroll back.
    tableSchema({
      name: 'chat_messages',
      columns: [
        {name: 'role', type: 'string'}, // "user" | "assistant" | "system"
        {name: 'content', type: 'string'},
        {name: 'sent_at', type: 'number'}, // timestamp for ordering
        {name: 'is_error', type: 'boolean'}, // true if AI returned an error response
        {name: 'engine_used', type: 'string', isOptional: true}, // "local" | "cloud"
        {name: 'created_at', type: 'number'},
        {name: 'updated_at', type: 'number'},
      ],
    }),

    // ── CDFoodTag ─────────────────────────────────────────────────────────
    // Tags associated with food log entries (e.g., "High Protein", "Low GI").
    // In iOS these were stored as a relationship. Here we use a join table.
    tableSchema({
      name: 'food_tags',
      columns: [
        {name: 'food_log_id', type: 'string', isIndexed: true}, // FK → food_logs
        {name: 'tag_name', type: 'string'}, // "High Protein" / "Low GI" etc.
        {name: 'created_at', type: 'number'},
        {name: 'updated_at', type: 'number'},
      ],
    }),
  ],
});
