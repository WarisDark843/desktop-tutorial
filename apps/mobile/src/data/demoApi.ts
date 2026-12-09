// Offline DEMO engine: fictional sample data, clearly labelled in the UI, never mixed with live data.
import catalogJson from '../../../../packages/shared/demo/demo-catalog.json';
import { cmp, dec, mul } from '../engine/decimal';
import { convert, SUPPORTED_CURRENCIES } from '../engine/fx';
import {
  availablePeriods, checkUrl, landedCost, offerFlags, rankGroup, RankedOffer, searchProducts, series, SortKey, valuate,
} from '../engine/core';
import type { Catalog, Condition } from '../engine/types';
import { ApiError, BrowseFilters, BrowseItem, PricexApi } from './api';

const catalog = catalogJson as unknown as Catalog;
if (!catalog.isDemo) throw new Error('Demo engine refuses a dataset that is not flagged isDemo');

// Demo data is frozen at its as-of time so freshness/staleness labels stay meaningful.
const NOW = () => new Date(catalog.asOf);
const delay = <T,>(v: T, ms = 180) => new Promise<T>(r => setTimeout(() => r(v), ms));
const catName = (id: string) => catalog.categories.find(c => c.id === id)?.name ?? '';

export class DemoApi implements PricexApi {
  readonly mode = 'demo' as const;

  async meta() {
    return delay({
      isDemo: true, asOf: catalog.asOf, countries: catalog.countries, currencies: SUPPORTED_CURRENCIES,
      fx: { ...catalog.fxRates, isLive: false }, categories: catalog.categories, retailers: catalog.retailers, sellers: catalog.sellers,
      providers: [
        { category: 'catalog_offers', label: 'Products & offers', status: 'DEMO' as const },
        { category: 'fx', label: 'Exchange rates', status: 'DEMO' as const },
        { category: 'used_market', label: 'Used marketplace', status: 'DEMO' as const },
        { category: 'market_data', label: 'Stock quotes', status: 'PENDING' as const },
        { category: 'news', label: 'News', status: 'PENDING' as const },
        { category: 'vision', label: 'Image recognition', status: 'PENDING' as const },
        { category: 'llm', label: 'AI analysis (LLM)', status: 'PENDING' as const },
      ],
    }, 120);
  }

  async browse(f: BrowseFilters, display: string) {
    let hits = f.q?.trim()
      ? searchProducts(f.q, catalog.products, catName).map(h => ({ p: h.product, kind: h.matchKind, vid: h.variantId }))
      : catalog.products.map(p => ({ p, kind: undefined as string | undefined, vid: null as string | null }));
    if (f.categoryId) hits = hits.filter(h => h.p.categoryId === f.categoryId);
    if (f.attribute) hits = hits.filter(h => h.p.variants.some(v => Object.values(v.attributes).includes(f.attribute!)));
    const items: BrowseItem[] = [];
    for (const h of hits) {
      let offers = catalog.offers.filter(o => o.productId === h.p.id);
      if (f.country) offers = offers.filter(o => o.country === f.country);
      if (f.retailerId) offers = offers.filter(o => o.retailerId === f.retailerId);
      if (f.condition && f.condition !== 'any') offers = offers.filter(o => o.condition === f.condition);
      if (f.availability === 'in_stock') offers = offers.filter(o => o.availability === 'in_stock');
      const conv = offers
        .filter(o => !offerFlags(o, this.trust(o.sellerId), NOW()).some(x => x === 'stale' || x === 'uncertain_match' || x === 'suspicious_seller'))
        .map(o => convert(o.listedPrice, o.currency, display, catalog.fxRates, false, NOW()).amount)
        .filter((a): a is string => a != null)
        .sort((a, b) => cmp(dec(a), dec(b)));
      const from = conv[0] ?? null;
      if ((f.minPrice || f.maxPrice) && !from) continue;
      if (f.minPrice && from && cmp(dec(from), dec(f.minPrice)) < 0) continue;
      if (f.maxPrice && from && cmp(dec(from), dec(f.maxPrice)) > 0) continue;
      if ((f.country || f.retailerId || (f.condition && f.condition !== 'any') || f.availability === 'in_stock') && !offers.length) continue;
      items.push({ product: h.p, fromPrice: from, fromCurrency: display, offerCount: offers.length, countries: [...new Set(offers.map(o => o.country))], matchKind: h.kind, variantId: h.vid });
    }
    if (f.sort === 'price_asc' || f.sort === 'price_desc') {
      items.sort((a, b) => (a.fromPrice == null ? 1 : b.fromPrice == null ? -1 : cmp(dec(a.fromPrice), dec(b.fromPrice)) * (f.sort === 'price_desc' ? -1 : 1)));
    } else if (f.sort === 'name') items.sort((a, b) => a.product.name.localeCompare(b.product.name));
    return delay({ items, total: items.length });
  }

  async search(q: string) { return delay(searchProducts(q, catalog.products, catName)); }
  async product(id: string) { return delay(catalog.products.find(p => p.id === id) ?? null, 80); }

