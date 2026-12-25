import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { COLORS, RADII, SPACING } from '../lib/theme';
import { searchPlaces } from '../services/geocodingService';
import type { Coordinates, PlaceSelection } from '../types/ride';

interface LocationSearchModalProps {
  visible: boolean;
  title: string;
  near?: Coordinates | null;
  onSelect: (place: PlaceSelection) => void;
  onPickOnMap: () => void;
  onClose: () => void;
}

export function LocationSearchModal({
  visible,
  title,
  near,
  onSelect,
  onPickOnMap,
  onClose,
}: LocationSearchModalProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceSelection[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      setQuery('');
      setResults([]);
      setError(null);
      return;
    }
  }, [visible]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setError(null);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      setError(null);
      try {
        const items = await searchPlaces(trimmed, near);
        setResults(items);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Search failed');
      } finally {
        setSearching(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [query, near?.latitude, near?.longitude]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>{title}</Text>
          <Pressable onPress={onClose} style={styles.closeBtn}>
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </View>

        <View style={styles.searchBox}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search street, landmark, or barangay..."
            placeholderTextColor={COLORS.textMuted}
            style={styles.input}
            autoFocus
            returnKeyType="search"
          />
        </View>

        <Pressable style={styles.pinDropBtn} onPress={onPickOnMap}>
          <Text style={styles.pinDropText}>📍 Set location by moving pin on map</Text>
        </Pressable>

        {searching && (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={COLORS.primary} />
            <Text style={styles.muted}>Searching places...</Text>
          </View>
        )}

        {error && <Text style={styles.errorText}>{error}</Text>}

        <FlatList
          data={results}
          keyExtractor={(item, idx) => `${item.latitude}-${item.longitude}-${idx}`}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            !searching && query.trim().length >= 2 ? (
              <Text style={styles.muted}>No places found. Try pinning on the map.</Text>
            ) : undefined
          }
          renderItem={({ item }) => (
            <Pressable
              style={styles.resultRow}
              onPress={() => {
                onSelect(item);
                onClose();
              }}
            >
              <Text style={styles.resultAddress} numberOfLines={2}>
                {item.address}
              </Text>
              <Text style={styles.resultCoords}>
                {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
              </Text>
            </Pressable>
          )}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.lg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.white,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
  },
  closeBtn: {
    padding: SPACING.xs,
  },
  closeText: {
    color: COLORS.primary,
    fontWeight: '700',
    fontSize: 15,
  },
  searchBox: {
    padding: SPACING.lg,
    backgroundColor: COLORS.white,
  },
  input: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    fontSize: 15,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pinDropBtn: {
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.md,
    padding: SPACING.md,
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADII.md,
    alignItems: 'center',
  },
  pinDropText: {
    color: COLORS.primaryDark,
    fontWeight: '700',
    fontSize: 14,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  listContent: {
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  resultRow: {
    backgroundColor: COLORS.white,
    padding: SPACING.md,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  resultAddress: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  resultCoords: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  muted: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  errorText: {
    color: COLORS.danger,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    fontSize: 13,
  },
});
