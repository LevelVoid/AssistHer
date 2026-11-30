/**
 * SleepReportScreen — port of SleepReportViewController.swift.
 *
 * - Background #FCEEED
 * - Custom nav bar: back chevron (white circle), "Sleep Patterns", "+" button → SleepLogger
 * - Segmented control: Week / Month / Year
 * - SVG bar chart of sleep hours
 * - "What we observed" AI insight (cached per day via AIBrain.getSleepInsight)
 * - "Why Sleep Is Important For PCOS" static education section
 */

import React, {useCallback, useEffect, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import Svg, {Rect, Line, Text as SvgText} from 'react-native-svg';
import {ChevronLeft, Plus, Sparkles, ExternalLink} from 'lucide-react-native';
import {Colors, Typography, Spacing} from '../../theme';
import {getLastNDaysContexts} from '../../models/stores/DailyContextStore';
import {aiBrain} from '../../services/ai/AIBrain';

type RangeTab = 'Week' | 'Month' | 'Year';

interface BarPoint {
  label: string;
  hours: number;
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function SleepReportScreen() {
  const navigation = useNavigation<any>();
  const [range, setRange] = useState<RangeTab>('Week');
  const [bars, setBars] = useState<BarPoint[]>([]);
  const [avgHours, setAvgHours] = useState<number>(0);
  const [aiInsight, setAiInsight] = useState<string>('');
  const [insightLoading, setInsightLoading] = useState(true);

  const loadSleepData = useCallback(async (selectedRange: RangeTab) => {
    try {
      const days = selectedRange === 'Week' ? 7 : selectedRange === 'Month' ? 28 : 365;
      const contexts = await getLastNDaysContexts(days);
      const mapByDate = new Map<string, number>();
      for (const c of contexts) {
        if (c.sleepDurationHours && c.sleepDurationHours > 0) {
          mapByDate.set(c.date, c.sleepDurationHours);
        }
      }

      const now = new Date();
      let points: BarPoint[] = [];

      if (selectedRange === 'Week') {
        for (let i = 6; i >= 0; i--) {
          const d = new Date(now);
          d.setDate(now.getDate() - i);
          const key = d.toISOString().split('T')[0];
          points.push({label: DAY_LABELS[d.getDay()], hours: mapByDate.get(key) ?? 0});
        }
      } else if (selectedRange === 'Month') {
        for (let w = 3; w >= 0; w--) {
          let sum = 0;
          let count = 0;
          for (let dOffset = 0; dOffset < 7; dOffset++) {
            const d = new Date(now);
            d.setDate(now.getDate() - (w * 7 + dOffset));
            const val = mapByDate.get(d.toISOString().split('T')[0]);
            if (val) {
              sum += val;
              count++;
            }
          }
          points.push({label: `W${4 - w}`, hours: count > 0 ? Number((sum / count).toFixed(1)) : 0});
        }
      } else {
        const monthBuckets: {sum: number; count: number}[] = Array.from({length: 12}, () => ({
          sum: 0,
          count: 0,
        }));
        for (const [dateStr, hrs] of mapByDate.entries()) {
          const m = new Date(dateStr).getMonth();
          if (!isNaN(m)) {
            monthBuckets[m].sum += hrs;
            monthBuckets[m].count += 1;
          }
        }
        points = monthBuckets.map((b, idx) => ({
          label: MONTH_SHORT[idx],
          hours: b.count > 0 ? Number((b.sum / b.count).toFixed(1)) : 0,
        }));
      }

      setBars(points);
      const nonZero = points.filter(p => p.hours > 0);
      const avg =
        nonZero.length > 0
          ? Number((nonZero.reduce((s, p) => s + p.hours, 0) / nonZero.length).toFixed(1))
          : 0;
      setAvgHours(avg);

      // Load daily-cached AI sleep insight
      setInsightLoading(true);
      if (nonZero.length === 0) {
        setAiInsight('Log a few nights of sleep to unlock personalized PCOS sleep observations.');
        setInsightLoading(false);
      } else {
        const summary = `${selectedRange} average sleep: ${avg}h. Entries: ${nonZero
          .map(p => `${p.label}=${p.hours}h`)
          .join(', ')}`;
        const res = await aiBrain.getSleepInsight(summary);
        setAiInsight(res.insight);
        setInsightLoading(false);
      }
    } catch (e) {
      console.warn('[SleepReport] load error:', e);
      setInsightLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSleepData(range);
    }, [loadSleepData, range]),
  );

  useEffect(() => {
    loadSleepData(range);
  }, [range, loadSleepData]);

  const chartW = 320;
  const chartH = 140;
  const maxHours = Math.max(10, ...bars.map(b => b.hours));
  const barW = range === 'Year' ? 14 : range === 'Month' ? 40 : 24;
  const step = bars.length > 0 ? (chartW - 24) / bars.length : 40;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      {/* Custom Nav Bar */}
      <View style={styles.navBar}>
        <TouchableOpacity style={styles.circleBtn} onPress={() => navigation.goBack()}>
          <ChevronLeft color={Colors.textPrimary} size={22} />
        </TouchableOpacity>
        <Text style={styles.navTitle}>Sleep Patterns</Text>
        <TouchableOpacity
          style={styles.circleBtn}
          onPress={() => navigation.navigate('SleepLogger')}>
          <Plus color="#5A4DD9" size={22} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Segmented Control */}
        <View style={styles.segmentWrap}>
          {(['Week', 'Month', 'Year'] as RangeTab[]).map(tab => (
            <TouchableOpacity
              key={tab}
              style={[styles.segmentBtn, range === tab && styles.segmentActive]}
              onPress={() => setRange(tab)}>
              <Text style={[styles.segmentText, range === tab && styles.segmentTextActive]}>
                {tab}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Chart Card */}
        <View style={styles.card}>
          <View style={styles.chartHeader}>
            <Text style={styles.chartLabel}>Average Sleep</Text>
            <Text style={styles.chartAvg}>{avgHours > 0 ? `${avgHours} hrs` : '—'}</Text>
          </View>

          <Svg width="100%" height={chartH + 26} viewBox={`0 0 ${chartW} ${chartH + 26}`}>
            {/* 7.5h ideal PCOS sleep reference line */}
            <Line
              x1={8}
              y1={chartH - (7.5 / maxHours) * (chartH - 16)}
              x2={chartW - 8}
              y2={chartH - (7.5 / maxHours) * (chartH - 16)}
              stroke="#C9C3E8"
              strokeDasharray="4,4"
              strokeWidth={1.2}
            />
            {bars.map((b, i) => {
              const barH = b.hours > 0 ? Math.max(8, (b.hours / maxHours) * (chartH - 16)) : 4;
              const x = 12 + i * step + (step - barW) / 2;
              const y = chartH - barH;
              return (
                <React.Fragment key={`${b.label}-${i}`}>
                  <Rect
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx={6}
                    fill={b.hours > 0 ? '#5A4DD9' : '#ECE7F6'}
                  />
                  {b.hours > 0 && range !== 'Year' && (
                    <SvgText
                      x={x + barW / 2}
                      y={y - 5}
                      fontSize={10}
                      fontWeight="600"
                      fill="#444"
                      textAnchor="middle">
                      {`${b.hours}`}
                    </SvgText>
                  )}
                  <SvgText
                    x={x + barW / 2}
                    y={chartH + 17}
                    fontSize={range === 'Year' ? 9 : 10}
                    fill="#777"
                    textAnchor="middle">
                    {b.label}
                  </SvgText>
                </React.Fragment>
              );
            })}
          </Svg>
        </View>

        {/* AI Observation Card */}
        <View style={styles.card}>
          <View style={styles.obsHeader}>
            <Sparkles color="#5A4DD9" size={18} />
            <Text style={styles.sectionTitle}>What we observed</Text>
          </View>
          {insightLoading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color="#5A4DD9" />
              <Text style={styles.loadingText}>Analyzing your sleep trend…</Text>
            </View>
          ) : (
            <Text style={styles.bodyText}>{aiInsight}</Text>
          )}
        </View>

        {/* PCOS Education Section */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Why Sleep Is Important For PCOS</Text>
          <Text style={styles.bodyText}>
            Consistent 7–8 hours of quality sleep helps regulate cortisol and improves insulin
            sensitivity. Poor or irregular sleep can elevate evening cortisol, intensify sugar
            cravings, and disrupt ovulation signaling in PCOS.
          </Text>
          <TouchableOpacity
            style={styles.nlmLink}
            onPress={() => Linking.openURL('https://pubmed.ncbi.nlm.nih.gov/?term=sleep+PCOS+insulin+resistance')}>
            <Text style={styles.nlmLinkText}>Read clinical research on PubMed / NLM</Text>
            <ExternalLink color="#5A4DD9" size={14} />
          </TouchableOpacity>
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
  navTitle: {...Typography.title3, color: Colors.textPrimary, fontWeight: '700'},
  content: {paddingHorizontal: Spacing.lg, paddingBottom: 40},
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: Colors.white,
    borderRadius: 24,
    padding: 4,
    marginBottom: Spacing.lg,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 20,
    alignItems: 'center',
  },
  segmentActive: {backgroundColor: '#5A4DD9'},
  segmentText: {fontSize: 13, fontWeight: '600', color: Colors.textSecondary},
  segmentTextActive: {color: Colors.white},
  card: {
    backgroundColor: Colors.white,
    borderRadius: 20,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: Spacing.md,
  },
  chartLabel: {...Typography.callout, color: Colors.textSecondary, fontWeight: '600'},
  chartAvg: {fontSize: 22, fontWeight: '700', color: '#5A4DD9'},
  obsHeader: {flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: Spacing.sm},
  sectionTitle: {
    ...Typography.callout,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  loadingRow: {flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8},
  loadingText: {...Typography.footnote, color: Colors.textSecondary},
  bodyText: {...Typography.body, color: Colors.textSecondary, lineHeight: 21},
  nlmLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: Spacing.md,
  },
  nlmLinkText: {fontSize: 13, fontWeight: '700', color: '#5A4DD9'},
});
