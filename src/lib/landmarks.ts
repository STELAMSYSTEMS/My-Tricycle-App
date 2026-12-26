import { haversineKm } from './geo';
import type { Coordinates, LocalLandmark } from '../types/ride';

/**
 * Popular local junctions, markets, campuses, and transit hubs
 * for 1-tap destination selection where exact street numbers are rare.
 */
export const LOCAL_LANDMARKS: LocalLandmark[] = [
  {
    id: 'ugbor-junction',
    shortName: 'Ugbor Junction',
    address: 'Ugbor Junction, GRA, Benin City, Edo State, Nigeria',
    latitude: 6.2787,
    longitude: 5.6059,
    category: 'junction',
  },
  {
    id: 'ring-road',
    shortName: 'Ring Road',
    address: 'Ring Road (Oba Ovonramwen Square), Oredo, Benin City, Edo State, Nigeria',
    latitude: 6.335,
    longitude: 5.6275,
    category: 'hub',
  },
  {
    id: 'new-benin-market',
    shortName: 'New Benin Market',
    address: 'New Benin Market, New Lagos Road, Benin City, Edo State, Nigeria',
    latitude: 6.3484,
    longitude: 5.6288,
    category: 'market',
  },
  {
    id: 'uniben-gate',
    shortName: 'UNIBEN Main Gate',
    address: 'University of Benin Main Gate, Ugbowo, Benin City, Edo State, Nigeria',
    latitude: 6.3988,
    longitude: 5.6119,
    category: 'campus',
  },
  {
    id: 'ekosodin-gate',
    shortName: 'Ekosodin Gate',
    address: 'Ekosodin Gate, Ugbowo, Benin City, Edo State, Nigeria',
    latitude: 6.4042,
    longitude: 5.6048,
    category: 'campus',
  },
  {
    id: 'airport-road',
    shortName: 'Airport Road',
    address: 'Benin Airport Road, Oredo, Benin City, Edo State, Nigeria',
    latitude: 6.317,
    longitude: 5.5995,
    category: 'hub',
  },
  {
    id: 'mission-road',
    shortName: 'Mission Road',
    address: 'Mission Road, Oredo, Benin City, Edo State, Nigeria',
    latitude: 6.3338,
    longitude: 5.6352,
    category: 'junction',
  },
  {
    id: 'sapele-road',
    shortName: 'Sapele Road',
    address: 'Sapele Road Junction, Oredo, Benin City, Edo State, Nigeria',
    latitude: 6.3065,
    longitude: 5.6345,
    category: 'junction',
  },
];

export function getSuggestedLandmarks(
  center?: Coordinates | null,
  limit: number = 8
): Array<LocalLandmark & { distanceKm: number | null }> {
  if (!center) {
    return LOCAL_LANDMARKS.slice(0, limit).map((l) => ({ ...l, distanceKm: null }));
  }

  return LOCAL_LANDMARKS.map((landmark) => ({
    ...landmark,
    distanceKm: haversineKm(center, {
      latitude: landmark.latitude,
      longitude: landmark.longitude,
    }),
  }))
    .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0))
    .slice(0, limit);
}
