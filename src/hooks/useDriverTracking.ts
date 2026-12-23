import { useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { updateDriverLocation } from '../services/driverService';
import type { Coordinates } from '../types/ride';

const MIN_UPLOAD_INTERVAL_MS = 5000;
const DISTANCE_INTERVAL_METERS = 15;

export interface DriverTrackingState {
  currentCoords: Coordinates | null;
  heading: number | null;
  lastSyncedAt: Date | null;
  trackingError: string | null;
}

/**
 * Streams driver GPS coordinates to Cloud Firestore while online, using balanced accuracy
 * and a 5s / 15m throttle to avoid unnecessary battery drain.
 */
export function useDriverTracking(
  userId: string | undefined,
  isOnline: boolean
): DriverTrackingState {
  const [currentCoords, setCurrentCoords] = useState<Coordinates | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [trackingError, setTrackingError] = useState<string | null>(null);
  const lastUploadRef = useRef<number>(0);

  useEffect(() => {
    if (!userId || !isOnline) {
      return;
    }

    let subscription: Location.LocationSubscription | null = null;
    let cancelled = false;

    const startWatching = async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== Location.PermissionStatus.GRANTED) {
          if (!cancelled) {
            setTrackingError('Location permission is required to go online as a driver.');
          }
          return;
        }

        if (!cancelled) setTrackingError(null);

        subscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: MIN_UPLOAD_INTERVAL_MS,
            distanceInterval: DISTANCE_INTERVAL_METERS,
          },
          async (loc) => {
            if (cancelled) return;
            const nextCoords: Coordinates = {
              latitude: loc.coords.latitude,
              longitude: loc.coords.longitude,
            };
            const nextHeading =
              typeof loc.coords.heading === 'number' && loc.coords.heading >= 0
                ? loc.coords.heading
                : null;

            setCurrentCoords(nextCoords);
            setHeading(nextHeading);

            const now = Date.now();
            if (now - lastUploadRef.current >= MIN_UPLOAD_INTERVAL_MS - 500) {
              lastUploadRef.current = now;
              try {
                await updateDriverLocation(
                  userId,
                  nextCoords.latitude,
                  nextCoords.longitude,
                  nextHeading
                );
                if (!cancelled) {
                  setLastSyncedAt(new Date());
                  setTrackingError(null);
                }
              } catch (err) {
                if (!cancelled) {
                  setTrackingError(
                    err instanceof Error ? err.message : 'Failed to sync GPS location.'
                  );
                }
              }
            }
          }
        );
      } catch (err) {
        if (!cancelled) {
          setTrackingError(err instanceof Error ? err.message : 'GPS tracking failed.');
        }
      }
    };

    void startWatching();

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [userId, isOnline]);

  return { currentCoords, heading, lastSyncedAt, trackingError };
}
