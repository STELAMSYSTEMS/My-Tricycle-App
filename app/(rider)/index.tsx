import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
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
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/hooks/useAuth';
import { useLocation } from '../../src/hooks/useLocation';
import { useNearbyDrivers } from '../../src/hooks/useNearbyDrivers';
import { MapCanvas } from '../../src/components/MapCanvas';
import { DraggableBottomSheet } from '../../src/components/DraggableBottomSheet';
import { FareBreakdownCard } from '../../src/components/FareBreakdownCard';
import { DrawerMenuButton, useRiderDrawer } from '../../src/components/RiderDrawerContext';
import { ErrorBanner } from '../../src/components/StateViews';
import {
  estimateRoute,
  reverseGeocode,
  reverseGeocodeDetails,
} from '../../src/services/geocodingService';
import {
  DEFAULT_FARE_RULE,
  getActiveFareRule,
  getActiveRideForUser,
  requestRide,
} from '../../src/services/rideService';
import { getOrCreateWallet } from '../../src/services/walletService';
import { listFavoriteDrivers } from '../../src/services/favoriteDriverService';
import {
  computeLocalFareEstimate,
  estimateFallbackDurationMin,
  estimatePickupEtaMin,
  formatCurrency,
  getOfferStrength,
  haversineKm,
  isNightHours,
} from '../../src/lib/geo';
import { getSuggestedLandmarks } from '../../src/lib/landmarks';
import { COLORS, RADII, SPACING } from '../../src/lib/theme';
import type {
  FareEstimateResult,
  FareRule,
  PaymentMethod,
  Ride,
  RideMode,
} from '../../src/types/database';
import {
  RIDE_MODE_META,
  WEEKDAY_OPTIONS,
  type Coordinates,
  type PlaceSelection,
  type RouteEstimate,
} from '../../src/types/ride';

const BRAND_GREEN = '#0E8A54';

interface SavedShortcut {
  id: 'home' | 'work' | 'school';
  label: string;
  icon: 'home-outline' | 'briefcase-outline' | 'school-outline';
  place: PlaceSelection;
}

