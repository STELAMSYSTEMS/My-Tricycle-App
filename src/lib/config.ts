export const APP_CONFIG = {
  firebase: {
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '',
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? '',
    storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ?? '',
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '',
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? '',
  },
  currencySymbol: process.env.EXPO_PUBLIC_CURRENCY_SYMBOL ?? '₱',
  currencyCode: process.env.EXPO_PUBLIC_CURRENCY_CODE ?? 'PHP',
  defaultLat: Number(process.env.EXPO_PUBLIC_DEFAULT_LAT ?? '14.6507') || 14.6507,
  defaultLng: Number(process.env.EXPO_PUBLIC_DEFAULT_LNG ?? '121.0494') || 121.0494,
  googleMapsApiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ?? '',
} as const;

export function isFirebaseConfigured(): boolean {
  const { apiKey, projectId, appId } = APP_CONFIG.firebase;
  return (
    apiKey.length > 10 &&
    projectId.length > 2 &&
    appId.length > 5 &&
    !projectId.includes('your-project-id') &&
    !apiKey.includes('your-firebase-api-key')
  );
}
