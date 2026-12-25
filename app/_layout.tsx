import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { View, StyleSheet } from 'react-native';
import { AuthProvider } from '../src/hooks/useAuth';
import { LocationProvider } from '../src/hooks/useLocation';
import { useNetworkStatus } from '../src/hooks/useNetworkStatus';
import { NetworkBanner } from '../src/components/StateViews';
import { COLORS } from '../src/lib/theme';

function RootShell() {
  const isConnected = useNetworkStatus();

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <NetworkBanner isConnected={isConnected} />
      <Stack screenOptions={{ headerShown: false }} />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <LocationProvider>
          <RootShell />
        </LocationProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
});
