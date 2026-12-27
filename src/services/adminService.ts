import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { DriverProfile, FareRule, PayoutRequest, Profile } from '../types/database';
import type { SosAlertRecord } from './safetyService';

export interface AdminDriverItem extends DriverProfile {
  profile: Pick<Profile, 'id' | 'full_name' | 'phone' | 'rating_avg' | 'rating_count'> | null;
}

export async function listDriversForAdmin(): Promise<AdminDriverItem[]> {
  const snap = await getDocs(collection(db, 'driver_profiles'));
  const rows = snap.docs
    .map((d) => ({ user_id: d.id, ...(d.data() as Omit<DriverProfile, 'user_id'>) }))
    .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''));

  const enriched = await Promise.all(
    rows.map(async (driver) => {
      const profSnap = await getDoc(doc(db, 'profiles', driver.user_id));
      const prof = profSnap.exists() ? (profSnap.data() as Profile) : null;
      return {
        ...driver,
        profile: prof
          ? {
              id: driver.user_id,
              full_name: prof.full_name,
              phone: prof.phone,
              rating_avg: prof.rating_avg,
              rating_count: prof.rating_count,
            }
          : null,
      };
    })
  );

  return enriched;
}

export async function setDriverVerified(
  userId: string,
  isVerified: boolean
): Promise<DriverProfile> {
  const ref = doc(db, 'driver_profiles', userId);
  await updateDoc(ref, {
    is_verified: isVerified,
    updated_at: new Date().toISOString(),
  });
  const snap = await getDoc(ref);
  return { user_id: snap.id, ...(snap.data() as Omit<DriverProfile, 'user_id'>) };
}

export async function listFareRules(): Promise<FareRule[]> {
  const snap = await getDocs(collection(db, 'fare_rules'));
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<FareRule, 'id'>) }))
    .sort((a, b) => Number(b.is_active) - Number(a.is_active));
}

export async function upsertFareRule(
  rule: Partial<FareRule> &
    Pick<
      FareRule,
      | 'name'
      | 'base_fare'
      | 'per_km_rate'
      | 'per_min_rate'
      | 'minimum_fare'
      | 'night_surcharge_multiplier'
      | 'surge_multiplier'
      | 'extra_passenger_fee'
      | 'is_active'
    >
): Promise<FareRule> {
  const now = new Date().toISOString();
  const targetId = rule.id || 'default';

  if (rule.is_active) {
    const existing = await getDocs(collection(db, 'fare_rules'));
    const batch = writeBatch(db);
    for (const d of existing.docs) {
      if (d.id !== targetId) {
        batch.update(d.ref, { is_active: false, updated_at: now });
      }
    }
    await batch.commit();
  }

  const saved: FareRule = {
    id: targetId,
    name: rule.name,
    base_fare: rule.base_fare,
    per_km_rate: rule.per_km_rate,
    per_min_rate: rule.per_min_rate,
    minimum_fare: rule.minimum_fare,
    night_surcharge_multiplier: rule.night_surcharge_multiplier,
    surge_multiplier: rule.surge_multiplier,
    extra_passenger_fee: rule.extra_passenger_fee,
    is_active: rule.is_active,
    created_at: rule.created_at ?? now,
    updated_at: now,
  };

  await setDoc(doc(db, 'fare_rules', targetId), saved, { merge: true });
  return saved;
}

export async function listSosAlertsForAdmin(): Promise<SosAlertRecord[]> {
  const snap = await getDocs(collection(db, 'sos_alerts'));
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<SosAlertRecord, 'id'>) }))
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
      return (b.created_at ?? '').localeCompare(a.created_at ?? '');
    });
}

export async function resolveSosAlert(alertId: string): Promise<void> {
  await updateDoc(doc(db, 'sos_alerts', alertId), { status: 'resolved' });
}

export async function listPayoutRequestsForAdmin(): Promise<PayoutRequest[]> {
  const snap = await getDocs(collection(db, 'payout_requests'));
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<PayoutRequest, 'id'>) }))
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
      return (b.created_at ?? '').localeCompare(a.created_at ?? '');
    });
}

export async function updatePayoutStatus(
  payoutId: string,
  status: 'paid' | 'rejected'
): Promise<void> {
  await updateDoc(doc(db, 'payout_requests', payoutId), { status });
}
