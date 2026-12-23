import { useCallback, useEffect, useState } from 'react';
import * as Location from 'expo-location';
import { APP_CONFIG } from '../lib/config';
import type { Coordinates } from '../types/ride';

export interface LocationState {
  coords: Coordinates;
  hasLiveFix: boolean;
  permissionStatus: Location.PermissionStatus | 'undetermined';
  loading: boolean;
  error: string | null;
  requestAndFetch: () => Promise<Coordinates | null>;
}

const DEFAULT_COORDS: Coordinates = {
  latitude: APP_CONFIG.defaultLat,
  longitude: APP_CONFIG.defaultLng,
};

export function useLocation(): LocationState {
  const [coords, setCoords] = useState<Coordinates>(DEFAULT_COORDS);
  const [hasLiveFix, setHasLiveFix] = useState(false);
  const [permissionStatus, setPermissionStatus] = useState<
    Location.PermissionStatus | 'undetermined'
  >('undetermined');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
      return next;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to retrieve your current GPS location.';
      setError(msg);
      setLoading(false);
      return null;
    }
  }, []);

  useEffect(() => {
    void requestAndFetch();
  }, [requestAndFetch]);

  return {
    coords,
    hasLiveFix,
    permissionStatus,
    loading,
    error,
    requestAndFetch,
  };
}
