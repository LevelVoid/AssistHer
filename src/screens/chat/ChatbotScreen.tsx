/**
 * ChatbotScreen — full port of ChatbotViewController.swift.
 *
 * Features matched from iOS:
 *   - Welcome message on first load ("Hi! I'm AssistHer, your PCOS health coach…")
 *   - Quick prompt suggestions on empty state
 *   - User/AI bubble layout (right-aligned pink / left-aligned white)
 *   - Animated typing indicator (3-dot bounce)
 *   - keyboard-hugging input bar (inputAccessoryView equivalent via KeyboardAvoidingView)
 *   - Clear chat → AIBrain.resetChat() + history wipe
 *   - Long-press to copy message text
 *   - Context auto-built by AIBrain.chat() → SharedContextEngine.buildContext()
 *   - Today's messages persisted in WatermelonDB via ChatMessageStore
 */

import React, {useEffect, useRef, useState, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Clipboard,
  Pressable,
  Animated,
  Easing,
  Keyboard,
} from 'react-native';
import {SafeAreaView, useSafeAreaInsets} from 'react-native-safe-area-context';
import {Colors, Typography, Spacing} from '../../theme';
import {aiBrain, type InferenceSource} from '../../services/ai/AIBrain';
import {saveChatMessage, loadTodayMessages, clearChatHistory} from '../../models/stores/ChatMessageStore';

// ── Types ─────────────────────────────────────────────────────────────────
interface Message {
  id: string;
  text: string;
  sender: 'user' | 'ai';
  timestamp: number;
}

// ── Hybrid Inference Status Banner ─────────────────────────────────────────
function HybridStatusBanner({source}: {source: InferenceSource}) {
  const label =
    source === 'on_device'
      ? 'On-device · Gemini Nano (Firebase AI Logic)'
      : source === 'in_cloud'
      ? 'Cloud fallback · Gemini 3.5 Flash (Firebase AI Logic)'
      : source === 'fast_path'
      ? 'Instant · On-device fast-path'
      : 'Hybrid AI · On-device preferred, cloud fallback';

  return (
    <View style={mb.bar}>
      <View style={source === 'in_cloud' ? mb.dotOff : mb.dotOn} />
      <Text style={mb.label}>{label}</Text>
    </View>
  );
}

const mb = StyleSheet.create({
  bar: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.lg,
    paddingVertical: 8, backgroundColor: Colors.cardBackground,
    borderBottomWidth: 1, borderBottomColor: Colors.divider, gap: 8,
  },
  dotOn: {width: 8, height: 8, borderRadius: 4, backgroundColor: '#4CAF50'},
  dotOff: {width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.textTertiary},
  label: {...Typography.caption1, color: Colors.textSecondary, flex: 1},
  action: {paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: Colors.primaryLight},
  actionText: {...Typography.caption1, color: Colors.primary, fontWeight: '700'},
  download: {...Typography.caption1, color: Colors.primary, fontWeight: '600'},
  progressTrack: {height: 3, flex: 1, backgroundColor: Colors.divider, borderRadius: 2, overflow: 'hidden'},
  progressFill: {height: 3, backgroundColor: Colors.primary, borderRadius: 2},
});

// ── Quick prompts ─────────────────────────────────────────────────────────
const QUICK_PROMPTS = [
  'What should I eat today?',
  'Why do I have cramps?',
  'Help me understand my cycle',
  "I'm craving sugar badly",
];

const WELCOME_TEXT =
  "Hi! I'm AssistHer, your PCOS health coach.\n\nI can help with meal ideas, understanding your symptoms, cycle questions, or anything PCOS-related.\n\nWhat's on your mind today?";

