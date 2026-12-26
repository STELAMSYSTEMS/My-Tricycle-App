import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { haversineKm } from '../lib/geo';
import { getOpenRideRequests } from '../services/driverService';
import { alertDriverIncomingRequest } from '../services/notificationService';
import type { Ride } from '../types/database';
import type { Coordinates } from '../types/ride';

const REQUEST_TIMEOUT_SECONDS = 30;
const MAX_DISPATCH_RADIUS_KM = 8;

export interface IncomingRequestState {
  currentRequest: Ride | null;
  distanceToPickupKm: number | null;
  secondsRemaining: number;
  declineCurrent: () => void;
  refresh: () => Promise<void>;
}

export function useIncomingRequests(
  enabled: boolean,
  driverCoords: Coordinates | null
): IncomingRequestState {
  const [openRides, setOpenRides] = useState<Ride[]>([]);
  const [declinedIds, setDeclinedIds] = useState<Set<string>>(new Set());
  const [secondsRemaining, setSecondsRemaining] = useState<number>(REQUEST_TIMEOUT_SECONDS);

  const loadOpenRides = useCallback(async () => {
    if (!enabled) {
      setOpenRides([]);
      return;
    }
    try {
      const rides = await getOpenRideRequests();
      setOpenRides(rides);
    } catch {
      // Ignore transient errors; onSnapshot will resync
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setOpenRides([]);
      return;
    }

    const q = query(collection(db, 'rides'), where('status', '==', 'requested'));
    const unsubscribe = onSnapshot(q, (snap) => {
      const rides = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Ride, 'id'>) }))
        .filter((r) => r.driver_id === null);
      setOpenRides(rides);
    });

    return () => unsubscribe();
  }, [enabled]);

  const prioritized = useMemo(() => {
    if (!enabled) return { ride: null as Ride | null, distanceKm: null as number | null };

    const candidates = openRides
      .filter((r) => r.status === 'requested' && !r.driver_id && !declinedIds.has(r.id))
      .map((r) => {
        const dist = driverCoords
          ? haversineKm(driverCoords, {
              latitude: r.pickup_lat,
              longitude: r.pickup_lng,
            })
          : null;
        return { ride: r, distanceKm: dist };
      })
      .filter((item) => item.distanceKm === null || item.distanceKm <= MAX_DISPATCH_RADIUS_KM)
      .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));

    return candidates[0] ?? { ride: null, distanceKm: null };
  }, [enabled, openRides, declinedIds, driverCoords]);

  const currentRequest = prioritized.ride;

  const declineCurrent = useCallback(() => {
    if (!currentRequest) return;
    setDeclinedIds((prev) => new Set(prev).add(currentRequest.id));
  }, [currentRequest]);

  useEffect(() => {
    if (!currentRequest) {
      setSecondsRemaining(REQUEST_TIMEOUT_SECONDS);
      return;
    }

    setSecondsRemaining(REQUEST_TIMEOUT_SECONDS);
    alertDriverIncomingRequest();
    const timer = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setDeclinedIds((old) => new Set(old).add(currentRequest.id));
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [currentRequest?.id]);

  return {
    currentRequest,
    distanceToPickupKm: prioritized.distanceKm,
    secondsRemaining,
    declineCurrent,
    refresh: loadOpenRides,
  };
}