  private trust(sellerId: string | null) {
    return sellerId ? catalog.sellers.find(s => s.id === sellerId)?.trust ?? 'unknown' : 'verified';
  }

  async offers(productId: string, variantId: string, display: string, destination: string, sort: SortKey) {
    const p = catalog.products.find(x => x.id === productId);
    if (!p) throw new ApiError('not_found', 'Product not found.');
    const groups: Record<Condition, RankedOffer[]> = { new: [], refurbished: [], used: [] };
    for (const o of catalog.offers.filter(o => o.variantId === variantId)) {
      const flags = offerFlags(o, this.trust(o.sellerId), NOW());
      const conversion = convert(o.listedPrice, o.currency, display, catalog.fxRates, false, NOW());
      if (conversion.amount == null) flags.push('no_rate');
      let landed = null;
      if (o.country !== destination && !o.shipsInternational) flags.push('does_not_ship_to_destination');
      else landed = landedCost(o, destination, display, catalog.dutyRules.find(r => r.destination === destination && r.categoryId === p.categoryId) ?? null, catalog.fxRates, false, NOW());
      groups[o.condition].push({ offer: o, conversion, landed, flags, eligible: true, rank: null, label: null, reason: null });
    }
    for (const c of Object.keys(groups) as Condition[]) groups[c] = rankGroup(groups[c], sort, c);
    const covered = [...new Set(catalog.offers.filter(o => o.productId === productId).map(o => o.country))].sort();
    const unsupported = catalog.countries.filter(c => !c.supported).map(c => c.name);
    return delay({ groups, coveredCountries: covered, unsupportedNote: unsupported.length ? `No data sources yet for: ${unsupported.join(', ')}.` : null });
  }

  async landedCost(offerId: string, destination: string, display: string) {
    const o = catalog.offers.find(x => x.id === offerId);
    if (!o) throw new ApiError('not_found', 'Offer not found.');
    const p = catalog.products.find(x => x.id === o.productId)!;
    return delay(landedCost(o, destination, display, catalog.dutyRules.find(r => r.destination === destination && r.categoryId === p.categoryId) ?? null, catalog.fxRates, false, NOW()));
  }

  async historyRetailers(variantId: string) {
    const ids = new Set(catalog.priceHistory.filter(h => h.variantId === variantId).map(h => h.retailerId));
    return delay(catalog.retailers.filter(r => ids.has(r.id)), 60);
  }

  async history(variantId: string, retailerId: string, period: Parameters<PricexApi['history']>[2]) {
    const obs = catalog.priceHistory.filter(h => h.variantId === variantId && h.retailerId === retailerId);
    const available = availablePeriods(obs, NOW());
    return delay({ available, series: available[period] ? series(obs, period, NOW()) : null, scope: 'retailer-specific' as const });
  }

  async analysis(productId: string, display: string) {
    const p = catalog.products.find(x => x.id === productId)!;
    const facts: { text: string; citations: string[]; kind: string }[] = [];
    const interp: string[] = []; const warnings: string[] = [];
    let guidance: 'buy_now_reasonable' | 'consider_waiting' | 'compare' = 'compare'; let confidence = 'low';
    const v = p.variants[0];
    const r = await this.offers(productId, v.id, display, catalog.countries[0].code, 'converted_price');
    const el = r.groups.new.filter(x => x.eligible);
    if (el.length) {
      const lo = el[0], hi = el[el.length - 1];
      const spread = (Number(hi.conversion.amount) / Number(lo.conversion.amount) - 1) * 100;
      facts.push({ text: `${el.length} eligible new offers for ${Object.values(v.attributes).join(' / ')}; converted prices range ${lo.conversion.amount} to ${hi.conversion.amount} ${display} (spread ${spread.toFixed(1)}%).`, citations: [lo.offer.id, hi.offer.id], kind: 'calculated' });
      facts.push({ text: `Eligible offers observed in: ${[...new Set(el.map(e => e.offer.country))].join(', ')}.`, citations: el.map(e => e.offer.id), kind: 'provider_reported' });
      const obs = catalog.priceHistory.filter(h => h.variantId === v.id && h.retailerId === lo.offer.retailerId);
      if (availablePeriods(obs, NOW())['90d']) {
        const s = series(obs, '90d', NOW()).stats!;
        const minC = convert(s.min, s.currency, display, catalog.fxRates, false, NOW()).amount!;
        facts.push({ text: `At ${catalog.retailers.find(x => x.id === lo.offer.retailerId)?.name}, the lowest stored price in 90 days was ${s.min} ${s.currency} (≈ ${minC} ${display}), from ${s.count} observations.`, citations: ['price_history:' + lo.offer.retailerId], kind: 'calculated' });
        if (cmp(dec(lo.conversion.amount!), mul(dec(minC), dec('1.03'))) <= 0) {
          guidance = 'buy_now_reasonable'; confidence = 'medium';
          interp.push('The current lowest eligible price is within 3% of the lowest stored observation for that retailer.');
        } else {
          guidance = 'consider_waiting';
          interp.push('The current lowest price is above the stored 90-day low, so prices have been lower recently.');
        }
      } else warnings.push('Not enough stored history to describe a trend.');
    } else warnings.push('No eligible new offers: cannot compare prices.');
    const ex = r.groups.new.filter(x => !x.eligible);
    if (ex.length) facts.push({ text: `${ex.length} new offers excluded (stale, uncertain variant match, unavailable or flagged seller).`, citations: ex.map(e => e.offer.id), kind: 'calculated' });
    if (p.releaseDate) facts.push({ text: `Release date on record: ${p.releaseDate} (generation ${p.generation}). No successor on record.`, citations: ['catalog:' + p.id], kind: 'provider_reported' });
    interp.push('Future prices cannot be predicted; this is not a guarantee.');
    warnings.push('Market demand indicators and news are not available (providers pending).');
    return delay({
      engine: 'rule_based_v1', llmProvider: null, dataVersion: catalog.asOf, generatedAt: catalog.asOf, facts, interpretation: interp, guidance, confidence,
      assumptions: [`Prices converted to ${display} with DEMO rates`, 'Only eligible new-condition offers considered', `Variant analysed: ${v.sku}`],
      warnings, risks: ['Retailer price and stock can change after the last check'],
    });
  }

