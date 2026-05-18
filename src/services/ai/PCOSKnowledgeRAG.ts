/**
 * PCOSKnowledgeRAG — lightweight keyword-based retrieval engine.
 *
 * Uses the structured PCOSResearch.json (triggers, topic, phenotypes, phase)
 * to retrieve the most relevant research chunks for a user query + health context.
 *
 * This is MUCH faster than embedding-based RAG because:
 *   1. No embedding model needed (saves ~500MB RAM)
 *   2. Retrieval is O(n) string matching — instant on any device
 *   3. The research file is already structured with triggers/keywords
 *
 * The retrieved chunks are injected into the prompt so Gemma can give
 * grounded, evidence-based answers without hallucinating.
 */

import PCOSResearch from './PCOSResearch.json';

interface ResearchEntry {
  id: string;
  topic: string;
  source: string;
  content: string;
  action: string;
  triggers: string[];
  phenotypes: string[];
  phase: string[];
  priority: number;
}

const entries: ResearchEntry[] = PCOSResearch as ResearchEntry[];

// ── Keyword extraction ───────────────────────────────────────────────────
const STOP_WORDS = new Set([
  'i', 'me', 'my', 'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'shall', 'should',
  'can', 'could', 'may', 'might', 'must', 'a', 'an', 'the', 'and', 'but', 'or',
  'for', 'nor', 'not', 'so', 'yet', 'to', 'of', 'in', 'on', 'at', 'by', 'with',
  'from', 'up', 'about', 'into', 'through', 'during', 'before', 'after', 'above',
  'below', 'between', 'out', 'off', 'over', 'under', 'again', 'further', 'then',
  'once', 'here', 'there', 'when', 'where', 'why', 'how', 'all', 'both', 'each',
  'few', 'more', 'most', 'other', 'some', 'such', 'no', 'only', 'own', 'same',
  'than', 'too', 'very', 's', 't', 'just', 'don', 'now', 'what', 'which', 'who',
  'whom', 'this', 'that', 'these', 'those', 'it', 'its', 'he', 'she', 'they',
  'we', 'you', 'your', 'his', 'her', 'their', 'our',
]);

function extractKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2 && !STOP_WORDS.has(w));
}

// ── Symptom → trigger mapping ────────────────────────────────────────────
const SYMPTOM_TRIGGER_MAP: Record<string, string[]> = {
  acne: ['acne', 'proInflammatory', 'androgenBoosting'],
  hirsutism: ['hirsutism', 'androgenBoosting', 'androgenLowering'],
  'hair loss': ['hairLoss', 'androgenBoosting'],
  fatigue: ['fatigue', 'lowFibre', 'insulinSpiking'],
  bloating: ['bloating', 'gasForming', 'gutFriendly'],
  cramps: ['cramps', 'proInflammatory'],
  'mood swings': ['moodSwings', 'anxiety'],
  anxiety: ['anxiety', 'moodSwings', 'depressed'],
  depression: ['depressed', 'moodSwings', 'anxiety'],
  depressed: ['depressed', 'moodSwings'],
  constipation: ['constipated', 'lowFibre'],
  diarrhea: ['diarrhea', 'gutFriendly'],
  gas: ['gas', 'gasForming', 'bloating'],
  darkening: ['skinDarkening', 'insulinSpiking'],
  weight: ['highCalorie', 'highCarb', 'insulinSpiking'],
  insulin: ['insulinSpiking', 'insulinBalancing', 'highGlycemic'],
  period: ['insulinBalancing', 'pcosFriendly'],
  cycle: ['insulinBalancing', 'pcosFriendly'],
  diet: ['highGlycemic', 'lowFibre', 'lowProtein'],
  food: ['highGlycemic', 'lowFibre', 'lowProtein'],
  eat: ['highGlycemic', 'pcosFriendly', 'lowGlycemic'],
  protein: ['lowProtein', 'highProtein'],
  fibre: ['lowFibre', 'gutFriendly'],
  fiber: ['lowFibre', 'gutFriendly'],
  sugar: ['sugary', 'highGlycemic', 'insulinSpiking'],
  exercise: ['strength', 'cardio', 'yoga'],
  workout: ['strength', 'cardio', 'yoga'],
  sleep: ['fatigue', 'disturbed'],
  stress: ['anxiety', 'moodSwings'],
  fertility: ['pcosFriendly', 'insulinBalancing'],
  pregnant: ['pcosFriendly', 'insulinBalancing'],
  ovulation: ['pcosFriendly', 'insulinBalancing'],
  gut: ['gutFriendly', 'bloating', 'constipated'],
  inflammation: ['proInflammatory', 'antiInflammatory'],
  omega: ['healthyFats', 'proInflammatory'],
  flaxseed: ['androgenLowering', 'healthyFats'],
  alsi: ['androgenLowering', 'healthyFats'],
  turmeric: ['antiInflammatory', 'proInflammatory'],
  haldi: ['antiInflammatory', 'proInflammatory'],
  spearmint: ['hirsutism', 'acne', 'androgenBoosting'],
  pudina: ['hirsutism', 'acne', 'androgenBoosting'],
  inositol: ['insulinSpiking', 'insulinBalancing', 'pcosFriendly'],
  vitamin: ['fatigue', 'hirsutism', 'acne'],
  zinc: ['acne', 'hirsutism', 'insulinSpiking'],
  calcium: ['insulinSpiking', 'fatigue'],
};

