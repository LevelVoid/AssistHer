/**
 * OnboardingScreen — 8-step paged flow.
 * Replaces the 8 Onboarding ViewControllers from the iOS storyboard:
 *   Step 0 → NameViewController
 *   Step 1 → DOBViewController
 *   Step 2 → HeightPickerViewController
 *   Step 3 → WeightPickerViewController
 *   Step 4 → DietTypeViewController
 *   Step 5 → MovementTypeViewController
 *   Step 6 → PCOSPhenotypeViewController
 *   Step 7 → OnboardingPeriodLogViewController
 *
 * All theme colors and selection highlight (#FE7A96 border + 10% fill)
 * are 1:1 matches of the iOS implementation.
 */

import React, {useState, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
  Alert,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Colors, Typography, Spacing} from '../../theme';
import {useOnboardingStore} from '../../stores/onboardingStore';
import {useAppStore} from '../../stores/appStore';
import {createUser, DIET_PATTERN_LABELS, ACTIVITY_LEVEL_LABELS, PHENOTYPE_LABELS} from '../../models/stores/UserStore';
import {startPeriod} from '../../models/stores/CycleDataStore';

const {width} = Dimensions.get('window');
const TOTAL_STEPS = 8;

// ── Shared components ─────────────────────────────────────────────────────

function ProgressBar({step}: {step: number}) {
  return (
    <View style={styles.progressContainer}>
      {Array.from({length: TOTAL_STEPS}).map((_, i) => (
        <View
          key={i}
          style={[
            styles.progressDot,
            i <= step && styles.progressDotActive,
          ]}
        />
      ))}
    </View>
  );
}

function StepHeader({title, subtitle}: {title: string; subtitle?: string}) {
  return (
    <View style={styles.stepHeader}>
      <Text style={styles.stepTitle}>{title}</Text>
      {subtitle && <Text style={styles.stepSubtitle}>{subtitle}</Text>}
    </View>
  );
}

function PrimaryButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <TouchableOpacity
      style={[styles.primaryButton, disabled && styles.primaryButtonDisabled]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.8}>
      <Text style={styles.primaryButtonText}>{label}</Text>
    </TouchableOpacity>
  );
}

// Selection card — mirrors the UIView tap-to-select pattern in iOS VCs
function SelectionCard({
  label,
  description,
  selected,
  onPress,
  emoji,
}: {
  label: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
  emoji?: string;
}) {
  return (
    <TouchableOpacity
      style={[styles.selectionCard, selected && styles.selectionCardSelected]}
      onPress={onPress}
      activeOpacity={0.7}>
      {emoji && <Text style={styles.selectionEmoji}>{emoji}</Text>}
      <View style={styles.selectionTextContainer}>
        <Text style={[styles.selectionLabel, selected && styles.selectionLabelSelected]}>
          {label}
        </Text>
        {description && (
          <Text style={styles.selectionDescription}>{description}</Text>
        )}
      </View>
      {selected && <View style={styles.selectionCheckDot} />}
    </TouchableOpacity>
  );
}

// ── Step 0: Name ──────────────────────────────────────────────────────────
function NameStep() {
  const {data, setData, nextStep} = useOnboardingStore();
  const [name, setName] = useState(data.name ?? '');
  const canProceed = name.trim().length > 0;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.stepContainer}>
      <StepHeader
        title="What's your name?"
        subtitle="Let's personalise your experience"
      />
      <TextInput
        style={styles.textInput}
        placeholder="Enter your name"
        placeholderTextColor={Colors.textTertiary}
        value={name}
        onChangeText={setName}
        autoFocus
        returnKeyType="next"
        onSubmitEditing={() => {
          if (canProceed) {
            setData({name: name.trim()});
            nextStep();
          }
        }}
      />
      <PrimaryButton
        label="Continue"
        disabled={!canProceed}
        onPress={() => {
          setData({name: name.trim()});
          nextStep();
        }}
      />
    </KeyboardAvoidingView>
  );
}

