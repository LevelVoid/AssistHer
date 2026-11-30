/**
 * ProfileScreen — port of HealthDetailsTableViewController.swift
 *
 * Sections:
 *   1. Profile header (name + avatar initials)
 *   2. Health details (DOB, height, weight) — editable
 *   3. Lifestyle (diet pattern, activity level, PCOS phenotype)
 *   4. About / App info
 *
 * Data: WatermelonDB UserStore (read + update)
 */

import React, {useEffect, useState, useCallback} from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Alert, Modal, Pressable, RefreshControl, ActivityIndicator,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useNavigation} from '@react-navigation/native';
import {Bell, CloudUpload, CloudDownload, LogOut} from 'lucide-react-native';
import {Colors, Typography, Spacing} from '../../theme';
import {getUser, updateUser} from '../../models/stores/UserStore';
import {useAppStore} from '../../stores/appStore';
import {firebasePlatform} from '../../services/firebase/FirebasePlatformService';
import {
  backupToFirestore,
  restoreFromFirestore,
  getLastBackupTimestamp,
} from '../../services/firebase/FirestoreBackupService';
import {FirebaseAIHybridEngine} from '../../services/ai/FirebaseAIHybridEngine';

// ── Option picker modal ───────────────────────────────────────────────────
function PickerModal({
  visible, title, options, selected, onSelect, onClose,
}: {
  visible: boolean; title: string; options: string[];
  selected: string; onSelect: (v: string) => void; onClose: () => void;
}) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <SafeAreaView style={pm.root}>
        <View style={pm.header}>
          <Text style={pm.title}>{title}</Text>
          <TouchableOpacity onPress={onClose}><Text style={pm.done}>Done</Text></TouchableOpacity>
        </View>
        <ScrollView>
          {options.map(opt => (
            <Pressable key={opt} style={pm.row} onPress={() => { onSelect(opt); onClose(); }}>
              <Text style={[pm.rowText, selected === opt && pm.rowTextSelected]}>{opt}</Text>
              {selected === opt && <Text style={pm.check}>✓</Text>}
            </Pressable>
          ))}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const pm = StyleSheet.create({
  root: {flex: 1, backgroundColor: Colors.white},
  header: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md,
    borderBottomWidth: 1, borderBottomColor: Colors.divider},
  title: {...Typography.title3, color: Colors.textPrimary},
  done: {...Typography.body, color: Colors.primary, fontWeight: '700'},
  row: {paddingHorizontal: Spacing.xl, paddingVertical: Spacing.lg,
    borderBottomWidth: 1, borderBottomColor: Colors.divider,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  rowText: {...Typography.body, color: Colors.textPrimary},
  rowTextSelected: {color: Colors.primary, fontWeight: '600'},
  check: {color: Colors.primary, fontWeight: '700', fontSize: 20},
});

// ── Section helpers ───────────────────────────────────────────────────────
function SectionHeader({title}: {title: string}) {
  return <Text style={sh.text}>{title.toUpperCase()}</Text>;
}
const sh = StyleSheet.create({
  text: {...Typography.caption1, color: Colors.textTertiary, fontWeight: '700',
    letterSpacing: 0.5, paddingHorizontal: Spacing.lg, paddingTop: Spacing.xl,
    paddingBottom: Spacing.sm},
});

