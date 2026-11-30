/**
 * AIBrain — central AI dispatcher powered by Firebase AI Logic Hybrid Inference.
 *
 * Inference priority:
 *   1. Intent fast-path (0ms)          → instant local answers (greetings, cycle day, next period)
 *   2. Firebase AI Logic Hybrid        → On-device Gemini Nano (PREFER_ON_DEVICE)
 *                                         with automatic cloud fallback to Gemini 3.5 Flash
 *                                         protected by Firebase App Check
 *
 * Augmented with local PCOSKnowledgeRAG research chunks and SharedContextEngine health context.
 */

import {
  FirebaseAIHybridEngine,
  parseMealJSON,
  parseGoalsJSON,
  parseDescribedFoodJSON,
  type MealRecommendationOutput,
  type DailyGoalsOutput,
  type DescribedFoodOutput,
  type InferenceSource,
} from './FirebaseAIHybridEngine';
import {
  CHAT_SYSTEM_PROMPT,
  MEAL_INSTRUCTIONS,
  GOALS_INSTRUCTIONS,
  SLEEP_INSIGHT_PROMPT,
  DESCRIBE_FOOD_PROMPT,
} from './prompts';
import {buildContext} from './SharedContextEngine';
import {classifyIntent, buildInstantResponse} from './IntentClassifier';
import {retrieveResearch, formatRAGContext, parseHealthContext} from './PCOSKnowledgeRAG';

export type {
  FoodCard,
  MealRecommendationOutput,
  GoalCard,
  DailyGoalsOutput,
  DescribedFoodOutput,
  InferenceSource,
} from './FirebaseAIHybridEngine';

interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

class AIBrain {
  private static instance: AIBrain;

  private hybridEngine: FirebaseAIHybridEngine;
  private chatHistory: ConversationTurn[] = [];
  private _lastInferenceSource: InferenceSource = 'hybrid';

  private constructor() {
    this.hybridEngine = new FirebaseAIHybridEngine();
  }

  static getInstance(): AIBrain {
    if (!AIBrain.instance) {
      AIBrain.instance = new AIBrain();
    }
    return AIBrain.instance;
  }

  get isAvailable(): boolean {
    return this.hybridEngine.isAvailable;
  }

  get lastInferenceSource(): InferenceSource {
    return this._lastInferenceSource;
  }

  // ── Chat (Hybrid streaming + RAG) ─────────────────────────────────────────

  async sendChatMessage(
    text: string,
    context: string,
    onToken?: (token: string) => void,
  ): Promise<{reply: string; source: InferenceSource}> {
    // 1. Intent fast-path (0ms)
    const classified = classifyIntent(text);
    const instantReply = buildInstantResponse(classified.intent, context);
    if (instantReply) {
      this._lastInferenceSource = 'fast_path';
      return {reply: instantReply, source: 'fast_path'};
    }

    // 2. RAG retrieval from local PCOS research corpus
    const healthCtx = parseHealthContext(context);
    const researchEntries = retrieveResearch(text, healthCtx, 2);
    const ragContext = formatRAGContext(researchEntries);

    const systemPrompt = ragContext
      ? `${CHAT_SYSTEM_PROMPT}\n\n${ragContext}`
      : CHAT_SYSTEM_PROMPT;

    const trimmed = text.toLowerCase().trim();
    const isPeriodQuestion =
      trimmed.includes('period') ||
      trimmed.includes('next cycle') ||
      trimmed.includes('ovulat');

    let periodHint = '';
    if (isPeriodQuestion) {
      const periodMatch = context.match(/Next period:.*$/m);
      if (periodMatch) {
        periodHint = `\n[Relevant data: ${periodMatch[0]}]`;
      }
    }

    // Include recent conversation turns (last 4 messages) for multi-turn continuity
    const recentHistory = this.chatHistory
      .slice(-4)
      .map(t => `${t.role === 'user' ? 'User' : 'AssistHer'}: ${t.content}`)
      .join('\n');

    const historyBlock = recentHistory
      ? `[RECENT CONVERSATION]\n${recentHistory}\n[END RECENT CONVERSATION]\n\n`
      : '';

    const userPrompt = `${historyBlock}[BACKGROUND HEALTH DATA — use only if relevant:]
${context}${periodHint}
[END BACKGROUND DATA]
User: ${text}`;

    // 3. Firebase AI Logic Hybrid Inference (PREFER_ON_DEVICE → Gemini 3.5 Flash cloud fallback)
    const result = onToken
      ? await this.hybridEngine.generateTextStream(systemPrompt, userPrompt, onToken, {
          mode: 'prefer_on_device',
          temperature: 0.7,
          maxOutputTokens: 2048,
        })
      : await this.hybridEngine.generateText(systemPrompt, userPrompt, {
          mode: 'prefer_on_device',
          temperature: 0.7,
          maxOutputTokens: 2048,
        });

    const reply = result.text.trim();
    this._lastInferenceSource = result.inferenceSource;

    this.chatHistory.push({role: 'user', content: text});
    this.chatHistory.push({role: 'assistant', content: reply});
    if (this.chatHistory.length > 10) {
      this.chatHistory = this.chatHistory.slice(-10);
    }

    return {reply, source: result.inferenceSource};
  }

