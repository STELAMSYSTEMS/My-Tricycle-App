import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../lib/theme';
import type { MapCanvasProps } from './MapCanvas';

/**
 * Interactive web map (Leaflet + OpenStreetMap tiles) that mirrors native
 * react-native-maps behavior: live pan/zoom, click or drag to drop pins,
 * pickup/dropoff/tricycle markers, and route polylines.
 */
export function MapCanvas({
  center,
  pickup,
  dropoff,
  driverLocation,
  nearbyDrivers = [],
  polyline = [],
  pickMode = null,
  onCenterChange,
  style,
}: MapCanvasProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const onCenterChangeRef = useRef(onCenterChange);
  onCenterChangeRef.current = onCenterChange;

  const pickModeRef = useRef(pickMode);
  pickModeRef.current = pickMode;

  // Receive pan/click coordinate updates from the embedded map
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const data = event.data;
      if (
        data &&
        data.type === 'MAP_CENTER_CHANGE' &&
        typeof data.latitude === 'number' &&
        typeof data.longitude === 'number' &&
        pickModeRef.current &&
        onCenterChangeRef.current
      ) {
        onCenterChangeRef.current({
          latitude: Number(data.latitude.toFixed(6)),
          longitude: Number(data.longitude.toFixed(6)),
        });
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  // Push live state updates into the iframe without reloading the map tiles
  useEffect(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(
      {
        type: 'UPDATE_MAP_STATE',
        payload: {
          center,
          pickup: pickup ?? null,
          dropoff: dropoff ?? null,
          driverLocation: driverLocation ?? null,
          nearbyDrivers: nearbyDrivers.map((d) => ({
            id: d.user_id,
            lat: d.current_lat,
            lng: d.current_lng,
            label: `${d.full_name} (${d.distance_km.toFixed(1)} km)`,
          })),
          polyline,
          pickMode,
        },
      },
      '*'
    );
  }, [
    center.latitude,
    center.longitude,
    pickup?.latitude,
    pickup?.longitude,
    dropoff?.latitude,
    dropoff?.longitude,
    driverLocation?.latitude,
    driverLocation?.longitude,
    nearbyDrivers,
    polyline,
    pickMode,
  ]);

  const initialHtml = useMemo(() => {
    const initLat = center.latitude;
    const initLng = center.longitude;
    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; font-family: system-ui, -apple-system, sans-serif; }
    .trike-pin {
      background: #ffffff;
      border: 2px solid #0F766E;
      border-radius: 9999px;
      width: 30px;
      height: 30px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 16px;
      box-shadow: 0 2px 6px rgba(0,0,0,0.22);
    }
    .driver-pin {
      background: #F59E0B;
      border: 2px solid #ffffff;
      border-radius: 9999px;
      width: 34px;
      height: 34px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.3);
    }
    .dot-pin {
      width: 16px;
      height: 16px;
      border-radius: 9999px;
      border: 3px solid #ffffff;
      box-shadow: 0 2px 6px rgba(0,0,0,0.35);
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    const map = L.map('map', { zoomControl: true }).setView([${initLat}, ${initLng}], 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    let currentPickMode = null;
    let lastCenterKey = '${initLat.toFixed(4)},${initLng.toFixed(4)}';
    let hasRouteFitted = false;

    function makeDotIcon(color) {
      return L.divIcon({
        className: '',
        html: '<div class="dot-pin" style="background:' + color + '"></div>',
        iconSize: [22, 22],
        iconAnchor: [11, 11]
      });
    }

    const trikeIcon = L.divIcon({
      className: '',
      html: '<div class="trike-pin">🛺</div>',
      iconSize: [30, 30],
      iconAnchor: [15, 15]
    });

    const driverIcon = L.divIcon({
      className: '',
      html: '<div class="driver-pin">🛺</div>',
      iconSize: [34, 34],
      iconAnchor: [17, 17]
    });

    map.on('moveend', function () {
      if (!currentPickMode) return;
      const c = map.getCenter();
      window.parent.postMessage({ type: 'MAP_CENTER_CHANGE', latitude: c.lat, longitude: c.lng }, '*');
    });

    map.on('click', function (e) {
      if (!currentPickMode) return;
      map.panTo(e.latlng);
      window.parent.postMessage({ type: 'MAP_CENTER_CHANGE', latitude: e.latlng.lat, longitude: e.latlng.lng }, '*');
    });

    window.addEventListener('message', function (event) {
      if (!event.data || event.data.type !== 'UPDATE_MAP_STATE') return;
      const s = event.data.payload;
      currentPickMode = s.pickMode;
      layerGroup.clearLayers();

      const boundsPoints = [];

      if (s.pickup) {
        L.marker([s.pickup.latitude, s.pickup.longitude], { icon: makeDotIcon('#0F766E') })
          .bindPopup('Pickup')
          .addTo(layerGroup);
        boundsPoints.push([s.pickup.latitude, s.pickup.longitude]);
      }

      if (s.dropoff) {
        L.marker([s.dropoff.latitude, s.dropoff.longitude], { icon: makeDotIcon('#DC2626') })
          .bindPopup('Drop-off')
          .addTo(layerGroup);
        boundsPoints.push([s.dropoff.latitude, s.dropoff.longitude]);
      }

      if (s.driverLocation) {
        L.marker([s.driverLocation.latitude, s.driverLocation.longitude], { icon: driverIcon })
          .bindPopup('Your Tricycle')
          .addTo(layerGroup);
        boundsPoints.push([s.driverLocation.latitude, s.driverLocation.longitude]);
      }

      (s.nearbyDrivers || []).forEach(function (d) {
        L.marker([d.lat, d.lng], { icon: trikeIcon })
          .bindPopup(d.label)
          .addTo(layerGroup);
      });

      if (s.polyline && s.polyline.length >= 2) {
        const latlngs = s.polyline.map(function (p) { return [p.latitude, p.longitude]; });
        L.polyline(latlngs, { color: '#0F766E', weight: 4, opacity: 0.9 }).addTo(layerGroup);
      }

      if (boundsPoints.length >= 2 && !s.pickMode) {
        if (!hasRouteFitted) {
          map.fitBounds(boundsPoints, { padding: [50, 50] });
          hasRouteFitted = true;
        }
      } else {
        hasRouteFitted = false;
        if (s.center && !s.pickMode) {
          const key = s.center.latitude.toFixed(4) + ',' + s.center.longitude.toFixed(4);
          if (key !== lastCenterKey) {
            lastCenterKey = key;
            map.setView([s.center.latitude, s.center.longitude], 15);
          }
        }
      }
    });
  </script>
</body>
</html>`;
  }, []);

  return (
    <View style={[styles.container, style]}>
      <iframe
        ref={iframeRef}
        title="Live Tricycle Map"
        srcDoc={initialHtml}
        style={{ width: '100%', height: '100%', border: 0 }}
      />

      {pickMode && (
        <View pointerEvents="none" style={styles.centerPinOverlay}>
          <View
            style={[
              styles.centerPinBubble,
              { backgroundColor: pickMode === 'pickup' ? COLORS.primary : COLORS.danger },
            ]}
          >
            <Text style={styles.centerPinText}>
              {pickMode === 'pickup'
                ? 'Drag or tap map for Pickup'
                : 'Drag or tap map for Drop-off'}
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
    backgroundColor: '#E2EFEA',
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
