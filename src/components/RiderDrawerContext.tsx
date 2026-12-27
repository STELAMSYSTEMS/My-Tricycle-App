import React, { createContext, useCallback, useContext, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { RiderSideDrawer } from './RiderSideDrawer';
import { COLORS } from '../lib/theme';
import type { RideMode } from '../types/database';

interface RiderDrawerContextValue {
  isOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  registerBookActions: (actions: {
    onSelectMode?: (mode: RideMode) => void;
    onOpenSchedule?: () => void;
  }) => void;
}

const RiderDrawerContext = createContext<RiderDrawerContextValue | null>(null);

export function RiderDrawerProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [bookActions, setBookActions] = useState<{
    onSelectMode?: (mode: RideMode) => void;
    onOpenSchedule?: () => void;
  }>({});

  const openDrawer = useCallback(() => setIsOpen(true), []);
  const closeDrawer = useCallback(() => setIsOpen(false), []);

  const registerBookActions = useCallback(
    (actions: {
      onSelectMode?: (mode: RideMode) => void;
      onOpenSchedule?: () => void;
    }) => {
      setBookActions(actions);
    },
    []
  );

  const handleSelectMode = useCallback(
    (mode: RideMode) => {
      if (bookActions.onSelectMode) {
        bookActions.onSelectMode(mode);
      }
      router.navigate({
        pathname: '/(rider)',
        params: {
          mode,
          drawerActionTs: String(Date.now()),
        },
      });
    },
    [bookActions, router]
  );

  const handleOpenSchedule = useCallback(() => {
    if (bookActions.onOpenSchedule) {
      bookActions.onOpenSchedule();
    }
    router.navigate({
      pathname: '/(rider)',
      params: {
        openSchedule: '1',
        drawerActionTs: String(Date.now()),
      },
    });
  }, [bookActions, router]);

  return (
    <RiderDrawerContext.Provider
      value={{ isOpen, openDrawer, closeDrawer, registerBookActions }}
    >
      {children}
      <RiderSideDrawer
        visible={isOpen}
        onClose={closeDrawer}
        onSelectMode={handleSelectMode}
        onOpenSchedule={handleOpenSchedule}
      />
    </RiderDrawerContext.Provider>
  );
}

export function useRiderDrawer(): RiderDrawerContextValue {
  const ctx = useContext(RiderDrawerContext);
  if (!ctx) {
    throw new Error('useRiderDrawer must be used inside RiderDrawerProvider');
  }
  return ctx;
}

/**
 * Consistent hamburger button usable in headers or floating map overlays
 * across all Rider sections.
 */
export function DrawerMenuButton({
  variant = 'surface',
}: {
  variant?: 'floating' | 'surface';
}) {
  const { openDrawer } = useRiderDrawer();
  return (
    <Pressable
      style={({ pressed }) => [
        variant === 'floating' ? styles.floatingBtn : styles.surfaceBtn,
        pressed && styles.pressed,
      ]}
      onPress={openDrawer}
      hitSlop={8}
      accessibilityLabel="Open navigation menu"
    >
      <Ionicons name="menu" size={22} color="#111827" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  floatingBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  surfaceBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.8,
  },
});
