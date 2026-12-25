import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLocalFareEstimate,
  decodeGooglePolyline,
  estimateFallbackDurationMin,
  formatCurrency,
  formatDistance,
  formatDuration,
  haversineKm,
} from '../src/lib/geo.ts';
import { createChunkedStore, type KeyValueStore } from '../src/lib/chunkedStore.ts';
import {
  canTransitionStatus,
  getNextDriverStatus,
  isActiveRideStatus,
} from '../src/types/ride.ts';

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
