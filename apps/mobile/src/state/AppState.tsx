import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import type { Meta, PricexApi } from '../data/api';
import { DemoApi } from '../data/demoApi';
import { HttpApi } from '../data/httpApi';
import { setLanguage } from '../i18n';
import { setLocale } from '../i18n/format';
import { getAccessToken, supabase, useAuth } from './auth';
import { cmp, dec, div, mul, sub } from '../engine/decimal';

export interface Prefs { country: string; currency: string; language: string; destination: string; notifications: boolean; analytics: boolean }
export interface WatchItem { productId: string; variantId: string; name: string; addedAt: string; priceAtAdd: string | null; currency: string }
export interface SavedComparison { id: string; productId: string; variantId: string; name: string; destination: string; currency: string; sort: string; savedAt: string }
export interface AlertRule {
  id: string; productId: string; variantId: string; name: string; type: 'price_target' | 'percent_drop' | 'back_in_stock';
  currency: string; targetPrice?: string; percent?: string; baselinePrice?: string; country?: string; paused: boolean; createdAt: string; updatedAt: string;
}
export interface AlertEvent { id: string; alertId: string; name: string; message: string; at: string; offerId?: string }

interface Persisted { prefs: Prefs; watchlist: WatchItem[]; comparisons: SavedComparison[]; alerts: AlertRule[]; alertHistory: AlertEvent[]; recent: string[]; onboarded: boolean }

const KEY = 'pricex.state.v1';
const DEFAULTS: Persisted = {
  prefs: { country: 'IN', currency: 'INR', language: 'en', destination: 'IN', notifications: false, analytics: false },
  watchlist: [], comparisons: [], alerts: [], alertHistory: [], recent: [], onboarded: false,
};

interface Ctx extends Persisted {
  api: PricexApi; meta: Meta | null; metaError: string | null; online: boolean; ready: boolean;
  reloadMeta(): void;
  setPrefs(p: Partial<Prefs>): void;
  toggleWatch(item: Omit<WatchItem, 'addedAt'>): boolean;
  removeWatch(ids: string[]): void;
  isWatched(variantId: string): boolean;
  saveComparison(c: Omit<SavedComparison, 'id' | 'savedAt'>): void;
  removeComparisons(ids: string[]): void;
  upsertAlert(a: Omit<AlertRule, 'id' | 'createdAt' | 'updatedAt' | 'paused'> & { id?: string; paused?: boolean }): { ok: boolean; error?: string };
  setAlertsPaused(ids: string[], paused: boolean): void;
  deleteAlerts(ids: string[]): void;
  addRecent(productId: string): void;
  completeOnboarding(): void;
  clearPersonalData(): Promise<void>;
}

const AppCtx = createContext<Ctx | null>(null);
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

