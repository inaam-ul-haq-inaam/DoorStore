/**
 * Sellers (shopkeepers) service — Phase 5 (mobile app).
 *
 * Shopkeeper admin app se register hota hai. User doc `users/{uid}` me role
 * `shopkeeper`, aur seller ka data `sellers/{sellerId}` me jata hai (naam,
 * WhatsApp number, dukan ka naam, area, category, map location).
 *
 * Login: phone number se email banta hai (`+92XXXXXXXXXX@doorstore-app.com`)
 * aur password admin set karta hai.
 */
import firebase from '@react-native-firebase/app';
import auth from '@react-native-firebase/auth';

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
  online?: boolean;
  created_at?: string;
  updated_at?: string;
}

export const PHONE_EMAIL_DOMAIN = 'doorstore-app.com';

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
 * padta — alag secondary Firebase app use hoti hai.
 * Return: naya uid.
 */
export async function createSellerLogin(phone: string, password: string): Promise<string> {
  const issue = passwordIssue(password);
  if (issue) throw new Error(issue);
  const name = 'sellerCreator';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const primary: any = firebase.app();
  const existing = firebase.apps.find((a) => a.name === name);
  const po: any = primary.options || {};
  // Native config has no database_url, but modular initializeApp requires a
  // string databaseURL. Auth does not use it, so a valid default URL is enough.
  const projectId: string = po.projectId || 'doorstore-47ff3';
  const options = {
    ...po,
    apiKey: po.apiKey || 'AIzaSyDSgNt100iCQ7Ly2cSWRQVbG5q0RoPOqxc',
    appId: po.appId || '1:162424198129:android:65f5de4b0a5c1bce252a50',
    messagingSenderId: po.messagingSenderId || '162424198129',
    projectId,
    storageBucket: po.storageBucket || `${projectId}.firebasestorage.app`,
    databaseURL: po.databaseURL || `https://${projectId}-default-rtdb.firebaseio.com`,
  };
  const secondary: any = existing || (await firebase.initializeApp(options, name));
  const secAuth = auth(secondary);
  try {
    const cred = await secAuth.createUserWithEmailAndPassword(
      sellerLoginEmail(phone),
      password,
    );
    const uid = cred.user.uid;
    try {
      await secAuth.signOut();
    } catch {
      // sign-out fail ho to bhi admin session safe hai (alag app hai)
    }
    return uid;
  } catch (e: any) {
    const code = e?.code || '';
    if (code === 'auth/email-already-in-use') {
      throw new Error('This WhatsApp number is already used for a login.');
    }
    if (code === 'auth/weak-password') {
      throw new Error('Password is too weak. Use at least 6 characters.');
    }
    throw e;
  }
}
