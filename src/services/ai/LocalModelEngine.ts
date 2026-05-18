/**
 * LocalModelEngine — wraps llama.rn to run Gemma 4 E2B on-device.
 *
 * PERFORMANCE-OPTIMIZED for Android edge devices (8GB RAM):
 *   - Uses raw prompt format with Gemma 4's chat template (prevents prompt regurgitation)
 *   - Strips <channel>thought thinking tokens from output
 *   - RAG-augmented: injects relevant PCOS research chunks for grounded answers
 *   - Reduced context window (2048) — prompt eval is O(n²)
 *   - Compact system prompts to minimize prompt evaluation time
 */

import {initLlama, LlamaContext} from 'llama.rn';
import {parseMealJSON, parseGoalsJSON, type ChatMessage} from './CloudModelEngine';
import {retrieveResearch, formatRAGContext, parseHealthContext} from './PCOSKnowledgeRAG';

// ── Model config ─────────────────────────────────────────────────────────
export const GEMMA_MODEL_CONFIG = {
  // Gemma 4 E2B — quantized by Unsloth AI
  name: 'Gemma 4 E2B',
  filename: 'gemma-4-E2B-it-Q4_K_M.gguf',
  downloadUrl:
    'https://huggingface.co/unsloth/gemma-4-E2B-it-GGUF/resolve/main/gemma-4-E2B-it-Q4_K_M.gguf',
  sizeBytes: 3_106_736_256,
  contextWindow: 2048,
  minRamGB: 4,
};

export type ModelStatus = 'not_downloaded' | 'downloading' | 'ready' | 'loading' | 'error';

// ── Compact on-device system prompts ─────────────────────────────────────
// TOKEN COUNT TARGET: <80 tokens — every token saves ~0.1s on mobile CPU
const LOCAL_CHAT_PROMPT = `You are Adira, a PCOS health coach for Indian women.
Rules: Direct. No greetings (no Namaste, no Hello). Start with the answer immediately.
Use Indian foods with Hindi names. Plain text only — no asterisks, no markdown.
Keep replies 3-5 sentences. No emojis. No apologies.
If PCOS research is provided, use those facts.`;

const LOCAL_MEAL_PROMPT = `Generate 3 Indian PCOS-friendly meals as JSON. Only Indian dishes, max 25 char names.
Respond with ONLY this JSON:
{"observationLine":"short phrase","subObservationLine":"short phrase","foods":[{"name":"string","primaryMacro":"e.g. 22g protein","description":"5-8 words","calories":"e.g. 420 kcal","impactTag":"High Protein|Low GI|High Fibre|Healthy Fats|Whole Food","colorHint":"red|green|yellow"}]}`;

const LOCAL_GOALS_PROMPT = `Generate 2 PCOS daily goals as JSON. Different categories. Under 12 words each.
Respond with ONLY this JSON:
{"goals":[{"title":"1-3 words","sentence":"max 12 words with a number","category":"nutrition|exercise|symptoms"}]}`;

