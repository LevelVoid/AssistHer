/**
 * Storage abstraction — wraps react-native-mmkv for use throughout the app.
 *
 * WHY a wrapper:
 * react-native-mmkv v4 uses Nitro Modules. With @react-native/typescript-config's
 * verbatimModuleSyntax flag, a direct `new MMKV()` call can fail TypeScript
 * resolution at compile time even though it works at runtime.
 *
 * This module isolates the require() call so the rest of the codebase
 * imports a typed, stable interface — same pattern as iOS where you'd
 * create a single UserDefaults.standard reference and pass it around.
 */

// eslint-disable-next-line @typescript-eslint/no-var-requires
const MMKVModule = require('react-native-mmkv');
const MMKVClass = MMKVModule.MMKV ?? MMKVModule.default;

export interface KVStorage {
  getBoolean(key: string): boolean | undefined;
  getString(key: string): string | undefined;
  getNumber(key: string): number | undefined;
  set(key: string, value: boolean | string | number): void;
  delete(key: string): void;
}

/**
 * Create a named MMKV storage instance.
 * Each instance maps to a separate SQLite file — like separate UserDefaults suites in iOS.
 */
export function createStorage(id: string): KVStorage {
  return new MMKVClass({id});
}

/** App-level storage singleton — replaces UserDefaults.standard */
export const appStorage: KVStorage = createStorage('adira-app-storage');

/** Onboarding temp storage (cleared after user is created in WatermelonDB) */
export const onboardingStorage: KVStorage = createStorage('adira-onboarding');
