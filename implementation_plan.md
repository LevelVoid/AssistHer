# iOS → React Native Android: Full Conversion Plan

> **Hard spec**: Every screen, every flow, every asset must be a 1:1 match with the iOS app. If it looks different, it's a bug.

---

## Part A — What Is DONE ✅

These features are fully ported and functional in the RN app.

### A1. Project Infrastructure
| Area | RN Implementation | Notes |
|------|------------------|-------|
| Framework | React Native 0.85.3, TypeScript | ✅ |
| Navigation | React Navigation (stack + bottom tabs: Today / Diet / Workout) | ✅ Matches iOS tab bar |
| State | Zustand (`appStore`, `onboardingStore`) | ✅ |
| Persistence | WatermelonDB (11 tables), MMKV for flags | ✅ Replaces CoreData + UserDefaults |
| Theme | [colors.ts](file:///Users/pradeepbiswas/Projects/Adira-android/src/theme/colors.ts), [typography.ts](file:///Users/pradeepbiswas/Projects/Adira-android/src/theme/typography.ts), [spacing.ts](file:///Users/pradeepbiswas/Projects/Adira-android/src/theme/spacing.ts) | ✅ 1:1 iOS system font sizes + hex colours |
| Assets | 207 images/GIFs in [src/assets/images](file:///Users/pradeepbiswas/Projects/Adira-android/src/assets/images), [ImageMap.ts](file:///Users/pradeepbiswas/Projects/Adira-android/src/assets/images/ImageMap.ts) | ✅ All iOS exercise GIFs, food images, illustrations copied |

### A2. Onboarding (8 steps)
- [OnboardingScreen.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/screens/onboarding/OnboardingScreen.tsx) — ✅ Full 8-step flow: Name → DOB → Height → Weight → Diet → Activity → PCOS Phenotype → Last Period
- Selection cards, progress dots, unit toggles all match iOS

### A3. Home Screen (partial)
- [HomeScreen.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/screens/home/HomeScreen.tsx) — ✅ Cycle header with gradient, period prediction, Log Period modal, Daily Goals (AI), Quick Actions, Chat FAB
- ✅ Greeting header with wave hand emoji

### A4. Symptom Logger Modal
- ✅ Full-screen symptom logger with categorized grid
- ✅ Multi-select with checkmark badges, save to WatermelonDB

### A5. Diet Screen
- [DietScreen.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/screens/diet/DietScreen.tsx) — ✅ MacroRing (SVG donut), AI meal suggestions, Today's meals, Add meal from food catalog
- [MacroRing.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/screens/diet/MacroRing.tsx) — ✅ Circular progress ring matching iOS NutritionHeaderCollectionViewCell

### A6. Workout Screen
- [WorkoutScreen.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/screens/workout/WorkoutScreen.tsx) — ✅ Goal cards (Duration/Cals/Steps), My Routines (CRUD), Explore Routines (35 phase-filtered routines), Routine detail modal
- [WorkoutPlayerScreen.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/screens/workout/WorkoutPlayerScreen.tsx) — ✅ Exercise-by-exercise player with GIF preview, set/rep tracking, rest timer
- [CreateRoutineScreen.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/screens/workout/CreateRoutineScreen.tsx) — ✅ Custom routine builder with exercise search

### A7. Chatbot
- [ChatbotScreen.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/screens/chat/ChatbotScreen.tsx) — ✅ AI chat with message history, typing indicator, auto-scroll

### A8. Profile
- [ProfileScreen.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/screens/profile/ProfileScreen.tsx) — ✅ Basic profile view (partial — missing Health Details editing)

### A9. AI Services
- ✅ [AIBrain.ts](file:///Users/pradeepbiswas/Projects/Adira-android/src/services/ai/AIBrain.ts) — Orchestrator (daily goals, meal recommendations, chat)
- ✅ [CloudModelEngine.ts](file:///Users/pradeepbiswas/Projects/Adira-android/src/services/ai/CloudModelEngine.ts) — Groq API integration
- ✅ [SharedContextEngine.ts](file:///Users/pradeepbiswas/Projects/Adira-android/src/services/ai/SharedContextEngine.ts) — Context aggregation
- ✅ [IntentClassifier.ts](file:///Users/pradeepbiswas/Projects/Adira-android/src/services/ai/IntentClassifier.ts), [PCOSKnowledgeRAG.ts](file:///Users/pradeepbiswas/Projects/Adira-android/src/services/ai/PCOSKnowledgeRAG.ts)

### A10. Data Layer
- ✅ 10 data stores: User, Cycle, DailyContext, FoodLog, FoodList, SymptomLog, ExerciseData, SignalData, ChatMessage, UserRoutine
- ✅ [HealthConnectService.ts](file:///Users/pradeepbiswas/Projects/Adira-android/src/services/health/HealthConnectService.ts) — Android Health Connect integration (steps, calories, sleep)

---

## Part B — What Needs To Be DONE ❌

### Summary of all discrepancies

| # | Gap | Severity |
|---|-----|----------|
| 1 | **Symptom icons mismatch** — RN uses `illustration` images (e.g., `cramps.png`), iOS uses dedicated icon assets (e.g., `AbdominalCrampsIcon.png`) | 🔴 Critical |
| 2 | **Symptom categories differ** — RN has 6 categories (`Bleeding` combines Flow+Spotting), iOS has 7 separate categories (`Flow`, `Spotting`, `Skin and Hair`, `Lifestyle`, `Pain`, `Discharge`, `Gut Health`) | 🔴 Critical |
| 3 | **Signal section layout** — RN shows a single "Log Symptoms" button; iOS shows horizontal scrollable signal cards with images + add-symptom card | 🔴 Critical |
| 4 | **Missing Home sections** — Sleep Card (Section 4), Cycle Patterns (Section 5), Symptom Patterns (Section 6) | 🔴 Critical |
| 5 | **Sleep Logger** — Entire feature missing (time pickers, quality rating, save) | 🔴 Critical |
| 6 | **Sleep Report** — Entire feature missing (chart, AI insights, PCOS importance) | 🔴 Critical |
| 7 | **Full Calendar** — Entire feature missing (13-month calendar, period/symptom dots) | 🔴 Critical |
| 8 | **Log Period** — RN uses text DD/MM/YYYY inputs; iOS uses a full calendar picker | 🟡 High |
| 9 | **Health Details Editor** — Can't edit profile post-onboarding | 🟡 High |
| 10 | **Describe Food (AI)** — Text description → AI nutrition estimate feature missing | 🟡 High |
| 11 | **Scanner stubs** — Food scanner + barcode scanner (structure only) | 🟢 Medium |

---

### Step 1: Fix Symptom Icons & Categories (1:1 iOS Parity)

**Purpose**: The symptom logger in RN uses wrong images. iOS uses dedicated `*Icon.png` assets from `SymptomCategory.swift` (e.g., `AbdominalCrampsIcon`, `BloatingIcon`). RN currently resolves images from the `SignalDataStore.illustration` field (e.g., `cramps`, `bloating`) — these are the large editorial illustrations, not the small category icons.

**What to change**:

#### [MODIFY] [HomeScreen.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/screens/home/HomeScreen.tsx)
- Replace `SYMPTOM_CATEGORIES` (lines 148-155) to match iOS [SymptomCategory.swift](file:///Users/pradeepbiswas/Projects/MITWPU_Group2_PCOS_App/PCOS_App/Home/DataStore/SymptomCategory.swift) exactly:
  ```
  Flow: Light → LightFlow, Medium → MediumFlow, Heavy → HeavyFlow, Super Heavy → SuperHeavyFlow
  Spotting: Red → RedSpottingIcon, Brown → BrownSpottingIcon
  Skin and Hair: Acne → AcneIcon, Hair Loss → HairLossIcon, Darkening → SkinDarkeningIcon, Hirsutism → HirsuitismIcon, Skin Tags → SkinTagsIcon
  Lifestyle: Fatigue → FatigueIcon, Mood Swings → MoodSwingIcon, Depressed → DepressedIcon, Anxiety → AnxietyIcon
  Pain: Cramps → AbdominalCrampsIcon, Tender Breasts → ChestPainIcon, Lower Back → BackPainIcon, Headache → HeadacheIcon, Vulvar Pain → VulvarPainIcon
  Discharge: Dry → DryIcon, Sticky → StickyIcon, Creamy → CreamyIcon, Watery → WateryIcon, Egg White → EggWhiteIcon, Unusual → UnusualIcon
  Gut Health: Bloating → BloatingIcon, Constipated → ConstipationIcon, Diarrhea → DiarrheaIcon, Gas → GasIcon
  ```
- Change image resolution in SymptomLoggerModal to use the `icon` field from the category data, NOT from `SignalDataStore.illustration`
- Add Flow category (only visible when user is in period — matches iOS logic at line 32-40 of SymptomLoggerViewController.swift)

**Acceptance Criteria**:
- [x] 7 categories displayed in SymptomLoggerModal: Flow, Spotting, Skin and Hair, Lifestyle, Pain, Discharge, Gut Health
- [x] Flow category hidden when the current date is NOT a logged period date (matching iOS line 32-40)
- [x] Flow and Discharge categories enforce single-select (matching iOS lines 191-212)
- [x] Every symptom shows its iOS-matching `*Icon.png` asset, NOT the large illustration image
- [x] Grid layout: 4 items per row matching iOS compositional layout (25% width per item)

---

### Step 2: Convert Signal Section to Horizontal Scroll Cards

**Purpose**: iOS Home Section 1 shows horizontally scrollable signal cards — each card has an image (58% height) with the symptom name and category below. The RN version shows a single "Log Symptoms" row button. Must convert to match iOS.

**What to change**:

#### [MODIFY] [HomeScreen.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/screens/home/HomeScreen.tsx)
- Replace the `Signals` component (lines 245-261) with a horizontal `FlatList`
- Each card layout matches [SignalsCollectionViewCell.swift](file:///Users/pradeepbiswas/Projects/MITWPU_Group2_PCOS_App/PCOS_App/Home/Cell/SignalsCollectionViewCell.swift):
  - Card: 20px corner radius, white background
  - Top 58%: pink background (`#fee6f3`) with symptom icon image (scaleAspectFill)
  - Below image: symptom name (12pt medium) + category label (12pt regular, secondaryLabel color)
- Last card in the list is an "Add Symptom" card (+ icon) → opens SymptomLoggerModal
- Cards show today's logged symptoms first, then remaining signals as suggestions

**Acceptance Criteria**:
- [ ] Section title "Daily Symptoms" displayed above the horizontal scroll
- [ ] Horizontal FlatList of signal cards (not a single button)
- [ ] Each card: rounded 20px, icon background `#fee6f3`, image fills top 58%, name + category below
- [ ] "+" add card at the end opens the full SymptomLoggerModal
- [ ] Today's logged symptoms shown with a visual indicator (pink border or checkmark)

---

### Step 3: Add Missing Home Sections (Sleep Card, Cycle Patterns, Symptom Patterns)

**Purpose**: iOS HomeViewController has 3 sections that RN is missing entirely. These appear below Daily Goals.

**What to change**:

#### [MODIFY] [HomeScreen.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/screens/home/HomeScreen.tsx)

**Section 4 — Sleep Card** (matches [SleepCardCollectionViewCell.swift](file:///Users/pradeepbiswas/Projects/MITWPU_Group2_PCOS_App/PCOS_App/Home/Cell/SleepCardCollectionViewCell.swift)):
- Card with "Last Night" title, moon icon
- Shows hours and minutes from Health Connect sleep data or manual log
- Observation text based on hours slept (see `observation(for:)` function lines 114-122)
- Empty state: "No sleep data" with "Log Sleep" CTA
- Tap card → navigate to SleepReportScreen (Step 6)
- Tap "Log Sleep" → open SleepLoggerModal (Step 5)

**Section 5 — Cycle Patterns** (matches [CyclePatternCollectionViewCell.swift](file:///Users/pradeepbiswas/Projects/MITWPU_Group2_PCOS_App/PCOS_App/Home/Cell/CyclePatternCollectionViewCell.swift)):
- Shows cycle length chart (bar chart of last 6 cycle lengths)
- Average cycle length label
- Uses `cycle_data` table from WatermelonDB

**Section 6 — Symptom Patterns** (matches [SymptomPatternsCollectionViewCell.swift](file:///Users/pradeepbiswas/Projects/MITWPU_Group2_PCOS_App/PCOS_App/Home/Cell/SymptomPatternsCollectionViewCell.swift)):
- Horizontally scrollable paging cards
- Each card shows: symptom icon, symptom name, frequency across last 3 cycles, mini line chart

**Acceptance Criteria**:
- [ ] Sleep card visible below Daily Goals, shows last night's hours/minutes or empty state
- [ ] Sleep card observation text matches iOS logic (under 5h, 5-6h, 6-7h, 7-8h, 9-10h, 11+)
- [ ] Cycle patterns section visible with bar chart of cycle lengths
- [ ] Symptom patterns section visible as horizontally scrollable cards
- [ ] All sections use white card background, 20px border radius, matching iOS shadows

---

### Step 4: Full Calendar Screen

**Purpose**: iOS has a 13-month scrollable calendar (FullCalendarViewController) accessible from a calendar icon in the Home nav bar. Missing entirely from RN.

**What to change**:

#### [NEW] `src/screens/home/FullCalendarScreen.tsx`
- Port of [FullCalendarViewController.swift](file:///Users/pradeepbiswas/Projects/MITWPU_Group2_PCOS_App/PCOS_App/Home/Controller/FullCalendarViewController.swift) (417 lines)
- 13-month calendar grid (6 months before + current + 6 months after)
- Each month: header (month name + year), weekday row (S M T W T F S), day grid
- Day states:
  - Period date → pink filled circle (`#FE7A96`), white text
  - Today (non-period) → pink outlined circle, pink text
  - Regular → no circle, black text
  - Has symptoms → small grey dot below the day number
- Auto-scroll to current month on load
- Tap a day → show DaySymptomDetail bottom sheet (show logged symptoms for that date)

#### [MODIFY] [RootNavigator.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/navigation/RootNavigator.tsx)
- Register `FullCalendar` screen in HomeStack
- Add calendar icon (`CalendarDays` from lucide) to Home screen header (left of profile icon)

**Acceptance Criteria**:
- [ ] Calendar icon visible in Home nav bar (matching iOS calendar icon placement)
- [ ] 13 months displayed (6 past, current, 6 future)
- [ ] Period dates: pink filled circles with white text
- [ ] Today: pink outlined circle
- [ ] Symptom dots: grey 6px dots below day numbers
- [ ] Auto-scrolls to current month on mount
- [ ] Tapping a day shows its logged symptoms in a bottom sheet

---

### Step 5: Sleep Logger Modal

**Purpose**: iOS has a full sleep logging screen (SleepLoggerViewController) with time pickers, duration calculation, and quality rating. Missing from RN.

**What to change**:

#### [NEW] `src/screens/home/SleepLoggerModal.tsx`
- Port of [SleepLoggerViewController.swift](file:///Users/pradeepbiswas/Projects/MITWPU_Group2_PCOS_App/PCOS_App/Home/Controller/SleepLoggerViewController.swift) (480 lines)
- Layout from top to bottom:
  1. Nav bar: dismiss (X) button left, "Log your sleep" title center, save (✓) button right — both in white circles with glassmorphism shadow
  2. Sleep illustration image (240×200px, from `sleep_illustration` asset)
  3. Time pickers card (bordered container, 16px corner radius):
     - "Starts" row with `@react-native-community/datetimepicker` (compact mode)
     - Divider
     - "Ends" row with datetime picker
  4. Duration card: "You slept for" label + computed duration value
  5. Quality rating card (bordered container):
     - 5 selectable rows: "Excellent", "Good", "Normal", "Poor", "Very Poor"
     - Selected row: black text + blue checkmark; unselected: grey text
     - Single-select (mutually exclusive)
- Auto-adjust: if wake time < sleep time, add 1 day to wake time (matching iOS line 444-447)
- Save: write to `daily_contexts` table (sleep_time, wake_time, sleep_quality, sleep_duration_hours)

#### [NEW] Install `@react-native-community/datetimepicker`

**Acceptance Criteria**:
- [ ] Modal opens from Sleep Card's "Log Sleep" CTA
- [ ] Sleep illustration image displayed (matching iOS `sleep_illustration` asset)
- [ ] DateTime pickers for start/end time in a bordered card
- [ ] Duration auto-calculates and displays as "Xh Ym"
- [ ] 5-point quality rating with checkmark selection (single-select)
- [ ] Glassmorphism dismiss/save buttons (white circles, subtle shadow)
- [ ] Data persists to WatermelonDB daily_contexts table
- [ ] Auto-adjust wake date when wake < sleep time

---

### Step 6: Sleep Report Screen

**Purpose**: iOS has a full sleep report page (SleepReportViewController) with Week/Month/Year chart, AI observations, and PCOS education. Missing from RN.

**What to change**:

#### [NEW] `src/screens/home/SleepReportScreen.tsx`
- Port of [SleepReportViewController.swift](file:///Users/pradeepbiswas/Projects/MITWPU_Group2_PCOS_App/PCOS_App/Home/Controller/SleepReportViewController.swift) (524 lines)
- Layout:
  1. Custom nav bar: back chevron (white circle), "Sleep Patterns" title, add (+) button (white circle → opens SleepLoggerModal)
  2. Segmented control (Week / Month / Year) in pill container
  3. Chart card: bar chart showing sleep hours per day/week/month
  4. "What we observed" section: AI-generated insight text (from `AIBrain.getSleepInsight()`)
  5. "Why Sleep Is Important For PCOS" section: static educational text + NLM link

#### [NEW] Install `victory-native` for charts (or build custom SVG bar chart)
- Charts library: `victory-native` (built on `react-native-svg`, already installed) — provides bar charts matching iOS SwiftUI Charts aesthetic

#### [MODIFY] [RootNavigator.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/navigation/RootNavigator.tsx)
- Register `SleepReport` and `SleepLogger` screens in HomeStack

**Acceptance Criteria**:
- [ ] Screen navigable from Home's Sleep Card (tap)
- [ ] Segmented control switches between Week (7 bars, day labels), Month (4 bars, W1-W4), Year (12 bars, month labels)
- [ ] Bar chart renders sleep hours data from Health Connect + manual logs
- [ ] AI observation section shows loading spinner → AI insight text
- [ ] PCOS education section with static text matching iOS
- [ ] "+" button in nav bar opens SleepLoggerModal
- [ ] Background colour matches iOS `#FCEEED`

---

### Step 7: Log Period Calendar Upgrade

**Purpose**: iOS uses a full calendar picker (LogPeriodCalendarViewController) for logging periods. RN currently uses simple DD/MM/YYYY text inputs. Must upgrade to match.

**What to change**:

#### [MODIFY] `LogPeriodModal` in [HomeScreen.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/screens/home/HomeScreen.tsx)
- Replace text inputs (lines 339-416) with a calendar grid component
- Month grid showing current month, with navigation arrows for prev/next month
- Period dates shown as pink filled circles
- Today highlighted with outline
- Tap a date to select it → "Done" saves it as period start date
- Multi-day selection: user can tap multiple consecutive days to log a period range

**Acceptance Criteria**:
- [ ] Calendar grid replaces DD/MM/YYYY text fields
- [ ] Month navigation (left/right arrows)
- [ ] Selected date highlighted with pink filled circle
- [ ] Previous period dates visible in pink
- [ ] Today visible with outline
- [ ] "Done" button saves selected date to CycleData store

---

### Step 8: Health Details Editor

**Purpose**: iOS has HealthDetailsTableViewController for editing profile (name, DOB, height, weight, diet, activity, phenotype) post-onboarding. RN Profile screen shows data but can't edit.

**What to change**:

#### [NEW] `src/screens/profile/HealthDetailsScreen.tsx`
- Port of [HealthDetailsTableViewController.swift](file:///Users/pradeepbiswas/Projects/MITWPU_Group2_PCOS_App/PCOS_App/Home/Controller/HealthDetailsTableViewController.swift)
- Grouped list with editable rows:
  - Name (text input)
  - Date of Birth (date picker)
  - Height (text input + cm/inches toggle)
  - Weight (text input + kg/lbs toggle)
  - Diet Pattern (selection from 4 options, matching onboarding)
  - Activity Level (selection from 4 options, matching onboarding)
  - PCOS Phenotype (selection from 5 options, matching onboarding)
- Save button writes updated values to WatermelonDB `users` table

#### [MODIFY] [ProfileScreen.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/screens/profile/ProfileScreen.tsx)
- Add "Health Details" row → navigates to HealthDetailsScreen
- Profile image (circular, 100×100) at top with name below

#### [MODIFY] [RootNavigator.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/navigation/RootNavigator.tsx)
- Register `HealthDetails` screen in HomeStack
- Update Profile screen header title to "Profile" (currently shows "Health Details")

**Acceptance Criteria**:
- [ ] Profile screen shows avatar, name, "Health Details" row, "Reminders" row (placeholder)
- [ ] Health Details screen shows all 7 editable fields
- [ ] Selection fields use the same SelectionCard component from onboarding
- [ ] Changes save to WatermelonDB and persist across app restarts
- [ ] Back navigation returns to Profile screen

---

### Step 9: Describe Food (AI Nutrition Estimate)

**Purpose**: iOS has DescribeFoodViewController where users describe a meal in text and AI estimates the nutrition. RN has no equivalent.

**What to change**:

#### [NEW] `src/screens/diet/DescribeFoodScreen.tsx`
- Port of [DescribeFoodViewController.swift](file:///Users/pradeepbiswas/Projects/MITWPU_Group2_PCOS_App/PCOS_App/Diet/Controller/DescribeFoodViewController.swift)
- Screen 1: Text input area for meal description + "Estimate" button
- AI call → returns estimated nutrition (calories, protein, carbs, fats)
- Screen 2 (confirmation): Shows food name, estimated macros (editable text fields), "Log this meal" button
- Logs to `food_logs` table via `FoodLogStore`

#### [MODIFY] [DietScreen.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/screens/diet/DietScreen.tsx)
- Add a "Describe Meal" action button (alongside existing "+" FAB)
- Or add as an option in the AddMealModal

**Acceptance Criteria**:
- [ ] "Describe a meal" option available from Diet screen
- [ ] Text input with placeholder "Describe what you ate..."
- [ ] AI estimation returns nutrition breakdown
- [ ] Confirmation screen with editable macro values
- [ ] Logs to WatermelonDB food_logs table on confirm
- [ ] Loading state during AI estimation

---

### Step 10: Signal Detail & Story Screens

**Purpose**: iOS shows a multi-page story modal when tapping a signal card (SymptomStoryPageViewController). RN has [SignalDetailScreen.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/screens/home/SignalDetailScreen.tsx) but it's orphaned (not wired into navigation).

**What to change**:

#### [MODIFY] [SignalDetailScreen.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/screens/home/SignalDetailScreen.tsx)
- Wire into navigation as a modal
- Verify the layout matches iOS story pages:
  - Page 1: Illustration + signal title + scientific reasons
  - Page 2: Appearance descriptions
  - Page 3: Support actions (diet/exercise/lifestyle)
  - Doctor disclaimer at bottom

#### [MODIFY] [HomeScreen.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/screens/home/HomeScreen.tsx)
- Signal cards (from Step 2) tap → open SignalDetailScreen with the signal data

#### [MODIFY] [RootNavigator.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/navigation/RootNavigator.tsx)
- Register `SignalDetail` screen (already declared in types but not registered)

**Acceptance Criteria**:
- [ ] Tapping a signal card on Home opens SignalDetailScreen
- [ ] Signal detail shows all PCOSSignal data: illustrations, scientific reasons, appearance, support actions
- [ ] Doctor disclaimer visible
- [ ] Close/back button returns to Home

---

### Step 11: Scanner Infrastructure (Structure + Library Setup)

**Purpose**: iOS has FoodScannerViewController (CoreML) and BarcodeScannerViewController (AVFoundation). Set up the Android equivalents with `react-native-vision-camera`.

**What to change**:

#### Install `react-native-vision-camera`
- Camera permissions in AndroidManifest.xml
- Basic camera view component

#### [NEW] `src/screens/diet/FoodScannerScreen.tsx`
- Camera view with capture button
- On capture → send image to Gemini Vision API for food identification
- Returns food name + estimated nutrition → flows into AddMeal confirmation
- Placeholder AI call initially (can be connected to real API later)

#### [NEW] `src/screens/diet/BarcodeScannerScreen.tsx`
- Camera view with barcode overlay
- Uses vision-camera's barcode scanning plugin
- On scan → lookup barcode in OpenFoodFacts API or local catalog
- Returns food data → flows into AddMeal confirmation

#### [MODIFY] [DietScreen.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/screens/diet/DietScreen.tsx)
- Add camera/scan icons to the FAB or header

#### [MODIFY] [RootNavigator.tsx](file:///Users/pradeepbiswas/Projects/Adira-android/src/navigation/RootNavigator.tsx)
- Register `FoodScanner` and `BarcodeScanner` screens in DietStack

**Acceptance Criteria**:
- [ ] `react-native-vision-camera` installed and configured
- [ ] Camera permissions requested on Android
- [ ] FoodScannerScreen renders camera view with capture button
- [ ] BarcodeScannerScreen renders camera view with barcode detection
- [ ] Navigation routes registered and accessible from Diet screen
- [ ] Placeholder results flow into meal logging

---

## Execution Order

| Priority | Steps | Rationale |
|----------|-------|-----------|
| 🔴 P0 | Steps 1, 2, 3 | Home screen visual parity — the most visible differences |
| 🔴 P1 | Steps 4, 5, 6 | Missing entire features (Calendar, Sleep Logger, Sleep Report) |
| 🟡 P2 | Steps 7, 8, 9, 10 | UX parity (period calendar, health editor, describe food, signal detail) |
| 🟢 P3 | Step 11 | Scanner infrastructure (structure + stubs) |

---

## Dependencies to Install

| Package | Purpose | Step |
|---------|---------|------|
| `@react-native-community/datetimepicker` | Sleep logger time pickers | Step 5 |
| `victory-native` | Charts (sleep, cycle patterns) | Steps 3, 6 |
| `react-native-vision-camera` | Camera (food + barcode scanner) | Step 11 |

> [!NOTE]
> `react-native-svg` is already installed — `victory-native` builds on top of it, no additional SVG dependency needed.

---

## Verification Plan

### Per-Step Verification
Each step must be verified by visual comparison against the iOS simulator:
1. Run iOS app on simulator, screenshot each screen
2. Run RN Android app on emulator, screenshot same screen
3. Compare side-by-side: layout, colours, spacing, icons, text, interactions

### Full Flow Test
```bash
cd /Users/pradeepbiswas/Projects/Adira-android
npx react-native run-android
```
- Onboarding → Home → Tap signal card → Log symptoms → Diet → Workout → Chat → Profile
- Home → Calendar icon → Full calendar → Tap day → Symptom detail
- Home → Sleep card → Sleep Logger → Log sleep → Sleep Report
- Diet → Add meal from catalog → Describe a meal → Log
- Workout → Create routine → Play routine → Complete
- Profile → Health Details → Edit → Save
