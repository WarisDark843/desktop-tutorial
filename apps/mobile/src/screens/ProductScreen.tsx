import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Icon } from '../components/Icon';
import { OfferCard, ProvenanceLegend } from '../components/OfferCard';
import { PriceChart } from '../components/PriceChart';
import { Badge, Button, Card, Chip, DemoBanner, Field, Gap, IconButton, Picker, Row, SectionHeader, Segmented, Sheet, StateView, T, Screen } from '../components/ui';
import type { Analysis, HistoryResult, OffersResult } from '../data/api';
import type { Period, SortKey } from '../engine/core';
import type { Condition, Product, Retailer } from '../engine/types';
import { t } from '../i18n';
import { date, dateTime, money } from '../i18n/format';
import { useApp } from '../state/AppState';
import { colors, space } from '../theme/tokens';
import { BackHeader, useGate } from './shared';

const PERIODS: Period[] = ['24h', '7d', '30d', '90d', '1y', 'all'];

export default function ProductScreen({ navigation, route }: any) {
  const { api, meta, prefs, toggleWatch, isWatched, saveComparison, addRecent } = useApp();
  const gate = useGate(navigation);
  const [p, setP] = useState<Product | null | undefined>(undefined);
  const [variantId, setVariantId] = useState<string | undefined>(route.params?.variantId);
  const [display, setDisplay] = useState(prefs.currency);
  const [dest, setDest] = useState(prefs.destination);
  const [sort, setSort] = useState<SortKey>(route.params?.sort ?? 'converted_price');
  const [cond, setCond] = useState<Condition>('new');
  const [offers, setOffers] = useState<OffersResult | null>(null);
  const [offErr, setOffErr] = useState<string | null>(null);
  const [picker, setPicker] = useState<null | 'currency' | 'dest'>(null);
  const [toast, setToast] = useState<string | null>(null);
  const now = new Date(meta?.asOf ?? Date.now());
  const demo = !!meta?.isDemo;

  useEffect(() => {
    api.product(route.params.id).then(x => {
      setP(x);
      if (x) { addRecent(x.id); setVariantId(v => v ?? x.variants[0].id); }
    }).catch(() => setP(null));
  }, [api, route.params.id]);

  const loadOffers = useCallback(() => {
    if (!p || !variantId) return;
    setOffers(null); setOffErr(null);
    api.offers(p.id, variantId, display, dest, sort).then(setOffers).catch(e => setOffErr(e?.message ?? t('state.error')));
  }, [api, p, variantId, display, dest, sort]);
  useEffect(loadOffers, [loadOffers]);
  useEffect(() => { if (toast) { const h = setTimeout(() => setToast(null), 2500); return () => clearTimeout(h); } }, [toast]);

  if (p === undefined) return <Screen><BackHeader navigation={navigation} title="" /><StateView kind="loading" /></Screen>;
  if (p === null) return <Screen><BackHeader navigation={navigation} title="" /><StateView kind="error" title={t('product.notFound')} actionLabel={t('common.back')} onAction={() => navigation.goBack()} /></Screen>;
  const v = p.variants.find(x => x.id === variantId) ?? p.variants[0];
  const watched = isWatched(v.id);
  const group = offers?.groups[cond] ?? [];
  const retailers = Object.fromEntries((meta?.retailers ?? []).map(r => [r.id, r]));
  const sellers = Object.fromEntries((meta?.sellers ?? []).map(s => [s.id, s]));
  const topNew = offers?.groups.new.find(o => o.eligible);
  const excluded = group.filter(o => !o.eligible).length;

  return (
    <Screen>
      <BackHeader navigation={navigation} title={p.name} right={
        <IconButton icon={watched ? 'heartFill' : 'heart'} active={watched} label={watched ? t('product.unwatch') : t('product.watch')}
          onPress={() => gate(t('feature.watchlist'), () => {
            const added = toggleWatch({ productId: p.id, variantId: v.id, name: `${p.name} ${Object.values(v.attributes).slice(0, 2).join(' ')}`, priceAtAdd: topNew?.conversion.amount ?? null, currency: display });
            setToast(added ? t('product.watched') : t('product.unwatched'));
          })} />
      } />
      {demo ? <DemoBanner asOf={meta?.asOf} /> : null}
      <Gap h={space.sm} />
      <T v="small">{p.brand} · {t('product.model')} {p.modelNumber} · {meta?.categories.find(c => c.id === p.categoryId)?.name}</T>

      <SectionHeader title={t('product.variant')} />
      <Row gap={6} style={{ flexWrap: 'wrap' }}>
        {p.variants.map(x => <Chip key={x.id} label={Object.values(x.attributes).join(' · ')} selected={x.id === v.id} onPress={() => setVariantId(x.id)} />)}
      </Row>
      <T v="small" style={{ marginTop: 6 }}>{t('product.sku', { sku: v.sku, mpn: v.mpn ?? '—' })}</T>

      <SectionHeader title={t('product.specs')} />
      <Card>
        {Object.entries(p.specs).map(([k, val]) => <Row key={k} style={{ justifyContent: 'space-between', paddingVertical: 4 }}><T v="small">{k}</T><T style={{ flex: 1, textAlign: 'right' }}>{val}</T></Row>)}
        <T v="small" style={{ marginTop: 6 }}>{t('product.specSource', { gen: p.generation ?? '—', date: p.releaseDate ? date(p.releaseDate) : '—' })}</T>
      </Card>

      <SectionHeader title={t('product.compare')} action={t('product.saveComparison')} onAction={() => gate(t('feature.comparisons'), () => { saveComparison({ productId: p.id, variantId: v.id, name: p.name, destination: dest, currency: display, sort }); setToast(t('product.comparisonSaved')); })} />
      <Row gap={6} style={{ flexWrap: 'wrap' }}>
        <Chip icon="globe" label={t('product.deliverTo', { c: dest })} onPress={() => setPicker('dest')} />
        <Chip label={t('product.showIn', { c: display })} onPress={() => setPicker('currency')} />
      </Row>
      <Gap h={space.sm} />
      <Segmented value={cond} onChange={setCond} options={(['new', 'refurbished', 'used'] as Condition[]).map(c => ({ key: c, label: `${t(`cond.${c}` as any)} (${offers?.groups[c].length ?? 0})` }))} />
      <Gap h={space.sm} />
      <Segmented value={sort} onChange={setSort} options={[
        { key: 'converted_price', label: t('sort.price') }, { key: 'landed_cost', label: t('sort.landed') }, { key: 'local_price', label: t('sort.local') }, { key: 'freshness', label: t('sort.fresh') }, { key: 'retailer', label: t('sort.retailer') },
      ]} />
      <T v="small" style={{ marginTop: 6 }}>{t('product.separateNote')}</T>
      <Gap h={space.sm} />
      <ProvenanceLegend />
      <Gap />
      {offErr ? <StateView kind="error" message={offErr} actionLabel={t('common.retry')} onAction={loadOffers} />
        : !offers ? <StateView kind="loading" title={t('product.loadingOffers')} />
        : (
          <>
            <Card elevated style={{ marginBottom: space.md }}>
              <T v="small">{t('product.coverage', { countries: offers.coveredCountries.join(', ') })}{offers.unsupportedNote ? ' ' + offers.unsupportedNote : ''}</T>
              {meta ? <T v="small" style={{ marginTop: 4 }}>{t('product.fxNote', { provider: meta.fx.provider, when: dateTime(meta.fx.observedAt) })}</T> : null}
            </Card>
            {excluded ? <StateView kind="partial" title={t('product.excluded', { n: excluded })} message={t('product.excludedMsg')} /> : null}
            {group.length === 0 ? <StateView kind="empty" title={t('product.noOffers', { cond: t(`cond.${cond}` as any) })} /> :
              group.map(r => <OfferCard key={r.offer.id} r={r} retailer={retailers[r.offer.retailerId]} seller={r.offer.sellerId ? sellers[r.offer.sellerId] : undefined} display={display} destination={dest} now={now} demo={demo} />)}
          </>
        )}

      <Row style={{ marginTop: space.sm }}>
        <Button label={t('product.createAlert')} icon="bell" kind="secondary" style={{ flex: 1 }} onPress={() => gate(t('feature.alerts'), () => navigation.navigate('AlertEditor', { productId: p.id, variantId: v.id, name: p.name, currency: display, baseline: topNew?.conversion.amount }))} />
        <Button label={t('product.resale')} icon="trend" kind="secondary" style={{ flex: 1 }} onPress={() => navigation.navigate('Valuation', { productId: p.id, variantId: v.id, name: p.name })} />
      </Row>

      <HistorySection variantId={v.id} now={now} />
      <AnalysisSection productId={p.id} display={display} demo={demo} />
      <CompanyContext tickers={p.companyTickers} />

      {toast ? <View style={{ position: 'absolute', bottom: 24, left: 16, right: 16, backgroundColor: colors.elevated, borderColor: colors.accent, borderWidth: 1, borderRadius: 12, padding: 12 }} accessibilityLiveRegion="polite"><T>{toast}</T></View> : null}
      <Picker visible={picker === 'currency'} title={t('profile.currency')} value={display} onClose={() => setPicker(null)} options={(meta?.currencies ?? []).map(c => ({ value: c, label: c }))} onPick={setDisplay} />
      <Picker visible={picker === 'dest'} title={t('profile.destination')} value={dest} onClose={() => setPicker(null)}
        options={(meta?.countries ?? []).map(c => ({ value: c.code, label: `${c.name} (${c.code})`, note: c.supported ? undefined : t('common.noCoverage') }))} onPick={setDest} />
    </Screen>
  );
}

