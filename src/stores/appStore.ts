/**
 * Global app state — replaces UserDefaults for app-level flags.
 *
 * Zustand is chosen over Redux because:
 * 1. Zero boilerplate — no actions/reducers/dispatch ceremony
 * 2. Works like iOS singletons (AppStore.shared equivalent)
 * 3. Built-in persistence via MMKV (faster than AsyncStorage)
 *
 * This store holds app-level flags that aren't health data
 * (health data lives in WatermelonDB).
 */

import {create} from 'zustand';
import {appStorage as storage} from '../services/storage/mmkv';
import type {FirebaseAuthUser} from '../services/firebase/FirebasePlatformService';


interface AppState {
  // ── Firebase Auth ────────────────────────────────────────────────────
  firebaseUser: FirebaseAuthUser | null;
  setFirebaseUser: (user: FirebaseAuthUser | null) => void;

  // ── Onboarding ───────────────────────────────────────────────────────
  hasCompletedOnboarding: boolean;
  setOnboardingComplete: () => void;

  // ── Guided tour (replaces TipKit GuidedTourManager) ────────────────
  hasCompletedTour: boolean;
  setTourComplete: () => void;

  // ── AI engine status ───────────────────────────────────────────────
  aiEngineType: 'local' | 'cloud' | 'none';
  setAIEngineType: (type: 'local' | 'cloud' | 'none') => void;
  isModelDownloaded: boolean;
  setModelDownloaded: (downloaded: boolean) => void;
  modelDownloadProgress: number;
  setModelDownloadProgress: (progress: number) => void;
}

export const useAppStore = create<AppState>((set) => ({
  firebaseUser: null,
  setFirebaseUser: (user) => set({firebaseUser: user}),

  // Hydrate from MMKV on creation (like reading UserDefaults at launch)
  hasCompletedOnboarding: storage.getBoolean('onboarding_complete') ?? false,
  setOnboardingComplete: () => {
    storage.set('onboarding_complete', true);
    set({hasCompletedOnboarding: true});
  },

  hasCompletedTour: storage.getBoolean('tour_complete') ?? false,
  setTourComplete: () => {
    storage.set('tour_complete', true);
    set({hasCompletedTour: true});
  },

  aiEngineType: 'none',
  setAIEngineType: (type) => set({aiEngineType: type}),

  isModelDownloaded: storage.getBoolean('model_downloaded') ?? false,
  setModelDownloaded: (downloaded) => {
    storage.set('model_downloaded', downloaded);
    set({isModelDownloaded: downloaded});
  },

  modelDownloadProgress: 0,
  setModelDownloadProgress: (progress) => set({modelDownloadProgress: progress}),
}));
