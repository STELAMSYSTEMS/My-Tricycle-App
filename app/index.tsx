import React from 'react';
import { Redirect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../src/hooks/useAuth';
import { LoadingView } from '../src/components/StateViews';
import { COLORS, RADII, SPACING } from '../src/lib/theme';

export default function Index() {
  const { loading, configured, user, profile } = useAuth();

  if (!configured) {
    return (
      <View style={styles.setupContainer}>
        <View style={styles.setupCard}>
          <Text style={styles.setupEmoji}>🛺</Text>
          <Text style={styles.setupTitle}>Configure Firebase to Start TrikeGo</Text>
          <Text style={styles.setupBody}>
            Copy `.env.example` to `.env` and fill in your `EXPO_PUBLIC_FIREBASE_*` keys from
            Firebase Console, then enable Email/Password Auth and Cloud Firestore.
          </Text>
        </View>
      </View>
    );
  }

  if (loading) {
    return <LoadingView message="Starting TrikeGo..." />;
  }

  if (!user) {
    return <Redirect href="/(auth)/sign-in" />;
  }

  if (!profile) {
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
});
