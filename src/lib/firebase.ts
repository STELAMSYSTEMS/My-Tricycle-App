import { Platform } from 'react-native';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  initializeAuth,
  // @ts-expect-error getReactNativePersistence is exported by firebase/auth in RN bundler builds
  getReactNativePersistence,
  type Auth,
} from 'firebase/auth';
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

let app: FirebaseApp;
let auth: Auth;

if (getApps().length === 0) {
  app = initializeApp(firebaseConfig);
  if (Platform.OS === 'web') {
    auth = getAuth(app);
  } else {
    auth = initializeAuth(app, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
  }
} else {
  app = getApp();
  auth = getAuth(app);
}

const db: Firestore = getFirestore(app);

export { app, auth, db };
