// Client for the PRICEX FastAPI backend (services/api). Used when EXPO_PUBLIC_API_URL is set.
// The backend owns business logic; this file only maps transport shapes.
import type { Condition, Product } from '../engine/types';
import type { Flag, RankedOffer, SortKey } from '../engine/core';
import { ApiError, BrowseFilters, PricexApi } from './api';

type Envelope<T> = { data: T; meta: Record<string, unknown> };

export class HttpApi implements PricexApi {
  readonly mode = 'http' as const;
  constructor(private base: string, private token: () => Promise<string | null>) {}

  private async req<T>(path: string, init: RequestInit = {}, timeoutMs = 10000): Promise<Envelope<T>> {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    const tok = await this.token();
    try {
      const res = await fetch(this.base + path, {
        ...init, signal: ctrl.signal,
        headers: { Accept: 'application/json', ...(init.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}), ...(tok ? { Authorization: `Bearer ${tok}` } : {}), ...(init.headers ?? {}) },
      });
      if (res.status === 204) return { data: undefined as T, meta: {} };
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new ApiError(body?.error?.code ?? 'http_' + res.status, body?.error?.message ?? 'Request failed.', body?.error?.requestId);
      return body as Envelope<T>;
    } catch (e) {
      if (e instanceof ApiError) throw e;
      throw new ApiError('network', 'Could not reach PRICEX servers. Check your connection and retry.');
    } finally { clearTimeout(t); }
  }

  async meta() {
    const { data, meta } = await this.req<any>('/v1/meta');
    const fx = (await this.req<any>('/v1/fx/latest')).data;
    return {
      isDemo: Boolean(meta.isDemo), asOf: String(meta.dataAsOf), countries: data.countries, currencies: data.currencies.map((c: any) => c.code),
      fx, categories: [], retailers: data.retailers, sellers: [],
      providers: data.providers.map((p: any) => ({ category: p.category, label: p.category.replace(/_/g, ' '), status: String(p.status).split(' ')[0] })),
    };
  }
  async search(q: string) {
    const { data } = await this.req<any[]>(`/v1/products/search?q=${encodeURIComponent(q)}`);
    return data.map(d => ({ product: d.product, score: d.score, variantId: d.variantId, matchKind: d.matchKind }));
  }
  async browse(f: BrowseFilters, display: string) {
    const qs = new URLSearchParams({ q: f.q ?? '', ...(f.categoryId ? { category: f.categoryId } : {}) });
    const { data, meta } = await this.req<any[]>(`/v1/products/search?${qs}`);
    return { items: data.map(d => ({ product: d.product as Product, fromPrice: null, fromCurrency: display, offerCount: 0, countries: [], matchKind: d.matchKind, variantId: d.variantId })), total: Number(meta.total ?? data.length) };
  }
  async product(id: string) { return (await this.req<Product>(`/v1/products/${encodeURIComponent(id)}`)).data; }
  async offers(productId: string, variantId: string, display: string, destination: string, sort: SortKey) {
    const { data, meta } = await this.req<Record<Condition, any[]>>(`/v1/products/${encodeURIComponent(productId)}/offers?display_currency=${display}&destination=${destination}&sort=${sort}`);
    const fx = meta.fx as any;
    const map = (x: any): RankedOffer => ({
      offer: x.offer, flags: x.flags as Flag[], eligible: x.eligible, rank: x.rank, label: x.label, reason: x.reason,
      conversion: { sourceAmount: x.offer.listedPrice, sourceCurrency: x.offer.currency, amount: x.converted, currency: display, provider: fx.provider, rateObservedAt: fx.observedAt, isEstimate: !fx.isLive, isStale: false },
      landed: x.landedCost ? { status: 'estimated', total: x.landedCost, currency: display, components: [], assumptions: [], missing: [] } : null,
    });
    const groups = { new: [], refurbished: [], used: [] } as Record<Condition, RankedOffer[]>;
    for (const k of Object.keys(groups) as Condition[]) groups[k] = (data[k] ?? []).filter((x: any) => x.offer.variantId === variantId).map(map);
    return { groups, coveredCountries: (meta.coveredCountries as string[]) ?? [], unsupportedNote: null };
  }
  async landedCost(offerId: string, destination: string, display: string) {
    const { data } = await this.req<any>('/v1/landed-cost', { method: 'POST', body: JSON.stringify({ offer_id: offerId, destination, display_currency: display }) });
    return { status: data.status, total: data.total, currency: data.currency, components: data.components, assumptions: data.assumptions, missing: data.missing, ruleSource: data.rule_source, ruleDate: data.rule_date };
  }
  async historyRetailers() { return (await this.meta()).retailers; }
  async history(variantId: string, retailerId: string, period: any) {
    const { data } = await this.req<any>(`/v1/variants/${encodeURIComponent(variantId)}/history?retailer_id=${retailerId}&period=${period}`);
    return { available: data.available, series: data.points?.length ? { points: data.points, gaps: data.gaps, stats: data.stats } : null, scope: 'retailer-specific' as const };
  }
  async analysis(productId: string, display: string) { return (await this.req<any>(`/v1/products/${encodeURIComponent(productId)}/analysis?display_currency=${display}`)).data; }
  async valuation(i: any) {
    const { data } = await this.req<any>('/v1/valuation', { method: 'POST', body: JSON.stringify({ variant_id: i.variantId, condition: i.condition, age_months: i.ageMonths, has_accessories: i.hasAccessories, has_box: i.hasBox, battery_health: i.batteryHealth ?? null, defects: i.defects }) });
    return { status: data.status, low: data.low, typical: data.typical, high: data.high, suggested: data.suggested_listing, currency: data.currency, confidence: data.confidence, sampleSize: data.sample_size, kinds: data.evidence_kinds, comparables: data.comparables, adjustments: data.adjustments, dataDate: data.data_date, note: data.note };
  }
  async scanUrl(url: string) {
    try { return (await this.req<any>('/v1/scan/url', { method: 'POST', body: JSON.stringify({ url }) })).data; }
    catch (e) { if (e instanceof ApiError && e.code === 'unsafe_url') return { status: 'invalid', message: e.message }; throw e; }
  }
  async scanImage(file: { uri: string; mimeType?: string | null }) {
    const fd = new FormData();
    fd.append('file', { uri: file.uri, name: 'scan', type: file.mimeType ?? 'image/jpeg' } as unknown as Blob);
    try { return (await this.req<any>('/v1/scan/image', { method: 'POST', body: fd }, 20000)).data; }
    catch (e) { if (e instanceof ApiError && e.code === 'invalid_image') return { status: 'invalid', message: e.message, candidates: [] }; throw e; }
  }
  async companies() { return (await this.req<any[]>('/v1/markets/companies')).data; }
  async redirect(offerId: string) { return (await this.req<any>('/v1/redirect', { method: 'POST', body: JSON.stringify({ offer_id: offerId }) })).data; }
  async latestPrice() { return null; }
  async observationsCount() { return 0; }
}
