/**
 * DescribeFoodScreen — port of DescribeFoodViewController + AddDescribedMealViewController.
 *
 * 1. User describes a meal in natural language
 * 2. Calls aiBrain.describeFood() (Firebase AI Logic Hybrid Inference)
 * 3. User reviews/edits estimated macros and logs to WatermelonDB food_logs
 */

import React, {useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useNavigation} from '@react-navigation/native';
import {Sparkles, Check} from 'lucide-react-native';
import {Colors, Typography, Spacing} from '../../theme';
import {aiBrain} from '../../services/ai/AIBrain';
import {getOrCreateTodayContext} from '../../models/stores/DailyContextStore';
import {logFood} from '../../models/stores/FoodLogStore';

const EXAMPLES = [
  '2 moong dal chillas with mint chutney and curd',
  '1 bowl rajma chawal with cucumber salad',
  'Paneer bhurji with 2 jowar rotis',
  'Masala oats with roasted peanuts',
];

export default function DescribeFoodScreen() {
  const navigation = useNavigation<any>();

  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Editable confirmation state
  const [estimated, setEstimated] = useState(false);
  const [mealName, setMealName] = useState('');
  const [servingSize, setServingSize] = useState('');
  const [impactTag, setImpactTag] = useState('Whole Food');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fats, setFats] = useState('');

  const handleEstimate = async () => {
    const trimmed = description.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    try {
      const {output} = await aiBrain.describeFood(trimmed);
      setMealName(output.name);
      setServingSize(output.servingSize);
      setImpactTag(output.impactTag);
      setCalories(String(output.calories));
      setProtein(String(output.protein));
      setCarbs(String(output.carbs));
      setFats(String(output.fats));
      setEstimated(true);
    } catch (e: any) {
      Alert.alert(
        'Estimation Failed',
        e?.message || 'Could not estimate nutrition. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLogMeal = async () => {
    if (saving) return;
    const name = mealName.trim() || 'Custom Meal';
    const cal = parseFloat(calories) || 0;
    const p = parseFloat(protein) || 0;
    const c = parseFloat(carbs) || 0;
    const f = parseFloat(fats) || 0;

    setSaving(true);
    try {
      const ctx = await getOrCreateTodayContext();
      await logFood(ctx.id, name, p, c, f, cal);
      navigation.goBack();
    } catch {
      Alert.alert('Error', 'Could not save meal. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['bottom']}>
      <KeyboardAvoidingView
        style={{flex: 1}}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {!estimated ? (
            <>
              <Text style={styles.heading}>Describe what you ate</Text>
              <Text style={styles.subtitle}>
                Include portion sizes or Indian dish names for the most accurate macro estimate.
              </Text>

              <TextInput
                style={styles.textArea}
                placeholder="e.g. 2 paneer parathas with a small bowl of dahi..."
                placeholderTextColor={Colors.textTertiary}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                value={description}
                onChangeText={setDescription}
              />

              <Text style={styles.examplesLabel}>Try an example</Text>
              <View style={styles.chipsWrap}>
                {EXAMPLES.map(ex => (
                  <TouchableOpacity
                    key={ex}
                    style={styles.chip}
                    onPress={() => setDescription(ex)}>
                    <Text style={styles.chipText}>{ex}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, (!description.trim() || loading) && styles.btnDisabled]}
                disabled={!description.trim() || loading}
                onPress={handleEstimate}>
                {loading ? (
                  <ActivityIndicator color={Colors.white} size="small" />
                ) : (
                  <>
                    <Sparkles color={Colors.white} size={18} />
                    <Text style={styles.primaryBtnText}>Estimate Nutrition</Text>
                  </>
                )}
              </TouchableOpacity>
            </>
          ) : (
            <>
              <View style={styles.confirmHeader}>
                <Text style={styles.heading}>Review & Log Meal</Text>
                <View style={styles.tagPill}>
                  <Text style={styles.tagText}>{impactTag}</Text>
                </View>
              </View>
              <Text style={styles.subtitle}>
                You can adjust any value before saving to today&apos;s log.
              </Text>

              <View style={styles.card}>
                <Text style={styles.fieldLabel}>Meal Name</Text>
                <TextInput
                  style={styles.input}
                  value={mealName}
                  onChangeText={setMealName}
                />

                <Text style={styles.fieldLabel}>Serving Size</Text>
                <TextInput
                  style={styles.input}
                  value={servingSize}
                  onChangeText={setServingSize}
                />

                <View style={styles.macroGrid}>
                  <View style={styles.macroField}>
                    <Text style={styles.fieldLabel}>Calories (kcal)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={calories}
                      onChangeText={setCalories}
                    />
                  </View>
                  <View style={styles.macroField}>
                    <Text style={styles.fieldLabel}>Protein (g)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={protein}
                      onChangeText={setProtein}
                    />
                  </View>
                  <View style={styles.macroField}>
                    <Text style={styles.fieldLabel}>Carbs (g)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={carbs}
                      onChangeText={setCarbs}
                    />
                  </View>
                  <View style={styles.macroField}>
                    <Text style={styles.fieldLabel}>Fats (g)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={fats}
                      onChangeText={setFats}
                    />
                  </View>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, saving && styles.btnDisabled]}
                disabled={saving}
                onPress={handleLogMeal}>
                {saving ? (
                  <ActivityIndicator color={Colors.white} size="small" />
                ) : (
                  <>
                    <Check color={Colors.white} size={18} strokeWidth={2.5} />
                    <Text style={styles.primaryBtnText}>Log This Meal</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => setEstimated(false)}>
                <Text style={styles.secondaryBtnText}>Edit Description</Text>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: Colors.primaryLight},
  content: {padding: Spacing.lg, paddingBottom: 40},
  heading: {...Typography.title2, color: Colors.textPrimary, marginBottom: 6},
  subtitle: {...Typography.callout, color: Colors.textSecondary, marginBottom: Spacing.lg, lineHeight: 20},
  textArea: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: Spacing.lg,
    minHeight: 120,
    ...Typography.body,
    color: Colors.textPrimary,
    borderWidth: 1,
    borderColor: Colors.divider,
    marginBottom: Spacing.lg,
  },
  examplesLabel: {
    ...Typography.caption1,
    color: Colors.textTertiary,
    fontWeight: '700',
    marginBottom: Spacing.sm,
    textTransform: 'uppercase',
  },
  chipsWrap: {gap: 8, marginBottom: Spacing.xl},
  chip: {
    backgroundColor: Colors.white,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  chipText: {...Typography.footnote, color: Colors.textSecondary},
  primaryBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 16,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnDisabled: {opacity: 0.5},
  primaryBtnText: {color: Colors.white, fontSize: 18, fontWeight: '700'},
  secondaryBtn: {
    marginTop: Spacing.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryBtnText: {...Typography.callout, color: Colors.primary, fontWeight: '600'},
  confirmHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  tagPill: {
    backgroundColor: '#fee6f3',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  tagText: {color: Colors.primary, fontSize: 14, fontWeight: '700'},
  card: {
    backgroundColor: Colors.white,
    borderRadius: 20,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  fieldLabel: {
    ...Typography.caption1,
    color: Colors.textSecondary,
    fontWeight: '600',
    marginBottom: 6,
  },
  input: {
    backgroundColor: Colors.primaryLight,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    ...Typography.body,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  macroGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  macroField: {width: '48%'},
});
