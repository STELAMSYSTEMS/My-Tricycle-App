import { addDoc, collection } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { Coordinates, RideWithDetails } from '../types/ride';

export interface SosAlertRecord {
  id: string;
  ride_id: string;
  triggered_by: string;
  role: 'rider' | 'driver';
  lat: number;
  lng: number;
  tricycle_plate: string;
  body_number: string;
  permit_ref: string;
  status: 'open' | 'resolved';
  created_at: string;
}

export async function triggerSosAlert(params: {
  ride: RideWithDetails;
  userId: string;
  role: 'rider' | 'driver';
  coords?: Coordinates | null;
}): Promise<SosAlertRecord> {
  const lat = params.coords?.latitude ?? params.ride.pickup_lat;
  const lng = params.coords?.longitude ?? params.ride.pickup_lng;
  const now = new Date().toISOString();

  const payload = {
    ride_id: params.ride.id,
    triggered_by: params.userId,
    role: params.role,
    lat,
    lng,
    tricycle_plate: params.ride.driver_profile?.tricycle_plate ?? '',
    body_number: params.ride.driver_profile?.body_number ?? '',
    permit_ref: params.ride.driver_profile?.permit_ref ?? '',
    status: 'open' as const,
    created_at: now,
  };

  const ref = await addDoc(collection(db, 'sos_alerts'), payload);
  return { id: ref.id, ...payload };
}
