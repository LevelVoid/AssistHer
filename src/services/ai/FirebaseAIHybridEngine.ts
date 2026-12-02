/**
 * FirebaseAIHybridEngine — React Native TypeScript bridge to FirebaseAIHybridModule.kt.
 *
 * Uses Firebase AI Logic Hybrid Inference:
 *   - Primary: On-device Gemini Nano via Android AICore (InferenceMode.PREFER_ON_DEVICE)
 *   - Automatic fallback: Cloud Gemini 3.5 Flash via Firebase AI Logic + App Check
 */

import {NativeModules, NativeEventEmitter, Platform} from 'react-native';

// ── Shared AI Output Types ───────────────────────────────────────────────────

export interface FoodCard {
  name: string;
  primaryMacro: string;
  description: string;
  calories: string;
  impactTag: 'High Protein' | 'Low GI' | 'High Fibre' | 'Healthy Fats' | 'Whole Food';
  colorHint: 'red' | 'green' | 'yellow';
}

export interface MealRecommendationOutput {
  observationLine: string;
  subObservationLine: string;
  foods: FoodCard[];
}

export interface GoalCard {
  title: string;
  sentence: string;
  category: 'nutrition' | 'exercise' | 'symptoms';
}

export interface DailyGoalsOutput {
  goals: GoalCard[];
}

export interface DescribedFoodOutput {
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
  servingSize: string;
  impactTag: 'High Protein' | 'Low GI' | 'High Fibre' | 'Healthy Fats' | 'Whole Food';
}

export type ChatMessage = {role: 'system' | 'user' | 'assistant'; content: string};

export type InferenceMode =
  | 'prefer_on_device'
  | 'only_on_device'
  | 'prefer_in_cloud'
  | 'only_in_cloud';

export type InferenceSource = 'on_device' | 'in_cloud' | 'hybrid' | 'fast_path';

export interface HybridResult {
  text: string;
  inferenceSource: InferenceSource;
  cloudModel: string;
}

// ── Native Module Bridge ─────────────────────────────────────────────────────

interface NativeFirebaseAIHybrid {
  generateText(
    systemPrompt: string,
    userPrompt: string,
    mode: string,
    temperature: number,
    maxOutputTokens: number,
  ): Promise<{text: string; inferenceSource: string; cloudModel: string}>;

  generateTextStream(
    requestId: string,
    systemPrompt: string,
    userPrompt: string,
    mode: string,
    temperature: number,
    maxOutputTokens: number,
  ): Promise<{text: string; inferenceSource: string; cloudModel: string}>;

  generateJSON(
    systemPrompt: string,
    userPrompt: string,
    mode: string,
    temperature: number,
    maxOutputTokens: number,
  ): Promise<{text: string; inferenceSource: string; cloudModel: string}>;

  analyzeImage(
    systemPrompt: string,
    userPrompt: string,
    imageBase64: string,
  ): Promise<{text: string; inferenceSource: string; cloudModel: string}>;

  getRemoteAIConfig(): Promise<{
    cloudModel: string;
    inferenceMode: string;
    chatTemperature: number;
  }>;
}

const NativeModule: NativeFirebaseAIHybrid | undefined =
  NativeModules.FirebaseAIHybrid;

const eventEmitter =
  NativeModule && Platform.OS === 'android'
    ? new NativeEventEmitter(NativeModules.FirebaseAIHybrid)
    : null;

function normalizeSource(raw?: string): InferenceSource {
  const s = (raw ?? '').toLowerCase();
  if (s.includes('on_device') || s.includes('local')) return 'on_device';
  if (s.includes('cloud')) return 'in_cloud';
  return 'hybrid';
}

export class FirebaseAIHybridEngine {
  get isAvailable(): boolean {
    return Boolean(NativeModule);
  }

  private assertNative(): NativeFirebaseAIHybrid {
    if (!NativeModule) {
      throw new Error(
        'FirebaseAIHybrid native module is not available on this platform. Rebuild the Android app.',
      );
    }
    return NativeModule;
  }

  async generateText(
    systemPrompt: string,
    userPrompt: string,
    options?: {
      mode?: InferenceMode;
      temperature?: number;
      maxOutputTokens?: number;
    },
  ): Promise<HybridResult> {
    const mod = this.assertNative();
    const res = await mod.generateText(
      systemPrompt,
      userPrompt,
      options?.mode ?? 'prefer_on_device',
      options?.temperature ?? 0.7,
      options?.maxOutputTokens ?? 512,
    );
    return {
      text: res.text,
      inferenceSource: normalizeSource(res.inferenceSource),
      cloudModel: res.cloudModel,
    };
  }

  async generateTextStream(
    systemPrompt: string,
    userPrompt: string,
    onToken?: (token: string) => void,
    options?: {
      mode?: InferenceMode;
      temperature?: number;
      maxOutputTokens?: number;
    },
  ): Promise<HybridResult> {
    const mod = this.assertNative();
    const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const subscription =
      onToken && eventEmitter
        ? eventEmitter.addListener(
            'FirebaseAIHybridToken',
            (evt: {requestId: string; token: string}) => {
              if (evt.requestId === requestId && evt.token) {
                onToken(evt.token);
              }
            },
          )
        : null;

    try {
      const res = await mod.generateTextStream(
        requestId,
        systemPrompt,
        userPrompt,
        options?.mode ?? 'prefer_on_device',
        options?.temperature ?? 0.7,
        options?.maxOutputTokens ?? 512,
      );
      return {
        text: res.text,
        inferenceSource: normalizeSource(res.inferenceSource),
        cloudModel: res.cloudModel,
      };
    } finally {
      subscription?.remove();
    }
  }