// ── Typing Dots (3-dot bounce) ─────────────────────────────────────────────
// Rendered INSIDE ChatBubble when text === '' (waiting for first token).
// Disappears automatically once the first streaming token arrives.
function TypingDots() {
  const dots = [useRef(new Animated.Value(0)).current,
                useRef(new Animated.Value(0)).current,
                useRef(new Animated.Value(0)).current];

  useEffect(() => {
    const animations = dots.map((dot, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 150),
          Animated.timing(dot, {toValue: -6, duration: 300, easing: Easing.ease, useNativeDriver: true}),
          Animated.timing(dot, {toValue: 0, duration: 300, easing: Easing.ease, useNativeDriver: true}),
          Animated.delay(600),
        ]),
      ),
    );
    Animated.parallel(animations).start();
    return () => animations.forEach(a => a.stop());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={styles.typingDots}>
      {dots.map((dot, i) => (
        <Animated.View
          key={i}
          style={[styles.typingDot, {transform: [{translateY: dot}]}]}
        />
      ))}
    </View>
  );
}


// ── Inline Markdown Renderer (**bold**, headings, bullets) ─────────────────
function FormattedMessageText({
  text,
  baseStyle,
}: {
  text: string;
  baseStyle: any;
}) {
  // Clean markdown heading markers and normalize bullet lines
  const normalized = text
    .replace(/^#{1,4}\s+/gm, '')
    .replace(/^\*\s+/gm, '• ')
    .replace(/^-\s+/gm, '• ');

  // Split by **bold** segments
  const parts = normalized.split(/(\*\*[^*]+\*\*)/g);

  return (
    <Text style={baseStyle}>
      {parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          return (
            <Text key={idx} style={{fontWeight: '700'}}>
              {part.slice(2, -2)}
            </Text>
          );
        }
        // Strip any stray single * italic markers
        return part.replace(/\*([^*]+)\*/g, '$1');
      })}
    </Text>
  );
}

// ── Chat Bubble ───────────────────────────────────────────────────────────
function ChatBubble({message, onLongPress}: {message: Message; onLongPress: () => void}) {
  const isUser = message.sender === 'user';
  const isWaiting = !isUser && message.text === '';

  return (
    <Pressable
      onLongPress={onLongPress}
      style={[styles.bubbleRow, isUser ? styles.bubbleRowUser : styles.bubbleRowAI]}>
      {!isUser && (
        <View style={styles.botAvatar}>
          <Text style={styles.botAvatarText}>A</Text>
        </View>
      )}
      <View style={[styles.bubble, isUser ? styles.bubbleUser : styles.bubbleAI]}>
        {isWaiting ? (
          // Show 3-dot animation inside bubble while waiting for first token
          <TypingDots />
        ) : isUser ? (
          <Text style={[styles.bubbleText, styles.bubbleTextUser]}>
            {message.text}
          </Text>
        ) : (
          <FormattedMessageText
            text={message.text}
            baseStyle={[styles.bubbleText, styles.bubbleTextAI]}
          />
        )}
      </View>
    </Pressable>
  );
}

// ── Input Bar ────────────────────────────────────────────────────────────
function InputBar({
  onSend,
  disabled,
}: {
  onSend: (text: string) => void;
  disabled: boolean;
}) {
  const [text, setText] = useState('');
  const canSend = text.trim().length > 0 && !disabled;

  const handleSend = () => {
    if (!canSend) return;
    const trimmed = text.trim();
    setText('');
    onSend(trimmed);
  };

  return (
    <View style={styles.inputBar}>
      <TextInput
        style={styles.inputField}
        placeholder="Ask AssistHer anything…"
        placeholderTextColor={Colors.textTertiary}
        value={text}
        onChangeText={setText}
        multiline
        maxLength={1000}
        returnKeyType="default"
        onSubmitEditing={handleSend}
        editable={!disabled}
      />
      <TouchableOpacity
        style={[styles.sendBtn, !canSend && styles.sendBtnDisabled]}
        onPress={handleSend}
        disabled={!canSend}>
        <Text style={styles.sendBtnText}>↑</Text>
      </TouchableOpacity>
    </View>
  );
}

