import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../src/hooks/useAuth';
import { getRideHistory } from '../../src/services/rideService';
import { DrawerMenuButton } from '../../src/components/RiderDrawerContext';
import { EmptyState, LoadingView } from '../../src/components/StateViews';
import { formatCurrency, formatDistance } from '../../src/lib/geo';
import { COLORS, RADII, SPACING } from '../../src/lib/theme';
import type { Ride } from '../../src/types/database';
import { RIDE_STATUS_LABELS } from '../../src/types/ride';

export default function RiderActivityScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [rides, setRides] = useState<Ride[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      const data = await getRideHistory(user.id, 'rider');
      setRides(data);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <LoadingView message="Loading ride history..." />;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <DrawerMenuButton variant="surface" />
        <Text style={styles.title}>Your Rides</Text>
      </View>

      <FlatList
        data={rides}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
          />
        }
        ListEmptyComponent={
          <EmptyState
            title="No rides yet"
            subtitle="Book your first local tricycle ride from the map tab."
          />
        }
        renderItem={({ item }) => (
          <Pressable
            style={styles.card}
            onPress={() => router.push(`/(rider)/trip/${item.id}`)}
          >
            <View style={styles.cardTop}>
              <Text style={styles.status}>{RIDE_STATUS_LABELS[item.status]}</Text>
              <Text style={styles.fare}>
                {formatCurrency(Number(item.final_fare ?? item.estimated_fare))}
              </Text>
            </View>
            <Text style={styles.address} numberOfLines={1}>
              📍 {item.pickup_address}
            </Text>
            <Text style={styles.address} numberOfLines={1}>
              🏁 {item.dropoff_address}
            </Text>
            <Text style={styles.meta}>
              {new Date(item.requested_at).toLocaleString()} • {formatDistance(Number(item.distance_km))}
            </Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.lg,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.text },
  list: { padding: SPACING.lg, gap: SPACING.md, flexGrow: 1 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  status: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  fare: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  address: { fontSize: 13, color: COLORS.text, fontWeight: '600' },
  meta: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
});
