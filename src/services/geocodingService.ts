import { Platform } from 'react-native';
import { APP_CONFIG } from '../lib/config';
import {
  decodeGooglePolyline,
  estimateFallbackDurationMin,
  haversineKm,
} from '../lib/geo';
import type { Coordinates, PlaceSelection, RouteEstimate } from '../types/ride';

// Avoid sending User-Agent on web (triggers CORS preflight failures on Nominatim)
const NOMINATIM_HEADERS: Record<string, string> =
  Platform.OS === 'web'
    ? { Accept: 'application/json' }
    : {
        Accept: 'application/json',
        'User-Agent': '9JARide-TricycleApp/1.0',
      };

const TRICYCLE_DURATION_FACTOR = 1.15;

export interface PlaceAreaContext {
  address: string;
  countryCode?: string;
  country?: string;
  state?: string;
  city?: string;
}

export interface SearchAreaBias {
  countryCode?: string;
  country?: string;
  state?: string;
  city?: string;
  scope?: 'city' | 'state' | 'country';
}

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

interface PhotonResponse {
  features?: Array<{
    geometry?: { coordinates?: [number, number] };
    properties?: {
      name?: string;
      housenumber?: string;
      street?: string;
      district?: string;
      city?: string;
      county?: string;
      state?: string;
      country?: string;
      countrycode?: string;
    };
  }>;
}

