/**
 * Sellers (shopkeepers) service — Phase 5.
 *
 * Shopkeeper admin portal se register hota hai. User doc `users/{uid}` me
 * role `shopkeeper`, aur seller ka data `sellers/{sellerId}` me jata hai
 * (naam, WhatsApp number, dukan ka naam, area, category, map location).
 *
 * Login: app/portal jaisa hi — phone number se email banta hai
 * (`+92XXXXXXXXXX@doorstore-app.com`) aur password admin set karta hai.
 */
import { initializeApp, getApps, getApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, signOut } from 'firebase/auth';
import { firebaseConfig } from '@/firebase';

export type SellerCategory = 'vegetables' | 'fruits' | 'meat';

export interface SellerLocation {
  lat: number;
  lng: number;
}

export interface Seller {
  id: string;
  name: string;
  /** WhatsApp number, +92XXXXXXXXXX */
  phone: string;
  shop_name: string;
  area: string;
  category: SellerCategory;
  address?: string;
  location?: SellerLocation | null;
  user_id?: string | null;
  store_id?: string | null;
  active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export const PHONE_EMAIL_DOMAIN = 'doorstore-app.com';

const RESET_PASSWORD_API_URL =
  'https://doorstore-backend.vercel.app/api/admin-reset-shopkeeper-password';

/** 0300-1234567 / 923001234567 / +923001234567 → +923001234567 */
export function normalizePhone(raw: string): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('92')) return `+${digits}`;
  if (digits.startsWith('0')) return `+92${digits.slice(1)}`;
  return `+92${digits}`;
}

export function isValidPhone(raw: string): boolean {
  return /^\+92\d{10}$/.test(normalizePhone(raw));
}

/** WhatsApp chat link (wa.me). */
export function whatsAppLink(phone: string): string {
  return `https://wa.me/${normalizePhone(phone).replace('+', '')}`;
}

export function sellerLoginEmail(phone: string): string {
  return `${normalizePhone(phone)}@${PHONE_EMAIL_DOMAIN}`;
}

export function passwordIssue(password: string): string | null {
  if (!password || password.length < 6) return 'Password must be at least 6 characters.';
  return null;
}

/**
 * Naya shopkeeper login banata hai. Current (admin) session par asar nahi
 * padta — alag secondary app use hoti hai.
 * Return: naya uid.
 */
export async function createSellerLogin(phone: string, password: string): Promise<string> {
  const issue = passwordIssue(password);
  if (issue) throw new Error(issue);
  const name = 'sellerCreator';
  const secondary = getApps().some((a) => a.name === name)
    ? getApp(name)
    : initializeApp(firebaseConfig, name);
  const secAuth = getAuth(secondary);
  try {
    const cred = await createUserWithEmailAndPassword(
      secAuth,
      sellerLoginEmail(phone),
      password
    );
    const uid = cred.user.uid;
    try {
      await signOut(secAuth);
    } catch {
      // sign-out fail ho to bhi admin session safe hai (alag app hai)
    }
    return uid;
  } catch (e: any) {
    if (e?.code === 'auth/email-already-in-use') {
      throw new Error('This WhatsApp number is already used for a login.');
    }
    if (e?.code === 'auth/weak-password') {
      throw new Error('Password is too weak. Use at least 6 characters.');
    }
    throw e;
  }
}

/**
 * Admin kisi shopkeeper ya rider ka password reset karta hai.
 * Vercel backend (doorstore-backend) ka endpoint call hota hai — Firebase
 * Blaze plan ki zaroorat nahi. Admin ka Firebase ID token bheja jata hai;
 * backend role check karke password badalta hai.
 */
async function resetUserPassword(uid: string, newPassword: string): Promise<void> {
  const issue = passwordIssue(newPassword);
  if (issue) throw new Error(issue);
  const user = getAuth(getApp()).currentUser;
  if (!user) throw new Error('Please sign in again, then try.');
  const idToken = await user.getIdToken();

  let response: Response;
  try {
    response = await fetch(RESET_PASSWORD_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ uid, newPassword }),
    });
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.');
  }

  const data: any = await response.json().catch(() => ({}));
  if (!response.ok || !data?.success) {
    throw new Error(String(data?.error || 'Password could not be changed. Try again.'));
  }
}

export function resetShopkeeperPassword(uid: string, newPassword: string): Promise<void> {
  return resetUserPassword(uid, newPassword);
}

export function resetRiderPassword(uid: string, newPassword: string): Promise<void> {
  return resetUserPassword(uid, newPassword);
}

/** Forgot-password requests: rider, shopkeeper, buyer ya manager ka reset. */
export function resetAccountPassword(uid: string, newPassword: string): Promise<void> {
  return resetUserPassword(uid, newPassword);
}
