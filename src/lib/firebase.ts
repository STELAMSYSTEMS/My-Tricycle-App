import { Platform } from 'react-native';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { APP_CONFIG } from './config';

const firebaseConfig = {
  apiKey: APP_CONFIG.firebase.apiKey || 'demo-api-key',
  authDomain: APP_CONFIG.firebase.authDomain || 'demo-project.firebaseapp.com',
  projectId: APP_CONFIG.firebase.projectId || 'demo-project',
  storageBucket: APP_CONFIG.firebase.storageBucket || 'demo-project.appspot.com',
  messagingSenderId: APP_CONFIG.firebase.messagingSenderId || '000000000000',
  appId: APP_CONFIG.firebase.appId || '1:000000000000:web:demo',
};

const app: FirebaseApp = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

function createSafeAuth(firebaseApp: FirebaseApp): FirebaseAuth.Auth {
  if (Platform.OS === 'web') {
    return FirebaseAuth.getAuth(firebaseApp);
  }

  try {
    const getRNPersistence = (
      FirebaseAuth as unknown as {
        getReactNativePersistence?: (storage: typeof AsyncStorage) => FirebaseAuth.Persistence;
      }
    ).getReactNativePersistence;

    if (typeof getRNPersistence === 'function') {
      return FirebaseAuth.initializeAuth(firebaseApp, {
        persistence: getRNPersistence(AsyncStorage),
      });
    }
  } catch {
    // Already initialized or RN persistence unavailable — fall back to getAuth below
  }

  return FirebaseAuth.getAuth(firebaseApp);
}

const auth: FirebaseAuth.Auth = createSafeAuth(app);
const db: Firestore = getFirestore(app);

export { app, auth, db };
