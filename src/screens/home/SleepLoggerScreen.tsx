/**
 * SleepLoggerScreen — port of SleepLoggerViewController.swift.
 *
 * - Glassmorphism dismiss (X) & save (✓) nav bar
 * - sleep_illustration hero image
 * - Bedtime ("Starts") & Wake time ("Ends") interactive pickers
 * - Auto-calculated overnight duration ("Xh Ym")
 * - 5-point quality selector (Excellent / Good / Normal / Poor / Very Poor)
 * - Saves to WatermelonDB daily_contexts via updateSleepData()
 */

import React, {useMemo, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useNavigation} from '@react-navigation/native';
import {X, Check, Minus, Plus} from 'lucide-react-native';
import {Colors, Typography, Spacing} from '../../theme';
import {ImageMap} from '../../assets/images/ImageMap';
import {getOrCreateTodayContext, updateSleepData} from '../../models/stores/DailyContextStore';

type QualityOption = {
  label: string;
  dbValue: 'excellent' | 'good' | 'fair' | 'poor';
};

const QUALITY_OPTIONS: QualityOption[] = [
  {label: 'Excellent', dbValue: 'excellent'},
  {label: 'Good', dbValue: 'good'},
  {label: 'Normal', dbValue: 'fair'},
  {label: 'Poor', dbValue: 'poor'},
  {label: 'Very Poor', dbValue: 'poor'},
];

function formatMinutesOfDay(totalMins: number): string {
  const norm = ((totalMins % 1440) + 1440) % 1440;
  const h24 = Math.floor(norm / 60);
  const m = norm % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

function to24hString(totalMins: number): string {
  const norm = ((totalMins % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export default function SleepLoggerScreen() {
  const navigation = useNavigation<any>();

  // Default: 11:00 PM → 7:00 AM (8h)
  const [startMins, setStartMins] = useState(23 * 60);
  const [endMins, setEndMins] = useState(7 * 60);
  const [selectedQuality, setSelectedQuality] = useState<string>('Good');
  const [saving, setSaving] = useState(false);

  const duration = useMemo(() => {
    let diff = endMins - startMins;
    if (diff <= 0) diff += 1440; // overnight auto-adjust
    const hours = Math.floor(diff / 60);
    const mins = diff % 60;
    return {
      hoursDecimal: Number((diff / 60).toFixed(2)),
      label: mins === 0 ? `${hours}h` : `${hours}h ${mins}m`,
    };
  }, [startMins, endMins]);

  const adjustTime = (setter: React.Dispatch<React.SetStateAction<number>>, delta: number) => {
    setter(prev => (((prev + delta) % 1440) + 1440) % 1440);
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const ctx = await getOrCreateTodayContext();
      const q = QUALITY_OPTIONS.find(o => o.label === selectedQuality)?.dbValue ?? 'good';
      await updateSleepData(
        ctx.id,
        to24hString(startMins),
        to24hString(endMins),
        q,
        duration.hoursDecimal,
      );
      navigation.goBack();
    } catch (e) {
      Alert.alert('Error', 'Could not save sleep log. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const heroImg = ImageMap.sleep_illustration;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      {/* Custom glassmorphism nav bar */}
      <View style={styles.navBar}>
        <TouchableOpacity style={styles.circleBtn} onPress={() => navigation.goBack()}>
          <X color={Colors.textPrimary} size={20} />
        </TouchableOpacity>
        <Text style={styles.navTitle}>Log your sleep</Text>
        <TouchableOpacity
          style={[styles.circleBtn, styles.saveCircle]}
          onPress={handleSave}
          disabled={saving}>
          <Check color={Colors.white} size={20} strokeWidth={2.5} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {heroImg && (
          <Image source={heroImg} style={styles.heroImg} resizeMode="contain" />
        )}

        {/* Time Pickers Card */}
        <View style={styles.card}>
          <View style={styles.timeRow}>
            <Text style={styles.timeLabel}>Starts</Text>
            <View style={styles.stepper}>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => adjustTime(setStartMins, -15)}>
                <Minus color={Colors.textPrimary} size={16} />
              </TouchableOpacity>
              <Text style={styles.timeValue}>{formatMinutesOfDay(startMins)}</Text>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => adjustTime(setStartMins, 15)}>
                <Plus color={Colors.textPrimary} size={16} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.timeRow}>
            <Text style={styles.timeLabel}>Ends</Text>
            <View style={styles.stepper}>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => adjustTime(setEndMins, -15)}>
                <Minus color={Colors.textPrimary} size={16} />
              </TouchableOpacity>
              <Text style={styles.timeValue}>{formatMinutesOfDay(endMins)}</Text>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => adjustTime(setEndMins, 15)}>
                <Plus color={Colors.textPrimary} size={16} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Computed Duration Card */}
        <View style={styles.durationCard}>
          <Text style={styles.durationLabel}>You slept for</Text>
          <Text style={styles.durationValue}>{duration.label}</Text>
        </View>

        {/* Quality Rating Card */}
        <Text style={styles.sectionHeading}>How did you sleep?</Text>
        <View style={styles.card}>
          {QUALITY_OPTIONS.map((opt, idx) => {
            const isSelected = selectedQuality === opt.label;
            return (
              <React.Fragment key={opt.label}>
                <TouchableOpacity
                  style={styles.qualityRow}
                  activeOpacity={0.7}
                  onPress={() => setSelectedQuality(opt.label)}>
                  <Text style={[styles.qualityLabel, isSelected && styles.qualitySelected]}>
                    {opt.label}
                  </Text>
                  {isSelected && <Check color="#007AFF" size={18} strokeWidth={2.5} />}
                </TouchableOpacity>
                {idx < QUALITY_OPTIONS.length - 1 && <View style={styles.divider} />}
              </React.Fragment>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#FCEEED'},
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  circleBtn: {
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
  saveCircle: {backgroundColor: '#5A4DD9'},
  navTitle: {...Typography.title3, color: Colors.textPrimary, fontWeight: '700'},
  content: {paddingHorizontal: Spacing.lg, paddingBottom: 40},
  heroImg: {
    width: 240,
    height: 170,
    alignSelf: 'center',
    marginVertical: Spacing.sm,
  },
  card: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EADDE0',
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.md,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  timeLabel: {...Typography.body, color: Colors.textPrimary, fontWeight: '600'},
  stepper: {flexDirection: 'row', alignItems: 'center', gap: 10},
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F4EFF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeValue: {
    minWidth: 82,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '700',
    color: '#5A4DD9',
  },
  divider: {height: 1, backgroundColor: '#F0E6E8'},
  durationCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: '#EADDE0',
  },
  durationLabel: {...Typography.body, color: Colors.textSecondary},
  durationValue: {fontSize: 22, fontWeight: '700', color: '#5A4DD9'},
  sectionHeading: {
    ...Typography.callout,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  qualityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  qualityLabel: {...Typography.body, color: Colors.textTertiary},
  qualitySelected: {color: Colors.textPrimary, fontWeight: '600'},
});
