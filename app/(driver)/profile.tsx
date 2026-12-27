import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../src/hooks/useAuth';
import { updateDriverVehicle } from '../../src/services/driverService';
import { ErrorBanner } from '../../src/components/StateViews';
import { COLORS, RADII, SPACING } from '../../src/lib/theme';

export default function DriverProfileScreen() {
  const router = useRouter();
  const { user, profile, driverProfile, refreshProfile, signOut } = useAuth();

  const [plate, setPlate] = useState(driverProfile?.tricycle_plate ?? '');
  const [bodyNumber, setBodyNumber] = useState(driverProfile?.body_number ?? '');
  const [permitRef, setPermitRef] = useState(driverProfile?.permit_ref ?? '');
  const [notes, setNotes] = useState(driverProfile?.vehicle_notes ?? '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    if (!user?.id) return;
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      await updateDriverVehicle(user.id, {
        tricycle_plate: plate,
        body_number: bodyNumber,
        permit_ref: permitRef,
        vehicle_notes: notes,
      });
      await refreshProfile();
      setSavedMsg('Tricycle details saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save vehicle details');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    router.replace('/(auth)/sign-in');
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Tricycle & Operator Profile</Text>

        <View style={styles.card}>
          <Text style={styles.name}>{profile?.full_name || 'Driver'}</Text>
          <Text style={styles.meta}>
            ★ {Number(profile?.rating_avg ?? 5).toFixed(2)} ({profile?.rating_count ?? 0} ratings)
          </Text>
          <View
            style={[
              styles.badge,
              driverProfile?.is_verified ? styles.badgeVerified : styles.badgePending,
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                driverProfile?.is_verified ? styles.verifiedText : styles.pendingText,
              ]}
            >
              {driverProfile?.is_verified ? '✓ Verified Operator' : '⏳ Pending Verification'}
            </Text>
          </View>
        </View>

        {error && <ErrorBanner message={error} />}
        {savedMsg && <Text style={styles.saved}>{savedMsg}</Text>}

        <View style={styles.form}>
          <Text style={styles.label}>Tricycle Plate Number</Text>
          <TextInput
            value={plate}
            onChangeText={setPlate}
            autoCapitalize="characters"
            style={styles.input}
          />

          <Text style={styles.label}>Body Number / TODA ID</Text>
          <TextInput value={bodyNumber} onChangeText={setBodyNumber} style={styles.input} />

          <Text style={styles.label}>Permit / Franchise Ref</Text>
          <TextInput value={permitRef} onChangeText={setPermitRef} style={styles.input} />

          <Text style={styles.label}>Vehicle Notes (Color, Roof, Sidecar)</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={2}
            style={styles.input}
          />

          <Pressable style={styles.saveBtn} onPress={() => void handleSave()} disabled={saving}>
            {saving ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.saveText}>Save Vehicle Details</Text>
            )}
          </Pressable>
        </View>

        <Pressable style={styles.signOutBtn} onPress={() => void handleSignOut()}>
          <Text style={styles.signOutText}>Sign Out</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.xl, gap: SPACING.lg },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.text },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  name: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  meta: { fontSize: 13, color: COLORS.textSecondary },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: SPACING.md,
    paddingVertical: 4,
    borderRadius: RADII.full,
    marginTop: 4,
  },
  badgeVerified: { backgroundColor: COLORS.successLight },
  badgePending: { backgroundColor: COLORS.warningLight },
  badgeText: { fontSize: 12, fontWeight: '800' },
  verifiedText: { color: COLORS.success },
  pendingText: { color: COLORS.warning },
  form: { gap: SPACING.xs },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  input: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: SPACING.md,
    fontSize: 15,
    color: COLORS.text,
    marginBottom: SPACING.sm,
  },
  saveBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  saveText: { color: COLORS.white, fontWeight: '800' },
  saved: { color: COLORS.success, fontWeight: '700' },
  signOutBtn: {
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  signOutText: { color: COLORS.danger, fontWeight: '700' },
});
