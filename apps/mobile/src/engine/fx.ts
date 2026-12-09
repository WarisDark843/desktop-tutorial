import { Dec, dec, div, mul, quantize, toFixed } from './decimal';
import type { FxRates } from './types';

export const CURRENCY_PLACES: Record<string, number> = { INR: 2, USD: 2, EUR: 2, GBP: 2, CNY: 2, JPY: 0, KRW: 0 };
export const SUPPORTED_CURRENCIES = Object.keys(CURRENCY_PLACES);
const STALE_MS = 26 * 3600 * 1000;

export interface Conversion {
  sourceAmount: string; sourceCurrency: string; amount: string | null; currency: string;
  provider: string; rateObservedAt: string; isEstimate: boolean; isStale: boolean; reason?: string;
}

export function rate(t: FxRates, from: string, to: string): Dec | null {
  if (from === to) return dec('1');
  const rf = from === t.base ? '1' : t.rates[from];
  const rt = to === t.base ? '1' : t.rates[to];
  if (!rf || !rt) return null;
  return div(dec(rt), dec(rf));
}

export function convert(amount: string, from: string, to: string, t: FxRates, isLive: boolean, now: Date): Conversion {
  const stale = now.getTime() - new Date(t.observedAt).getTime() > STALE_MS;
  const base = { sourceAmount: amount, sourceCurrency: from, currency: to, provider: t.provider, rateObservedAt: t.observedAt, isStale: stale };
  if (!(to in CURRENCY_PLACES) || !(from in CURRENCY_PLACES)) return { ...base, amount: null, isEstimate: true, reason: 'Unsupported currency' };
  const r = rate(t, from, to);
  if (!r) return { ...base, amount: null, isEstimate: true, reason: `No rate for ${from}→${to}` };
  const v = quantize(mul(dec(amount), r), CURRENCY_PLACES[to]);
  return { ...base, amount: toFixed(v, CURRENCY_PLACES[to]), isEstimate: from !== to && (!isLive || stale) };
}
