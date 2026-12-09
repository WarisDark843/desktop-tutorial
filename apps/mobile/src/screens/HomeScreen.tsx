import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Icon, IconName } from '../components/Icon';
import { Badge, Card, DemoBanner, Gap, Picker, Row, SectionHeader, StateView, T, Screen } from '../components/ui';
import { cmp, dec } from '../engine/decimal';
import type { Product } from '../engine/types';
import { t } from '../i18n';
import { dateTime, money } from '../i18n/format';
import { useApp } from '../state/AppState';
import { colors, radius, space } from '../theme/tokens';
import { SearchBox } from './shared';

export default function HomeScreen({ navigation }: any) {
  const { meta, metaError, reloadMeta, prefs, setPrefs, watchlist, recent, api, online } = useApp();
  const [picker, setPicker] = useState<null | 'country' | 'currency'>(null);
  const [recentProducts, setRecentProducts] = useState<Product[]>([]);
  const [prices, setPrices] = useState<Record<string, string | null>>({});

  useEffect(() => { Promise.all(recent.slice(0, 5).map(id => api.product(id))).then(ps => setRecentProducts(ps.filter(Boolean) as Product[])).catch(() => undefined); }, [recent, api]);
  useEffect(() => {
    Promise.all(watchlist.map(w => api.latestPrice(w.variantId, w.currency).then(r => [w.variantId, r?.converted ?? null] as const)))
      .then(e => setPrices(Object.fromEntries(e))).catch(() => undefined);
  }, [watchlist, api]);

  const drops = watchlist.filter(w => w.priceAtAdd && prices[w.variantId] && cmp(dec(prices[w.variantId]!), dec(w.priceAtAdd)) < 0);
  const country = meta?.countries.find(c => c.code === prefs.country);

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between', marginTop: space.md }}>
        <View>
          <T v="display" accessibilityRole="header">PRICE<T v="display" color={colors.accent}>X</T></T>
          <T v="small">{t('home.tagline')}</T>
        </View>
        <Row gap={6}>
          <MarketChip label={prefs.country} icon="globe" onPress={() => setPicker('country')} a11y={t('home.country', { c: country?.name ?? prefs.country })} />
          <MarketChip label={prefs.currency} onPress={() => setPicker('currency')} a11y={t('home.currency', { c: prefs.currency })} />
        </Row>
      </Row>
      {meta?.isDemo ? <DemoBanner asOf={meta.asOf} /> : null}
      {!online ? <StateView kind="offline" message={t('state.offlineMsg')} /> : null}
      <Gap />
      <SearchBox onSubmit={q => navigation.push('Search', { q })} />
      <Row style={{ marginTop: space.md }}>
        <EntryPoint icon="search" label={t('home.text')} onPress={() => navigation.navigate('Explore')} />
        <EntryPoint icon="camera" label={t('home.image')} onPress={() => navigation.navigate('ScanImage')} />
        <EntryPoint icon="link" label={t('home.url')} onPress={() => navigation.navigate('ScanUrl')} />
      </Row>
      <Card style={{ marginTop: space.md }}>
        <T v="small">{t('home.context', { country: country?.name ?? prefs.country, currency: prefs.currency, dest: prefs.destination })}</T>
        {meta ? <T v="small" style={{ marginTop: 4 }}>{t('home.fx', { provider: meta.fx.provider, when: dateTime(meta.fx.observedAt), type: meta.fx.rateType })}</T> : null}
      </Card>

      <SectionHeader title={t('home.watchlist')} action={watchlist.length ? t('common.seeAll') : undefined} onAction={() => navigation.navigate('Saved')} />
      {watchlist.length === 0 ? <Card><T v="small">{t('home.watchEmpty')}</T></Card> : (
        <Card>
          {watchlist.slice(0, 3).map(w => (
            <Pressable key={w.variantId} onPress={() => navigation.navigate('Product', { id: w.productId, variantId: w.variantId })} accessibilityRole="button" style={{ paddingVertical: 8 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T style={{ flex: 1 }} numberOfLines={1}>{w.name}</T>
                <T color={colors.accent2}>{prices[w.variantId] ? money(prices[w.variantId], w.currency) : t('common.noPrice')}</T>
              </Row>
            </Pressable>
          ))}
          <T v="small">{t('home.watchCount', { n: watchlist.length })}</T>
        </Card>
      )}

      <SectionHeader title={t('home.drops')} />
      {drops.length ? drops.map(w => (
        <Card key={w.variantId} style={{ marginBottom: space.sm }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T style={{ flex: 1 }}>{w.name}</T>
            <Row gap={4}><Icon name="trend" size={16} color={colors.accent} /><T color={colors.accent}>{t('home.dropFrom', { from: money(w.priceAtAdd, w.currency), to: money(prices[w.variantId], w.currency) })}</T></Row>
          </Row>
          <T v="small">{t('home.dropBasis')}</T>
        </Card>
      )) : <Card><T v="small">{t('home.dropsNone')}</T></Card>}

      <SectionHeader title={t('home.recent')} />
      {recentProducts.length ? (
        <Row style={{ flexWrap: 'wrap' }}>
          {recentProducts.map(p => (
            <Pressable key={p.id} onPress={() => navigation.navigate('Product', { id: p.id })} accessibilityRole="button" style={{ width: '48%' }}>
              <Card style={{ minHeight: 84 }}><T numberOfLines={1}>{p.name}</T><T v="small" numberOfLines={1}>{p.brand}</T></Card>
            </Pressable>
          ))}
        </Row>
      ) : <Card><T v="small">{t('home.recentEmpty')}</T></Card>}

      <SectionHeader title={t('home.market')} action={t('common.open')} onAction={() => navigation.navigate('Markets')} />
      <Card>
        <Row style={{ justifyContent: 'space-between' }}><T>{t('home.quotes')}</T><Badge kind="pending" label={t('common.pending')} /></Row>
        <T v="small" style={{ marginTop: 4 }}>{t('home.quotesMsg')}</T>
      </Card>

      <SectionHeader title={t('home.coverage')} action={t('common.details')} onAction={() => navigation.navigate('Providers')} />
      {metaError ? <StateView kind="error" message={metaError} actionLabel={t('common.retry')} onAction={reloadMeta} /> : !meta ? <StateView kind="loading" /> : (
        <Card>
          <T v="small">{t('home.coverageMsg', { countries: meta.countries.filter(c => c.supported).map(c => c.code).join(', ') })}</T>
          <T v="small" style={{ marginTop: 4 }}>{t('home.coverageNo', { countries: meta.countries.filter(c => !c.supported).map(c => c.name).join(', ') })}</T>
        </Card>
      )}

      <Picker visible={picker === 'country'} title={t('profile.country')} value={prefs.country} onClose={() => setPicker(null)}
        options={(meta?.countries ?? []).map(c => ({ value: c.code, label: `${c.name} (${c.code})`, note: c.supported ? undefined : t('common.noCoverage') }))}
        onPick={v => setPrefs({ country: v })} />
      <Picker visible={picker === 'currency'} title={t('profile.currency')} value={prefs.currency} onClose={() => setPicker(null)}
        options={(meta?.currencies ?? []).map(c => ({ value: c, label: c }))} onPick={v => setPrefs({ currency: v })} />
    </Screen>
  );
}

function MarketChip({ label, onPress, icon, a11y }: { label: string; onPress: () => void; icon?: IconName; a11y: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y}
      style={{ flexDirection: 'row', gap: 6, alignItems: 'center', minHeight: 44, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.bg2 }}>
      {icon ? <Icon name={icon} size={16} color={colors.accent} /> : null}<T v="label" color={colors.text}>{label}</T>
    </Pressable>
  );
}

function EntryPoint({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: space.md, borderRadius: radius.lg, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border }, pressed && { borderColor: colors.accent }]}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.glow, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} color={colors.accent} /></View>
      <T v="label" color={colors.text}>{label}</T>
    </Pressable>
  );
}
