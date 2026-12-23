import React, { useState } from 'react';
import { Link, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { signUpWithEmail } from '../../src/services/authService';
import { ErrorBanner } from '../../src/components/StateViews';
import { COLORS, RADII, SPACING } from '../../src/lib/theme';

export default function SignUpScreen() {
  const router = useRouter();
  const [role, setRole] = useState<'rider' | 'driver'>('rider');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Driver-specific tricycle fields
  const [tricyclePlate, setTricyclePlate] = useState('');
  const [bodyNumber, setBodyNumber] = useState('');
  const [permitRef, setPermitRef] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleSignUp = async () => {
    setError(null);
    setInfoMessage(null);

    if (!fullName.trim() || !email.trim() || password.length < 6) {
      setError('Enter your full name, valid email, and a password of at least 6 characters.');
      return;
    }

    if (role === 'driver' && !tricyclePlate.trim() && !bodyNumber.trim()) {
      setError('Drivers must provide at least a tricycle plate number or body number.');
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
          <Text style={styles.title}>Create your account</Text>
          <Text style={styles.subtitle}>Choose how you want to use TrikeGo</Text>

          <View style={styles.roleRow}>
            <Pressable
              style={[styles.roleCard, role === 'rider' && styles.roleCardActive]}
              onPress={() => setRole('rider')}
            >
              <Text style={styles.roleEmoji}>🙋</Text>
              <Text style={[styles.roleTitle, role === 'rider' && styles.roleTitleActive]}>
                Rider
              </Text>
              <Text style={styles.roleDesc}>Book nearby tricycles</Text>
            </Pressable>

            <Pressable
              style={[styles.roleCard, role === 'driver' && styles.roleCardActive]}
              onPress={() => setRole('driver')}
            >
              <Text style={styles.roleEmoji}>🛺</Text>
              <Text style={[styles.roleTitle, role === 'driver' && styles.roleTitleActive]}>
                Driver
              </Text>
              <Text style={styles.roleDesc}>Accept rides & earn</Text>
            </Pressable>
          </View>

          {error && <ErrorBanner message={error} />}
          {infoMessage && (
            <View style={styles.infoBox}>
              <Text style={styles.infoText}>{infoMessage}</Text>
            </View>
          )}

          <View style={styles.form}>
            <Text style={styles.label}>Full Name</Text>
            <TextInput
              value={fullName}
              onChangeText={setFullName}
              placeholder="Juan Dela Cruz"
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
            />

            <Text style={styles.label}>Phone Number</Text>
            <TextInput
              value={phone}
              onChangeText={setPhone}
              placeholder="+63 917 123 4567"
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
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="At least 6 characters"
              placeholderTextColor={COLORS.textMuted}
              secureTextEntry
              style={styles.input}
            />

            {role === 'driver' && (
              <View style={styles.driverSection}>
                <Text style={styles.sectionTitle}>Tricycle Details</Text>
                <Text style={styles.label}>Plate Number</Text>
                <TextInput
                  value={tricyclePlate}
                  onChangeText={setTricyclePlate}
                  placeholder="ABC-1234"
                  placeholderTextColor={COLORS.textMuted}
                  autoCapitalize="characters"
                  style={styles.input}
                />

                <Text style={styles.label}>Body Number (TODA)</Text>
                <TextInput
                  value={bodyNumber}
                  onChangeText={setBodyNumber}
                  placeholder="TODA-042"
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.input}
                />

                <Text style={styles.label}>Permit / Franchise Reference</Text>
                <TextInput
                  value={permitRef}
                  onChangeText={setPermitRef}
                  placeholder="MTOP-2026-0891"
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.input}
                />
              </View>
            )}

            <Pressable style={styles.primaryBtn} onPress={handleSignUp} disabled={submitting}>
              {submitting ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <Text style={styles.primaryBtnText}>
                  Sign Up as {role === 'driver' ? 'Driver' : 'Rider'}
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
  safe: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  content: { padding: SPACING.xl, gap: SPACING.md },
  title: { fontSize: 26, fontWeight: '800', color: COLORS.text },
  subtitle: { fontSize: 14, color: COLORS.textSecondary },
  roleRow: { flexDirection: 'row', gap: SPACING.md },
  roleCard: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    borderWidth: 2,
    borderColor: COLORS.border,
    alignItems: 'center',
    gap: 4,
  },
  roleCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
  },
  roleEmoji: { fontSize: 28 },
  roleTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  roleTitleActive: { color: COLORS.primaryDark },
  roleDesc: { fontSize: 12, color: COLORS.textSecondary, textAlign: 'center' },
  form: { gap: SPACING.xs },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginTop: 4 },
  input: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    fontSize: 15,
    color: COLORS.text,
  },
  driverSection: {
    marginTop: SPACING.md,
    padding: SPACING.md,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.md,
    gap: SPACING.xs,
  },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: COLORS.primaryDark, marginBottom: 4 },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    marginTop: SPACING.md,
  },
  primaryBtnText: { color: COLORS.white, fontWeight: '800', fontSize: 16 },
  infoBox: {
    backgroundColor: COLORS.successLight,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  infoText: { color: COLORS.success, fontWeight: '600', fontSize: 13 },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: SPACING.sm },
  footerText: { color: COLORS.textSecondary, fontSize: 14 },
  footerLink: { color: COLORS.primary, fontWeight: '800', fontSize: 14 },
});
