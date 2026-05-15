/**
 * Environment configuration — git-ignored.
 * Mirrors Secrets.xcconfig in the iOS project.
 *
 * HOW TO SET UP:
 * 1. Copy this file: cp src/config/env.example.ts src/config/env.ts
 * 2. Replace YOUR_GROQ_API_KEY with your actual key from console.groq.com
 * 3. Never commit env.ts — it's in .gitignore
 *
 * The app reads GROQ_API_KEY in App.tsx and passes it to AIBrain.
 * AIBrain uses it as the Authorization header for Groq API calls.
 */
export const GROQ_API_KEY = 'YOUR_GROQ_API_KEY';
