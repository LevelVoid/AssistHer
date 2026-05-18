/**
 * IntentClassifier — pre-routes user messages BEFORE calling Gemma.
 *
 * The key insight: ~40% of chat messages don't need LLM inference at all.
 * Greetings, period date lookups, phase queries, and simple affirmations
 * can be answered instantly from health context data or pre-built templates.
 *
 * This eliminates Gemma call latency (40-80s) for those messages entirely.
 */

export type Intent =
  | 'GREETING'          // hi, hey, how are you, good morning
  | 'PERIOD_DATE'       // when is my next period, when will I get my period
  | 'PHASE_QUERY'       // what phase am I in, what cycle day
  | 'OVULATION_DATE'    // when will I ovulate
  | 'AFFIRMATION'       // yes, ok, thanks, sounds good
  | 'SYMPTOM_QUESTION'  // why do I have acne, what causes cramps
  | 'DIET_QUESTION'     // what should I eat, food suggestions
  | 'EXERCISE_QUESTION' // what workout, exercise for PCOS
  | 'COMPLEX'           // everything else — requires full Gemma inference

interface ClassifiedIntent {
  intent: Intent;
  confidence: number;
  entities: Record<string, string>;
}

// ── Pattern maps ─────────────────────────────────────────────────────────

const GREETING_PATTERNS = [
  /^(hi|hey|hello|hii|heyy|heyyy|hai)(\s|$)/i,
  /^(good\s*(morning|afternoon|evening|night))/i,
  /^(how are you|how r u|how's it going|what's up|sup)\??$/i,
  /^(thanks|thank you|thx|ty)(\s|!|$)/i,
  /^(okay|ok|sure|cool|great|nice|awesome)(\s|!|$)/i,
  /^(haha|lol|lmao|😊|😄)(\s|$)/i,
];

const PERIOD_PATTERNS = [
  /when\s*(is|will|am|can)\s*(i|my).*period/i,
  /next\s*period/i,
  /period\s*(date|coming|start)/i,
  /when\s*do\s*i\s*get\s*my\s*period/i,
  /period\s*prediction/i,
];

const PHASE_PATTERNS = [
  /what\s*phase\s*(am i in|is it)/i,
  /current\s*phase/i,
  /which\s*phase/i,
  /what\s*cycle\s*day/i,
  /cycle\s*day.*today/i,
  /am\s*i\s*(in|on)\s*(follicular|luteal|ovulation|menstrual)/i,
];

const OVULATION_PATTERNS = [
  /when\s*(will|do)\s*i\s*ovulat/i,
  /ovulation\s*(date|day|time)/i,
  /fertile\s*(window|period|days)/i,
];

const AFFIRMATION_PATTERNS = [
  /^(yes|no|yeah|nope|yep|nah|maybe)(\s|!|$)/i,
  /^(go ahead|tell me|continue|proceed)(\s|!|$)/i,
  /^(sounds good|that.s fine|perfect|good idea)(\s|!|$)/i,
];

const SYMPTOM_KEYWORDS = [
  'acne', 'hirsutism', 'hair loss', 'cramps', 'bloating', 'fatigue',
  'mood', 'anxiety', 'depression', 'weight', 'irregular', 'why',
  'symptom', 'cause', 'reason', 'pain', 'heavy', 'spotting',
];

const DIET_KEYWORDS = [
  'eat', 'food', 'diet', 'meal', 'breakfast', 'lunch', 'dinner',
  'snack', 'drink', 'nutrition', 'protein', 'fibre', 'carb',
  'what should i', 'suggest', 'recommend', 'avoid', 'good for',
];

const EXERCISE_KEYWORDS = [
  'workout', 'exercise', 'yoga', 'run', 'walk', 'gym', 'strength',
  'cardio', 'hiit', 'training', 'fitness', 'active', 'sport',
];

// ── Classifier ───────────────────────────────────────────────────────────