function HistorySection({ variantId, now }: { variantId: string; now: Date }) {
  const { api } = useApp();
  const [rets, setRets] = useState<Retailer[] | null>(null);
  const [rid, setRid] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>('30d');
  const [h, setH] = useState<HistoryResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setRets(null); setRid(null); api.historyRetailers(variantId).then(r => { setRets(r); setRid(r[0]?.id ?? null); }).catch(e => setErr(e?.message)); }, [api, variantId]);
  useEffect(() => {
    if (!rid) return;
    setH(null); setErr(null);
    api.history(variantId, rid, period).then(res => {
      if (!res.available[period]) {
        const fallback = PERIODS.find(x => res.available[x]);
        if (fallback && fallback !== period) { setPeriod(fallback); return; }
      }
      setH(res);
    }).catch(e => setErr(e?.message ?? t('state.error')));
  }, [api, variantId, rid, period]);
  const r = rets?.find(x => x.id === rid);
  return (
    <View>
      <SectionHeader title={t('history.title')} />
      {err ? <StateView kind="error" message={err} /> : rets === null ? <StateView kind="loading" /> : rets.length === 0 ? <StateView kind="empty" title={t('history.none')} message={t('history.noneMsg')} /> : (
        <Card>
          <Row gap={6} style={{ flexWrap: 'wrap' }}>{rets.map(x => <Chip key={x.id} label={x.name} selected={x.id === rid} onPress={() => setRid(x.id)} />)}</Row>
          <Gap h={space.sm} />
          <Segmented value={period} onChange={setPeriod} options={PERIODS.map(k => ({ key: k, label: t(`period.${k}` as any) }))} disabledKeys={h ? PERIODS.filter(k => !h.available[k]) : []} />
          <Gap />
          {!h ? <StateView kind="loading" /> : !h.series ? <StateView kind="empty" title={t('history.noData')} message={t('history.noDataMsg')} /> : (
            <>
              <PriceChart points={h.series.points} currency={h.series.stats?.currency ?? r?.currency ?? ''} retailerName={r?.name ?? ''} />
              {h.series.stats ? (
                <Row style={{ justifyContent: 'space-between', marginTop: space.md }}>
                  <Stat label={t('history.min')} value={money(h.series.stats.min, h.series.stats.currency)} />
                  <Stat label={t('history.avg')} value={money(h.series.stats.average, h.series.stats.currency)} />
                  <Stat label={t('history.max')} value={money(h.series.stats.max, h.series.stats.currency)} />
                </Row>
              ) : null}
              <T v="small" style={{ marginTop: space.sm }}>{t('history.method', { n: h.series.stats?.count ?? 0, period: t(`period.${period}` as any) })}</T>
              {h.series.gaps.map(g => <Row key={g.from} gap={6} style={{ marginTop: 4 }}><Icon name="warn" size={14} color={colors.warn} /><T v="small" style={{ flex: 1 }}>{t('history.gap', { from: date(g.from), to: date(g.to) })}</T></Row>)}
              <T v="small" style={{ marginTop: 4 }}>{t('history.scope')}</T>
            </>
          )}
        </Card>
      )}
    </View>
  );
}
const Stat = ({ label, value }: { label: string; value: string }) => <View><T v="small">{label}</T><T v="heading">{value}</T></View>;

