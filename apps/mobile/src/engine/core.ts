// Client-side port of services/api/app/domain/* used by the offline DEMO engine.
// The Python backend is authoritative; tests in src/engine/__tests__ keep the two in parity.
import { add, cmp, dec, div, mul, quantize, sub, toFixed, Dec, ZERO } from './decimal';
import { CURRENCY_PLACES, convert, Conversion } from './fx';
import type { Condition, DataStatus, DutyRule, FxRates, Observation, Offer, Product, UsedListing } from './types';

// ---------------- ranking (spec §7) ----------------
export const MIN_MATCH = 0.85;
export const STALE_OFFER_MS = 72 * 3600 * 1000;
export type Flag = 'uncertain_match' | 'unavailable' | 'availability_unverified' | 'suspicious_seller' | 'seller_trust_unknown'
  | 'stale' | 'shipping_unknown' | 'does_not_ship_to_destination' | 'no_rate';
const EXCLUDING: Flag[] = ['uncertain_match', 'unavailable', 'suspicious_seller', 'stale', 'does_not_ship_to_destination', 'no_rate'];
export type SortKey = 'converted_price' | 'local_price' | 'landed_cost' | 'retailer' | 'condition' | 'freshness';

export interface RankedOffer {
  offer: Offer; conversion: Conversion; landed: LandedCost | null; flags: Flag[]; eligible: boolean;
  rank: number | null; label: 'best_value' | 'lowest_listed' | null; reason: string | null;
}

export function offerFlags(o: Offer, trust: string | null, now: Date): Flag[] {
  const f: Flag[] = [];
  if (o.matchConfidence < MIN_MATCH) f.push('uncertain_match');
  if (o.availability === 'out_of_stock') f.push('unavailable');
  else if (o.availability !== 'in_stock') f.push('availability_unverified');
  if (trust === 'flagged') f.push('suspicious_seller');
  else if (trust === 'unknown') f.push('seller_trust_unknown');
  if (now.getTime() - new Date(o.lastCheckedAt).getTime() > STALE_OFFER_MS) f.push('stale');
  if (o.shipping.amount == null) f.push('shipping_unknown');
  return f;
}

export function rankGroup(items: RankedOffer[], sort: SortKey, cond: Condition): RankedOffer[] {
  for (const it of items) it.eligible = !it.flags.some(f => EXCLUDING.includes(f)) && it.conversion.amount != null;
  const key = (a: RankedOffer, b: RankedOffer): number => {
    switch (sort) {
      case 'local_price': return a.offer.currency.localeCompare(b.offer.currency) || cmp(dec(a.offer.listedPrice), dec(b.offer.listedPrice));
      case 'landed_cost': {
        const la = a.landed?.total, lb = b.landed?.total;
        if (la == null || lb == null) return (la == null ? 1 : 0) - (lb == null ? 1 : 0);
        return cmp(dec(la), dec(lb));
      }
      case 'retailer': return a.offer.retailerId.localeCompare(b.offer.retailerId);
      case 'condition': return a.offer.condition.localeCompare(b.offer.condition);
      case 'freshness': return new Date(b.offer.lastCheckedAt).getTime() - new Date(a.offer.lastCheckedAt).getTime();
      default: {
        const ca = a.conversion.amount, cb = b.conversion.amount;
        if (ca == null || cb == null) return (ca == null ? 1 : 0) - (cb == null ? 1 : 0);
        return cmp(dec(ca), dec(cb));
      }
    }
  };
  const sorted = [...items].sort((a, b) => (Number(!a.eligible) - Number(!b.eligible)) || key(a, b));
  let r = 0;
  for (const it of sorted) it.rank = it.eligible ? ++r : null;
  const top = sorted.find(i => i.eligible);
  if (top && (sort === 'converted_price' || sort === 'landed_cost')) {
    const unknown = top.flags.filter(f => f === 'shipping_unknown' || f === 'seller_trust_unknown' || f === 'availability_unverified');
    if (!unknown.length) {
      top.label = 'best_value';
      top.reason = `Lowest ${sort === 'landed_cost' ? 'estimated delivered' : 'converted'} price among eligible ${cond} offers; in stock, fresh data, shipping known, seller not flagged.`;
    } else {
      top.label = 'lowest_listed';
      top.reason = `Lowest price among eligible offers, but not called “best” because: ${unknown.map(u => u.replace(/_/g, ' ')).join(', ')}.`;
    }
  }
  for (const it of sorted) if (!it.eligible) {
    const ex = it.flags.filter(f => EXCLUDING.includes(f));
    it.reason = `Excluded from ranking: ${ex.map(f => f.replace(/_/g, ' ')).join(', ') || 'no exchange rate'}`;
  }
  return sorted;
}

