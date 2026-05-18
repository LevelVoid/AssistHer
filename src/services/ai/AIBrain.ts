/**
 * AIBrain — central AI dispatcher. TypeScript port of AIBrain.swift.
 *
 * Engine selection logic (mirrors Swift):
 *   iOS: FoundationModels available? → on-device. Else → CloudModelEngine.
 *   Android: Gemma 4 E2B loaded + device RAM ≥ 6GB? → LocalModelEngine (llama.rn).
 *            Else → CloudModelEngine (Groq).
 *
 * All system prompts, casual phrase detection, context injection, and JSON
 * parsing are 1:1 ports from the Swift implementation.
 *
 * NOTE: LocalModelEngine (llama.rn Gemma 4 E2B) is stubbed here for now
 * and will be wired in Phase 3 once llama.rn is installed and the model
 * download flow is implemented.
 */

import {
  CloudModelEngine,
  parseMealJSON,
  parseGoalsJSON,
  type ChatMessage,
  type MealRecommendationOutput,
  type DailyGoalsOutput,
} from './CloudModelEngine';
import {
  CHAT_SYSTEM_PROMPT,
  CASUAL_PHRASES,
} from './prompts';
import {buildContext} from './SharedContextEngine';
import {LocalModelEngine} from './LocalModelEngine';
import {modelDownloadService, MODEL_PATH} from './ModelDownloadService';
import {classifyIntent, buildInstantResponse} from './IntentClassifier';

// ── Engine type ────────────────────────────────────────────────────────────
type EngineType = 'local' | 'cloud';

// ── AIBrain (singleton, mirrors AIBrain.shared in Swift) ──────────────────

class AIBrain {
  private static instance: AIBrain;

  private cloudEngine: CloudModelEngine;
  // Cloud chat history — maintains conversation across turns
  private cloudChatHistory: ChatMessage[] = [];

  // On-device Gemma engine (llama.rn)
  private localEngine: LocalModelEngine | null = null;

  private constructor(groqApiKey: string) {
    this.cloudEngine = new CloudModelEngine(groqApiKey);
  }

  static getInstance(groqApiKey: string = ''): AIBrain {
    if (!AIBrain.instance) {
      AIBrain.instance = new AIBrain(groqApiKey);
    }
    return AIBrain.instance;
  }

  // ── Engine selection (mirrors foundationModelsAvailable check) ───────────

  /**
   * Returns true when the local Gemma model is downloaded and loaded.
   * Falls back to cloud if not available.
   */
  private get localModelAvailable(): boolean {
    return this.localEngine !== null && this.localEngine.isLoaded;
  }

  /**
   * Attempt to initialise the local model if the GGUF is already on disk.
   * Called once at startup — silent failure routes to cloud.
   */
  async tryInitLocalModel(): Promise<void> {
    try {
      const downloaded = await modelDownloadService.isModelDownloaded();
      if (!downloaded) return;
      const engine = new LocalModelEngine(MODEL_PATH);
      await engine.load();
      this.localEngine = engine;
      console.log('[AIBrain] Local Gemma engine ready ✓');
    } catch (e) {
      console.warn('[AIBrain] Local model init failed, using cloud:', e);
      this.localEngine = null;
    }
  }

  get activeEngine(): EngineType {
    return this.localModelAvailable ? 'local' : 'cloud';
  }

  get isAvailable(): boolean {
    // Cloud is always available as long as there's network
    return true;
  }

  // ── Chat ──────────────────────────────────────────────────────────────────

  /**
   * Send a chat message and get a response.
   * Mirrors AIBrain.swift sendChatMessage(_:context:).
   *
   * Logic:
   * 1. Detect casual messages (≤2 words or in casualPhrases list)
   * 2. For substantive questions: inject health context as background data
   * 3. Route to local engine if available, else cloud
   * 4. Maintain multi-turn history on cloud path
   */
  /**
   * Send a chat message and get a response.
   * Priority:
   *   1. Intent fast-path  → instant answer (0ms, no Gemma)
   *   2. Local Gemma       → on-device inference with streaming
   *   3. Cloud fallback    → Groq API
   */
  async sendChatMessage(
    text: string,
    context: string,
    onToken?: (token: string) => void,
  ): Promise<{reply: string; engine: EngineType}> {

    // ── 1. Intent fast-path (0ms) ─────────────────────────────────────────
    const classified = classifyIntent(text);
    const instantReply = buildInstantResponse(classified.intent, context);
    if (instantReply) {
      console.log('[AIBrain] Fast-path:', classified.intent, '(0ms, no Gemma)');
      return {reply: instantReply, engine: 'local'};
    }

    // ── 2. Build message for Gemma / cloud ───────────────────────────────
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

    const contextualMessage = `[BACKGROUND HEALTH DATA — use only if relevant:]
${context}${periodHint}
[END BACKGROUND DATA]
User: ${text}`;

    // ── 3. Local Gemma path ───────────────────────────────────────────────
    if (this.localModelAvailable) {
      try {
        const reply = await this.localEngine!.chat(
          CHAT_SYSTEM_PROMPT,
          contextualMessage,
          onToken,
        );
        return {reply, engine: 'local'};
      } catch (error: any) {
        console.warn('[AIBrain] Local chat failed, falling back to cloud:', error?.message);
      }
    }

    // ── 4. Cloud path ─────────────────────────────────────────────────────
    if (this.cloudChatHistory.length === 0) {
      this.cloudChatHistory = [{role: 'system', content: CHAT_SYSTEM_PROMPT}];
    }
    this.cloudChatHistory.push({role: 'user', content: contextualMessage});

    try {
      const reply = await this.cloudEngine.chat(this.cloudChatHistory);
      this.cloudChatHistory.push({role: 'assistant', content: reply});
      return {reply, engine: 'cloud'};
    } catch (error) {
      this.cloudChatHistory.pop();
      throw error;
    }
  }