// ── Step 1: Date of Birth ─────────────────────────────────────────────────
function DOBStep() {
  const {data, setData, nextStep} = useOnboardingStore();
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');

  const isValid = () => {
    const d = parseInt(day, 10);
    const m = parseInt(month, 10);
    const y = parseInt(year, 10);
    if (!d || !m || !y) return false;
    if (d < 1 || d > 31 || m < 1 || m > 12) return false;
    const currentYear = new Date().getFullYear();
    if (y < 1950 || y > currentYear - 10) return false;
    return true;
  };

  const proceed = () => {
    const dob = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    setData({dateOfBirth: dob});
    nextStep();
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.stepContainer}>
      <StepHeader
        title="When were you born?"
        subtitle="Your age helps us calibrate your goals precisely"
      />
      <View style={styles.dobRow}>
        <TextInput
          style={[styles.textInput, styles.dobInput]}
          placeholder="DD"
          placeholderTextColor={Colors.textTertiary}
          keyboardType="number-pad"
          maxLength={2}
          value={day}
          onChangeText={setDay}
        />
        <TextInput
          style={[styles.textInput, styles.dobInput]}
          placeholder="MM"
          placeholderTextColor={Colors.textTertiary}
          keyboardType="number-pad"
          maxLength={2}
          value={month}
          onChangeText={setMonth}
        />
        <TextInput
          style={[styles.textInput, styles.dobInputYear]}
          placeholder="YYYY"
          placeholderTextColor={Colors.textTertiary}
          keyboardType="number-pad"
          maxLength={4}
          value={year}
          onChangeText={setYear}
        />
      </View>
      <PrimaryButton label="Continue" disabled={!isValid()} onPress={proceed} />
    </KeyboardAvoidingView>
  );
}

// ── Step 2: Height ────────────────────────────────────────────────────────
function HeightStep() {
  const {data, setData, nextStep} = useOnboardingStore();
  const [value, setValue] = useState('');
  const [isMetric, setIsMetric] = useState(true);
  const canProceed = value.trim().length > 0 && !isNaN(parseFloat(value));

  const proceed = () => {
    const raw = parseFloat(value);
    const heightCm = isMetric ? raw : raw * 2.54;
    setData({heightCm: Math.round(heightCm), heightIsMetric: isMetric});
    nextStep();
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.stepContainer}>
      <StepHeader
        title="What's your height?"
        subtitle="Used to calculate your BMI and calibrate nutrition goals"
      />
      <View style={styles.unitToggle}>
        <TouchableOpacity
          style={[styles.unitBtn, isMetric && styles.unitBtnActive]}
          onPress={() => setIsMetric(true)}>
          <Text style={[styles.unitBtnText, isMetric && styles.unitBtnTextActive]}>cm</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.unitBtn, !isMetric && styles.unitBtnActive]}
          onPress={() => setIsMetric(false)}>
          <Text style={[styles.unitBtnText, !isMetric && styles.unitBtnTextActive]}>inches</Text>
        </TouchableOpacity>
      </View>
      <TextInput
        style={styles.textInput}
        placeholder={isMetric ? 'e.g. 160' : 'e.g. 63'}
        placeholderTextColor={Colors.textTertiary}
        keyboardType="decimal-pad"
        value={value}
        onChangeText={setValue}
        autoFocus
      />
      <PrimaryButton label="Continue" disabled={!canProceed} onPress={proceed} />
    </KeyboardAvoidingView>
  );
}

// ── Step 3: Weight ────────────────────────────────────────────────────────
function WeightStep() {
  const {setData, nextStep} = useOnboardingStore();
  const [value, setValue] = useState('');
  const [isMetric, setIsMetric] = useState(true);
  const canProceed = value.trim().length > 0 && !isNaN(parseFloat(value));

  const proceed = () => {
    const raw = parseFloat(value);
    const weightKg = isMetric ? raw : raw / 2.205;
    setData({weightKg: Math.round(weightKg * 10) / 10, weightIsMetric: isMetric});
    nextStep();
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.stepContainer}>
      <StepHeader
        title="What's your weight?"
        subtitle="Helps set calorie targets — you can update this anytime"
      />
      <View style={styles.unitToggle}>
        <TouchableOpacity
          style={[styles.unitBtn, isMetric && styles.unitBtnActive]}
          onPress={() => setIsMetric(true)}>
          <Text style={[styles.unitBtnText, isMetric && styles.unitBtnTextActive]}>kg</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.unitBtn, !isMetric && styles.unitBtnActive]}
          onPress={() => setIsMetric(false)}>
          <Text style={[styles.unitBtnText, !isMetric && styles.unitBtnTextActive]}>lbs</Text>
        </TouchableOpacity>
      </View>
      <TextInput
        style={styles.textInput}
        placeholder={isMetric ? 'e.g. 60' : 'e.g. 132'}
        placeholderTextColor={Colors.textTertiary}
        keyboardType="decimal-pad"
        value={value}
        onChangeText={setValue}
        autoFocus
      />
      <PrimaryButton label="Continue" disabled={!canProceed} onPress={proceed} />
    </KeyboardAvoidingView>
  );
}