// ---------------- landed cost (spec §9) ----------------
export interface CostComponent { key: string; label: string; amount: string | null; status: DataStatus; payable: 'retailer_collected' | 'on_delivery'; note?: string }
export interface LandedCost {
  status: 'estimated' | 'cannot_estimate' | 'domestic'; total: string | null; currency: string; components: CostComponent[];
  assumptions: string[]; missing: string[]; ruleSource?: string; ruleDate?: string;
}
export const LANDED_DISCLAIMER = 'Estimate only. Not legal, tax or customs advice. Duties and taxes are decided by customs at import and may differ.';

export function landedCost(o: Offer, destination: string, display: string, rule: DutyRule | null, fx: FxRates, isLive: boolean, now: Date): LandedCost {
  const places = CURRENCY_PLACES[display];
  const conv = (amt: string, cur: string) => convert(amt, cur, display, fx, isLive, now).amount;
  const missing: string[] = [];
  const assumptions = [`Shipping from ${o.country} to ${destination}`, 'Declared value equals listed item price', `Converted to ${display} using ${fx.provider} rates (${fx.rateType})`];
  const item = conv(o.listedPrice, o.currency);
  if (item == null) missing.push('exchange rate for item currency');
  const comps: CostComponent[] = [{ key: 'item', label: 'Item price', amount: item, status: 'provider_reported', payable: 'retailer_collected' }];
  const intl = o.country !== destination;
  const shipRaw = intl ? (o.shipsInternational ? o.intlShipping?.amount ?? null : null) : o.shipping.amount;
  const ship = shipRaw != null ? conv(shipRaw, o.currency) : null;
  if (ship == null) missing.push(intl ? 'international shipping amount' : 'domestic shipping amount');
  comps.push({ key: 'shipping', label: intl ? 'International shipping' : 'Shipping', amount: ship, status: ship != null ? 'provider_reported' : 'unknown', payable: 'retailer_collected' });
  const sum = () => toFixed(comps.reduce<Dec>((s, c) => (c.amount != null ? add(s, dec(c.amount)) : s), ZERO), places);
  if (!intl) return { status: missing.length ? 'cannot_estimate' : 'domestic', total: missing.length ? null : sum(), currency: display, components: comps, assumptions, missing };
  if (!rule) missing.push(`duty/tax rule for ${destination} and this category`);
  else if (item != null && ship != null) {
    assumptions.push('Customs value assumed = item + shipping (CIF); insurance not included');
    const cv = add(dec(item), dec(ship));
    const duty = quantize(mul(cv, dec(rule.dutyRate)), places);
    comps.push({ key: 'duty', label: 'Import duty', amount: toFixed(duty, places), status: 'estimated', payable: 'on_delivery', note: `${pct(rule.dutyRate)} of customs value` });
    if (rule.taxRate == null) missing.push(`${rule.taxName} rate for ${destination}`);
    else comps.push({ key: 'tax', label: rule.taxName, amount: toFixed(mul(add(cv, duty), dec(rule.taxRate)), places), status: 'estimated', payable: 'on_delivery', note: `${pct(rule.taxRate)} of value + duty` });
    if (rule.handlingFee == null) missing.push('customs handling fee');
    else comps.push({ key: 'handling', label: 'Customs/handling fee', amount: conv(rule.handlingFee, rule.feeCurrency), status: 'estimated', payable: 'on_delivery' });
  }
  assumptions.push('Card/payment conversion fee not included');
  return {
    status: missing.length ? 'cannot_estimate' : 'estimated', total: missing.length ? null : sum(), currency: display,
    components: comps, assumptions, missing, ruleSource: rule?.source, ruleDate: rule?.effectiveDate,
  };
}
const pct = (r: string) => `${(Number(r) * 100).toFixed(1)}%`;

