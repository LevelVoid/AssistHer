/**
 * Onboarding store — temporary state collected across 8 onboarding steps.
 * Mirrors the UserDefaults.standard.set(x, forKey:) pattern in each iOS VC.
 *
 * Once the user reaches the final step (phenotype), all data is written
 * to WatermelonDB via UserStore.createUser() and then MMKV marks onboarding complete.
 */

import {create} from 'zustand';

export interface OnboardingData {
  name: string;
  dateOfBirth: string;       // YYYY-MM-DD
  heightCm: number;
  weightKg: number;
  heightIsMetric: boolean;
  weightIsMetric: boolean;
  dietPattern: string;       // 'Balanced Diet' | 'Frequent Sugar' | 'Irregular Meals' | 'Not Sure Yet'
  activityLevel: string;     // iOS workoutType raw string
  pcosPhenotype: string;     // 'Type A' | 'Type B' | 'Type C' | 'Type D' | "I Don't Know"
  lastPeriodDate: string;    // YYYY-MM-DD (optional, for CycleData seed)
}

interface OnboardingStore {
  step: number;
  data: Partial<OnboardingData>;
  setStep: (step: number) => void;
  nextStep: () => void;
  prevStep: () => void;
  setData: (patch: Partial<OnboardingData>) => void;
  reset: () => void;
}

export const useOnboardingStore = create<OnboardingStore>((set) => ({
  step: 0,
  data: {},
  setStep: (step) => set({step}),
  nextStep: () => set((s) => ({step: s.step + 1})),
  prevStep: () => set((s) => ({step: Math.max(0, s.step - 1)})),
  setData: (patch) => set((s) => ({data: {...s.data, ...patch}})),
  reset: () => set({step: 0, data: {}}),
}));
