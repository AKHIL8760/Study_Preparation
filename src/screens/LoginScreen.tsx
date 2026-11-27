import AsyncStorage from '@react-native-async-storage/async-storage';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { LoginScreenProps, UserProfile } from '../navigation';
import { colors } from '../theme';

const USER_KEY = '@study-planner/user';
const PROFILE_KEY = '@study-planner/profile';
const SESSION_KEY = '@study-planner/session';

type StoredUser = {
  email: string;
  displayName: string;
  provider: 'email';
  password?: string;
};

export default function LoginScreen({ navigation }: LoginScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const finishSignIn = async (account: StoredUser) => {
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(account));
    await AsyncStorage.setItem(SESSION_KEY, 'true');

    const profileJson = await AsyncStorage.getItem(PROFILE_KEY);
    if (profileJson) {
      const savedProfile: UserProfile = JSON.parse(profileJson);
      if (savedProfile.email === account.email) {
        navigation.reset({ index: 0, routes: [{ name: 'Dashboard' }] });
        return;
      }
      await AsyncStorage.removeItem(PROFILE_KEY);
    }
    navigation.reset({ index: 0, routes: [{ name: 'Onboarding' }] });
  };

  const submitEmail = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      setError('Enter your email and password to continue.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const savedUser = await AsyncStorage.getItem(USER_KEY);
      if (isSignUp) {
        if (savedUser) {
          setError('An account already exists on this device. Sign in instead.');
          return;
        }
        await finishSignIn({
          email: normalizedEmail,
          displayName: normalizedEmail.split('@')[0],
          password,
          provider: 'email',
        });
        return;
      }

      if (!savedUser) {
        setError('No account found on this device. Create one to get started.');
        return;
      }
      const account: unknown = JSON.parse(savedUser);
      if (
        !account
        || typeof account !== 'object'
        || !('email' in account)
        || !('password' in account)
        || account.email !== normalizedEmail
        || account.password !== password
      ) {
        setError('The email or password is incorrect.');
        return;
      }
      await finishSignIn(account as StoredUser);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to continue.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboard}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.brandMark}><Text style={styles.brandIcon}>S</Text></View>
          <Text style={styles.eyebrow}>YOUR NEXT CHAPTER STARTS HERE</Text>
          <Text style={styles.title}>{isSignUp ? 'Create your account' : 'Welcome back'}</Text>
          <Text style={styles.subtitle}>Build a steady routine. Make every study session count.</Text>

          <View style={styles.form}>
            <Text style={styles.label}>EMAIL ADDRESS</Text>
            <TextInput
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              placeholder="you@example.com"
              placeholderTextColor={colors.muted}
              value={email}
              onChangeText={setEmail}
              style={styles.input}
            />
            <Text style={styles.label}>PASSWORD</Text>
            <TextInput
              autoCapitalize="none"
              autoComplete={isSignUp ? 'new-password' : 'password'}
              placeholder="Enter your password"
              placeholderTextColor={colors.muted}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              style={styles.input}
            />
            {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
            <TouchableOpacity disabled={busy} onPress={submitEmail} style={[styles.primaryButton, busy && styles.disabled]}>
              <Text style={styles.primaryButtonText}>{busy ? 'Please wait…' : 'Continue'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={busy}
              onPress={() => { setIsSignUp(!isSignUp); setError(''); }}
              style={styles.switchButton}
            >
              <Text style={styles.switchText}>
                {isSignUp ? 'Already have an account? ' : 'New here? '}
                <Text style={styles.switchAccent}>{isSignUp ? 'Sign in' : 'Create account'}</Text>
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  keyboard: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 26, paddingVertical: 26 },
  brandMark: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginBottom: 22 },
  brandIcon: { color: colors.background, fontSize: 26, fontWeight: '900' },
  eyebrow: { color: colors.accent, fontSize: 10, letterSpacing: 1.5, fontWeight: '800', marginBottom: 9 },
  title: { color: colors.text, fontSize: 31, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 8, maxWidth: 310 },
  form: { marginTop: 22 },
  label: { color: colors.muted, fontSize: 10, letterSpacing: 1, fontWeight: '700', marginBottom: 8, marginTop: 14 },
  input: { height: 49, color: colors.text, backgroundColor: colors.card, borderRadius: 13, paddingHorizontal: 15, borderWidth: 1, borderColor: colors.border, fontSize: 14 },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18, marginTop: 12 },
  primaryButton: { backgroundColor: colors.accent, height: 51, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 20 },
  primaryButtonText: { color: colors.background, fontSize: 15, fontWeight: '800' },
  disabled: { opacity: 0.6 },
  switchButton: { alignItems: 'center', paddingVertical: 15 },
  switchText: { color: colors.muted, fontSize: 13 },
  switchAccent: { color: colors.accent, fontWeight: '700' },
});
