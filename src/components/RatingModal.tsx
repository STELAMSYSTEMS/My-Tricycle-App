import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { COLORS, RADII, SPACING } from '../lib/theme';

interface RatingModalProps {
  visible: boolean;
  rateeName: string;
  submitting: boolean;
  onSubmit: (score: number, comment: string) => void;
  onSkip: () => void;
}

export function RatingModal({
  visible,
  rateeName,
  submitting,
  onSubmit,
  onSkip,
}: RatingModalProps) {
  const [score, setScore] = useState(5);
  const [comment, setComment] = useState('');

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onSkip}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Rate your trip with {rateeName}</Text>
          <Text style={styles.subtitle}>Your feedback keeps local tricycle rides safe and reliable.</Text>

          <View style={styles.starsRow}>
            {[1, 2, 3, 4, 5].map((star) => (
              <Pressable key={star} onPress={() => setScore(star)} style={styles.starBtn}>
                <Text style={[styles.star, star <= score && styles.starActive]}>★</Text>
              </Pressable>
            ))}
          </View>

          <TextInput
            value={comment}
            onChangeText={setComment}
            placeholder="Optional note (e.g., polite driver, smooth ride)"
            placeholderTextColor={COLORS.textMuted}
            multiline
            numberOfLines={3}
            style={styles.input}
          />

          <View style={styles.actions}>
            <Pressable style={styles.skipBtn} onPress={onSkip} disabled={submitting}>
              <Text style={styles.skipText}>Skip</Text>
            </Pressable>
            <Pressable
              style={styles.submitBtn}
              onPress={() => onSubmit(score, comment)}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <Text style={styles.submitText}>Submit Rating</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.xl,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  starsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: SPACING.sm,
    marginVertical: SPACING.xs,
  },
  starBtn: { padding: 4 },
  star: { fontSize: 36, color: COLORS.border },
  starActive: { color: COLORS.accent },
  input: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.md,
    padding: SPACING.md,
    minHeight: 72,
    textAlignVertical: 'top',
    fontSize: 14,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  actions: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  skipBtn: {
    flex: 1,
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
  },
  skipText: { color: COLORS.textSecondary, fontWeight: '700' },
  submitBtn: {
    flex: 2,
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
  },
  submitText: { color: COLORS.white, fontWeight: '800' },
});
