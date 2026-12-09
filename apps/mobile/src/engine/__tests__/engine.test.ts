// Run: npm test  (node:test via tsx). Mirrors services/api/tests/test_domain.py for parity.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { availablePeriods, checkUrl, landedCost, offerFlags, rankGroup, RankedOffer, searchProducts, series, valuate, within1 } from '../core';
import { dec, quantize, toFixed } from '../decimal';
import { convert } from '../fx';
import type { Catalog, FxRates, Offer } from '../types';

const catalog: Catalog = JSON.parse(readFileSync(new URL('../../../../../packages/shared/demo/demo-catalog.json', import.meta.url), 'utf8'));
const NOW = new Date('2026-12-08T12:00:00Z');
const FX: FxRates = { base: 'USD', provider: 'test', rateType: 'mid', observedAt: '2026-12-08T11:00:00Z', rates: { INR: '84.62', EUR: '0.9241', GBP: '0.7893', JPY: '151.37' } };

test('decimal half-even rounding and exact formatting', () => {
  assert.equal(toFixed(quantize(dec('2.345'), 2), 2), '2.34');
  assert.equal(toFixed(quantize(dec('2.355'), 2), 2), '2.36');
  assert.equal(toFixed(dec('0.1'), 2), '0.10');
  assert.throws(() => dec(0.1));
});

test('conversion preserves source, matches backend value, flags estimate', () => {
  const c = convert('699.99', 'USD', 'INR', FX, false, NOW);
  assert.equal(c.amount, '59233.15'); // same as Python test
  assert.equal(c.sourceAmount, '699.99');
  assert.ok(c.isEstimate);
  assert.equal(convert('1', 'USD', 'KRW', FX, false, NOW).amount, null);
  assert.ok(convert('1', 'USD', 'INR', FX, false, new Date('2026-12-12T00:00:00Z')).isStale);
  assert.equal(convert('5', 'USD', 'USD', FX, true, NOW).isEstimate, false);
});

const offer = (id: string, price: string, extra: Partial<Offer> = {}): Offer => ({
  id, variantId: 'v', productId: 'p', retailerId: 'r', sellerId: null, country: 'US', currency: 'USD', listedPrice: price, originalPrice: null,
  condition: 'new', availability: 'in_stock', lastCheckedAt: '2026-12-08T10:00:00Z', shipping: { amount: '0.00', currency: 'USD', destination: 'US', assumption: '' },
  shipsInternational: false, intlShipping: null, warranty: null, returns: null, matchConfidence: 0.99, matchNote: null, sourceUrl: 'https://x.example/p', provider: 'demo', ingestedAt: '', ...extra,
});
const ranked = (os: Offer[], trust: string | null = null) => rankGroup(os.map<RankedOffer>(o => ({ offer: o, conversion: convert(o.listedPrice, o.currency, 'USD', FX, false, NOW), landed: null, flags: offerFlags(o, trust, NOW), eligible: true, rank: null, label: null, reason: null })), 'converted_price', 'new');

test('ranking excludes stale/uncertain/unavailable and explains', () => {
  const r = ranked([offer('a', '10', { lastCheckedAt: '2026-11-01T00:00:00Z' }), offer('b', '11', { matchConfidence: 0.6 }), offer('c', '12', { availability: 'out_of_stock' }), offer('d', '20')]);
  assert.deepEqual(r.filter(x => x.eligible).map(x => x.offer.id), ['d']);
  assert.equal(r[0].label, 'best_value');
  assert.ok(r.filter(x => !x.eligible).every(x => x.reason?.startsWith('Excluded')));
});

test('no "best" label when shipping unknown; flagged seller excluded', () => {
  const r = ranked([offer('a', '10', { shipping: { amount: null, currency: 'USD', destination: 'US', assumption: '' } }), offer('b', '20')]);
  assert.equal(r[0].label, 'lowest_listed');
  assert.equal(ranked([offer('a', '5')], 'flagged')[0].eligible, false);
});

test('landed cost matches backend and refuses unknowns', () => {
  const o = offer('x', '100.00', { shipsInternational: true, intlShipping: { amount: '35.00', currency: 'USD' } });
  const rule = { destination: 'IN', categoryId: 'c', dutyRate: '0.20', taxName: 'IGST', taxRate: '0.18', handlingFee: '250.00', feeCurrency: 'INR', source: 't', effectiveDate: '2026-04-01' };
  const lc = landedCost(o, 'IN', 'INR', rule, FX, false, NOW);
  // item 8462.00 + ship 2961.70 + duty 2284.74 + tax 2467.52 + 250
  assert.equal(lc.status, 'estimated');
  assert.equal(lc.total, '16425.96');
  assert.equal(landedCost(o, 'IN', 'INR', null, FX, false, NOW).status, 'cannot_estimate');
});

test('history: periods only with real data; gaps reported', () => {
  const obs = catalog.priceHistory.filter(h => h.variantId === 'va_as12_128_blk' && h.retailerId === 'rt_demo_in');
  const av = availablePeriods(obs, NOW);
  assert.ok(av['24h'] && av['90d'] && !av['1y']);
  const s = series(obs, '90d', NOW);
  assert.ok(s.gaps.length >= 1 && s.stats);
});

test('valuation range, weak evidence and withheld', () => {
  const v = valuate({ variantId: 'va_as12_128_blk', condition: 'good', ageMonths: 6, hasAccessories: true, hasBox: true, defects: [] }, catalog.usedListings);
  assert.equal(v.status, 'ok');
  assert.ok(Number(v.low) < Number(v.typical) && Number(v.typical) < Number(v.high));
  assert.equal(valuate({ variantId: 'va_la14_32_1tb', condition: 'good', ageMonths: 3, hasAccessories: true, hasBox: true, defects: [] }, catalog.usedListings).status, 'weak_evidence');
  assert.equal(valuate({ variantId: 'none', condition: 'good', ageMonths: 3, hasAccessories: true, hasBox: true, defects: [] }, []).status, 'withheld');
});

test('search: exact SKU first, typo tolerance, no results', () => {
  const cat = (id: string) => catalog.categories.find(c => c.id === id)?.name ?? '';
  const r = searchProducts('NW-AS12-256-BLK', catalog.products, cat);
  assert.equal(r[0].variantId, 'va_as12_256_blk');
  assert.equal(searchProducts('auroar', catalog.products, cat)[0].product.id, 'pr_aurora_s12');
  assert.equal(searchProducts('zzzz qqqq', catalog.products, cat).length, 0);
  assert.ok(within1('aurora', 'auroar') && !within1('aurora', 'arouar'));
});

test('client URL pre-check blocks dangerous links', () => {
  for (const u of ['javascript:alert(1)', 'file:///etc/passwd', 'http://127.0.0.1/', 'http://localhost/', 'https://a:b@shop.example/', 'http://[::1]/', 'http://169.254.169.254/', 'https://shop.example:8443/'])
    assert.equal(checkUrl(u).ok, false, u);
  assert.equal(checkUrl('https://demo-mart-in.example/p/x?y=1').ok, true);
});
