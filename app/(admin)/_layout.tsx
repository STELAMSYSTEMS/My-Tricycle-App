import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { useAuth } from '../../src/hooks/useAuth';
import { LoadingView } from '../../src/components/StateViews';

export default function AdminLayout() {
  const { loading, user, profile } = useAuth();

  if (loading) return <LoadingView message="Loading..." />;
  if (!user) return <Redirect href="/(auth)/sign-in" />;
  if (profile && profile.role !== 'admin') {
    return <Redirect href={profile.role === 'driver' ? '/(driver)' : '/(rider)'} />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
    </Stack>
  );
}
