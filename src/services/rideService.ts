import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { computeLocalFareEstimate, haversineKm, isNightHours } from '../lib/geo';
import { generateRidePin, verifyRidePin } from '../lib/safety';
import type {
  DriverProfile,
  FareEstimateResult,
  FareRule,
  PaymentMethod,
  Profile,
  Ride,
  RideMode,
  RideRating,
  RideStatus,
} from '../types/database';
import {
  ACTIVE_RIDE_STATUSES,
  canTransitionStatus,
  type RideWithDetails,
} from '../types/ride';

export const DEFAULT_FARE_RULE: FareRule = {
  id: 'default',
  name: 'Standard Local Keke Tariff',
  base_fare: 200,
  per_km_rate: 150,
  per_min_rate: 20,
  minimum_fare: 300,
  night_surcharge_multiplier: 1.2,
  surge_multiplier: 1.0,
  extra_passenger_fee: 100,
  is_active: true,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

export async function getActiveFareRule(): Promise<FareRule> {
  const q = query(collection(db, 'fare_rules'), where('is_active', '==', true));
  const snap = await getDocs(q);
  if (snap.empty) {
    return DEFAULT_FARE_RULE;
  }
  const docs = snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<FareRule, 'id'>) }))
    .sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''));
  return docs[0];
}

export async function estimateFare(
  distanceKm: number,
  durationMin: number,
  passengerCount: number = 1,
  isNight: boolean = isNightHours(),
  rideMode: RideMode = 'charter'
): Promise<FareEstimateResult> {
  const rule = await getActiveFareRule();
  return computeLocalFareEstimate(
    rule,
    distanceKm,
    durationMin,
    passengerCount,
    isNight,
    rideMode
  );
}

export interface RequestRideParams {
  pickupLat: number;
  pickupLng: number;
  pickupAddress: string;
  dropoffLat: number;
  dropoffLng: number;
  dropoffAddress: string;
  distanceKm: number;
  durationMin: number;
  passengerCount: number;
  rideMode?: RideMode;
  offeredFare?: number;
  packageNote?: string | null;
  recipientName?: string | null;
  recipientPhone?: string | null;
  scheduledFor?: string | null;
  repeatDays?: string[] | null;
  paymentMethod?: PaymentMethod;
}

export async function requestRide(params: RequestRideParams): Promise<Ride> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const existing = await getActiveRideForUser(uid, 'rider');
  if (existing) {
    throw new Error('You already have an active ride request');
  }

  const straightKm = haversineKm(
    { latitude: params.pickupLat, longitude: params.pickupLng },
    { latitude: params.dropoffLat, longitude: params.dropoffLng }
  );
  const safeDistanceKm = Number(Math.max(params.distanceKm, straightKm).toFixed(2));
  const safeDurationMin = Number(
    Math.max(params.durationMin, (safeDistanceKm / 20) * 60).toFixed(2)
  );
  const safePax = Math.max(1, Math.min(6, Math.round(params.passengerCount || 1)));
  const rideMode: RideMode =
    params.rideMode === 'shared'
      ? 'shared'
      : params.rideMode === 'delivery'
        ? 'delivery'
        : 'charter';

  const quote = await estimateFare(
    safeDistanceKm,
    safeDurationMin,
    safePax,
    isNightHours(),
    rideMode
  );
  const minAllowedOffer = Math.max(100, Math.round(quote.minimum_fare * 0.7));
  const finalEstimated =
    typeof params.offeredFare === 'number' && Number.isFinite(params.offeredFare)
      ? Math.max(minAllowedOffer, Math.round(params.offeredFare))
      : quote.total_fare;

  const now = new Date().toISOString();
  const rideRef = doc(collection(db, 'rides'));

  const ride: Ride = {
    id: rideRef.id,
    rider_id: uid,
    driver_id: null,
    fare_rule_id: quote.fare_rule_id,
    status: 'requested',
    pickup_lat: params.pickupLat,
    pickup_lng: params.pickupLng,
    pickup_address: params.pickupAddress.trim(),
    dropoff_lat: params.dropoffLat,
    dropoff_lng: params.dropoffLng,
    dropoff_address: params.dropoffAddress.trim(),
    passenger_count: rideMode === 'delivery' ? 1 : safePax,
    ride_mode: rideMode,
    suggested_fare: quote.total_fare,
    offered_fare: finalEstimated,
    driver_counter_fare: null,
    package_note: params.packageNote?.trim() || null,
    recipient_name: params.recipientName?.trim() || null,
    recipient_phone: params.recipientPhone?.trim() || null,
    scheduled_for: params.scheduledFor || null,
    repeat_days: params.repeatDays && params.repeatDays.length > 0 ? params.repeatDays : null,
    start_pin: generateRidePin(),
    payment_method: params.paymentMethod ?? 'cash',
    estimated_fare: finalEstimated,
    final_fare: null,
    distance_km: safeDistanceKm,
    duration_min: safeDurationMin,
    requested_at: now,
    accepted_at: null,
    arriving_at: null,
    started_at: null,
    completed_at: null,
    cancelled_at: null,
    cancel_reason: null,
    cancelled_by: null,
    created_at: now,
    updated_at: now,
  };

  await setDoc(rideRef, ride);
  return ride;
}

