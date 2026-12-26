import React, { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  buildLiveTripShareMessage,
  buildSosMessage,
  buildWhatsAppUrl,
  EMERGENCY_PHONE_NUMBER,
} from '../lib/safety';
import { triggerSosAlert } from '../services/safetyService';
import { COLORS, RADII, SPACING } from '../lib/theme';
import type { Coordinates, RideWithDetails } from '../types/ride';

interface TripSafetyBarProps {
  ride: RideWithDetails;
  currentUserId: string;
  role: 'rider' | 'driver';
  liveCoords?: Coordinates | null;
}

export function TripSafetyBar({
  ride,
  currentUserId,
  role,
  liveCoords,
}: TripSafetyBarProps) {
  const [sosModalOpen, setSosModalOpen] = useState(false);
  const [sendingSos, setSendingSos] = useState(false);
  const [sosSent, setSosSent] = useState(false);

  const handleShareWhatsApp = async () => {
    const message = buildLiveTripShareMessage(ride, liveCoords);
    await Linking.openURL(buildWhatsAppUrl(message)).catch(() => {});
  };

  const handleSendSosWhatsApp = async () => {
    setSendingSos(true);
    try {
      await triggerSosAlert({
        ride,
        userId: currentUserId,
        role,
        coords: liveCoords,
      }).catch(() => {});
      setSosSent(true);
      const message = buildSosMessage(ride, role, liveCoords);
      await Linking.openURL(buildWhatsAppUrl(message)).catch(() => {});
    } finally {
      setSendingSos(false);
    }
  };

  const handleCallEmergency = async () => {
    setSendingSos(true);
    try {
      await triggerSosAlert({
        ride,
        userId: currentUserId,
        role,
        coords: liveCoords,
      }).catch(() => {});
      setSosSent(true);
      await Linking.openURL(`tel:${EMERGENCY_PHONE_NUMBER}`).catch(() => {});
    } finally {
      setSendingSos(false);
    }
  };

  return (
    <>
      <View style={styles.bar}>
        <Pressable
          style={({ pressed }) => [styles.whatsappBtn, pressed && styles.pressed]}
          onPress={() => void handleShareWhatsApp()}
          accessibilityLabel="Share live trip on WhatsApp"
        >
          <Ionicons name="logo-whatsapp" size={18} color="#15803D" />
          <Text style={styles.whatsappText}>Share on WhatsApp</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.sosBtn, pressed && styles.pressed]}
          onPress={() => {
            setSosSent(false);
            setSosModalOpen(true);
          }}
          accessibilityLabel="Emergency SOS alert"
        >
          <Ionicons name="warning" size={17} color={COLORS.white} />
          <Text style={styles.sosText}>SOS</Text>
        </Pressable>
      </View>

      <Modal
        visible={sosModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSosModalOpen(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <View style={styles.sosIconCircle}>
              <Ionicons name="shield-outline" size={28} color={COLORS.danger} />
            </View>
            <Text style={styles.modalTitle}>Emergency SOS</Text>
            <Text style={styles.modalSub}>
              {sosSent
                ? 'SOS alert logged with your live GPS and tricycle details. Stay safe and contact someone you trust.'
                : 'This logs an urgent safety alert with your live GPS coordinates and keke plate number, and lets you call 112 or share on WhatsApp.'}
            </Text>

            <Pressable
              style={[styles.modalActionBtn, styles.callBtn]}
              onPress={() => void handleCallEmergency()}
              disabled={sendingSos}
            >
              {sendingSos ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <>
                  <Ionicons name="call" size={18} color={COLORS.white} />
                  <Text style={styles.modalActionText}>
                    Call Emergency ({EMERGENCY_PHONE_NUMBER})
                  </Text>
                </>
              )}
            </Pressable>

            <Pressable
              style={[styles.modalActionBtn, styles.waAlertBtn]}
              onPress={() => void handleSendSosWhatsApp()}
              disabled={sendingSos}
            >
              <Ionicons name="logo-whatsapp" size={18} color={COLORS.white} />
              <Text style={styles.modalActionText}>Send SOS on WhatsApp</Text>
            </Pressable>

            <Pressable
              style={styles.cancelModalBtn}
              onPress={() => setSosModalOpen(false)}
              disabled={sendingSos}
            >
              <Text style={styles.cancelModalText}>
                {sosSent ? 'Close' : 'Cancel'}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    gap: 10,
  },
  pressed: {
    opacity: 0.85,
  },
  whatsappBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 12,
    paddingVertical: 12,
  },
  whatsappText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#15803D',
  },
  sosBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.danger,
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  sosText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.white,
    letterSpacing: 0.5,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  modalCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.xl,
    padding: SPACING.xl,
    gap: SPACING.md,
    alignItems: 'center',
  },
  sosIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.dangerLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.text,
  },
  modalSub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
  modalActionBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 14,
  },
  callBtn: {
    backgroundColor: COLORS.danger,
  },
  waAlertBtn: {
    backgroundColor: '#16A34A',
  },
  modalActionText: {
    color: COLORS.white,
    fontWeight: '800',
    fontSize: 15,
  },
  cancelModalBtn: {
    width: '100%',
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
  },
  cancelModalText: {
    color: COLORS.textSecondary,
    fontWeight: '700',
    fontSize: 14,
  },
});
