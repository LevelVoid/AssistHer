/**
 * HomePatternCards — ports of iOS Home Sections 4, 5, and 6:
 *   - SleepCard            (SleepCardCollectionViewCell.swift)
 *   - CyclePatternsCard    (CyclePatternCollectionViewCell.swift)
 *   - SymptomPatternsCard  (SymptomPatternsCollectionViewCell.swift)
 */

import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Image,
} from 'react-native';
import Svg, {Rect, Line, Text as SvgText, Polyline} from 'react-native-svg';
import {Moon, ChevronRight, Plus, Activity, Calendar} from 'lucide-react-native';
import {Colors, Typography, Spacing} from '../../theme';
import {ImageMap} from '../../assets/images/ImageMap';

// ── 1. Sleep Card (Section 4) ──────────────────────────────────────────────

export function sleepObservation(hours: number): string {
  if (hours < 5) return 'Very short sleep — prioritize rest today to keep cortisol balanced.';
  if (hours < 6) return 'Below recommended rest — aim for an earlier wind-down tonight.';
  if (hours < 7) return 'Slightly short — an extra 45–60 min supports insulin sensitivity.';
  if (hours <= 8.5) return 'Optimal rest for hormonal balance and steady energy.';
  if (hours <= 10.5) return 'Extended rest — listen to your body if you are feeling fatigued.';
  return 'Long sleep duration — note if fatigue persists across your cycle.';
}

export function formatHoursMinutes(hours: number): string {
  const whole = Math.floor(hours);
  const mins = Math.round((hours - whole) * 60);
  if (mins === 0) return `${whole}h`;
  return `${whole}h ${mins}m`;
}

export function SleepCard({
  sleepHours,
  sleepQuality,
  onPressReport,
  onPressLogSleep,
}: {
  sleepHours: number | null;
  sleepQuality?: string | null;
  onPressReport: () => void;
  onPressLogSleep: () => void;
}) {
  const hasData = sleepHours !== null && sleepHours > 0;

  return (
    <TouchableOpacity
      style={st.card}
      activeOpacity={0.85}
      onPress={hasData ? onPressReport : onPressLogSleep}>
      <View style={st.headerRow}>
        <View style={st.titleRow}>
          <View style={st.moonCircle}>
            <Moon color="#5A4DD9" size={18} />
          </View>
          <View>
            <Text style={st.cardTitle}>Last Night</Text>
            <Text style={st.cardSub}>Sleep & Recovery</Text>
          </View>
        </View>
        <View style={st.rightRow}>
          {hasData && (
            <TouchableOpacity
              style={st.logPillSmall}
              onPress={onPressLogSleep}
              hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
              <Plus color="#5A4DD9" size={14} />
              <Text style={st.logPillSmallText}>Log</Text>
            </TouchableOpacity>
          )}
          <ChevronRight color={Colors.textTertiary} size={20} />
        </View>
      </View>

      {hasData ? (
        <View style={st.sleepBody}>
          <View style={st.sleepMetricRow}>
            <Text style={st.sleepDuration}>{formatHoursMinutes(sleepHours)}</Text>
            {sleepQuality ? (
              <View style={st.qualityBadge}>
                <Text style={st.qualityText}>
                  {sleepQuality.charAt(0).toUpperCase() + sleepQuality.slice(1)}
                </Text>
              </View>
            ) : null}
          </View>
          <Text style={st.sleepObs}>{sleepObservation(sleepHours)}</Text>
        </View>
      ) : (
        <View style={st.emptySleepRow}>
          <View style={{flex: 1}}>
            <Text style={st.emptyTitle}>No sleep data yet</Text>
            <Text style={st.emptySub}>
              Track sleep to see how rest impacts your PCOS symptoms.
            </Text>
          </View>
          <TouchableOpacity style={st.logSleepBtn} onPress={onPressLogSleep}>
            <Text style={st.logSleepBtnText}>Log Sleep</Text>
          </TouchableOpacity>
        </View>
      )}
    </TouchableOpacity>
  );
}

// ── 2. Cycle Patterns Card (Section 5) ─────────────────────────────────────

export interface CycleBarPoint {
  label: string;
  length: number;
}

export function CyclePatternsCard({
  cycles,
  onPressCalendar,
}: {
  cycles: CycleBarPoint[];
  onPressCalendar: () => void;
}) {
  const avg =
    cycles.length > 0
      ? Math.round(cycles.reduce((sum, c) => sum + c.length, 0) / cycles.length)
      : null;

  const chartW = 300;
  const chartH = 110;
  const maxVal = Math.max(40, ...cycles.map(c => c.length));
  const barWidth = 28;
  const gap = cycles.length > 1 ? (chartW - 32 - barWidth * cycles.length) / (cycles.length - 1) : 0;

  return (
    <TouchableOpacity style={st.card} activeOpacity={0.85} onPress={onPressCalendar}>
      <View style={st.headerRow}>
        <View style={st.titleRow}>
          <View style={[st.moonCircle, {backgroundColor: '#fee6f3'}]}>
            <Calendar color={Colors.primary} size={18} />
          </View>
          <View>
            <Text style={st.cardTitle}>Cycle Patterns</Text>
            <Text style={st.cardSub}>
              {avg ? `Avg length: ${avg} days` : 'Last 6 cycles'}
            </Text>
          </View>
        </View>
        <ChevronRight color={Colors.textTertiary} size={20} />
      </View>

      {cycles.length === 0 ? (
        <Text style={st.emptySub}>
          Log at least 2 periods to visualize your cycle length trend.
        </Text>
      ) : (
        <View style={st.chartWrap}>
          <Svg width="100%" height={chartH + 24} viewBox={`0 0 ${chartW} ${chartH + 24}`}>
            {/* 28-day reference line */}
            <Line
              x1={10}
              y1={chartH - (28 / maxVal) * (chartH - 16)}
              x2={chartW - 10}
              y2={chartH - (28 / maxVal) * (chartH - 16)}
              stroke="#E0D4D8"
              strokeDasharray="4,4"
              strokeWidth={1}
            />
            {cycles.map((c, idx) => {
              const barH = Math.max(12, (c.length / maxVal) * (chartH - 18));
              const x =
                cycles.length === 1
                  ? (chartW - barWidth) / 2
                  : 16 + idx * (barWidth + Math.max(8, gap));
              const y = chartH - barH;
              const isNormal = c.length >= 21 && c.length <= 35;
              return (
                <React.Fragment key={`${c.label}-${idx}`}>
                  <Rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={barH}
                    rx={8}
                    fill={isNormal ? '#FE7A96' : '#F28111'}
                  />
                  <SvgText
                    x={x + barWidth / 2}
                    y={y - 5}
                    fontSize={10}
                    fontWeight="700"
                    fill="#333333"
                    textAnchor="middle">
                    {`${c.length}d`}
                  </SvgText>
                  <SvgText
                    x={x + barWidth / 2}
                    y={chartH + 16}
                    fontSize={10}
                    fill="#777777"
                    textAnchor="middle">
                    {c.label}
                  </SvgText>
                </React.Fragment>
              );
            })}
          </Svg>
        </View>
      )}
    </TouchableOpacity>
  );
}

