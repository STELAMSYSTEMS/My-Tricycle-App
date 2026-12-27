import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLocalFareEstimate,
  decodeGooglePolyline,
  estimateFallbackDurationMin,
  estimatePickupEtaMin,
  formatCurrency,
  formatDistance,
  formatDuration,
  getOfferStrength,
  haversineKm,
  roundToNearest50,
} from '../src/lib/geo.ts';
import { createChunkedStore, type KeyValueStore } from '../src/lib/chunkedStore.ts';
import {
  canTransitionStatus,
  getNextDriverStatus,
  isActiveRideStatus,
} from '../src/types/ride.ts';
import {
  buildLiveTripShareMessage,
  buildMapsPinUrl,
  buildSosMessage,
  buildWhatsAppUrl,
  generateReferralCode,
  generateRidePin,
  isValidReferralCode,
  verifyRidePin,
} from '../src/lib/safety.ts';

describe('Geo & Fare helpers', () => {
  it('computes Haversine distance accurately between two coordinates', () => {
    const dist = haversineKm(
      { latitude: 14.6507, longitude: 121.0494 },
      { latitude: 14.676, longitude: 121.0437 }
    );
    assert.ok(dist > 2.5 && dist < 3.2, `Expected ~2.88km, got ${dist}`);
  });

  it('estimates fallback duration reasonably for local tricycle speed', () => {
    assert.equal(estimateFallbackDurationMin(2), 6);
    assert.equal(estimateFallbackDurationMin(0.05), 2);
    assert.equal(estimatePickupEtaMin(1), 3);
    assert.equal(estimatePickupEtaMin(0), 1);
  });

  it('classifies fare offer strength accurately', () => {
    assert.equal(getOfferStrength(600, 800).level, 'low');
    assert.equal(getOfferStrength(800, 800).level, 'fair');
    assert.equal(getOfferStrength(950, 800).level, 'priority');
  });

  it('calculates fare with minimum fare floor and surcharges', () => {
    const rule = {
      id: 'rule-1',
      name: 'Standard',
      base_fare: 20,
      per_km_rate: 12,
      per_min_rate: 1.5,
      minimum_fare: 25,
      night_surcharge_multiplier: 1.2,
      surge_multiplier: 1.0,
      extra_passenger_fee: 5,
    };

    // Short trip hits minimum fare floor
    const shortTrip = computeLocalFareEstimate(rule, 0.1, 1, 1, false);
    assert.equal(shortTrip.total_fare, 25);

    // 3km, 10min, 3 passengers (2 extra), night rate (1.2x):
    // (20 + 36 + 15 + 10) * 1.2 = 81 * 1.2 = 97.20
    const nightTrip = computeLocalFareEstimate(rule, 3, 10, 3, true);
    assert.equal(nightTrip.extra_passenger_charge, 10);
    assert.equal(nightTrip.night_multiplier, 1.2);
    assert.equal(nightTrip.total_fare, 97.2);
  });

  it('calculates shared (Along) seat fare lower than charter (Drop) and rounded to nearest 50', () => {
    const rule = {
      id: 'rule-ng',
      name: 'Standard Local Keke Tariff',
      base_fare: 200,
      per_km_rate: 150,
      per_min_rate: 20,
      minimum_fare: 300,
      night_surcharge_multiplier: 1.2,
      surge_multiplier: 1.0,
      extra_passenger_fee: 100,
    };

    const charter = computeLocalFareEstimate(rule, 4, 12, 1, false, 'charter');
    const shared = computeLocalFareEstimate(rule, 4, 12, 1, false, 'shared');

    assert.equal(charter.ride_mode, 'charter');
    assert.equal(shared.ride_mode, 'shared');
    assert.ok(shared.total_fare < charter.total_fare, 'Shared seat should be cheaper than charter');
    assert.equal(shared.total_fare % 50, 0, 'Shared fare should round to nearest ₦50');
    assert.equal(roundToNearest50(424), 400);
    assert.equal(roundToNearest50(426), 450);

    const delivery = computeLocalFareEstimate(rule, 4, 12, 1, false, 'delivery');
    assert.equal(delivery.ride_mode, 'delivery');
    assert.equal(delivery.extra_passenger_charge, 150);
    assert.equal(delivery.total_fare % 50, 0);
  });

  it('formats currency, distance, and duration cleanly', () => {
    assert.equal(formatCurrency(1250.5, '₦'), '₦1,250.50');
    assert.equal(formatDistance(0.45), '450 m');
    assert.equal(formatDistance(2.34), '2.3 km');
    assert.equal(formatDuration(75), '1 hr 15 min');
  });

  it('decodes Google Directions encoded polylines accurately', () => {
    // Official Google polyline example: "_p~iF~ps|U_ulLnnqC_mqNvxq`@"
    const points = decodeGooglePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
    assert.equal(points.length, 3);
    assert.ok(Math.abs(points[0].latitude - 38.5) < 0.001);
    assert.ok(Math.abs(points[0].longitude - -120.2) < 0.001);
    assert.ok(Math.abs(points[1].latitude - 40.7) < 0.001);
    assert.ok(Math.abs(points[2].latitude - 43.252) < 0.001);
  });
});

