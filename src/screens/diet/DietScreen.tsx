/**
 * DietScreen — full port of DietViewController.swift.
 *
 * 3 sections (mirrors the iOS UICollectionView compositional layout):
 *   Section 0 → MacroRing (NutritionHeaderCollectionViewCell)
 *   Section 1 → AI Meal Suggestions (FoodSuggestionsCollectionViewCell)
 *   Section 2 → Today's Meals / empty state (MealLogsCollectionViewCell)
 *
 * Data: WatermelonDB via FoodLogStore + UserStore (GoalEngine)
 * AI:   aiBrain.getMealRecommendations() → Firebase AI Logic Hybrid Inference
 */

import React, {useEffect, useState, useCallback, useRef} from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, Alert, Modal, TextInput, FlatList,
  Platform, RefreshControl, Pressable, Image,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useNavigation, useFocusEffect} from '@react-navigation/native';
import {Colors, Typography, Spacing} from '../../theme';
import {MacroRing} from './MacroRing';
import {aiBrain} from '../../services/ai/AIBrain';
import {getTodayFoodLogs, logFood, deleteFood} from '../../models/stores/FoodLogStore';
import {getUser} from '../../models/stores/UserStore';
import {getOrCreateTodayContext} from '../../models/stores/DailyContextStore';
import {foodListDataStore, FoodItem} from '../../models/stores/FoodListDataStore';
import type {MealRecommendationOutput, FoodCard} from '../../services/ai/FirebaseAIHybridEngine';
import {ImageMap} from '../../assets/images/ImageMap';
import { Plus, Utensils, PartyPopper, Sparkles, Camera, ScanBarcode, Search, CalendarDays, Trash2 } from 'lucide-react-native';

// ── GoalEngine (mirrors GoalEngine.generateGoals in TS) ──────────────────
// These defaults are used when no user profile exists yet.
const DEFAULT_GOALS = {calories: 1800, protein: 90, carbs: 180, fats: 60};

async function getDietGoals() {
  try {
    const user = await getUser();
    if (!user) return DEFAULT_GOALS;
    // GoalEngine is inside UserStore — re-use the same calculation
    const {generateGoals} = await import('../../models/stores/UserStore');
    const goals = generateGoals(user as any);
    return {
      calories: Math.round(goals.diet.dailyCalories / 10) * 10,
      protein:  Math.round(goals.diet.startingProteinGrams / 5) * 5,
      carbs:    Math.round(goals.diet.startingCarbsGrams   / 5) * 5,
      fats:     Math.round(goals.diet.startingFatsGrams    / 5) * 5,
    };
  } catch {
    return DEFAULT_GOALS;
  }
}

// ── Macro observation lines (mirrors computeObservationLines in iOS) ──────
function getObservationLine(
  protein: number, carbs: number, fats: number,
  gP: number, gC: number, gF: number,
): {obs: string; sub: string} {
  const pGap = Math.max(0, gP - protein);
  const cGap = Math.max(0, gC - carbs);
  const fGap = Math.max(0, gF - fats);
  if (pGap > 0) return {obs: `You're ${pGap}g short on protein today.`, sub: 'Add a high-protein meal to stay on track.'};
  if (cGap > 0) return {obs: `You're ${cGap}g short on carbs today.`,   sub: 'Slow-release meals help maintain steady energy.'};
  if (fGap > 0) return {obs: `You're ${fGap}g short on fats today.`,    sub: 'Healthy fats help support hormones and satiety.'};
  return {obs: "You've hit all your macro goals today!", sub: 'Great job — keep up the balanced eating.'};
}

