import type { Coordinates } from '../types/ride';
import type { FareEstimateResult, FareRule, RideMode } from '../types/database';

const EARTH_RADIUS_KM = 6371;
const AVERAGE_TRICYCLE_SPEED_KMH = 20;
const DEFAULT_CURRENCY_SYMBOL = process.env.EXPO_PUBLIC_CURRENCY_SYMBOL ?? '₦';

export function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function haversineKm(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLng = toRadians(b.longitude - a.longitude);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * sinLng * sinLng;
  return Number((EARTH_RADIUS_KM * 2 * Math.asin(Math.min(1, Math.sqrt(h)))).toFixed(2));
}

export function estimateFallbackDurationMin(distanceKm: number): number {
  const safeDist = Math.max(distanceKm, 0.1);
  return Math.max(2, Math.round((safeDist / AVERAGE_TRICYCLE_SPEED_KMH) * 60));
}

export function estimatePickupEtaMin(distanceKm: number): number {
  if (!Number.isFinite(distanceKm) || distanceKm <= 0) return 1;
  return Math.max(1, Math.min(25, Math.ceil((distanceKm / AVERAGE_TRICYCLE_SPEED_KMH) * 60)));
}

export interface OfferStrength {
  level: 'low' | 'fair' | 'priority';
  label: string;
  color: string;
  bg: string;
}

export function getOfferStrength(offeredFare: number, suggestedFare: number): OfferStrength {
  const safeSuggested = Math.max(50, suggestedFare);
  const delta = offeredFare - safeSuggested;
  const ratio = delta / safeSuggested;

  if (delta >= 100 || ratio >= 0.1) {
    return {
      level: 'priority',
      label: 'Priority • Fast driver match',
      color: '#065F46',
      bg: '#D1FAE5',
    };
  }
  if (ratio <= -0.15) {
    return {
      level: 'low',
      label: 'Low • Drivers may skip',
      color: '#991B1B',
      bg: '#FEE2E2',
    };
  }
  return {
    level: 'fair',
    label: 'Fair • Good pickup chance',
    color: '#92400E',
    bg: '#FEF3C7',
  };
}

export function isNightHours(date: Date = new Date()): boolean {
  const hour = date.getHours();
  return hour >= 22 || hour < 5;
}

export function roundToNearest50(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.max(50, Math.round(amount / 50) * 50);
}

export function computeLocalFareEstimate(
  rule: Pick<
    FareRule,
    | 'id'
    | 'name'
    | 'base_fare'
    | 'per_km_rate'
    | 'per_min_rate'
    | 'minimum_fare'
    | 'night_surcharge_multiplier'
    | 'surge_multiplier'
    | 'extra_passenger_fee'
  >,
  distanceKm: number,
  durationMin: number,
  passengerCount: number = 1,
  isNight: boolean = false,
  rideMode: RideMode = 'charter'
): FareEstimateResult {
  const safeDist = Math.max(0, distanceKm);
  const safeDur = Math.max(0, durationMin);
  const safePax = Math.max(1, Math.min(6, Math.round(passengerCount)));

  const distanceCharge = Number((safeDist * rule.per_km_rate).toFixed(2));
  const timeCharge = Number((safeDur * rule.per_min_rate).toFixed(2));
  const nightMultiplier = isNight ? rule.night_surcharge_multiplier : 1;

  if (rideMode === 'shared') {
    // Shared ("Along") charges ~45% of the single-ride base+distance+time per seat
    const perSeatBase = rule.base_fare * 0.45;
    const perSeatDist = distanceCharge * 0.45;
    const perSeatTime = timeCharge * 0.45;
    const rawTotal =
      (perSeatBase + perSeatDist + perSeatTime) *
      safePax *
      rule.surge_multiplier *
      nightMultiplier;
    const minShared = rule.minimum_fare * 0.5 * safePax;
    const totalFare = Math.max(roundToNearest50(rawTotal), Number(minShared.toFixed(2)));

    return {
      fare_rule_id: rule.id,
      rule_name: `${rule.name} • Along`,
      base_fare: Number((perSeatBase * safePax).toFixed(2)),
      distance_charge: Number((perSeatDist * safePax).toFixed(2)),
      time_charge: Number((perSeatTime * safePax).toFixed(2)),
      extra_passenger_charge: 0,
      surge_multiplier: rule.surge_multiplier,
      night_multiplier: nightMultiplier,
      minimum_fare: Number(minShared.toFixed(2)),
      ride_mode: 'shared',
      total_fare: totalFare,
    };
  }

  if (rideMode === 'delivery') {
    // Keke Send (Parcel & Market Delivery): single keke rate + small flat handling fee
    const handlingFee = 150;
    const rawTotal =
      (rule.base_fare + distanceCharge + timeCharge + handlingFee) *
      rule.surge_multiplier *
      nightMultiplier;
    const totalFare = Math.max(roundToNearest50(rawTotal), rule.minimum_fare);

    return {
      fare_rule_id: rule.id,
      rule_name: `${rule.name} • Send`,
      base_fare: rule.base_fare,
      distance_charge: distanceCharge,
      time_charge: timeCharge,
      extra_passenger_charge: handlingFee,
      surge_multiplier: rule.surge_multiplier,
      night_multiplier: nightMultiplier,
      minimum_fare: rule.minimum_fare,
      ride_mode: 'delivery',
      total_fare: totalFare,
    };
  }

  const extraPassengerCharge = Number(((safePax - 1) * rule.extra_passenger_fee).toFixed(2));

  const subtotal =
    (rule.base_fare + distanceCharge + timeCharge + extraPassengerCharge) *
    rule.surge_multiplier *
    nightMultiplier;

  const totalFare = Math.max(Number(subtotal.toFixed(2)), rule.minimum_fare);

  return {
    fare_rule_id: rule.id,
    rule_name: rule.name,
    base_fare: rule.base_fare,
    distance_charge: distanceCharge,
    time_charge: timeCharge,
    extra_passenger_charge: extraPassengerCharge,
    surge_multiplier: rule.surge_multiplier,
    night_multiplier: nightMultiplier,
    minimum_fare: rule.minimum_fare,
    ride_mode: 'charter',
    total_fare: totalFare,
  };
}

export function formatCurrency(amount: number, symbol: string = DEFAULT_CURRENCY_SYMBOL): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${symbol}${safe.toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDistance(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '0 m';
  if (km < 1) {
    return `${Math.round(km * 1000)} m`;
  }
  return `${km.toFixed(1)} km`;
}

export function formatDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '1 min';
  const rounded = Math.max(1, Math.round(minutes));
  if (rounded < 60) {
    return `${rounded} min`;
  }
  const hrs = Math.floor(rounded / 60);
  const rem = rounded % 60;
  return rem === 0 ? `${hrs} hr` : `${hrs} hr ${rem} min`;
}

/**
 * Decodes an encoded polyline string returned by Google Directions API
 * into an array of { latitude, longitude } coordinates.
 */
export function decodeGooglePolyline(encoded: string): Coordinates[] {
  const points: Coordinates[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lat += dLat;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lng += dLng;

    points.push({
      latitude: Number((lat / 1e5).toFixed(6)),
      longitude: Number((lng / 1e5).toFixed(6)),
    });
  }

  return points;
}
