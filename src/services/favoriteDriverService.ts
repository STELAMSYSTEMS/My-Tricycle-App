import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { FavoriteDriver } from '../types/database';

export async function listFavoriteDrivers(riderId: string): Promise<FavoriteDriver[]> {
  const q = query(
    collection(db, 'favorite_drivers'),
    where('rider_id', '==', riderId)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<FavoriteDriver, 'id'>) }))
    .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''));
}

export async function isDriverFavorited(
  riderId: string,
  driverId: string
): Promise<boolean> {
  const snap = await getDoc(doc(db, 'favorite_drivers', `${riderId}_${driverId}`));
  return snap.exists();
}

export async function toggleFavoriteDriver(params: {
  riderId: string;
  driverId: string;
  driverName: string;
  tricyclePlate: string;
  bodyNumber: string;
  ratingAvg: number;
}): Promise<boolean> {
  const favId = `${params.riderId}_${params.driverId}`;
  const ref = doc(db, 'favorite_drivers', favId);
  const existing = await getDoc(ref);

  if (existing.exists()) {
    await deleteDoc(ref);
    return false;
  }

  const record: FavoriteDriver = {
    id: favId,
    rider_id: params.riderId,
    driver_id: params.driverId,
    driver_name: params.driverName,
    tricycle_plate: params.tricyclePlate,
    body_number: params.bodyNumber,
    rating_avg: params.ratingAvg,
    created_at: new Date().toISOString(),
  };

  await setDoc(ref, record);
  return true;
}

export async function removeFavoriteDriver(favId: string): Promise<void> {
  await deleteDoc(doc(db, 'favorite_drivers', favId));
}