// ── Food Card (mirrors FoodSuggestionsCollectionViewCell row) ─────────────
function FoodSuggestionCard({food, onLog}: {food: FoodCard; onLog: (f: FoodCard) => void}) {
  const bgColor = food.colorHint === 'green' ? '#E8F5E9'
    : food.colorHint === 'red' ? '#FFEBEE' : '#FFFDE7';
  const tagColor = food.colorHint === 'green' ? '#4CAF50'
    : food.colorHint === 'red' ? '#E53935' : '#F9A825';

  return (
    <View style={[sug.card, {borderLeftColor: tagColor, borderLeftWidth: 3}]}>
      <View style={sug.top}>
        <Text style={sug.name} numberOfLines={1}>{food.name}</Text>
        <View style={[sug.tag, {backgroundColor: bgColor}]}>
          <Text style={[sug.tagText, {color: tagColor}]}>{food.impactTag}</Text>
        </View>
      </View>
      <Text style={sug.macro}>{food.primaryMacro} · {food.calories}</Text>
      <Text style={sug.desc} numberOfLines={2}>{food.description}</Text>
      <TouchableOpacity style={sug.logBtn} onPress={() => onLog(food)}>
        <Plus size={14} color={Colors.primary} style={{marginRight: 4}} />
        <Text style={sug.logBtnText}>Log this meal</Text>
      </TouchableOpacity>
    </View>
  );
}