export async function searchPlaces(
  query: string,
  near?: Coordinates | null,
  areaBias?: SearchAreaBias | null
): Promise<PlaceSelection[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const scope = areaBias?.scope ?? 'city';
  const countryCode = areaBias?.countryCode?.toLowerCase();

  // Build a context-enriched query when searching within city or state
  const contextParts: string[] = [];
  if (scope === 'city' && areaBias?.city) contextParts.push(areaBias.city);
  if ((scope === 'city' || scope === 'state') && areaBias?.state) {
    contextParts.push(areaBias.state);
  }
  if (areaBias?.country) contextParts.push(areaBias.country);

  const lowerQuery = trimmed.toLowerCase();
  const missingContext = contextParts.filter((p) => !lowerQuery.includes(p.toLowerCase()));
  const enrichedQuery =
    missingContext.length > 0 ? `${trimmed}, ${missingContext.join(', ')}` : trimmed;

  const sortByProximity = (items: PlaceSelection[]): PlaceSelection[] => {
    if (!near) return items;
    return [...items].sort(
      (a, b) =>
        haversineKm(near, { latitude: a.latitude, longitude: a.longitude }) -
        haversineKm(near, { latitude: b.latitude, longitude: b.longitude })
    );
  };

  // 1. Google Places Text Search (native only — Google REST API blocks browser CORS)
  const googleKey = getGoogleApiKey();
  if (googleKey && Platform.OS !== 'web') {
    try {
      const params = new URLSearchParams({
        query: enrichedQuery,
        key: googleKey,
      });
      if (countryCode) {
        params.set('region', countryCode);
      }
      if (near) {
        params.set('location', `${near.latitude},${near.longitude}`);
        params.set('radius', scope === 'city' ? '15000' : scope === 'state' ? '60000' : '250000');
      }

      const res = await fetch(
        `https://maps.googleapis.com/maps/api/place/textsearch/json?${params.toString()}`
      );
      if (res.ok) {
        const json = (await res.json()) as GoogleTextSearchResponse;
        if (json.status === 'OK' && json.results && json.results.length > 0) {
          const mapped = json.results
            .filter((item) => item.geometry?.location)
            .slice(0, 8)
            .map((item) => ({
              address: item.formatted_address
                ? item.name && !item.formatted_address.startsWith(item.name)
                  ? `${item.name}, ${item.formatted_address}`
                  : item.formatted_address
                : item.name ?? trimmed,
              latitude: item.geometry!.location!.lat,
              longitude: item.geometry!.location!.lng,
            }));
          return sortByProximity(mapped).slice(0, 6);
        }
      }
    } catch {
      // Fall through to Photon / Nominatim
    }
  }

  // 2. Photon (OpenStreetMap autocomplete API — fast & CORS-friendly on Web + Native)
  try {
    const params = new URLSearchParams({
      q: enrichedQuery,
      limit: '12',
    });
    if (near) {
      params.set('lat', String(near.latitude));
      params.set('lon', String(near.longitude));
    }

    const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`);
    if (res.ok) {
      const json = (await res.json()) as PhotonResponse;
      const features = json.features ?? [];

      const filtered = features
        .filter((f) => {
          const coords = f.geometry?.coordinates;
          if (!coords || coords.length < 2) return false;
          if (countryCode && f.properties?.countrycode) {
            return f.properties.countrycode.toLowerCase() === countryCode;
          }
          return true;
        })
        .map((f) => {
          const [lng, lat] = f.geometry!.coordinates!;
          const p = f.properties ?? {};
          const streetLine = [p.housenumber, p.street].filter(Boolean).join(' ');
          const primary = p.name || streetLine || trimmed;
          const parts = [
            primary,
            streetLine && streetLine !== primary ? streetLine : null,
            p.district,
            p.city || p.county,
            p.state,
            p.country,
          ].filter(Boolean);
          return {
            address: Array.from(new Set(parts)).join(', '),
            latitude: lat,
            longitude: lng,
          };
        });

      if (filtered.length > 0) {
        return sortByProximity(filtered).slice(0, 6);
      }
    }
  } catch {
    // Fall through to Nominatim
  }

  // 3. Nominatim fallback (single request to respect rate limits)
  try {
    const delta = scope === 'city' ? 0.25 : scope === 'state' ? 1.0 : 4.0;
    const params = new URLSearchParams({
      q: enrichedQuery,
      format: 'json',
      limit: '8',
      addressdetails: '1',
    });
    if (countryCode) {
      params.set('countrycodes', countryCode);
    }
    if (near) {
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
      return [];
    }

    const results = (await response.json()) as NominatimSearchResult[];
    const mapped = results.map((item) => ({
      address: item.display_name,
      latitude: Number(item.lat),
      longitude: Number(item.lon),
    }));
    return sortByProximity(mapped).slice(0, 6);
  } catch {
    throw new Error('Could not reach address search. Check your internet or tap "Choose on map".');
  }
}

// ============================================================
// 2. Reverse Geocoding (Google Geocoding API -> Nominatim fallback)
// ============================================================

interface GoogleGeocodeResponse {
  status: string;
  results?: Array<{
    formatted_address?: string;
    address_components?: Array<{
      long_name: string;
      short_name: string;
      types: string[];
    }>;
  }>;
}

interface NominatimReverseResponse {
  display_name?: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    suburb?: string;
    county?: string;
    state?: string;
    country?: string;
    country_code?: string;
  };
}

export async function reverseGeocodeDetails(coords: Coordinates): Promise<PlaceAreaContext> {
  const fallbackAddress = `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`;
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
        const first = json.results?.[0];
        if (json.status === 'OK' && first?.formatted_address) {
          const comps = first.address_components ?? [];
          const findComp = (type: string) => comps.find((c) => c.types.includes(type));
          const country = findComp('country');
          const state = findComp('administrative_area_level_1');
          const city =
            findComp('locality') ??
            findComp('administrative_area_level_2') ??
            findComp('sublocality');

          return {
            address: first.formatted_address,
            countryCode: country?.short_name?.toLowerCase(),
            country: country?.long_name,
            state: state?.long_name,
            city: city?.long_name,
          };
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
      addressdetails: '1',
    });

    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?${params.toString()}`,
      { headers: NOMINATIM_HEADERS }
    );
    if (!response.ok) {
      return { address: fallbackAddress };
    }
    const data = (await response.json()) as NominatimReverseResponse;
    const addr = data.address;
    return {
      address: data.display_name ?? fallbackAddress,
      countryCode: addr?.country_code?.toLowerCase(),
      country: addr?.country,
      state: addr?.state,
      city: addr?.city ?? addr?.town ?? addr?.county ?? addr?.suburb ?? addr?.village,
    };
  } catch {
    return { address: fallbackAddress };
  }
}

export async function reverseGeocode(coords: Coordinates): Promise<string> {
  const details = await reverseGeocodeDetails(coords);
  return details.address;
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