// ---------------- history (spec §11) ----------------
export const PERIODS = { '24h': 864e5, '7d': 7 * 864e5, '30d': 30 * 864e5, '90d': 90 * 864e5, '1y': 365 * 864e5, all: Infinity } as const;
export type Period = keyof typeof PERIODS;
export function availablePeriods(obs: Observation[], now: Date): Record<Period, boolean> {
  const out = {} as Record<Period, boolean>;
  const first = obs.length ? Math.min(...obs.map(o => Date.parse(o.observedAt))) : NaN;
  for (const k of Object.keys(PERIODS) as Period[]) {
    const span = PERIODS[k];
    if (!obs.length) { out[k] = false; continue; }
    if (span === Infinity) { out[k] = obs.length >= 2; continue; }
    const inside = obs.filter(o => now.getTime() - Date.parse(o.observedAt) <= span);
    out[k] = inside.length >= 2 && now.getTime() - first >= span * 0.8;
  }
  return out;
}
export interface Series { points: Observation[]; gaps: { from: string; to: string }[]; stats: { min: string; max: string; average: string; count: number; currency: string } | null }
export function series(obs: Observation[], period: Period, now: Date): Series {
  const span = PERIODS[period];
  const pts = obs.filter(o => now.getTime() - Date.parse(o.observedAt) <= span).sort((a, b) => a.observedAt.localeCompare(b.observedAt));
  const gaps = [] as Series['gaps'];
  for (let i = 1; i < pts.length; i++) if (Date.parse(pts[i].observedAt) - Date.parse(pts[i - 1].observedAt) > 2 * 864e5) gaps.push({ from: pts[i - 1].observedAt, to: pts[i].observedAt });
  const curs = new Set(pts.map(p => p.currency));
  let stats: Series['stats'] = null;
  if (pts.length && curs.size === 1) {
    const vals = pts.map(p => dec(p.price));
    const cur = pts[0].currency;
    const mn = vals.reduce((a, b) => (cmp(a, b) <= 0 ? a : b)), mx = vals.reduce((a, b) => (cmp(a, b) >= 0 ? a : b));
    const avg = div(vals.reduce(add, ZERO), dec(vals.length));
    const pl = CURRENCY_PLACES[cur] ?? 2;
    stats = { min: toFixed(mn, pl), max: toFixed(mx, pl), average: toFixed(avg, pl), count: vals.length, currency: cur };
  }
  return { points: pts, gaps, stats };
}

// ---------------- valuation (spec §10) ----------------
export type UsedCondition = 'poor' | 'fair' | 'good' | 'like_new';
const COND_ADJ: Record<UsedCondition, string> = { poor: '0.72', fair: '0.86', good: '1.00', like_new: '1.12' };
export interface ValuationInput { variantId: string; condition: UsedCondition; ageMonths: number; hasAccessories: boolean; hasBox: boolean; batteryHealth?: number | null; defects: string[] }
export interface Valuation {
  status: 'ok' | 'weak_evidence' | 'withheld'; low: string | null; typical: string | null; high: string | null; suggested: string | null;
  currency: string; confidence: 'high' | 'medium' | 'low' | 'none'; sampleSize: number; kinds: { completed_sale: number; active_asking: number };
  comparables: (UsedListing & { adjustedPrice: string })[]; adjustments: string[]; dataDate: string | null; note: string;
}
const r50 = (x: Dec) => toFixed(mul(quantize(div(x, dec(50)), 0), dec(50)), 2);
export function valuate(inp: ValuationInput, listings: UsedListing[], currency = 'INR'): Valuation {
  const comps = listings.filter(l => l.variantId === inp.variantId && l.currency === currency);
  const kinds = { completed_sale: comps.filter(c => c.kind === 'completed_sale').length, active_asking: comps.filter(c => c.kind === 'active_asking').length };
  if (comps.length < 2) return { status: 'withheld', low: null, typical: null, high: null, suggested: null, currency, confidence: 'none', sampleSize: comps.length, kinds, comparables: [], adjustments: [], dataDate: null, note: 'Not enough comparable listings for this exact variant. Estimate withheld.' };
  const adj = ['Active asking prices discounted 6% toward completed-sale level', `Comparables adjusted to “${inp.condition.replace('_', ' ')}” condition and ${inp.ageMonths} months age`];
  const norm = comps.map(c => {
    let p = dec(c.price);
    if (c.kind === 'active_asking') p = mul(p, dec('0.94'));
    p = mul(div(p, dec(COND_ADJ[c.condition])), dec(COND_ADJ[inp.condition]));
    p = mul(p, sub(dec(1), mul(dec('0.008'), dec(inp.ageMonths - c.ageMonths))));
    return { p, c };
  });
  let factor = dec(1);
  if (!inp.hasAccessories) { factor = sub(factor, dec('0.04')); adj.push('−4% missing original accessories'); }
  if (!inp.hasBox) { factor = sub(factor, dec('0.02')); adj.push('−2% no original box'); }
  if (inp.batteryHealth != null && inp.batteryHealth < 80) { factor = sub(factor, dec('0.08')); adj.push('−8% battery health below 80%'); }
  if (inp.defects.length) { factor = sub(factor, mul(dec('0.05'), dec(inp.defects.length))); adj.push(`−${5 * inp.defects.length}% for reported defects`); }
  const vals = norm.map(n => mul(n.p, factor)).sort(cmp);
  const mid = vals.length >> 1;
  const typ = vals.length % 2 ? vals[mid] : div(add(vals[mid - 1], vals[mid]), dec(2));
  const weak = comps.length < 4 || kinds.completed_sale === 0;
  const spread = dec(weak ? '0.18' : '0.10');
  const best = [...norm].sort((a, b) => (Number(a.c.condition !== inp.condition) - Number(b.c.condition !== inp.condition)) || Math.abs(a.c.ageMonths - inp.ageMonths) - Math.abs(b.c.ageMonths - inp.ageMonths)).slice(0, 3);
  return {
    status: weak ? 'weak_evidence' : 'ok', low: r50(mul(typ, sub(dec(1), spread))), typical: r50(typ), high: r50(mul(typ, add(dec(1), spread))),
    suggested: r50(mul(typ, dec('1.05'))), currency, confidence: weak ? 'low' : comps.length >= 8 && kinds.completed_sale >= 3 ? 'high' : 'medium',
    sampleSize: comps.length, kinds, comparables: best.map(b => ({ ...b.c, adjustedPrice: r50(b.p) })), adjustments: adj,
    dataDate: comps.map(c => c.observedAt).sort().at(-1) ?? null,
    note: (weak ? 'Small or asking-only sample: range widened.' : 'Range from comparable listings of the exact variant.') + ' Estimated resale range, not a guaranteed sale price.',
  };
}

