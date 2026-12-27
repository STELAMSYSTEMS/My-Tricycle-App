import React, { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import {
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../src/hooks/useAuth';
import { useLocation } from '../../src/hooks/useLocation';
import { useDriverTracking } from '../../src/hooks/useDriverTracking';
import { useIncomingRequests } from '../../src/hooks/useIncomingRequests';
import { MapCanvas } from '../../src/components/MapCanvas';
import { IncomingRequestModal } from '../../src/components/IncomingRequestModal';
import { ErrorBanner } from '../../src/components/StateViews';
import {
  getDriverEarningsSummary,
  setDriverOnlineStatus,
} from '../../src/services/driverService';
import {
  acceptRide,
  counterOfferRide,
  getActiveRideForUser,
} from '../../src/services/rideService';
import { formatCurrency } from '../../src/lib/geo';
import { COLORS, RADII, SPACING } from '../../src/lib/theme';
import type { Ride } from '../../src/types/database';

export default function DriverHomeScreen() {
  const router = useRouter();
  const { user, driverProfile, refreshProfile } = useAuth();
  const location = useLocation();

  const isOnline = driverProfile?.is_online ?? false;
  const isAvailable = driverProfile?.is_available ?? false;
  const isVerified = driverProfile?.is_verified ?? false;

  const [toggling, setToggling] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [activeRide, setActiveRide] = useState<Ride | null>(null);
  const [todayEarnings, setTodayEarnings] = useState<number>(0);
  const [todayTrips, setTodayTrips] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  const tracking = useDriverTracking(user?.id, isOnline);
  const liveCoords = tracking.currentCoords ?? location.coords;

  const incoming = useIncomingRequests(
    isOnline && isAvailable && isVerified && !activeRide,
    liveCoords
  );

  useEffect(() => {
    if (!user?.id) return;
    getActiveRideForUser(user.id, 'driver')
      .then((ride) => setActiveRide(ride))
      .catch(() => {});
    getDriverEarningsSummary(user.id)
      .then((summary) => {
        setTodayEarnings(summary.todayEarnings);
        setTodayTrips(summary.todayTrips);
      })
      .catch(() => {});
  }, [user?.id]);

  const handleToggleOnline = async (nextValue: boolean) => {
    if (!user?.id) return;
    setToggling(true);
    setError(null);
    try {
      await setDriverOnlineStatus(user.id, nextValue, nextValue);
      await refreshProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to change online status');
    } finally {
      setToggling(false);
    }
  };

  const handleAccept = async (rideId: string) => {
    setAccepting(true);
    setError(null);
    try {
      const accepted = await acceptRide(rideId);
      setActiveRide(accepted);
      await refreshProfile();
      router.push(`/(driver)/trip/${accepted.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ride could not be accepted');
      incoming.declineCurrent();
    } finally {
      setAccepting(false);
    }
  };

  const handleCounterOffer = async (rideId: string, counterFare: number) => {
    setError(null);
    try {
      await counterOfferRide(rideId, counterFare);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send counter-offer');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.topCard}>
        <View style={styles.statusRow}>
          <View>
            <Text style={styles.statusTitle}>
              {isOnline ? 'You are Online' : 'You are Offline'}
            </Text>
            <Text style={styles.statusSub}>
              {!isVerified
                ? 'Pending operator verification'
                : isOnline
                  ? isAvailable
                    ? 'Listening for nearby tricycle requests'
                    : 'Busy on an active trip'
                  : 'Go online to receive nearby ride requests'}
            </Text>
          </View>
          <Switch
            value={isOnline}
            onValueChange={(val) => void handleToggleOnline(val)}
            disabled={toggling}
            trackColor={{ false: COLORS.border, true: COLORS.primaryLight }}
            thumbColor={isOnline ? COLORS.primary : COLORS.textMuted}
          />
        </View>

        <Pressable
          style={styles.earningsStrip}
          onPress={() => router.push('/(driver)/earnings')}
        >
          <Text style={styles.earningsLabel}>Today&apos;s Earnings</Text>
          <Text style={styles.earningsValue}>
            {formatCurrency(todayEarnings)} • {todayTrips}{' '}
            {todayTrips === 1 ? 'trip' : 'trips'} →
          </Text>
        </Pressable>

        {!isVerified && (
          <View style={styles.verifyBanner}>
            <Text style={styles.verifyText}>
              Your tricycle permit is awaiting admin verification. Complete your plate/permit
              details in the Tricycle tab.
            </Text>
          </View>
        )}

        {activeRide && (
          <Pressable
            style={styles.activeBanner}
            onPress={() => router.push(`/(driver)/trip/${activeRide.id}`)}
          >
            <Text style={styles.activeBannerText}>Resume Active Trip →</Text>
          </Pressable>
        )}

        {(error || tracking.trackingError || location.error) && (
          <ErrorBanner
            message={error ?? tracking.trackingError ?? location.error ?? ''}
            onRetry={() => {
              setError(null);
              void location.requestAndFetch();
            }}
          />
        )}
      </View>

      <View style={styles.mapWrap}>
        <MapCanvas
          center={liveCoords}
          driverLocation={isOnline ? liveCoords : null}
          driverHeading={tracking.heading}
        />

        {isOnline && tracking.lastSyncedAt && (
          <View style={styles.gpsPill}>
            <Text style={styles.gpsPillText}>
              📡 GPS synced {tracking.lastSyncedAt.toLocaleTimeString()}
            </Text>
          </View>
        )}
      </View>

      <IncomingRequestModal
        request={incoming.currentRequest}
        distanceToPickupKm={incoming.distanceToPickupKm}
        secondsRemaining={incoming.secondsRemaining}
        accepting={accepting}
        onAccept={(id) => void handleAccept(id)}
        onCounterOffer={(id, fare) => void handleCounterOffer(id, fare)}
        onDecline={incoming.declineCurrent}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  topCard: {
    backgroundColor: COLORS.white,
    padding: SPACING.lg,
    gap: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.md,
  },
  statusTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  statusSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  earningsStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
  },
  earningsLabel: { fontSize: 12, fontWeight: '700', color: COLORS.primaryDark },
  earningsValue: { fontSize: 13, fontWeight: '800', color: COLORS.primaryDark },
  verifyBanner: {
    backgroundColor: COLORS.warningLight,
    padding: SPACING.md,
    borderRadius: RADII.md,
  },
  verifyText: { color: COLORS.warning, fontSize: 12, fontWeight: '700', lineHeight: 18 },
  activeBanner: {
    backgroundColor: COLORS.primary,
    padding: SPACING.md,
    borderRadius: RADII.md,
    alignItems: 'center',
  },
  activeBannerText: { color: COLORS.white, fontWeight: '800', fontSize: 14 },
  mapWrap: { flex: 1 },
  gpsPill: {
    position: 'absolute',
    bottom: SPACING.lg,
    alignSelf: 'center',
    backgroundColor: COLORS.white,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADII.full,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  gpsPillText: { fontSize: 12, fontWeight: '600', color: COLORS.text },
});
