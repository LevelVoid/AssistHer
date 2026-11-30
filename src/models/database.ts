/**
 * Database setup — replaces the CoreData stack in AppDelegate.swift:
 *
 * iOS:  NSPersistentContainer(name: "PCOS_App") → NSManagedObjectContext
 * RN:   Database(adapter: SQLiteAdapter) → WatermelonDB database
 *
 * WHY SQLiteAdapter:
 * - WatermelonDB supports two adapters: SQLite (native) and LokiJS (in-memory).
 * - We use SQLiteAdapter for persistence (data survives app restarts).
 * - SQLite runs on a separate native thread → UI thread never blocks (same
 *   advantage as CoreData's background context).
 *
 * This file exports a singleton `database` used throughout the app —
 * equivalent to CoreData's shared `NSManagedObjectContext`.
 */

import {Database} from '@nozbe/watermelondb';
import SQLiteAdapter from '@nozbe/watermelondb/adapters/sqlite';

import {schema} from './schema';
import {
  User,
  CycleData,
  DailyContext,
  FoodLog,
  SymptomLog,
  CompletedWorkout,
  WorkoutExercise,
  Routine,
  RoutineExercise,
  CustomFood,
  ChatMessage,
  FoodTag,
} from './index';

// Create the SQLite adapter — connects to the on-device SQLite file.
// dbName is the filename stored in the app's private data directory
// (equivalent to CoreData's .sqlite file in the app sandbox).
const adapter = new SQLiteAdapter({
  schema,
  dbName: 'assisther_pcos_db',
  // jsi: true enables the JSI (JavaScript Interface) bridge for 10x faster
  // read/write operations vs the bridge-based approach. Requires New Architecture.
  jsi: true,
  onSetUpError: (error) => {
    // Critical failure — SQLite couldn't initialise.
    // In production: show an error dialog and ask user to reinstall.
    console.error('[DB] Setup failed:', error);
  },
});

// The singleton database — import this in any DataStore or service.
// All 12 models must be registered here so WatermelonDB knows the full schema.
export const database = new Database({
  adapter,
  modelClasses: [
    User,
    CycleData,
    DailyContext,
    FoodLog,
    SymptomLog,
    CompletedWorkout,
    WorkoutExercise,
    Routine,
    RoutineExercise,
    CustomFood,
    ChatMessage,
    FoodTag,
  ],
});
