import React, { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../../src/hooks/useAuth';
import { useActiveRide } from '../../../src/hooks/useActiveRide';
import { MapCanvas } from '../../../src/components/MapCanvas';
import { DraggableBottomSheet } from '../../../src/components/DraggableBottomSheet';
import { RideStatusStepper } from '../../../src/components/RideStatusStepper';
import { RideChatModal } from '../../../src/components/RideChatModal';
import { RatingModal } from '../../../src/components/RatingModal';
import { TripSafetyBar } from '../../../src/components/TripSafetyBar';
import { DrawerMenuButton } from '../../../src/components/RiderDrawerContext';
import { EmptyState, ErrorBanner, LoadingView } from '../../../src/components/StateViews';
import { Ionicons } from '@expo/vector-icons';
import {
  getMyRatingForRide,
  respondToCounterOffer,
  submitRideRating,
  updateRideStatus,
} from '../../../src/services/rideService';
import {
  isDriverFavorited,
  toggleFavoriteDriver,
} from '../../../src/services/favoriteDriverService';
import { formatCurrency, formatDistance, formatDuration } from '../../../src/lib/geo';
import { COLORS, RADII, SPACING } from '../../../src/lib/theme';
import { RIDE_MODE_META } from '../../../src/types/ride';

export default function RiderTripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { ride, loading, error, refresh } = useActiveRide(id);

  const [chatOpen, setChatOpen] = useState(false);
  const [showRating, setShowRating] = useState(false);
  const [hasRated, setHasRated] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const [togglingFav, setTogglingFav] = useState(false);
  const [submittingRating, setSubmittingRating] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.id || !ride?.driver_id) return;
    isDriverFavorited(user.id, ride.driver_id)
      .then((fav) => setIsFavorite(fav))
      .catch(() => {});
  }, [user?.id, ride?.driver_id]);

  const handleToggleFavorite = async () => {
    if (!user?.id || !ride?.driver_id || !ride?.driver) return;
    setTogglingFav(true);
    try {
      const next = await toggleFavoriteDriver({
        riderId: user.id,
        driverId: ride.driver_id,
        driverName: ride.driver.full_name,
        tricyclePlate: ride.driver_profile?.tricycle_plate ?? '',
        bodyNumber: ride.driver_profile?.body_number ?? '',
        ratingAvg: Number(ride.driver.rating_avg ?? 5),
      });
      setIsFavorite(next);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update favorites');
    } finally {
      setTogglingFav(false);
    }
  };

  useEffect(() => {
    if (!ride || !user?.id || ride.status !== 'completed') return;
    getMyRatingForRide(ride.id, user.id)
      .then((existing) => {
        if (existing) {
          setHasRated(true);
        } else {
          setShowRating(true);
        }
      })
      .catch(() => {});
  }, [ride?.id, ride?.status, user?.id]);

  if (loading) return <LoadingView message="Loading live trip..." />;
  if (error || !ride) {
    return (
      <EmptyState
        title="Trip unavailable"
        subtitle={error ?? 'We could not find this trip.'}
        actionLabel="Back to Map"
        onAction={() => router.replace('/(rider)')}
      />
    );
  }

  const driverCoords =
    ride.driver_profile?.current_lat != null && ride.driver_profile?.current_lng != null
      ? {
          latitude: ride.driver_profile.current_lat,
          longitude: ride.driver_profile.current_lng,
        }
      : null;

  const canCancel = ['requested', 'accepted', 'arriving'].includes(ride.status);
  const canChat = ['accepted', 'arriving', 'in_progress'].includes(ride.status);

  const handleCancel = () => {
    Alert.alert('Cancel Ride', 'Are you sure you want to cancel this tricycle request?', [
      { text: 'Keep Ride', style: 'cancel' },
      {
        text: 'Cancel Ride',
        style: 'destructive',
        onPress: async () => {
          setCancelling(true);
          setActionError(null);
          try {
            await updateRideStatus(ride.id, 'cancelled', 'Cancelled by rider');
            await refresh();
          } catch (err) {
            setActionError(err instanceof Error ? err.message : 'Unable to cancel ride');
          } finally {
            setCancelling(false);
          }
        },
      },
    ]);
  };

  const handleCallDriver = () => {
    const phone = ride.driver?.phone;
    if (!phone) return;
    void Linking.openURL(`tel:${phone}`);
  };

  const handleRate = async (score: number, comment: string) => {
    if (!user?.id || !ride.driver_id) return;
    setSubmittingRating(true);
    try {
      await submitRideRating({
        rideId: ride.id,
        raterId: user.id,
        rateeId: ride.driver_id,
        score,
        comment,
      });
      setHasRated(true);
      setShowRating(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to submit rating');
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
          driverLocation={driverCoords}
          driverHeading={ride.driver_profile?.heading}
          polyline={[
            { latitude: ride.pickup_lat, longitude: ride.pickup_lng },
            { latitude: ride.dropoff_lat, longitude: ride.dropoff_lng },
          ]}
        />
        <View style={styles.topActions}>
          <DrawerMenuButton variant="floating" />
          <Pressable style={styles.backBtn} onPress={() => router.replace('/(rider)')}>
            <Text style={styles.backText}>← Map</Text>
          </Pressable>
        </View>
      </View>

      <DraggableBottomSheet initialRatio={0.48} minRatio={0.22} maxRatio={0.88}>
        <RideStatusStepper status={ride.status} />

        {actionError && <ErrorBanner message={actionError} />}

        {ride.driver && ride.driver_profile ? (
          <View style={styles.driverCard}>
            <View style={styles.driverTopRow}>
              <View style={styles.driverInfo}>
                <Text style={styles.driverName}>{ride.driver.full_name}</Text>
                <Text style={styles.driverRating}>
                  ★ {Number(ride.driver.rating_avg).toFixed(1)} ({ride.driver.rating_count})
                </Text>
                <Text style={styles.vehicleMeta}>
                  Plate: {ride.driver_profile.tricycle_plate || 'N/A'} • Body:{' '}
                  {ride.driver_profile.body_number || 'N/A'}
                </Text>
                {ride.driver_profile.permit_ref ? (
                  <Text style={styles.permitText}>Permit: {ride.driver_profile.permit_ref}</Text>
                ) : null}
              </View>
              <Pressable
                style={styles.favBtn}
                onPress={() => void handleToggleFavorite()}
                disabled={togglingFav}
                accessibilityLabel={isFavorite ? 'Remove favorite driver' : 'Save favorite driver'}
              >
                <Ionicons
                  name={isFavorite ? 'heart' : 'heart-outline'}
                  size={22}
                  color={isFavorite ? COLORS.danger : COLORS.primaryDark}
                />
              </Pressable>
            </View>
            <View style={styles.contactBtns}>
              {canChat && (
                <Pressable style={styles.iconBtn} onPress={() => setChatOpen(true)}>
                  <Text style={styles.iconBtnText}>💬 Chat</Text>
                </Pressable>
              )}
              {ride.driver.phone && (
                <Pressable style={styles.iconBtn} onPress={handleCallDriver}>
                  <Text style={styles.iconBtnText}>📞 Call</Text>
                </Pressable>
              )}
            </View>
          </View>
        ) : ride.status === 'requested' ? (
          <View style={styles.searchingBox}>
            <Text style={styles.searchingText}>
              Notifying verified keke drivers nearby...
            </Text>
          </View>
        ) : null}

        {ride.start_pin && (ride.status === 'accepted' || ride.status === 'arriving') ? (
          <View style={styles.pinCard}>
            <View>
              <Text style={styles.pinLabel}>RIDE START PIN</Text>
              <Text style={styles.pinHint}>Share with your driver at pickup</Text>
            </View>
            <View style={styles.pinValueBox}>
              <Text style={styles.pinValue}>{ride.start_pin}</Text>
            </View>
          </View>
        ) : null}

        {ride.status === 'requested' && ride.driver_counter_fare ? (
          <View style={styles.counterOfferCard}>
            <Text style={styles.counterTitle}>
              Driver proposed {formatCurrency(Number(ride.driver_counter_fare))}
            </Text>
            <Text style={styles.counterSub}>
              Your current offer: {formatCurrency(Number(ride.offered_fare ?? ride.estimated_fare))}
            </Text>
            <View style={styles.counterActions}>
              <Pressable
                style={styles.counterDeclineBtn}
                onPress={() => void respondToCounterOffer(ride.id, false)}
              >
                <Text style={styles.counterDeclineText}>Decline</Text>
              </Pressable>
              <Pressable
                style={styles.counterAcceptBtn}
                onPress={() => void respondToCounterOffer(ride.id, true)}
              >
                <Text style={styles.counterAcceptText}>Accept Offer</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        <View style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>
              {RIDE_MODE_META[ride.ride_mode ?? 'charter'].label} Fare
            </Text>
            <Text style={styles.fareValue}>
              {formatCurrency(Number(ride.final_fare ?? ride.estimated_fare))}
            </Text>
          </View>
          <Text style={styles.routeMeta}>
            {formatDistance(Number(ride.distance_km))} • ~{formatDuration(Number(ride.duration_min))} •{' '}
            {ride.passenger_count} pax
          </Text>
          <Text style={styles.addressLine} numberOfLines={2}>
            📍 {ride.pickup_address}
          </Text>
          <Text style={styles.addressLine} numberOfLines={2}>
            🏁 {ride.dropoff_address}
          </Text>
          {ride.ride_mode === 'delivery' && ride.package_note ? (
            <Text style={styles.deliveryLine}>
              📦 {ride.package_note}
              {ride.recipient_name ? ` → ${ride.recipient_name}` : ''}
              {ride.recipient_phone ? ` (${ride.recipient_phone})` : ''}
            </Text>
          ) : null}
          {ride.scheduled_for ? (
            <Text style={styles.scheduleLine}>
              🗓 Scheduled: {new Date(ride.scheduled_for).toLocaleString()}
              {ride.repeat_days?.length ? ` • ${ride.repeat_days.join(', ')}` : ''}
            </Text>
          ) : null}
        </View>

        {user?.id && ride.status !== 'cancelled' && ride.status !== 'completed' && (
          <TripSafetyBar
            ride={ride}
            currentUserId={user.id}
            role="rider"
            liveCoords={driverCoords}
          />
        )}

        {canCancel && (
          <Pressable
            style={styles.cancelBtn}
            onPress={handleCancel}
            disabled={cancelling}
          >
            <Text style={styles.cancelText}>
              {cancelling ? 'Cancelling...' : 'Cancel Ride'}
            </Text>
          </Pressable>
        )}

        {ride.status === 'completed' && !hasRated && ride.driver_id && (
          <Pressable style={styles.rateBtn} onPress={() => setShowRating(true)}>
            <Text style={styles.rateBtnText}>Rate Driver</Text>
          </Pressable>
        )}

        {(ride.status === 'completed' || ride.status === 'cancelled') && (
          <Pressable style={styles.doneBtn} onPress={() => router.replace('/(rider)')}>
            <Text style={styles.doneBtnText}>Book Another Ride</Text>
          </Pressable>
        )}
      </DraggableBottomSheet>

      {user?.id && ride.driver && (
        <RideChatModal
          visible={chatOpen}
          rideId={ride.id}
          currentUserId={user.id}
          counterpartName={ride.driver.full_name}
          onClose={() => setChatOpen(false)}
        />
      )}

      {ride.driver && (
        <RatingModal
          visible={showRating}
          rateeName={ride.driver.full_name}
          submitting={submittingRating}
          onSubmit={handleRate}
          onSkip={() => setShowRating(false)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  mapWrap: { flex: 1, minHeight: 240 },
  topActions: {
    position: 'absolute',
    top: SPACING.md,
    left: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    backgroundColor: COLORS.white,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.full,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  backText: { fontWeight: '700', color: COLORS.text },
  driverCard: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  driverTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  driverInfo: { flex: 1, gap: 2 },
  favBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  driverName: { fontSize: 16, fontWeight: '800', color: COLORS.primaryDark },
  driverRating: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  vehicleMeta: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  permitText: { fontSize: 12, color: COLORS.textSecondary },
  contactBtns: { flexDirection: 'row', gap: SPACING.sm },
  iconBtn: {
    flex: 1,
    backgroundColor: COLORS.white,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.sm,
    alignItems: 'center',
  },
  iconBtnText: { fontWeight: '700', color: COLORS.primaryDark },
  searchingBox: {
    backgroundColor: COLORS.accentLight,
    padding: SPACING.md,
    borderRadius: RADII.md,
  },
  searchingText: { color: COLORS.text, fontWeight: '700', textAlign: 'center', fontSize: 13 },
  pinCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  pinLabel: { fontSize: 11, fontWeight: '800', color: '#92400E', letterSpacing: 0.8 },
  pinHint: { fontSize: 12, color: '#78350F', marginTop: 2 },
  pinValueBox: {
    backgroundColor: COLORS.white,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  pinValue: {
    fontSize: 22,
    fontWeight: '900',
    color: '#111827',
    letterSpacing: 4,
  },
  counterOfferCard: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#0E8A54',
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 6,
  },
  counterTitle: { fontSize: 15, fontWeight: '800', color: '#065F46' },
  counterSub: { fontSize: 12, color: COLORS.textSecondary },
  counterActions: { flexDirection: 'row', gap: SPACING.sm, marginTop: 4 },
  counterDeclineBtn: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.sm,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
  },
  counterDeclineText: { color: COLORS.textSecondary, fontWeight: '700' },
  counterAcceptBtn: {
    flex: 1,
    backgroundColor: '#0E8A54',
    borderRadius: RADII.sm,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
  },
  counterAcceptText: { color: COLORS.white, fontWeight: '800' },
  summaryCard: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 6,
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryLabel: { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary },
  fareValue: { fontSize: 20, fontWeight: '800', color: COLORS.primary },
  routeMeta: { fontSize: 12, color: COLORS.textSecondary },
  addressLine: { fontSize: 13, color: COLORS.text, fontWeight: '600' },
  deliveryLine: { fontSize: 12, color: '#1E40AF', fontWeight: '700', marginTop: 2 },
  scheduleLine: { fontSize: 12, color: '#92400E', fontWeight: '700', marginTop: 2 },
  cancelBtn: {
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  cancelText: { color: COLORS.danger, fontWeight: '700' },
  rateBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  rateBtnText: { color: COLORS.text, fontWeight: '800' },
  doneBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  doneBtnText: { color: COLORS.white, fontWeight: '800' },
});
