import { APP_CONFIG } from '../lib/config';
import {
  decodeGooglePolyline,
  estimateFallbackDurationMin,
  haversineKm,
} from '../lib/geo';
import type { Coordinates, PlaceSelection, RouteEstimate } from '../types/ride';

const NOMINATIM_HEADERS = {
  Accept: 'application/json',
  'User-Agent': '9JARide-TricycleApp/1.0',
};

const TRICYCLE_DURATION_FACTOR = 1.15;

export interface DistanceMeasurement {
  distanceKm: number;
  durationMin: number;
  distanceText: string;
  durationText: string;
  source: 'google_distance_matrix' | 'google_directions' | 'osrm' | 'haversine';
}

function getGoogleApiKey(): string {
  return APP_CONFIG.googleMapsApiKey.trim();
}

// ============================================================
// 1. Place Search (Google Places Text Search -> Nominatim fallback)
// ============================================================

interface GoogleTextSearchResponse {
  status: string;
  results?: Array<{
    name?: string;
    formatted_address?: string;
    geometry?: {
      location?: { lat: number; lng: number };
    };
  }>;
}

interface NominatimSearchResult {
  display_name: string;
  lat: string;
  lon: string;
}

export async function searchPlaces(
  query: string,
  near?: Coordinates | null
): Promise<PlaceSelection[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const googleKey = getGoogleApiKey();
  if (googleKey) {
    try {
      const params = new URLSearchParams({
        query: trimmed,
        key: googleKey,
      });
      if (near) {
        params.set('location', `${near.latitude},${near.longitude}`);
        params.set('radius', '15000');
      }

      const res = await fetch(
        `https://maps.googleapis.com/maps/api/place/textsearch/json?${params.toString()}`
      );
      if (res.ok) {
        const json = (await res.json()) as GoogleTextSearchResponse;
        if (json.status === 'OK' && json.results && json.results.length > 0) {
          return json.results
            .filter((item) => item.geometry?.location)
            .slice(0, 6)
            .map((item) => ({
              address: item.formatted_address
                ? item.name && !item.formatted_address.startsWith(item.name)
                  ? `${item.name}, ${item.formatted_address}`
                  : item.formatted_address
                : item.name ?? trimmed,
              latitude: item.geometry!.location!.lat,
              longitude: item.geometry!.location!.lng,
            }));
        }
      }
    } catch {
      // Fall back to Nominatim below
    }
  }

  const params = new URLSearchParams({
    q: trimmed,
    format: 'json',
    limit: '6',
    addressdetails: '1',
  });

  if (near) {
    const delta = 0.15;
    params.set(
      'viewbox',
      `${near.longitude - delta},${near.latitude + delta},${near.longitude + delta},${near.latitude - delta}`
    );
  }

  const response = await fetch(
    `https://nominatim.openstreetmap.org/search?${params.toString()}`,
    { headers: NOMINATIM_HEADERS }
  );

  if (!response.ok) {
    throw new Error('Address search is temporarily unavailable');
  }

  const results = (await response.json()) as NominatimSearchResult[];
  return results.map((item) => ({
    address: item.display_name,
    latitude: Number(item.lat),
    longitude: Number(item.lon),
  }));
}

// ============================================================
// 2. Reverse Geocoding (Google Geocoding API -> Nominatim fallback)
// ============================================================

interface GoogleGeocodeResponse {
  status: string;
  results?: Array<{ formatted_address?: string }>;
}

export async function reverseGeocode(coords: Coordinates): Promise<string> {
  const googleKey = getGoogleApiKey();
  if (googleKey) {
    try {
      const params = new URLSearchParams({
        latlng: `${coords.latitude},${coords.longitude}`,
        key: googleKey,
      });
      const res = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`
      );
      if (res.ok) {
        const json = (await res.json()) as GoogleGeocodeResponse;
        const formatted = json.results?.[0]?.formatted_address;
        if (json.status === 'OK' && formatted) {
          return formatted;
        }
      }
    } catch {
      // Fall back to Nominatim below
    }
  }

  try {
    const params = new URLSearchParams({
      lat: String(coords.latitude),
      lon: String(coords.longitude),
      format: 'json',
    });

    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?${params.toString()}`,
      { headers: NOMINATIM_HEADERS }
    );
    if (!response.ok) {
      return `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`;
    }
    const data = (await response.json()) as { display_name?: string };
    return data.display_name ?? `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`;
  } catch {
    return `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`;
  }
}

// ============================================================
// 3. Google Distance Matrix API (accurate road distance & ETA)
// ============================================================

interface GoogleDistanceMatrixResponse {
  status: string;
  rows?: Array<{
    elements?: Array<{
      status: string;
      distance?: { value: number; text: string };
      duration?: { value: number; text: string };
      duration_in_traffic?: { value: number; text: string };
    }>;
  }>;
}

/**
 * Measures road distance and live-traffic ETA from one origin to one or more
 * destinations using the Google Maps Distance Matrix API (with Haversine fallback).
 */
