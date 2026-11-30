/**
 * FirebasePlatformService — TypeScript bridge for Firebase Auth & Cloud Firestore
 * backed by FirebasePlatformModule.kt (Firebase BoM 35.2.0).
 */

import {NativeModules} from 'react-native';

export interface FirebaseAuthUser {
  uid: string;
  email: string;
  displayName: string;
  isAnonymous: boolean;
}

interface NativeFirebasePlatform {
  getCurrentUser(): Promise<FirebaseAuthUser | null>;
  signInOrCreateWithEmail(email: string, password: string): Promise<FirebaseAuthUser>;
  signInAnonymously(): Promise<FirebaseAuthUser>;
  signOut(): Promise<boolean>;
  saveBackup(backupJson: string): Promise<{ok: boolean; timestampMs: number}>;
  loadBackup(): Promise<{payload: string; timestampMs: number} | null>;
}

const NativePlatform: NativeFirebasePlatform | undefined = NativeModules.FirebasePlatform;

export const firebasePlatform = {
  get isAvailable(): boolean {
    return Boolean(NativePlatform);
  },

  async getCurrentUser(): Promise<FirebaseAuthUser | null> {
    if (!NativePlatform) return null;
    return NativePlatform.getCurrentUser();
  },

  async signInOrCreateWithEmail(email: string, password: string): Promise<FirebaseAuthUser> {
    if (!NativePlatform) throw new Error('FirebasePlatform native module unavailable');
    return NativePlatform.signInOrCreateWithEmail(email, password);
  },

  async signInAnonymously(): Promise<FirebaseAuthUser> {
    if (!NativePlatform) throw new Error('FirebasePlatform native module unavailable');
    return NativePlatform.signInAnonymously();
  },

  async signOut(): Promise<void> {
    if (!NativePlatform) return;
    await NativePlatform.signOut();
  },

  async saveBackup(backupJson: string): Promise<{ok: boolean; timestampMs: number}> {
    if (!NativePlatform) throw new Error('FirebasePlatform native module unavailable');
    return NativePlatform.saveBackup(backupJson);
  },

  async loadBackup(): Promise<{payload: string; timestampMs: number} | null> {
    if (!NativePlatform) throw new Error('FirebasePlatform native module unavailable');
    return NativePlatform.loadBackup();
  },
};