// ── 3. Symptom Patterns Section (Section 6) ────────────────────────────────

export interface SymptomPatternItem {
  name: string;
  count: number;
  iconKey?: string;
  trend: number[]; // last 3 windows (e.g., 30-day buckets)
}

export function SymptomPatternsSection({
  patterns,
  onPressLog,
}: {
  patterns: SymptomPatternItem[];
  onPressLog: () => void;
}) {
  return (
    <View style={st.sectionWrap}>
      <View style={st.sectionHeaderRow}>
        <Text style={st.sectionTitle}>Symptom Patterns</Text>
        <Text style={st.sectionHint}>Last 3 cycles</Text>
      </View>

      {patterns.length === 0 ? (
        <TouchableOpacity style={st.card} activeOpacity={0.85} onPress={onPressLog}>
          <View style={st.titleRow}>
            <View style={[st.moonCircle, {backgroundColor: '#fee6f3'}]}>
              <Activity color={Colors.primary} size={18} />
            </View>
            <View style={{flex: 1}}>
              <Text style={st.emptyTitle}>No symptom trends yet</Text>
              <Text style={st.emptySub}>
                Log symptoms over a few days to uncover recurring PCOS patterns.
              </Text>
            </View>
          </View>
        </TouchableOpacity>
      ) : (
        <FlatList
          data={patterns}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyExtractor={item => item.name}
          contentContainerStyle={{gap: 12, paddingVertical: 4}}
          renderItem={({item}) => {
            const imgSrc = item.iconKey ? ImageMap[item.iconKey] : null;
            const maxT = Math.max(1, ...item.trend);
            const pts = item.trend
              .map((v, i) => {
                const x = 8 + i * 44;
                const y = 36 - (v / maxT) * 28;
                return `${x},${y}`;
              })
              .join(' ');

            return (
              <View style={st.patternCard}>
                <View style={st.patternTop}>
                  <View style={st.patternIconWrap}>
                    {imgSrc ? (
                      <Image source={imgSrc} style={st.patternIcon} resizeMode="contain" />
                    ) : (
                      <Activity color={Colors.primary} size={20} />
                    )}
                  </View>
                  <View style={{flex: 1}}>
                    <Text style={st.patternName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={st.patternCount}>
                      {item.count} {item.count === 1 ? 'day' : 'days'} logged
                    </Text>
                  </View>
                </View>

                <Svg width={108} height={44} viewBox="0 0 108 44">
                  <Line x1={4} y1={38} x2={104} y2={38} stroke="#F0E4E8" strokeWidth={1} />
                  <Polyline
                    points={pts}
                    fill="none"
                    stroke="#FE7A96"
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const st = StyleSheet.create({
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
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  moonCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EDEBFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    ...Typography.callout,
    color: Colors.textPrimary,
    fontWeight: '700',
  },
  cardSub: {
    ...Typography.caption1,
    color: Colors.textSecondary,
  },
  logPillSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#EDEBFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  logPillSmallText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#5A4DD9',
  },
  sleepBody: {
    gap: 6,
  },
  sleepMetricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sleepDuration: {
    fontSize: 28,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  qualityBadge: {
    backgroundColor: '#EDEBFF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  qualityText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#5A4DD9',
  },
  sleepObs: {
    ...Typography.footnote,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  emptySleepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  emptyTitle: {
    ...Typography.callout,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 2,
  },
  emptySub: {
    ...Typography.caption1,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  logSleepBtn: {
    backgroundColor: '#5A4DD9',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
  },
  logSleepBtnText: {
    color: Colors.white,
    fontSize: 13,
    fontWeight: '700',
  },
  chartWrap: {
    alignItems: 'center',
    marginTop: 4,
  },
  sectionWrap: {
    marginBottom: Spacing.lg,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  sectionTitle: {
    ...Typography.title3,
    color: Colors.textPrimary,
  },
  sectionHint: {
    ...Typography.caption1,
    color: Colors.textTertiary,
  },
  patternCard: {
    width: 175,
    backgroundColor: Colors.white,
    borderRadius: 20,
    padding: Spacing.md,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  patternTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  patternIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#fee6f3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  patternIcon: {
    width: 26,
    height: 26,
  },
  patternName: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  patternCount: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
});