function AnalysisSection({ productId, display, demo }: { productId: string; display: string; demo: boolean }) {
  const { api } = useApp();
  const [a, setA] = useState<Analysis | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [report, setReport] = useState(false);
  const [reportText, setReportText] = useState('');
  const [reported, setReported] = useState(false);
  const load = () => { setA(null); setErr(null); api.analysis(productId, display).then(setA).catch(e => setErr(e?.message ?? t('state.error'))); };
  useEffect(load, [api, productId, display]);
  const g = a ? { buy_now_reasonable: t('ai.buy'), consider_waiting: t('ai.wait'), compare: t('ai.compare') }[a.guidance] : '';
  return (
    <View>
      <SectionHeader title={t('ai.title')} />
      {err ? <StateView kind="error" message={err} actionLabel={t('common.retry')} onAction={load} /> : !a ? <StateView kind="loading" /> : (
        <Card>
          <Row gap={6} style={{ flexWrap: 'wrap' }}>
            <Badge kind="calculated" label={a.llmProvider ? `AI · ${a.llmProvider}` : t('ai.ruleBased')} />
            <Badge kind="info" label={t('ai.confidence', { c: a.confidence })} />
            {demo ? <Badge kind="demo" label="DEMO" /> : null}
          </Row>
          <Gap h={space.sm} />
          <T v="heading" color={colors.accent2}>{g}</T>
          <Gap h={space.sm} />
          <T v="label">{t('ai.facts')}</T>
          {a.facts.map((f, i) => (
            <View key={i} style={{ marginTop: 6 }}>
              <T v="small" color={colors.text}>• {f.text}</T>
              <T v="small" style={{ color: colors.muted }}>{t(`status.${f.kind}` as any)} · {t('ai.sources', { ids: f.citations.slice(0, 6).join(', ') + (f.citations.length > 6 ? '…' : '') })}</T>
            </View>
          ))}
          <Gap h={space.sm} />
          <T v="label">{t('ai.interpretation')}</T>
          {a.interpretation.map(x => <T key={x} v="small">• {x}</T>)}
          {a.warnings.length ? <><Gap h={space.sm} /><T v="label">{t('ai.missing')}</T>{a.warnings.map(x => <T key={x} v="small" color={colors.warn}>• {x}</T>)}</> : null}
          <Gap h={space.sm} />
          <T v="small">{t('ai.assumptions', { a: a.assumptions.join('; ') })}</T>
          <T v="small">{t('ai.generated', { when: dateTime(a.generatedAt), v: a.dataVersion.slice(0, 10) })}</T>
          <T v="small" style={{ marginTop: 6 }}>{t('ai.disclaimer')}</T>
          <Gap h={space.sm} />
          <Button label={reported ? t('ai.reported') : t('ai.report')} kind="ghost" icon="warn" disabled={reported} onPress={() => setReport(true)} />
        </Card>
      )}
      <Sheet visible={report} onClose={() => setReport(false)} title={t('ai.reportTitle')}>
        <T v="small">{t('ai.reportMsg')}</T><Gap />
        <Field label={t('ai.reportField')} value={reportText} onChangeText={setReportText} multiline maxLength={500} style={{ minHeight: 96, textAlignVertical: 'top', paddingTop: 12 }} />
        <Button label={t('ai.reportSend')} disabled={reportText.trim().length < 5} onPress={() => { setReported(true); setReport(false); }} />
        <T v="small" style={{ marginTop: space.sm }}>{t('ai.reportNote')}</T>
      </Sheet>
    </View>
  );
}

function CompanyContext({ tickers }: { tickers: string[] }) {
  const { api } = useApp();
  const [cos, setCos] = useState<{ ticker: string; name: string; exchange: string }[]>([]);
  useEffect(() => { api.companies().then(cs => setCos(cs.filter(c => tickers.includes(c.ticker)))).catch(() => undefined); }, [api, tickers.join()]);
  if (!cos.length) return null;
  return (
    <View>
      <SectionHeader title={t('product.companies')} />
      <Card>
        <T v="small">{t('product.companiesNote')}</T>
        {cos.map(c => <Pressable key={c.ticker} accessibilityRole="text"><Row style={{ justifyContent: 'space-between', paddingVertical: 6 }}><T>{c.name}</T><T v="small">{c.ticker} · {c.exchange} · {t('markets.quotePending')}</T></Row></Pressable>)}
      </Card>
    </View>
  );
}
