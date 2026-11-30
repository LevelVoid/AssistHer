/**
 * AuthWelcomeScreen — 1:1 iOS parity port of TempFirstScreenViewController (onboarding.png).
 *
 * - Pure white background
 * - Centered meditation illustration (home_img_sharp)
 * - "A Safe Space for PCOS / Learn, track and heal at your own pace"
 * - Pill-shaped outlined auth buttons:
 *     1. Continue with Email (Firebase Auth sign-in or auto-create account)
 *     2. Continue as Guest (Firebase Anonymous Auth)
 * - Caption + Terms & Privacy footer
 */

import React, {useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  TextInput,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Mail, UserRound} from 'lucide-react-native';
import {Colors, Spacing} from '../../theme';
import {ImageMap} from '../../assets/images/ImageMap';
import {firebasePlatform, type FirebaseAuthUser} from '../../services/firebase/FirebasePlatformService';

interface Props {
  onAuthenticated: (user: FirebaseAuthUser) => void;
}

export default function AuthWelcomeScreen({onAuthenticated}: Props) {
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleEmailAuth = async () => {
    if (!email.trim() || password.length < 6) {
      Alert.alert('Check Details', 'Please enter a valid email and a password of at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      const user = await firebasePlatform.signInOrCreateWithEmail(email.trim(), password);
      onAuthenticated(user);
    } catch (e: any) {
      Alert.alert(
        'Sign In Failed',
        e?.message || 'Please check your credentials and ensure Email/Password auth is enabled in Firebase Console.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGuestAuth = async () => {
    setLoading(true);
    try {
      const user = await firebasePlatform.signInAnonymously();
      onAuthenticated(user);
    } catch (e: any) {
      Alert.alert(
        'Guest Sign In Failed',
        e?.message || 'Enable Anonymous sign-in in Firebase Console → Authentication → Sign-in method.',
      );
    } finally {
      setLoading(false);
    }
  };

  const heroImg = ImageMap.home_img_sharp || ImageMap.home_img;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{flex: 1}}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.heroWrap}>
            {heroImg && (
              <Image source={heroImg} style={styles.heroImg} resizeMode="contain" />
            )}
            <Text style={styles.title}>A Safe Space for PCOS</Text>
            <Text style={styles.subtitle}>Learn, track and heal at your own pace</Text>
          </View>

          <View style={styles.actions}>
            {showEmailForm ? (
              <View style={styles.emailBox}>
                <TextInput
                  style={styles.input}
                  placeholder="Email address"
                  placeholderTextColor="#999"
                  autoCapitalize="none"
                  keyboardType="email-address"
                  value={email}
                  onChangeText={setEmail}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Password (min 6 chars)"
                  placeholderTextColor="#999"
                  secureTextEntry
                  value={password}
                  onChangeText={setPassword}
                />
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={handleEmailAuth}
                  disabled={loading}>
                  {loading ? (
                    <ActivityIndicator color={Colors.white} />
                  ) : (
                    <Text style={styles.primaryBtnText}>Continue</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.backLink}
                  onPress={() => setShowEmailForm(false)}
                  disabled={loading}>
                  <Text style={styles.backLinkText}>Back to sign-in options</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <TouchableOpacity
                  style={styles.pillBtn}
                  activeOpacity={0.8}
                  disabled={loading}
                  onPress={() => setShowEmailForm(true)}>
                  <Mail color="#1C1C1E" size={20} strokeWidth={2.2} />
                  <Text style={styles.pillBtnText}>Continue with Email</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.pillBtn}
                  activeOpacity={0.8}
                  disabled={loading}
                  onPress={handleGuestAuth}>
                  {loading ? (
                    <ActivityIndicator color="#1C1C1E" />
                  ) : (
                    <>
                      <UserRound color="#1C1C1E" size={20} strokeWidth={2.2} />
                      <Text style={styles.pillBtnText}>Continue as Guest</Text>
                    </>
                  )}
                </TouchableOpacity>
              </>
            )}

            <Text style={styles.autoCaption}>
              We&apos;ll sign you in or create your account automatically.
            </Text>

            <Text style={styles.legalText}>
              By continuing, you agree to AssistHer&apos;s Terms &amp; Conditions and Privacy Policy.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: Colors.white},
  content: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingTop: 36,
    paddingBottom: 24,
  },
  heroWrap: {
    alignItems: 'center',
    marginTop: 12,
  },
  heroImg: {
    width: '92%',
    height: 270,
    marginBottom: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: '#1C1C1E',
    textAlign: 'center',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 18,
    fontWeight: '400',
    color: '#2C2C2E',
    textAlign: 'center',
    lineHeight: 24,
  },
  actions: {
    marginTop: 32,
    gap: 14,
  },
  pillBtn: {
    height: 56,
    borderRadius: 28,
    borderWidth: 1.2,
    borderColor: '#D1D1D6',
    backgroundColor: Colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  pillBtnText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1C1C1E',
  },
  emailBox: {gap: 12},
  input: {
    height: 52,
    borderRadius: 16,
    borderWidth: 1.2,
    borderColor: '#D1D1D6',
    paddingHorizontal: 16,
    fontSize: 16,
    color: '#1C1C1E',
    backgroundColor: '#FAFAFC',
  },
  primaryBtn: {
    height: 54,
    borderRadius: 27,
    backgroundColor: '#FE7A96',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnText: {color: Colors.white, fontSize: 17, fontWeight: '700'},
  backLink: {alignItems: 'center', paddingVertical: 6},
  backLinkText: {fontSize: 15, color: '#FE7A96', fontWeight: '600'},
  autoCaption: {
    fontSize: 14,
    color: '#8E8E93',
    textAlign: 'center',
    marginTop: 4,
  },
  legalText: {
    fontSize: 13,
    color: '#6E6E73',
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 12,
  },
});
