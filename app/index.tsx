import React, { useEffect, useState } from 'react';
import { Redirect } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../src/hooks/useAuth';
import { LoadingView } from '../src/components/StateViews';
import { COLORS, RADII, SPACING } from '../src/lib/theme';

export default function Index() {
  const { loading, configured, user, profile, refreshProfile, signOut } = useAuth();
  const [profileTimedOut, setProfileTimedOut] = useState(false);

  useEffect(() => {
    if (!user || profile) {
      setProfileTimedOut(false);
      return;
    }
    const timer = setTimeout(() => setProfileTimedOut(true), 6000);
    return () => clearTimeout(timer);
  }, [user, profile]);

  if (!configured) {
    return (
      <View style={styles.setupContainer}>
        <View style={styles.setupCard}>
          <Text style={styles.setupEmoji}>🛺</Text>
          <Text style={styles.setupTitle}>Configure Firebase to Start 9JA Ride</Text>
          <Text style={styles.setupBody}>
            Copy `.env.example` to `.env` and fill in your `EXPO_PUBLIC_FIREBASE_*` keys from
            Firebase Console, then enable Email/Password Auth and Cloud Firestore.
          </Text>
        </View>
      </View>
    );
  }

  if (loading) {
    return <LoadingView message="Starting 9JA Ride..." />;
  }

  if (!user) {
    return <Redirect href="/(auth)/sign-in" />;
  }

  if (!profile) {
    if (profileTimedOut) {
      return (
        <View style={styles.setupContainer}>
          <View style={styles.setupCard}>
            <Text style={styles.setupEmoji}>⚠️</Text>
            <Text style={styles.setupTitle}>Could not load your profile</Text>
            <Text style={styles.setupBody}>
              Check your internet connection and verify that your Firestore rules allow reading
              your `profiles` document.
            </Text>
            <View style={styles.btnRow}>
              <Pressable
                style={styles.retryBtn}
                onPress={() => {
                  setProfileTimedOut(false);
                  void refreshProfile();
                }}
              >
                <Text style={styles.retryText}>Retry</Text>
              </Pressable>
              <Pressable style={styles.signOutBtn} onPress={() => void signOut()}>
                <Text style={styles.signOutText}>Sign Out</Text>
              </Pressable>
            </View>
          </View>
        </View>
      );
    }
    return <LoadingView message="Loading your profile..." />;
  }

  if (profile.role === 'admin') {
    return <Redirect href="/(admin)" />;
  }

  if (profile.role === 'driver') {
    return <Redirect href="/(driver)" />;
  }

  return <Redirect href="/(rider)" />;
}

const styles = StyleSheet.create({
  setupContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  setupCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.xl,
    padding: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.md,
    alignItems: 'center',
  },
  setupEmoji: { fontSize: 44 },
  setupTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.text,
    textAlign: 'center',
  },
  setupBody: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 21,
  },
  btnRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
    width: '100%',
  },
  retryBtn: {
    flex: 1,
    backgroundColor: COLORS.primary,
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
    alignItems: 'center',
  },
  retryText: {
    color: COLORS.white,
    fontWeight: '800',
  },
  signOutBtn: {
    flex: 1,
    backgroundColor: COLORS.dangerLight,
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
    alignItems: 'center',
  },
  signOutText: {
    color: COLORS.danger,
    fontWeight: '800',
  },
});
