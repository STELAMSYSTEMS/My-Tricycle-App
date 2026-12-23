import { useCallback, useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { getNearbyDrivers } from '../services/driverService';
import type { NearbyDriverRow } from '../types/database';
import type { Coordinates } from '../types/ride';

export function useNearbyDrivers(center: Coordinates | null, radiusKm: number = 5) {
  const [drivers, setDrivers] = useState<NearbyDriverRow[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchDrivers = useCallback(async () => {
    if (!center) return;
    setLoading(true);
    try {
      const list = await getNearbyDrivers(center.latitude, center.longitude, radiusKm);
      setDrivers(list);
    } catch {
      // Keep last known drivers on transient network glitches
    } finally {
      setLoading(false);
    }
  }, [center?.latitude, center?.longitude, radiusKm]);

  useEffect(() => {
    if (!center) return;

    const q = query(
      collection(db, 'driver_profiles'),
      where('is_online', '==', true),
      where('is_available', '==', true),
      where('is_verified', '==', true)
    );

    const unsubscribe = onSnapshot(
      q,
      () => {
        void fetchDrivers();
      },
      () => {
        // Fallback to manual fetch on listener error
      }
    );

    const interval = setInterval(() => {
      void fetchDrivers();
    }, 15000);

    return () => {
      clearInterval(interval);
      unsubscribe();
    };
  }, [center?.latitude, center?.longitude, fetchDrivers]);

  return { drivers, loading, refresh: fetchDrivers };
}