// ── Step 4: Diet Pattern ──────────────────────────────────────────────────
const DIET_OPTIONS = [
  {label: 'Balanced Diet', description: 'Varied meals with proteins, carbs & fats', emoji: '🥗', value: 'Balanced Diet'},
  {label: 'Frequent Sugar', description: 'Regular sweets, juices or processed foods', emoji: '🍬', value: 'Frequent Sugar'},
  {label: 'Irregular Meals', description: 'Skipping meals or inconsistent timings', emoji: '⏰', value: 'Irregular Meals'},
  {label: 'Not Sure Yet', description: "I haven't tracked my eating patterns", emoji: '🤷', value: 'Not Sure Yet'},
];

function DietStep() {
  const {setData, nextStep} = useOnboardingStore();
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <View style={styles.stepContainer}>
      <StepHeader
        title="How would you describe your diet?"
        subtitle="Helps us recommend the right macro targets for your PCOS type"
      />
      <ScrollView showsVerticalScrollIndicator={false}>
        {DIET_OPTIONS.map(opt => (
          <SelectionCard
            key={opt.value}
            label={opt.label}
            description={opt.description}
            emoji={opt.emoji}
            selected={selected === opt.value}
            onPress={() => setSelected(opt.value)}
          />
        ))}
      </ScrollView>
      <PrimaryButton
        label="Continue"
        disabled={!selected}
        onPress={() => {
          setData({dietPattern: selected!});
          nextStep();
        }}
      />
    </View>
  );
}

// ── Step 5: Activity Level ────────────────────────────────────────────────
const ACTIVITY_OPTIONS = [
  {label: 'Sedentary Type', description: 'Desk job, little to no exercise', emoji: '🪑', value: 'Sedentary Type'},
  {label: 'Light Movements', description: 'Light exercise 1–3 days/week', emoji: '🚶', value: 'Light Movements'},
  {label: 'Regular Movements', description: 'Moderate exercise 3–5 days/week', emoji: '🏃', value: 'Regular Movements'},
  {label: 'Very active on most days', description: 'Hard training 6–7 days/week', emoji: '🏋️', value: 'Very active on most days'},
];

function ActivityStep() {
  const {setData, nextStep} = useOnboardingStore();
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <View style={styles.stepContainer}>
      <StepHeader
        title="How active are you?"
        subtitle="Sets your TDEE and workout minute targets"
      />
      <ScrollView showsVerticalScrollIndicator={false}>
        {ACTIVITY_OPTIONS.map(opt => (
          <SelectionCard
            key={opt.value}
            label={opt.label}
            description={opt.description}
            emoji={opt.emoji}
            selected={selected === opt.value}
            onPress={() => setSelected(opt.value)}
          />
        ))}
      </ScrollView>
      <PrimaryButton
        label="Continue"
        disabled={!selected}
        onPress={() => {
          setData({activityLevel: selected!});
          nextStep();
        }}
      />
    </View>
  );
}

// ── Step 6: PCOS Phenotype ────────────────────────────────────────────────
const PHENOTYPE_OPTIONS = [
  {
    label: 'Type A',
    description: 'Hyperandrogenism + Anovulation + PCO\nHighest insulin resistance risk',
    emoji: '🅰️',
    value: 'Type A',
  },
  {
    label: 'Type B',
    description: 'Hyperandrogenism + Anovulation\nAdrenal-dominant, cortisol-driven',
    emoji: '🅱️',
    value: 'Type B',
  },
  {
    label: 'Type C',
    description: 'Hyperandrogenism + PCO\nMildest metabolic impact',
    emoji: '🇨',
    value: 'Type C',
  },
  {
    label: 'Type D',
    description: 'Anovulation + PCO\nNon-hyperandrogenic, cycle-focused',
    emoji: '🇩',
    value: 'Type D',
  },
  {
    label: "I Don't Know",
    description: "That's okay — we'll use a safe default approach",
    emoji: '💭',
    value: "I Don't Know",
  },
];