function makeApi(): PricexApi {
  const base = process.env.EXPO_PUBLIC_API_URL;
  return base ? new HttpApi(base.replace(/\/$/, ''), getAccessToken) : new DemoApi();
}

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const api = useMemo(makeApi, []);
  const [state, setState] = useState<Persisted>(DEFAULTS);
  const [ready, setReady] = useState(false);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const auth = useAuth();
  const userId = auth.session?.user.id ?? null;
  const [syncedFor, setSyncedFor] = useState<string | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY).then(raw => {
      if (raw) {
        try { const p = JSON.parse(raw); setState({ ...DEFAULTS, ...p, prefs: { ...DEFAULTS.prefs, ...p.prefs } }); } catch { /* corrupt: keep defaults */ }
      }
    }).catch(() => undefined).finally(() => setReady(true));
  }, []);
  useEffect(() => { if (ready) AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => undefined); }, [state, ready]);
  useEffect(() => {
    setLanguage(state.prefs.language);
    setLocale(state.prefs.country === 'IN' ? 'en-IN' : state.prefs.country === 'DE' ? 'de-DE' : state.prefs.country === 'GB' ? 'en-GB' : 'en-US');
  }, [state.prefs.language, state.prefs.country]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const on = () => setOnline(true), off = () => setOnline(false);
    setOnline(typeof navigator === 'undefined' ? true : navigator.onLine !== false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  // Account sync (Supabase user_app_state, RLS: own row only). Pull + merge on sign-in, push on change, clear on sign-out.
  useEffect(() => {
    if (!ready || !supabase) return;
    if (!userId) {
      if (syncedFor) { setState(s => ({ ...s, watchlist: [], comparisons: [], alerts: [], alertHistory: [] })); setSyncedFor(null); }
      return;
    }
    if (syncedFor === userId) return;
    let cancelled = false;
    supabase.from('user_app_state').select('data').eq('user_id', userId).maybeSingle().then(({ data, error }) => {
      if (cancelled || error) return;
      const r = (data?.data ?? {}) as Partial<Persisted>;
      const byKey = <T,>(a: T[] = [], b: T[] = [], k: (x: T) => string) => { const m = new Map<string, T>(); [...a, ...b].forEach(x => { if (!m.has(k(x))) m.set(k(x), x); }); return [...m.values()]; };
      setState(s => ({
        ...s,
        prefs: r.prefs ? { ...s.prefs, ...r.prefs } : s.prefs,
        watchlist: byKey(r.watchlist, s.watchlist, w => w.variantId),
        comparisons: byKey(r.comparisons, s.comparisons, c => c.id),
        alerts: byKey(r.alerts, s.alerts, a => a.id),
        alertHistory: byKey(r.alertHistory, s.alertHistory, e => e.id).slice(0, 100),
      }));
      setSyncedFor(userId);
    });
    return () => { cancelled = true; };
  }, [ready, userId, syncedFor]);
  useEffect(() => {
    if (!supabase || !userId || syncedFor !== userId) return;
    const h = setTimeout(() => {
      const { prefs, watchlist, comparisons, alerts, alertHistory } = state;
      supabase!.from('user_app_state').upsert({ user_id: userId, data: { prefs, watchlist, comparisons, alerts, alertHistory }, updated_at: new Date().toISOString() }).then(() => undefined);
    }, 800);
    return () => clearTimeout(h);
  }, [state.prefs, state.watchlist, state.comparisons, state.alerts, state.alertHistory, userId, syncedFor]);

  const reloadMeta = useCallback(() => {
    setMetaError(null);
    api.meta().then(setMeta).catch(e => setMetaError(e?.message ?? 'Could not load'));
  }, [api]);
  useEffect(reloadMeta, [reloadMeta]);

  // Evaluate alerts against current offers (client-side in demo mode; the server worker does this in production).
  useEffect(() => {
    if (!ready || api.mode !== 'demo') return;
    let cancelled = false;
    (async () => {
      const events: AlertEvent[] = [];
      for (const a of state.alerts.filter(x => !x.paused)) {
        const best = await api.latestPrice(a.variantId, a.currency);
        if (!best) continue;
        const hit = a.type === 'back_in_stock' ? true
          : a.type === 'price_target' && a.targetPrice ? cmp(dec(best.converted), dec(a.targetPrice)) <= 0
          : a.type === 'percent_drop' && a.baselinePrice && a.percent ? cmp(dec(best.converted), mul(dec(a.baselinePrice), sub(dec(1), div(dec(a.percent), dec(100))))) <= 0
          : false;
        if (!hit) continue;
        const key = `${a.id}:${best.offer.id}:${best.offer.listedPrice}`;
        const last = state.alertHistory.find(e => e.alertId === a.id);
        if (state.alertHistory.some(e => e.id === key)) continue; // dedupe: same price already notified
        if (last && Date.now() - Date.parse(last.at) < 12 * 3600e3) continue; // cooldown
        events.push({ id: key, alertId: a.id, name: a.name, offerId: best.offer.id, at: new Date().toISOString(),
          message: `Matched: ${best.converted} ${a.currency} (offer ${best.offer.id}, demo data). Delivered in-app.` });
      }
      if (!cancelled && events.length) setState(s => ({ ...s, alertHistory: [...events, ...s.alertHistory].slice(0, 100) }));
    })().catch(() => undefined);
    return () => { cancelled = true; };
  }, [ready, api, state.alerts]);

  const now = () => new Date().toISOString();
  const value: Ctx = {
    ...state, api, meta, metaError, online, ready, reloadMeta,
    setPrefs: p => setState(s => ({ ...s, prefs: { ...s.prefs, ...p } })),
    toggleWatch: item => {
      let added = false;
      setState(s => {
        const exists = s.watchlist.some(w => w.variantId === item.variantId);
        added = !exists;
        return { ...s, watchlist: exists ? s.watchlist.filter(w => w.variantId !== item.variantId) : [{ ...item, addedAt: now() }, ...s.watchlist] };
      });
      return added;
    },
    removeWatch: ids => setState(s => ({ ...s, watchlist: s.watchlist.filter(w => !ids.includes(w.variantId)) })),
    isWatched: v => state.watchlist.some(w => w.variantId === v),
    saveComparison: c => setState(s => ({ ...s, comparisons: [{ ...c, id: uid(), savedAt: now() }, ...s.comparisons.filter(x => !(x.variantId === c.variantId && x.destination === c.destination && x.currency === c.currency))] })),
    removeComparisons: ids => setState(s => ({ ...s, comparisons: s.comparisons.filter(c => !ids.includes(c.id)) })),
    upsertAlert: a => {
      // de-duplicate: one active alert per variant + type (mirrors DB unique index)
      const dup = state.alerts.find(x => x.variantId === a.variantId && x.type === a.type && !x.paused && x.id !== a.id);
      if (dup) return { ok: false, error: 'You already have an active alert of this type for this product. Edit that one instead.' };
      setState(s => {
        if (a.id) return { ...s, alerts: s.alerts.map(x => (x.id === a.id ? { ...x, ...a, id: x.id, updatedAt: now() } : x)) };
        const rec: AlertRule = { ...a, id: uid(), paused: false, createdAt: now(), updatedAt: now() } as AlertRule;
        return { ...s, alerts: [rec, ...s.alerts] };
      });
      return { ok: true };
    },
    setAlertsPaused: (ids, paused) => setState(s => ({ ...s, alerts: s.alerts.map(a => (ids.includes(a.id) ? { ...a, paused, updatedAt: now() } : a)) })),
    deleteAlerts: ids => setState(s => ({ ...s, alerts: s.alerts.filter(a => !ids.includes(a.id)) })),
    addRecent: pid => setState(s => ({ ...s, recent: [pid, ...s.recent.filter(x => x !== pid)].slice(0, 10) })),
    completeOnboarding: () => setState(s => ({ ...s, onboarded: true })),
    clearPersonalData: async () => { setState({ ...DEFAULTS, onboarded: true }); await AsyncStorage.removeItem(KEY).catch(() => undefined); },
  };
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp outside provider');
  return c;
}
