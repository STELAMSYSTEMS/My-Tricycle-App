import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile as firebaseUpdateAuthProfile,
} from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import type { DriverProfile, Profile, UserRole } from '../types/database';

export interface SignUpParams {
  email: string;
  password: string;
  fullName: string;
  phone: string;
  role: Extract<UserRole, 'rider' | 'driver'>;
  tricyclePlate?: string;
  bodyNumber?: string;
  permitRef?: string;
  vehicleNotes?: string;
}

export async function signInWithEmail(email: string, password: string) {
  const cred = await signInWithEmailAndPassword(
    auth,
    email.trim().toLowerCase(),
    password
  );
  return cred;
}

export async function signUpWithEmail(params: SignUpParams) {
  const cred = await createUserWithEmailAndPassword(
    auth,
    params.email.trim().toLowerCase(),
    params.password
  );

  const uid = cred.user.uid;
  const now = new Date().toISOString();
  const fullName = params.fullName.trim();

  await firebaseUpdateAuthProfile(cred.user, { displayName: fullName }).catch(() => {});

  const profileDoc: Profile = {
    id: uid,
    full_name: fullName,
    phone: params.phone.trim() || null,
    role: params.role,
    avatar_url: null,
    rating_avg: 5.0,
    rating_count: 0,
    created_at: now,
    updated_at: now,
  };

  await setDoc(doc(db, 'profiles', uid), profileDoc);

  if (params.role === 'driver') {
    const driverDoc: DriverProfile = {
      user_id: uid,
      tricycle_plate: (params.tricyclePlate ?? '').trim().toUpperCase(),
      body_number: (params.bodyNumber ?? '').trim(),
      permit_ref: (params.permitRef ?? '').trim(),
      vehicle_notes: (params.vehicleNotes ?? '').trim(),
      is_verified: false,
      is_online: false,
      is_available: true,
      current_lat: null,
      current_lng: null,
      heading: null,
      location_updated_at: null,
      created_at: now,
      updated_at: now,
    };
    await setDoc(doc(db, 'driver_profiles', uid), driverDoc);
  }

  return cred;
}

export async function signOut() {
  await firebaseSignOut(auth);
}

export async function resetPassword(email: string) {
  await sendPasswordResetEmail(auth, email.trim().toLowerCase());
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const snap = await getDoc(doc(db, 'profiles', userId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<Profile, 'id'>) };
}

export async function updateProfile(
  userId: string,
  updates: Partial<Pick<Profile, 'full_name' | 'phone' | 'avatar_url'>>
): Promise<Profile> {
  const ref = doc(db, 'profiles', userId);
  await updateDoc(ref, {
    ...updates,
    updated_at: new Date().toISOString(),
  });
  const snap = await getDoc(ref);
  return { id: snap.id, ...(snap.data() as Omit<Profile, 'id'>) };
}

export async function getDriverProfile(userId: string): Promise<DriverProfile | null> {
  const snap = await getDoc(doc(db, 'driver_profiles', userId));
  if (!snap.exists()) return null;
  return { user_id: snap.id, ...(snap.data() as Omit<DriverProfile, 'user_id'>) };
}