export async function calculateGoogleDistanceMatrix(
  origin: Coordinates,
  destinations: Coordinates[]
): Promise<DistanceMeasurement[]> {
  if (destinations.length === 0) return [];

  const googleKey = getGoogleApiKey();
  if (googleKey) {
    try {
      const destParam = destinations
        .map((d) => `${d.latitude},${d.longitude}`)
        .join('|');
      const params = new URLSearchParams({
        origins: `${origin.latitude},${origin.longitude}`,
        destinations: destParam,
        mode: 'driving',
        departure_time: 'now',
        units: 'metric',
        key: googleKey,
      });

      const res = await fetch(
        `https://maps.googleapis.com/maps/api/distancematrix/json?${params.toString()}`
      );
      if (res.ok) {
        const json = (await res.json()) as GoogleDistanceMatrixResponse;
        const elements = json.rows?.[0]?.elements;
        if (json.status === 'OK' && elements && elements.length === destinations.length) {
          return elements.map((el, idx) => {
            if (el.status === 'OK' && el.distance && (el.duration_in_traffic || el.duration)) {
              const distanceKm = Math.max(0.1, Number((el.distance.value / 1000).toFixed(2)));
              const rawSeconds = (el.duration_in_traffic ?? el.duration)!.value;
              const durationMin = Math.max(
                2,
                Math.round((rawSeconds / 60) * TRICYCLE_DURATION_FACTOR)
              );
              return {
                distanceKm,
                durationMin,
                distanceText: el.distance.text,
                durationText: `${durationMin} mins`,
                source: 'google_distance_matrix',
              };
            }
            const straight = haversineKm(origin, destinations[idx]);
            const estKm = Math.max(0.2, Number((straight * 1.2).toFixed(2)));
            const estMin = estimateFallbackDurationMin(estKm);
            return {
              distanceKm: estKm,
              durationMin: estMin,
              distanceText: `${estKm.toFixed(1)} km`,
              durationText: `${estMin} mins`,
              source: 'haversine',
            };
          });
        }
      }
    } catch {
      // Fall back to Haversine below
    }
  }

  return destinations.map((dest) => {
    const straight = haversineKm(origin, dest);
    const estKm = Math.max(0.2, Number((straight * 1.2).toFixed(2)));
    const estMin = estimateFallbackDurationMin(estKm);
    return {
      distanceKm: estKm,
      durationMin: estMin,
      distanceText: `${estKm.toFixed(1)} km`,
      durationText: `${estMin} mins`,
      source: 'haversine',
    };
  });
}

export async function calculateRoadDistance(
  origin: Coordinates,
  destination: Coordinates
): Promise<DistanceMeasurement> {
  const [first] = await calculateGoogleDistanceMatrix(origin, [destination]);
  return first;
}

// ============================================================
// 4. Route Estimation (Google Directions API -> OSRM -> Haversine)
// ============================================================

interface GoogleDirectionsResponse {
  status: string;
  routes?: Array<{
    overview_polyline?: { points?: string };
    legs?: Array<{
      distance?: { value: number };
      duration?: { value: number };
      duration_in_traffic?: { value: number };
    }>;
  }>;
}

interface OsrmResponse {
  routes?: Array<{
    distance: number;
    duration: number;
    geometry?: {
      coordinates: Array<[number, number]>;
    };
  }>;
}

export async function estimateRoute(
  pickup: Coordinates,
  dropoff: Coordinates
): Promise<RouteEstimate> {
  const googleKey = getGoogleApiKey();
  if (googleKey) {
    try {
      const params = new URLSearchParams({
        origin: `${pickup.latitude},${pickup.longitude}`,
        destination: `${dropoff.latitude},${dropoff.longitude}`,
        mode: 'driving',
        departure_time: 'now',
        units: 'metric',
        key: googleKey,
      });

      const res = await fetch(
        `https://maps.googleapis.com/maps/api/directions/json?${params.toString()}`
      );
      if (res.ok) {
        const json = (await res.json()) as GoogleDirectionsResponse;
        const route = json.routes?.[0];
        const leg = route?.legs?.[0];
        if (json.status === 'OK' && route && leg?.distance && (leg.duration_in_traffic || leg.duration)) {
          const distanceKm = Math.max(0.1, Number((leg.distance.value / 1000).toFixed(2)));
          const rawSeconds = (leg.duration_in_traffic ?? leg.duration)!.value;
          const durationMin = Math.max(
            2,
            Math.round((rawSeconds / 60) * TRICYCLE_DURATION_FACTOR)
          );
          const encoded = route.overview_polyline?.points;
          const polyline = encoded ? decodeGooglePolyline(encoded) : [pickup, dropoff];

          return { distanceKm, durationMin, polyline };
        }
      }
    } catch {
      // Fall back to OSRM / Haversine below
    }
  }

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${pickup.longitude},${pickup.latitude};${dropoff.longitude},${dropoff.latitude}?overview=full&geometries=geojson`;
    const response = await fetch(url);
    if (response.ok) {
      const json = (await response.json()) as OsrmResponse;
      const route = json.routes?.[0];
      if (route) {
        const distanceKm = Math.max(0.1, Number((route.distance / 1000).toFixed(2)));
        const durationMin = Math.max(
          2,
          Math.round((route.duration / 60) * TRICYCLE_DURATION_FACTOR)
        );
        const polyline: Coordinates[] =
          route.geometry?.coordinates.map(([lng, lat]) => ({
            latitude: lat,
            longitude: lng,
          })) ?? [pickup, dropoff];

        return { distanceKm, durationMin, polyline };
      }
    }
  } catch {
    // Fallback to Haversine below
  }

  const straightKm = haversineKm(pickup, dropoff);
  const distanceKm = Math.max(0.2, Number((straightKm * 1.2).toFixed(2)));
  const durationMin = estimateFallbackDurationMin(distanceKm);
  return {
    distanceKm,
    durationMin,
    polyline: [pickup, dropoff],
  };
}
