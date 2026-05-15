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

// ── Engine type ────────────────────────────────────────────────────────────
type EngineType = 'local' | 'cloud';

// ── AIBrain (singleton, mirrors AIBrain.shared in Swift) ──────────────────

class AIBrain {
  private static instance: AIBrain;

  private cloudEngine: CloudModelEngine;
  // Cloud chat history — maintains conversation across turns (mirrors cloudChatHistory in Swift)
  private cloudChatHistory: ChatMessage[] = [];

  // LocalModelEngine will be injected here in Phase 3 (llama.rn setup)
  private localEngine: any | null = null;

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
   * Check if the local Gemma model is ready.
   * Phase 3: replaced with real llama.rn availability check.
   * Returns false for now → all requests go to cloud.
   */
  private get localModelAvailable(): boolean {
    return this.localEngine !== null;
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
  async sendChatMessage(text: string, context: string): Promise<{reply: string; engine: EngineType}> {
    const trimmed = text.toLowerCase().trim();
    const wordCount = trimmed.split(/\s+/).filter(Boolean).length;

    const isCasual =
      CASUAL_PHRASES.some(p => trimmed === p || trimmed.startsWith(p + ' ')) ||
      wordCount <= 2;

    // Build contextual message (same structure as Swift)
    let contextualMessage: string;
    if (isCasual) {
      contextualMessage = text;
    } else {
      // Period question hint — extract relevant cycle line from context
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

      contextualMessage = `[BACKGROUND HEALTH DATA — use only if relevant to the question below:]
${context}${periodHint}
[END BACKGROUND DATA]

User's question: ${text}`;
    }

    // ── Route to engine ───────────────────────────────────────────────────

    // Local path (Phase 3: will use llama.rn)
    if (this.localModelAvailable) {
      try {
        const reply = await this.localEngine.chat(CHAT_SYSTEM_PROMPT, contextualMessage);
        return {reply, engine: 'local'};
      } catch (error) {
        console.warn('[AIBrain] Local engine failed, falling back to cloud:', error);
        // Fall through to cloud
      }
    }

    // Cloud path (mirrors cloudChatHistory management in Swift)
    if (this.cloudChatHistory.length === 0) {
      this.cloudChatHistory = [{role: 'system', content: CHAT_SYSTEM_PROMPT}];
    }
    this.cloudChatHistory.push({role: 'user', content: contextualMessage});

    try {
      const reply = await this.cloudEngine.chat(this.cloudChatHistory);
      this.cloudChatHistory.push({role: 'assistant', content: reply});
      return {reply, engine: 'cloud'};
    } catch (error) {
      // Roll back the user message on failure (mirrors Swift behaviour)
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
    // Local path (Phase 3)
    if (this.localModelAvailable) {
      try {
        const output = await this.localEngine.generateStructuredJSON('meals', context);
        return {output, engine: 'local'};
      } catch (error) {
        console.warn('[AIBrain] Local meal generation failed, falling back to cloud:', error);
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
    // Local path (Phase 3)
    if (this.localModelAvailable) {
      try {
        const output = await this.localEngine.generateStructuredJSON('goals', context);
        return {output, engine: 'local'};
      } catch (error) {
        console.warn('[AIBrain] Local goals generation failed, falling back to cloud:', error);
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

  /** Chat with auto-built health context — used by ChatbotScreen */
  async chat(text: string): Promise<{reply: string; engine: EngineType}> {
    const context = await buildContext();
    return this.sendChatMessage(text, context);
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
    // Phase 3: also reset localEngine session
  }

  // ── Phase 3: Local engine injection ───────────────────────────────────

  /**
   * Called by LocalModelEngine once Gemma 4 E2B is loaded.
   * This wires in the on-device engine without restarting the app.
   */
  setLocalEngine(engine: any): void {
    this.localEngine = engine;
    console.log('[AIBrain] Local engine registered — switching to on-device AI');
  }

  clearLocalEngine(): void {
    this.localEngine = null;
    console.log('[AIBrain] Local engine cleared — falling back to cloud');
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
