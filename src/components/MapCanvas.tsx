import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE, type Region } from 'react-native-maps';
import { APP_CONFIG } from '../lib/config';
import { COLORS } from '../lib/theme';
import type { NearbyDriverRow } from '../types/database';
import type { Coordinates } from '../types/ride';

export interface MapCanvasProps {
  center: Coordinates;
  pickup?: Coordinates | null;
  dropoff?: Coordinates | null;
  driverLocation?: Coordinates | null;
  driverHeading?: number | null;
  nearbyDrivers?: NearbyDriverRow[];
  polyline?: Coordinates[];
  pickMode?: 'pickup' | 'dropoff' | null;
  onCenterChange?: (coords: Coordinates) => void;
  style?: object;
}

export function MapCanvas({
  center,
  pickup,
  dropoff,
  driverLocation,
  driverHeading,
  nearbyDrivers = [],
  polyline = [],
  pickMode = null,
  onCenterChange,
  style,
}: MapCanvasProps) {
  const mapRef = useRef<MapView | null>(null);
  const hasFittedRouteRef = useRef(false);

  // Smoothly recenter when GPS fix arrives (when not actively dragging a pin or viewing a route)
  useEffect(() => {
    if (!mapRef.current || pickMode || hasFittedRouteRef.current) return;
    mapRef.current.animateToRegion(
      {
        latitude: center.latitude,
        longitude: center.longitude,
        latitudeDelta: 0.015,
        longitudeDelta: 0.015,
      },
      450
    );
  }, [center.latitude, center.longitude, pickMode]);

  // Fit route markers & driver in view when multiple points exist
  useEffect(() => {
    if (!mapRef.current) return;
    const points: Coordinates[] = [];
    if (pickup) points.push(pickup);
    if (dropoff) points.push(dropoff);
    if (driverLocation) points.push(driverLocation);

    if (points.length >= 2) {
      hasFittedRouteRef.current = true;
      mapRef.current.fitToCoordinates(points, {
        edgePadding: { top: 80, right: 60, bottom: 260, left: 60 },
        animated: true,
      });
    } else {
      hasFittedRouteRef.current = false;
    }
  }, [
    pickup?.latitude,
    pickup?.longitude,
    dropoff?.latitude,
    dropoff?.longitude,
    driverLocation?.latitude,
    driverLocation?.longitude,
  ]);

  const initialRegion: Region = {
    latitude: center.latitude,
    longitude: center.longitude,
    latitudeDelta: 0.015,
    longitudeDelta: 0.015,
  };

  return (
    <View style={[styles.container, style]}>
      <MapView
        ref={mapRef}
        provider={APP_CONFIG.googleMapsApiKey ? PROVIDER_GOOGLE : undefined}
        style={StyleSheet.absoluteFill}
        initialRegion={initialRegion}
        showsUserLocation
        showsMyLocationButton
        onPress={(e) => {
          if (pickMode && onCenterChange) {
            const { latitude, longitude } = e.nativeEvent.coordinate;
            onCenterChange({ latitude, longitude });
          }
        }}
        onRegionChangeComplete={(region) => {
          if (pickMode && onCenterChange) {
            onCenterChange({
              latitude: region.latitude,
              longitude: region.longitude,
            });
          }
        }}
      >
        {pickup && (
          <Marker coordinate={pickup} title="Pickup" pinColor={COLORS.primary} />
        )}

        {dropoff && (
          <Marker coordinate={dropoff} title="Drop-off" pinColor={COLORS.danger} />
        )}

        {driverLocation && (
          <Marker
            coordinate={driverLocation}
            title="Your Tricycle"
            rotation={driverHeading ?? 0}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <View style={styles.assignedTrikeBadge}>
              <Text style={styles.trikeEmoji}>🛺</Text>
            </View>
          </Marker>
        )}

        {nearbyDrivers.map((d) => (
          <Marker
            key={d.user_id}
            coordinate={{ latitude: d.current_lat, longitude: d.current_lng }}
            title={`Trike ${d.body_number || d.tricycle_plate || 'Nearby'}`}
            description={`${d.full_name} • ${d.distance_km.toFixed(1)} km away`}
          >
            <View style={styles.nearbyTrikeBadge}>
              <Text style={styles.trikeEmojiSmall}>🛺</Text>
            </View>
          </Marker>
        ))}

        {polyline.length >= 2 && (
          <Polyline
            coordinates={polyline}
            strokeColor={COLORS.primary}
            strokeWidth={4}
          />
        )}
      </MapView>

      {pickMode && (
        <View pointerEvents="none" style={styles.centerPinOverlay}>
          <View
            style={[
              styles.centerPinBubble,
              { backgroundColor: pickMode === 'pickup' ? COLORS.primary : COLORS.danger },
            ]}
          >
            <Text style={styles.centerPinText}>
              {pickMode === 'pickup' ? 'Move map for Pickup' : 'Move map for Drop-off'}
            </Text>
          </View>
          <View style={styles.centerPinStem} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  assignedTrikeBadge: {
    backgroundColor: COLORS.accent,
    borderRadius: 20,
    padding: 6,
    borderWidth: 2,
    borderColor: COLORS.white,
    elevation: 4,
  },
  nearbyTrikeBadge: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 4,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    elevation: 2,
  },
  trikeEmoji: {
    fontSize: 18,
  },
  trikeEmojiSmall: {
    fontSize: 14,
  },
  centerPinOverlay: {
    position: 'absolute',
    top: '42%',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  centerPinBubble: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  centerPinText: {
    color: COLORS.white,
    fontWeight: '700',
    fontSize: 12,
  },
  centerPinStem: {
    width: 3,
    height: 16,
    backgroundColor: COLORS.text,
  },
});
