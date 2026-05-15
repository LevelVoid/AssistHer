/**
 * ChatMessageStore — replaces CDChatMessage CoreData operations in
 * ChatbotViewController.swift.
 *
 * Persists the full chat history so users can scroll back.
 * Keeps a rolling window of the last 50 messages to avoid unbounded growth.
 */

import {Q} from '@nozbe/watermelondb';
import {database} from '../database';
import {ChatMessage} from '../index';

const messages = database.collections.get<ChatMessage>('chat_messages');

const MAX_HISTORY = 50;

export type MessageRole = 'user' | 'assistant' | 'system';

/**
 * Save a new chat message.
 * engineUsed tracks whether the response came from local Gemma or cloud Groq —
 * useful for debugging and UX ("Answered by on-device AI").
 */
export async function saveMessage(
  role: MessageRole,
  content: string,
  engineUsed?: 'local' | 'cloud',
  isError = false,
): Promise<ChatMessage> {
  const msg = await database.write(async () => {
    return await messages.create(record => {
      record.role = role;
      record.content = content;
      record.sentAt = new Date();
      record.isError = isError;
      record.engineUsed = engineUsed ?? null;
    });
  });

  // Prune old messages to keep storage bounded
  await pruneOldMessages();
  return msg;
}

/** Get all chat messages ordered by time */
export async function getAllMessages(): Promise<ChatMessage[]> {
  return await messages
    .query(Q.sortBy('sent_at', Q.asc))
    .fetch();
}

/** Get last N messages for building AI context window */
export async function getRecentMessages(n = 10): Promise<ChatMessage[]> {
  const all = await getAllMessages();
  return all.slice(-n);
}

/** Clear entire chat history (like the "Clear Chat" button in iOS app) */
export async function clearChatHistory(): Promise<void> {
  const all = await messages.query().fetch();
  await database.write(async () => {
    for (const msg of all) {
      await msg.destroyPermanently();
    }
  });
}

/** Keep only the most recent MAX_HISTORY messages */
async function pruneOldMessages(): Promise<void> {
  const all = await getAllMessages();
  if (all.length <= MAX_HISTORY) return;

  const toDelete = all.slice(0, all.length - MAX_HISTORY);
  await database.write(async () => {
    for (const msg of toDelete) {
      await msg.destroyPermanently();
    }
  });
}

// ── ChatbotScreen convenience aliases ────────────────────────────────────
// Mirrors ChatPersistenceManager.shared.saveMessage / loadTodaysMessages.

/** Save a message — alias used by ChatbotScreen */
export const saveChatMessage = saveMessage;

/** Load today's messages (all messages for now — could be date-filtered later) */
export async function loadTodayMessages(): Promise<ChatMessage[]> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const allMsgs = await getAllMessages();
  // Filter to today's messages only (mirrors loadTodaysMessages in iOS)
  return allMsgs.filter(m => new Date(m.sentAt).getTime() >= today.getTime());
}