export function classifyIntent(message: string): ClassifiedIntent {
  const lower = message.toLowerCase().trim();
  const wordCount = lower.split(/\s+/).length;

  // Very short messages (1-2 words) are almost always greetings/affirmations
  if (wordCount <= 2) {
    if (GREETING_PATTERNS.some(p => p.test(lower))) {
      return {intent: 'GREETING', confidence: 0.95, entities: {}};
    }
    if (AFFIRMATION_PATTERNS.some(p => p.test(lower))) {
      return {intent: 'AFFIRMATION', confidence: 0.95, entities: {}};
    }
  }

  if (GREETING_PATTERNS.some(p => p.test(lower))) {
    return {intent: 'GREETING', confidence: 0.9, entities: {}};
  }
  if (AFFIRMATION_PATTERNS.some(p => p.test(lower))) {
    return {intent: 'AFFIRMATION', confidence: 0.9, entities: {}};
  }
  if (PERIOD_PATTERNS.some(p => p.test(lower))) {
    return {intent: 'PERIOD_DATE', confidence: 0.95, entities: {}};
  }
  if (OVULATION_PATTERNS.some(p => p.test(lower))) {
    return {intent: 'OVULATION_DATE', confidence: 0.95, entities: {}};
  }
  if (PHASE_PATTERNS.some(p => p.test(lower))) {
    return {intent: 'PHASE_QUERY', confidence: 0.95, entities: {}};
  }

  const symptomHits = SYMPTOM_KEYWORDS.filter(k => lower.includes(k)).length;
  const dietHits = DIET_KEYWORDS.filter(k => lower.includes(k)).length;
  const exerciseHits = EXERCISE_KEYWORDS.filter(k => lower.includes(k)).length;

  if (dietHits >= 2 && symptomHits < 2) {
    return {intent: 'DIET_QUESTION', confidence: 0.8, entities: {}};
  }
  if (exerciseHits >= 1 && symptomHits < 2) {
    return {intent: 'EXERCISE_QUESTION', confidence: 0.8, entities: {}};
  }
  if (symptomHits >= 1) {
    return {intent: 'SYMPTOM_QUESTION', confidence: 0.8, entities: {}};
  }
  if (dietHits >= 1) {
    return {intent: 'DIET_QUESTION', confidence: 0.7, entities: {}};
  }

  return {intent: 'COMPLEX', confidence: 0.6, entities: {}};
}

// ── Instant response builders ─────────────────────────────────────────────
// These return answers WITHOUT calling Gemma — 0ms latency.

const GREETING_RESPONSES = [
  "Hey! How are you doing today? Anything on your mind?",
  "Hi! Good to see you. How's your day going?",
  "Hey there! What's up? How can I help today?",
  "Hi! How are you feeling today?",
];

const AFFIRMATION_RESPONSES = [
  "Of course! Ask me anything.",
  "Sure, go ahead!",
  "Happy to help. What would you like to know?",
];

export function buildInstantResponse(
  intent: Intent,
  healthContext: string,
): string | null {
  switch (intent) {
    case 'GREETING': {
      return GREETING_RESPONSES[Math.floor(Math.random() * GREETING_RESPONSES.length)];
    }

    case 'AFFIRMATION': {
      return AFFIRMATION_RESPONSES[Math.floor(Math.random() * AFFIRMATION_RESPONSES.length)];
    }

    case 'PERIOD_DATE': {
      const match = healthContext.match(/Next period:\s*(.+)/i);
      if (match) {
        return `Your next period is predicted around ${match[1].trim()}. Track any spotting or flow changes in the log so the prediction stays accurate.`;
      }
      return null; // Fall through to Gemma if no data
    }

    case 'PHASE_QUERY': {
      const phaseMatch = healthContext.match(/Phase:\s*(\w+)/i);
      const dayMatch = healthContext.match(/Cycle day:\s*(\d+)/i);
      if (phaseMatch && dayMatch) {
        const phase = phaseMatch[1];
        const day = dayMatch[1];
        const phaseInfo: Record<string, string> = {
          follicular: 'your follicle-developing phase — energy is rising, great time for strength training and higher-protein meals.',
          ovulation: 'your ovulation phase — peak energy and mood. Best days for intense workouts and social activities.',
          luteal: 'your luteal phase — progesterone is high. Cravings are real, so keep protein and fibre high to manage them.',
          menstrual: 'your menstrual phase — iron-rich foods like palak, rajma, and ragi will help replenish what you lose.',
        };
        const info = phaseInfo[phase.toLowerCase()] || 'an important phase of your cycle.';
        return `You are on cycle day ${day}, in your ${phase} phase — ${info}`;
      }
      return null;
    }

    case 'OVULATION_DATE': {
      const nextPeriodMatch = healthContext.match(/Next period:\s*(.+)/i);
      if (nextPeriodMatch) {
        return `Ovulation typically happens about 14 days before your next period (predicted ${nextPeriodMatch[1].trim()}), so your fertile window is likely around ${computeOvulationHint(nextPeriodMatch[1].trim())}. Track any egg-white discharge or mild cramping as signs.`;
      }
      return null;
    }

    default:
      return null; // Not an instant-answer intent
  }
}

function computeOvulationHint(nextPeriodStr: string): string {
  try {
    const nextDate = new Date(nextPeriodStr);
    if (isNaN(nextDate.getTime())) return '14 days before your next period';
    const ovulation = new Date(nextDate.getTime() - 14 * 24 * 60 * 60 * 1000);
    return ovulation.toLocaleDateString('en-IN', {day: 'numeric', month: 'long'});
  } catch {
    return '14 days before your next period';
  }
}
