/**
 * CloudModelEngine — 1:1 TypeScript port of CloudModelEngine.swift.
 *
 * Same Groq API endpoint, same model, same request structure.
 * The only Swift→TS changes are:
 *   URLSession → fetch()
 *   JSONSerialization → JSON.parse()
 *   throws → Promise rejection
 *
 * This is the PRIMARY engine on Android (since FoundationModels is iOS-only).
 * It becomes the fallback when Gemma 4 E2B can't run on a low-RAM device.
 */

import {MEAL_INSTRUCTIONS, GOALS_INSTRUCTIONS} from './prompts';

// ── Types (match the iOS @Generable structs) ────────────────────────────────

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

export type ChatMessage = {role: 'system' | 'user' | 'assistant'; content: string};

// ── Error types (mirrors CloudEngineError enum in Swift) ───────────────────

export class CloudEngineError extends Error {
  constructor(
    public readonly code:
      | 'MISSING_API_KEY'
      | 'INVALID_RESPONSE'
      | 'API_ERROR'
      | 'PARSING_FAILED',
    message: string,
    public readonly statusCode?: number,
  ) {
    super(message);
    this.name = 'CloudEngineError';
  }
}

// ── Engine ─────────────────────────────────────────────────────────────────

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
// Same model as iOS CloudModelEngine.swift
const GROQ_MODEL = 'meta-llama/llama-4-scout-17b-16e-instruct';

export class CloudModelEngine {
  /** Cloud engine is always available — just needs an API key + internet */
  get isAvailable(): boolean {
    return true;
  }

  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  // ── Public API ────────────────────────────────────────────────────────

  /** Generate a chat response. Mirrors Swift generate(prompt:systemPrompt:) */
  async generate(prompt: string, systemPrompt: string): Promise<string> {
    const messages: ChatMessage[] = [
      {role: 'system', content: systemPrompt},
      {role: 'user', content: prompt},
    ];
    return this.request(messages, 1024, 0.75);
  }

  /** Multi-turn chat with history. Mirrors cloudEngine.request(messages:) */
  async chat(messages: ChatMessage[]): Promise<string> {
    return this.request(messages, 1024, 0.75);
  }

  /** Generate meal recommendations JSON. Mirrors generateMealRecommendationsJSON */
  async generateMealRecommendationsJSON(context: string): Promise<string> {
    const messages: ChatMessage[] = [
      {role: 'system', content: MEAL_INSTRUCTIONS},
      {role: 'user', content: context},
    ];
    return this.request(messages, 1024, 0.5);
  }

  /** Generate daily goals JSON. Mirrors generateDailyGoalsJSON */
  async generateDailyGoalsJSON(context: string): Promise<string> {
    const messages: ChatMessage[] = [
      {role: 'system', content: GOALS_INSTRUCTIONS},
      {role: 'user', content: context},
    ];
    return this.request(messages, 512, 0.5);
  }

  // ── HTTP Layer (mirrors Swift request(messages:maxTokens:temperature:)) ──

  async request(
    messages: ChatMessage[],
    maxTokens: number,
    temperature: number,
  ): Promise<string> {
    if (!this.apiKey || this.apiKey === 'YOUR_GROQ_API_KEY') {
      throw new CloudEngineError('MISSING_API_KEY', 'Groq API key is not configured.');
    }

    const response = await fetch(GROQ_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages,
        max_tokens: maxTokens,
        temperature,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown error');
      console.error(`[CloudEngine] Groq API ${response.status}: ${errorText}`);
      throw new CloudEngineError(
        'API_ERROR',
        `Groq API request failed with status ${response.status}`,
        response.status,
      );
    }

    let json: any;
    try {
      json = await response.json();
    } catch {
      throw new CloudEngineError('INVALID_RESPONSE', 'Received invalid JSON from Groq.');
    }

    const content = json?.choices?.[0]?.message?.content;
    if (typeof content !== 'string') {
      throw new CloudEngineError('PARSING_FAILED', 'Failed to parse Groq API response.');
    }

    return content;
  }
}

// ── JSON Parsers (mirrors parseMealJSON / parseGoalsJSON in AIBrain.swift) ──

/**
 * Strip markdown fences and parse meal JSON.
 * Handles cases where model wraps output in ```json ... ```.
 */
export function parseMealJSON(raw: string): MealRecommendationOutput {
  const clean = stripMarkdownFences(raw);
  let json: any;
  try {
    json = JSON.parse(clean);
  } catch {
    throw new CloudEngineError('PARSING_FAILED', 'Meal JSON parse failed.');
  }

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

/**
 * Strip markdown fences and parse goals JSON.
 */
export function parseGoalsJSON(raw: string): DailyGoalsOutput {
  const clean = stripMarkdownFences(raw);
  let json: any;
  try {
    json = JSON.parse(clean);
  } catch {
    throw new CloudEngineError('PARSING_FAILED', 'Goals JSON parse failed.');
  }

  const goals: GoalCard[] = (json.goals ?? []).reduce(
    (acc: GoalCard[], g: any) => {
      if (g.title && g.sentence && g.category) {
        acc.push({title: g.title, sentence: g.sentence, category: g.category});
      }
      return acc;
    },
    [],
  );

  return {goals};
}

function stripMarkdownFences(raw: string): string {
  let clean = raw.trim();
  
  // Regex to extract the first full JSON object or array
  const jsonMatch = clean.match(/\{(?:[^{}]|(?:\{[^{}]*\}))*\}/s) || clean.match(/\[.*\]/s);
  
  if (jsonMatch) {
    // If we found something that looks like JSON brackets, extract it
    clean = jsonMatch[0];
  } else {
    // Fallback manual strip
    if (clean.startsWith('```')) {
      const lines = clean.split('\n');
      lines.shift(); // remove opening ```json
      if (lines[lines.length - 1].trim() === '```') {
        lines.pop(); // remove closing ```
      }
      clean = lines.join('\n').trim();
    }
  }
  
  // Remove trailing commas before closing braces (common LLM mistake)
  clean = clean.replace(/,\s*([\]}])/g, '$1');
  
  return clean;
}