// ── Retrieval ────────────────────────────────────────────────────────────

interface RetrievalContext {
  phenotype?: string;   // 'typeA' | 'typeB' | 'typeC' | 'typeD'
  phase?: string;       // 'follicular' | 'ovulation' | 'luteal' | 'menstrual'
  symptoms?: string[];  // current symptoms from health context
}

/**
 * Retrieve the top-k most relevant research entries for a query.
 * Uses keyword + trigger matching — no embedding model needed.
 */
export function retrieveResearch(
  query: string,
  ctx?: RetrievalContext,
  topK: number = 3,
): ResearchEntry[] {
  const queryKeywords = extractKeywords(query);

  // Expand keywords to triggers
  const triggerSet = new Set<string>();
  for (const kw of queryKeywords) {
    const mapped = SYMPTOM_TRIGGER_MAP[kw];
    if (mapped) mapped.forEach(t => triggerSet.add(t));
  }

  // Also add triggers from current symptoms
  if (ctx?.symptoms) {
    for (const s of ctx.symptoms) {
      const mapped = SYMPTOM_TRIGGER_MAP[s.toLowerCase()];
      if (mapped) mapped.forEach(t => triggerSet.add(t));
    }
  }

  // Score each entry
  const scored = entries.map(entry => {
    let score = 0;

    // Trigger match (strongest signal — structured data)
    const triggerHits = entry.triggers.filter(t => triggerSet.has(t)).length;
    score += triggerHits * 10;

    // Topic keyword overlap
    const topicWords = extractKeywords(entry.topic);
    const topicHits = queryKeywords.filter(k => topicWords.includes(k)).length;
    score += topicHits * 5;

    // Content keyword overlap (weaker signal)
    const contentLower = entry.content.toLowerCase();
    const contentHits = queryKeywords.filter(k => contentLower.includes(k)).length;
    score += contentHits * 2;

    // Phenotype bonus
    if (ctx?.phenotype && entry.phenotypes.includes(ctx.phenotype)) {
      score += 3;
    }

    // Phase bonus
    if (ctx?.phase && (entry.phase.includes(ctx.phase) || entry.phase.includes('any'))) {
      score += 2;
    }

    // Priority bonus (lower priority number = more important)
    score += (4 - entry.priority) * 1;

    return {entry, score};
  });

  // Sort by score descending, return top-k
  return scored
    .filter(s => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map(s => s.entry);
}

/**
 * Format retrieved entries as a compact prompt injection.
 * This goes BEFORE the user's question so Gemma can reference it.
 */
export function formatRAGContext(entries: ResearchEntry[]): string {
  if (entries.length === 0) return '';

  const chunks = entries.map((e, i) =>
    `[${i + 1}] ${e.content}\nAction: ${e.action}\n(Source: ${e.source})`
  );

  return `[PCOS RESEARCH — use these facts to ground your answer:]
${chunks.join('\n\n')}
[END RESEARCH]`;
}

/**
 * Extract phenotype and phase from health context string.
 */
export function parseHealthContext(context: string): RetrievalContext {
  const ctx: RetrievalContext = {};

  const phenoMatch = context.match(/PCOS type:\s*(Type\s*[ABCD])/i);
  if (phenoMatch) {
    const letter = phenoMatch[1].replace(/\s/g, '').slice(-1).toUpperCase();
    ctx.phenotype = `type${letter}`;
  }

  const phaseMatch = context.match(/Phase:\s*(\w+)/i);
  if (phaseMatch) {
    ctx.phase = phaseMatch[1].toLowerCase();
  }

  const sympMatch = context.match(/Symptoms today:\s*(.+)/i);
  if (sympMatch) {
    ctx.symptoms = sympMatch[1].split(/[,;]/).map(s => s.trim().toLowerCase()).filter(Boolean);
  }

  return ctx;
}
