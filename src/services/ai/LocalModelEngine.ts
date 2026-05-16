/**
 * LocalModelEngine — wraps llama.rn to run Gemma on-device.
 *
 * Mirrors the on-device AI path from the iOS FoundationModels/CoreML engine.
 * Uses llama.rn (llama.cpp bindings) to run a quantized GGUF model.
 */

import {initLlama, LlamaContext} from 'llama.rn';
import {CHAT_SYSTEM_PROMPT, MEAL_INSTRUCTIONS, GOALS_INSTRUCTIONS} from './prompts';
import {parseMealJSON, parseGoalsJSON, type ChatMessage} from './CloudModelEngine';

// ── Model config ─────────────────────────────────────────────────────────
export const GEMMA_MODEL_CONFIG = {
  name: 'Gemma 3 4B',
  filename: 'gemma-3-4b-it-Q4_K_M.gguf',
  // Hugging Face direct download URL
  downloadUrl:
    'https://huggingface.co/bartowski/google_gemma-3-4b-it-GGUF/resolve/main/google_gemma-3-4b-it-Q4_K_M.gguf',
  sizeBytes: 2_640_000_000, // ~2.6 GB
  contextWindow: 4096,
  minRamGB: 4,
};

export type ModelStatus = 'not_downloaded' | 'downloading' | 'ready' | 'loading' | 'error';

// ── Engine ────────────────────────────────────────────────────────────────
export class LocalModelEngine {
  private context: LlamaContext | null = null;
  private modelPath: string | null = null;

  constructor(modelPath: string) {
    this.modelPath = modelPath;
  }

  get isLoaded(): boolean {
    return this.context !== null;
  }

  /** Load model into memory — mirrors FoundationModels prepare() in iOS */
  async load(): Promise<void> {
    if (!this.modelPath) throw new Error('No model path configured');
    if (this.context) return; // already loaded

    console.log('[LocalModelEngine] Loading model from:', this.modelPath);
    this.context = await initLlama({
      model: `file://${this.modelPath}`,
      n_ctx: GEMMA_MODEL_CONFIG.contextWindow,
      n_gpu_layers: 1, // use GPU if available
    });
    console.log('[LocalModelEngine] Model loaded ✓');
  }

  /** Release model from memory */
  async release(): Promise<void> {
    if (this.context) {
      await this.context.release();
      this.context = null;
    }
  }

  /** Chat — streams tokens and returns the full reply */
  async chat(systemPrompt: string, userMessage: string): Promise<string> {
    if (!this.context) throw new Error('Model not loaded');

    const messages: ChatMessage[] = [
      {role: 'system', content: systemPrompt},
      {role: 'user', content: userMessage},
    ];

    const result = await this.context.completion(
      {
        messages,
        n_predict: 1024,
        temperature: 0.75,
        stop: ['<end_of_turn>', '<eos>'],
      },
      // Token streaming callback (optional — for future streaming UI)
      () => {},
    );

    return result.text.trim();
  }

  /** Multi-turn chat with history */
  async chatWithHistory(messages: ChatMessage[]): Promise<string> {
    if (!this.context) throw new Error('Model not loaded');

    const result = await this.context.completion(
      {messages, n_predict: 1024, temperature: 0.75, stop: ['<end_of_turn>', '<eos>']},
      () => {},
    );
    return result.text.trim();
  }

  /** Generate structured meal JSON */
  async generateMealJSON(context: string): Promise<ReturnType<typeof parseMealJSON>> {
    const raw = await this.chat(MEAL_INSTRUCTIONS, context);
    return parseMealJSON(raw);
  }

  /** Generate structured goals JSON */
  async generateGoalsJSON(context: string): Promise<ReturnType<typeof parseGoalsJSON>> {
    const raw = await this.chat(GOALS_INSTRUCTIONS, context);
    return parseGoalsJSON(raw);
  }
}
