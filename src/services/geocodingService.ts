import { estimateFallbackDurationMin, haversineKm } from '../lib/geo';
import type { Coordinates, PlaceSelection, RouteEstimate } from '../types/ride';

const NOMINATIM_HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'TrikeGo-TricycleApp/1.0',
};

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

export async function reverseGeocode(coords: Coordinates): Promise<string> {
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
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${pickup.longitude},${pickup.latitude};${dropoff.longitude},${dropoff.latitude}?overview=full&geometries=geojson`;
    const response = await fetch(url);
    if (response.ok) {
      const json = (await response.json()) as OsrmResponse;
      const route = json.routes?.[0];
      if (route) {
        const distanceKm = Math.max(0.1, Number((route.distance / 1000).toFixed(2)));
        // Tricycles typically travel slightly slower than cars on local roads
        const durationMin = Math.max(2, Math.round((route.duration / 60) * 1.15));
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
