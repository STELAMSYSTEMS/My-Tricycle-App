import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { createChunkedStore, type KeyValueStore } from './chunkedStore';

export { createChunkedStore, SECURE_STORE_CHUNK_SIZE, type KeyValueStore } from './chunkedStore';

const webStorage: KeyValueStore = {
  async getItem(key: string) {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  },
  async setItem(key: string, value: string) {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, value);
  },
  async removeItem(key: string) {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(key);
  },
};

const nativeSecureBackend: KeyValueStore = {
  getItem: (key) => SecureStore.getItemAsync(key),
  setItem: (key, value) => SecureStore.setItemAsync(key, value),
  removeItem: (key) => SecureStore.deleteItemAsync(key),
};

export const secureStorageAdapter: KeyValueStore =
  Platform.OS === 'web' ? webStorage : createChunkedStore(nativeSecureBackend);
