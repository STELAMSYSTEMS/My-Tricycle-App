import React, { useState } from 'react';
import { Link, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/hooks/useAuth';
import { signUpWithEmail } from '../../src/services/authService';
import { ErrorBanner } from '../../src/components/StateViews';
import { COLORS, RADII, SPACING } from '../../src/lib/theme';

export default function SignUpScreen() {
  const router = useRouter();
  const { refreshProfile } = useAuth();
  const [role, setRole] = useState<'rider' | 'driver'>('rider');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Driver-specific keke fields
  const [tricyclePlate, setTricyclePlate] = useState('');
  const [bodyNumber, setBodyNumber] = useState('');
  const [permitRef, setPermitRef] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignUp = async () => {
    setError(null);

    if (!fullName.trim() || !email.trim() || password.length < 6) {
      setError('Enter your full name, valid email, and a password of at least 6 characters.');
      return;
    }

    if (role === 'driver' && !tricyclePlate.trim() && !bodyNumber.trim()) {
      setError('Drivers must provide at least a keke plate number or body number.');
      return;
    }

    setSubmitting(true);
    try {
      await signUpWithEmail({
        email,
        password,
        fullName,
        phone,
        role,
        tricyclePlate,
        bodyNumber,
        permitRef,
      });

      await refreshProfile();
      router.replace('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-up failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text style={styles.title}>Create your account</Text>
            <Text style={styles.subtitle}>Choose how you want to use 9JA Ride</Text>
          </View>

          <View style={styles.roleRow}>
            <Pressable
              style={[styles.roleCard, role === 'rider' && styles.roleCardActive]}
              onPress={() => setRole('rider')}
            >
              <View
                style={[styles.roleIconWrap, role === 'rider' && styles.roleIconWrapActive]}
              >
                <Ionicons
                  name="person"
                  size={20}
                  color={role === 'rider' ? COLORS.white : COLORS.primary}
                />
              </View>
              <Text style={[styles.roleTitle, role === 'rider' && styles.roleTitleActive]}>
                Rider
              </Text>
              <Text style={styles.roleDesc}>Book nearby kekes</Text>
            </Pressable>

            <Pressable
              style={[styles.roleCard, role === 'driver' && styles.roleCardActive]}
              onPress={() => setRole('driver')}
            >
              <View
                style={[styles.roleIconWrap, role === 'driver' && styles.roleIconWrapActive]}
              >
                <Ionicons
                  name="car-sport"
                  size={20}
                  color={role === 'driver' ? COLORS.white : COLORS.primary}
                />
              </View>
              <Text style={[styles.roleTitle, role === 'driver' && styles.roleTitleActive]}>
                Driver
              </Text>
              <Text style={styles.roleDesc}>Accept rides & earn</Text>
            </Pressable>
          </View>

          {error && <ErrorBanner message={error} />}

          <View style={styles.form}>
            <Text style={styles.label}>Full Name</Text>
            <TextInput
              value={fullName}
              onChangeText={setFullName}
              placeholder="Chidi Okonkwo"
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
            />

            <Text style={styles.label}>Phone Number</Text>
            <TextInput
              value={phone}
              onChangeText={setPhone}
              placeholder="+234 803 123 4567"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="phone-pad"
              style={styles.input}
            />

            <Text style={styles.label}>Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
              style={styles.input}
            />

            <Text style={styles.label}>Password</Text>
            <View style={styles.passwordWrap}>
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="At least 6 characters"
                placeholderTextColor={COLORS.textMuted}
                secureTextEntry={!showPassword}
                style={styles.passwordInput}
              />
              <Pressable
                onPress={() => setShowPassword((prev) => !prev)}
                hitSlop={10}
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
              >
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={COLORS.textSecondary}
                />
              </Pressable>
            </View>

            {role === 'driver' && (
              <View style={styles.driverSection}>
                <Text style={styles.sectionTitle}>Keke / Tricycle Details</Text>
                <Text style={styles.label}>Plate Number</Text>
                <TextInput
                  value={tricyclePlate}
                  onChangeText={setTricyclePlate}
                  placeholder="BEN-419-KE"
                  placeholderTextColor={COLORS.textMuted}
                  autoCapitalize="characters"
                  style={styles.input}
                />

                <Text style={styles.label}>Body Number</Text>
                <TextInput
                  value={bodyNumber}
                  onChangeText={setBodyNumber}
                  placeholder="KEKE-042"
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.input}
                />

                <Text style={styles.label}>Permit / Park Reference</Text>
                <TextInput
                  value={permitRef}
                  onChangeText={setPermitRef}
                  placeholder="EDO-2026-0891"
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.input}
                />
              </View>
            )}

            <Pressable
              style={({ pressed }) => [
                styles.primaryBtn,
                pressed && styles.btnPressed,
                submitting && styles.btnDisabled,
              ]}
              onPress={() => void handleSignUp()}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <Text style={styles.primaryBtnText}>
                  Create {role === 'driver' ? 'Driver' : 'Rider'} Account
                </Text>
              )}
            </Pressable>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Already have an account? </Text>
            <Link href="/(auth)/sign-in" style={styles.footerLink}>
              Sign in
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.white },
  flex: { flex: 1 },
  content: { padding: SPACING.xl, gap: SPACING.md },
  header: { gap: 4 },
  title: { fontSize: 26, fontWeight: '800', color: COLORS.text, letterSpacing: -0.4 },
  subtitle: { fontSize: 14, color: COLORS.textSecondary },
  roleRow: { flexDirection: 'row', gap: SPACING.md },
  roleCard: {
    flex: 1,
    backgroundColor: COLORS.background,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    gap: 6,
  },
  roleCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
  },
  roleIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleIconWrapActive: {
    backgroundColor: COLORS.primary,
  },
  roleTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  roleTitleActive: { color: COLORS.primaryDark },
  roleDesc: { fontSize: 12, color: COLORS.textSecondary, textAlign: 'center' },
  form: { gap: SPACING.xs },
  label: { fontSize: 13, fontWeight: '600', color: COLORS.text, marginTop: 4 },
  input: {
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 13,
    fontSize: 15,
    color: COLORS.text,
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
  },
  passwordInput: {
    flex: 1,
    paddingVertical: 13,
    fontSize: 15,
    color: COLORS.text,
  },
  driverSection: {
    marginTop: SPACING.md,
    padding: SPACING.md,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    gap: SPACING.xs,
  },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: COLORS.primaryDark, marginBottom: 4 },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADII.md,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.md,
  },
  btnPressed: { opacity: 0.9 },
  btnDisabled: { opacity: 0.6 },
  primaryBtnText: { color: COLORS.white, fontWeight: '800', fontSize: 16 },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: SPACING.sm },
  footerText: { color: COLORS.textSecondary, fontSize: 14 },
  footerLink: { color: COLORS.primary, fontWeight: '800', fontSize: 14 },
});
