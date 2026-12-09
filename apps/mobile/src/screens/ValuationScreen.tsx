import React, { useState } from 'react';
import { View } from 'react-native';
import { Badge, Button, Card, Chip, Field, Gap, Row, Segmented, StateView, T, Screen, ToggleRow } from '../components/ui';
import type { UsedCondition, Valuation } from '../engine/core';
import { t } from '../i18n';
import { date, money } from '../i18n/format';
import { useApp } from '../state/AppState';
import { colors, space } from '../theme/tokens';
import { BackHeader } from './shared';

const DEFECTS = ['Screen scratches', 'Body dents', 'Button fault', 'Camera fault', 'Port fault'];

export default function ValuationScreen({ navigation, route }: any) {
  const { api, meta } = useApp();
  const [condition, setCondition] = useState<UsedCondition>('good');
  const [age, setAge] = useState('6');
  const [acc, setAcc] = useState(true);
  const [box, setBox] = useState(true);
  const [battery, setBattery] = useState('');
  const [defects, setDefects] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [v, setV] = useState<Valuation | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<string | null>(null);

  const run = async () => {
    if (!/^\d{1,3}$/.test(age) || Number(age) > 240) { setFieldErr(t('val.errAge')); return; }
    if (battery && (!/^\d{1,3}$/.test(battery) || Number(battery) > 100)) { setFieldErr(t('val.errBattery')); return; }
    setFieldErr(null); setBusy(true); setErr(null);
    try { setV(await api.valuation({ variantId: route.params.variantId, condition, ageMonths: Number(age), hasAccessories: acc, hasBox: box, batteryHealth: battery ? Number(battery) : null, defects })); }
    catch (e: any) { setErr(e?.message ?? t('state.error')); } finally { setBusy(false); }
  };

  return (
    <Screen>
      <BackHeader navigation={navigation} title={t('val.title')} />
      <T v="heading">{route.params.name}</T>
      <T v="small">{t('val.intro')}</T>
      <Gap />
      <T v="label">{t('val.condition')}</T><Gap h={6} />
      <Segmented value={condition} onChange={setCondition} options={[{ key: 'like_new', label: t('val.likeNew') }, { key: 'good', label: t('val.good') }, { key: 'fair', label: t('val.fair') }, { key: 'poor', label: t('val.poor') }]} />
      <Gap />
      <Row>
        <View style={{ flex: 1 }}><Field label={t('val.age')} keyboardType="number-pad" value={age} onChangeText={setAge} /></View>
        <View style={{ flex: 1 }}><Field label={t('val.battery')} keyboardType="number-pad" value={battery} onChangeText={setBattery} hint={t('val.batteryHint')} /></View>
      </Row>
      <ToggleRow label={t('val.accessories')} value={acc} onChange={setAcc} />
      <ToggleRow label={t('val.box')} value={box} onChange={setBox} />
      <T v="label" style={{ marginTop: space.sm }}>{t('val.defects')}</T><Gap h={6} />
      <Row gap={6} style={{ flexWrap: 'wrap' }}>{DEFECTS.map(d => <Chip key={d} label={d} selected={defects.includes(d)} onPress={() => setDefects(x => (x.includes(d) ? x.filter(y => y !== d) : [...x, d]))} />)}</Row>
      {fieldErr ? <T v="small" color={colors.danger} style={{ marginTop: space.sm }}>{fieldErr}</T> : null}
      <Gap />
      <Button label={t('val.estimate')} onPress={run} loading={busy} />
      <Gap />
      {err ? <StateView kind="error" message={err} actionLabel={t('common.retry')} onAction={run} /> : null}
      {v ? (v.status === 'withheld' ? <StateView kind="empty" title={t('val.withheld')} message={v.note} /> : (
        <Card glow>
          <Row gap={6} style={{ flexWrap: 'wrap' }}>
            <Badge kind="estimated" label={t('val.estimateBadge')} />
            <Badge kind={v.confidence === 'low' ? 'warning' : 'info'} label={t('val.confidence', { c: v.confidence })} />
            {meta?.isDemo ? <Badge kind="demo" label="DEMO" /> : null}
          </Row>
          <Gap h={space.sm} />
          <Row style={{ justifyContent: 'space-between' }}>
            <View><T v="small">{t('val.low')}</T><T v="heading">{money(v.low, v.currency)}</T></View>
            <View style={{ alignItems: 'center' }}><T v="small">{t('val.typical')}</T><T v="title" color={colors.accent}>{money(v.typical, v.currency)}</T></View>
            <View style={{ alignItems: 'flex-end' }}><T v="small">{t('val.high')}</T><T v="heading">{money(v.high, v.currency)}</T></View>
          </Row>
          <T v="small" style={{ marginTop: space.sm }}>{t('val.suggested', { p: money(v.suggested, v.currency) })}</T>
          <T v="small">{t('val.sample', { n: v.sampleSize, sold: v.kinds.completed_sale, asking: v.kinds.active_asking, date: v.dataDate ? date(v.dataDate) : '—' })}</T>
          <T v="small" color={v.status === 'weak_evidence' ? colors.warn : colors.text2}>{v.note}</T>
          <Gap h={space.sm} />
          <T v="label">{t('val.adjustments')}</T>
          {v.adjustments.map(a => <T key={a} v="small">• {a}</T>)}
          <Gap h={space.sm} />
          <T v="label">{t('val.comparables')}</T>
          {v.comparables.map(c => (
            <Row key={c.id} style={{ justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <View style={{ flex: 1 }}>
                <T v="small" color={colors.text}>{c.kind === 'completed_sale' ? t('val.sold') : t('val.asking')} · {c.condition.replace('_', ' ')} · {t('val.ageMonths', { n: c.ageMonths })}</T>
                <T v="small">{date(c.observedAt)} · {c.source}</T>
              </View>
              <View style={{ alignItems: 'flex-end' }}><T>{money(c.price, c.currency)}</T><T v="small">{t('val.adjusted', { p: money(c.adjustedPrice, c.currency) })}</T></View>
            </Row>
          ))}
        </Card>
      )) : null}
    </Screen>
  );
}
