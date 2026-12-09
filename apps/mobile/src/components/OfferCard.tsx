import { withAffiliate } from '../data/affiliate';
import React, { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import type { RankedOffer } from '../engine/core';
import type { Retailer, Seller } from '../engine/types';
import { t } from '../i18n';
import { ago, dateTime, money } from '../i18n/format';
import { useApp } from '../state/AppState';
import { colors, space } from '../theme/tokens';
import { Icon } from './Icon';
import { Badge, Button, Card, Confirm, Gap, Row, Sheet, T } from './ui';

const FLAG_LABEL: Record<string, string> = {
  uncertain_match: 'Variant match uncertain', unavailable: 'Out of stock', availability_unverified: 'Stock not verified',
  suspicious_seller: 'Flagged seller', seller_trust_unknown: 'Seller unverified', stale: 'Stale data', shipping_unknown: 'Shipping unknown',
  does_not_ship_to_destination: 'Does not ship to you', no_rate: 'No exchange rate',
};

export function OfferCard({ r, retailer, seller, display, destination, now, demo }: { r: RankedOffer; retailer?: Retailer; seller?: Seller; display: string; destination: string; now: Date; demo: boolean }) {
  const { api } = useApp();
  const o = r.offer;
  const [showCost, setShowCost] = useState(false);
  const [buy, setBuy] = useState<null | { url: string; warnings: string[]; affiliate: boolean }>(null);
  const [buyErr, setBuyErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const stale = r.flags.includes('stale');

  const startBuy = async () => {
    setBusy(true); setBuyErr(null);
    try { const r = await api.redirect(o.id); const a = r.affiliate ? { url: r.url, affiliate: true } : withAffiliate(r.url); setBuy({ ...r, ...a }); } catch (e: any) { setBuyErr(e?.message ?? t('state.error')); } finally { setBusy(false); }
  };

  return (
    <Card style={[{ marginBottom: space.md }, !r.eligible && { opacity: 0.72 }]} glow={r.label === 'best_value'}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Row gap={6} style={{ flexWrap: 'wrap' }}>
            {r.rank ? <T v="label" color={colors.accent}>#{r.rank}</T> : null}
            <T v="heading">{retailer?.name ?? o.retailerId}</T>
          </Row>
          <T v="small">{retailer?.isMarketplace ? t('offer.marketplaceSeller', { seller: seller?.name ?? '—' }) : t('offer.soldBy')} · {o.country}</T>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <T v="title" accessibilityLabel={t('offer.convertedA11y', { amount: money(r.conversion.amount, display) })}>{money(r.conversion.amount, display)}</T>
          {o.currency !== display ? <T v="small">{t('offer.original', { amount: money(o.listedPrice, o.currency, { code: true }) })}</T> : <T v="small">{t('offer.localPrice')}</T>}
        </View>
      </Row>
      <Gap h={space.sm} />
      <Row gap={6} style={{ flexWrap: 'wrap' }}>
        {demo ? <Badge kind="demo" label="DEMO" /> : null}
        {r.label === 'best_value' ? <Badge kind="best" label={t('offer.bestValue')} /> : r.label === 'lowest_listed' ? <Badge kind="info" label={t('offer.lowestListed')} /> : null}
        {o.currency !== display ? <Badge kind="estimated" label={t('offer.converted')} /> : null}
        {o.originalPrice ? <Badge kind="provider" label={t('offer.was', { amount: money(o.originalPrice, o.currency) })} /> : null}
        {r.flags.map(f => <Badge key={f} kind={f === 'suspicious_seller' || f === 'unavailable' ? 'warning' : f === 'stale' ? 'stale' : 'unavailable'} label={FLAG_LABEL[f] ?? f} />)}
        {o.availability === 'in_stock' && !r.flags.includes('stale') ? <Badge kind="verified" label={t('offer.inStock')} /> : null}
      </Row>
      {r.reason ? <T v="small" style={{ marginTop: space.sm }}>{r.reason}</T> : null}
      {o.matchNote ? <T v="small" color={colors.warn} style={{ marginTop: 4 }}>{t('offer.matchNote', { note: o.matchNote, pct: Math.round(o.matchConfidence * 100) })}</T> : null}
      <Gap h={space.sm} />
      <T v="small">
        {t('offer.shipping')}: {o.country === destination ? (o.shipping.amount != null ? money(o.shipping.amount, o.currency) : t('common.unknown')) : o.shipsInternational ? (o.intlShipping?.amount != null ? money(o.intlShipping.amount, o.currency) + ' ' + t('offer.intl') : t('common.unknown')) : t('offer.noShip', { dest: destination })}
        {' · '}{t('offer.landed')}: {r.landed?.total ? money(r.landed.total, display) : t('offer.cannotEstimate')}
      </T>
      <T v="small">{t('offer.warranty')}: {o.warranty ?? t('common.unknown')} · {t('offer.returns')}: {o.returns ?? t('common.unknown')}</T>
      <T v="small" color={stale ? colors.warn : colors.text2}>{stale ? '⚠ ' : ''}{t('offer.checked', { ago: ago(o.lastCheckedAt, now), source: o.provider })}</T>
      <Gap h={space.md} />
      <Row>
        <Button label={t('offer.costBreakdown')} kind="secondary" onPress={() => setShowCost(true)} style={{ flex: 1 }} disabled={!r.landed} />
        <Button label={t('offer.buyNow')} icon="external" onPress={startBuy} loading={busy} style={{ flex: 1 }} disabled={o.availability === 'out_of_stock'} a11yHint={t('offer.buyHint')} />
      </Row>
      {buyErr ? <T v="small" color={colors.danger} style={{ marginTop: 6 }}>{buyErr}</T> : null}

      <Sheet visible={showCost} onClose={() => setShowCost(false)} title={t('landed.title')}>
        {r.landed ? (
          <View>
            <Row gap={6} style={{ flexWrap: 'wrap' }}>
              <Badge kind={r.landed.status === 'cannot_estimate' ? 'unavailable' : 'estimated'} label={r.landed.status === 'cannot_estimate' ? t('landed.cannot') : r.landed.status === 'domestic' ? t('landed.domestic') : t('landed.estimated')} />
              {demo ? <Badge kind="demo" label={t('landed.demoRules')} /> : null}
            </Row>
            <Gap />
            {r.landed.components.map(c => (
              <Row key={c.key} style={{ justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                <View style={{ flex: 1 }}>
                  <T>{c.label}</T>
                  <T v="small">{t(`status.${c.status}` as any)} · {c.payable === 'on_delivery' ? t('landed.onDelivery') : t('landed.retailer')}{c.note ? ` · ${c.note}` : ''}</T>
                </View>
                <T>{money(c.amount, display)}</T>
              </Row>
            ))}
            <Row style={{ justifyContent: 'space-between', paddingVertical: 10 }}>
              <T v="heading">{t('landed.total')}</T>
              <T v="heading" color={r.landed.total ? colors.accent : colors.warn}>{r.landed.total ? money(r.landed.total, display) : t('landed.cannot')}</T>
            </Row>
            {r.landed.missing.length ? <T v="small" color={colors.warn}>{t('landed.missing', { items: r.landed.missing.join('; ') })}</T> : null}
            <Gap h={space.sm} />
            <T v="label">{t('landed.assumptions')}</T>
            {r.landed.assumptions.map(a => <T v="small" key={a}>• {a}</T>)}
            {r.landed.ruleSource ? <T v="small" style={{ marginTop: 6 }}>{t('landed.rules', { source: r.landed.ruleSource, date: r.landed.ruleDate ?? '' })}</T> : null}
            <T v="small" style={{ marginTop: space.md }}>{t('landed.disclaimer')}</T>
          </View>
        ) : null}
      </Sheet>

      <Confirm visible={!!buy} title={t('buy.title', { retailer: retailer?.name ?? '' })} message={t('buy.message')} confirmLabel={t('buy.continue')}
        onCancel={() => setBuy(null)}
        onConfirm={() => { const u = buy!.url; setBuy(null); Linking.openURL(u).catch(() => setBuyErr(t('buy.openFailed'))); }}>
        <Gap h={space.sm} />
        {buy?.warnings.map(w => <Row key={w} gap={6} style={{ marginTop: 4, alignItems: 'flex-start' }}><Icon name="warn" size={14} color={colors.warn} /><T v="small" style={{ flex: 1 }}>{w}</T></Row>)}
        <T v="small" style={{ marginTop: space.sm }}>{buy?.affiliate ? t('buy.affiliate') : t('buy.noAffiliate')}</T>
        <T v="small" selectable style={{ marginTop: space.sm, color: colors.muted }}>{buy?.url}</T>
        <T v="small" style={{ marginTop: 4 }}>{t('buy.price', { amount: money(o.listedPrice, o.currency, { code: true }), when: dateTime(o.lastCheckedAt) })}</T>
      </Confirm>
    </Card>
  );
}

export function ProvenanceLegend() {
  return (
    <Pressable accessibilityRole="text">
      <Row gap={6} style={{ flexWrap: 'wrap' }}>
        <Badge kind="verified" label={t('status.confirmed')} /><Badge kind="provider" label={t('status.provider_reported')} />
        <Badge kind="calculated" label={t('status.calculated')} /><Badge kind="estimated" label={t('status.estimated')} /><Badge kind="unavailable" label={t('status.unknown')} />
      </Row>
    </Pressable>
  );
}