  async valuation(input: Parameters<PricexApi['valuation']>[0]) { return delay(valuate(input, catalog.usedListings)); }

  async scanUrl(url: string) {
    const c = checkUrl(url);
    if (!c.ok) return delay({ status: 'invalid' as const, message: c.reason });
    const r = catalog.retailers.find(r => c.host === r.domain || c.host.endsWith('.' + r.domain));
    if (!r) return delay({ status: 'unsupported_retailer' as const, host: c.host, message: 'This retailer is not supported yet. PRICEX reads product data only through permitted APIs, so unsupported sites are not scraped.' });
    const o = catalog.offers.find(o => o.sourceUrl === c.url);
    if (!o) return delay({ status: 'not_found' as const, host: c.host, message: 'No product matched this link.' });
    return delay({ status: 'matched' as const, productId: o.productId, variantId: o.variantId, offerId: o.id, confidence: o.matchConfidence, method: 'Known retailer URL pattern (no page fetch)' });
  }

  async scanImage(file: Parameters<PricexApi['scanImage']>[0]) {
    const okMime = !file.mimeType || ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimeType);
    if (!okMime) return delay({ status: 'invalid' as const, message: 'Only JPEG, PNG or WebP images are accepted.', candidates: [] });
    if (file.fileSize && file.fileSize > 8 * 1024 * 1024) return delay({ status: 'invalid' as const, message: 'Image is larger than 8 MB.', candidates: [] });
    if (file.width < 64 || file.height < 64) return delay({ status: 'invalid' as const, message: 'Image is too small (minimum 64×64 px).', candidates: [] });
    return delay({ status: 'provider_pending' as const, message: 'Image recognition is not connected yet (vision provider pending owner approval). Your image was checked on this device and not uploaded or stored.', candidates: [] }, 400);
  }

  async companies(categoryIds?: string[]) {
    const cs = catalog.companies.filter(c => !categoryIds?.length || c.categories.some(x => categoryIds.includes(x)));
    return delay(cs.map(c => ({ ...c, quote: null, quoteStatus: 'Provider pending' })));
  }

  async redirect(offerId: string) {
    const o = catalog.offers.find(x => x.id === offerId);
    if (!o) throw new ApiError('not_found', 'Offer not found.');
    const c = checkUrl(o.sourceUrl);
    const r = catalog.retailers.find(r => r.id === o.retailerId)!;
    if (!c.ok || !(c.host === r.domain || c.host.endsWith('.' + r.domain))) throw new ApiError('unsafe_redirect', 'This link failed the safety check and was blocked.');
    const stale = offerFlags(o, null, NOW()).includes('stale');
    return delay({
      url: o.sourceUrl, clickId: Math.random().toString(36).slice(2), affiliate: false,
      warnings: ['Retailer price, stock, shipping and checkout terms may change.', ...(stale ? ['This offer was last checked more than 3 days ago.'] : []), 'This is a DEMO link to a reserved .example domain; it will not open a real shop.'],
    });
  }

  async latestPrice(variantId: string, display: string) {
    const best = catalog.offers.filter(o => o.variantId === variantId && o.condition === 'new' && o.availability === 'in_stock')
      .map(o => ({ offer: o, converted: convert(o.listedPrice, o.currency, display, catalog.fxRates, false, NOW()).amount }))
      .filter((x): x is { offer: typeof x.offer; converted: string } => x.converted != null)
      .sort((a, b) => cmp(dec(a.converted), dec(b.converted)))[0];
    return delay(best ?? null, 40);
  }

  async observationsCount() { return catalog.priceHistory.length; }
}