  // ── Meal Recommendations ───────────────────────────────────────────────

  /**
   * Generate 3 Indian meal recommendations.
   * Mirrors AIBrain.swift generateMealRecommendations(context:).
   */
  async generateMealRecommendations(
    context: string,
  ): Promise<{output: MealRecommendationOutput; engine: EngineType}> {
    // Local path (on-device Gemma) — 60s timeout, auto-fallback to cloud
    if (this.localModelAvailable) {
      try {
        const output = await this.localEngine!.generateMealJSON(context);
        return {output, engine: 'local'};
      } catch (error: any) {
        const reason = error?.message?.includes('timed out') ? 'TIMEOUT' : 'ERROR';
        console.warn(`[AIBrain] Local meals ${reason}, falling back to cloud:`, error?.message);
      }
    }

    // Cloud path
    const rawJSON = await this.cloudEngine.generateMealRecommendationsJSON(context);
    const output = parseMealJSON(rawJSON);
    return {output, engine: 'cloud'};
  }

  // ── Daily Goals ────────────────────────────────────────────────────────

  /**
   * Generate 2 personalized daily goals.
   * Mirrors AIBrain.swift generateDailyGoals(context:).
   */
  async generateDailyGoals(
    context: string,
  ): Promise<{output: DailyGoalsOutput; engine: EngineType}> {
    // Local path (on-device Gemma) — 30s timeout, auto-fallback to cloud
    if (this.localModelAvailable) {
      try {
        const output = await this.localEngine!.generateGoalsJSON(context);
        return {output, engine: 'local'};
      } catch (error: any) {
        const reason = error?.message?.includes('timed out') ? 'TIMEOUT' : 'ERROR';
        console.warn(`[AIBrain] Local goals ${reason}, falling back to cloud:`, error?.message);
      }
    }

    // Cloud path
    const rawJSON = await this.cloudEngine.generateDailyGoalsJSON(context);
    const output = parseGoalsJSON(rawJSON);
    return {output, engine: 'cloud'};
  }

  // ── Convenience: auto-build context then dispatch ────────────────────
  // These are the methods screens actually call — no need to manually
  // build context strings. Mirrors the implicit context injection in iOS
  // where SharedContextEngine.shared was called inside the VC before dispatch.

  /** Chat with auto-built health context + optional streaming callback */
  async chat(
    text: string,
    onToken?: (token: string) => void,
  ): Promise<{reply: string; engine: EngineType}> {
    const context = await buildContext();
    return this.sendChatMessage(text, context, onToken);
  }

  /** Meal recommendations with auto-built context — used by DietScreen */
  async getMealRecommendations(): Promise<{output: MealRecommendationOutput; engine: EngineType}> {
    const context = await buildContext();
    return this.generateMealRecommendations(context);
  }

  /** Daily goals with auto-built context — used by HomeScreen */
  async getDailyGoals(): Promise<{output: DailyGoalsOutput; engine: EngineType}> {
    const context = await buildContext();
    return this.generateDailyGoals(context);
  }

  // ── Reset (mirrors AIBrain.swift resetChat()) ─────────────────────────

  resetChat(): void {
    this.cloudChatHistory = [];
  }

  // ── Local engine control (called by ChatbotScreen) ──────────────────────

  /** Load local Gemma model from a given path (e.g. after download) */
  async loadLocalModel(path: string): Promise<void> {
    const engine = new LocalModelEngine(path);
    await engine.load();
    this.localEngine = engine;
    console.log('[AIBrain] Local engine registered — switching to on-device AI');
  }

  /** Unload local model (to free RAM) */
  async unloadLocalModel(): Promise<void> {
    await this.localEngine?.release();
    this.localEngine = null;
    console.log('[AIBrain] Local engine cleared — falling back to cloud');
  }

  /** @deprecated Use loadLocalModel / unloadLocalModel */
  setLocalEngine(engine: any): void {
    this.localEngine = engine;
  }

  clearLocalEngine(): void {
    this.localEngine = null;
  }
}

export default AIBrain;

// ── Convenience singleton export ───────────────────────────────────────────
// Import this in screens: `import { aiBrain } from '@/services/ai/AIBrain'`
// Set the API key once at app startup (from env/config).
export let aiBrain: AIBrain;

export function initAIBrain(groqApiKey: string): void {
  aiBrain = AIBrain.getInstance(groqApiKey);
}
