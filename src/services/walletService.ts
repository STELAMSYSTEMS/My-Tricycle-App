import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { generateReferralCode, isValidReferralCode } from '../lib/safety';
import type { PayoutRequest, Wallet, WalletTransaction } from '../types/database';

export const REFERRAL_BONUS_NGN = 300;
export const NIGERIAN_BANKS = [
  'OPay',
  'PalmPay',
  'Kuda Bank',
  'GTBank',
  'Access Bank',
  'Zenith Bank',
  'UBA',
  'First Bank',
] as const;

export async function getOrCreateWallet(userId: string): Promise<Wallet> {
  const ref = doc(db, 'wallets', userId);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    return snap.data() as Wallet;
  }

  const wallet: Wallet = {
    user_id: userId,
    balance: 0,
    referral_code: generateReferralCode(userId),
    referred_by: null,
    updated_at: new Date().toISOString(),
  };

  await setDoc(ref, wallet);
  return wallet;
}

export async function topUpWallet(
  userId: string,
  amount: number,
  reference: string = `PSK-${Date.now()}`
): Promise<Wallet> {
  const safeAmount = Math.round(amount);
  if (!Number.isFinite(safeAmount) || safeAmount < 100) {
    throw new Error('Minimum wallet top-up is ₦100.');
  }

  const walletRef = doc(db, 'wallets', userId);
  const txRef = doc(collection(db, 'wallet_transactions'));

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(walletRef);
    const now = new Date().toISOString();
    const existing: Wallet = snap.exists()
      ? (snap.data() as Wallet)
      : {
          user_id: userId,
          balance: 0,
          referral_code: generateReferralCode(userId),
          referred_by: null,
          updated_at: now,
        };

    const nextWallet: Wallet = {
      ...existing,
      balance: Number((existing.balance + safeAmount).toFixed(2)),
      updated_at: now,
    };

    const ledgerEntry: WalletTransaction = {
      id: txRef.id,
      user_id: userId,
      type: 'topup',
      amount: safeAmount,
      reference,
      description: `Wallet top-up (${reference})`,
      created_at: now,
    };

    tx.set(walletRef, nextWallet);
    tx.set(txRef, ledgerEntry);
    return nextWallet;
  });
}

export async function listWalletTransactions(userId: string): Promise<WalletTransaction[]> {
  const q = query(
    collection(db, 'wallet_transactions'),
    where('user_id', '==', userId)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<WalletTransaction, 'id'>) }))
    .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))
    .slice(0, 20);
}

export async function redeemReferralCode(
  userId: string,
  rawCode: string
): Promise<{ bonusAmount: number; wallet: Wallet }> {
  const normalized = rawCode.trim().toUpperCase();
  if (!isValidReferralCode(normalized)) {
    throw new Error('Enter a valid referral code (e.g., 9JA-AB12CD).');
  }

  const myCode = generateReferralCode(userId);
  if (normalized === myCode) {
    throw new Error('You cannot redeem your own referral code.');
  }

  const walletRef = doc(db, 'wallets', userId);
  const ledgerRef = doc(collection(db, 'wallet_transactions'));

  const updatedWallet = await runTransaction(db, async (tx) => {
    const snap = await tx.get(walletRef);
    const now = new Date().toISOString();
    const existing: Wallet = snap.exists()
      ? (snap.data() as Wallet)
      : {
          user_id: userId,
          balance: 0,
          referral_code: myCode,
          referred_by: null,
          updated_at: now,
        };

    if (existing.referred_by) {
      throw new Error('You have already redeemed a referral code.');
    }

    const next: Wallet = {
      ...existing,
      balance: Number((existing.balance + REFERRAL_BONUS_NGN).toFixed(2)),
      referred_by: normalized,
      updated_at: now,
    };

    const entry: WalletTransaction = {
      id: ledgerRef.id,
      user_id: userId,
      type: 'referral_bonus',
      amount: REFERRAL_BONUS_NGN,
      reference: `REF-${normalized}`,
      description: `Referral bonus from ${normalized}`,
      created_at: now,
    };

    tx.set(walletRef, next);
    tx.set(ledgerRef, entry);
    return next;
  });

  return { bonusAmount: REFERRAL_BONUS_NGN, wallet: updatedWallet };
}

export async function requestDriverPayout(params: {
  driverId: string;
  amount: number;
  bankName: string;
  accountNumber: string;
  accountName: string;
}): Promise<PayoutRequest> {
  const safeAmount = Math.round(params.amount);
  if (!Number.isFinite(safeAmount) || safeAmount < 500) {
    throw new Error('Minimum payout withdrawal is ₦500.');
  }
  if (!/^\d{10}$/.test(params.accountNumber.trim())) {
    throw new Error('Enter a valid 10-digit Nigerian bank account number.');
  }
  if (!params.accountName.trim()) {
    throw new Error('Enter the account holder name.');
  }

  const now = new Date().toISOString();
  const payload = {
    driver_id: params.driverId,
    amount: safeAmount,
    bank_name: params.bankName.trim(),
    account_number: params.accountNumber.trim(),
    account_name: params.accountName.trim(),
    status: 'pending' as const,
    created_at: now,
  };

  const ref = await addDoc(collection(db, 'payout_requests'), payload);
  return { id: ref.id, ...payload };
}

export async function listDriverPayouts(driverId: string): Promise<PayoutRequest[]> {
  const q = query(
    collection(db, 'payout_requests'),
    where('driver_id', '==', driverId)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<PayoutRequest, 'id'>) }))
    .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))
    .slice(0, 20);
}