function PhenotypeStep() {
  const {setData, nextStep} = useOnboardingStore();
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <View style={styles.stepContainer}>
      <StepHeader
        title="What's your PCOS type?"
        subtitle="Your doctor may have mentioned this — it shapes all our advice"
      />
      <ScrollView showsVerticalScrollIndicator={false}>
        {PHENOTYPE_OPTIONS.map(opt => (
          <SelectionCard
            key={opt.value}
            label={opt.label}
            description={opt.description}
            emoji={opt.emoji}
            selected={selected === opt.value}
            onPress={() => setSelected(opt.value)}
          />
        ))}
      </ScrollView>
      <PrimaryButton
        label="Continue"
        disabled={!selected}
        onPress={() => {
          setData({pcosPhenotype: selected!});
          nextStep();
        }}
      />
    </View>
  );
}

// ── Step 7: Last Period (seeds CycleData) ─────────────────────────────────
function PeriodLogStep() {
  const {data, setData} = useOnboardingStore();
  const setOnboardingComplete = useAppStore(s => s.setOnboardingComplete);
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState(new Date().getFullYear().toString());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [skipped, setSkipped] = useState(false);

  const isValidDate = () => {
    const d = parseInt(day, 10);
    const m = parseInt(month, 10);
    const y = parseInt(year, 10);
    return d >= 1 && d <= 31 && m >= 1 && m <= 12 && y >= 2020;
  };

  const finishOnboarding = useCallback(async (periodDateStr?: string) => {
    if (isSubmitting) return;
    setIsSubmitting(true);

    try {
      // Map iOS raw strings to our enum values
      const dietMap: Record<string, string> = {
        'Balanced Diet': 'balanced',
        'Frequent Sugar': 'highSugar',
        'Irregular Meals': 'irregular',
        'Not Sure Yet': 'unsure',
      };
      const actMap: Record<string, string> = {
        'Sedentary Type': 'sedentary',
        'Light Movements': 'lightlyActive',
        'Regular Movements': 'active',
        'Very active on most days': 'veryActive',
      };
      const phenoMap: Record<string, string> = {
        'Type A': 'typeA', 'Type B': 'typeB', 'Type C': 'typeC',
        'Type D': 'typeD', "I Don't Know": 'unknown',
      };

      // Write user to WatermelonDB — mirrors ProfileService.shared.setProfile(to:)
      await createUser({
        name: data.name ?? '',
        dateOfBirth: data.dateOfBirth ?? new Date().toISOString().split('T')[0],
        heightCm: data.heightCm ?? 160,
        weightKg: data.weightKg ?? 60,
        dietPattern: (dietMap[data.dietPattern ?? ''] ?? 'unsure') as any,
        activityLevel: (actMap[data.activityLevel ?? ''] ?? 'lightlyActive') as any,
        pcosPhenotype: (phenoMap[data.pcosPhenotype ?? ''] ?? 'unknown') as any,
      });

      // Seed the first CycleData record if period date was provided
      if (periodDateStr) {
        await startPeriod(new Date(periodDateStr));
      }

      // Mark onboarding complete in MMKV — mirrors UserDefaults.set(true, forKey: "hasCompletedOnboarding")
      setOnboardingComplete();
    } catch (e) {
      setIsSubmitting(false);
      Alert.alert('Error', 'Could not save your profile. Please try again.');
    }
  }, [data, isSubmitting, setOnboardingComplete]);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.stepContainer}>
      <StepHeader
        title="When did your last period start?"
        subtitle="Seeds your cycle tracker — enables period predictions from day one"
      />
      <View style={styles.dobRow}>
        <TextInput
          style={[styles.textInput, styles.dobInput]}
          placeholder="DD"
          placeholderTextColor={Colors.textTertiary}
          keyboardType="number-pad"
          maxLength={2}
          value={day}
          onChangeText={setDay}
        />
        <TextInput
          style={[styles.textInput, styles.dobInput]}
          placeholder="MM"
          placeholderTextColor={Colors.textTertiary}
          keyboardType="number-pad"
          maxLength={2}
          value={month}
          onChangeText={setMonth}
        />
        <TextInput
          style={[styles.textInput, styles.dobInputYear]}
          placeholder="YYYY"
          placeholderTextColor={Colors.textTertiary}
          keyboardType="number-pad"
          maxLength={4}
          value={year}
          onChangeText={setYear}
        />
      </View>

      <PrimaryButton
        label={isSubmitting ? 'Setting up…' : "Let's Go!"}
        disabled={!isValidDate() || isSubmitting}
        onPress={() => {
          const dateStr = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
          finishOnboarding(dateStr);
        }}
      />
      <TouchableOpacity
        style={styles.skipButton}
        onPress={() => finishOnboarding()}
        disabled={isSubmitting}>
        <Text style={styles.skipText}>Skip — I'll log this later</Text>
      </TouchableOpacity>
    </KeyboardAvoidingView>
  );
}

