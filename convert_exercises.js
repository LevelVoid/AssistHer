const fs = require('fs');

const swiftCode = fs.readFileSync('/Users/pradeepbiswas/Projects/MITWPU_Group2_PCOS_App/PCOS_App/Workout/DataStore/ExerciseDataStore.swift', 'utf-8');

let tsCode = `export interface Exercise {
  name: string;
  muscleGroup: string;
  equipment: string;
  image: string;
  instructions: string;
  gifUrl: string;
  level: string;
  tempo: string;
  form: string[];
  variations: string[];
  commonMistakes: string[];
}

export const EXERCISES: Record<string, Exercise> = {
`;

// Extract Exercise blocks
const regex = /Exercise\([\s\S]*?\)/g;
const matches = swiftCode.match(regex);

if (matches) {
    matches.forEach(m => {
        try {
            const name = m.match(/name:\s*"([^"]+)"/)[1];
            const muscleGroup = m.match(/muscleGroup:\s*\.([^,]+)/)[1];
            const equipment = m.match(/equipment:\s*\.([^,]+)/)[1];
            const image = m.match(/image:\s*"([^"]+)"/)[1];
            const instructions = m.match(/instructions:\s*"([^"]+)"/)[1];
            const gifUrlMatch = m.match(/gifUrl:\s*"([^"]+)"/);
            const gifUrl = gifUrlMatch ? gifUrlMatch[1] : '';
            const level = m.match(/level:\s*"([^"]+)"/)[1];
            const tempo = m.match(/tempo:\s*"([^"]+)"/)[1];

            const formMatch = m.match(/form:\s*\[([\s\S]*?)\]/);
            const form = formMatch ? formMatch[1].split(',').map(s => s.trim().replace(/"/g, '')).filter(Boolean) : [];

            const varMatch = m.match(/variations:\s*\[([\s\S]*?)\]/);
            const variations = varMatch ? varMatch[1].split(',').map(s => s.trim().replace(/"/g, '')).filter(Boolean) : [];

            const misMatch = m.match(/commonMistakes:\s*\[([\s\S]*?)\]/);
            const commonMistakes = misMatch ? misMatch[1].split(',').map(s => s.trim().replace(/"/g, '')).filter(Boolean) : [];

            tsCode += `  "${name}": {
    name: "${name}",
    muscleGroup: "${muscleGroup}",
    equipment: "${equipment}",
    image: "${image}",
    instructions: "${instructions}",
    gifUrl: "${gifUrl}",
    level: "${level}",
    tempo: "${tempo}",
    form: ${JSON.stringify(form)},
    variations: ${JSON.stringify(variations)},
    commonMistakes: ${JSON.stringify(commonMistakes)}
  },
`;
        } catch(e) {}
    });
}

tsCode += `};

export function getExercise(name: string): Exercise | undefined {
  return EXERCISES[name];
}
`;

fs.writeFileSync('/Users/pradeepbiswas/Projects/Adira-android/src/models/stores/ExerciseDataStore.ts', tsCode);
console.log('Done converting ExerciseDataStore.');
