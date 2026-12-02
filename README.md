# AssistHer — Privacy-First Hybrid AI PCOS Health Companion (Android)

**AssistHer** is an Android PCOS health companion built with React Native + Kotlin and powered by **Firebase AI Logic Hybrid Inference (Gemini Nano 4 on-device + Gemini 3.5 Flash cloud fallback)**, **Firebase App Check**, **Firebase Remote Config**, **Firebase Authentication**, and **Cloud Firestore**.

Designed specifically for women managing PCOS (Phenotypes A–D) with Indian dietary context, AssistHer keeps sensitive menstrual, hormonal, and symptom data private on-device whenever Gemini Nano 4 is available via Android AICore, and seamlessly falls back to cloud Gemini models on devices without AICore or for multimodal food photo analysis.

---

## Firebase Architecture (#BuildHybridAI 2026)

```
React Native UI (Today / Diet / Workout / Chat / Profile)
  ├─► AIBrain.ts (0ms Intent Fast-Path + Local PCOS Research RAG + MMKV Daily Cache)
  │     └─► FirebaseAIHybridEngine.ts
  │           └─► FirebaseAIHybridModule.kt (Firebase BoM 35.2.0 / Kotlin 2.4.0)
  │                 ├─► Firebase AI Logic (`PREFER_ON_DEVICE`: Gemini Nano 4 via AICore)
  │                 ├─► Cloud Fallback (`gemini-3.5-flash` via Vertex AI / Agent Platform Gemini API)
  │                 ├─► Firebase App Check (`useLimitedUseAppCheckTokens = true`)
  │                 └─► Firebase Remote Config (`ai_cloud_model`, `ai_inference_mode`, `ai_chat_temperature`)
  └─► FirebasePlatformService.ts
        └─► FirebasePlatformModule.kt
              ├─► Firebase Authentication (Native Google Sign-In via Credential Manager + Guest)
              └─► Cloud Firestore (`users/{uid}/backups/latest` with hardened `firestore.rules`)
```

### Firebase Products Used
| Product | Role in AssistHer |
|---|---|
| **Firebase AI Logic (Hybrid Inference)** | `firebase-ai:18.2.0` + `firebase-ai-ondevice:16.0.0-beta08` (`OnDeviceConfig(InferenceMode.PREFER_ON_DEVICE)`) powering streaming PCOS chat, structured JSON daily focus goals, Indian meal recommendations, sleep insights, natural-language meal estimation, and multimodal food photo scanning. |
| **Firebase App Check** | Play Integrity for release builds and Debug provider for development, with limited-use replay-protected tokens (`useLimitedUseAppCheckTokens = true`). |
| **Firebase Remote Config** | Dynamically controls `ai_cloud_model`, `ai_inference_mode`, and `ai_chat_temperature` without app redeployment (`remoteconfig.template.json`). |
| **Firebase Authentication** | Native Android **Continue with Google** (Android Credential Manager + Google ID) and **Continue as Guest** (Anonymous Auth). |
| **Cloud Firestore** | Encrypted-in-transit one-tap cloud backup & restore under `/users/{uid}/backups/latest`, locked down with strict owner-only schema-validated `firestore.rules`. |

---

## Core Features

* **Today (Home)**: Cycle phase & period prediction hero card, visual Log Period calendar, 13-month Full Calendar, **Today's PCOS Signals** (logged symptoms + 3-page scientific Signal Story modal + 7-category Symptom Logger), 2-column live **Quick Actions** (Diet macros + Workout goals), daily-cached AI **Today's Focus**, **Sleep Card / Logger / Report** (Week/Month/Year charts + AI observation), **Cycle Patterns**, and **Symptom Patterns**.
* **Diet**: iOS-matched **MacroRing** card (Calories + completion ring + Protein/Carbs/Fats tray), daily-cached AI Indian meal suggestions, Today's Meals cards, **Diet Calendar & Nutrition Trends Chart**, plus a `+` action sheet for **Search Food Catalog**, **Describe Meal (AI)**, **Scan Food Photo (Gemini Vision)**, and **Scan Barcode (OpenFoodFacts)**.
* **Workout**: Daily Duration / Calories / Steps goal cards (synced with Android Health Connect), custom routine builder (CRUD), 35 cycle-phase-filtered routines, animated GIF Workout Player with rest timer, and **Workout History Calendar**.
* **AssistHer AI Coach (Chat)**: Streaming hybrid AI responses grounded in a local PCOS clinical research corpus (`PCOSKnowledgeRAG.ts`) and live WatermelonDB health context (`SharedContextEngine.ts`), with live `On-device` / `Cloud fallback` status indicator.
* **Profile & Reminders**: Editable Health Details (with `cm/in` and `kg/lbs` toggles), Meal/Workout/Sleep Reminders, Cloud Firestore Backup & Restore, and live Remote Config model status.

---

## Getting Started

### Prerequisites
* Node.js `>= 22.11.0`, JDK 17+, Android SDK (`compileSdk 36`, `minSdk 26`)
* A Firebase project with **Firebase AI Logic (Vertex AI / Agent Platform Gemini API)**, **App Check**, **Authentication (Google & Anonymous)**, **Remote Config**, and **Cloud Firestore** enabled.

### Setup & Run
1. **Install JS dependencies**:
   ```bash
   npm install
   ```
2. **Add Firebase config**:
   Place your `google-services.json` at `android/app/google-services.json` (for package `com.assisther.pcosapp`).
3. **Provision Firebase AI Logic & deploy configs**:
   ```bash
   npx -y firebase-tools@latest init ailogic
   npx -y firebase-tools@latest deploy --only remoteconfig,firestore:rules
   ```
4. **Register App Check debug token** (for debug builds/emulators):
   Run the app, read the UUID from `adb logcat -d | grep -i "debug secret"`, and register it in **Firebase Console → App Check → Apps → Manage debug tokens**.
5. **Build and launch on Android**:
   ```bash
   npx react-native run-android
   ```

---

## License

Licensed under the **Apache License, Version 2.0**. See [LICENSE](./LICENSE) for the full text.
