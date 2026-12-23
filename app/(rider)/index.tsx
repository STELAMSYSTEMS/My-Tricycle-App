import React, { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useAuth } from '../../src/hooks/useAuth';
import { useLocation } from '../../src/hooks/useLocation';
import { useNearbyDrivers } from '../../src/hooks/useNearbyDrivers';
import { MapCanvas } from '../../src/components/MapCanvas';
import { LocationSearchModal } from '../../src/components/LocationSearchModal';
import { FareBreakdownCard } from '../../src/components/FareBreakdownCard';
import { ErrorBanner } from '../../src/components/StateViews';
import { estimateRoute, reverseGeocode } from '../../src/services/geocodingService';
import {
  estimateFare,
  getActiveRideForUser,
  requestRide,
} from '../../src/services/rideService';
import { COLORS, RADII, SPACING } from '../../src/lib/theme';
import type { FareEstimateResult, Ride } from '../../src/types/database';
import type { Coordinates, PlaceSelection, RouteEstimate } from '../../src/types/ride';

export default function RiderHomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const location = useLocation();
  const { drivers: nearbyDrivers } = useNearbyDrivers(location.coords, 5);

  const [activeRide, setActiveRide] = useState<Ride | null>(null);
  const [pickup, setPickup] = useState<PlaceSelection | null>(null);
  const [dropoff, setDropoff] = useState<PlaceSelection | null>(null);
  const [passengerCount, setPassengerCount] = useState(1);

  const [searchTarget, setSearchTarget] = useState<'pickup' | 'dropoff' | null>(null);
  const [pickMode, setPickMode] = useState<'pickup' | 'dropoff' | null>(null);
  const [pinCoords, setPinCoords] = useState<Coordinates>(location.coords);

  const [routeEstimate, setRouteEstimate] = useState<RouteEstimate | null>(null);
  const [fareEstimate, setFareEstimate] = useState<FareEstimateResult | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Check if rider already has an active ride
  useEffect(() => {
    if (!user?.id) return;
    getActiveRideForUser(user.id, 'rider')
      .then((ride) => setActiveRide(ride))
      .catch(() => {});
  }, [user?.id]);

  // Auto-populate pickup with current GPS fix once available
  useEffect(() => {
    if (location.hasLiveFix && !pickup) {
      reverseGeocode(location.coords).then((address) => {
        setPickup({
          address,
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
        });
      });
    }
  }, [location.hasLiveFix, location.coords.latitude, location.coords.longitude, pickup]);

  // Recompute route & server-verified fare whenever pickup, dropoff, or passengerCount changes
  useEffect(() => {
    if (!pickup || !dropoff) {
      setRouteEstimate(null);
      setFareEstimate(null);
      return;
    }

    let cancelled = false;
    setCalculating(true);
    setError(null);

    (async () => {
      try {
        const route = await estimateRoute(
          { latitude: pickup.latitude, longitude: pickup.longitude },
          { latitude: dropoff.latitude, longitude: dropoff.longitude }
        );
        if (cancelled) return;
        setRouteEstimate(route);

        const fare = await estimateFare(route.distanceKm, route.durationMin, passengerCount);
        if (!cancelled) {
          setFareEstimate(fare);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to calculate fare');
        }
      } finally {
        if (!cancelled) setCalculating(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    pickup?.latitude,
    pickup?.longitude,
    dropoff?.latitude,
    dropoff?.longitude,
    passengerCount,
  ]);

  const confirmPinSelection = async () => {
    if (!pickMode) return;
    const address = await reverseGeocode(pinCoords);
    const place: PlaceSelection = {
      address,
      latitude: pinCoords.latitude,
      longitude: pinCoords.longitude,
    };
    if (pickMode === 'pickup') {
      setPickup(place);
    } else {
      setDropoff(place);
    }
    setPickMode(null);
  };

  const handleRequestRide = async () => {
    if (!pickup || !dropoff || !routeEstimate) return;
    setBooking(true);
    setError(null);
    try {
      const created = await requestRide({
        pickupLat: pickup.latitude,
        pickupLng: pickup.longitude,
        pickupAddress: pickup.address,
        dropoffLat: dropoff.latitude,
        dropoffLng: dropoff.longitude,
        dropoffAddress: dropoff.address,
        distanceKm: routeEstimate.distanceKm,
        durationMin: routeEstimate.durationMin,
        passengerCount,
      });
      setActiveRide(created);
      router.push(`/(rider)/trip/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not request tricycle');
    } finally {
      setBooking(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.mapContainer}>
        <MapCanvas
          center={pickMode ? pinCoords : location.coords}
          pickup={pickup ? { latitude: pickup.latitude, longitude: pickup.longitude } : null}
          dropoff={dropoff ? { latitude: dropoff.latitude, longitude: dropoff.longitude } : null}
          nearbyDrivers={nearbyDrivers}
          polyline={routeEstimate?.polyline ?? []}
          pickMode={pickMode}
          onCenterChange={setPinCoords}
        />

        <View style={styles.topOverlay}>
          <View style={styles.nearbyPill}>
            <Text style={styles.nearbyPillText}>
              🛺 {nearbyDrivers.length} online {nearbyDrivers.length === 1 ? 'trike' : 'trikes'} nearby
            </Text>
          </View>

          {activeRide && (
            <Pressable
              style={styles.activeRideBanner}
              onPress={() => router.push(`/(rider)/trip/${activeRide.id}`)}
            >
              <Text style={styles.activeRideText}>Active trip in progress — Tap to view →</Text>
            </Pressable>
          )}

          {location.error && (
            <ErrorBanner message={location.error} onRetry={() => void location.requestAndFetch()} />
          )}
        </View>
      </View>

      {pickMode ? (
        <View style={styles.pinBar}>
          <Text style={styles.pinBarTitle}>
            Confirm {pickMode === 'pickup' ? 'Pickup' : 'Drop-off'} Pin
          </Text>
          <View style={styles.pinBarActions}>
            <Pressable style={styles.secondaryBtn} onPress={() => setPickMode(null)}>
              <Text style={styles.secondaryBtnText}>Cancel</Text>
            </Pressable>
            <Pressable style={styles.primaryBtn} onPress={() => void confirmPinSelection()}>
              <Text style={styles.primaryBtnText}>Use This Location</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent}>
          {error && <ErrorBanner message={error} />}

          <Pressable style={styles.locationField} onPress={() => setSearchTarget('pickup')}>
            <Text style={styles.fieldLabel}>PICKUP</Text>
            <Text style={styles.fieldValue} numberOfLines={1}>
              {pickup ? pickup.address : 'Set pickup location'}
            </Text>
          </Pressable>

          <Pressable style={styles.locationField} onPress={() => setSearchTarget('dropoff')}>
            <Text style={styles.fieldLabel}>DROP-OFF</Text>
            <Text style={styles.fieldValue} numberOfLines={1}>
              {dropoff ? dropoff.address : 'Where are you going?'}
            </Text>
          </Pressable>

          <View style={styles.paxRow}>
            <Text style={styles.paxLabel}>Passengers</Text>
            <View style={styles.paxControls}>
              {[1, 2, 3, 4].map((count) => (
                <Pressable
                  key={count}
                  style={[styles.paxChip, passengerCount === count && styles.paxChipActive]}
                  onPress={() => setPassengerCount(count)}
                >
                  <Text
                    style={[
                      styles.paxChipText,
                      passengerCount === count && styles.paxChipTextActive,
                    ]}
                  >
                    {count}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {calculating && (
            <View style={styles.calcRow}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text style={styles.calcText}>Calculating route & verified fare...</Text>
            </View>
          )}

          {fareEstimate && routeEstimate && !calculating && (
            <FareBreakdownCard
              estimate={fareEstimate}
              distanceKm={routeEstimate.distanceKm}
              durationMin={routeEstimate.durationMin}
              passengerCount={passengerCount}
            />
          )}

          <Pressable
            style={[
              styles.bookBtn,
              (!pickup || !dropoff || !fareEstimate || booking) && styles.bookBtnDisabled,
            ]}
            disabled={!pickup || !dropoff || !fareEstimate || booking}
            onPress={() => void handleRequestRide()}
          >
            {booking ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.bookBtnText}>Request Tricycle</Text>
            )}
          </Pressable>
        </ScrollView>
      )}

      <LocationSearchModal
        visible={searchTarget !== null}
        title={searchTarget === 'pickup' ? 'Select Pickup' : 'Select Destination'}
        near={location.coords}
        onSelect={(place) => {
          if (searchTarget === 'pickup') setPickup(place);
          else setDropoff(place);
        }}
        onPickOnMap={() => {
          const target = searchTarget;
          setSearchTarget(null);
          if (target) {
            setPinCoords(
              target === 'pickup' && pickup
                ? { latitude: pickup.latitude, longitude: pickup.longitude }
                : location.coords
            );
            setPickMode(target);
          }
        }}
        onClose={() => setSearchTarget(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  mapContainer: { flex: 1, minHeight: 240 },
  topOverlay: {
    position: 'absolute',
    top: SPACING.md,
    left: SPACING.md,
    right: SPACING.md,
    gap: SPACING.sm,
  },
  nearbyPill: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.white,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADII.full,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  nearbyPillText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  activeRideBanner: {
    backgroundColor: COLORS.primary,
    padding: SPACING.md,
    borderRadius: RADII.md,
  },
  activeRideText: { color: COLORS.white, fontWeight: '800', fontSize: 13 },
  sheet: {
    maxHeight: '52%',
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADII.xl,
    borderTopRightRadius: RADII.xl,
    borderTopWidth: 1,
    borderColor: COLORS.border,
  },
  sheetContent: {
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  locationField: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  fieldLabel: { fontSize: 10, fontWeight: '800', color: COLORS.textMuted, letterSpacing: 0.8 },
  fieldValue: { fontSize: 14, fontWeight: '600', color: COLORS.text, marginTop: 2 },
  paxRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  paxLabel: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  paxControls: { flexDirection: 'row', gap: SPACING.xs },
  paxChip: {
    width: 34,
    height: 34,
    borderRadius: RADII.full,
    backgroundColor: COLORS.surfaceMuted,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  paxChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  paxChipText: { fontWeight: '700', color: COLORS.text },
  paxChipTextActive: { color: COLORS.white },
  calcRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, paddingVertical: 6 },
  calcText: { fontSize: 13, color: COLORS.textSecondary },
  bookBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    marginTop: SPACING.xs,
  },
  bookBtnDisabled: { opacity: 0.45 },
  bookBtnText: { color: COLORS.white, fontWeight: '800', fontSize: 16 },
  pinBar: {
    backgroundColor: COLORS.white,
    padding: SPACING.lg,
    gap: SPACING.md,
    borderTopWidth: 1,
    borderColor: COLORS.border,
  },
  pinBarTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, textAlign: 'center' },
  pinBarActions: { flexDirection: 'row', gap: SPACING.md },
  secondaryBtn: {
    flex: 1,
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
  },
  secondaryBtnText: { fontWeight: '700', color: COLORS.textSecondary },
  primaryBtn: {
    flex: 2,
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
  },
  primaryBtnText: { fontWeight: '800', color: COLORS.white },
});
