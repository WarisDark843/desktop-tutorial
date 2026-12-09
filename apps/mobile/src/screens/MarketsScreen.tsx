import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Badge, Card, Gap, Row, SectionHeader, StateView, T, Screen } from '../components/ui';
import type { Company } from '../engine/types';
import { t } from '../i18n';
import { dateTime } from '../i18n/format';
import { useApp } from '../state/AppState';
import { colors, space } from '../theme/tokens';

export default function MarketsScreen() {
  const { api, meta } = useApp();
  const [cos, setCos] = useState<(Company & { quoteStatus: string })[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => { setErr(null); setCos(null); api.companies().then(setCos).catch(e => setErr(e?.message ?? t('state.error'))); };
  useEffect(load, [api]);
  const catName = (id: string) => meta?.categories.find(c => c.id === id)?.name ?? id;

  return (
    <Screen>
      <T v="title" accessibilityRole="header" style={{ marginTop: space.md }}>{t('tab.markets')}</T>
      <Card style={{ marginTop: space.md }} elevated>
        <Row gap={6}><Badge kind="info" label={t('markets.separate')} /></Row>
        <T v="small" style={{ marginTop: 6 }}>{t('markets.disclaimer')}</T>
      </Card>

      <SectionHeader title={t('markets.companies')} />
      {err ? <StateView kind="error" message={err} actionLabel={t('common.retry')} onAction={load} /> : !cos ? <StateView kind="loading" /> : cos.map(c => (
        <Card key={c.ticker} style={{ marginBottom: space.sm }}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <T v="heading">{c.name}</T>
              <T v="small">{t('markets.meta', { ticker: c.ticker, exchange: c.exchange, currency: c.currency })}</T>
              <T v="small">{t('markets.related', { cats: c.categories.map(catName).join(', ') })}</T>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <T v="heading" color={colors.muted}>—</T>
              <Badge kind="pending" label={t('markets.quotePending')} />
            </View>
          </Row>
          <T v="small" style={{ marginTop: 6 }}>{t('markets.quoteMsg')}</T>
        </Card>
      ))}

      <SectionHeader title={t('markets.macro')} />
      {meta ? (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <T v="heading">{t('markets.fx', { base: meta.fx.base })}</T>
            {meta.fx.isLive ? <Badge kind="verified" label={t('markets.live')} /> : <Badge kind="demo" label="DEMO" />}
          </Row>
          <Gap h={space.sm} />
          {Object.entries(meta.fx.rates).filter(([k]) => k !== meta.fx.base).map(([k, v]) => (
            <Row key={k} style={{ justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <T>1 {meta.fx.base} → {k}</T><T style={{ fontVariant: ['tabular-nums'] }}>{v}</T>
            </Row>
          ))}
          <T v="small" style={{ marginTop: space.sm }}>{t('markets.fxSource', { provider: meta.fx.provider, type: meta.fx.rateType, when: dateTime(meta.fx.observedAt) })}</T>
        </Card>
      ) : <StateView kind="loading" />}

      <SectionHeader title={t('markets.news')} />
      <StateView kind="pending" title={t('markets.newsPending')} message={t('markets.newsMsg')} />
    </Screen>
  );
}
