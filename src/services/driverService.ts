import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { haversineKm } from '../lib/geo';
import type { DriverProfile, NearbyDriverRow, Profile, Ride } from '../types/database';

const FRESH_LOCATION_MS = 15 * 60 * 1000;

export async function getNearbyDrivers(
  lat: number,
  lng: number,
  radiusKm: number = 5
): Promise<NearbyDriverRow[]> {
  const q = query(
    collection(db, 'driver_profiles'),
    where('is_online', '==', true),
    where('is_available', '==', true),
    where('is_verified', '==', true)
  );
  const snap = await getDocs(q);
  const nowMs = Date.now();

  const nearbyCandidates = snap.docs
    .map((d) => ({ user_id: d.id, ...(d.data() as Omit<DriverProfile, 'user_id'>) }))
    .filter((dp) => {
      if (dp.current_lat == null || dp.current_lng == null) return false;
      if (dp.location_updated_at) {
        const ageMs = nowMs - new Date(dp.location_updated_at).getTime();
        if (ageMs > FRESH_LOCATION_MS) return false;
      }
      return true;
    })
    .map((dp) => ({
      dp,
      distance_km: haversineKm(
        { latitude: lat, longitude: lng },
        { latitude: dp.current_lat!, longitude: dp.current_lng! }
      ),
    }))
    .filter((item) => item.distance_km <= Math.max(radiusKm, 0.5))
    .sort((a, b) => a.distance_km - b.distance_km)
    .slice(0, 30);

  const enriched = await Promise.all(
    nearbyCandidates.map(async ({ dp, distance_km }) => {
      const profSnap = await getDoc(doc(db, 'profiles', dp.user_id));
      const prof = profSnap.exists() ? (profSnap.data() as Profile) : null;
      return {
        user_id: dp.user_id,
        full_name: prof?.full_name ?? 'Tricycle Driver',
        rating_avg: prof?.rating_avg ?? 5.0,
        rating_count: prof?.rating_count ?? 0,
        tricycle_plate: dp.tricycle_plate,
        body_number: dp.body_number,
        permit_ref: dp.permit_ref,
        current_lat: dp.current_lat!,
        current_lng: dp.current_lng!,
        heading: dp.heading,
        location_updated_at: dp.location_updated_at,
        distance_km,
      };
    })
  );

  return enriched;
}

export async function setDriverOnlineStatus(
  userId: string,
  isOnline: boolean,
  isAvailable: boolean = isOnline
): Promise<DriverProfile> {
  const ref = doc(db, 'driver_profiles', userId);
  await updateDoc(ref, {
    is_online: isOnline,
    is_available: isOnline ? isAvailable : false,
    updated_at: new Date().toISOString(),
  });
  const snap = await getDoc(ref);
  return { user_id: snap.id, ...(snap.data() as Omit<DriverProfile, 'user_id'>) };
}

export async function updateDriverLocation(
  userId: string,
  lat: number,
  lng: number,
  heading: number | null
): Promise<void> {
  const safeHeading =
    heading !== null && Number.isFinite(heading) && heading >= 0 && heading <= 360
      ? heading
      : null;

  const now = new Date().toISOString();
  await updateDoc(doc(db, 'driver_profiles', userId), {
    current_lat: lat,
    current_lng: lng,
    heading: safeHeading,
    location_updated_at: now,
    updated_at: now,
  });
}

export async function updateDriverVehicle(
  userId: string,
  updates: Pick<DriverProfile, 'tricycle_plate' | 'body_number' | 'permit_ref' | 'vehicle_notes'>
): Promise<DriverProfile> {
  const ref = doc(db, 'driver_profiles', userId);
  await updateDoc(ref, {
    tricycle_plate: updates.tricycle_plate.trim().toUpperCase(),
    body_number: updates.body_number.trim(),
    permit_ref: updates.permit_ref.trim(),
    vehicle_notes: updates.vehicle_notes.trim(),
    updated_at: new Date().toISOString(),
  });
  const snap = await getDoc(ref);
  return { user_id: snap.id, ...(snap.data() as Omit<DriverProfile, 'user_id'>) };
}

export async function getOpenRideRequests(): Promise<Ride[]> {
  const q = query(collection(db, 'rides'), where('status', '==', 'requested'));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Ride, 'id'>) }))
    .filter((r) => r.driver_id === null)
    .sort((a, b) => b.requested_at.localeCompare(a.requested_at))
    .slice(0, 20);
}

export interface DriverEarningsSummary {
  todayEarnings: number;
  todayTrips: number;
  totalEarnings: number;
  totalCompletedTrips: number;
  completedRides: Ride[];
}

export async function getDriverEarningsSummary(userId: string): Promise<DriverEarningsSummary> {
  const q = query(collection(db, 'rides'), where('driver_id', '==', userId));
  const snap = await getDocs(q);

  const completedRides = snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Ride, 'id'>) }))
    .filter((r) => r.status === 'completed')
    .sort((a, b) =>
      (b.completed_at ?? b.requested_at).localeCompare(a.completed_at ?? a.requested_at)
    );

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  let todayEarnings = 0;
  let todayTrips = 0;
  let totalEarnings = 0;

  for (const ride of completedRides) {
    const fare = Number(ride.final_fare ?? ride.estimated_fare ?? 0);
    totalEarnings += fare;
    const completedAt = ride.completed_at ? new Date(ride.completed_at) : null;
    if (completedAt && completedAt >= startOfToday) {
      todayEarnings += fare;
      todayTrips += 1;
    }
  }

  return {
    todayEarnings: Number(todayEarnings.toFixed(2)),
    todayTrips,
    totalEarnings: Number(totalEarnings.toFixed(2)),
    totalCompletedTrips: completedRides.length,
    completedRides,
  };
}