describe('Ride status state machine', () => {
  it('advances driver status strictly in order', () => {
    assert.equal(getNextDriverStatus('accepted'), 'arriving');
    assert.equal(getNextDriverStatus('arriving'), 'in_progress');
    assert.equal(getNextDriverStatus('in_progress'), 'completed');
    assert.equal(getNextDriverStatus('completed'), null);
  });

  it('enforces rider vs driver transition permissions', () => {
    assert.equal(canTransitionStatus('requested', 'cancelled', 'rider'), true);
    assert.equal(canTransitionStatus('in_progress', 'cancelled', 'rider'), false);
    assert.equal(canTransitionStatus('in_progress', 'completed', 'driver'), true);
    assert.equal(canTransitionStatus('in_progress', 'completed', 'rider'), false);
    assert.equal(canTransitionStatus('completed', 'cancelled', 'admin'), false);
    assert.equal(isActiveRideStatus('arriving'), true);
    assert.equal(isActiveRideStatus('completed'), false);
  });
});

describe('Chunked SecureStore adapter', () => {
  function createMemoryBackend(): KeyValueStore & { map: Map<string, string> } {
    const map = new Map<string, string>();
    return {
      map,
      async getItem(k) {
        return map.get(k) ?? null;
      },
      async setItem(k, v) {
        map.set(k, v);
      },
      async removeItem(k) {
        map.delete(k);
      },
    };
  }

  it('stores, reconstructs, and cleans up large session payloads', async () => {
    const backend = createMemoryBackend();
    const store = createChunkedStore(backend, 10);
    const payload = 'abcdefghijklmnopqrstuvwxyz1234567890';

    await store.setItem('sb-session', payload);
    assert.equal(backend.map.get('sb-session__chunks'), '4');
    assert.equal(await store.getItem('sb-session'), payload);

    await store.removeItem('sb-session');
    assert.equal(backend.map.size, 0);
    assert.equal(await store.getItem('sb-session'), null);
  });
});

describe('Safety & WhatsApp share helpers', () => {
  const sampleRide = {
    id: 'ride-123',
    rider_id: 'rider-1',
    driver_id: 'driver-1',
    fare_rule_id: 'default',
    status: 'in_progress' as const,
    pickup_lat: 6.2787,
    pickup_lng: 5.6059,
    pickup_address: 'Ugbor Junction, Benin City',
    dropoff_lat: 6.335,
    dropoff_lng: 5.6275,
    dropoff_address: 'Ring Road, Benin City',
    passenger_count: 1,
    estimated_fare: 850,
    final_fare: null,
    distance_km: 6.8,
    duration_min: 18,
    requested_at: '2026-12-27T00:00:00.000Z',
    accepted_at: '2026-12-27T00:01:00.000Z',
    arriving_at: null,
    started_at: '2026-12-27T00:05:00.000Z',
    completed_at: null,
    cancelled_at: null,
    cancel_reason: null,
    cancelled_by: null,
    created_at: '2026-12-27T00:00:00.000Z',
    updated_at: '2026-12-27T00:05:00.000Z',
    driver: {
      id: 'driver-1',
      full_name: 'Osaze O.',
      phone: '+2348000000000',
      rating_avg: 4.9,
      rating_count: 24,
    },
    driver_profile: {
      user_id: 'driver-1',
      tricycle_plate: 'BEN-419-KE',
      body_number: 'TODA-08',
      permit_ref: 'EDO-2026-112',
      vehicle_notes: 'Yellow keke',
      current_lat: 6.301234,
      current_lng: 5.612345,
      heading: 90,
      location_updated_at: '2026-12-27T00:06:00.000Z',
    },
  };

  it('builds a WhatsApp-ready live trip share message with plate and live GPS URL', () => {
    const msg = buildLiveTripShareMessage(sampleRide, {
      latitude: 6.301234,
      longitude: 5.612345,
    });
    assert.ok(msg.includes('BEN-419-KE'));
    assert.ok(msg.includes('TODA-08'));
    assert.ok(msg.includes('Osaze O.'));
    assert.ok(msg.includes(buildMapsPinUrl({ latitude: 6.301234, longitude: 5.612345 })));
    assert.ok(buildWhatsAppUrl(msg).startsWith('https://wa.me/?text='));
  });

  it('builds an SOS emergency message with trip ID and live coordinates', () => {
    const sos = buildSosMessage(sampleRide, 'rider', {
      latitude: 6.301234,
      longitude: 5.612345,
    });
    assert.ok(sos.includes('SOS EMERGENCY ALERT'));
    assert.ok(sos.includes('ride-123'));
    assert.ok(sos.includes('BEN-419-KE'));
    assert.ok(sos.includes('6.301234,5.612345'));
  });

  it('generates and verifies 4-digit ride start PINs', () => {
    const pin = generateRidePin();
    assert.match(pin, /^\d{4}$/);
    assert.equal(verifyRidePin(pin, pin), true);
    assert.equal(verifyRidePin(pin, '0000' === pin ? '1111' : '0000'), false);
    assert.equal(verifyRidePin(null, ''), true);
  });

  it('generates and validates 9JA referral codes', () => {
    const code = generateReferralCode('ab12cd34ef56');
    assert.equal(code, '9JA-AB12CD');
    assert.equal(isValidReferralCode(code), true);
    assert.equal(isValidReferralCode('9ja-xyz123'), true);
    assert.equal(isValidReferralCode('BAD-CODE'), false);
  });
});
