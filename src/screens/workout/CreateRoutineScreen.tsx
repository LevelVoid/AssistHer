/**
 * CreateRoutineScreen — port of CreateRoutineViewController.swift.
 *
 * Lets users:
 *   1. Name the routine
 *   2. Add exercises from the catalogue (searchable)
 *   3. Set sets + reps (or duration for cardio)
 *   4. Reorder / remove exercises
 *   5. Save to AsyncStorage via UserRoutineStore
 */

import React, {useState, useCallback} from 'react';
import {
  View, Text, StyleSheet, Modal, TextInput,
  TouchableOpacity, FlatList, Alert, ScrollView, Platform, StatusBar, Image,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Dumbbell, X, Check} from 'lucide-react-native';
import {Colors, Typography, Spacing} from '../../theme';
import {EXERCISES} from '../../models/stores/ExerciseDataStore';
import {ImageMap} from '../../assets/images/ImageMap';
import {saveUserRoutine, makeId, UserRoutine, RoutineExercise} from '../../models/stores/UserRoutineStore';

// ── All exercises as an array ─────────────────────────────────────────────
const ALL_EXERCISES = Object.values(EXERCISES);

// ── Exercise search picker ────────────────────────────────────────────────
function ExercisePicker({onPick, onClose}: {onPick: (name: string) => void; onClose: () => void}) {
  const [q, setQ] = useState('');
  const filtered = q.trim()
    ? ALL_EXERCISES.filter(e => e.name.toLowerCase().includes(q.toLowerCase()))
    : ALL_EXERCISES;

  return (
    <Modal animationType="slide" presentationStyle="pageSheet" statusBarTranslucent>
      <SafeAreaView style={[ep.root, {paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0}]} edges={['top']}>
        <View style={ep.header}>
          <TouchableOpacity onPress={onClose}><Text style={ep.cancel}>Cancel</Text></TouchableOpacity>
          <Text style={ep.title}>Add Exercise</Text>
          <View style={{width: 60}} />
        </View>
        <View style={ep.searchWrap}>
          <TextInput
            style={ep.input}
            placeholder="Search exercises…"
            placeholderTextColor={Colors.textTertiary}
            value={q}
            onChangeText={setQ}
            autoFocus
          />
        </View>
        <FlatList
          data={filtered}
          keyExtractor={item => item.name}
          initialNumToRender={20}
          keyboardShouldPersistTaps="handled"
          renderItem={({item}) => {
            const imgKey = item.image ? item.image.replace(/ /g, '_') : null;
            const imgSrc = imgKey && ImageMap[imgKey] ? ImageMap[imgKey] : null;
            return (
              <TouchableOpacity style={ep.row} onPress={() => onPick(item.name)}>
                {imgSrc ? (
                  <Image source={imgSrc} style={ep.thumb} resizeMode="contain" />
                ) : (
                  <View style={ep.thumbPlaceholder}>
                    <Dumbbell color={Colors.primary} size={20} />
                  </View>
                )}
                <View style={ep.rowInfo}>
                  <Text style={ep.rowName}>{item.name}</Text>
                  <Text style={ep.rowMeta}>{item.muscleGroup} · {item.equipment} · {item.level}</Text>
                </View>
                <Text style={ep.plus}>+</Text>
              </TouchableOpacity>
            );
          }}
        />
      </SafeAreaView>
    </Modal>
  );
}

const ep = StyleSheet.create({
  root: {flex: 1, backgroundColor: Colors.white},
  header: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md,
    borderBottomWidth: 1, borderBottomColor: Colors.divider},
  cancel: {...Typography.body, color: Colors.textSecondary},
  title: {...Typography.title3, color: Colors.textPrimary},
  searchWrap: {padding: Spacing.lg, borderBottomWidth: 1, borderBottomColor: Colors.divider},
  input: {backgroundColor: Colors.primaryLight, borderRadius: 12, paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md, ...Typography.body, color: Colors.textPrimary},
  row: {flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg, borderBottomWidth: 1, borderBottomColor: Colors.divider},
  thumb: {width: 52, height: 52, borderRadius: 10, marginRight: Spacing.md,
    backgroundColor: Colors.primaryLight},
  thumbPlaceholder: {width: 52, height: 52, borderRadius: 10, marginRight: Spacing.md,
    backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center'},
  rowInfo: {flex: 1},
  rowName: {...Typography.callout, color: Colors.textPrimary, fontWeight: '600'},
  rowMeta: {...Typography.caption1, color: Colors.textTertiary, marginTop: 2, textTransform: 'capitalize'},
  plus: {fontSize: 26, color: Colors.primary, fontWeight: '300'},
});

