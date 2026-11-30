/**
 * ChatbotScreen — full port of ChatbotViewController.swift.
 *
 * Features matched from iOS:
 *   - Welcome message on first load ("Hi! I'm Adira, your PCOS health coach…")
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
} from 'react-native';
import {SafeAreaView, useSafeAreaInsets} from 'react-native-safe-area-context';
import {Colors, Typography, Spacing} from '../../theme';
import {aiBrain} from '../../services/ai/AIBrain';
import {saveChatMessage, loadTodayMessages} from '../../models/stores/ChatMessageStore';
import {modelDownloadService, ModelDownloadService} from '../../services/ai/ModelDownloadService';
import {GEMMA_MODEL_CONFIG, type ModelStatus} from '../../services/ai/LocalModelEngine';

// ── Types ─────────────────────────────────────────────────────────────────
interface Message {
  id: string;
  text: string;
  sender: 'user' | 'ai';
  timestamp: number;
}

// ── Model Banner — mirrors iOS ChatbotViewController download UI ───────────
function ModelBanner({
  status,
  progress,
  onDownload,
  onUnload,
}: {
  status: ModelStatus;
  progress: number;
  onDownload: () => void;
  onUnload: () => void;
}) {
  if (status === 'ready') {
    return (
      <View style={mb.bar}>
        <View style={mb.dotOn} />
        <Text style={mb.label}>On-device · {GEMMA_MODEL_CONFIG.name}</Text>
        <TouchableOpacity onPress={onUnload} style={mb.action}>
          <Text style={mb.actionText}>Free RAM</Text>
        </TouchableOpacity>
      </View>
    );
  }
  if (status === 'downloading') {
    return (
      <View style={mb.bar}>
        <ActivityIndicator size="small" color={Colors.primary} style={{marginRight: 8}} />
        <Text style={mb.label}>Downloading Gemma… {progress}%</Text>
        <View style={mb.progressTrack}>
          <View style={[mb.progressFill, {width: `${progress}%`}]} />
        </View>
      </View>
    );
  }
  if (status === 'loading') {
    return (
      <View style={mb.bar}>
        <ActivityIndicator size="small" color={Colors.primary} style={{marginRight: 8}} />
        <Text style={mb.label}>Loading model into memory…</Text>
      </View>
    );
  }
  // not_downloaded / error
  return (
    <TouchableOpacity style={mb.bar} onPress={onDownload} activeOpacity={0.8}>
      <View style={mb.dotOff} />
      <Text style={mb.label}>Cloud mode · Tap to enable on-device AI</Text>
      <Text style={mb.download}>↓ {ModelDownloadService.formatBytes(GEMMA_MODEL_CONFIG.sizeBytes)}</Text>
    </TouchableOpacity>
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
        ) : (
          <Text style={[styles.bubbleText, isUser ? styles.bubbleTextUser : styles.bubbleTextAI]}>
            {message.text}
          </Text>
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

  // Model state
  const [modelStatus, setModelStatus] = useState<ModelStatus>('not_downloaded');
  const [downloadProgress, setDownloadProgress] = useState(0);

  // Check model status on mount and try to auto-load if already downloaded
  useEffect(() => {
    modelDownloadService.onStatusChange(setModelStatus);
    modelDownloadService.onProgress(p => setDownloadProgress(p.percent));
    modelDownloadService.getStatus().then(async s => {
      setModelStatus(s);
      if (s === 'ready') {
        if (aiBrain.activeEngine !== 'local') {
          setModelStatus('loading');
          await aiBrain.tryInitLocalModel();
        }
        setModelStatus(aiBrain.activeEngine === 'local' ? 'ready' : 'not_downloaded');
      }
    });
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
          setShowQuickPrompts(false);
        } else {
          // First open today — show welcome message (mirrors loadPersistedMessages in iOS)
          const welcome: Message = {
            id: 'welcome',
            text: WELCOME_TEXT,
            sender: 'ai',
            timestamp: Date.now(),
          };
          setMessages([welcome]);
          await saveChatMessage('assistant', WELCOME_TEXT);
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
      const {reply} = await aiBrain.chat(text, (token: string) => {
        // Called for each token as Gemma generates it
        accumulated += token;
        // Update the streaming bubble in-place
        setMessages(prev =>
          prev.map(m =>
            m.id === streamingId ? {...m, text: accumulated} : m,
          ),
        );
        scrollToBottom();
      });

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

      let displayError: string;
      if (errorDetail.includes('Model not loaded')) {
        displayError = 'Gemma is not loaded yet. Tap the banner at the top to download and load it.';
      } else {
        displayError = `Something went wrong: ${errorDetail}`;
      }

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
    Alert.alert('Clear Chat', 'Start a new conversation with AssistHer?', [
      {
        text: 'Clear',
        style: 'destructive',
        onPress: async () => {
          aiBrain.resetChat();
          const welcome: Message = {
            id: 'welcome-' + Date.now(),
            text: WELCOME_TEXT,
            sender: 'ai',
            timestamp: Date.now(),
          };
          setMessages([welcome]);
          setShowQuickPrompts(true);
          await saveChatMessage('assistant', WELCOME_TEXT).catch(() => {});
        },
      },
      {text: 'Cancel', style: 'cancel'},
    ]);
  }, []);

  const handleLongPress = useCallback((text: string) => {
    Clipboard.setString(text);
    // Subtle feedback — no Alert needed (matches iOS which just shows copy in context menu)
  }, []);

  const handleDownloadModel = useCallback(() => {
    Alert.alert(
      'Download On-Device AI',
      `Download ${GEMMA_MODEL_CONFIG.name} (~${ModelDownloadService.formatBytes(GEMMA_MODEL_CONFIG.sizeBytes)}) for private, offline AI? Requires Wi-Fi recommended.`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Download',
          onPress: async () => {
            try {
              setModelStatus('downloading');
              const path = await modelDownloadService.download();
              setModelStatus('loading');
              await aiBrain.loadLocalModel(path);
              setModelStatus('ready');
            } catch (e) {
              setModelStatus('not_downloaded');
              Alert.alert('Download Failed', 'Could not download the model. Please check your connection.');
            }
          },
        },
      ],
    );
  }, []);

  const handleUnloadModel = useCallback(() => {
    Alert.alert('Free RAM', 'Unload the on-device model and switch back to cloud AI?', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Unload',
        onPress: async () => {
          await aiBrain.unloadLocalModel();
          setModelStatus('not_downloaded');
        },
      },
    ]);
  }, []);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      {/* Nav bar */}
      <View style={styles.navBar}>
        <View>
          <Text style={styles.navTitle}>AssistHer</Text>
          <Text style={styles.navSubtitle}>
            {modelStatus === 'ready' ? 'PCOS Coach • On-device 🟢' : 'PCOS Coach • Online'}
          </Text>
        </View>
        <TouchableOpacity onPress={handleClearChat} style={styles.clearBtn}>
          <Text style={styles.clearBtnText}>↺</Text>
        </TouchableOpacity>
      </View>

      {/* Model status banner */}
      <ModelBanner
        status={modelStatus}
        progress={downloadProgress}
        onDownload={handleDownloadModel}
        onUnload={handleUnloadModel}
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}>

        {/* Message list */}
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={m => m.id}
          contentContainerStyle={[styles.listContent, {paddingBottom: insets.bottom + 80}]}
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
      </KeyboardAvoidingView>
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
  clearBtnText: {fontSize: 22, color: Colors.textSecondary},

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
  botAvatarText: {color: Colors.white, fontWeight: '700', fontSize: 13},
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
  sendBtnText: {color: Colors.white, fontSize: 20, fontWeight: '700', marginTop: -2},
});
