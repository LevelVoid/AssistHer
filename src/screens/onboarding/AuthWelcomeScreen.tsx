/**
 * AuthWelcomeScreen — 1:1 iOS parity port of TempFirstScreenViewController (onboarding.png).
 *
 * - Pure white background
 * - Centered meditation illustration (home_img_sharp)
 * - "A Safe Space for PCOS / Learn, track and heal at your own pace"
 * - Pill-shaped outlined auth buttons:
 *     1. Continue with Google (Native Android Credential Manager + Firebase Auth)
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
  ActivityIndicator,
  Alert,
  ScrollView,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Svg, {Path} from 'react-native-svg';
import {UserRound} from 'lucide-react-native';
import {Colors, Spacing} from '../../theme';
import {ImageMap} from '../../assets/images/ImageMap';
import {firebasePlatform, type FirebaseAuthUser} from '../../services/firebase/FirebasePlatformService';

interface Props {
  onAuthenticated: (user: FirebaseAuthUser) => void;
}

function GoogleLogo({size = 20}: {size?: number}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <Path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.615 24 12.255 24z"
      />
      <Path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
      />
      <Path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.64 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </Svg>
  );
}

export default function AuthWelcomeScreen({onAuthenticated}: Props) {
  const [loadingMode, setLoadingMode] = useState<'google' | 'guest' | null>(null);

  const handleGoogleSignIn = async () => {
    if (loadingMode) return;
    setLoadingMode('google');
    try {
      const user = await firebasePlatform.signInWithGoogle();
      onAuthenticated(user);
    } catch (e: any) {
      Alert.alert(
        'Google Sign-In Failed',
        e?.message || 'Could not complete Google Sign-In. Please try again.',
      );
    } finally {
      setLoadingMode(null);
    }
  };

  const handleGuestSignIn = async () => {
    if (loadingMode) return;
    setLoadingMode('guest');
    try {
      const user = await firebasePlatform.signInAnonymously();
      onAuthenticated(user);
    } catch (e: any) {
      Alert.alert(
        'Guest Sign-In Failed',
        e?.message || 'Enable Anonymous sign-in in Firebase Console → Authentication → Sign-in method.',
      );
    } finally {
      setLoadingMode(null);
    }
  };

  const heroImg = ImageMap.home_img_sharp || ImageMap.home_img;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        <View style={styles.heroWrap}>
          {heroImg && (
            <Image source={heroImg} style={styles.heroImg} resizeMode="contain" />
          )}
          <Text style={styles.title}>A Safe Space for PCOS</Text>
          <Text style={styles.subtitle}>Learn, track and heal at your own pace</Text>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.pillBtn}
            activeOpacity={0.8}
            disabled={loadingMode !== null}
            onPress={handleGoogleSignIn}>
            {loadingMode === 'google' ? (
              <ActivityIndicator color="#1C1C1E" />
            ) : (
              <>
                <GoogleLogo size={20} />
                <Text style={styles.pillBtnText}>Continue with Google</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.pillBtn}
            activeOpacity={0.8}
            disabled={loadingMode !== null}
            onPress={handleGuestSignIn}>
            {loadingMode === 'guest' ? (
              <ActivityIndicator color="#1C1C1E" />
            ) : (
              <>
                <UserRound color="#1C1C1E" size={20} strokeWidth={2.2} />
                <Text style={styles.pillBtnText}>Continue as Guest</Text>
              </>
            )}
          </TouchableOpacity>

          <Text style={styles.autoCaption}>
            We&apos;ll sign you in or create your account automatically.
          </Text>

          <Text style={styles.legalText}>
            By continuing, you agree to AssistHer&apos;s Terms &amp; Conditions and Privacy Policy.
          </Text>
        </View>
      </ScrollView>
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