function InfoRow({
  label, value, editable = false, onEdit, picker = false,
}: {
  label: string; value: string; editable?: boolean;
  onEdit?: (v: string) => void; picker?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  useEffect(() => { setDraft(value); }, [value]);

  if (editable && editing && !picker) {
    return (
      <View style={ir.row}>
        <Text style={ir.label}>{label}</Text>
        <TextInput
          style={ir.input}
          value={draft}
          onChangeText={setDraft}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={() => { onEdit?.(draft); setEditing(false); }}
          onBlur={() => { onEdit?.(draft); setEditing(false); }}
        />
      </View>
    );
  }

  return (
    <TouchableOpacity
      style={ir.row}
      onPress={() => editable && setEditing(true)}
      activeOpacity={editable ? 0.6 : 1}>
      <Text style={ir.label}>{label}</Text>
      <View style={ir.right}>
        <Text style={[ir.value, !value && ir.placeholder]}>
          {value || 'Not set'}
        </Text>
        {editable && <Text style={ir.chevron}>›</Text>}
      </View>
    </TouchableOpacity>
  );
}

const ir = StyleSheet.create({
  row: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: Colors.white, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md,
    borderBottomWidth: 1, borderBottomColor: Colors.divider, minHeight: 52},
  label: {...Typography.body, color: Colors.textPrimary},
  right: {flexDirection: 'row', alignItems: 'center', gap: 6},
  value: {...Typography.body, color: Colors.textSecondary},
  placeholder: {color: Colors.textTertiary, fontStyle: 'italic'},
  input: {...Typography.body, color: Colors.primary, minWidth: 100, textAlign: 'right'},
  chevron: {color: Colors.textTertiary, fontSize: 22, fontWeight: '300'},
});

// ── Age from DOB ──────────────────────────────────────────────────────────
function ageFromDOB(dob: string): string {
  if (!dob) return '—';
  const birth = new Date(dob);
  const now = new Date();
  const age = now.getFullYear() - birth.getFullYear();
  return `${age} years`;
}

function formatDOB(dob: string): string {
  if (!dob) return '—';
  const d = new Date(dob);
  return d.toLocaleDateString('en-IN', {day: '2-digit', month: 'short', year: 'numeric'});
}

// ── Option maps (mirror iOS onboarding labels) ────────────────────────────
const DIET_OPTIONS = ['Balanced diet', 'High sugar / processed food', 'Irregular eating patterns', 'Not sure yet'];
const ACTIVITY_OPTIONS = ['Mostly sedentary', 'Lightly active', 'Moderately active', 'Very active'];
const PHENOTYPE_OPTIONS = ['Type A (Classic)', 'Type B (Non-classic)', 'Type C (Ovulatory)', 'Type D (Non-androgenic)', 'I Don\'t Know'];

const DIET_TO_DB: Record<string, string> = {
  'Balanced diet': 'balanced', 'High sugar / processed food': 'highSugar',
  'Irregular eating patterns': 'irregular', 'Not sure yet': 'unsure',
};
const DB_TO_DIET: Record<string, string> = Object.fromEntries(Object.entries(DIET_TO_DB).map(([k,v])=>[v,k]));

const ACTIVITY_TO_DB: Record<string, string> = {
  'Mostly sedentary': 'sedentary', 'Lightly active': 'lightlyActive',
  'Moderately active': 'active', 'Very active': 'veryActive',
};
const DB_TO_ACTIVITY: Record<string, string> = Object.fromEntries(Object.entries(ACTIVITY_TO_DB).map(([k,v])=>[v,k]));

const PHENOTYPE_TO_DB: Record<string, string> = {
  'Type A (Classic)': 'typeA', 'Type B (Non-classic)': 'typeB',
  'Type C (Ovulatory)': 'typeC', 'Type D (Non-androgenic)': 'typeD', "I Don't Know": 'unknown',
};
const DB_TO_PHENOTYPE: Record<string, string> = Object.fromEntries(Object.entries(PHENOTYPE_TO_DB).map(([k,v])=>[v,k]));

