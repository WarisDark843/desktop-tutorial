// Locale-aware formatting (spec §8, §20). Money strings stay exact: we format the decimal
// string ourselves instead of round-tripping through floating point.
import { CURRENCY_PLACES } from '../engine/fx';

let locale = 'en-IN';
export const setLocale = (l: string) => { locale = l; };
export const getLocale = () => locale;

function groupInt(int: string): string {
  // Indian grouping for en-IN (12,34,567), otherwise 3-digit groups.
  const sep = locale.startsWith('de') ? '.' : ',';
  if (locale.endsWith('-IN') && int.length > 3) {
    const last3 = int.slice(-3);
    const rest = int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, sep);
    return `${rest}${sep}${last3}`;
  }
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}

const SYMBOL: Record<string, string> = { INR: '₹', USD: '$', EUR: '€', GBP: '£', JPY: '¥', CNY: 'CN¥', KRW: '₩' };

export function money(amount: string | null | undefined, currency: string, opts: { code?: boolean } = {}): string {
  if (amount == null) return '—';
  const places = CURRENCY_PLACES[currency] ?? 2;
  const neg = amount.startsWith('-');
  const [i, f = ''] = amount.replace('-', '').split('.');
  const frac = places ? (locale.startsWith('de') ? ',' : '.') + f.padEnd(places, '0').slice(0, places) : '';
  const body = groupInt(i) + frac;
  const sym = SYMBOL[currency] ?? '';
  return `${neg ? '−' : ''}${opts.code || !sym ? `${currency} ` : sym}${body}`;
}

export function dateTime(iso: string): string {
  try { return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso)); } catch { return iso; }
}
export function date(iso: string): string {
  try { return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso)); } catch { return iso.slice(0, 10); }
}
export function shortDate(iso: string): string {
  try { return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(iso)); } catch { return iso.slice(5, 10); }
}
export function ago(iso: string, now: Date): string {
  const s = Math.round((now.getTime() - Date.parse(iso)) / 1000);
  if (s < 90) return 'just now';
  const m = Math.round(s / 60); if (m < 90) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 36) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}
