import React, { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '../../../src/hooks/useAuth';
import { useActiveRide } from '../../../src/hooks/useActiveRide';
import { useDriverTracking } from '../../../src/hooks/useDriverTracking';
import { MapCanvas } from '../../../src/components/MapCanvas';
import { DraggableBottomSheet } from '../../../src/components/DraggableBottomSheet';
import { RideStatusStepper } from '../../../src/components/RideStatusStepper';
import { RideChatModal } from '../../../src/components/RideChatModal';
import { RatingModal } from '../../../src/components/RatingModal';
import { TripSafetyBar } from '../../../src/components/TripSafetyBar';
import { EmptyState, ErrorBanner, LoadingView } from '../../../src/components/StateViews';
import {
  getMyRatingForRide,
  submitRideRating,
  updateRideStatus,
} from '../../../src/services/rideService';
import { formatCurrency, formatDistance } from '../../../src/lib/geo';
import { COLORS, RADII, SPACING } from '../../../src/lib/theme';
import { getNextDriverActionLabel, getNextDriverStatus } from '../../../src/types/ride';

export default function DriverTripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user, refreshProfile } = useAuth();
  const { ride, loading, error, refresh } = useActiveRide(id);

  const isActive = ride
    ? ['accepted', 'arriving', 'in_progress'].includes(ride.status)
    : false;
  const tracking = useDriverTracking(user?.id, isActive);

  const [updating, setUpdating] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [showRating, setShowRating] = useState(false);
  const [submittingRating, setSubmittingRating] = useState(false);

  useEffect(() => {
    if (!ride || !user?.id || ride.status !== 'completed') return;
    getMyRatingForRide(ride.id, user.id)
      .then((existing) => {
        if (!existing) setShowRating(true);
      })
      .catch(() => {});
  }, [ride?.id, ride?.status, user?.id]);

  if (loading) return <LoadingView message="Loading trip..." />;
  if (error || !ride) {
    return (
      <EmptyState
        title="Trip unavailable"
        subtitle={error ?? 'Could not load this trip.'}
        actionLabel="Back to Drive"
        onAction={() => router.replace('/(driver)')}
      />
    );
  }

  const nextStatus = getNextDriverStatus(ride.status);
  const nextLabel = getNextDriverActionLabel(ride.status);

  const openExternalNav = () => {
    const goingToPickup = ride.status === 'accepted' || ride.status === 'arriving';
    const lat = goingToPickup ? ride.pickup_lat : ride.dropoff_lat;
    const lng = goingToPickup ? ride.pickup_lng : ride.dropoff_lng;
    const url =
      Platform.OS === 'ios'
        ? `http://maps.apple.com/?daddr=${lat},${lng}`
        : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
    void Linking.openURL(url);
  };

  const handleAdvance = async () => {
    if (!nextStatus) return;
    setUpdating(true);
    setActionError(null);
    try {
      await updateRideStatus(
        ride.id,
        nextStatus,
        undefined,
        nextStatus === 'in_progress' ? pinInput : undefined
      );
      setPinInput('');
      await refresh();
      if (nextStatus === 'completed') {
        await refreshProfile();
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Status update failed');
    } finally {
      setUpdating(false);
    }
  };

  const handleCancel = () => {
    Alert.alert('Cancel Trip', 'Are you sure you want to cancel this assigned ride?', [
      { text: 'Keep Trip', style: 'cancel' },
      {
        text: 'Cancel Trip',
        style: 'destructive',
        onPress: async () => {
          setUpdating(true);
          try {
            await updateRideStatus(ride.id, 'cancelled', 'Cancelled by driver');
            await refreshProfile();
            await refresh();
          } catch (err) {
            setActionError(err instanceof Error ? err.message : 'Unable to cancel');
          } finally {
            setUpdating(false);
          }
        },
      },
    ]);
  };

  const handleRateRider = async (score: number, comment: string) => {
    if (!user?.id) return;
    setSubmittingRating(true);
    try {
      await submitRideRating({
        rideId: ride.id,
        raterId: user.id,
        rateeId: ride.rider_id,
        score,
        comment,
      });
      setShowRating(false);
    } finally {
      setSubmittingRating(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.mapWrap}>
        <MapCanvas
          center={{ latitude: ride.pickup_lat, longitude: ride.pickup_lng }}
          pickup={{ latitude: ride.pickup_lat, longitude: ride.pickup_lng }}
          dropoff={{ latitude: ride.dropoff_lat, longitude: ride.dropoff_lng }}
          driverLocation={tracking.currentCoords}
          driverHeading={tracking.heading}
          polyline={[
            { latitude: ride.pickup_lat, longitude: ride.pickup_lng },
            { latitude: ride.dropoff_lat, longitude: ride.dropoff_lng },
          ]}
        />
        <Pressable style={styles.backBtn} onPress={() => router.replace('/(driver)')}>
          <Text style={styles.backText}>← Drive</Text>
        </Pressable>
      </View>

      <DraggableBottomSheet initialRatio={0.48} minRatio={0.22} maxRatio={0.88}>
        <RideStatusStepper status={ride.status} />

        {actionError && <ErrorBanner message={actionError} />}

        <View style={styles.riderCard}>
          <View style={styles.riderRow}>
            <View>
              <Text style={styles.riderName}>{ride.rider?.full_name ?? 'Rider'}</Text>
              <Text style={styles.riderMeta}>
                ★ {Number(ride.rider?.rating_avg ?? 5).toFixed(1)} • {ride.passenger_count} pax •{' '}
                {formatDistance(Number(ride.distance_km))}
              </Text>
            </View>
            <Text style={styles.fare}>
              {formatCurrency(Number(ride.final_fare ?? ride.estimated_fare))}
            </Text>
          </View>

          <Text style={styles.address}>📍 Pickup: {ride.pickup_address}</Text>
          <Text style={styles.address}>🏁 Drop-off: {ride.dropoff_address}</Text>

          {isActive && (
            <View style={styles.quickActions}>
              <Pressable style={styles.quickBtn} onPress={openExternalNav}>
                <Text style={styles.quickBtnText}>🧭 Navigate</Text>
              </Pressable>
              <Pressable style={styles.quickBtn} onPress={() => setChatOpen(true)}>
                <Text style={styles.quickBtnText}>💬 Chat</Text>
              </Pressable>
              {ride.rider?.phone && (
                <Pressable
                  style={styles.quickBtn}
                  onPress={() => void Linking.openURL(`tel:${ride.rider?.phone}`)}
                >
                  <Text style={styles.quickBtnText}>📞 Call</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>

        {user?.id && isActive && (
          <TripSafetyBar
            ride={ride}
            currentUserId={user.id}
            role="driver"
            liveCoords={tracking.currentCoords}
          />
        )}

        {nextStatus === 'in_progress' && ride.start_pin ? (
          <View style={styles.pinEntryCard}>
            <Text style={styles.pinEntryLabel}>Enter Passenger 4-Digit Start PIN</Text>
            <TextInput
              value={pinInput}
              onChangeText={(text) => setPinInput(text.replace(/[^0-9]/g, '').slice(0, 4))}
              placeholder="••••"
              placeholderTextColor="#9CA3AF"
              keyboardType="number-pad"
              maxLength={4}
              style={styles.pinEntryInput}
            />
          </View>
        ) : null}

        {nextStatus && nextLabel && (
          <Pressable
            style={styles.primaryBtn}
            onPress={() => void handleAdvance()}
            disabled={updating}
          >
            {updating ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.primaryBtnText}>{nextLabel}</Text>
            )}
          </Pressable>
        )}

        {isActive && (
          <Pressable style={styles.cancelBtn} onPress={handleCancel} disabled={updating}>
            <Text style={styles.cancelText}>Cancel Ride</Text>
          </Pressable>
        )}

        {(ride.status === 'completed' || ride.status === 'cancelled') && (
          <Pressable style={styles.primaryBtn} onPress={() => router.replace('/(driver)')}>
            <Text style={styles.primaryBtnText}>Back to Dispatch</Text>
          </Pressable>
        )}
      </DraggableBottomSheet>

      {user?.id && ride.rider && (
        <RideChatModal
          visible={chatOpen}
          rideId={ride.id}
          currentUserId={user.id}
          counterpartName={ride.rider.full_name}
          onClose={() => setChatOpen(false)}
        />
      )}

      {ride.rider && (
        <RatingModal
          visible={showRating}
          rateeName={ride.rider.full_name}
          submitting={submittingRating}
          onSubmit={handleRateRider}
          onSkip={() => setShowRating(false)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  mapWrap: { flex: 1, minHeight: 220 },
  backBtn: {
    position: 'absolute',
    top: SPACING.md,
    left: SPACING.md,
    backgroundColor: COLORS.white,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADII.full,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  backText: { fontWeight: '700', color: COLORS.text },
  panel: {
    maxHeight: '56%',
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADII.xl,
    borderTopRightRadius: RADII.xl,
    borderTopWidth: 1,
    borderColor: COLORS.border,
  },
  panelContent: { padding: SPACING.lg, gap: SPACING.md },
  riderCard: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 8,
  },
  riderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  riderName: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  riderMeta: { fontSize: 12, color: COLORS.textSecondary },
  fare: { fontSize: 20, fontWeight: '800', color: COLORS.primary },
  address: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  quickActions: { flexDirection: 'row', gap: SPACING.sm, marginTop: 4 },
  quickBtn: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: RADII.sm,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  quickBtnText: { fontWeight: '700', fontSize: 12, color: COLORS.primaryDark },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  primaryBtnText: { color: COLORS.white, fontWeight: '800', fontSize: 16 },
  pinEntryCard: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 8,
  },
  pinEntryLabel: { fontSize: 13, fontWeight: '800', color: '#92400E', textAlign: 'center' },
  pinEntryInput: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 10,
    paddingVertical: 10,
    fontSize: 22,
    fontWeight: '800',
    color: '#111827',
    textAlign: 'center',
    letterSpacing: 8,
  },
  cancelBtn: {
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  cancelText: { color: COLORS.danger, fontWeight: '700' },
});
