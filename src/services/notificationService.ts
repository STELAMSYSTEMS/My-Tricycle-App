import { Platform, Vibration } from 'react-native';

/**
 * Cross-platform lightweight notification & vibration helper for incoming
 * driver requests and ride status updates (works in Expo Go, Dev Builds, and Web).
 */
export async function notifyUser(title: string, body: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        if (window.Notification.permission === 'granted') {
          new window.Notification(title, { body });
        } else if (window.Notification.permission === 'default') {
          const perm = await window.Notification.requestPermission();
          if (perm === 'granted') {
            new window.Notification(title, { body });
          }
        }
      } catch {
        // Ignore browser notification restrictions
      }
    }
    return;
  }

  // Distinct double-pulse vibration on native for incoming ride requests
  Vibration.vibrate([0, 350, 150, 350]);
}

export function alertDriverIncomingRequest(): void {
  void notifyUser('New 9JA Ride Request', 'A passenger nearby is requesting a keke.');
}
