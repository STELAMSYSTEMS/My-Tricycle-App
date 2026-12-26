import type { RideStatus } from '../types/database';
import type { Coordinates, RideWithDetails } from '../types/ride';

const STATUS_TEXT: Record<RideStatus, string> = {
  requested: 'Finding a tricycle',
  accepted: 'Driver assigned',
  arriving: 'Driver arriving at pickup',
  in_progress: 'Trip in progress',
  completed: 'Trip completed',
  cancelled: 'Trip cancelled',
};

export const EMERGENCY_PHONE_NUMBER = '112';

export function generateRidePin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function verifyRidePin(expectedPin: string | null | undefined, enteredPin: string): boolean {
  if (!expectedPin) return true;
  return expectedPin.trim() === enteredPin.trim();
}

export function generateReferralCode(userId: string): string {
  const clean = userId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const suffix = (clean.slice(0, 6) || 'RIDE01').padEnd(6, 'X');
  return `9JA-${suffix}`;
}

export function isValidReferralCode(code: string): boolean {
  return /^9JA-[A-Z0-9]{4,10}$/.test(code.trim().toUpperCase());
}

export function buildMapsPinUrl(coords: Coordinates): string {
  return `https://www.google.com/maps?q=${coords.latitude.toFixed(6)},${coords.longitude.toFixed(6)}`;
}

export function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function buildLiveTripShareMessage(
  ride: RideWithDetails,
  liveCoords?: Coordinates | null
): string {
  const coords: Coordinates = liveCoords ?? {
    latitude: ride.pickup_lat,
    longitude: ride.pickup_lng,
  };
  const mapUrl = buildMapsPinUrl(coords);
  const statusLabel = STATUS_TEXT[ride.status];

  const lines: string[] = [
    `9JA Ride — Live Trip Update`,
    `Status: ${statusLabel}`,
    `Pickup: ${ride.pickup_address}`,
    `Destination: ${ride.dropoff_address}`,
  ];

  if (ride.driver) {
    lines.push(
      `Driver: ${ride.driver.full_name} (★ ${Number(ride.driver.rating_avg).toFixed(1)})`
    );
  }

  if (ride.driver_profile) {
    const plate = ride.driver_profile.tricycle_plate || 'N/A';
    const body = ride.driver_profile.body_number || 'N/A';
    lines.push(`Keke Plate: ${plate} | Body No: ${body}`);
    if (ride.driver_profile.permit_ref) {
      lines.push(`Permit Ref: ${ride.driver_profile.permit_ref}`);
    }
  }

  lines.push(`Live Location: ${mapUrl}`);
  return lines.join('\n');
}

export function buildSosMessage(
  ride: RideWithDetails,
  role: 'rider' | 'driver',
  liveCoords?: Coordinates | null
): string {
  const coords: Coordinates = liveCoords ?? {
    latitude: ride.pickup_lat,
    longitude: ride.pickup_lng,
  };
  const mapUrl = buildMapsPinUrl(coords);

  const lines: string[] = [
    `🚨 SOS EMERGENCY ALERT — 9JA Ride`,
    `I need urgent help during a tricycle trip (${role}).`,
    `Trip ID: ${ride.id}`,
    `Pickup: ${ride.pickup_address}`,
    `Destination: ${ride.dropoff_address}`,
  ];

  if (role === 'rider' && ride.driver) {
    lines.push(`Driver: ${ride.driver.full_name}`);
  } else if (role === 'driver' && ride.rider) {
    lines.push(`Passenger: ${ride.rider.full_name}`);
  }

  if (ride.driver_profile) {
    const plate = ride.driver_profile.tricycle_plate || 'N/A';
    const body = ride.driver_profile.body_number || 'N/A';
    lines.push(`Keke Plate: ${plate} | Body No: ${body}`);
    if (ride.driver_profile.permit_ref) {
      lines.push(`Permit Ref: ${ride.driver_profile.permit_ref}`);
    }
  }

  lines.push(`Current GPS: ${mapUrl}`);
  return lines.join('\n');
}
