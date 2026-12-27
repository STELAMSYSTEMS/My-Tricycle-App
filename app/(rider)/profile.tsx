import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/hooks/useAuth';
import { updateProfile } from '../../src/services/authService';
import {
  listFavoriteDrivers,
  removeFavoriteDriver,
} from '../../src/services/favoriteDriverService';
import {
  getOrCreateWallet,
  listWalletTransactions,
  redeemReferralCode,
  REFERRAL_BONUS_NGN,
  topUpWallet,
} from '../../src/services/walletService';
import { buildWhatsAppUrl, generateReferralCode } from '../../src/lib/safety';
import { formatCurrency } from '../../src/lib/geo';
import { DrawerMenuButton } from '../../src/components/RiderDrawerContext';
import { ErrorBanner } from '../../src/components/StateViews';
import { COLORS, RADII, SPACING } from '../../src/lib/theme';
import type { FavoriteDriver, Wallet, WalletTransaction } from '../../src/types/database';

const BRAND_GREEN = '#0E8A54';

export default function RiderProfileScreen() {
  const router = useRouter();
  const { user, profile, refreshProfile, signOut } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [favorites, setFavorites] = useState<FavoriteDriver[]>([]);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [walletTxs, setWalletTxs] = useState<WalletTransaction[]>([]);
  const [funding, setFunding] = useState(false);
  const [referralInput, setReferralInput] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const myReferralCode = wallet?.referral_code || (user?.id ? generateReferralCode(user.id) : '');

  const loadData = useCallback(async () => {
    if (!user?.id) return;
    try {
      const [favList, walletDoc, txList] = await Promise.all([
        listFavoriteDrivers(user.id).catch(() => []),
        getOrCreateWallet(user.id).catch(() => null),
        listWalletTransactions(user.id).catch(() => []),
      ]);
      setFavorites(favList);
      setWallet(walletDoc);
      setWalletTxs(txList);
    } catch {
      // Ignore transient errors
    }
  }, [user?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleTopUp = async (amount: number) => {
    if (!user?.id) return;
    setFunding(true);
    setError(null);
    setSavedMsg(null);
    try {
      const updated = await topUpWallet(user.id, amount);
      setWallet(updated);
      const txs = await listWalletTransactions(user.id);
      setWalletTxs(txs);
      setSavedMsg(`Wallet funded with ${formatCurrency(amount)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fund wallet');
    } finally {
      setFunding(false);
    }
  };

  const handleShareReferral = () => {
    const text = `Join me on 9JA Ride for fast local keke rides! Use my referral code ${myReferralCode} to get ${formatCurrency(REFERRAL_BONUS_NGN)} wallet bonus.`;
    void Linking.openURL(buildWhatsAppUrl(text)).catch(() => {});
  };

  const handleRedeemReferral = async () => {
    if (!user?.id || !referralInput.trim()) return;
    setRedeeming(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await redeemReferralCode(user.id, referralInput);
      setWallet(res.wallet);
      setReferralInput('');
      const txs = await listWalletTransactions(user.id);
      setWalletTxs(txs);
      setSavedMsg(`Referral bonus of ${formatCurrency(res.bonusAmount)} added!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to apply referral code');
    } finally {
      setRedeeming(false);
    }
  };

  const handleRemoveFavorite = async (favId: string) => {
    try {
      await removeFavoriteDriver(favId);
      setFavorites((prev) => prev.filter((item) => item.id !== favId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove favorite driver');
    }
  };

  const handleSave = async () => {
    if (!user?.id) return;
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      await updateProfile(user.id, { full_name: fullName.trim(), phone: phone.trim() });
      await refreshProfile();
      setSavedMsg('Profile updated');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    router.replace('/(auth)/sign-in');
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <DrawerMenuButton variant="surface" />
          <Text style={styles.title}>Rider Profile</Text>
        </View>

        <View style={styles.badgeCard}>
          <Text style={styles.name}>{profile?.full_name || 'Rider'}</Text>
          <Text style={styles.email}>{user?.email ?? profile?.phone}</Text>
          <Text style={styles.rating}>
            ★ {Number(profile?.rating_avg ?? 5).toFixed(2)} ({profile?.rating_count ?? 0} ratings)
          </Text>
        </View>

        {error && <ErrorBanner message={error} />}
        {savedMsg && <Text style={styles.savedText}>{savedMsg}</Text>}

        {/* Sprint 2: In-App Rider Wallet */}
        <View style={styles.walletCard}>
          <View style={styles.walletTop}>
            <View>
              <Text style={styles.walletLabel}>9JA RIDE WALLET</Text>
              <Text style={styles.walletBalance}>
                {formatCurrency(Number(wallet?.balance ?? 0))}
              </Text>
            </View>
            <View style={styles.walletIconCircle}>
              <Ionicons name="wallet" size={22} color={COLORS.white} />
            </View>
          </View>
          <Text style={styles.walletHint}>Quick top-up (Paystack-ready)</Text>
          <View style={styles.topUpRow}>
            {[500, 1000, 2000].map((amt) => (
              <Pressable
                key={amt}
                style={styles.topUpChip}
                disabled={funding}
                onPress={() => void handleTopUp(amt)}
              >
                <Text style={styles.topUpText}>+₦{amt.toLocaleString()}</Text>
              </Pressable>
            ))}
          </View>
          {walletTxs.slice(0, 3).map((tx) => (
            <View key={tx.id} style={styles.txRow}>
              <Text style={styles.txDesc} numberOfLines={1}>
                {tx.description}
              </Text>
              <Text style={styles.txAmount}>+{formatCurrency(tx.amount)}</Text>
            </View>
          ))}
        </View>

        {/* Sprint 3: Referral Code Bonus */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Invite & Earn {formatCurrency(REFERRAL_BONUS_NGN)}</Text>
          <Text style={styles.favEmpty}>
            Share your code with friends — earn wallet credit when they join.
          </Text>
          <View style={styles.referralCodeBox}>
            <Text style={styles.referralCodeText}>{myReferralCode}</Text>
            <Pressable style={styles.shareCodeBtn} onPress={handleShareReferral}>
              <Ionicons name="logo-whatsapp" size={16} color={COLORS.white} />
              <Text style={styles.shareCodeText}>Share</Text>
            </Pressable>
          </View>

          {!wallet?.referred_by ? (
            <View style={styles.redeemRow}>
              <TextInput
                value={referralInput}
                onChangeText={setReferralInput}
                placeholder="Enter friend's code"
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="characters"
                style={[styles.input, styles.redeemInput]}
              />
              <Pressable
                style={styles.redeemBtn}
                disabled={redeeming || !referralInput.trim()}
                onPress={() => void handleRedeemReferral()}
              >
                {redeeming ? (
                  <ActivityIndicator color={COLORS.white} size="small" />
                ) : (
                  <Text style={styles.redeemBtnText}>Apply</Text>
                )}
              </Pressable>
            </View>
          ) : (
            <Text style={styles.redeemedText}>
              ✓ Applied referral code: {wallet.referred_by}
            </Text>
          )}
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>Full Name</Text>
          <TextInput value={fullName} onChangeText={setFullName} style={styles.input} />

          <Text style={styles.label}>Phone</Text>
          <TextInput
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            style={styles.input}
          />

          <Pressable style={styles.saveBtn} onPress={() => void handleSave()} disabled={saving}>
            {saving ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.saveText}>Save Changes</Text>
            )}
          </Pressable>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Favorite Drivers ({favorites.length})</Text>
          {favorites.length === 0 ? (
            <Text style={styles.favEmpty}>
              Tap the heart icon on any driver during or after a trip to save them here.
            </Text>
          ) : (
            favorites.map((fav) => (
              <View key={fav.id} style={styles.favRow}>
                <View style={styles.favIcon}>
                  <Ionicons name="heart" size={18} color={COLORS.danger} />
                </View>
                <View style={styles.favInfo}>
                  <Text style={styles.favName}>{fav.driver_name}</Text>
                  <Text style={styles.favMeta}>
                    ★ {Number(fav.rating_avg).toFixed(1)} • Plate: {fav.tricycle_plate || 'N/A'}
                    {fav.body_number ? ` • ${fav.body_number}` : ''}
                  </Text>
                </View>
                <Pressable
                  onPress={() => void handleRemoveFavorite(fav.id)}
                  hitSlop={8}
                  accessibilityLabel={`Remove ${fav.driver_name} from favorites`}
                >
                  <Ionicons name="trash-outline" size={18} color={COLORS.textMuted} />
                </Pressable>
              </View>
            ))
          )}
        </View>

        <Pressable style={styles.signOutBtn} onPress={() => void handleSignOut()}>
          <Text style={styles.signOutText}>Sign Out</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.xl, gap: SPACING.lg },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.text },
  badgeCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  name: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  email: { fontSize: 13, color: COLORS.textSecondary },
  rating: { fontSize: 14, fontWeight: '700', color: BRAND_GREEN, marginTop: 4 },
  walletCard: {
    backgroundColor: '#0E1726',
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: 10,
  },
  walletTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  walletLabel: { fontSize: 11, fontWeight: '800', color: '#94A3B8', letterSpacing: 1 },
  walletBalance: { fontSize: 26, fontWeight: '800', color: COLORS.white, marginTop: 2 },
  walletIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: BRAND_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletHint: { fontSize: 11, color: '#CBD5E1' },
  topUpRow: { flexDirection: 'row', gap: 8 },
  topUpChip: {
    flex: 1,
    backgroundColor: '#1E293B',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  topUpText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  txRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
    gap: 8,
  },
  txDesc: { flex: 1, fontSize: 12, color: '#CBD5E1' },
  txAmount: { fontSize: 12, fontWeight: '800', color: '#4ADE80' },
  sectionCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.sm,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  referralCodeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  referralCodeText: {
    fontSize: 18,
    fontWeight: '900',
    color: '#065F46',
    letterSpacing: 1,
  },
  shareCodeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: BRAND_GREEN,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  shareCodeText: { color: COLORS.white, fontWeight: '700', fontSize: 12 },
  redeemRow: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 4 },
  redeemInput: { flex: 1, marginBottom: 0 },
  redeemBtn: {
    backgroundColor: '#0E1726',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: RADII.md,
    alignItems: 'center',
  },
  redeemBtnText: { color: COLORS.white, fontWeight: '800', fontSize: 13 },
  redeemedText: { fontSize: 12, fontWeight: '700', color: BRAND_GREEN },
  form: { gap: SPACING.xs },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  input: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: SPACING.md,
    fontSize: 15,
    color: COLORS.text,
    marginBottom: SPACING.sm,
  },
  saveBtn: {
    backgroundColor: BRAND_GREEN,
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  saveText: { color: COLORS.white, fontWeight: '800' },
  savedText: { color: COLORS.success, fontWeight: '700' },
  favEmpty: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 19 },
  favRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  favIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.dangerLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  favInfo: { flex: 1, gap: 2 },
  favName: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  favMeta: { fontSize: 12, color: COLORS.textSecondary },
  signOutBtn: {
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: RADII.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  signOutText: { color: COLORS.danger, fontWeight: '700' },
});
