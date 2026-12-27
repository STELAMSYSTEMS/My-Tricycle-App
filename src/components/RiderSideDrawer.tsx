import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'expo-router';
import {
  Animated,
  Dimensions,
  Linking,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../hooks/useAuth';
import { getOrCreateWallet } from '../services/walletService';
import { formatCurrency } from '../lib/geo';
import { EMERGENCY_PHONE_NUMBER } from '../lib/safety';
import { COLORS, RADII, SPACING } from '../lib/theme';
import type { RideMode } from '../types/database';

const BRAND_GREEN = '#0E8A54';
const DARK_NAVY = '#0E1726';
const DRAWER_WIDTH = Math.min(310, Math.round(Dimensions.get('window').width * 0.82));

export interface RiderSideDrawerProps {
  visible: boolean;
  onClose: () => void;
  onSelectMode?: (mode: RideMode) => void;
  onOpenSchedule?: () => void;
}

interface MenuItemConfig {
  id: string;
  label: string;
  subtitle?: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  iconColor: string;
  badge?: string;
  active?: boolean;
  onPress: () => void;
}

export function RiderSideDrawer({
  visible,
  onClose,
  onSelectMode,
  onOpenSchedule,
}: RiderSideDrawerProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, profile, signOut } = useAuth();
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const translateX = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    if (user?.id) {
      getOrCreateWallet(user.id)
        .then((w) => setWalletBalance(w.balance))
        .catch(() => {});
    }

    translateX.setValue(-DRAWER_WIDTH);
    backdropOpacity.setValue(0);

    Animated.parallel([
      Animated.spring(translateX, {
        toValue: 0,
        useNativeDriver: true,
        bounciness: 3,
        speed: 18,
      }),
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible, user?.id, translateX, backdropOpacity]);

  const handleClose = (callback?: () => void) => {
    Animated.parallel([
      Animated.timing(translateX, {
        toValue: -DRAWER_WIDTH,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onClose();
      callback?.();
    });
  };

  const handleSignOut = () => {
    handleClose(async () => {
      await signOut();
      router.replace('/(auth)/sign-in');
    });
  };

  const initials = (profile?.full_name || user?.email || 'R')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const isOnActivity = pathname.includes('/activity');
  const isOnProfile = pathname.includes('/profile');
  const isOnBook = !isOnActivity && !isOnProfile;

  const primaryItems: MenuItemConfig[] = [
    {
      id: 'book',
      label: 'Book a Keke',
      subtitle: 'Drop or Along rides nearby',
      icon: 'map',
      iconBg: '#E7F5EE',
      iconColor: BRAND_GREEN,
      active: isOnBook,
      onPress: () => handleClose(() => onSelectMode?.('charter')),
    },
    {
      id: 'send',
      label: 'Keke Send',
      subtitle: 'Parcels, food & market errands',
      icon: 'cube',
      iconBg: '#EFF6FF',
      iconColor: '#1D4ED8',
      badge: 'NEW',
      onPress: () => handleClose(() => onSelectMode?.('delivery')),
    },
    {
      id: 'schedule',
      label: 'Schedule Commute',
      subtitle: 'Book ahead or repeat weekdays',
      icon: 'calendar',
      iconBg: '#FEF3C7',
      iconColor: '#B45309',
      onPress: () => handleClose(() => onOpenSchedule?.()),
    },
    {
      id: 'activity',
      label: 'Your Rides',
      subtitle: 'Past & active trip history',
      icon: 'time',
      iconBg: '#F1F5F9',
      iconColor: '#334155',
      active: isOnActivity,
      onPress: () => handleClose(() => router.push('/(rider)/activity')),
    },
  ];

  const accountItems: MenuItemConfig[] = [
    {
      id: 'wallet',
      label: 'Wallet & Referrals',
      subtitle:
        walletBalance !== null
          ? `Balance: ${formatCurrency(walletBalance)}`
          : 'Top up & earn ₦300 bonus',
      icon: 'wallet',
      iconBg: '#ECFDF5',
      iconColor: BRAND_GREEN,
      active: isOnProfile,
      onPress: () => handleClose(() => router.push('/(rider)/profile')),
    },
    {
      id: 'favorites',
      label: 'Favorite Drivers',
      subtitle: 'View your bookmarked drivers',
      icon: 'heart',
      iconBg: '#FEE2E2',
      iconColor: COLORS.danger,
      onPress: () => handleClose(() => router.push('/(rider)/profile')),
    },
    {
      id: 'safety',
      label: `Emergency (${EMERGENCY_PHONE_NUMBER})`,
      subtitle: 'Quick safety hotline',
      icon: 'shield-checkmark',
      iconBg: '#FEE2E2',
      iconColor: COLORS.danger,
      onPress: () =>
        handleClose(() => {
          void Linking.openURL(`tel:${EMERGENCY_PHONE_NUMBER}`).catch(() => {});
        }),
    },
  ];

  const renderMenuItem = (item: MenuItemConfig) => (
    <Pressable
      key={item.id}
      style={({ pressed }) => [
        styles.menuItem,
        item.active && styles.menuItemActive,
        pressed && styles.menuItemPressed,
      ]}
      onPress={item.onPress}
    >
      <View style={[styles.menuIconWrap, { backgroundColor: item.iconBg }]}>
        <Ionicons name={item.icon} size={18} color={item.iconColor} />
      </View>
      <View style={styles.menuTextWrap}>
        <View style={styles.menuLabelRow}>
          <Text style={[styles.menuLabel, item.active && styles.menuLabelActive]}>
            {item.label}
          </Text>
          {item.badge ? (
            <View style={styles.badgePill}>
              <Text style={styles.badgeText}>{item.badge}</Text>
            </View>
          ) : null}
        </View>
        {item.subtitle ? (
          <Text style={styles.menuSubtitle} numberOfLines={1}>
            {item.subtitle}
          </Text>
        ) : null}
      </View>
      <Ionicons
        name="chevron-forward"
        size={16}
        color={item.active ? BRAND_GREEN : '#CBD5E1'}
      />
    </Pressable>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={() => handleClose()}
    >
      <View style={styles.root}>
        {/* Animated Dim Backdrop */}
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => handleClose()} />
        </Animated.View>

        {/* Sliding Drawer Panel */}
        <Animated.View
          style={[
            styles.drawer,
            { width: DRAWER_WIDTH, transform: [{ translateX }] },
          ]}
        >
          <SafeAreaView style={styles.safeArea}>
            {/* Profile Header */}
            <View style={styles.profileHeader}>
              <View style={styles.headerTopRow}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{initials || 'R'}</Text>
                </View>
                <Pressable
                  style={styles.closeBtn}
                  onPress={() => handleClose()}
                  hitSlop={10}
                  accessibilityLabel="Close navigation menu"
                >
                  <Ionicons name="close" size={20} color="#CBD5E1" />
                </Pressable>
              </View>

              <Text style={styles.userName} numberOfLines={1}>
                {profile?.full_name || '9JA Ride Rider'}
              </Text>
              <Text style={styles.userMeta} numberOfLines={1}>
                {user?.email ?? profile?.phone ?? 'Welcome back'}
              </Text>

              <View style={styles.headerChips}>
                <View style={styles.ratingChip}>
                  <Ionicons name="star" size={12} color="#FBBF24" />
                  <Text style={styles.ratingChipText}>
                    {Number(profile?.rating_avg ?? 5).toFixed(1)}
                  </Text>
                </View>
                <View style={styles.walletPill}>
                  <Ionicons name="wallet-outline" size={12} color="#6EE7B7" />
                  <Text style={styles.walletPillText}>
                    {walletBalance !== null ? formatCurrency(walletBalance) : 'Wallet'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Navigation Sections */}
            <ScrollView
              style={styles.menuScroll}
              contentContainerStyle={styles.menuScrollContent}
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.sectionHeading}>SERVICES</Text>
              <View style={styles.menuGroup}>{primaryItems.map(renderMenuItem)}</View>

              <View style={styles.divider} />

              <Text style={styles.sectionHeading}>ACCOUNT & SAFETY</Text>
              <View style={styles.menuGroup}>{accountItems.map(renderMenuItem)}</View>
            </ScrollView>

            {/* Footer */}
            <View style={styles.footer}>
              <Pressable
                style={({ pressed }) => [
                  styles.signOutBtn,
                  pressed && styles.menuItemPressed,
                ]}
                onPress={handleSignOut}
              >
                <Ionicons name="log-out-outline" size={18} color={COLORS.danger} />
                <Text style={styles.signOutText}>Sign Out</Text>
              </Pressable>
              <Text style={styles.versionText}>9JA Ride • Local Keke Dispatch v1.0</Text>
            </View>
          </SafeAreaView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    flexDirection: 'row',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
  },
  drawer: {
    height: '100%',
    backgroundColor: COLORS.white,
    shadowColor: '#000000',
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
    elevation: 18,
  },
  safeArea: {
    flex: 1,
  },
  profileHeader: {
    backgroundColor: DARK_NAVY,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.lg,
    gap: 4,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: BRAND_GREEN,
    borderWidth: 2,
    borderColor: '#34D399',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.white,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userName: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.white,
    letterSpacing: -0.2,
  },
  userMeta: {
    fontSize: 12,
    color: '#94A3B8',
  },
  headerChips: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  ratingChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.full,
  },
  ratingChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.white,
  },
  walletPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(14,138,84,0.28)',
    borderWidth: 1,
    borderColor: 'rgba(52,211,153,0.35)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.full,
  },
  walletPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#A7F3D0',
  },
  menuScroll: {
    flex: 1,
  },
  menuScrollContent: {
    padding: SPACING.md,
    gap: 6,
  },
  sectionHeading: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.9,
    paddingHorizontal: 10,
    marginTop: 6,
    marginBottom: 4,
  },
  menuGroup: {
    gap: 4,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 14,
  },
  menuItemActive: {
    backgroundColor: '#ECFDF5',
  },
  menuItemPressed: {
    backgroundColor: '#F1F5F9',
  },
  menuIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTextWrap: {
    flex: 1,
    gap: 1,
  },
  menuLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  menuLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  menuLabelActive: {
    color: BRAND_GREEN,
  },
  badgePill: {
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADII.full,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  menuSubtitle: {
    fontSize: 11,
    color: '#6B7280',
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 8,
    marginHorizontal: 8,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: 8,
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  signOutText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.danger,
  },
  versionText: {
    fontSize: 11,
    color: '#94A3B8',
    textAlign: 'center',
  },
});
