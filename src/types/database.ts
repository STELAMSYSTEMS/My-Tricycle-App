export type UserRole = 'rider' | 'driver' | 'admin';

export type RideStatus =
  | 'requested'
  | 'accepted'
  | 'arriving'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  role: UserRole;
  avatar_url: string | null;
  rating_avg: number;
  rating_count: number;
  created_at: string;
  updated_at: string;
}

export interface DriverProfile {
  user_id: string;
  tricycle_plate: string;
  body_number: string;
  permit_ref: string;
  vehicle_notes: string;
  is_verified: boolean;
  is_online: boolean;
  is_available: boolean;
  current_lat: number | null;
  current_lng: number | null;
  heading: number | null;
  location_updated_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface FareRule {
  id: string;
  name: string;
  base_fare: number;
  per_km_rate: number;
  per_min_rate: number;
  minimum_fare: number;
  night_surcharge_multiplier: number;
  surge_multiplier: number;
  extra_passenger_fee: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Ride {
  id: string;
  rider_id: string;
  driver_id: string | null;
  fare_rule_id: string | null;
  status: RideStatus;
  pickup_lat: number;
  pickup_lng: number;
  pickup_address: string;
  dropoff_lat: number;
  dropoff_lng: number;
  dropoff_address: string;
  passenger_count: number;
  estimated_fare: number;
  final_fare: number | null;
  distance_km: number;
  duration_min: number;
  requested_at: string;
  accepted_at: string | null;
  arriving_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  cancelled_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface RideMessage {
  id: string;
  ride_id: string;
  sender_id: string;
  body: string;
  created_at: string;
}

export interface RideRating {
  id: string;
  ride_id: string;
  rater_id: string;
  ratee_id: string;
  score: number;
  comment: string;
  created_at: string;
}

export interface FareEstimateResult {
  fare_rule_id: string;
  rule_name: string;
  base_fare: number;
  distance_charge: number;
  time_charge: number;
  extra_passenger_charge: number;
  surge_multiplier: number;
  night_multiplier: number;
  minimum_fare: number;
  total_fare: number;
}

export interface NearbyDriverRow {
  user_id: string;
  full_name: string;
  rating_avg: number;
  rating_count: number;
  tricycle_plate: string;
  body_number: string;
  permit_ref: string;
  current_lat: number;
  current_lng: number;
  heading: number | null;
  location_updated_at: string | null;
  distance_km: number;
}