const DEFAULT_SHORTCUTS: SavedShortcut[] = [
  {
    id: 'home',
    label: 'Home',
    icon: 'home-outline',
    place: {
      address: 'Ugbor Junction, GRA, Benin City, Edo State, Nigeria',
      latitude: 6.2787,
      longitude: 5.6059,
    },
  },
  {
    id: 'work',
    label: 'Work',
    icon: 'briefcase-outline',
    place: {
      address: 'Ring Road (Oba Ovonramwen Square), Oredo, Benin City, Edo State, Nigeria',
      latitude: 6.335,
      longitude: 5.6275,
    },
  },
  {
    id: 'school',
    label: 'School',
    icon: 'school-outline',
    place: {
      address: 'University of Benin Main Gate, Ugbowo, Benin City, Edo State, Nigeria',
      latitude: 6.3988,
      longitude: 5.6119,
    },
  },
];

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
    mode?: string;
    openSchedule?: string;
    drawerActionTs?: string;
  }>();

  const { user } = useAuth();
  const { registerBookActions } = useRiderDrawer();
  const location = useLocation();
  const { drivers: nearbyDrivers } = useNearbyDrivers(location.coords, 5);

  const [activeRide, setActiveRide] = useState<Ride | null>(null);
  const [fareRule, setFareRule] = useState<FareRule>(DEFAULT_FARE_RULE);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [favoriteDriverIds, setFavoriteDriverIds] = useState<Set<string>>(new Set());

  const [pickup, setPickup] = useState<PlaceSelection | null>(null);
  const [isCustomPickup, setIsCustomPickup] = useState(false);
  const [locatingPickup, setLocatingPickup] = useState(false);
  const [dropoff, setDropoff] = useState<PlaceSelection | null>(null);

  const [passengerCount, setPassengerCount] = useState(1);
  const [rideMode, setRideMode] = useState<RideMode>('charter');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [offeredFare, setOfferedFare] = useState<number | null>(null);

  // Keke Send (Parcel Delivery) fields
  const [packageNote, setPackageNote] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');

  // Schedule / Repeat Commute fields
  const [isScheduled, setIsScheduled] = useState(false);
  const [schedulePreset, setSchedulePreset] = useState<'30m' | '1h' | 'tmrw'>('tmrw');
  const [repeatDays, setRepeatDays] = useState<string[]>([]);

  // Map / UI state
  const [pickMode, setPickMode] = useState<'pickup' | 'dropoff' | null>(null);
  const [pinCoords, setPinCoords] = useState<Coordinates>(location.coords);
  const lastProcessedTsRef = useRef<string>('');
  const [sheetSnapTarget, setSheetSnapTarget] = useState<number | null>(null);
  const [sheetSnapTrigger, setSheetSnapTrigger] = useState(0);

  const [routeEstimate, setRouteEstimate] = useState<RouteEstimate | null>(null);
  const [isFallbackRoute, setIsFallbackRoute] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastDrawerTsRef = useRef<string>('');

  // Register drawer actions so side menu works from any rider screen
  useEffect(() => {
    registerBookActions({
      onSelectMode: (mode) => setRideMode(mode),
      onOpenSchedule: () => {
        setIsScheduled(true);
        setSheetSnapTarget(2);
        setSheetSnapTrigger((n) => n + 1);
      },
    });
  }, [registerBookActions]);

  // Also apply drawer route params when navigated back from another tab
  useEffect(() => {
    const ts = routeParams.drawerActionTs;
    if (!ts || ts === lastDrawerTsRef.current) return;
    lastDrawerTsRef.current = ts;
    if (
      routeParams.mode === 'charter' ||
      routeParams.mode === 'shared' ||
      routeParams.mode === 'delivery'
    ) {
      setRideMode(routeParams.mode);
    }
    if (routeParams.openSchedule === '1') {
      setIsScheduled(true);
      setSheetSnapTarget(2);
      setSheetSnapTrigger((n) => n + 1);
    }
  }, [routeParams.drawerActionTs, routeParams.mode, routeParams.openSchedule]);

  const suggestedLandmarks = useMemo(
    () => getSuggestedLandmarks(location.coords, 8),
    [location.coords.latitude, location.coords.longitude]
  );

  // Load active ride, fare rule, wallet balance, and favorite drivers
  useEffect(() => {
    getActiveFareRule()
      .then((rule) => setFareRule(rule))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    getActiveRideForUser(user.id, 'rider')
      .then((ride) => setActiveRide(ride))
      .catch(() => {});
    getOrCreateWallet(user.id)
      .then((w) => setWalletBalance(w.balance))
      .catch(() => {});
    listFavoriteDrivers(user.id)
      .then((list) => setFavoriteDriverIds(new Set(list.map((f) => f.driver_id))))
      .catch(() => {});
  }, [user?.id]);

  // Nearest-driver ETA & Favorite Driver online indicator
  const nearestEtaMin = useMemo(() => {
    if (nearbyDrivers.length === 0) return null;
    const closest = nearbyDrivers[0];
    return estimatePickupEtaMin(closest.distance_km);
  }, [nearbyDrivers]);

  const favoriteOnlineCount = useMemo(() => {
    if (favoriteDriverIds.size === 0 || nearbyDrivers.length === 0) return 0;
    return nearbyDrivers.filter((d) => favoriteDriverIds.has(d.user_id)).length;
  }, [favoriteDriverIds, nearbyDrivers]);

  // Populate pickup with current GPS location by default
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

  // Trigger progressive disclosure when a destination is selected or cleared
  useEffect(() => {
    if (dropoff) {
      setSheetSnapTarget(2); // Expand to reveal live pricing & controls
      setSheetSnapTrigger((n) => n + 1);
    } else {
      setSheetSnapTarget(1); // Return to compact mid height
      setSheetSnapTrigger((n) => n + 1);
    }
  }, [Boolean(dropoff)]);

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

  const handleSwapLocations = () => {
    if (!pickup || !dropoff) return;
    const prevPickup = pickup;
    const prevDropoff = dropoff;
    setIsCustomPickup(true);
    setPickup(prevDropoff);
    setDropoff(prevPickup);
  };

  // Compute route with graceful offline Haversine fallback
  useEffect(() => {
    if (!pickup || !dropoff) {
      setRouteEstimate(null);
      setOfferedFare(null);
      setIsFallbackRoute(false);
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
        if (!cancelled) {
          setRouteEstimate(route);
          setIsFallbackRoute(false);
        }
      } catch {
        if (!cancelled) {
          const straight = haversineKm(
            { latitude: pickup.latitude, longitude: pickup.longitude },
            { latitude: dropoff.latitude, longitude: dropoff.longitude }
          );
          const distKm = Math.max(0.3, Number((straight * 1.2).toFixed(2)));
          setRouteEstimate({
            distanceKm: distKm,
            durationMin: estimateFallbackDurationMin(distKm),
            polyline: [
              { latitude: pickup.latitude, longitude: pickup.longitude },
              { latitude: dropoff.latitude, longitude: dropoff.longitude },
            ],
          });
          setIsFallbackRoute(true);
        }
      } finally {
        if (!cancelled) setCalculating(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pickup?.latitude, pickup?.longitude, dropoff?.latitude, dropoff?.longitude]);

  // Compute live prices for ALL 3 modes in parallel (Drop / Along / Send)
  const modeQuotes = useMemo<Record<RideMode, FareEstimateResult> | null>(() => {
    if (!routeEstimate) return null;
    const night = isNightHours();
    return {
      charter: computeLocalFareEstimate(
        fareRule,
        routeEstimate.distanceKm,
        routeEstimate.durationMin,
        passengerCount,
        night,
        'charter'
      ),
      shared: computeLocalFareEstimate(
        fareRule,
        routeEstimate.distanceKm,
        routeEstimate.durationMin,
        passengerCount,
        night,
        'shared'
      ),
      delivery: computeLocalFareEstimate(
        fareRule,
        routeEstimate.distanceKm,
        routeEstimate.durationMin,
        1,
        night,
        'delivery'
      ),
    };
  }, [routeEstimate, fareRule, passengerCount]);

  const fareEstimate = modeQuotes ? modeQuotes[rideMode] : null;

  // Reset offered fare whenever suggested fare changes
  useEffect(() => {
    if (fareEstimate) {
      setOfferedFare(fareEstimate.total_fare);
    }
  }, [fareEstimate?.total_fare, rideMode]);

  const activeTotalFare = offeredFare ?? fareEstimate?.total_fare ?? 0;

  const offerStrength = useMemo(() => {
    if (!fareEstimate) return null;
    return getOfferStrength(activeTotalFare, fareEstimate.total_fare);
  }, [activeTotalFare, fareEstimate]);

  const hasInsufficientWallet =
    paymentMethod === 'wallet' &&
    fareEstimate !== null &&
    walletBalance !== null &&
    walletBalance < activeTotalFare;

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

  const handleAdjustOffer = (delta: number) => {
    if (!fareEstimate) return;
    const minOffer = Math.max(100, Math.round(fareEstimate.minimum_fare * 0.7));
    const current = offeredFare ?? fareEstimate.total_fare;
    setOfferedFare(Math.max(minOffer, Math.round(current + delta)));
  };

  const toggleRepeatDay = (day: string) => {
    setRepeatDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const buildScheduledIso = (): string | null => {
    if (!isScheduled) return null;
    const d = new Date();
    if (schedulePreset === '30m') {
      d.setMinutes(d.getMinutes() + 30);
    } else if (schedulePreset === '1h') {
      d.setHours(d.getHours() + 1);
    } else {
      d.setDate(d.getDate() + 1);
      d.setHours(7, 30, 0, 0);
    }
    return d.toISOString();
  };

  const handleRequestRide = async () => {
    if (!pickup || !dropoff || !routeEstimate || !fareEstimate) return;
    if (rideMode === 'delivery' && !packageNote.trim()) {
      setError('Please describe the package or errand item to send.');
      return;
    }
    if (hasInsufficientWallet) {
      setError('Insufficient wallet balance. Top up your wallet or switch to Cash/Transfer.');
      return;
    }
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
        rideMode,
        offeredFare: activeTotalFare,
        packageNote: rideMode === 'delivery' ? packageNote : null,
        recipientName: rideMode === 'delivery' ? recipientName : null,
        recipientPhone: rideMode === 'delivery' ? recipientPhone : null,
        scheduledFor: buildScheduledIso(),
        repeatDays: isScheduled ? repeatDays : null,
        paymentMethod,
      });
      setActiveRide(created);
      router.push(`/(rider)/trip/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not request tricycle');
    } finally {
      setBooking(false);
    }
  };

  const pickupDisplayText =
    locatingPickup && !pickup
      ? 'Detecting current location...'
      : pickup
        ? pickup.address
        : 'Current location';

  // Sticky Pinned Footer — only shown once a destination is selected
  const stickyFooter = dropoff ? (
    <View style={styles.stickyFooter}>
      <View style={styles.payRow}>
        {(
          [
            { key: 'cash', label: 'Cash', icon: 'cash-outline' as const },
            {
              key: 'wallet',
              label:
                walletBalance !== null
                  ? `Wallet • ${formatCurrency(walletBalance)}`
                  : 'Wallet',
              icon: 'wallet-outline' as const,
            },
            { key: 'transfer', label: 'Transfer', icon: 'swap-horizontal-outline' as const },
          ] as const
        ).map((opt) => {
          const active = paymentMethod === opt.key;
          return (
            <Pressable
              key={opt.key}
              style={[styles.payChip, active && styles.payChipActive]}
              onPress={() => setPaymentMethod(opt.key)}
            >
              <Ionicons
                name={opt.icon}
                size={14}
                color={active ? BRAND_GREEN : '#6B7280'}
              />
              <Text
                style={[styles.payChipText, active && styles.payChipTextActive]}
                numberOfLines={1}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {hasInsufficientWallet && (
        <Pressable
          style={styles.lowBalanceBanner}
          onPress={() => router.push('/(rider)/profile')}
        >
          <Ionicons name="alert-circle" size={16} color={COLORS.danger} />
          <Text style={styles.lowBalanceText}>
            Balance below {formatCurrency(activeTotalFare)} — Tap to top up
          </Text>
          <Ionicons name="chevron-forward" size={15} color={COLORS.danger} />
        </Pressable>
      )}

      <Pressable
        style={({ pressed }) => [
          styles.bookBtn,
          (!pickup || !fareEstimate || booking || hasInsufficientWallet) &&
            styles.bookBtnDisabled,
          pressed && styles.bookBtnPressed,
        ]}
        disabled={!pickup || !fareEstimate || booking || hasInsufficientWallet}
        onPress={() => void handleRequestRide()}
      >
        {booking ? (
          <ActivityIndicator color={COLORS.white} />
        ) : (
          <View style={styles.bookBtnInner}>
            <Text style={styles.bookBtnText}>
              {fareEstimate
                ? `Request ${RIDE_MODE_META[rideMode].shortLabel} • ${formatCurrency(activeTotalFare)}`
                : 'Calculating Fare...'}
            </Text>
            <Ionicons name="arrow-forward" size={18} color={COLORS.white} />
          </View>
        )}
      </Pressable>
    </View>
  ) : undefined;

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
          <View style={styles.topNavRow}>
            <DrawerMenuButton variant="floating" />

            <View style={styles.nearbyPill}>
              <View style={styles.liveDot} />
              <Text style={styles.nearbyPillText}>
                {nearbyDrivers.length} online
                {nearestEtaMin !== null ? ` • ~${nearestEtaMin} min away` : ' kekes nearby'}
              </Text>
            </View>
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
            <ErrorBanner
              message={location.error}
              onRetry={() => void location.requestAndFetch()}
            />
          )}
        </View>

        {/* Floating Recenter GPS FAB */}
        {!pickMode && (
          <Pressable
            style={({ pressed }) => [styles.recenterFab, pressed && styles.menuBtnPressed]}
            onPress={() => void handleResetToCurrentLocation()}
            accessibilityLabel="Recenter to my GPS location"
          >
            <Ionicons name="locate" size={20} color={BRAND_GREEN} />
          </Pressable>
        )}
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
        <DraggableBottomSheet
          initialRatio={0.42}
          minRatio={0.22}
          maxRatio={0.88}
          requestedSnapIndex={sheetSnapTarget}
          snapTrigger={sheetSnapTrigger}
          footer={stickyFooter}
        >
          {/* Sheet Header */}
          <View style={styles.sheetHeader}>
            <View style={styles.sheetTitleRow}>
              <Text style={styles.sheetTitle}>Where to?</Text>
              {!isCustomPickup && location.hasLiveFix ? (
                <View style={styles.liveIconBadge} accessibilityLabel="Live GPS active">
                  <Ionicons name="radio" size={13} color={BRAND_GREEN} />
                </View>
              ) : null}
              {dropoff && routeEstimate ? (
                <Text style={styles.sheetMetaInline}>
                  • {routeEstimate.distanceKm.toFixed(1)} km (~{routeEstimate.durationMin} min
                  {isFallbackRoute ? ' est.' : ''})
                </Text>
              ) : null}
            </View>
            <Pressable
              style={styles.gpsChip}
              onPress={() => void handleResetToCurrentLocation()}
              hitSlop={8}
            >
              <Ionicons name="locate" size={14} color={BRAND_GREEN} />
              <Text style={styles.gpsChipText}>My GPS</Text>
            </Pressable>
          </View>

          {error && <ErrorBanner message={error} />}

          {/* Favorite Drivers Online Trust Banner */}
          {favoriteOnlineCount > 0 && (
            <View style={styles.favOnlineBanner}>
              <Ionicons name="heart" size={14} color={COLORS.danger} />
              <Text style={styles.favOnlineText}>
                {favoriteOnlineCount} of your favorite{' '}
                {favoriteOnlineCount === 1 ? 'driver is' : 'drivers are'} online nearby
              </Text>
            </View>
          )}

          {/* Connected Pickup & Drop-off Timeline Card with Swap (⇅) */}
          <View style={styles.routeCard}>
            <View style={styles.timelineCol}>
              <View style={styles.pickupDotOuter}>
                <View style={styles.pickupDotInner} />
              </View>
              <View style={styles.timelineConnector}>
                <View style={styles.timelineDash} />
                <View style={styles.timelineDash} />
                <View style={styles.timelineDash} />
              </View>
              <View style={styles.dropoffDotOuter}>
                <View style={styles.dropoffSquare} />
              </View>
            </View>

            <View style={styles.inputsCol}>
              <Pressable
                style={({ pressed }) => [styles.routeRow, pressed && styles.routeRowPressed]}
                onPress={() => openLocationSearch('pickup')}
              >
                <View style={styles.routeTextWrap}>
                  <Text style={styles.routeLabel}>
                    {isCustomPickup ? 'PICKUP' : 'PICKUP • LIVE GPS'}
                  </Text>
                  <Text style={styles.routeValue} numberOfLines={1}>
                    {pickupDisplayText}
                  </Text>
                </View>
                {locatingPickup ? (
                  <ActivityIndicator size="small" color={BRAND_GREEN} />
                ) : (
                  <View style={styles.rowIconBadge}>
                    <Ionicons name="create-outline" size={15} color="#64748B" />
                  </View>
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
                    {dropoff ? dropoff.address : 'Where are you going?'}
                  </Text>
                </View>
                {dropoff ? (
                  <Pressable
                    onPress={() => setDropoff(null)}
                    hitSlop={10}
                    accessibilityLabel="Clear destination"
                  >
                    <Ionicons name="close-circle" size={19} color="#94A3B8" />
                  </Pressable>
                ) : (
                  <View style={styles.searchIconBadge}>
                    <Ionicons name="search" size={15} color={BRAND_GREEN} />
                  </View>
                )}
              </Pressable>
            </View>

            {pickup && dropoff && (
              <Pressable
                style={styles.swapBtn}
                onPress={handleSwapLocations}
                hitSlop={8}
                accessibilityLabel="Swap pickup and destination"
              >
                <Ionicons name="swap-vertical" size={16} color={BRAND_GREEN} />
              </Pressable>
            )}
          </View>

          {/* Ride Mode Switcher WITH LIVE PRICES */}
          <View style={styles.modeSwitchRow}>
            {(['charter', 'shared', 'delivery'] as RideMode[]).map((mode) => {
              const active = rideMode === mode;
              const meta = RIDE_MODE_META[mode];
              const livePrice = modeQuotes?.[mode].total_fare;
              return (
                <Pressable
                  key={mode}
                  style={({ pressed }) => [
                    styles.modeCard,
                    active && styles.modeCardActive,
                    pressed && styles.modeCardPressed,
                  ]}
                  onPress={() => setRideMode(mode)}
                >
                  <View style={styles.modeCardTop}>
                    <View
                      style={[
                        styles.modeIconWrap,
                        active ? styles.modeIconWrapActive : styles.modeIconWrapIdle,
                      ]}
                    >
                      <Ionicons
                        name={meta.icon}
                        size={16}
                        color={active ? COLORS.white : BRAND_GREEN}
                      />
                    </View>
                    {active && <View style={styles.modeActiveDot} />}
                  </View>
                  <View style={styles.modeTextBlock}>
                    <Text style={[styles.modeCardTitle, active && styles.modeCardTitleActive]}>
                      {meta.shortLabel}
                    </Text>
                    <Text
                      style={[
                        styles.modeCardPrice,
                        active && styles.modeCardPriceActive,
                        livePrice === undefined && styles.modeCardSub,
                      ]}
                      numberOfLines={1}
                    >
                      {livePrice !== undefined ? formatCurrency(livePrice) : meta.subtitle}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          {/* IDLE STATE (Progressive Disclosure): Saved Places + Quick Landmarks */}
          {!dropoff ? (
            <>
              <View style={styles.shortcutsRow}>
                {DEFAULT_SHORTCUTS.map((sc) => (
                  <Pressable
                    key={sc.id}
                    style={styles.shortcutCard}
                    onPress={() => setDropoff(sc.place)}
                  >
                    <View style={styles.shortcutIcon}>
                      <Ionicons name={sc.icon} size={16} color={BRAND_GREEN} />
                    </View>
                    <Text style={styles.shortcutText}>{sc.label}</Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.landmarksSection}>
                <Text style={styles.landmarksLabel}>POPULAR LANDMARKS</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.landmarksScroll}
                >
                  {suggestedLandmarks.map((landmark) => {
                    const iconName =
                      landmark.category === 'market'
                        ? 'basket-outline'
                        : landmark.category === 'campus'
                          ? 'school-outline'
                          : landmark.category === 'hub'
                            ? 'compass-outline'
                            : 'pin-outline';
                    return (
                      <Pressable
                        key={landmark.id}
                        style={styles.landmarkChip}
                        onPress={() =>
                          setDropoff({
                            address: landmark.address,
                            latitude: landmark.latitude,
                            longitude: landmark.longitude,
                          })
                        }
                      >
                        <Ionicons name={iconName} size={14} color={BRAND_GREEN} />
                        <Text style={styles.landmarkChipText}>{landmark.shortName}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            </>
          ) : (
            /* QUOTE STATE: Reveal Fare Details, Offer Strength, Passengers/Parcel, Schedule */
            <>
              {calculating && (
                <View style={styles.calcRow}>
                  <ActivityIndicator size="small" color={BRAND_GREEN} />
                  <Text style={styles.calcText}>Calculating live route & fares...</Text>
                </View>
              )}

              {rideMode === 'delivery' ? (
                <View style={styles.packageCard}>
                  <Text style={styles.packageTitle}>📦 Package / Errand Details</Text>
                  <TextInput
                    value={packageNote}
                    onChangeText={setPackageNote}
                    placeholder="What are you sending? (e.g., food pack, keys)"
                    placeholderTextColor="#9CA3AF"
                    style={styles.packageInput}
                  />
                  <View style={styles.packageRow}>
                    <TextInput
                      value={recipientName}
                      onChangeText={setRecipientName}
                      placeholder="Recipient name"
                      placeholderTextColor="#9CA3AF"
                      style={[styles.packageInput, styles.packageHalf]}
                    />
                    <TextInput
                      value={recipientPhone}
                      onChangeText={setRecipientPhone}
                      placeholder="Recipient phone"
                      placeholderTextColor="#9CA3AF"
                      keyboardType="phone-pad"
                      style={[styles.packageInput, styles.packageHalf]}
                    />
                  </View>
                </View>
              ) : (
                <View style={styles.paxCard}>
                  <View style={styles.paxLeft}>
                    <View style={styles.paxIconCircle}>
                      <Ionicons name="people-outline" size={18} color={BRAND_GREEN} />
                    </View>
                    <View>
                      <Text style={styles.paxTitle}>
                        {rideMode === 'shared' ? 'Seats Needed' : 'Passengers'}
                      </Text>
                      <Text style={styles.paxSub}>
                        {rideMode === 'shared'
                          ? 'Pay per seat'
                          : 'Standard keke fits up to 4'}
                      </Text>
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
              )}

              {fareEstimate && routeEstimate && !calculating && (
                <>
                  {/* Color-coded Make an Offer Negotiation */}
                  <View style={styles.offerCard}>
                    <View style={styles.offerHeader}>
                      <Text style={styles.offerTitle}>Make an Offer</Text>
                      {offerStrength && (
                        <View
                          style={[
                            styles.strengthBadge,
                            { backgroundColor: offerStrength.bg },
                          ]}
                        >
                          <Text style={[styles.strengthText, { color: offerStrength.color }]}>
                            {offerStrength.label}
                          </Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.offerControls}>
                      <Pressable
                        style={styles.offerStepBtn}
                        onPress={() => handleAdjustOffer(-50)}
                      >
                        <Text style={styles.offerStepText}>−₦50</Text>
                      </Pressable>

                      <View style={styles.offerValueBox}>
                        <Text style={styles.offerValueText}>
                          {formatCurrency(activeTotalFare)}
                        </Text>
                      </View>

                      <Pressable
                        style={[styles.offerStepBtn, styles.offerStepBtnPlus]}
                        onPress={() => handleAdjustOffer(50)}
                      >
                        <Text style={styles.offerStepTextPlus}>+₦50</Text>
                      </Pressable>
                    </View>
                  </View>

                  <FareBreakdownCard
                    estimate={fareEstimate}
                    distanceKm={routeEstimate.distanceKm}
                    durationMin={routeEstimate.durationMin}
                    passengerCount={passengerCount}
                    rideMode={rideMode}
                    offeredFare={offeredFare}
                  />
                </>
              )}

              {/* Schedule / Repeat Commute */}
              <View style={styles.scheduleCard}>
                <View style={styles.scheduleTop}>
                  <View style={styles.scheduleLeft}>
                    <Ionicons name="calendar-outline" size={17} color={BRAND_GREEN} />
                    <Text style={styles.scheduleTitle}>Pickup Time</Text>
                  </View>
                  <View style={styles.scheduleToggle}>
                    <Pressable
                      style={[styles.schedToggleBtn, !isScheduled && styles.schedToggleActive]}
                      onPress={() => setIsScheduled(false)}
                    >
                      <Text
                        style={[
                          styles.schedToggleText,
                          !isScheduled && styles.schedToggleTextActive,
                        ]}
                      >
                        Now
                      </Text>
                    </Pressable>
                    <Pressable
                      style={[styles.schedToggleBtn, isScheduled && styles.schedToggleActive]}
                      onPress={() => setIsScheduled(true)}
                    >
                      <Text
                        style={[
                          styles.schedToggleText,
                          isScheduled && styles.schedToggleTextActive,
                        ]}
                      >
                        Schedule
                      </Text>
                    </Pressable>
                  </View>
                </View>

                {isScheduled && (
                  <View style={styles.scheduleBody}>
                    <View style={styles.presetRow}>
                      {(
                        [
                          { key: '30m', label: 'In 30 min' },
                          { key: '1h', label: 'In 1 hr' },
                          { key: 'tmrw', label: 'Tmrw 7:30 AM' },
                        ] as const
                      ).map((p) => (
                        <Pressable
                          key={p.key}
                          style={[
                            styles.presetChip,
                            schedulePreset === p.key && styles.presetChipActive,
                          ]}
                          onPress={() => setSchedulePreset(p.key)}
                        >
                          <Text
                            style={[
                              styles.presetChipText,
                              schedulePreset === p.key && styles.presetChipTextActive,
                            ]}
                          >
                            {p.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>

                    <Text style={styles.repeatLabel}>Repeat commute (optional):</Text>
                    <View style={styles.daysRow}>
                      {WEEKDAY_OPTIONS.map((day) => {
                        const active = repeatDays.includes(day);
                        return (
                          <Pressable
                            key={day}
                            style={[styles.dayChip, active && styles.dayChipActive]}
                            onPress={() => toggleRepeatDay(day)}
                          >
                            <Text style={[styles.dayChipText, active && styles.dayChipTextActive]}>
                              {day}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                )}
              </View>
            </>
          )}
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
  topNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  menuBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  menuBtnPressed: { opacity: 0.85 },
  nearbyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.white,
    paddingHorizontal: 14,
    paddingVertical: 10,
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
  recenterFab: {
    position: 'absolute',
    right: 16,
    top: 72,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 4,
  },

  // Sheet Header
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  sheetTitle: { fontSize: 21, fontWeight: '800', color: '#111827', letterSpacing: -0.4 },
  liveIconBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E7F5EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetMetaInline: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  gpsChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E7F5EE',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADII.full,
  },
  gpsChipText: { fontSize: 12, fontWeight: '700', color: BRAND_GREEN },

  favOnlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  favOnlineText: { fontSize: 12, fontWeight: '700', color: '#991B1B' },

  // Route Timeline Card + Swap button
  routeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 6,
    paddingRight: 12,
    paddingLeft: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  timelineCol: {
    width: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  pickupDotOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#D1FAE5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickupDotInner: { width: 8, height: 8, borderRadius: 4, backgroundColor: BRAND_GREEN },
  timelineConnector: {
    height: 28,
    justifyContent: 'space-evenly',
    alignItems: 'center',
    paddingVertical: 2,
  },
  timelineDash: {
    width: 2.5,
    height: 5,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
  },
  dropoffDotOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropoffSquare: { width: 8, height: 8, borderRadius: 2, backgroundColor: COLORS.danger },
  inputsCol: { flex: 1 },
  routeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    gap: 8,
  },
  routeRowPressed: { opacity: 0.7 },
  routeTextWrap: { flex: 1 },
  routeLabel: { fontSize: 10, fontWeight: '800', color: '#64748B', letterSpacing: 0.8 },
  routeValue: { fontSize: 14, fontWeight: '700', color: '#0F172A', marginTop: 2 },
  routePlaceholder: { color: '#94A3B8', fontWeight: '600' },
  routeDivider: { height: 1, backgroundColor: '#F1F5F9' },
  rowIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#E7F5EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swapBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },

  // Mode Switcher with Live Prices
  modeSwitchRow: { flexDirection: 'row', gap: 8 },
  modeCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    padding: 11,
    gap: 8,
  },
  modeCardActive: {
    backgroundColor: '#F0FDF4',
    borderColor: BRAND_GREEN,
  },
  modeCardPressed: {
    opacity: 0.85,
  },
  modeCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modeIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeIconWrapActive: { backgroundColor: BRAND_GREEN },
  modeIconWrapIdle: { backgroundColor: '#E7F5EE' },
  modeActiveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: BRAND_GREEN,
  },
  modeTextBlock: {
    gap: 1,
  },
  modeCardTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  modeCardTitleActive: { color: '#065F46' },
  modeCardPrice: { fontSize: 12, fontWeight: '800', color: '#0F172A' },
  modeCardPriceActive: { color: BRAND_GREEN },
  modeCardSub: { fontSize: 11, fontWeight: '500', color: '#64748B' },

  // Saved Place Shortcuts (Idle state)
  shortcutsRow: { flexDirection: 'row', gap: 8 },
  shortcutCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingVertical: 10,
  },
  shortcutIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#E7F5EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutText: { fontSize: 13, fontWeight: '700', color: '#111827' },

  // Landmarks
  landmarksSection: { gap: 6 },
  landmarksLabel: { fontSize: 10, fontWeight: '800', color: '#6B7280', letterSpacing: 0.7 },
  landmarksScroll: { gap: 8, paddingVertical: 2 },
  landmarkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: RADII.full,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  landmarkChipText: { fontSize: 12, fontWeight: '700', color: '#1F2937' },

  // Offer Card + Strength Indicator
  offerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 12,
    gap: 10,
  },
  offerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  offerTitle: { fontSize: 14, fontWeight: '800', color: '#111827' },
  strengthBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADII.full },
  strengthText: { fontSize: 10, fontWeight: '800' },
  offerControls: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  offerStepBtn: {
    paddingHorizontal: 16,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  offerStepBtnPlus: { backgroundColor: '#E7F5EE', borderColor: '#A7F3D0' },
  offerStepText: { fontSize: 14, fontWeight: '800', color: '#334155' },
  offerStepTextPlus: { fontSize: 14, fontWeight: '800', color: BRAND_GREEN },
  offerValueBox: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  offerValueText: { fontSize: 18, fontWeight: '800', color: '#111827' },

  // Package & Schedule & Pax
  packageCard: {
    backgroundColor: '#EFF6FF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    padding: 12,
    gap: 8,
  },
  packageTitle: { fontSize: 13, fontWeight: '800', color: '#1E40AF' },
  packageRow: { flexDirection: 'row', gap: 8 },
  packageHalf: { flex: 1 },
  packageInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#111827',
  },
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
  paxLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  paxIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E7F5EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  paxTitle: { fontSize: 14, fontWeight: '700', color: '#111827' },
  paxSub: { fontSize: 11, color: '#6B7280' },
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
  paxBtnActive: { backgroundColor: COLORS.white },
  paxBtnText: { fontSize: 13, fontWeight: '700', color: '#4B5563' },
  paxBtnTextActive: { color: BRAND_GREEN },

  scheduleCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 12,
    gap: 10,
  },
  scheduleTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  scheduleLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  scheduleTitle: { fontSize: 14, fontWeight: '700', color: '#111827' },
  scheduleToggle: {
    flexDirection: 'row',
    backgroundColor: '#E5E7EB',
    borderRadius: 10,
    padding: 2,
  },
  schedToggleBtn: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 8 },
  schedToggleActive: { backgroundColor: '#FFFFFF' },
  schedToggleText: { fontSize: 12, fontWeight: '700', color: '#4B5563' },
  schedToggleTextActive: { color: BRAND_GREEN },
  scheduleBody: { gap: 8 },
  presetRow: { flexDirection: 'row', gap: 6 },
  presetChip: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    paddingVertical: 7,
    alignItems: 'center',
  },
  presetChipActive: { backgroundColor: '#E7F5EE', borderColor: BRAND_GREEN },
  presetChipText: { fontSize: 11, fontWeight: '700', color: '#374151' },
  presetChipTextActive: { color: BRAND_GREEN },
  repeatLabel: { fontSize: 11, fontWeight: '700', color: '#6B7280' },
  daysRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  dayChip: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
  },
  dayChipActive: { backgroundColor: BRAND_GREEN, borderColor: BRAND_GREEN },
  dayChipText: { fontSize: 11, fontWeight: '700', color: '#4B5563' },
  dayChipTextActive: { color: '#FFFFFF' },

  calcRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, paddingVertical: 4 },
  calcText: { fontSize: 13, color: COLORS.textSecondary },

  // Sticky Footer
  stickyFooter: { gap: 8 },
  payRow: { flexDirection: 'row', gap: 6 },
  payChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  payChipActive: { backgroundColor: '#ECFDF5', borderColor: BRAND_GREEN },
  payChipText: { fontSize: 11, fontWeight: '700', color: '#4B5563' },
  payChipTextActive: { color: BRAND_GREEN },
  lowBalanceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.dangerLight,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  lowBalanceText: { flex: 1, fontSize: 12, fontWeight: '700', color: COLORS.danger },
  bookBtn: {
    backgroundColor: BRAND_GREEN,
    borderRadius: 14,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: BRAND_GREEN,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 4,
  },
  bookBtnIdle: {
    backgroundColor: COLORS.navy,
    shadowColor: COLORS.navy,
    shadowOpacity: 0.16,
  },
  bookBtnDisabled: { opacity: 0.45, shadowOpacity: 0 },
  bookBtnPressed: { opacity: 0.9 },
  bookBtnInner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bookBtnText: { color: COLORS.white, fontWeight: '800', fontSize: 15 },

  // Pin Bar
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
