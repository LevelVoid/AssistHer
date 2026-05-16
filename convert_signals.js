const fs = require('fs');

const swift = fs.readFileSync(
  '/Users/pradeepbiswas/Projects/MITWPU_Group2_PCOS_App/PCOS_App/Home/DataStore/SignalDataStore.swift',
  'utf-8'
);

// Extract all PCOSSignal(...) blocks
const signalRegex = /let\s+(\w+)\s*=\s*PCOSSignal\(([\s\S]*?)\n\)/g;

function extractStringValue(block, key) {
  const re = new RegExp(key + ':\\s*"([^"]*)"');
  const m = block.match(re);
  return m ? m[1] : '';
}

function extractStringArray(block, key) {
  const re = new RegExp(key + ':\\s*\\[([\\s\\S]*?)\\]');
  const m = block.match(re);
  if (!m) return [];
  return [...m[1].matchAll(/"([^"]+)"/g)].map(x => x[1]);
}

function extractSupportActions(block) {
  const actions = [];
  const actionRegex = /SupportAction\(\s*category:\s*\.(\w+),\s*text:\s*"([^"]+)"\s*\)/g;
  let am;
  while ((am = actionRegex.exec(block)) !== null) {
    const cat = am[1];
    const mapped =
      cat === 'dietNutrition' ? 'diet' :
      cat === 'physicalCare' ? 'exercise' :
      'lifestyle';
    actions.push({ category: mapped, text: am[2] });
  }
  return actions;
}

const signals = [];
let m;
while ((m = signalRegex.exec(swift)) !== null) {
  const varName = m[1];
  const body = m[2];

  signals.push({
    varName,
    symptomName: extractStringValue(body, 'symptomName'),
    signalTitle: extractStringValue(body, 'signalTitle'),
    illustration: extractStringValue(body, 'signalIllustration'),
    infoHeading: extractStringValue(body, 'infoHeading'),
    scientificReasons: extractStringArray(body, 'scientificReasons'),
    appearanceHeading: extractStringValue(body, 'appearanceHeading'),
    appearanceDescriptions: extractStringArray(body, 'appearanceDescriptions'),
    doctorDisclaimer: extractStringValue(body, 'doctorDisclaimer'),
    supportHeading: extractStringValue(body, 'supportHeading'),
    supportActions: extractSupportActions(body),
  });
}

let ts = `// Auto-generated from SignalDataStore.swift
// Do not edit manually — regenerate from convert_signals.js

export type SupportCategory = 'diet' | 'exercise' | 'lifestyle';

export interface SupportAction {
  category: SupportCategory;
  text: string;
}

export interface PCOSSignal {
  symptomName: string;
  signalTitle: string;
  illustration: string;  // matches key in ImageMap
  infoHeading: string;
  scientificReasons: string[];
  appearanceHeading: string;
  appearanceDescriptions: string[];
  doctorDisclaimer: string;
  supportHeading: string;
  supportActions: SupportAction[];
}

`;

signals.forEach(s => {
  ts += `export const ${s.varName}: PCOSSignal = ${JSON.stringify(s, null, 2)};\n\n`;
});

ts += `export const ALL_SIGNALS: PCOSSignal[] = [\n`;
signals.forEach(s => { ts += `  ${s.varName},\n`; });
ts += `];\n`;

ts += `
export function getSignal(symptomName: string): PCOSSignal | undefined {
  return ALL_SIGNALS.find(s => s.symptomName.toLowerCase() === symptomName.toLowerCase());
}
`;

fs.writeFileSync(
  '/Users/pradeepbiswas/Projects/Adira-android/src/models/stores/SignalDataStore.ts',
  ts
);

console.log(`Converted ${signals.length} PCOSSignal entries.`);