const sug = StyleSheet.create({
  card: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#F0E6E9',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  top: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4},
  name: {...Typography.callout, color: Colors.textPrimary, fontWeight: '700', flex: 1},
  tag: {borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 6},
  tagText: {...Typography.caption1, fontWeight: '700'},
  macro: {...Typography.caption1, color: Colors.textSecondary, marginBottom: 2},
  desc: {...Typography.caption1, color: Colors.textTertiary, lineHeight: 18},
  logBtn: {marginTop: Spacing.sm, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center'},
  logBtnText: {...Typography.caption1, color: Colors.primary, fontWeight: '700'},
});

// ── Meal log card (mirrors iOS LogsTableViewCell / diet.png) ──────────────
function MealRow({meal, onDelete}: {meal: any; onDelete: () => void}) {
  const [imgFailed, setImgFailed] = useState(false);
  const cal = Math.round(meal.customCalories ?? meal.calories ?? 0);
  const p = Math.round(meal.proteinContent ?? meal.proteinG ?? 0);
  const c = Math.round(meal.carbsContent ?? meal.carbsG ?? 0);
  const f = Math.round(meal.fatsContent ?? meal.fatsG ?? 0);

  const confirmDelete = () =>
    Alert.alert('Delete Meal', `Remove "${meal.name}"?`, [
      {text: 'Cancel', style: 'cancel'},
      {text: 'Delete', style: 'destructive', onPress: onDelete},
    ]);

  return (
    <Pressable style={ml.card} onLongPress={confirmDelete}>
      <View style={ml.thumbWrap}>
        {meal.imageUri && !imgFailed ? (
          <Image
            source={{uri: meal.imageUri}}
            style={ml.thumb}
            resizeMode="cover"
            onError={() => setImgFailed(true)}
          />
        ) : ImageMap.dietPlaceholder ? (
          <Image source={ImageMap.dietPlaceholder} style={ml.thumb} resizeMode="cover" />
        ) : (
          <Utensils color={Colors.primary} size={26} />
        )}
      </View>

      <View style={ml.body}>
        <View style={ml.topRow}>
          <Text style={ml.name} numberOfLines={1}>{meal.name}</Text>
          <TouchableOpacity
            onPress={confirmDelete}
            hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
            style={ml.delBtn}>
            <Trash2 color={Colors.textTertiary} size={16} />
          </TouchableOpacity>
        </View>

        <Text style={ml.cal}>{cal} kcal</Text>

        <View style={ml.macroRow}>
          <View style={ml.pill}>
            <View style={[ml.dot, {backgroundColor: '#34C759'}]} />
            <Text style={ml.pillText}>{p}g P</Text>
          </View>
          <View style={ml.pill}>
            <View style={[ml.dot, {backgroundColor: '#FF9500'}]} />
            <Text style={ml.pillText}>{c}g C</Text>
          </View>
          <View style={ml.pill}>
            <View style={[ml.dot, {backgroundColor: '#5856D6'}]} />
            <Text style={ml.pillText}>{f}g F</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const ml = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: 20,
    padding: 12,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  thumbWrap: {
    width: 68,
    height: 68,
    borderRadius: 14,
    backgroundColor: '#FCEEED',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  thumb: {width: 68, height: 68},
  body: {flex: 1},
  topRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  name: {...Typography.callout, color: Colors.textPrimary, fontWeight: '700', flex: 1, marginRight: 8},
  delBtn: {padding: 4},
  cal: {...Typography.footnote, color: Colors.primary, fontWeight: '700', marginTop: 2, marginBottom: 8},
  macroRow: {flexDirection: 'row', alignItems: 'center', gap: 8},
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7F7F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    gap: 5,
  },
  dot: {width: 7, height: 7, borderRadius: 3.5},
  pillText: {...Typography.caption, color: Colors.textSecondary, fontWeight: '600'},
});

// ── Add Meal Modal (Search Food Catalog) ─────────────────────────────────────
function AddMealModal({visible, onClose, onAdd}: {
  visible: boolean;
  onClose: () => void;
  onAdd: (m: {name: string; protein: number; carbs: number; fats: number; calories: number}) => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FoodItem[]>([]);

  useEffect(() => {
    if (visible) {
      setQuery('');
      // Limit to 80 results on open — rendering all at once causes jank
      setResults(foodListDataStore.searchFoodItems('').slice(0, 80));
    }
  }, [visible]);

  const handleSearch = (text: string) => {
    setQuery(text);
    setResults(foodListDataStore.searchFoodItems(text).slice(0, 80));
  };

  const renderItem = useCallback(({item}: {item: FoodItem}) => (
    <TouchableOpacity
      style={am.resultRow}
      onPress={() => {
        onAdd({
          name: item.name,
          protein: item.protein,
          carbs: item.carbs,
          fats: item.fat,
          calories: item.calories,
        });
        onClose();
      }}>
      <View style={am.resultInfo}>
        <Text style={am.resultName}>{item.name}</Text>
        <Text style={am.resultMacros}>
          {item.calories} kcal · P: {item.protein}g · C: {item.carbs}g · F: {item.fat}g
        </Text>
        <Text style={am.resultServing}>{item.servingSize} {item.unit}</Text>
      </View>
      <Plus color={Colors.primary} size={20} />
    </TouchableOpacity>
  ), [onAdd, onClose]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <SafeAreaView style={am.root}>
        <View style={am.header}>
          <TouchableOpacity onPress={onClose}>
            <Text style={am.cancel}>Cancel</Text>
          </TouchableOpacity>
          <Text style={am.title}>Search Food</Text>
          <View style={{width: 40}} />
        </View>

        <View style={am.searchContainer}>
          <TextInput
            style={am.input}
            placeholder="Search for food..."
            placeholderTextColor={Colors.textTertiary}
            value={query}
            onChangeText={handleSearch}
            autoFocus
          />
        </View>

        {/* FlatList instead of ScrollView+map — only renders visible rows */}
        <FlatList
          data={results}
          keyExtractor={(_, idx) => idx.toString()}
          renderItem={renderItem}
          initialNumToRender={20}
          maxToRenderPerBatch={20}
          windowSize={5}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={am.content}
          ListEmptyComponent={
            <Text style={am.noResults}>No food found for "{query}"</Text>
          }
        />
      </SafeAreaView>
    </Modal>
  );
}

const am = StyleSheet.create({
  root: {flex: 1, backgroundColor: Colors.white},
  header: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md,
    borderBottomWidth: 1, borderBottomColor: Colors.divider},
  title: {...Typography.title3, color: Colors.textPrimary},
  cancel: {...Typography.body, color: Colors.textSecondary},
  searchContainer: {padding: Spacing.lg, borderBottomWidth: 1, borderBottomColor: Colors.divider},
  input: {
    backgroundColor: Colors.primaryLight, borderRadius: 12, paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md, ...Typography.body, color: Colors.textPrimary,
  },
  content: {paddingBottom: 40},
  resultRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: Spacing.lg, borderBottomWidth: 1, borderBottomColor: Colors.divider
  },
  resultInfo: {flex: 1},
  resultName: {...Typography.callout, color: Colors.textPrimary, fontWeight: '600'},
  resultMacros: {...Typography.caption1, color: Colors.primary, marginTop: 4},
  resultServing: {...Typography.caption1, color: Colors.textTertiary, marginTop: 2},
  noResults: {...Typography.body, color: Colors.textTertiary, textAlign: 'center', marginTop: Spacing.xl}
});