/**
 * Allows a verified online driver to propose a counter-offer fare on an open request.
 */
export async function counterOfferRide(rideId: string, counterFare: number): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const safeFare = Math.max(100, Math.round(counterFare));
  const rideRef = doc(db, 'rides', rideId);

  await runTransaction(db, async (tx) => {
    const rideSnap = await tx.get(rideRef);
    if (!rideSnap.exists()) throw new Error('Ride not found');
    const ride = rideSnap.data() as Ride;
    if (ride.status !== 'requested' || ride.driver_id !== null) {
      throw new Error('This ride is no longer open for counter-offers');
    }

    tx.update(rideRef, {
      driver_counter_fare: safeFare,
      updated_at: new Date().toISOString(),
    });
  });
}

/**
 * Rider accepts or declines a driver's counter-offer while the ride is still requested.
 */
export async function respondToCounterOffer(
  rideId: string,
  accept: boolean
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const rideRef = doc(db, 'rides', rideId);
  await runTransaction(db, async (tx) => {
    const rideSnap = await tx.get(rideRef);
    if (!rideSnap.exists()) throw new Error('Ride not found');
    const ride = rideSnap.data() as Ride;
    if (ride.rider_id !== uid) throw new Error('Only the rider can respond to this offer');
    if (ride.status !== 'requested') return;

    const now = new Date().toISOString();
    if (accept && ride.driver_counter_fare) {
      tx.update(rideRef, {
        offered_fare: ride.driver_counter_fare,
        estimated_fare: ride.driver_counter_fare,
        driver_counter_fare: null,
        updated_at: now,
      });
    } else {
      tx.update(rideRef, {
        driver_counter_fare: null,
        updated_at: now,
      });
    }
  });
}

/**
 * Atomic Firestore transaction preventing two drivers from accepting the same ride.
 */
export async function acceptRide(rideId: string): Promise<Ride> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const rideRef = doc(db, 'rides', rideId);
  const driverRef = doc(db, 'driver_profiles', uid);

  return runTransaction(db, async (tx) => {
    const [driverSnap, rideSnap] = await Promise.all([tx.get(driverRef), tx.get(rideRef)]);

    if (!driverSnap.exists()) {
      throw new Error('Driver profile not found');
    }
    const driver = driverSnap.data() as DriverProfile;
    if (!driver.is_verified) {
      throw new Error('Your driver account must be verified before accepting rides');
    }
    if (!driver.is_online || !driver.is_available) {
      throw new Error('You must be online and available to accept a ride');
    }

    if (!rideSnap.exists()) {
      throw new Error('Ride not found');
    }
    const ride = { id: rideSnap.id, ...(rideSnap.data() as Omit<Ride, 'id'>) };
    if (ride.rider_id === uid) {
      throw new Error('You cannot accept your own ride request');
    }
    if (ride.status !== 'requested' || ride.driver_id !== null) {
      throw new Error('This ride has already been taken or is no longer available');
    }

    const now = new Date().toISOString();
    const updatedRide: Ride = {
      ...ride,
      driver_id: uid,
      status: 'accepted',
      accepted_at: now,
      updated_at: now,
    };

    tx.update(rideRef, {
      driver_id: uid,
      status: 'accepted',
      accepted_at: now,
      updated_at: now,
    });

    tx.update(driverRef, {
      is_available: false,
      updated_at: now,
    });

    return updatedRide;
  });
}