  async generateJSON(
    systemPrompt: string,
    userPrompt: string,
    options?: {
      mode?: InferenceMode;
      temperature?: number;
      maxOutputTokens?: number;
    },
  ): Promise<HybridResult> {
    const mod = this.assertNative();
    const res = await mod.generateJSON(
      systemPrompt,
      userPrompt,
      options?.mode ?? 'prefer_on_device',
      options?.temperature ?? 0.5,
      options?.maxOutputTokens ?? 768,
    );
    return {
      text: res.text,
      inferenceSource: normalizeSource(res.inferenceSource),
      cloudModel: res.cloudModel,
    };
  }

  async analyzeImage(
    systemPrompt: string,
    userPrompt: string,
    imageBase64: string,
  ): Promise<HybridResult> {
    const mod = this.assertNative();
    const res = await mod.analyzeImage(systemPrompt, userPrompt, imageBase64);
    return {
      text: res.text,
      inferenceSource: normalizeSource(res.inferenceSource),
      cloudModel: res.cloudModel,
    };
  }

  async getRemoteAIConfig(): Promise<{
    cloudModel: string;
    inferenceMode: string;
    chatTemperature: number;
  }> {
    if (!NativeModule) {
      return {
        cloudModel: 'gemini-3.5-flash',
        inferenceMode: 'prefer_on_device',
        chatTemperature: 0.7,
      };
    }
    return NativeModule.getRemoteAIConfig();
  }
}

// ── JSON Parsers ─────────────────────────────────────────────────────────────

export function stripMarkdownFences(raw: string): string {
  let clean = raw.trim();
  if (clean.startsWith('```')) {
    const lines = clean.split('\n');
    lines.shift();
    if (lines.length > 0 && lines[lines.length - 1].trim() === '```') {
      lines.pop();
    }
    clean = lines.join('\n').trim();
  }
  const firstBrace = clean.indexOf('{');
  const firstBracket = clean.indexOf('[');
  if (firstBracket !== -1 && (firstBrace === -1 || firstBracket < firstBrace)) {
    const lastBracket = clean.lastIndexOf(']');
    if (lastBracket > firstBracket) {
      clean = clean.slice(firstBracket, lastBracket + 1);
    }
  } else if (firstBrace !== -1) {
    const lastBrace = clean.lastIndexOf('}');
    if (lastBrace > firstBrace) {
      clean = clean.slice(firstBrace, lastBrace + 1);
    }
  }
  return clean.replace(/,\s*([\]}])/g, '$1');
}

export function parseMealJSON(raw: string): MealRecommendationOutput {
  const clean = stripMarkdownFences(raw);
  const json = JSON.parse(clean);

  const foods: FoodCard[] = (json.foods ?? []).reduce(
    (acc: FoodCard[], s: any) => {
      if (s.name && s.primaryMacro && s.description && s.calories && s.impactTag && s.colorHint) {
        acc.push({
          name: s.name,
          primaryMacro: s.primaryMacro,
          description: s.description,
          calories: s.calories,
          impactTag: s.impactTag,
          colorHint: s.colorHint,
        });
      }
      return acc;
    },
    [],
  );

  return {
    observationLine: json.observationLine ?? '',
    subObservationLine: json.subObservationLine ?? '',
    foods,
  };
}

function normalizeGoalCategory(raw: unknown): GoalCard['category'] {
  const s = String(raw ?? '').toLowerCase().trim();
  if (s.includes('exerc') || s.includes('work') || s.includes('move') || s.includes('fit')) {
    return 'exercise';
  }
  if (s.includes('symp') || s.includes('cycle') || s.includes('hormon') || s.includes('pain')) {
    return 'symptoms';
  }
  return 'nutrition';
}

export function parseGoalsJSON(raw: string): DailyGoalsOutput {
  const clean = stripMarkdownFences(raw);
  const json = JSON.parse(clean);

  const rawList: any[] = Array.isArray(json)
    ? json
    : json.goals ?? json.dailyGoals ?? json.daily_goals ?? json.focus ?? [];

  const goals: GoalCard[] = rawList.reduce((acc: GoalCard[], g: any) => {
    if (!g || typeof g !== 'object') return acc;
    const title = String(g.title ?? g.heading ?? g.name ?? '').trim();
    const sentence = String(
      g.sentence ?? g.description ?? g.text ?? g.action ?? g.goal ?? '',
    ).trim();
    if (title && sentence) {
      acc.push({
        title,
        sentence,
        category: normalizeGoalCategory(g.category ?? g.type),
      });
    }
    return acc;
  }, []);

  if (goals.length === 0) {
    console.warn('[parseGoalsJSON] Parsed 0 goals from model response:', clean.slice(0, 300));
  }

  return {goals};
}

export function parseDescribedFoodJSON(raw: string): DescribedFoodOutput {
  const clean = stripMarkdownFences(raw);
  const json = JSON.parse(clean);
  return {
    name: String(json.name || 'Custom Meal'),
    calories: Math.round(Number(json.calories) || 0),
    protein: Math.round(Number(json.protein) || 0),
    carbs: Math.round(Number(json.carbs) || 0),
    fats: Math.round(Number(json.fats) || 0),
    servingSize: String(json.servingSize || '1 serving'),
    impactTag: json.impactTag || 'Whole Food',
  };
}
