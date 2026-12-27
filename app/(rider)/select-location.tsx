import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useLocation } from '../../src/hooks/useLocation';
import { LocationSearchModal } from '../../src/components/LocationSearchModal';
import { useRiderDrawer } from '../../src/components/RiderDrawerContext';
import type { PlaceSelection } from '../../src/types/ride';

export default function SelectLocationScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    target?: string;
    lat?: string;
    lng?: string;
  }>();

  const location = useLocation();
  const { openDrawer } = useRiderDrawer();
  const target: 'pickup' | 'dropoff' = params.target === 'pickup' ? 'pickup' : 'dropoff';

  const nearCoords =
    params.lat && params.lng && !Number.isNaN(Number(params.lat)) && !Number.isNaN(Number(params.lng))
      ? { latitude: Number(params.lat), longitude: Number(params.lng) }
      : location.coords;

  const returnToMap = (extraParams: Record<string, string>) => {
    router.navigate({
      pathname: '/(rider)',
      params: {
        ...extraParams,
        selectionTs: String(Date.now()),
      },
    });
  };

  const handleSelect = (place: PlaceSelection) => {
    returnToMap({
      selectedTarget: target,
      selectedAddress: place.address,
      selectedLat: String(place.latitude),
      selectedLng: String(place.longitude),
    });
  };

  const handleUseCurrentLocation = async () => {
    const fresh = (await location.requestAndFetch()) ?? location.coords;
    returnToMap({
      selectedTarget: 'pickup',
      useCurrentGps: '1',
      selectedLat: String(fresh.latitude),
      selectedLng: String(fresh.longitude),
    });
  };

  const handlePickOnMap = () => {
    returnToMap({
      pickOnMapTarget: target,
      selectedLat: String(nearCoords.latitude),
      selectedLng: String(nearCoords.longitude),
    });
  };

  return (
    <LocationSearchModal
      key={target}
      visible
      asScreen
      title={target === 'pickup' ? 'Set Pickup Location' : 'Where are you going?'}
      near={nearCoords}
      areaContext={location.areaContext}
      onUseCurrentLocation={
        target === 'pickup' ? () => void handleUseCurrentLocation() : undefined
      }
      onSelect={handleSelect}
      onPickOnMap={handlePickOnMap}
      onOpenMenu={openDrawer}
      onClose={() => router.navigate('/(rider)')}
    />
  );
}