export async function updateRideStatus(
  rideId: string,
  newStatus: RideStatus,
  cancelReason?: string,
  startPinAttempt?: string
): Promise<Ride> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const rideRef = doc(db, 'rides', rideId);
  const profileRef = doc(db, 'profiles', uid);

  return runTransaction(db, async (tx) => {
    const [rideSnap, profSnap] = await Promise.all([tx.get(rideRef), tx.get(profileRef)]);
    if (!rideSnap.exists()) throw new Error('Ride not found');

    const ride = { id: rideSnap.id, ...(rideSnap.data() as Omit<Ride, 'id'>) };
    const profileRole = profSnap.exists() ? (profSnap.data() as Profile).role : 'rider';

    const actor: 'rider' | 'driver' | 'admin' =
      profileRole === 'admin'
        ? 'admin'
        : ride.driver_id === uid
          ? 'driver'
          : ride.rider_id === uid
            ? 'rider'
            : (() => {
                throw new Error('Not authorized to update this ride');
              })();

    if (!canTransitionStatus(ride.status, newStatus, actor)) {
      throw new Error(`Invalid status transition from ${ride.status} to ${newStatus}`);
    }

    const now = new Date().toISOString();
    const patch: Partial<Ride> = {
      status: newStatus,
      updated_at: now,
    };

    if (newStatus === 'arriving') {
      patch.arriving_at = now;
    } else if (newStatus === 'in_progress') {
      if (ride.start_pin && !verifyRidePin(ride.start_pin, startPinAttempt ?? '')) {
        throw new Error('Incorrect 4-digit Ride PIN. Ask the passenger for the PIN shown on their screen.');
      }
      patch.started_at = now;
    } else if (newStatus === 'completed') {
      patch.completed_at = now;
      patch.final_fare = ride.estimated_fare;
    } else if (newStatus === 'cancelled') {
      patch.cancelled_at = now;
      patch.cancel_reason = cancelReason?.trim() || 'Cancelled by user';
      patch.cancelled_by = uid;
    }

    tx.update(rideRef, patch);

    if ((newStatus === 'completed' || newStatus === 'cancelled') && ride.driver_id) {
      const driverRef = doc(db, 'driver_profiles', ride.driver_id);
      tx.update(driverRef, {
        is_available: true,
        updated_at: now,
      });
    }

    return { ...ride, ...patch };
  });
}