// ── Exercise row in the routine builder ───────────────────────────────────
function ExRow({ex, onChange, onRemove}: {
  ex: RoutineExercise;
  onChange: (updated: RoutineExercise) => void;
  onRemove: () => void;
}) {
  const isCardio = ex.reps === 0;
  return (
    <View style={er.card}>
      <View style={er.top}>
        <Text style={er.name} numberOfLines={1}>{ex.exerciseName}</Text>
        <TouchableOpacity onPress={onRemove} style={{padding: 4}}>
          <X color={Colors.textTertiary} size={20} />
        </TouchableOpacity>
      </View>
      <View style={er.row}>
        {!isCardio ? (
          <>
            {/* Sets */}
            <View style={er.field}>
              <Text style={er.fieldLabel}>Sets</Text>
              <View style={er.stepper}>
                <TouchableOpacity
                  style={er.stepBtn}
                  onPress={() => onChange({...ex, sets: Math.max(1, ex.sets - 1)})}>
                  <Text style={er.stepTxt}>−</Text>
                </TouchableOpacity>
                <Text style={er.stepVal}>{ex.sets}</Text>
                <TouchableOpacity
                  style={er.stepBtn}
                  onPress={() => onChange({...ex, sets: Math.min(10, ex.sets + 1)})}>
                  <Text style={er.stepTxt}>+</Text>
                </TouchableOpacity>
              </View>
            </View>
            {/* Reps */}
            <View style={er.field}>
              <Text style={er.fieldLabel}>Reps</Text>
              <View style={er.stepper}>
                <TouchableOpacity
                  style={er.stepBtn}
                  onPress={() => onChange({...ex, reps: Math.max(1, ex.reps - 1)})}>
                  <Text style={er.stepTxt}>−</Text>
                </TouchableOpacity>
                <Text style={er.stepVal}>{ex.reps}</Text>
                <TouchableOpacity
                  style={er.stepBtn}
                  onPress={() => onChange({...ex, reps: Math.min(50, ex.reps + 1)})}>
                  <Text style={er.stepTxt}>+</Text>
                </TouchableOpacity>
              </View>
            </View>
          </>
        ) : (
          /* Duration for cardio */
          <View style={er.field}>
            <Text style={er.fieldLabel}>Duration (sec)</Text>
            <View style={er.stepper}>
              <TouchableOpacity
                style={er.stepBtn}
                onPress={() => onChange({...ex, durationSeconds: Math.max(10, (ex.durationSeconds ?? 30) - 10)})}>
                <Text style={er.stepTxt}>−</Text>
              </TouchableOpacity>
              <Text style={er.stepVal}>{ex.durationSeconds ?? 30}s</Text>
              <TouchableOpacity
                style={er.stepBtn}
                onPress={() => onChange({...ex, durationSeconds: Math.min(600, (ex.durationSeconds ?? 30) + 10)})}>
                <Text style={er.stepTxt}>+</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

const er = StyleSheet.create({
  card: {backgroundColor: Colors.cardBackground, borderRadius: 16, padding: Spacing.md,
    marginBottom: Spacing.sm,
    shadowColor: '#000', shadowOffset: {width: 0, height: 1}, shadowOpacity: 0.05, shadowRadius: 4, elevation: 1},
  top: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10},
  name: {...Typography.callout, color: Colors.textPrimary, fontWeight: '700', flex: 1},
  row: {flexDirection: 'row', gap: Spacing.lg},
  field: {alignItems: 'center'},
  fieldLabel: {...Typography.caption1, color: Colors.textTertiary, marginBottom: 6, fontWeight: '600'},
  stepper: {flexDirection: 'row', alignItems: 'center', gap: 10},
  stepBtn: {width: 32, height: 32, borderRadius: 16, backgroundColor: Colors.primaryLight,
    alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: Colors.primaryBorder},
  stepTxt: {fontSize: 20, color: Colors.primary, fontWeight: '700', lineHeight: 20},
  stepVal: {...Typography.title3, color: Colors.textPrimary, minWidth: 36, textAlign: 'center'},
});

// ── Main Create Routine Screen ────────────────────────────────────────────
interface Props {
  visible: boolean;
  editRoutine?: UserRoutine | null;   // pass to edit existing
  onClose: () => void;
  onSaved: (r: UserRoutine) => void;
}

export default function CreateRoutineScreen({visible, editRoutine, onClose, onSaved}: Props) {
  const [name, setName] = useState(editRoutine?.name ?? '');
  const [exList, setExList] = useState<RoutineExercise[]>(editRoutine?.exercises ?? []);
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);

  // Reset when opened with new data
  React.useEffect(() => {
    if (visible) {
      setName(editRoutine?.name ?? '');
      setExList(editRoutine?.exercises ?? []);
    }
  }, [visible, editRoutine]);

  const addExercise = useCallback((exName: string) => {
    const info = EXERCISES[exName];
    const isCardio = info?.muscleGroup === 'cardio';
    const newEx: RoutineExercise = isCardio
      ? {exerciseName: exName, sets: 1, reps: 0, durationSeconds: 30}
      : {exerciseName: exName, sets: 3, reps: 12};
    setExList(prev => [...prev, newEx]);
    setShowPicker(false);
  }, []);

  const updateEx = useCallback((idx: number, updated: RoutineExercise) => {
    setExList(prev => prev.map((e, i) => i === idx ? updated : e));
  }, []);

  const removeEx = useCallback((idx: number) => {
    setExList(prev => prev.filter((_, i) => i !== idx));
  }, []);

  const handleSave = async () => {
    if (!name.trim()) { Alert.alert('Name required', 'Please give your routine a name.'); return; }
    if (exList.length === 0) { Alert.alert('No exercises', 'Add at least one exercise.'); return; }
    setSaving(true);
    try {
      const routine: UserRoutine = {
        id: editRoutine?.id ?? makeId(),
        name: name.trim(),
        exercises: exList,
        createdAt: editRoutine?.createdAt ?? Date.now(),
      };
      await saveUserRoutine(routine);
      onSaved(routine);
      onClose();
    } catch {
      Alert.alert('Error', 'Could not save routine. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" statusBarTranslucent>
      <SafeAreaView style={[cr.root, {paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0}]} edges={['top']}>
        {/* Header */}
        <View style={cr.header}>
          <TouchableOpacity onPress={onClose}><Text style={cr.cancel}>Cancel</Text></TouchableOpacity>
          <Text style={cr.title}>{editRoutine ? 'Edit Routine' : 'New Routine'}</Text>
          <TouchableOpacity onPress={handleSave} disabled={saving}>
            <Text style={[cr.save, saving && {opacity: 0.5}]}>Save</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={cr.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>

          {/* Routine name */}
          <Text style={cr.sectionLabel}>Routine Name</Text>
          <TextInput
            style={cr.nameInput}
            placeholder="e.g. Morning Strength"
            placeholderTextColor={Colors.textTertiary}
            value={name}
            onChangeText={setName}
            maxLength={60}
          />

          {/* Exercise list */}
          <View style={cr.sectionRow}>
            <Text style={cr.sectionLabel}>Exercises ({exList.length})</Text>
            <TouchableOpacity style={cr.addExBtn} onPress={() => setShowPicker(true)}>
              <Text style={cr.addExTxt}>+ Add</Text>
            </TouchableOpacity>
          </View>

          {exList.length === 0 && (
            <View style={cr.empty}>
              <View style={cr.emptyIconWrap}>
                <Dumbbell color={Colors.primary} size={32} />
              </View>
              <Text style={cr.emptyText}>Tap "+ Add" to add exercises</Text>
            </View>
          )}

          {exList.map((ex, i) => (
            <ExRow
              key={`${ex.exerciseName}-${i}`}
              ex={ex}
              onChange={updated => updateEx(i, updated)}
              onRemove={() => removeEx(i)}
            />
          ))}

          {exList.length > 0 && (
            <TouchableOpacity style={cr.saveBtn} onPress={handleSave} disabled={saving}>
              {!saving && <Check color={Colors.white} size={20} style={{marginRight: 6}} />}
              <Text style={cr.saveBtnText}>{saving ? 'Saving…' : 'Save Routine'}</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </SafeAreaView>

      {showPicker && (
        <ExercisePicker
          onPick={addExercise}
          onClose={() => setShowPicker(false)}
        />
      )}
    </Modal>
  );
}

const cr = StyleSheet.create({
  root: {flex: 1, backgroundColor: Colors.primaryLight},
  header: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md,
    borderBottomWidth: 1, borderBottomColor: Colors.divider,
    backgroundColor: Colors.cardBackground},
  cancel: {...Typography.body, color: Colors.textSecondary},
  title: {...Typography.title3, color: Colors.textPrimary},
  save: {...Typography.body, color: Colors.primary, fontWeight: '700'},
  content: {padding: Spacing.lg, paddingBottom: 60},
  sectionLabel: {...Typography.footnote, color: Colors.textSecondary, fontWeight: '700',
    textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: Spacing.sm},
  sectionRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: Spacing.sm, marginTop: Spacing.lg},
  nameInput: {backgroundColor: Colors.cardBackground, borderRadius: 14,
    paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md,
    ...Typography.body, color: Colors.textPrimary, marginBottom: Spacing.lg,
    borderWidth: 1.5, borderColor: Colors.primaryBorder},
  addExBtn: {backgroundColor: Colors.primary, borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 6},
  addExTxt: {...Typography.caption1, color: Colors.white, fontWeight: '700'},
  empty: {alignItems: 'center', paddingVertical: Spacing.xl,
    backgroundColor: Colors.cardBackground, borderRadius: 16, marginBottom: Spacing.md},
  emptyIconWrap: {width: 64, height: 64, borderRadius: 32, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.md},
  emptyText: {...Typography.callout, color: Colors.textTertiary},
  saveBtn: {marginTop: Spacing.xl, backgroundColor: Colors.primary, borderRadius: 16,
    paddingVertical: Spacing.lg, flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    shadowColor: Colors.primary, shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.35, shadowRadius: 8, elevation: 6},
  saveBtnText: {...Typography.title3, color: Colors.white, fontWeight: '700'},
});