// ── Main DietScreen ───────────────────────────────────────────────────────
export default function DietScreen() {
  const navigation = useNavigation<any>();
  const [meals, setMeals] = useState<any[]>([]);
  const [goals, setGoals] = useState(DEFAULT_GOALS);
  const [mealOutput, setMealOutput] = useState<MealRecommendationOutput | null>(null);
  const [mealLoading, setMealLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showLogMenu, setShowLogMenu] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const lastMealCount = useRef(-1);

  // Derived macro totals
  const totals = meals.reduce(
    (acc, m) => ({
      calories: acc.calories + (m.customCalories || 0),
      protein:  acc.protein  + (m.proteinContent || 0),
      carbs:    acc.carbs    + (m.carbsContent   || 0),
      fats:     acc.fats     + (m.fatsContent    || 0),
    }),
    {calories: 0, protein: 0, carbs: 0, fats: 0},
  );

  const loadData = useCallback(async () => {
    const [todayMeals, dietGoals, ctx] = await Promise.all([
      getTodayFoodLogs().catch(() => []),
      getDietGoals(),
      getOrCreateTodayContext().catch(() => null),
    ]);
    setMeals(todayMeals);
    setGoals(dietGoals);
    return todayMeals.length;
  }, []);

  const loadSuggestions = useCallback(async (mealCount: number, loggedNames: string[] = [], forceRefresh = false) => {
    // Only re-fetch when meal count actually changes or user explicitly pulls to refresh
    if (!forceRefresh && mealCount === lastMealCount.current) return;
    lastMealCount.current = mealCount;
    setMealLoading(true);
    try {
      const result = await aiBrain.getMealRecommendations(forceRefresh);
      // Filter out foods already logged today (case-insensitive match)
      const filtered = {
        ...result.output,
        foods: result.output.foods.filter(
          f => !loggedNames.some(
            n => n.toLowerCase().includes(f.name.toLowerCase()) ||
                 f.name.toLowerCase().includes(n.toLowerCase().split(' ')[0])
          )
        ),
      };
      setMealOutput(filtered);
    } catch {
      setMealOutput(null);
    } finally {
      setMealLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData().then(count => {
      // Pass empty loggedNames on first load
      loadSuggestions(count, []);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    const count = await loadData();
    lastMealCount.current = -1; // force suggestion refresh on pull-to-refresh
    const fresh = await getTodayFoodLogs().catch(() => []);
    await loadSuggestions(count, fresh.map((m: any) => m.name), true);
    setRefreshing(false);
  }, [loadData, loadSuggestions]);

  const handleAddMeal = useCallback(async (m: {name: string; protein: number; carbs: number; fats: number; calories: number}) => {
    try {
      const ctx = await getOrCreateTodayContext();
      await logFood(ctx.id, m.name, m.protein, m.carbs, m.fats, m.calories);
      const updatedMeals = await getTodayFoodLogs().catch(() => []);
      setMeals(updatedMeals);
      lastMealCount.current = -1;
      // Pass currently logged names so AI doesn't suggest them again
      loadSuggestions(updatedMeals.length, updatedMeals.map((meal: any) => meal.name));
    } catch (e) {
      Alert.alert('Error', 'Could not save the meal. Please try again.');
    }
  }, [loadSuggestions]);

  const handleDeleteMeal = useCallback(async (id: string) => {
    try {
      await deleteFood(id);
      const count = await loadData();
      lastMealCount.current = -1;
      loadSuggestions(count);
    } catch {}
  }, [loadData, loadSuggestions]);

  const handleLogFromSuggestion = useCallback((food: FoodCard) => {
    // Pre-fill values from AI suggestion — approximate macros from description
    handleAddMeal({
      name: food.name,
      protein: 15, carbs: 30, fats: 10,  // placeholder — user can edit
      calories: parseInt(food.calories?.replace(/\D/g, '') || '250', 10),
    });
  }, [handleAddMeal]);

  const {obs, sub} = getObservationLine(
    Math.round(totals.protein), Math.round(totals.carbs), Math.round(totals.fats),
    goals.protein, goals.carbs, goals.fats,
  );

  const allGoalsMet = totals.protein >= goals.protein && totals.carbs >= goals.carbs && totals.fats >= goals.fats;

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}>

        {/* iOS-matched scrollable top header: Calendar circle + large Diet title */}
        <View style={styles.topActionRow}>
          <TouchableOpacity
            style={styles.topCircleBtn}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('DietCalendar')}>
            <CalendarDays size={20} color={Colors.textPrimary} />
          </TouchableOpacity>
        </View>
        <Text style={styles.largeTitle}>Diet</Text>

        {/* Section 0: Macro ring (tap → NutritionChart matching iOS) */}
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => navigation.navigate('NutritionChart')}>
          <MacroRing
            calories={Math.round(totals.calories)} goalCalories={goals.calories}
            protein={Math.round(totals.protein)}   goalProtein={goals.protein}
            carbs={Math.round(totals.carbs)}        goalCarbs={goals.carbs}
            fats={Math.round(totals.fats)}          goalFats={goals.fats}
          />
        </TouchableOpacity>

        {/* Section 1: AI Suggestions */}
        <Text style={styles.sectionHeader}>Suggestions For Today</Text>
        <View style={styles.sectionCard}>
          <Text style={styles.obsLine}>{obs}</Text>
          <Text style={styles.subObs}>{sub}</Text>

          {mealLoading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator color={Colors.primary} size="small" />
              <Text style={styles.loadingText}>Getting personalised suggestions…</Text>
            </View>
          ) : allGoalsMet ? (
            <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: Spacing.md}}>
              <PartyPopper color="#4CAF50" size={20} style={{marginRight: 8}} />
              <Text style={styles.goalsMetText}>All macro goals met! Great work today.</Text>
            </View>
          ) : mealOutput ? (
            mealOutput.foods.map((food, i) => (
              <FoodSuggestionCard key={i} food={food} onLog={handleLogFromSuggestion} />
            ))
          ) : (
            <Text style={styles.errorText}>Could not load suggestions. Pull to refresh.</Text>
          )}
        </View>

        {/* Section 2: Today's Meals (standalone iOS cards) */}
        <Text style={styles.sectionHeader}>Today&apos;s Meals</Text>
        {meals.length === 0 ? (
          <View style={styles.sectionCard}>
            <View style={styles.emptyState}>
              <View style={styles.emptyIconWrap}>
                <Utensils color={Colors.textTertiary} size={32} />
              </View>
              <Text style={styles.emptyText}>No meals logged yet today</Text>
              <Text style={styles.emptySubText}>Tap + to log your first meal</Text>
            </View>
          </View>
        ) : (
          meals.map(m => (
            <MealRow key={m.id} meal={m} onDelete={() => handleDeleteMeal(m.id)} />
          ))
        )}
      </ScrollView>

      {/* FAB — mirrors the pink circular Add button in iOS diet.png */}
      <TouchableOpacity style={styles.fab} onPress={() => setShowLogMenu(true)} activeOpacity={0.85}>
        <Plus color={Colors.white} size={28} />
      </TouchableOpacity>

      {/* iOS-style Add Meal Action Sheet */}
      <Modal
        visible={showLogMenu}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLogMenu(false)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setShowLogMenu(false)}>
          <View style={styles.menuSheet}>
            <Text style={styles.menuTitle}>Log a Meal</Text>
            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setShowLogMenu(false);
                setShowAddModal(true);
              }}>
              <View style={styles.menuIconWrap}>
                <Search color={Colors.primary} size={18} />
              </View>
              <View style={{flex: 1}}>
                <Text style={styles.menuRowTitle}>Search Food Catalog</Text>
                <Text style={styles.menuRowSub}>Pick from curated Indian & PCOS foods</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setShowLogMenu(false);
                navigation.navigate('DescribeFood');
              }}>
              <View style={styles.menuIconWrap}>
                <Sparkles color={Colors.primary} size={18} />
              </View>
              <View style={{flex: 1}}>
                <Text style={styles.menuRowTitle}>Describe Meal (AI)</Text>
                <Text style={styles.menuRowSub}>Type what you ate for instant macro estimate</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setShowLogMenu(false);
                navigation.navigate('FoodScanner');
              }}>
              <View style={styles.menuIconWrap}>
                <Camera color={Colors.primary} size={18} />
              </View>
              <View style={{flex: 1}}>
                <Text style={styles.menuRowTitle}>Scan Food Photo (AI)</Text>
                <Text style={styles.menuRowSub}>Snap your plate with Gemini Vision</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.menuRow, {borderBottomWidth: 0}]}
              onPress={() => {
                setShowLogMenu(false);
                navigation.navigate('BarcodeScanner');
              }}>
              <View style={styles.menuIconWrap}>
                <ScanBarcode color={Colors.primary} size={18} />
              </View>
              <View style={{flex: 1}}>
                <Text style={styles.menuRowTitle}>Scan Barcode</Text>
                <Text style={styles.menuRowSub}>Scan packaged food nutrition label</Text>
              </View>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>

      <AddMealModal
        visible={showAddModal}
        onClose={() => setShowAddModal(false)}
        onAdd={handleAddMeal}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: Colors.primaryLight},
  scroll: {flex: 1},
  content: {paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, paddingBottom: 120},
  topActionRow: {flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 4},
  topCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  largeTitle: {
    fontSize: 34,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
    letterSpacing: -0.5,
  },
  sectionHeader: {
    ...Typography.title3, color: Colors.textPrimary,
    marginBottom: Spacing.sm, marginTop: Spacing.xs,
  },
  describeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    gap: 12,
    borderWidth: 1,
    borderColor: '#f5d0de',
  },
  describeIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#fee6f3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  describeTitle: {...Typography.callout, fontWeight: '700', color: Colors.textPrimary},
  describeSub: {...Typography.caption1, color: Colors.textSecondary, marginTop: 2},
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'flex-end',
    padding: Spacing.md,
  },
  menuSheet: {
    backgroundColor: Colors.white,
    borderRadius: 24,
    padding: Spacing.lg,
    marginBottom: 12,
  },
  menuTitle: {
    ...Typography.title3,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  menuIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#fee6f3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuRowTitle: {...Typography.callout, fontWeight: '700', color: Colors.textPrimary},
  menuRowSub: {...Typography.caption1, color: Colors.textSecondary, marginTop: 2},
  sectionCard: {
    backgroundColor: Colors.cardBackground, borderRadius: 20, padding: Spacing.lg,
    marginBottom: Spacing.lg,
    shadowColor: '#000', shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  obsLine: {...Typography.callout, color: Colors.textPrimary, fontWeight: '600', marginBottom: 4},
  subObs: {...Typography.caption1, color: Colors.textSecondary, marginBottom: Spacing.md},
  loadingRow: {flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: Spacing.md},
  loadingText: {...Typography.caption1, color: Colors.textTertiary},
  goalsMetText: {...Typography.callout, color: '#4CAF50', fontWeight: '600'},
  errorText: {...Typography.caption1, color: Colors.textTertiary, textAlign: 'center', padding: Spacing.md},
  emptyState: {alignItems: 'center', paddingVertical: Spacing.xl},
  emptyIconWrap: {width: 64, height: 64, borderRadius: 32, backgroundColor: Colors.divider, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.md},
  emptyText: {...Typography.callout, color: Colors.textSecondary, fontWeight: '600'},
  emptySubText: {...Typography.caption1, color: Colors.textTertiary, marginTop: 4},
  fab: {
    position: 'absolute', bottom: 92, right: 20,
    width: 54, height: 54, borderRadius: 27,
    backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center',
    shadowColor: Colors.primary, shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.35, shadowRadius: 8, elevation: 6,
  },
});