export async function getRideDetails(rideId: string): Promise<RideWithDetails | null> {
  const rideSnap = await getDoc(doc(db, 'rides', rideId));
  if (!rideSnap.exists()) return null;

  const ride = { id: rideSnap.id, ...(rideSnap.data() as Omit<Ride, 'id'>) };

  const [riderSnap, driverSnap, driverProfileSnap] = await Promise.all([
    getDoc(doc(db, 'profiles', ride.rider_id)),
    ride.driver_id ? getDoc(doc(db, 'profiles', ride.driver_id)) : Promise.resolve(null),
    ride.driver_id ? getDoc(doc(db, 'driver_profiles', ride.driver_id)) : Promise.resolve(null),
  ]);

  const riderData = riderSnap.exists() ? (riderSnap.data() as Profile) : null;
  const driverData = driverSnap?.exists() ? (driverSnap.data() as Profile) : null;
  const driverProfData = driverProfileSnap?.exists()
    ? (driverProfileSnap.data() as DriverProfile)
    : null;

  return {
    ...ride,
    rider: riderData
      ? {
          id: ride.rider_id,
          full_name: riderData.full_name,
          phone: riderData.phone,
          rating_avg: riderData.rating_avg,
          rating_count: riderData.rating_count,
        }
      : null,
    driver:
      driverData && ride.driver_id
        ? {
            id: ride.driver_id,
            full_name: driverData.full_name,
            phone: driverData.phone,
            rating_avg: driverData.rating_avg,
            rating_count: driverData.rating_count,
          }
        : null,
    driver_profile: driverProfData
      ? {
          user_id: driverProfData.user_id,
          tricycle_plate: driverProfData.tricycle_plate,
          body_number: driverProfData.body_number,
          permit_ref: driverProfData.permit_ref,
          vehicle_notes: driverProfData.vehicle_notes,
          current_lat: driverProfData.current_lat,
          current_lng: driverProfData.current_lng,
          heading: driverProfData.heading,
          location_updated_at: driverProfData.location_updated_at,
        }
      : null,
  };
}

export async function getActiveRideForUser(
  userId: string,
  role: 'rider' | 'driver'
): Promise<Ride | null> {
  const field = role === 'driver' ? 'driver_id' : 'rider_id';
  const q = query(collection(db, 'rides'), where(field, '==', userId));
  const snap = await getDocs(q);
  const active = snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Ride, 'id'>) }))
    .filter((r) => ACTIVE_RIDE_STATUSES.includes(r.status))
    .sort((a, b) => b.requested_at.localeCompare(a.requested_at));

  return active[0] ?? null;
}

export async function getRideHistory(
  userId: string,
  role: 'rider' | 'driver',
  limitCount: number = 30
): Promise<Ride[]> {
  const field = role === 'driver' ? 'driver_id' : 'rider_id';
  const q = query(collection(db, 'rides'), where(field, '==', userId));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Ride, 'id'>) }))
    .sort((a, b) => b.requested_at.localeCompare(a.requested_at))
    .slice(0, limitCount);
}

export async function submitRideRating(params: {
  rideId: string;
  raterId: string;
  rateeId: string;
  score: number;
  comment?: string;
}): Promise<RideRating> {
  const ratingId = `${params.rideId}_${params.raterId}`;
  const ratingRef = doc(db, 'ride_ratings', ratingId);
  const rateeRef = doc(db, 'profiles', params.rateeId);

  return runTransaction(db, async (tx) => {
    const [existingRating, rateeSnap] = await Promise.all([
      tx.get(ratingRef),
      tx.get(rateeRef),
    ]);

    if (existingRating.exists()) {
      throw new Error('You have already rated this trip');
    }

    const now = new Date().toISOString();
    const ratingDoc: RideRating = {
      id: ratingId,
      ride_id: params.rideId,
      rater_id: params.raterId,
      ratee_id: params.rateeId,
      score: Math.max(1, Math.min(5, Math.round(params.score))),
      comment: params.comment?.trim() ?? '',
      created_at: now,
    };

    tx.set(ratingRef, ratingDoc);

    if (rateeSnap.exists()) {
      const ratee = rateeSnap.data() as Profile;
      const oldCount = Number(ratee.rating_count ?? 0);
      const oldAvg = Number(ratee.rating_avg ?? 5);
      const nextCount = oldCount + 1;
      const nextAvg = Number(((oldAvg * oldCount + ratingDoc.score) / nextCount).toFixed(2));
      tx.update(rateeRef, {
        rating_avg: nextAvg,
        rating_count: nextCount,
        updated_at: now,
      });
    }

    return ratingDoc;
  });
}

export async function getMyRatingForRide(
  rideId: string,
  raterId: string
): Promise<RideRating | null> {
  const snap = await getDoc(doc(db, 'ride_ratings', `${rideId}_${raterId}`));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<RideRating, 'id'>) };
}
