import { useCallback, useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { getRideDetails } from '../services/rideService';
import type { DriverProfile } from '../types/database';
import type { RideWithDetails } from '../types/ride';

export function useActiveRide(rideId: string | undefined) {
  const [ride, setRide] = useState<RideWithDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadRide = useCallback(async () => {
    if (!rideId) return;
    try {
      const details = await getRideDetails(rideId);
      setRide(details);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load trip details');
    } finally {
      setLoading(false);
    }
  }, [rideId]);

  // Real-time listener on the ride document
  useEffect(() => {
    if (!rideId) return;
    setLoading(true);

    const unsubscribe = onSnapshot(
      doc(db, 'rides', rideId),
      () => {
        void loadRide();
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [rideId, loadRide]);

  // Real-time listener on the assigned driver's live GPS
  const driverId = ride?.driver_id;
  useEffect(() => {
    if (!driverId) return;

    const unsubscribe = onSnapshot(doc(db, 'driver_profiles', driverId), (snap) => {
      if (!snap.exists()) return;
      const updated = snap.data() as DriverProfile;
      setRide((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          driver_profile: {
            user_id: snap.id,
            tricycle_plate: updated.tricycle_plate,
            body_number: updated.body_number,
            permit_ref: updated.permit_ref,
            vehicle_notes: updated.vehicle_notes,
            current_lat: updated.current_lat,
            current_lng: updated.current_lng,
            heading: updated.heading,
            location_updated_at: updated.location_updated_at,
          },
        };
      });
    });

    return () => unsubscribe();
  }, [driverId]);

  return { ride, loading, error, refresh: loadRide };
}