  // ── Meal Recommendations (Hybrid JSON) ────────────────────────────────────

  async generateMealRecommendations(
    context: string,
  ): Promise<{output: MealRecommendationOutput; source: InferenceSource}> {
    const healthCtx = parseHealthContext(context);
    const researchEntries = retrieveResearch('diet food meal eat PCOS', healthCtx, 2);
    const ragContext = formatRAGContext(researchEntries);
    const systemPrompt = ragContext
      ? `${MEAL_INSTRUCTIONS}\n\n${ragContext}`
      : MEAL_INSTRUCTIONS;

    const result = await this.hybridEngine.generateJSON(systemPrompt, context, {
      mode: 'prefer_on_device',
      temperature: 0.5,
      maxOutputTokens: 2048,
    });
    this._lastInferenceSource = result.inferenceSource;
    return {
      output: parseMealJSON(result.text),
      source: result.inferenceSource,
    };
  }

  // ── Daily Goals (Hybrid JSON) ─────────────────────────────────────────────

  async generateDailyGoals(
    context: string,
  ): Promise<{output: DailyGoalsOutput; source: InferenceSource}> {
    const result = await this.hybridEngine.generateJSON(GOALS_INSTRUCTIONS, context, {
      mode: 'prefer_on_device',
      temperature: 0.5,
      maxOutputTokens: 2048,
    });
    this._lastInferenceSource = result.inferenceSource;
    return {
      output: parseGoalsJSON(result.text),
      source: result.inferenceSource,
    };
  }

  // ── Sleep Insight (Hybrid Text) ───────────────────────────────────────────

  async getSleepInsight(sleepSummary: string): Promise<{insight: string; source: InferenceSource}> {
    const context = await buildContext();
    const userPrompt = `[HEALTH CONTEXT]\n${context}\n\n[SLEEP DATA]\n${sleepSummary}`;
    const result = await this.hybridEngine.generateText(SLEEP_INSIGHT_PROMPT, userPrompt, {
      mode: 'prefer_on_device',
      temperature: 0.6,
      maxOutputTokens: 1024,
    });
    this._lastInferenceSource = result.inferenceSource;
    return {insight: result.text.trim(), source: result.inferenceSource};
  }

  // ── Describe Food (Hybrid JSON) ───────────────────────────────────────────

  async describeFood(
    description: string,
  ): Promise<{output: DescribedFoodOutput; source: InferenceSource}> {
    const result = await this.hybridEngine.generateJSON(
      DESCRIBE_FOOD_PROMPT,
      `Meal description: ${description}`,
      {
        mode: 'prefer_on_device',
        temperature: 0.3,
        maxOutputTokens: 1024,
      },
    );
    this._lastInferenceSource = result.inferenceSource;
    return {
      output: parseDescribedFoodJSON(result.text),
      source: result.inferenceSource,
    };
  }

  // ── Analyze Food Image (Multimodal Gemini Vision) ─────────────────────────

  async analyzeFoodImage(
    imageBase64: string,
  ): Promise<{output: DescribedFoodOutput; source: InferenceSource}> {
    const result = await this.hybridEngine.analyzeImage(
      DESCRIBE_FOOD_PROMPT,
      'Identify this meal and estimate its nutritional values per serving.',
      imageBase64,
    );
    this._lastInferenceSource = result.inferenceSource;
    return {
      output: parseDescribedFoodJSON(result.text),
      source: result.inferenceSource,
    };
  }

  // ── Convenience wrappers with auto-built health context ───────────────────

  async chat(
    text: string,
    onToken?: (token: string) => void,
  ): Promise<{reply: string; source: InferenceSource}> {
    const context = await buildContext();
    return this.sendChatMessage(text, context, onToken);
  }

  async getMealRecommendations(): Promise<{
    output: MealRecommendationOutput;
    source: InferenceSource;
  }> {
    const context = await buildContext();
    return this.generateMealRecommendations(context);
  }

  async getDailyGoals(): Promise<{output: DailyGoalsOutput; source: InferenceSource}> {
    const context = await buildContext();
    return this.generateDailyGoals(context);
  }

  resetChat(): void {
    this.chatHistory = [];
  }
}

export default AIBrain;

export let aiBrain: AIBrain = AIBrain.getInstance();

export function initAIBrain(): void {
  aiBrain = AIBrain.getInstance();
}
