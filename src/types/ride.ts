import type { DriverProfile, Profile, Ride, RideMode, RideStatus } from './database';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface PlaceSelection {
  address: string;
  latitude: number;
  longitude: number;
}

export type LandmarkCategory = 'junction' | 'market' | 'campus' | 'hub';

export interface LocalLandmark {
  id: string;
  shortName: string;
  address: string;
  latitude: number;
  longitude: number;
  category: LandmarkCategory;
}

export const WEEKDAY_OPTIONS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export const RIDE_MODE_META: Record<
  RideMode,
  {
    label: string;
    shortLabel: string;
    subtitle: string;
    icon: 'car-sport' | 'people' | 'cube';
  }
> = {
  charter: {
    label: 'Drop (Charter)',
    shortLabel: 'Drop',
    subtitle: 'Whole keke',
    icon: 'car-sport',
  },
  shared: {
    label: 'Along (Shared)',
    shortLabel: 'Along',
    subtitle: 'Pay per seat',
    icon: 'people',
  },
  delivery: {
    label: 'Keke Send (Parcel)',
    shortLabel: 'Send',
    subtitle: 'Parcel & market',
    icon: 'cube',
  },
};

export interface RouteEstimate {
  distanceKm: number;
  durationMin: number;
  polyline: Coordinates[];
}

export interface RideWithDetails extends Ride {
  rider?: Pick<Profile, 'id' | 'full_name' | 'phone' | 'rating_avg' | 'rating_count'> | null;
  driver?: Pick<Profile, 'id' | 'full_name' | 'phone' | 'rating_avg' | 'rating_count'> | null;
  driver_profile?: Pick<
    DriverProfile,
    | 'user_id'
    | 'tricycle_plate'
    | 'body_number'
    | 'permit_ref'
    | 'vehicle_notes'
    | 'current_lat'
    | 'current_lng'
    | 'heading'
    | 'location_updated_at'
  > | null;
}

export const ACTIVE_RIDE_STATUSES: RideStatus[] = [
  'requested',
  'accepted',
  'arriving',
  'in_progress',
];

export const RIDE_STATUS_STEPS: RideStatus[] = [
  'requested',
  'accepted',
  'arriving',
  'in_progress',
  'completed',
];

export const RIDE_STATUS_LABELS: Record<RideStatus, string> = {
  requested: 'Finding a tricycle',
  accepted: 'Driver assigned',
  arriving: 'Driver arriving at pickup',
  in_progress: 'Trip in progress',
  completed: 'Trip completed',
  cancelled: 'Trip cancelled',
};

export function isActiveRideStatus(status: RideStatus): boolean {
  return ACTIVE_RIDE_STATUSES.includes(status);
}

export function getNextDriverStatus(current: RideStatus): RideStatus | null {
  switch (current) {
    case 'accepted':
      return 'arriving';
    case 'arriving':
      return 'in_progress';
    case 'in_progress':
      return 'completed';
    default:
      return null;
  }
}

export function getNextDriverActionLabel(current: RideStatus): string | null {
  switch (current) {
    case 'accepted':
      return 'Arrived at Pickup';
    case 'arriving':
      return 'Start Trip';
    case 'in_progress':
      return 'Complete Trip';
    default:
      return null;
  }
}

export function canTransitionStatus(
  from: RideStatus,
  to: RideStatus,
  actor: 'rider' | 'driver' | 'admin'
): boolean {
  if (from === 'completed' || from === 'cancelled') {
    return false;
  }

  if (to === 'cancelled') {
    if (actor === 'rider' && from === 'in_progress') {
      return false;
    }
    return true;
  }

  if (actor === 'rider') {
    return false;
  }

  if (from === 'accepted' && to === 'arriving') return true;
  if ((from === 'accepted' || from === 'arriving') && to === 'in_progress') return true;
  if (from === 'in_progress' && to === 'completed') return true;

  return false;
}