// ── Root Onboarding Screen ────────────────────────────────────────────────

const STEPS = [
  NameStep,
  DOBStep,
  HeightStep,
  WeightStep,
  DietStep,
  ActivityStep,
  PhenotypeStep,
  PeriodLogStep,
];

export default function OnboardingScreen() {
  const {step, prevStep} = useOnboardingStore();
  const StepComponent = STEPS[step];

  return (
    <SafeAreaView style={styles.root}>
      {/* Header with back button and progress */}
      <View style={styles.header}>
        {step > 0 && (
          <TouchableOpacity style={styles.backButton} onPress={prevStep}>
            <Text style={styles.backArrow}>←</Text>
          </TouchableOpacity>
        )}
        <ProgressBar step={step} />
        <View style={styles.stepCounterSpacer} />
      </View>

      <StepComponent />
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.primaryLight,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  backButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backArrow: {
    fontSize: 22,
    color: Colors.primary,
  },
  stepCounterSpacer: {
    width: 36,
  },
  progressContainer: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  progressDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.divider,
  },
  progressDotActive: {
    backgroundColor: Colors.primary,
    width: 20,
    borderRadius: 4,
  },
  // Step layout
  stepContainer: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  stepHeader: {
    marginBottom: Spacing.xl,
    marginTop: Spacing.lg,
  },
  stepTitle: {
    ...Typography.title1,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  stepSubtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    lineHeight: 22,
  },
  // Text input
  textInput: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 14,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    ...Typography.body,
    color: Colors.textPrimary,
    marginBottom: Spacing.lg,
    borderWidth: 1.5,
    borderColor: Colors.divider,
  },
  // DOB row
  dobRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  dobInput: {
    flex: 1,
    textAlign: 'center',
  },
  dobInputYear: {
    flex: 1.5,
    textAlign: 'center',
  },
  // Unit toggle
  unitToggle: {
    flexDirection: 'row',
    backgroundColor: Colors.cardBackground,
    borderRadius: 12,
    padding: 4,
    marginBottom: Spacing.lg,
    alignSelf: 'flex-start',
  },
  unitBtn: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: 10,
  },
  unitBtnActive: {
    backgroundColor: Colors.primary,
  },
  unitBtnText: {
    ...Typography.subhead,
    color: Colors.textSecondary,
  },
  unitBtnTextActive: {
    color: Colors.white,
  },
  // Selection card — mirrors iOS UIView tap-to-select
  selectionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    padding: Spacing.lg,
    marginBottom: Spacing.sm,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  selectionCardSelected: {
    borderColor: Colors.primary,
    backgroundColor: `${Colors.primary}15`, // ~10% opacity, like iOS withAlphaComponent(0.1)
  },
  selectionEmoji: {
    fontSize: 24,
    marginRight: Spacing.md,
  },
  selectionTextContainer: {
    flex: 1,
  },
  selectionLabel: {
    ...Typography.callout,
    color: Colors.textPrimary,
    fontWeight: '600',
  },
  selectionLabelSelected: {
    color: Colors.primary,
  },
  selectionDescription: {
    ...Typography.caption1,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  selectionCheckDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.primary,
  },
  // Buttons
  primaryButton: {
    backgroundColor: Colors.primary,
    borderRadius: 16,
    paddingVertical: Spacing.lg,
    alignItems: 'center',
    marginTop: Spacing.md,
    shadowColor: Colors.primary,
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryButtonDisabled: {
    opacity: 0.5,
    shadowOpacity: 0,
    elevation: 0,
  },
  primaryButtonText: {
    ...Typography.button,
    color: Colors.white,
  },
  skipButton: {
    alignItems: 'center',
    paddingVertical: Spacing.md,
    marginTop: Spacing.sm,
  },
  skipText: {
    ...Typography.subhead,
    color: Colors.textTertiary,
  },
});
