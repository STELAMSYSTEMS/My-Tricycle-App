import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import * as Location from 'expo-location';
import { APP_CONFIG } from '../lib/config';
import {
  reverseGeocodeDetails,
  type PlaceAreaContext,
} from '../services/geocodingService';
import type { Coordinates } from '../types/ride';

export interface LocationState {
  coords: Coordinates;
  hasLiveFix: boolean;
  areaContext: PlaceAreaContext | null;
  permissionStatus: Location.PermissionStatus | 'undetermined';
  loading: boolean;
  error: string | null;
  requestAndFetch: () => Promise<Coordinates | null>;
}

const DEFAULT_COORDS: Coordinates = {
  latitude: APP_CONFIG.defaultLat,
  longitude: APP_CONFIG.defaultLng,
};

const LocationContext = createContext<LocationState | null>(null);

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const [coords, setCoords] = useState<Coordinates>(DEFAULT_COORDS);
  const [hasLiveFix, setHasLiveFix] = useState(false);
  const [areaContext, setAreaContext] = useState<PlaceAreaContext | null>(null);
  const [permissionStatus, setPermissionStatus] = useState<
    Location.PermissionStatus | 'undetermined'
  >('undetermined');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const lastGeocodedRef = useRef<string>('');

  const updateAreaFromCoords = useCallback(async (next: Coordinates) => {
    const key = `${next.latitude.toFixed(3)},${next.longitude.toFixed(3)}`;
    if (lastGeocodedRef.current === key) return;
    lastGeocodedRef.current = key;
    try {
      const details = await reverseGeocodeDetails(next);
      setAreaContext(details);
    } catch {
      // Keep existing areaContext on transient errors
    }
  }, []);

  const requestAndFetch = useCallback(async (): Promise<Coordinates | null> => {
    setLoading(true);
    setError(null);

    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      setPermissionStatus(status);

      if (status !== Location.PermissionStatus.GRANTED) {
        setError('Location permission is needed to find nearby tricycles and set your pickup.');
        setLoading(false);
        return null;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const next: Coordinates = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
      setCoords(next);
      setHasLiveFix(true);
      setLoading(false);
      void updateAreaFromCoords(next);
      return next;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to retrieve your current GPS location.';
      setError(msg);
      setLoading(false);
      return null;
    }
  }, [updateAreaFromCoords]);

  useEffect(() => {
    let watcher: Location.LocationSubscription | null = null;
    let cancelled = false;

    (async () => {
      const initial = await requestAndFetch();
      if (cancelled || !initial) return;

      try {
        watcher = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            distanceInterval: 25,
            timeInterval: 10000,
          },
          (pos) => {
            if (cancelled) return;
            const next: Coordinates = {
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
            };
            setCoords(next);
            setHasLiveFix(true);
            void updateAreaFromCoords(next);
          }
        );
      } catch {
        // Initial fix is already set; ignore watcher failures on unsupported platforms
      }
    })();

    return () => {
      cancelled = true;
      watcher?.remove();
    };
  }, [requestAndFetch, updateAreaFromCoords]);

  return (
    <LocationContext.Provider
      value={{
        coords,
        hasLiveFix,
        areaContext,
        permissionStatus,
        loading,
        error,
        requestAndFetch,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
}

export function useLocation(): LocationState {
  const ctx = useContext(LocationContext);
  if (!ctx) {
    throw new Error('useLocation must be used within a LocationProvider');
  }
  return ctx;
}