// ── Main Screen ───────────────────────────────────────────────────────────
export default function ChatbotScreen() {
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList>(null);

  const [messages, setMessages] = useState<Message[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const isSendingRef = useRef(false);
  const [showQuickPrompts, setShowQuickPrompts] = useState(true);

  // Hybrid inference source state
  const [inferenceSource, setInferenceSource] = useState<InferenceSource>('hybrid');
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, e => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Load persisted today's messages from WatermelonDB on mount
  useEffect(() => {
    (async () => {
      try {
        const saved = await loadTodayMessages();
        if (saved.length > 0) {
          const mapped: Message[] = saved.map((m: any) => ({
            id: m.id,
            text: m.content,
            sender: m.role === 'user' ? 'user' : 'ai',
            timestamp: m.createdAt ?? Date.now(),
          }));
          setMessages(mapped);
          const hasUserMsg = saved.some((m: any) => m.role === 'user');
          setShowQuickPrompts(!hasUserMsg);
        } else {
          // Empty state — show welcome message + quick prompts without polluting DB
          const welcome: Message = {
            id: 'welcome',
            text: WELCOME_TEXT,
            sender: 'ai',
            timestamp: Date.now(),
          };
          setMessages([welcome]);
          setShowQuickPrompts(true);
        }
      } catch {
        // Graceful degradation — show welcome even if DB fails
        setMessages([{
          id: 'welcome',
          text: WELCOME_TEXT,
          sender: 'ai',
          timestamp: Date.now(),
        }]);
      }
    })();
  }, []);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => listRef.current?.scrollToEnd({animated: true}), 100);
  }, []);

  const sendMessage = useCallback(async (text: string) => {
    if (isSendingRef.current) return;
    isSendingRef.current = true;
    
    setShowQuickPrompts(false);

    // Add user message
    const userMsg: Message = {
      id: Date.now().toString(),
      text,
      sender: 'user',
      timestamp: Date.now(),
    };
    setMessages(prev => [...prev, userMsg]);
    scrollToBottom();
    saveChatMessage('user', text).catch(() => {});

    // Create a streaming AI bubble with empty text — it will fill in live
    const streamingId = (Date.now() + 1).toString();
    const streamingMsg: Message = {
      id: streamingId,
      text: '',
      sender: 'ai',
      timestamp: Date.now(),
    };

    setIsTyping(true);
    // Add the empty streaming bubble immediately
    setMessages(prev => [...prev, streamingMsg]);
    scrollToBottom();

    // Accumulate streamed text in a ref so closure has access
    let accumulated = '';

    try {
      const {reply, source} = await aiBrain.chat(text, (token: string) => {
        // Called for each streamed token from Firebase AI Logic hybrid inference
        accumulated += token;
        setMessages(prev =>
          prev.map(m =>
            m.id === streamingId ? {...m, text: accumulated} : m,
          ),
        );
        scrollToBottom();
      });

      setInferenceSource(source);
      // Finalise: replace streaming bubble with cleaned full reply
      setIsTyping(false);
      isSendingRef.current = false;
      setMessages(prev =>
        prev.map(m =>
          m.id === streamingId ? {...m, text: reply || accumulated} : m,
        ),
      );
      saveChatMessage('assistant', reply || accumulated).catch(() => {});
      scrollToBottom();

    } catch (err: any) {
      setIsTyping(false);
      isSendingRef.current = false;
      const errorDetail = err?.message || 'Unknown error';
      console.error('[ChatbotScreen] AI error:', errorDetail, err);

      const displayError = `Something went wrong: ${errorDetail}`;

      // Replace streaming bubble with error
      setMessages(prev =>
        prev.map(m =>
          m.id === streamingId ? {...m, text: displayError} : m,
        ),
      );
      scrollToBottom();
    }
  }, [scrollToBottom]);


  const handleClearChat = useCallback(() => {
    Alert.alert(
      'Clear Chat History?',
      'This will permanently delete your past messages from this device and start a fresh chat with AssistHer. Your health logs won’t be affected.',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete & Start Fresh',
          style: 'destructive',
          onPress: async () => {
            await clearChatHistory().catch(() => {});
            aiBrain.resetChat();
            const welcome: Message = {
              id: 'welcome-' + Date.now(),
              text: WELCOME_TEXT,
              sender: 'ai',
              timestamp: Date.now(),
            };
            setMessages([welcome]);
            setShowQuickPrompts(true);
          },
        },
      ],
    );
  }, []);

  const handleLongPress = useCallback((text: string) => {
    Clipboard.setString(text);
    // Subtle feedback — no Alert needed (matches iOS which just shows copy in context menu)
  }, []);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      {/* Nav bar */}
      <View style={styles.navBar}>
        <View>
          <Text style={styles.navTitle}>AssistHer</Text>
          <Text style={styles.navSubtitle}>
            {inferenceSource === 'on_device'
              ? 'PCOS Coach • On-device'
              : inferenceSource === 'in_cloud'
              ? 'PCOS Coach • Cloud'
              : 'PCOS Coach • Hybrid AI'}
          </Text>
        </View>
        <TouchableOpacity onPress={handleClearChat} style={styles.clearBtn}>
          <Text style={styles.clearBtnText}>↺</Text>
        </TouchableOpacity>
      </View>

      {/* Hybrid AI status banner */}
      <HybridStatusBanner source={inferenceSource} />

      <View
        style={[
          styles.flex,
          {paddingBottom: keyboardHeight > 0 ? keyboardHeight : Math.max(insets.bottom, 12)},
        ]}>

        {/* Message list */}
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={m => m.id}
          contentContainerStyle={[styles.listContent, {paddingBottom: 24}]}
          showsVerticalScrollIndicator={false}
          renderItem={({item}) => (
            <ChatBubble
              message={item}
              onLongPress={() => handleLongPress(item.text)}
            />
          )}
          ListFooterComponent={null}
        />

        {/* Quick prompts — shown on first open (empty state) */}
        {showQuickPrompts && messages.length <= 1 && !isTyping && (
          <View style={styles.quickPrompts}>
            {QUICK_PROMPTS.map(p => (
              <TouchableOpacity
                key={p}
                style={styles.quickPromptChip}
                onPress={() => sendMessage(p)}>
                <Text style={styles.quickPromptText}>{p}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Input bar */}
        <InputBar onSend={sendMessage} disabled={isTyping} />
      </View>
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: Colors.primaryLight},
  flex: {flex: 1},

  // Nav
  navBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
    backgroundColor: Colors.primaryLight,
  },
  navTitle: {...Typography.title3, color: Colors.textPrimary},
  navSubtitle: {...Typography.caption1, color: Colors.primary, marginTop: 2},
  clearBtn: {padding: Spacing.sm},
  clearBtnText: {fontSize: 24, color: Colors.textSecondary},

  // List
  listContent: {paddingHorizontal: Spacing.lg, paddingTop: Spacing.md},

  // Bubbles
  bubbleRow: {flexDirection: 'row', alignItems: 'flex-end', marginBottom: Spacing.sm},
  bubbleRowUser: {justifyContent: 'flex-end'},
  bubbleRowAI: {justifyContent: 'flex-start'},
  botAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
    marginBottom: 2,
  },
  botAvatarText: {color: Colors.white, fontWeight: '700', fontSize: 15},
  bubble: {
    maxWidth: '75%',
    borderRadius: 18,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  bubbleUser: {
    backgroundColor: Colors.primary,
    borderBottomRightRadius: 4,
  },
  bubbleAI: {
    backgroundColor: Colors.cardBackground,
    borderBottomLeftRadius: 4,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1,
  },
  bubbleText: {...Typography.body},
  bubbleTextUser: {color: Colors.white},
  bubbleTextAI: {color: Colors.textPrimary, lineHeight: 22},

  // Typing indicator
  typingDots: {flexDirection: 'row', alignItems: 'center', gap: 4, padding: Spacing.sm},
  typingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.textTertiary,
  },

  // Quick prompts
  quickPrompts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    gap: 8,
  },
  quickPromptChip: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 20,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderWidth: 1.5,
    borderColor: Colors.primaryBorder,
  },
  quickPromptText: {...Typography.caption1, color: Colors.primaryDark, fontWeight: '500'},

  // Input bar
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.primaryLight,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
    gap: 8,
  },
  inputField: {
    flex: 1,
    backgroundColor: Colors.cardBackground,
    borderRadius: 22,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Platform.OS === 'ios' ? Spacing.md : Spacing.sm,
    ...Typography.body,
    color: Colors.textPrimary,
    maxHeight: 120,
    borderWidth: 1.5,
    borderColor: Colors.divider,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {opacity: 0.4},
  sendBtnText: {color: Colors.white, fontSize: 22, fontWeight: '700', marginTop: -2},
});
