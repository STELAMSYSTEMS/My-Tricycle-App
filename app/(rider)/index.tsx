import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/hooks/useAuth';
import { useLocation } from '../../src/hooks/useLocation';
import { useNearbyDrivers } from '../../src/hooks/useNearbyDrivers';
import { MapCanvas } from '../../src/components/MapCanvas';
import { DraggableBottomSheet } from '../../src/components/DraggableBottomSheet';
import { FareBreakdownCard } from '../../src/components/FareBreakdownCard';
import { ErrorBanner } from '../../src/components/StateViews';
import {
  estimateRoute,
  reverseGeocode,
  reverseGeocodeDetails,
} from '../../src/services/geocodingService';
import {
  estimateFare,
  getActiveRideForUser,
  requestRide,
} from '../../src/services/rideService';
import { formatCurrency } from '../../src/lib/geo';
import { COLORS, RADII, SPACING } from '../../src/lib/theme';
import type { FareEstimateResult, Ride } from '../../src/types/database';
import type { Coordinates, PlaceSelection, RouteEstimate } from '../../src/types/ride';

const BRAND_GREEN = '#0E8A54';

export default function RiderHomeScreen() {
  const router = useRouter();
  const routeParams = useLocalSearchParams<{
    selectedTarget?: string;
    selectedAddress?: string;
    selectedLat?: string;
    selectedLng?: string;
    useCurrentGps?: string;
    pickOnMapTarget?: string;
    selectionTs?: string;
  }>();

  const { user } = useAuth();
  const location = useLocation();
  const { drivers: nearbyDrivers } = useNearbyDrivers(location.coords, 5);

  const [activeRide, setActiveRide] = useState<Ride | null>(null);
  const [pickup, setPickup] = useState<PlaceSelection | null>(null);
  const [isCustomPickup, setIsCustomPickup] = useState(false);
  const [locatingPickup, setLocatingPickup] = useState(false);

  const [dropoff, setDropoff] = useState<PlaceSelection | null>(null);
  const [passengerCount, setPassengerCount] = useState(1);

  const [pickMode, setPickMode] = useState<'pickup' | 'dropoff' | null>(null);
  const [pinCoords, setPinCoords] = useState<Coordinates>(location.coords);
  const lastProcessedTsRef = useRef<string>('');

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

  // Populate pickup with current GPS location by default (until user picks a custom pickup)
  const syncPickupToCoords = useCallback(async (coords: Coordinates) => {
    setLocatingPickup(true);
    setPickup((prev) => ({
      address: prev?.address || 'Current location',
      latitude: coords.latitude,
      longitude: coords.longitude,
    }));
    try {
      const details = await reverseGeocodeDetails(coords);
      setPickup({
        address: details.address,
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
    } finally {
      setLocatingPickup(false);
    }
  }, []);

  // Apply location selection returned via Expo Router params from /(rider)/select-location
  useEffect(() => {
    const ts = routeParams.selectionTs;
    if (!ts || ts === lastProcessedTsRef.current) return;
    lastProcessedTsRef.current = ts;

    if (routeParams.pickOnMapTarget === 'pickup' || routeParams.pickOnMapTarget === 'dropoff') {
      const lat = Number(routeParams.selectedLat);
      const lng = Number(routeParams.selectedLng);
      setPinCoords(
        Number.isFinite(lat) && Number.isFinite(lng)
          ? { latitude: lat, longitude: lng }
          : location.coords
      );
      setPickMode(routeParams.pickOnMapTarget);
      return;
    }

    if (routeParams.useCurrentGps === '1') {
      setIsCustomPickup(false);
      const lat = Number(routeParams.selectedLat);
      const lng = Number(routeParams.selectedLng);
      void syncPickupToCoords(
        Number.isFinite(lat) && Number.isFinite(lng)
          ? { latitude: lat, longitude: lng }
          : location.coords
      );
      return;
    }

    if (routeParams.selectedTarget && routeParams.selectedAddress) {
      const lat = Number(routeParams.selectedLat);
      const lng = Number(routeParams.selectedLng);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        const place: PlaceSelection = {
          address: routeParams.selectedAddress,
          latitude: lat,
          longitude: lng,
        };
        if (routeParams.selectedTarget === 'pickup') {
          setIsCustomPickup(true);
          setPickup(place);
        } else if (routeParams.selectedTarget === 'dropoff') {
          setDropoff(place);
        }
      }
    }
  }, [
    routeParams.selectionTs,
    routeParams.pickOnMapTarget,
    routeParams.useCurrentGps,
    routeParams.selectedTarget,
    routeParams.selectedAddress,
    routeParams.selectedLat,
    routeParams.selectedLng,
    location.coords,
    syncPickupToCoords,
  ]);

  const openLocationSearch = (target: 'pickup' | 'dropoff') => {
    router.push({
      pathname: '/(rider)/select-location',
      params: {
        target,
        lat: String(location.coords.latitude),
        lng: String(location.coords.longitude),
      },
    });
  };

  useEffect(() => {
    if (isCustomPickup) return;
    if (location.hasLiveFix) {
      void syncPickupToCoords(location.coords);
    }
  }, [
    isCustomPickup,
    location.hasLiveFix,
    location.coords.latitude,
    location.coords.longitude,
    syncPickupToCoords,
  ]);

  const handleResetToCurrentLocation = useCallback(async () => {
    setIsCustomPickup(false);
    const fresh = await location.requestAndFetch();
    const target = fresh ?? location.coords;
    await syncPickupToCoords(target);
  }, [location, syncPickupToCoords]);

  // Recompute route & verified fare whenever pickup, dropoff, or passengerCount changes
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
      setIsCustomPickup(true);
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

  const pickupDisplayText = locatingPickup && !pickup
    ? 'Detecting current location...'
    : pickup
      ? pickup.address
      : 'Current location';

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
            <View style={styles.liveDot} />
            <Text style={styles.nearbyPillText}>
              {nearbyDrivers.length} online {nearbyDrivers.length === 1 ? 'keke' : 'kekes'} nearby
            </Text>
          </View>

          {activeRide && (
            <Pressable
              style={styles.activeRideBanner}
              onPress={() => router.push(`/(rider)/trip/${activeRide.id}`)}
            >
              <Ionicons name="navigate-circle" size={18} color={COLORS.white} />
              <Text style={styles.activeRideText}>Active trip in progress — Tap to track</Text>
              <Ionicons name="chevron-forward" size={16} color={COLORS.white} />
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
        <DraggableBottomSheet initialRatio={0.46} minRatio={0.22} maxRatio={0.88}>
          {/* Modern Sheet Header */}
          <View style={styles.sheetHeader}>
            <View>
              <Text style={styles.sheetTitle}>Where to?</Text>
              <Text style={styles.sheetSubtitle}>
                {isCustomPickup ? 'Custom pickup selected' : 'Using your current GPS location'}
              </Text>
            </View>
            <Pressable
              style={styles.gpsChip}
              onPress={() => void handleResetToCurrentLocation()}
              hitSlop={8}
            >
              <Ionicons name="locate" size={15} color={BRAND_GREEN} />
              <Text style={styles.gpsChipText}>My GPS</Text>
            </Pressable>
          </View>

          {error && <ErrorBanner message={error} />}

          {/* Connected Pickup & Drop-off Timeline Card */}
          <View style={styles.routeCard}>
            <View style={styles.timelineCol}>
              <View style={styles.pickupDotOuter}>
                <View style={styles.pickupDotInner} />
              </View>
              <View style={styles.timelineLine} />
              <View style={styles.dropoffSquare} />
            </View>

            <View style={styles.inputsCol}>
              <Pressable
                style={({ pressed }) => [styles.routeRow, pressed && styles.routeRowPressed]}
                onPress={() => openLocationSearch('pickup')}
              >
                <View style={styles.routeTextWrap}>
                  <Text style={styles.routeLabel}>
                    {isCustomPickup ? 'PICKUP' : 'PICKUP • CURRENT LOCATION'}
                  </Text>
                  <Text style={styles.routeValue} numberOfLines={1}>
                    {pickupDisplayText}
                  </Text>
                </View>
                {locatingPickup ? (
                  <ActivityIndicator size="small" color={BRAND_GREEN} />
                ) : (
                  <Ionicons name="create-outline" size={18} color={COLORS.textMuted} />
                )}
              </Pressable>

              <View style={styles.routeDivider} />

              <Pressable
                style={({ pressed }) => [styles.routeRow, pressed && styles.routeRowPressed]}
                onPress={() => openLocationSearch('dropoff')}
              >
                <View style={styles.routeTextWrap}>
                  <Text style={styles.routeLabel}>DESTINATION</Text>
                  <Text
                    style={[styles.routeValue, !dropoff && styles.routePlaceholder]}
                    numberOfLines={1}
                  >
                    {dropoff ? dropoff.address : 'Enter destination or pin on map'}
                  </Text>
                </View>
                {dropoff ? (
                  <Pressable
                    onPress={() => setDropoff(null)}
                    hitSlop={10}
                    accessibilityLabel="Clear destination"
                  >
                    <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
                  </Pressable>
                ) : (
                  <Ionicons name="search" size={18} color={BRAND_GREEN} />
                )}
              </Pressable>
            </View>
          </View>

          {/* Passenger Segmented Selector */}
          <View style={styles.paxCard}>
            <View style={styles.paxLeft}>
              <View style={styles.paxIconCircle}>
                <Ionicons name="people-outline" size={18} color={BRAND_GREEN} />
              </View>
              <View>
                <Text style={styles.paxTitle}>Passengers</Text>
                <Text style={styles.paxSub}>Standard keke fits up to 4</Text>
              </View>
            </View>

            <View style={styles.paxSegment}>
              {[1, 2, 3, 4].map((count) => {
                const active = passengerCount === count;
                return (
                  <Pressable
                    key={count}
                    style={[styles.paxBtn, active && styles.paxBtnActive]}
                    onPress={() => setPassengerCount(count)}
                  >
                    <Text style={[styles.paxBtnText, active && styles.paxBtnTextActive]}>
                      {count}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {calculating && (
            <View style={styles.calcRow}>
              <ActivityIndicator size="small" color={BRAND_GREEN} />
              <Text style={styles.calcText}>Calculating route & live fare...</Text>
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

          {/* Primary CTA */}
          <Pressable
            style={({ pressed }) => [
              styles.bookBtn,
              (!pickup || !dropoff || !fareEstimate || booking) && styles.bookBtnDisabled,
              pressed && styles.bookBtnPressed,
            ]}
            disabled={!pickup || !dropoff || !fareEstimate || booking}
            onPress={() => void handleRequestRide()}
          >
            {booking ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <View style={styles.bookBtnInner}>
                <Text style={styles.bookBtnText}>
                  {fareEstimate
                    ? `Request Tricycle • ${formatCurrency(fareEstimate.total_fare)}`
                    : 'Request Tricycle'}
                </Text>
                <Ionicons name="arrow-forward" size={18} color={COLORS.white} />
              </View>
            )}
          </Pressable>
        </DraggableBottomSheet>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  mapContainer: { flex: 1 },
  topOverlay: {
    position: 'absolute',
    top: SPACING.md,
    left: SPACING.md,
    right: SPACING.md,
    gap: SPACING.sm,
  },
  nearbyPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.white,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.full,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: BRAND_GREEN,
  },
  nearbyPillText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  activeRideBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    backgroundColor: BRAND_GREEN,
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    borderRadius: 14,
  },
  activeRideText: { flex: 1, color: COLORS.white, fontWeight: '700', fontSize: 13 },

  // Modern Sheet Content
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  sheetTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#111827',
    letterSpacing: -0.4,
  },
  sheetSubtitle: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 1,
  },
  gpsChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E7F5EE',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.full,
  },
  gpsChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: BRAND_GREEN,
  },

  // Connected Route Timeline Card
  routeCard: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingVertical: 6,
    paddingRight: 12,
    paddingLeft: 14,
  },
  timelineCol: {
    width: 22,
    alignItems: 'center',
    paddingVertical: 18,
    marginRight: 10,
  },
  pickupDotOuter: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#D1FAE5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickupDotInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: BRAND_GREEN,
  },
  timelineLine: {
    flex: 1,
    width: 2,
    backgroundColor: '#CBD5E1',
    marginVertical: 4,
  },
  dropoffSquare: {
    width: 10,
    height: 10,
    borderRadius: 3,
    backgroundColor: COLORS.danger,
  },
  inputsCol: {
    flex: 1,
  },
  routeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    gap: 8,
  },
  routeRowPressed: {
    opacity: 0.7,
  },
  routeTextWrap: {
    flex: 1,
  },
  routeLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#6B7280',
    letterSpacing: 0.7,
  },
  routeValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    marginTop: 2,
  },
  routePlaceholder: {
    color: '#9CA3AF',
    fontWeight: '500',
  },
  routeDivider: {
    height: 1,
    backgroundColor: '#E5E7EB',
  },

  // Passenger Selector
  paxCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  paxLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  paxIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E7F5EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  paxTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  paxSub: {
    fontSize: 11,
    color: '#6B7280',
  },
  paxSegment: {
    flexDirection: 'row',
    backgroundColor: '#E5E7EB',
    borderRadius: 12,
    padding: 3,
    gap: 2,
  },
  paxBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paxBtnActive: {
    backgroundColor: COLORS.white,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  paxBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4B5563',
  },
  paxBtnTextActive: {
    color: BRAND_GREEN,
  },

  calcRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: 6,
  },
  calcText: { fontSize: 13, color: COLORS.textSecondary },

  // Primary CTA
  bookBtn: {
    backgroundColor: BRAND_GREEN,
    borderRadius: 14,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    shadowColor: BRAND_GREEN,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 4,
  },
  bookBtnDisabled: { opacity: 0.45, shadowOpacity: 0 },
  bookBtnPressed: { opacity: 0.9 },
  bookBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bookBtnText: { color: COLORS.white, fontWeight: '800', fontSize: 16 },

  // Pin Confirmation Bar
  pinBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.white,
    padding: SPACING.lg,
    gap: SPACING.md,
    borderTopLeftRadius: RADII.xl,
    borderTopRightRadius: RADII.xl,
    borderTopWidth: 1,
    borderColor: COLORS.border,
  },
  pinBarTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, textAlign: 'center' },
  pinBarActions: { flexDirection: 'row', gap: SPACING.md },
  secondaryBtn: {
    flex: 1,
    paddingVertical: SPACING.md,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
  },
  secondaryBtnText: { fontWeight: '700', color: COLORS.textSecondary },
  primaryBtn: {
    flex: 2,
    paddingVertical: SPACING.md,
    borderRadius: 12,
    backgroundColor: BRAND_GREEN,
    alignItems: 'center',
  },
  primaryBtnText: { fontWeight: '800', color: COLORS.white },
});
