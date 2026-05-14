/**
 * UserStore — replaces CDUser CoreData operations in OnboardingViewController files.
 *
 * The app has exactly one User record (single-user app).
 * This store handles creating/reading/updating the profile.
 */

import {database} from '../database';
import {User} from '../index';

const users = database.collections.get<User>('users');

export interface UserProfile {
  name: string;
  dateOfBirth: string; // YYYY-MM-DD
  heightCm: number;
  weightKg: number;
  dietPattern: 'vegetarian' | 'vegan' | 'non-vegetarian' | 'eggetarian';
  activityLevel: 'sedentary' | 'light' | 'moderate' | 'active' | 'very-active';
  pcosPhenotype: 'A' | 'B' | 'C' | 'D' | 'unknown';
}

/** Create the user profile after onboarding completes */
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

/** Get the user profile (returns null if onboarding not complete) */
export async function getUser(): Promise<User | null> {
  const all = await users.query().fetch();
  return all.length > 0 ? all[0] : null;
}

/** Update user profile fields */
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

/**
 * Calculate BMI — replaces the inline BMI computation in GoalEngine.swift.
 * Formula: weight(kg) / height(m)²
 */
export function calculateBMI(weightKg: number, heightCm: number): number {
  const heightM = heightCm / 100;
  return Math.round((weightKg / (heightM * heightM)) * 10) / 10;
}

/** BMI category for display and AI context */
export function getBMICategory(bmi: number): string {
  if (bmi < 18.5) return 'Underweight';
  if (bmi < 25) return 'Normal weight';
  if (bmi < 30) return 'Overweight';
  return 'Obese';
}
