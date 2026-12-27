import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { formatDistance, haversineKm } from '../lib/geo';
import { COLORS, RADII, SPACING } from '../lib/theme';
import {
  searchPlaces,
  type PlaceAreaContext,
  type SearchAreaBias,
} from '../services/geocodingService';
import type { Coordinates, PlaceSelection } from '../types/ride';

const BRAND_GREEN = '#0E8A54';

// In-session recent places cache for instant repeat selection
let recentPlacesCache: PlaceSelection[] = [];

function splitAddress(fullAddress: string): { primary: string; secondary: string } {
  const parts = fullAddress
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length <= 1) {
    return { primary: fullAddress, secondary: '' };
  }
  return {
    primary: parts[0],
    secondary: parts.slice(1).join(', '),
  };
}

interface LocationSearchModalProps {
  visible: boolean;
  asScreen?: boolean;
  title: string;
  near?: Coordinates | null;
  areaContext?: PlaceAreaContext | null;
  onSelect: (place: PlaceSelection) => void;
  onUseCurrentLocation?: () => void;
  onPickOnMap: () => void;
  onOpenMenu?: () => void;
  onClose: () => void;
}

export function LocationSearchModal({
  visible,
  asScreen = false,
  title,
  near,
  areaContext,
  onSelect,
  onUseCurrentLocation,
  onPickOnMap,
  onOpenMenu,
  onClose,
}: LocationSearchModalProps) {
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [scope, setScope] = useState<'city' | 'state' | 'country'>('city');
  const [results, setResults] = useState<PlaceSelection[]>([]);
  const [recentPlaces, setRecentPlaces] = useState<PlaceSelection[]>(recentPlacesCache);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      setQuery('');
      setResults([]);
      setError(null);
      setScope('city');
      return;
    }
    setRecentPlaces(recentPlacesCache);

    // Delay focus slightly on native so Tabs/Modal transition completes first
    const focusTimer = setTimeout(() => {
      inputRef.current?.focus();
    }, Platform.OS === 'web' ? 50 : 250);

    return () => clearTimeout(focusTimer);
  }, [visible, title]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setError(null);
      return;
    }

    const bias: SearchAreaBias = {
      countryCode: areaContext?.countryCode,
      country: areaContext?.country,
      state: areaContext?.state,
      city: areaContext?.city,
      scope,
    };

    const timer = setTimeout(async () => {
      setSearching(true);
      setError(null);
      try {
        const items = await searchPlaces(trimmed, near, bias);
        setResults(items);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Search failed');
      } finally {
        setSearching(false);
      }
    }, 320);

    return () => clearTimeout(timer);
  }, [
    query,
    scope,
    near?.latitude,
    near?.longitude,
    areaContext?.countryCode,
    areaContext?.country,
    areaContext?.state,
    areaContext?.city,
  ]);

  const handleSelectPlace = (place: PlaceSelection) => {
    recentPlacesCache = [
      place,
      ...recentPlacesCache.filter((p) => p.address !== place.address),
    ].slice(0, 5);
    setRecentPlaces(recentPlacesCache);
    onSelect(place);
    if (!asScreen) {
      onClose();
    }
  };

  const showingRecent = query.trim().length < 2;
  const listData = showingRecent ? recentPlaces : results;

  const content = (
    <SafeAreaView style={styles.container}>
        {/* Top Header + Search Bar */}
        <View style={styles.topPanel}>
          <View style={styles.header}>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [styles.iconCircleBtn, pressed && styles.pressed]}
              hitSlop={8}
              accessibilityLabel="Close location search"
            >
              <Ionicons name="arrow-back" size={20} color="#111827" />
            </Pressable>
            <View style={styles.headerTitles}>
              <Text style={styles.title}>{title}</Text>
              {areaContext?.city || areaContext?.state ? (
                <Text style={styles.headerSub} numberOfLines={1}>
                  {[areaContext.city, areaContext.state, areaContext.country]
                    .filter(Boolean)
                    .join(', ')}
                </Text>
              ) : null}
            </View>
            {onOpenMenu ? (
              <Pressable
                onPress={onOpenMenu}
                style={({ pressed }) => [styles.iconCircleBtn, pressed && styles.pressed]}
                hitSlop={8}
                accessibilityLabel="Open navigation menu"
              >
                <Ionicons name="menu" size={20} color="#111827" />
              </Pressable>
            ) : (
              <View style={styles.headerSpacer} />
            )}
          </View>

          <Pressable
            style={[styles.inputWrap, focused && styles.inputWrapFocused]}
            onPress={() => inputRef.current?.focus()}
            accessible={false}
          >
            <Ionicons
              name="search"
              size={18}
              color={focused ? BRAND_GREEN : '#9CA3AF'}
            />
            <TextInput
              ref={inputRef}
              value={query}
              onChangeText={setQuery}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder="Search street, junction, or landmark..."
              placeholderTextColor="#9CA3AF"
              style={styles.input}
              editable
              autoCorrect={false}
              spellCheck={false}
              autoCapitalize="words"
              returnKeyType="search"
              onSubmitEditing={() => Keyboard.dismiss()}
              clearButtonMode="never"
              underlineColorAndroid="transparent"
            />
            {searching ? (
              <ActivityIndicator size="small" color={BRAND_GREEN} />
            ) : query.length > 0 ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color="#9CA3AF" />
              </Pressable>
            ) : null}
          </Pressable>

          {/* Area Scope Filter Pills */}
          {(areaContext?.city || areaContext?.state || areaContext?.country) && (
            <View style={styles.scopeRow}>
              <Ionicons name="compass-outline" size={14} color="#6B7280" />
              <Text style={styles.scopePrefix}>Area:</Text>
              {areaContext.city && (
                <Pressable
                  style={[styles.scopeChip, scope === 'city' && styles.scopeChipActive]}
                  onPress={() => setScope('city')}
                >
                  <Text
                    style={[styles.scopeChipText, scope === 'city' && styles.scopeChipTextActive]}
                  >
                    {areaContext.city}
                  </Text>
                </Pressable>
              )}
              {areaContext.state && (
                <Pressable
                  style={[styles.scopeChip, scope === 'state' && styles.scopeChipActive]}
                  onPress={() => setScope('state')}
                >
                  <Text
                    style={[styles.scopeChipText, scope === 'state' && styles.scopeChipTextActive]}
                  >
                    {areaContext.state}
                  </Text>
                </Pressable>
              )}
              {areaContext.country && (
                <Pressable
                  style={[styles.scopeChip, scope === 'country' && styles.scopeChipActive]}
                  onPress={() => setScope('country')}
                >
                  <Text
                    style={[
                      styles.scopeChipText,
                      scope === 'country' && styles.scopeChipTextActive,
                    ]}
                  >
                    {areaContext.country}
                  </Text>
                </Pressable>
              )}
            </View>
          )}
        </View>

        <FlatList
          data={listData}
          keyExtractor={(item, idx) => `${item.latitude}-${item.longitude}-${idx}`}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}
          ListHeaderComponent={
            <View style={styles.listHeader}>
              {/* Quick Action Cards */}
              <View style={styles.quickCard}>
                {onUseCurrentLocation && (
                  <Pressable
                    style={({ pressed }) => [
                      styles.quickRow,
                      styles.quickRowBorder,
                      pressed && styles.rowPressed,
                    ]}
                    onPress={() => {
                      onUseCurrentLocation();
                      if (!asScreen) {
                        onClose();
                      }
                    }}
                  >
                    <View style={[styles.quickIcon, { backgroundColor: '#E7F5EE' }]}>
                      <Ionicons name="locate" size={18} color={BRAND_GREEN} />
                    </View>
                    <View style={styles.quickTextWrap}>
                      <Text style={styles.quickTitle}>Use current location</Text>
                      <Text style={styles.quickSub}>Snap to your live GPS position</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color="#CBD5E1" />
                  </Pressable>
                )}

                <Pressable
                  style={({ pressed }) => [styles.quickRow, pressed && styles.rowPressed]}
                  onPress={onPickOnMap}
                >
                  <View style={[styles.quickIcon, { backgroundColor: '#EFF6FF' }]}>
                    <Ionicons name="map-outline" size={18} color="#2563EB" />
                  </View>
                  <View style={styles.quickTextWrap}>
                    <Text style={styles.quickTitle}>Choose on map</Text>
                    <Text style={styles.quickSub}>Pin the exact spot visually</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#CBD5E1" />
                </Pressable>
              </View>

              {error ? (
                <View style={styles.errorBox}>
                  <Ionicons name="alert-circle-outline" size={16} color={COLORS.danger} />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              {listData.length > 0 && (
                <Text style={styles.sectionLabel}>
                  {showingRecent ? 'RECENT PLACES' : 'SUGGESTED LOCATIONS'}
                </Text>
              )}
            </View>
          }
          ListEmptyComponent={
            !searching && !showingRecent ? (
              <View style={styles.emptyBox}>
                <View style={styles.emptyIconCircle}>
                  <Ionicons name="search-outline" size={24} color="#9CA3AF" />
                </View>
                <Text style={styles.emptyTitle}>No matching places found</Text>
                <Text style={styles.emptySub}>
                  Try broadening the area chip above or choose the exact spot on the map.
                </Text>
              </View>
            ) : undefined
          }
          renderItem={({ item, index }) => {
            const { primary, secondary } = splitAddress(item.address);
            const distanceKm = near
              ? haversineKm(near, { latitude: item.latitude, longitude: item.longitude })
              : null;
            const isFirst = index === 0;
            const isLast = index === listData.length - 1;

            return (
              <Pressable
                style={({ pressed }) => [
                  styles.resultItem,
                  isFirst && styles.resultItemFirst,
                  isLast && styles.resultItemLast,
                  !isLast && styles.resultItemBorder,
                  pressed && styles.rowPressed,
                ]}
                onPress={() => handleSelectPlace(item)}
              >
                <View
                  style={[
                    styles.resultIcon,
                    showingRecent ? styles.recentIconBg : styles.pinIconBg,
                  ]}
                >
                  <Ionicons
                    name={showingRecent ? 'time-outline' : 'location'}
                    size={17}
                    color={showingRecent ? '#6B7280' : BRAND_GREEN}
                  />
                </View>

                <View style={styles.resultTextWrap}>
                  <Text style={styles.resultPrimary} numberOfLines={1}>
                    {primary}
                  </Text>
                  {secondary ? (
                    <Text style={styles.resultSecondary} numberOfLines={1}>
                      {secondary}
                    </Text>
                  ) : null}
                </View>

                {distanceKm !== null && (
                  <View style={styles.distancePill}>
                    <Text style={styles.distanceText}>{formatDistance(distanceKm)}</Text>
                  </View>
                )}
              </Pressable>
            );
          }}
        />
    </SafeAreaView>
  );

  if (asScreen) {
    return visible ? content : null;
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {content}
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topPanel: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F6',
    gap: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
  headerTitles: {
    flex: 1,
  },
  headerSpacer: {
    width: 38,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
    letterSpacing: -0.3,
  },
  headerSub: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 1,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F3F4F6',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    paddingHorizontal: 14,
    height: 52,
    zIndex: 2,
  },
  inputWrapFocused: {
    backgroundColor: '#FFFFFF',
    borderColor: BRAND_GREEN,
  },
  input: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    paddingVertical: 0,
    fontSize: 15,
    fontWeight: '500',
    color: '#111827',
    ...(Platform.OS === 'web'
      ? ({ outlineStyle: 'none' } as object)
      : { textAlignVertical: 'center' }),
  },
  scopeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  scopePrefix: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6B7280',
    marginRight: 2,
  },
  scopeChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADII.full,
    backgroundColor: '#F3F4F6',
  },
  scopeChipActive: {
    backgroundColor: BRAND_GREEN,
  },
  scopeChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4B5563',
  },
  scopeChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxl,
  },
  listHeader: {
    gap: 16,
    marginBottom: 8,
  },
  quickCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
  },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  quickRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  rowPressed: {
    backgroundColor: '#F8FAFC',
  },
  quickIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickTextWrap: {
    flex: 1,
  },
  quickTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  quickSub: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 1,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#6B7280',
    letterSpacing: 0.8,
    marginLeft: 4,
  },
  resultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#E5E7EB',
  },
  resultItemFirst: {
    borderTopWidth: 1,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  resultItemLast: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
  },
  resultItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  resultIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinIconBg: {
    backgroundColor: '#E7F5EE',
  },
  recentIconBg: {
    backgroundColor: '#F3F4F6',
  },
  resultTextWrap: {
    flex: 1,
    gap: 2,
  },
  resultPrimary: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  resultSecondary: {
    fontSize: 12,
    color: '#6B7280',
  },
  distancePill: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  distanceText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4B5563',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerLight,
    padding: 12,
    borderRadius: 12,
  },
  errorText: {
    flex: 1,
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 36,
    paddingHorizontal: 24,
    gap: 8,
  },
  emptyIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },
  emptySub: {
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 19,
  },
});
