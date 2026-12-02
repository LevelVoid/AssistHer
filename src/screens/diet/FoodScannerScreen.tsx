/**
 * FoodScannerScreen — port of FoodScannerViewController.swift.
 *
 * Uses react-native-vision-camera to capture a meal photo, reads it as base64,
 * and sends it to Firebase AI Logic Gemini Vision via aiBrain.analyzeFoodImage().
 */

import React, {useEffect, useRef, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  TextInput,
  ScrollView,
  Image,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useNavigation} from '@react-navigation/native';
import {Camera, useCameraDevice, useCameraPermission} from 'react-native-vision-camera';
import RNFS from 'react-native-fs';
import {Camera as CameraIcon, Check, RotateCcw, X} from 'lucide-react-native';
import {Colors, Typography, Spacing} from '../../theme';
import {aiBrain} from '../../services/ai/AIBrain';
import {getOrCreateTodayContext} from '../../models/stores/DailyContextStore';
import {logFood} from '../../models/stores/FoodLogStore';

export default function FoodScannerScreen() {
  const navigation = useNavigation<any>();
  const cameraRef = useRef<Camera>(null);
  const device = useCameraDevice('back');
  const {hasPermission, requestPermission} = useCameraPermission();

  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resultReady, setResultReady] = useState(false);

  const [mealName, setMealName] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fats, setFats] = useState('');
  const [impactTag, setImpactTag] = useState('Whole Food');
  const [photoUri, setPhotoUri] = useState<string | null>(null);

  useEffect(() => {
    if (!hasPermission) {
      requestPermission();
    }
  }, [hasPermission, requestPermission]);

  const handleCapture = async () => {
    if (!cameraRef.current || analyzing) return;
    setAnalyzing(true);
    try {
      const photo = await cameraRef.current.takePhoto();
      const filePath = photo.path.startsWith('file://') ? photo.path.slice(7) : photo.path;
      const base64 = await RNFS.readFile(filePath, 'base64');

      // Persist a copy of the meal photo so it stays available on DietScreen cards
      let savedUri = photo.path.startsWith('file://') ? photo.path : `file://${filePath}`;
      try {
        const dir = `${RNFS.DocumentDirectoryPath}/meal_photos`;
        await RNFS.mkdir(dir);
        const destPath = `${dir}/meal_${Date.now()}.jpg`;
        await RNFS.copyFile(filePath, destPath);
        savedUri = `file://${destPath}`;
      } catch {
        // Fallback to original camera file URI if copy fails
      }

      const {output} = await aiBrain.analyzeFoodImage(base64);
      setPhotoUri(savedUri);
      setMealName(output.name);
      setCalories(String(output.calories));
      setProtein(String(output.protein));
      setCarbs(String(output.carbs));
      setFats(String(output.fats));
      setImpactTag(output.impactTag);
      setResultReady(true);
    } catch (e: any) {
      Alert.alert(
        'Scan Failed',
        e?.message || 'Could not identify the meal. Try again with better lighting.',
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleLog = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const ctx = await getOrCreateTodayContext();
      await logFood(
        ctx.id,
        mealName.trim() || 'Scanned Meal',
        parseFloat(protein) || 0,
        parseFloat(carbs) || 0,
        parseFloat(fats) || 0,
        parseFloat(calories) || 0,
        photoUri,
      );
      navigation.goBack();
    } catch {
      Alert.alert('Error', 'Could not save meal.');
    } finally {
      setSaving(false);
    }
  };

  if (resultReady) {
    return (
      <SafeAreaView style={styles.confirmRoot} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.confirmContent}>
          <View style={styles.confirmHeader}>
            <Text style={styles.confirmTitle}>Detected Meal</Text>
            <View style={styles.tagPill}>
              <Text style={styles.tagText}>{impactTag}</Text>
            </View>
          </View>

          {photoUri ? (
            <Image
              source={{uri: photoUri}}
              style={{
                width: '100%',
                height: 180,
                borderRadius: 16,
                marginBottom: Spacing.md,
                backgroundColor: Colors.white,
              }}
              resizeMode="cover"
            />
          ) : null}

          <View style={styles.card}>
            <Text style={styles.label}>Meal Name</Text>
            <TextInput style={styles.input} value={mealName} onChangeText={setMealName} />

            <View style={styles.macroGrid}>
              <View style={styles.macroCell}>
                <Text style={styles.label}>Calories (kcal)</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={calories} onChangeText={setCalories} />
              </View>
              <View style={styles.macroCell}>
                <Text style={styles.label}>Protein (g)</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={protein} onChangeText={setProtein} />
              </View>
              <View style={styles.macroCell}>
                <Text style={styles.label}>Carbs (g)</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={carbs} onChangeText={setCarbs} />
              </View>
              <View style={styles.macroCell}>
                <Text style={styles.label}>Fats (g)</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={fats} onChangeText={setFats} />
              </View>
            </View>
          </View>

          <TouchableOpacity style={styles.primaryBtn} onPress={handleLog} disabled={saving}>
            {saving ? (
              <ActivityIndicator color={Colors.white} />
            ) : (
              <>
                <Check color={Colors.white} size={18} strokeWidth={2.5} />
                <Text style={styles.primaryBtnText}>Log This Meal</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity style={styles.retakeBtn} onPress={() => setResultReady(false)}>
            <RotateCcw color={Colors.primary} size={16} />
            <Text style={styles.retakeText}>Retake Photo</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (!hasPermission) {
    return (
      <SafeAreaView style={styles.permRoot}>
        <CameraIcon color={Colors.primary} size={42} />
        <Text style={styles.permTitle}>Camera Permission Needed</Text>
        <Text style={styles.permSub}>
          Allow camera access to scan meals and estimate nutrition with Gemini Vision.
        </Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={requestPermission}>
          <Text style={styles.primaryBtnText}>Grant Camera Access</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  if (!device) {
    return (
      <SafeAreaView style={styles.permRoot}>
        <Text style={styles.permTitle}>No camera available</Text>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.cameraRoot}>
      <Camera
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        device={device}
        isActive={!resultReady}
        photo={true}
      />

      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.iconCircle} onPress={() => navigation.goBack()}>
            <X color={Colors.white} size={22} />
          </TouchableOpacity>
          <Text style={styles.topTitle}>Scan Food</Text>
          <View style={{width: 40}} />
        </View>

        <View style={styles.frameWrap}>
          <View style={styles.frameBox} />
          <Text style={styles.hintText}>Center your plate inside the frame</Text>
        </View>

        <View style={styles.bottomBar}>
          {analyzing ? (
            <View style={styles.analyzingPill}>
              <ActivityIndicator color={Colors.white} />
              <Text style={styles.analyzingText}>Analyzing meal with Gemini…</Text>
            </View>
          ) : (
            <TouchableOpacity style={styles.shutterOuter} onPress={handleCapture} activeOpacity={0.8}>
              <View style={styles.shutterInner} />
            </TouchableOpacity>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  cameraRoot: {flex: 1, backgroundColor: '#000'},
  overlay: {flex: 1, justifyContent: 'space-between', padding: Spacing.lg},
  topBar: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  iconCircle: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center',
  },
  topTitle: {color: Colors.white, fontSize: 19, fontWeight: '700'},
  frameWrap: {alignItems: 'center', gap: 14},
  frameBox: {
    width: 260, height: 260, borderRadius: 28,
    borderWidth: 2.5, borderColor: 'rgba(255,255,255,0.85)',
  },
  hintText: {
    color: Colors.white, fontSize: 15, fontWeight: '600',
    backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 14,
  },
  bottomBar: {alignItems: 'center', paddingBottom: 16},
  shutterOuter: {
    width: 76, height: 76, borderRadius: 38,
    borderWidth: 4, borderColor: Colors.white, alignItems: 'center', justifyContent: 'center',
  },
  shutterInner: {width: 60, height: 60, borderRadius: 30, backgroundColor: '#FE7A96'},
  analyzingPill: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: 'rgba(0,0,0,0.72)', paddingHorizontal: 20, paddingVertical: 14, borderRadius: 24,
  },
  analyzingText: {color: Colors.white, fontWeight: '600', fontSize: 16},
  permRoot: {
    flex: 1, backgroundColor: Colors.primaryLight, alignItems: 'center',
    justifyContent: 'center', padding: Spacing.xl, gap: 12,
  },
  permTitle: {...Typography.title3, color: Colors.textPrimary, textAlign: 'center'},
  permSub: {...Typography.callout, color: Colors.textSecondary, textAlign: 'center', marginBottom: 8},
  confirmRoot: {flex: 1, backgroundColor: Colors.primaryLight},
  confirmContent: {padding: Spacing.lg, paddingBottom: 40},
  confirmHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.md},
  confirmTitle: {...Typography.title2, color: Colors.textPrimary},
  tagPill: {backgroundColor: '#fee6f3', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10},
  tagText: {color: Colors.primary, fontSize: 14, fontWeight: '700'},
  card: {backgroundColor: Colors.white, borderRadius: 20, padding: Spacing.lg, marginBottom: Spacing.lg},
  label: {...Typography.caption1, color: Colors.textSecondary, fontWeight: '600', marginBottom: 6},
  input: {
    backgroundColor: Colors.primaryLight, borderRadius: 12,
    paddingHorizontal: 12, paddingVertical: 10, ...Typography.body, color: Colors.textPrimary, marginBottom: Spacing.md,
  },
  macroGrid: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between'},
  macroCell: {width: '48%'},
  primaryBtn: {
    backgroundColor: Colors.primary, borderRadius: 16, paddingVertical: 15, paddingHorizontal: 24,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  primaryBtnText: {color: Colors.white, fontSize: 18, fontWeight: '700'},
  retakeBtn: {flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: Spacing.md, paddingVertical: 10},
  retakeText: {...Typography.callout, color: Colors.primary, fontWeight: '600'},
});
