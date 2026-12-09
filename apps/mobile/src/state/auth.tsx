// Real Supabase Auth (spec §5). Active only when EXPO_PUBLIC_SUPABASE_URL and
// EXPO_PUBLIC_SUPABASE_ANON_KEY are set. The anon key is public by design; the
// service-role key is NEVER shipped in the app (account deletion goes through the API).
import { createClient, Session, SupabaseClient } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';

const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL;
const ANON = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const API = process.env.EXPO_PUBLIC_API_URL;
// Google sign-in needs a Google Cloud OAuth client set up in Supabase; hidden until then.
export const googleAuthEnabled = process.env.EXPO_PUBLIC_GOOGLE_AUTH === '1';

// Platform secure storage on device; browser storage on web.
const secureStorage = {
  getItem: (k: string) => (Platform.OS === 'web' ? Promise.resolve(globalThis.localStorage?.getItem(k) ?? null) : SecureStore.getItemAsync(k)),
  setItem: (k: string, v: string) => (Platform.OS === 'web' ? Promise.resolve(globalThis.localStorage?.setItem(k, v)) : SecureStore.setItemAsync(k, v)),
  removeItem: (k: string) => (Platform.OS === 'web' ? Promise.resolve(globalThis.localStorage?.removeItem(k)) : SecureStore.deleteItemAsync(k)),
};

export const supabase: SupabaseClient | null = URL_ && ANON
  ? createClient(URL_, ANON, { auth: { storage: secureStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: Platform.OS === 'web', flowType: 'pkce' } })
  : null;
export const authConfigured = supabase != null;

export async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

type Result = { ok: true; message?: string } | { ok: false; error: string };
interface AuthCtx {
  configured: boolean; session: Session | null; email: string | null; loading: boolean;
  signUp(email: string, password: string): Promise<Result>;
  signIn(email: string, password: string): Promise<Result>;
  signInWithGoogle(): Promise<Result>;
  resendVerification(email: string): Promise<Result>;
  sendReset(email: string): Promise<Result>;
  updatePassword(pw: string): Promise<Result>;
  signOut(): Promise<void>;
  deleteAccount(password: string): Promise<Result>;
}
const Ctx = createContext<AuthCtx | null>(null);
// Web: come back to the app's own page (GitHub Pages serves it under /<repo>/). Native: pricex://auth-callback
const redirectTo = () => (Platform.OS === 'web' && typeof window !== 'undefined'
  ? window.location.origin + window.location.pathname
  : Linking.createURL('auth-callback'));

export function friendlyAuthError(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes('invalid login')) return 'Email or password is incorrect.';
  if (m.includes('email not confirmed')) return 'Please verify your email first. You can resend the verification email below.';
  if (m.includes('already registered') || m.includes('already been registered')) return 'An account with this email already exists. Sign in instead, or use “Continue with Google” if you registered with Google.';
  if (m.includes('expired') || m.includes('invalid') && m.includes('link')) return 'This link has expired or is invalid. Request a new one.';
  if (m.includes('rate limit')) return 'Too many attempts. Please wait a minute and try again.';
  if (m.includes('password')) return msg;
  return 'Something went wrong. Please try again.';
}

export function validateEmail(e: string) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim()); }
export function passwordIssues(p: string): string[] {
  const out = [];
  if (p.length < 10) out.push('at least 10 characters');
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) out.push('letters and numbers');
  return out;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(authConfigured);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const value = useMemo<AuthCtx>(() => {
    const need = (): Result => ({ ok: false, error: 'Accounts are not configured on this build yet (Supabase credentials pending).' });
    const wrap = async (fn: () => Promise<{ error: { message: string } | null }>, okMsg?: string): Promise<Result> => {
      if (!supabase) return need();
      try { const { error } = await fn(); return error ? { ok: false, error: friendlyAuthError(error.message) } : { ok: true, message: okMsg }; }
      catch { return { ok: false, error: 'Network error. Check your connection and try again.' }; }
    };
    return {
      configured: authConfigured, session, email: session?.user.email ?? null, loading,
      signUp: (email, password) => wrap(() => supabase!.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: redirectTo() } }), 'Check your inbox to verify your email, then sign in.'),
      signIn: (email, password) => wrap(() => supabase!.auth.signInWithPassword({ email: email.trim(), password })),
      resendVerification: email => wrap(() => supabase!.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: redirectTo() } }), 'Verification email sent.'),
      sendReset: email => wrap(() => supabase!.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirectTo() }), 'If an account exists for this email, a reset link has been sent.'),
      updatePassword: pw => wrap(() => supabase!.auth.updateUser({ password: pw }), 'Password updated.'),
      signInWithGoogle: async () => {
        if (!supabase) return need();
        const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirectTo(), skipBrowserRedirect: Platform.OS !== 'web' } });
        if (error) return { ok: false, error: friendlyAuthError(error.message) };
        if (Platform.OS === 'web') return { ok: true };
        const res = await WebBrowser.openAuthSessionAsync(data.url!, redirectTo());
        if (res.type !== 'success') return { ok: false, error: 'Google sign-in was cancelled.' };
        const code = new URL(res.url).searchParams.get('code');
        if (!code) return { ok: false, error: 'Google sign-in link was invalid or expired.' };
        const ex = await supabase.auth.exchangeCodeForSession(code);
        return ex.error ? { ok: false, error: friendlyAuthError(ex.error.message) } : { ok: true };
      },
      signOut: async () => { await supabase?.auth.signOut(); },
      deleteAccount: async password => {
        if (!supabase || !session?.user.email) return need();
        // re-authenticate before a destructive action
        const re = await supabase.auth.signInWithPassword({ email: session.user.email, password });
        if (re.error) return { ok: false, error: 'Password is incorrect.' };
        if (!API) {
          // No API server yet: a database function deletes only the caller's own account (see 0003_delete_account.sql).
          const del = await supabase.rpc('delete_my_account');
          if (del.error) return { ok: false, error: 'Could not delete the account. Please try again or contact support.' };
          await supabase.auth.signOut();
          return { ok: true, message: 'Your account and its saved data have been deleted.' };
        }
        try {
          const res = await fetch(`${API}/v1/account`, { method: 'DELETE', headers: { Authorization: `Bearer ${re.data.session?.access_token}` } });
          if (!res.ok) return { ok: false, error: 'Could not delete the account. Please try again or contact support.' };
          await supabase.auth.signOut();
          return { ok: true, message: 'Your account deletion has been scheduled.' };
        } catch { return { ok: false, error: 'Network error. Check your connection and try again.' }; }
      },
    };
  }, [session, loading]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside provider');
  return c;
}