// ── Output cleaner ───────────────────────────────────────────────────────
// Strips Gemma 4 thinking tokens AND markdown formatting from final output.
function stripThinkingTokens(text: string): string {
  // Remove <channel>thought...content...</channel> blocks
  let cleaned = text.replace(/<channel>thought[\s\S]*?<\/channel>/gi, '');
  // Handle unclosed thinking blocks
  cleaned = cleaned.replace(/<channel>thought[\s\S]*/gi, '');
  // Remove XML-like tags
  cleaned = cleaned.replace(/<\/?channel>/gi, '');
  // Remove "Thinking Process:" artifacts
  cleaned = cleaned.replace(/Thinking Process:[\s\S]*?(?=\n\n|\n[A-Z])/gi, '');
  // Strip markdown bold/italic (**text** → text, *text* → text)
  cleaned = cleaned.replace(/\*\*([^*]+)\*\*/g, '$1');
  cleaned = cleaned.replace(/\*([^*]+)\*/g, '$1');
  // Strip markdown headers
  cleaned = cleaned.replace(/^#{1,3}\s+/gm, '');
  // Strip opening greetings (Namaste, Hello, Hi there, etc.)
  cleaned = cleaned.replace(/^(Namaste|Hello|Hi there|Greetings|Hey)[^.!?]*[.!?]\s*/i, '');
  // Clean up excessive whitespace
  cleaned = cleaned.replace(/\n{3,}/g, '\n\n').trim();
  return cleaned;
}

// ── Gemma 4 chat template builder ────────────────────────────────────────
// Instead of using llama.rn's `messages` parameter (which applies the wrong
// template and causes prompt regurgitation), we build the raw prompt string
// using Gemma 4's actual chat template format.
function buildGemmaPrompt(system: string, userMessage: string): string {
  return `<start_of_turn>user
${system}

${userMessage}<end_of_turn>
<start_of_turn>model
`;
}

function buildGemmaPromptMultiTurn(system: string, turns: {role: string; content: string}[]): string {
  let prompt = '';
  for (const turn of turns) {
    if (turn.role === 'system') continue; // handled separately
    if (turn.role === 'user') {
      prompt += `<start_of_turn>user\n${turn.content}<end_of_turn>\n`;
    } else {
      prompt += `<start_of_turn>model\n${turn.content}<end_of_turn>\n`;
    }
  }
  // Prepend system to the first user turn
  const systemBlock = `${system}\n\n`;
  prompt = systemBlock + prompt;
  // End with model turn start to prompt generation
  prompt += `<start_of_turn>model\n`;
  return prompt;
}

// ── Context trimmer ──────────────────────────────────────────────────────
function trimContextForLocal(context: string): string {
  const lines = context.split('\n').filter(l => l.trim());
  const keep: string[] = [];
  const important = [
    'Phase:', 'Cycle day:', 'Next period:', 'Age:', 'BMI:',
    'Protein', 'Fibre', 'Targets:', 'Meals today:', 'Symptoms today:',
    'PCOS type:', 'Gap:',
  ];
  for (const line of lines) {
    if (important.some(k => line.includes(k))) {
      keep.push(line.trim());
    }
  }
  return keep.join('\n') || context.slice(0, 400);
}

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

  /** Load model into memory */
  async load(): Promise<void> {
    if (!this.modelPath) throw new Error('No model path configured');
    if (this.context) return;

    console.log('[LocalModelEngine] Loading model from:', this.modelPath);
    try {
      this.context = await initLlama({
        model: this.modelPath,
        n_ctx: GEMMA_MODEL_CONFIG.contextWindow,
        n_gpu_layers: 0,
        n_threads: 4,
      });
      console.log('[LocalModelEngine] Model loaded ✓');
    } catch (e: any) {
      console.error('[LocalModelEngine] LOAD FAILED:', e?.message || e);
      this.context = null;
      throw e;
    }
  }

  /** Release model from memory */
  async release(): Promise<void> {
    if (this.context) {
      await this.context.release();
      this.context = null;
    }
  }

  /**
   * Chat — RAG-augmented, template-fixed, thinking-stripped, streaming.
   *
   * The onToken callback is called as each token is generated so the UI
   * can display text progressively (like ChatGPT). This makes perceived
   * latency ~5s (first word) instead of ~40s (full response).
   */
  async chat(
    systemPrompt: string,
    userMessage: string,
    onToken?: (token: string) => void,
  ): Promise<string> {
    if (!this.context) throw new Error('Model not loaded — download Gemma first');

    // RAG: retrieve 1 most relevant research chunk (fewer tokens = faster)
    const healthCtx = parseHealthContext(userMessage);
    const researchEntries = retrieveResearch(userMessage, healthCtx, 1);
    const ragContext = formatRAGContext(researchEntries);

    const fullSystem = ragContext
      ? `${LOCAL_CHAT_PROMPT}\n\n${ragContext}`
      : LOCAL_CHAT_PROMPT;

    const prompt = buildGemmaPrompt(fullSystem, userMessage);

    // rawBuffer accumulates all tokens for thinking-block detection
    let rawBuffer = '';
    let isInThinkingBlock = false;
    let sentLength = 0;

    console.log('[LocalModelEngine] Starting chat (RAG chunks:', researchEntries.length, ')');
    const result = await this.context.completion(
      {
        prompt,
        n_predict: 256,
        temperature: 0.6,
        top_k: 40,
        top_p: 0.9,
        stop: ['<end_of_turn>', '<eos>', '<start_of_turn>'],
      },
      (tokenData: {token: string}) => {
        if (!onToken) return;
        const tok = tokenData.token;
        rawBuffer += tok;

        // Enter thinking block — stop streaming to UI
        if (!isInThinkingBlock && rawBuffer.includes('<channel>thought')) {
          isInThinkingBlock = true;
          return;
        }

        // Exit thinking block — emit only real content after it
        if (isInThinkingBlock && rawBuffer.includes('</channel>')) {
          isInThinkingBlock = false;
          const afterThinking = rawBuffer
            .replace(/<channel>thought[\s\S]*?<\/channel>/gi, '')
            .replace(/<\/?channel>/gi, '');
          const newContent = afterThinking.slice(sentLength);
          if (newContent) {
            onToken(newContent);
            sentLength = afterThinking.length;
          }
          return;
        }

        // Normal token — stream raw WITHOUT any trim/strip.
        // CRITICAL: llama.cpp tokens include a leading space: " word".
        // Calling .trim() on individual tokens removes those spaces,
        // causing words to merge: "Do"+"a"+"30" → "Doa30" with no spaces.
        if (!isInThinkingBlock) {
          onToken(tok);
          sentLength += tok.length;
        }
      },
    );

    // Full cleanup only on the complete final text (safe to trim here)
    const cleaned = stripThinkingTokens(result.text);
    console.log('[LocalModelEngine] Chat done, tokens:', result.timings?.predicted_n ?? 0);
    return cleaned;
  }




  /** Multi-turn chat with history — RAG-augmented */
  async chatWithHistory(messages: ChatMessage[]): Promise<string> {
    if (!this.context) throw new Error('Model not loaded — download Gemma first');

    // RAG from the last user message
    const lastUserMsg = [...messages].reverse().find(m => m.role === 'user');
    const healthCtx = lastUserMsg ? parseHealthContext(lastUserMsg.content) : {};
    const researchEntries = lastUserMsg
      ? retrieveResearch(lastUserMsg.content, healthCtx, 2)
      : [];
    const ragContext = formatRAGContext(researchEntries);

    const fullSystem = ragContext
      ? `${LOCAL_CHAT_PROMPT}\n\n${ragContext}`
      : LOCAL_CHAT_PROMPT;

    // Only keep last 4 messages to fit in 2048 context
    const recentMessages = messages.length > 5
      ? messages.slice(-4)
      : messages.filter(m => m.role !== 'system');

    const prompt = buildGemmaPromptMultiTurn(fullSystem, recentMessages);

    const result = await this.context.completion(
      {prompt, n_predict: 256, temperature: 0.6, top_k: 40, top_p: 0.9, stop: ['<end_of_turn>', '<eos>', '<start_of_turn>']},
      () => {},
    );
    return stripThinkingTokens(result.text);
  }

  /** Generate structured meal JSON — RAG-augmented */
  async generateMealJSON(context: string): Promise<ReturnType<typeof parseMealJSON>> {
    if (!this.context) throw new Error('Model not loaded — download Gemma first');

    const trimmedContext = trimContextForLocal(context);

    // RAG: retrieve diet-relevant research
    const healthCtx = parseHealthContext(context);
    const researchEntries = retrieveResearch('diet food meal eat PCOS', healthCtx, 2);
    const ragContext = formatRAGContext(researchEntries);

    const fullSystem = ragContext
      ? `${LOCAL_MEAL_PROMPT}\n\n${ragContext}`
      : LOCAL_MEAL_PROMPT;

    const prompt = buildGemmaPrompt(fullSystem, trimmedContext);

    console.log('[LocalModelEngine] Starting meal JSON generation...');
    const result = await this.context.completion(
      {
        prompt,
        n_predict: 512,
        temperature: 0.3,
        top_k: 30,
        top_p: 0.85,
        stop: ['<end_of_turn>', '<eos>', '<start_of_turn>'],
      },
      () => {},
    );

    const cleaned = stripThinkingTokens(result.text);
    console.log('[LocalModelEngine] Meal JSON completed');
    return parseMealJSON(cleaned);
  }

  /** Generate structured goals JSON */
  async generateGoalsJSON(context: string): Promise<ReturnType<typeof parseGoalsJSON>> {
    if (!this.context) throw new Error('Model not loaded — download Gemma first');

    const trimmedContext = trimContextForLocal(context);
    const prompt = buildGemmaPrompt(LOCAL_GOALS_PROMPT, trimmedContext);

    console.log('[LocalModelEngine] Starting goals JSON generation...');
    const result = await this.context.completion(
      {
        prompt,
        n_predict: 256,
        temperature: 0.3,
        top_k: 30,
        top_p: 0.85,
        stop: ['<end_of_turn>', '<eos>', '<start_of_turn>'],
      },
      () => {},
    );

    const cleaned = stripThinkingTokens(result.text);
    console.log('[LocalModelEngine] Goals JSON completed');
    return parseGoalsJSON(cleaned);
  }
}
