import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { isFirebaseConfigured } from '../lib/config';
import { getDriverProfile, getProfile, signOut as authSignOut } from '../services/authService';
import type { DriverProfile, Profile } from '../types/database';

export interface AppUser {
  id: string;
  email: string | null;
  phoneNumber: string | null;
}

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  user: AppUser | null;
  profile: Profile | null;
  driverProfile: DriverProfile | null;
  loading: boolean;
  configured: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = isFirebaseConfigured();
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [driverProfile, setDriverProfile] = useState<DriverProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const loadUserProfiles = useCallback(async (uid: string) => {
    try {
      // On new sign-up, onAuthStateChanged can fire before setDoc(profiles/{uid}) finishes.
      // Retry briefly so the user never gets stuck on "Loading your profile...".
      let prof = await getProfile(uid);
      for (let attempt = 0; !prof && attempt < 4; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        prof = await getProfile(uid);
      }
      setProfile(prof);
      if (prof?.role === 'driver') {
        let dp = await getDriverProfile(uid);
        for (let attempt = 0; !dp && attempt < 3; attempt += 1) {
          await new Promise((resolve) => setTimeout(resolve, 350));
          dp = await getDriverProfile(uid);
        }
        setDriverProfile(dp);
      } else {
        setDriverProfile(null);
      }
    } catch {
      setProfile(null);
      setDriverProfile(null);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!firebaseUser?.uid) return;
    await loadUserProfiles(firebaseUser.uid);
  }, [firebaseUser?.uid, loadUserProfiles]);

  useEffect(() => {
    if (!configured) {
      setLoading(false);
      return;
    }

    let mounted = true;

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!mounted) return;
      setFirebaseUser(nextUser);
      if (nextUser?.uid) {
        await loadUserProfiles(nextUser.uid);
      } else {
        setProfile(null);
        setDriverProfile(null);
      }
      if (mounted) setLoading(false);
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [configured, loadUserProfiles]);

  const handleSignOut = useCallback(async () => {
    await authSignOut();
    setFirebaseUser(null);
    setProfile(null);
    setDriverProfile(null);
  }, []);

  const appUser: AppUser | null = firebaseUser
    ? {
        id: firebaseUser.uid,
        email: firebaseUser.email,
        phoneNumber: firebaseUser.phoneNumber,
      }
    : null;

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        user: appUser,
        profile,
        driverProfile,
        loading,
        configured,
        refreshProfile,
        signOut: handleSignOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
