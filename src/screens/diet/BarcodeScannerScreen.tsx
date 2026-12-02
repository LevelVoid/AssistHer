/**
 * BarcodeScannerScreen — port of BarcodeScannerViewController.swift.
 *
 * Uses react-native-vision-camera's built-in codeScanner to scan EAN/UPC barcodes,
 * looks up nutrition via OpenFoodFacts API, and lets the user review & log the item.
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
import {
  Camera,
  useCameraDevice,
  useCameraPermission,
  useCodeScanner,
} from 'react-native-vision-camera';
import {ScanBarcode, Check, RotateCcw, X} from 'lucide-react-native';
import {Colors, Typography, Spacing} from '../../theme';
import {getOrCreateTodayContext} from '../../models/stores/DailyContextStore';
import {logFood} from '../../models/stores/FoodLogStore';

export default function BarcodeScannerScreen() {
  const navigation = useNavigation<any>();
  const device = useCameraDevice('back');
  const {hasPermission, requestPermission} = useCameraPermission();
  const isLookingUp = useRef(false);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [found, setFound] = useState(false);
  const [barcode, setBarcode] = useState('');

  const [productName, setProductName] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fats, setFats] = useState('');
  const [productImageUrl, setProductImageUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!hasPermission) {
      requestPermission();
    }
  }, [hasPermission, requestPermission]);

  const lookupBarcode = async (code: string) => {
    if (isLookingUp.current) return;
    isLookingUp.current = true;
    setBarcode(code);
    setLoading(true);
    try {
      const resp = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json`);
      const json = await resp.json();
      if (json?.status === 1 && json.product) {
        const p = json.product;
        const n = p.nutriments || {};
        setProductName(p.product_name || p.brands || `Product ${code}`);
        setProductImageUrl(
          p.image_front_small_url || p.image_front_url || p.image_url || null,
        );
        setCalories(String(Math.round(n['energy-kcal_serving'] ?? n['energy-kcal_100g'] ?? 0)));
        setProtein(String(Math.round(n.proteins_serving ?? n.proteins_100g ?? 0)));
        setCarbs(String(Math.round(n.carbohydrates_serving ?? n.carbohydrates_100g ?? 0)));
        setFats(String(Math.round(n.fat_serving ?? n.fat_100g ?? 0)));
        setFound(true);
      } else {
        Alert.alert(
          'Product Not Found',
          `Barcode ${code} was not found in OpenFoodFacts. You can enter its macros manually.`,
          [
            {
              text: 'Enter Manually',
              onPress: () => {
                setProductName(`Packaged Item (${code})`);
                setProductImageUrl(null);
                setCalories('0');
                setProtein('0');
                setCarbs('0');
                setFats('0');
                setFound(true);
              },
            },
            {
              text: 'Scan Again',
              style: 'cancel',
              onPress: () => {
                isLookingUp.current = false;
              },
            },
          ],
        );
      }
    } catch {
      Alert.alert('Lookup Error', 'Could not reach OpenFoodFacts. Check your connection.');
      isLookingUp.current = false;
    } finally {
      setLoading(false);
    }
  };

  const codeScanner = useCodeScanner({
    codeTypes: ['ean-13', 'ean-8', 'upc-a', 'upc-e'],
    onCodeScanned: codes => {
      const val = codes[0]?.value;
      if (val && !found && !isLookingUp.current) {
        lookupBarcode(val);
      }
    },
  });

  const handleLog = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const ctx = await getOrCreateTodayContext();
      await logFood(
        ctx.id,
        productName.trim() || `Item ${barcode}`,
        parseFloat(protein) || 0,
        parseFloat(carbs) || 0,
        parseFloat(fats) || 0,
        parseFloat(calories) || 0,
        productImageUrl,
      );
      navigation.goBack();
    } catch {
      Alert.alert('Error', 'Could not save food item.');
    } finally {
      setSaving(false);
    }
  };

  if (found) {
    return (
      <SafeAreaView style={styles.confirmRoot} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.confirmContent}>
          <Text style={styles.confirmTitle}>Scanned Product</Text>
          <Text style={styles.barcodeSub}>Barcode: {barcode}</Text>

          {productImageUrl ? (
            <Image
              source={{uri: productImageUrl}}
              style={{
                width: '100%',
                height: 160,
                borderRadius: 16,
                marginBottom: Spacing.md,
                backgroundColor: Colors.white,
              }}
              resizeMode="contain"
            />
          ) : null}

          <View style={styles.card}>
            <Text style={styles.label}>Product Name</Text>
            <TextInput style={styles.input} value={productName} onChangeText={setProductName} />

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
                <Text style={styles.primaryBtnText}>Log This Item</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.retakeBtn}
            onPress={() => {
              setFound(false);
              isLookingUp.current = false;
            }}>
            <RotateCcw color={Colors.primary} size={16} />
            <Text style={styles.retakeText}>Scan Another Barcode</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (!hasPermission) {
    return (
      <SafeAreaView style={styles.permRoot}>
        <ScanBarcode color={Colors.primary} size={42} />
        <Text style={styles.permTitle}>Camera Permission Needed</Text>
        <Text style={styles.permSub}>
          Allow camera access to scan packaged food barcodes.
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
        style={StyleSheet.absoluteFill}
        device={device}
        isActive={!found}
        codeScanner={codeScanner}
      />

      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.iconCircle} onPress={() => navigation.goBack()}>
            <X color={Colors.white} size={22} />
          </TouchableOpacity>
          <Text style={styles.topTitle}>Scan Barcode</Text>
          <View style={{width: 40}} />
        </View>

        <View style={styles.frameWrap}>
          <View style={styles.barcodeBox} />
          {loading ? (
            <View style={styles.loadingPill}>
              <ActivityIndicator color={Colors.white} size="small" />
              <Text style={styles.hintText}>Looking up {barcode}…</Text>
            </View>
          ) : (
            <Text style={styles.hintText}>Align barcode inside the box</Text>
          )}
        </View>

        <View style={{height: 60}} />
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
  barcodeBox: {
    width: 280, height: 150, borderRadius: 20,
    borderWidth: 2.5, borderColor: '#FE7A96',
  },
  loadingPill: {flexDirection: 'row', alignItems: 'center', gap: 8},
  hintText: {
    color: Colors.white, fontSize: 15, fontWeight: '600',
    backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 14,
  },
  permRoot: {
    flex: 1, backgroundColor: Colors.primaryLight, alignItems: 'center',
    justifyContent: 'center', padding: Spacing.xl, gap: 12,
  },
  permTitle: {...Typography.title3, color: Colors.textPrimary, textAlign: 'center'},
  permSub: {...Typography.callout, color: Colors.textSecondary, textAlign: 'center', marginBottom: 8},
  confirmRoot: {flex: 1, backgroundColor: Colors.primaryLight},
  confirmContent: {padding: Spacing.lg, paddingBottom: 40},
  confirmTitle: {...Typography.title2, color: Colors.textPrimary},
  barcodeSub: {...Typography.caption1, color: Colors.textSecondary, marginBottom: Spacing.md},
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
