import React from 'react';
import { Redirect, Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/hooks/useAuth';
import { RiderDrawerProvider } from '../../src/components/RiderDrawerContext';
import { LoadingView } from '../../src/components/StateViews';
import { COLORS } from '../../src/lib/theme';

export default function RiderLayout() {
  const { loading, user, profile } = useAuth();

  if (loading) return <LoadingView message="Loading..." />;
  if (!user) return <Redirect href="/(auth)/sign-in" />;
  if (profile && profile.role === 'driver') return <Redirect href="/(driver)" />;
  if (profile && profile.role === 'admin') return <Redirect href="/(admin)" />;

  return (
    <RiderDrawerProvider>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: COLORS.primary,
          tabBarInactiveTintColor: COLORS.textMuted,
          tabBarStyle: {
            backgroundColor: COLORS.white,
            borderTopColor: COLORS.border,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Book',
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="map" size={size} color={typeof color === 'string' ? color : undefined} />
            ),
          }}
        />
        <Tabs.Screen
          name="activity"
          options={{
            title: 'Activity',
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="time" size={size} color={typeof color === 'string' ? color : undefined} />
            ),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Profile',
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="person" size={size} color={typeof color === 'string' ? color : undefined} />
            ),
          }}
        />
        <Tabs.Screen
          name="trip/[id]"
          options={{
            href: null,
          }}
        />
        <Tabs.Screen
          name="select-location"
          options={{
            href: null,
          }}
        />
      </Tabs>
    </RiderDrawerProvider>
  );
}
