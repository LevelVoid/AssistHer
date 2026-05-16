/**
 * SignalDetailScreen — port of Signal01/02/03ViewController.swift
 *
 * 3-page pager:
 *   Page 1 → Scientific info (infoHeading + scientificReasons)
 *   Page 2 → Appearance (appearanceHeading + appearanceDescriptions + doctorDisclaimer)
 *   Page 3 → Support actions (diet / exercise / lifestyle buckets)
 */

import React, {useState, useRef} from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Image, Dimensions, FlatList,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Colors, Typography, Spacing} from '../../theme';
import {ImageMap} from '../../assets/images/ImageMap';
import type {PCOSSignal, SupportAction} from '../../models/stores/SignalDataStore';

const {width: SCREEN_W} = Dimensions.get('window');

// ── Category styling ──────────────────────────────────────────────────────
const CAT_CONFIG: Record<string, {color: string; bg: string; emoji: string; label: string}> = {
  diet:      {color: '#e8624a', bg: '#FFF0ED', emoji: '🥗', label: 'Diet & Nutrition'},
  exercise:  {color: '#F28111', bg: '#FFF5E6', emoji: '🏃', label: 'Physical Care'},
  lifestyle: {color: '#5A4DD9', bg: '#EDEBFF', emoji: '💡', label: 'Lifestyle'},
};

