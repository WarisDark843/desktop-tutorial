import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Button, Card, Chip, Field, Gap, Row, Segmented, Sheet, StateView, T, Screen } from '../components/ui';
import type { BrowseFilters, BrowseItem } from '../data/api';
import { t } from '../i18n';
import { useApp } from '../state/AppState';
import { colors, space } from '../theme/tokens';
import { BackHeader, ProductTile, SearchBox } from './shared';

const EMPTY: BrowseFilters = { condition: 'any', availability: 'any', sort: 'relevance' };

export default function ExploreScreen({ navigation, route }: any) {
  const { api, meta, prefs, online } = useApp();
  const [f, setF] = useState<BrowseFilters>({ ...EMPTY, q: route?.params?.q });
  const [draft, setDraft] = useState<BrowseFilters>(f);
  const [open, setOpen] = useState(false);
  const [res, setRes] = useState<{ items: BrowseItem[]; total: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [priceErr, setPriceErr] = useState<string | null>(null);

  const load = useCallback(() => {
    setRes(null); setErr(null);
    api.browse(f, prefs.currency).then(setRes).catch(e => setErr(e?.message ?? t('state.error')));
  }, [api, f, prefs.currency]);
  useEffect(load, [load]);

  const active: { key: keyof BrowseFilters; label: string }[] = [];
  if (f.q) active.push({ key: 'q', label: `“${f.q}”` });
  if (f.categoryId) active.push({ key: 'categoryId', label: meta?.categories.find(c => c.id === f.categoryId)?.name ?? f.categoryId });
  if (f.country) active.push({ key: 'country', label: f.country });
  if (f.retailerId) active.push({ key: 'retailerId', label: meta?.retailers.find(r => r.id === f.retailerId)?.name ?? '' });
  if (f.condition && f.condition !== 'any') active.push({ key: 'condition', label: t(`cond.${f.condition}` as any) });
  if (f.availability === 'in_stock') active.push({ key: 'availability', label: t('explore.inStockOnly') });
  if (f.minPrice) active.push({ key: 'minPrice', label: `≥ ${f.minPrice} ${prefs.currency}` });
  if (f.maxPrice) active.push({ key: 'maxPrice', label: `≤ ${f.maxPrice} ${prefs.currency}` });
  if (f.attribute) active.push({ key: 'attribute', label: f.attribute });
  const attrs = [...new Set((res?.items ?? []).flatMap(i => i.product.variants.flatMap(v => [v.attributes.storage, v.attributes.ram, v.attributes.colour]).filter(Boolean)))] as string[];

  const apply = () => {
    const okNum = (v?: string) => !v || /^\d+(\.\d{1,2})?$/.test(v);
    if (!okNum(draft.minPrice) || !okNum(draft.maxPrice)) { setPriceErr(t('explore.priceInvalid')); return; }
    if (draft.minPrice && draft.maxPrice && Number(draft.minPrice) > Number(draft.maxPrice)) { setPriceErr(t('explore.priceOrder')); return; }
    setPriceErr(null); setF(draft); setOpen(false);
  };

  return (
    <Screen>
      {route?.name === 'Search' ? <BackHeader navigation={navigation} title={t('search.title')} />
        : <T v="title" accessibilityRole="header" style={{ marginTop: space.md, marginBottom: space.md }}>{t('tab.explore')}</T>}
      <SearchBox initial={f.q} onSubmit={q => setF(x => ({ ...x, q }))} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: space.md }} contentContainerStyle={{ gap: space.sm }}>
        <Chip label={t('explore.all')} selected={!f.categoryId} onPress={() => setF(x => ({ ...x, categoryId: undefined }))} />
        {meta?.categories.map(c => <Chip key={c.id} label={c.name} selected={f.categoryId === c.id} onPress={() => setF(x => ({ ...x, categoryId: c.id }))} />)}
      </ScrollView>
      <Row style={{ justifyContent: 'space-between', marginTop: space.md }}>
        <T v="small" accessibilityLiveRegion="polite">{res ? t('explore.count', { n: res.total }) : ' '}</T>
        <Row>
          <Button label={t('explore.filters') + (active.length ? ` (${active.length})` : '')} kind="secondary" icon="filter" onPress={() => { setDraft(f); setOpen(true); }} />
        </Row>
      </Row>
      {active.length ? (
        <Row gap={6} style={{ flexWrap: 'wrap', marginTop: space.sm }}>
          {active.map(a => <Chip key={a.key} label={`${a.label} ✕`} selected onPress={() => setF(x => ({ ...x, [a.key]: a.key === 'condition' || a.key === 'availability' ? 'any' : undefined }))} />)}
          <Chip label={t('explore.clearAll')} onPress={() => setF({ ...EMPTY })} />
        </Row>
      ) : null}
      <Card style={{ marginTop: space.md }}><T v="small">{t('explore.trendingNote')}</T></Card>
      <Gap />
      {!online ? <StateView kind="offline" message={t('state.offlineMsg')} /> : null}
      {err ? <StateView kind="error" message={err} actionLabel={t('common.retry')} onAction={load} />
        : !res ? <StateView kind="loading" />
        : res.items.length === 0 ? <StateView kind="empty" title={t('explore.noResults')} message={t('explore.noResultsMsg')} actionLabel={active.length ? t('explore.clearAll') : undefined} onAction={() => setF({ ...EMPTY })} />
        : res.items.map(i => <ProductTile key={i.product.id} item={i} demo={!!meta?.isDemo} onPress={() => navigation.navigate('Product', { id: i.product.id, variantId: i.variantId ?? undefined })} />)}

      <Sheet visible={open} onClose={() => setOpen(false)} title={t('explore.filters')}>
        <T v="label">{t('explore.sort')}</T><Gap h={6} />
        <Segmented value={draft.sort ?? 'relevance'} onChange={k => setDraft(d => ({ ...d, sort: k }))}
          options={[{ key: 'relevance', label: t('explore.relevance') }, { key: 'price_asc', label: t('explore.priceLow') }, { key: 'price_desc', label: t('explore.priceHigh') }, { key: 'name', label: t('explore.name') }]} />
        <Gap />
        <T v="label">{t('explore.country')}</T><Gap h={6} />
        <Row gap={6} style={{ flexWrap: 'wrap' }}>
          <Chip label={t('explore.any')} selected={!draft.country} onPress={() => setDraft(d => ({ ...d, country: undefined }))} />
          {meta?.countries.filter(c => c.supported).map(c => <Chip key={c.code} label={c.code} selected={draft.country === c.code} onPress={() => setDraft(d => ({ ...d, country: c.code }))} />)}
        </Row>
        <Gap />
        <T v="label">{t('explore.retailer')}</T><Gap h={6} />
        <Row gap={6} style={{ flexWrap: 'wrap' }}>
          <Chip label={t('explore.any')} selected={!draft.retailerId} onPress={() => setDraft(d => ({ ...d, retailerId: undefined }))} />
          {meta?.retailers.map(r => <Chip key={r.id} label={r.name} selected={draft.retailerId === r.id} onPress={() => setDraft(d => ({ ...d, retailerId: r.id }))} />)}
        </Row>
        <Gap />
        <T v="label">{t('explore.condition')}</T><Gap h={6} />
        <Segmented value={draft.condition ?? 'any'} onChange={k => setDraft(d => ({ ...d, condition: k }))}
          options={[{ key: 'any', label: t('explore.any') }, { key: 'new', label: t('cond.new') }, { key: 'refurbished', label: t('cond.refurbished') }, { key: 'used', label: t('cond.used') }]} />
        <Gap />
        <T v="label">{t('explore.availability')}</T><Gap h={6} />
        <Segmented value={draft.availability ?? 'any'} onChange={k => setDraft(d => ({ ...d, availability: k }))} options={[{ key: 'any', label: t('explore.any') }, { key: 'in_stock', label: t('explore.inStockOnly') }]} />
        <Gap />
        <Row>
          <View style={{ flex: 1 }}><Field label={t('explore.min', { c: prefs.currency })} keyboardType="decimal-pad" value={draft.minPrice ?? ''} onChangeText={v => setDraft(d => ({ ...d, minPrice: v || undefined }))} /></View>
          <View style={{ flex: 1 }}><Field label={t('explore.max', { c: prefs.currency })} keyboardType="decimal-pad" value={draft.maxPrice ?? ''} onChangeText={v => setDraft(d => ({ ...d, maxPrice: v || undefined }))} /></View>
        </Row>
        {priceErr ? <T v="small" color={colors.danger}>{priceErr}</T> : null}
        <T v="label">{t('explore.attributes')}</T><Gap h={6} />
        <Row gap={6} style={{ flexWrap: 'wrap' }}>
          <Chip label={t('explore.any')} selected={!draft.attribute} onPress={() => setDraft(d => ({ ...d, attribute: undefined }))} />
          {attrs.map(a => <Chip key={a} label={a} selected={draft.attribute === a} onPress={() => setDraft(d => ({ ...d, attribute: a }))} />)}
        </Row>
        <Gap h={space.lg} />
        <Button label={t('explore.apply')} onPress={apply} />
        <Gap h={space.sm} />
        <Button label={t('explore.clearAll')} kind="ghost" onPress={() => setDraft({ ...EMPTY, q: f.q })} />
      </Sheet>
    </Screen>
  );
}