// ---------------- search (spec §6) ----------------
const SYN: Record<string, string> = { phone: 'smartphone', mobile: 'smartphone', gpu: 'graphics', earphones: 'earbuds', notebook: 'laptop' };
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const compact = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
export function within1(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length === b.length) {
    const d: number[] = [];
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d.push(i);
    return d.length === 1 || (d.length === 2 && d[1] === d[0] + 1 && a[d[0]] === b[d[1]] && a[d[1]] === b[d[0]]);
  }
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  for (let i = 0; i < l.length; i++) if (l.slice(0, i) + l.slice(i + 1) === s) return true;
  return false;
}
export interface SearchHit { product: Product; score: number; variantId: string | null; matchKind: string }
export function searchProducts(q: string, products: Product[], catName: (id: string) => string): SearchHit[] {
  const qc = compact(q);
  if (!qc) return [];
  const out: SearchHit[] = [];
  for (const p of products) {
    const v = p.variants.find(v => qc === compact(v.sku) || qc === compact(v.mpn ?? ''));
    if (v) { out.push({ product: p, score: 1000, variantId: v.id, matchKind: 'Exact SKU/MPN' }); continue; }
    if (qc === compact(p.modelNumber)) { out.push({ product: p, score: 900, variantId: null, matchKind: 'Exact model number' }); continue; }
    if (p.aliases.map(norm).includes(norm(q)) || norm(q) === norm(p.name)) { out.push({ product: p, score: 800, variantId: null, matchKind: 'Name/alias' }); continue; }
    const name = norm(`${p.brand} ${p.name}`).split(' ');
    const alias = p.aliases.map(norm);
    const cat = norm(catName(p.categoryId)).split(' ');
    const attrs = p.variants.flatMap(v => Object.values(v.attributes).map(norm));
    let s = 0;
    for (const raw of norm(q).split(' ')) {
      const t = SYN[raw] ?? raw;
      if (name.includes(t)) s += 100;
      else if (alias.some(a => a.split(' ').includes(t))) s += 80;
      else if (t.length >= 4 && name.some(h => within1(t, h))) s += 60;
      else if (cat.includes(t) || (t.length >= 5 && cat.some(h => within1(t, h)))) s += 25;
      else if (attrs.some(a => a.split(' ').includes(t))) s += 20;
      else s -= 30;
    }
    if (s > 0) out.push({ product: p, score: s, variantId: null, matchKind: 'Keyword match' });
  }
  return out.sort((a, b) => b.score - a.score);
}

// ---------------- URL safety (client pre-check; server re-validates with DNS) ----------------
export function checkUrl(input: string): { ok: true; url: string; host: string } | { ok: false; reason: string } {
  const s = input.trim();
  if (!s) return { ok: false, reason: 'Enter a product URL.' };
  if (s.length > 2048 || /[\s\u0000]/.test(s)) return { ok: false, reason: 'URL is too long or contains spaces.' };
  let u: URL;
  try { u = new URL(s); } catch { return { ok: false, reason: 'That does not look like a valid URL.' }; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return { ok: false, reason: 'Only http and https links are allowed.' };
  if (u.username || u.password) return { ok: false, reason: 'Links containing usernames or passwords are not allowed.' };
  if (u.port && u.port !== '80' && u.port !== '443') return { ok: false, reason: 'Non-standard ports are not allowed.' };
  const h = u.hostname.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '');
  if (!h || h === 'localhost' || /\.(localhost|local|internal)$/.test(h) || h.startsWith('metadata')) return { ok: false, reason: 'This host is not allowed.' };
  if (/^[\d.]+$/.test(h) || h.includes(':') || h.startsWith('0x')) return { ok: false, reason: 'IP-address links are not allowed. Use the retailer’s product link.' };
  return { ok: true, url: `${u.origin}${u.pathname}`, host: h };
}