// ── Page 1: Scientific Info ───────────────────────────────────────────────
function InfoPage({signal}: {signal: PCOSSignal}) {
  const imgKey = signal.illustration?.replace(/ /g, '_');
  const imgSrc = imgKey && ImageMap[imgKey] ? ImageMap[imgKey] : null;

  return (
    <ScrollView style={pg.scroll} contentContainerStyle={pg.content} showsVerticalScrollIndicator={false}>
      {imgSrc && (
        <Image source={imgSrc} style={pg.hero} resizeMode="contain" />
      )}
      <View style={pg.infoCard}>
        <Text style={pg.infoHeading}>{signal.infoHeading}</Text>
        {signal.scientificReasons.map((r, i) => (
          <View key={i} style={pg.reasonRow}>
            <View style={pg.dot} />
            <Text style={pg.reasonText}>{r}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

// ── Page 2: Appearance ────────────────────────────────────────────────────
function AppearancePage({signal}: {signal: PCOSSignal}) {
  return (
    <ScrollView style={pg.scroll} contentContainerStyle={pg.content} showsVerticalScrollIndicator={false}>
      <View style={pg.infoCard}>
        <Text style={pg.infoHeading}>{signal.appearanceHeading}</Text>
        {signal.appearanceDescriptions.map((d, i) => (
          <View key={i} style={pg.reasonRow}>
            <Text style={pg.checkmark}>✓</Text>
            <Text style={pg.reasonText}>{d}</Text>
          </View>
        ))}
      </View>

      {signal.doctorDisclaimer ? (
        <View style={pg.disclaimerCard}>
          <Text style={pg.disclaimerEmoji}>⚕️</Text>
          <Text style={pg.disclaimerText}>{signal.doctorDisclaimer}</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

// ── Page 3: Support Actions ───────────────────────────────────────────────
function SupportPage({signal}: {signal: PCOSSignal}) {
  // Group by category
  const grouped: Record<string, SupportAction[]> = {};
  signal.supportActions.forEach(a => {
    if (!grouped[a.category]) grouped[a.category] = [];
    grouped[a.category].push(a);
  });

  return (
    <ScrollView style={pg.scroll} contentContainerStyle={pg.content} showsVerticalScrollIndicator={false}>
      <Text style={pg.supportHeading}>{signal.supportHeading}</Text>
      {(['diet', 'exercise', 'lifestyle'] as const).map(cat => {
        const actions = grouped[cat];
        if (!actions?.length) return null;
        const cfg = CAT_CONFIG[cat];
        return (
          <View key={cat} style={[pg.supportGroup, {borderLeftColor: cfg.color}]}>
            <View style={pg.supportGroupHeader}>
              <View style={[pg.catBadge, {backgroundColor: cfg.bg}]}>
                <Text style={pg.catEmoji}>{cfg.emoji}</Text>
                <Text style={[pg.catLabel, {color: cfg.color}]}>{cfg.label}</Text>
              </View>
            </View>
            {actions.map((a, i) => (
              <View key={i} style={pg.actionRow}>
                <View style={[pg.actionDot, {backgroundColor: cfg.color}]} />
                <Text style={pg.actionText}>{a.text}</Text>
              </View>
            ))}
          </View>
        );
      })}
    </ScrollView>
  );
}

const pg = StyleSheet.create({
  scroll: {flex: 1},
  content: {padding: Spacing.xl, paddingBottom: 40},
  hero: {width: '100%', height: 200, marginBottom: Spacing.lg, borderRadius: 16},
  infoCard: {
    backgroundColor: Colors.cardBackground, borderRadius: 20, padding: Spacing.xl,
    marginBottom: Spacing.lg,
    shadowColor: '#000', shadowOffset: {width: 0, height: 2}, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  infoHeading: {...Typography.title3, color: Colors.textPrimary, marginBottom: Spacing.md},
  reasonRow: {flexDirection: 'row', marginBottom: Spacing.sm, alignItems: 'flex-start'},
  dot: {width: 7, height: 7, borderRadius: 3.5, backgroundColor: Colors.primary, marginTop: 6, marginRight: 10, flexShrink: 0},
  checkmark: {fontSize: 16, color: Colors.primary, marginRight: 10, lineHeight: 22},
  reasonText: {...Typography.body, color: Colors.textSecondary, flex: 1, lineHeight: 22},
  disclaimerCard: {
    backgroundColor: '#FFF8E7', borderRadius: 16, padding: Spacing.lg,
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    borderWidth: 1, borderColor: '#FFD54F',
  },
  disclaimerEmoji: {fontSize: 20, flexShrink: 0},
  disclaimerText: {...Typography.footnote, color: '#795548', flex: 1, lineHeight: 18},
  supportHeading: {...Typography.title3, color: Colors.textPrimary, marginBottom: Spacing.lg},
  supportGroup: {
    backgroundColor: Colors.cardBackground, borderRadius: 16, padding: Spacing.lg,
    marginBottom: Spacing.md, borderLeftWidth: 4,
    shadowColor: '#000', shadowOffset: {width: 0, height: 1}, shadowOpacity: 0.04, shadowRadius: 6, elevation: 1,
  },
  supportGroupHeader: {marginBottom: Spacing.sm},
  catBadge: {flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, alignSelf: 'flex-start'},
  catEmoji: {fontSize: 14},
  catLabel: {...Typography.caption1, fontWeight: '700'},
  actionRow: {flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 6},
  actionDot: {width: 6, height: 6, borderRadius: 3, marginTop: 7, marginRight: 10, flexShrink: 0},
  actionText: {...Typography.callout, color: Colors.textSecondary, flex: 1, lineHeight: 20},
});

// ── Main Signal Detail Screen ─────────────────────────────────────────────
interface Props {
  signal: PCOSSignal;
  onClose: () => void;
}

const PAGE_TABS = ['About', 'Signs', 'Support'];

export function SignalDetailScreen({signal, onClose}: Props) {
  const [page, setPage] = useState(0);
  const listRef = useRef<FlatList>(null);

  const goTo = (idx: number) => {
    setPage(idx);
    listRef.current?.scrollToIndex({index: idx, animated: true});
  };

  const pages = [
    <InfoPage key="info" signal={signal} />,
    <AppearancePage key="appearance" signal={signal} />,
    <SupportPage key="support" signal={signal} />,
  ];

  return (
    <SafeAreaView style={s.root} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={onClose} style={s.closeBtn}>
          <Text style={s.closeText}>✕</Text>
        </TouchableOpacity>
        <Text style={s.title} numberOfLines={1}>{signal.signalTitle}</Text>
        <View style={{width: 36}} />
      </View>

      {/* Tab bar */}
      <View style={s.tabBar}>
        {PAGE_TABS.map((tab, i) => (
          <TouchableOpacity key={tab} style={[s.tab, page === i && s.tabActive]} onPress={() => goTo(i)}>
            <Text style={[s.tabText, page === i && s.tabTextActive]}>{tab}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Pager */}
      <FlatList
        ref={listRef}
        data={pages}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEnabled={false}
        keyExtractor={(_, i) => String(i)}
        renderItem={({item}) => <View style={{width: SCREEN_W}}>{item}</View>}
        getItemLayout={(_, i) => ({length: SCREEN_W, offset: SCREEN_W * i, index: i})}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: {flex: 1, backgroundColor: Colors.primaryLight},
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md,
    borderBottomWidth: 1, borderBottomColor: Colors.divider,
    backgroundColor: Colors.cardBackground,
  },
  closeBtn: {width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center'},
  closeText: {fontSize: 16, color: Colors.textSecondary, fontWeight: '600'},
  title: {...Typography.title3, color: Colors.textPrimary, flex: 1, textAlign: 'center'},
  tabBar: {
    flexDirection: 'row', backgroundColor: Colors.cardBackground,
    paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm,
    borderBottomWidth: 1, borderBottomColor: Colors.divider,
  },
  tab: {
    flex: 1, paddingVertical: Spacing.sm, alignItems: 'center',
    borderRadius: 10,
  },
  tabActive: {backgroundColor: `${Colors.primary}15`},
  tabText: {...Typography.callout, color: Colors.textTertiary, fontWeight: '500'},
  tabTextActive: {color: Colors.primary, fontWeight: '700'},
});