// ── Main Screen ───────────────────────────────────────────────────────────
export default function ProfileScreen() {
  const navigation = useNavigation<any>();
  const firebaseUser = useAppStore(s => s.firebaseUser);
  const setFirebaseUser = useAppStore(s => s.setFirebaseUser);
  const [user, setUser] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [picker, setPicker] = useState<{field: string; options: string[]} | null>(null);
  const [heightUnit, setHeightUnit] = useState<'cm' | 'in'>('cm');
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lbs'>('kg');
  const [backingUp, setBackingUp] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [lastBackupMs, setLastBackupMs] = useState<number | null>(getLastBackupTimestamp());
  const [remoteModel, setRemoteModel] = useState<string>('gemini-3.5-flash');

  useEffect(() => {
    new FirebaseAIHybridEngine()
      .getRemoteAIConfig()
      .then(cfg => setRemoteModel(cfg.cloudModel))
      .catch(() => {});
  }, []);

  const handleBackup = async () => {
    if (backingUp) return;
    setBackingUp(true);
    try {
      const res = await backupToFirestore();
      setLastBackupMs(res.timestampMs);
      Alert.alert('Backup Complete', res.summary);
    } catch (e: any) {
      Alert.alert('Backup Failed', e?.message || 'Could not back up to Cloud Firestore.');
    } finally {
      setBackingUp(false);
    }
  };

  const handleRestore = async () => {
    if (restoring) return;
    setRestoring(true);
    try {
      const res = await restoreFromFirestore();
      await load();
      Alert.alert(res.restored ? 'Restore Complete' : 'No Backup', res.summary);
    } catch (e: any) {
      Alert.alert('Restore Failed', e?.message || 'Could not restore from Cloud Firestore.');
    } finally {
      setRestoring(false);
    }
  };

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Sign out of your AssistHer Firebase account?', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await firebasePlatform.signOut();
          setFirebaseUser(null);
        },
      },
    ]);
  };

  const load = useCallback(async () => {
    const u = await getUser().catch(() => null);
    setUser(u);
  }, []);

  useEffect(() => { load(); }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const save = useCallback(async (field: string, rawValue: string) => {
    if (!user) return;
    setSaving(true);
    try {
      // Cast numeric fields; pass enum fields as-is (already DB values)
      const numericFields = ['heightCm', 'weightKg'];
      const value: any = numericFields.includes(field) ? parseFloat(rawValue) : rawValue;
      await updateUser(user.id, {[field]: value} as any);
      await load();
    } catch {
      Alert.alert('Error', 'Could not save changes. Please try again.');
    } finally {
      setSaving(false);
    }
  }, [user, load]);

  const initials = user?.name
    ? user.name.split(' ').map((w: string) => w[0]).join('').slice(0, 2).toUpperCase()
    : '?';

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}>

        {/* Profile header */}
        <View style={styles.headerCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <Text style={styles.userName}>{user?.name || 'Loading…'}</Text>
          <Text style={styles.userSub}>
            {user?.dateOfBirth ? ageFromDOB(user.dateOfBirth) : ''}{user?.pcosPhenotype && user.pcosPhenotype !== 'unknown' ? ` · PCOS ${(DB_TO_PHENOTYPE[user.pcosPhenotype] || '').replace(/Type [A-D] \(/, '').replace(')', '')}` : ''}
          </Text>
        </View>

        {/* Reminders (matches iOS ProfileTableViewController) */}
        <SectionHeader title="Preferences" />
        <View style={styles.card}>
          <TouchableOpacity
            style={[ir.row, {borderBottomWidth: 0}]}
            onPress={() => navigation.navigate('Reminders')}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
              <View style={{width: 30, height: 30, borderRadius: 8, backgroundColor: '#fee6f3', alignItems: 'center', justifyContent: 'center'}}>
                <Bell color={Colors.primary} size={16} />
              </View>
              <Text style={ir.label}>Reminders</Text>
            </View>
            <Text style={ir.chevron}>›</Text>
          </TouchableOpacity>
        </View>

        {/* Health Details */}
        <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', paddingRight: Spacing.lg}}>
          <SectionHeader title="Health Details" />
          <View style={{flexDirection: 'row', gap: 6, paddingBottom: 6}}>
            <TouchableOpacity
              onPress={() => setHeightUnit(u => (u === 'cm' ? 'in' : 'cm'))}
              style={{backgroundColor: Colors.white, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10}}>
              <Text style={{fontSize: 13, fontWeight: '700', color: Colors.primary}}>{heightUnit.toUpperCase()}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setWeightUnit(u => (u === 'kg' ? 'lbs' : 'kg'))}
              style={{backgroundColor: Colors.white, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10}}>
              <Text style={{fontSize: 13, fontWeight: '700', color: Colors.primary}}>{weightUnit.toUpperCase()}</Text>
            </TouchableOpacity>
          </View>
        </View>
        <View style={styles.card}>
          <InfoRow label="Full Name" value={user?.name || ''} editable
            onEdit={v => save('name', v)} />
          <InfoRow
            label="Date of Birth"
            value={user?.dateOfBirth ? formatDOB(user.dateOfBirth) : ''}
            editable
            onEdit={v => {
              const parsed = new Date(v);
              if (!isNaN(parsed.getTime())) {
                save('dateOfBirth', parsed.toISOString().split('T')[0]);
              }
            }}
          />
          <InfoRow label="Age" value={user?.dateOfBirth ? ageFromDOB(user.dateOfBirth) : '—'} />
          <InfoRow
            label="Height"
            value={
              user?.heightCm
                ? heightUnit === 'cm'
                  ? `${Math.round(user.heightCm)} cm`
                  : `${(user.heightCm / 2.54).toFixed(1)} in`
                : ''
            }
            editable
            onEdit={v => {
              const n = parseFloat(v);
              if (isNaN(n)) return;
              const cm = heightUnit === 'cm' ? n : n * 2.54;
              if (cm > 50 && cm < 250) save('heightCm', String(Math.round(cm * 10) / 10));
            }}
          />
          <InfoRow
            label="Weight"
            value={
              user?.weightKg
                ? weightUnit === 'kg'
                  ? `${Math.round(user.weightKg * 10) / 10} kg`
                  : `${(user.weightKg * 2.20462).toFixed(1)} lbs`
                : ''
            }
            editable
            onEdit={v => {
              const n = parseFloat(v);
              if (isNaN(n)) return;
              const kg = weightUnit === 'kg' ? n : n / 2.20462;
              if (kg > 20 && kg < 300) save('weightKg', String(Math.round(kg * 10) / 10));
            }}
          />
          <InfoRow
            label="BMI"
            value={
              user?.heightCm && user?.weightKg
                ? (() => {
                    const bmi = user.weightKg / Math.pow(user.heightCm / 100, 2);
                    const cat = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal' : bmi < 30 ? 'Overweight' : 'Obese';
                    return `${bmi.toFixed(1)} (${cat})`;
                  })()
                : '—'
            }
          />
        </View>

        {/* Lifestyle */}
        <SectionHeader title="Lifestyle" />
        <View style={styles.card}>
          <TouchableOpacity style={ir.row} onPress={() => setPicker({field: 'dietPattern', options: DIET_OPTIONS})}>
            <Text style={ir.label}>Diet Pattern</Text>
            <View style={ir.right}>
              <Text style={ir.value}>{DB_TO_DIET[user?.dietPattern] || '—'}</Text>
              <Text style={ir.chevron}>›</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity style={ir.row} onPress={() => setPicker({field: 'activityLevel', options: ACTIVITY_OPTIONS})}>
            <Text style={ir.label}>Activity Level</Text>
            <View style={ir.right}>
              <Text style={ir.value}>{DB_TO_ACTIVITY[user?.activityLevel] || '—'}</Text>
              <Text style={ir.chevron}>›</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity style={[ir.row, {borderBottomWidth: 0}]} onPress={() => setPicker({field: 'pcosPhenotype', options: PHENOTYPE_OPTIONS})}>
            <Text style={ir.label}>PCOS Phenotype</Text>
            <View style={ir.right}>
              <Text style={[ir.value, {maxWidth: 160}]} numberOfLines={1}>
                {DB_TO_PHENOTYPE[user?.pcosPhenotype] || '—'}
              </Text>
              <Text style={ir.chevron}>›</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Cloud Backup (Firestore — mirrors iOS ProfileTableViewController) */}
        <SectionHeader title="Cloud Backup (Firestore)" />
        <View style={styles.card}>
          <TouchableOpacity style={ir.row} onPress={handleBackup} disabled={backingUp}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
              <View style={{width: 30, height: 30, borderRadius: 8, backgroundColor: '#E8F5E9', alignItems: 'center', justifyContent: 'center'}}>
                <CloudUpload color="#2E7D32" size={16} />
              </View>
              <View>
                <Text style={ir.label}>Back Up Now</Text>
                {lastBackupMs ? (
                  <Text style={{fontSize: 12, color: Colors.textTertiary}}>
                    Last: {new Date(lastBackupMs).toLocaleString('en-IN', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'})}
                  </Text>
                ) : null}
              </View>
            </View>
            {backingUp ? <ActivityIndicator size="small" color={Colors.primary} /> : <Text style={ir.chevron}>›</Text>}
          </TouchableOpacity>

          <TouchableOpacity style={[ir.row, {borderBottomWidth: 0}]} onPress={handleRestore} disabled={restoring}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
              <View style={{width: 30, height: 30, borderRadius: 8, backgroundColor: '#E3F2FD', alignItems: 'center', justifyContent: 'center'}}>
                <CloudDownload color="#1565C0" size={16} />
              </View>
              <Text style={ir.label}>Restore Backup</Text>
            </View>
            {restoring ? <ActivityIndicator size="small" color={Colors.primary} /> : <Text style={ir.chevron}>›</Text>}
          </TouchableOpacity>
        </View>

        {/* Account & Firebase */}
        <SectionHeader title="Account & Firebase" />
        <View style={styles.card}>
          <InfoRow
            label="Signed In"
            value={firebaseUser?.isAnonymous ? 'Guest (Anonymous)' : firebaseUser?.email || 'Not signed in'}
          />
          <InfoRow label="AI Engine" value="Firebase AI Logic (Hybrid)" />
          <InfoRow label="Remote Config" value={remoteModel} />
          <TouchableOpacity style={[ir.row, {borderBottomWidth: 0}]} onPress={handleSignOut}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
              <View style={{width: 30, height: 30, borderRadius: 8, backgroundColor: '#FFEBEE', alignItems: 'center', justifyContent: 'center'}}>
                <LogOut color="#C62828" size={16} />
              </View>
              <Text style={[ir.label, {color: '#C62828', fontWeight: '600'}]}>Sign Out</Text>
            </View>
            <Text style={ir.chevron}>›</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.footer}>
          Powered by Firebase AI Logic (Gemini Nano 4 Hybrid), App Check, Remote Config, Auth &amp; Cloud Firestore.
        </Text>
      </ScrollView>

      {/* Picker modal for lifestyle fields */}
      {picker && (
        <PickerModal
          visible={!!picker}
          title={picker.field === 'dietPattern' ? 'Diet Pattern'
            : picker.field === 'activityLevel' ? 'Activity Level' : 'PCOS Phenotype'}
          options={picker.options}
          selected={
            picker.field === 'dietPattern' ? (DB_TO_DIET[user?.dietPattern] || '')
            : picker.field === 'activityLevel' ? (DB_TO_ACTIVITY[user?.activityLevel] || '')
            : (DB_TO_PHENOTYPE[user?.pcosPhenotype] || '')
          }
          onSelect={v => {
            const dbVal = picker.field === 'dietPattern' ? DIET_TO_DB[v]
              : picker.field === 'activityLevel' ? ACTIVITY_TO_DB[v]
              : PHENOTYPE_TO_DB[v];
            if (dbVal) save(picker.field, dbVal);
          }}
          onClose={() => setPicker(null)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: Colors.primaryLight},
  content: {paddingBottom: 40},
  headerCard: {
    alignItems: 'center', paddingVertical: Spacing.xl,
    backgroundColor: Colors.white, marginBottom: 0,
    borderBottomWidth: 1, borderBottomColor: Colors.divider,
  },
  avatar: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center',
    marginBottom: Spacing.md,
    shadowColor: Colors.primary, shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 4,
  },
  avatarText: {color: Colors.white, fontSize: 30, fontWeight: '700'},
  userName: {...Typography.title1, color: Colors.textPrimary, marginBottom: 4},
  userSub: {...Typography.callout, color: Colors.textTertiary},
  card: {
    backgroundColor: Colors.white,
    marginHorizontal: Spacing.lg,
    borderRadius: 18,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  footer: {
    ...Typography.caption1, color: Colors.textTertiary, textAlign: 'center',
    paddingHorizontal: Spacing.xl, paddingTop: Spacing.xl, paddingBottom: Spacing.lg,
    lineHeight: 18,
  },
});
