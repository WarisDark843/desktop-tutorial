import * as Notifications from 'expo-notifications';
import React, { useState } from 'react';
import { Platform } from 'react-native';
import { Button, Card, Field, Gap, Segmented, T, Screen, Confirm } from '../components/ui';
import { t } from '../i18n';
import { money } from '../i18n/format';
import { AlertRule, useApp } from '../state/AppState';
import { colors, space } from '../theme/tokens';
import { BackHeader } from './shared';

export default function AlertEditorScreen({ navigation, route }: any) {
  const app = useApp();
  const existing = route.params?.alertId ? app.alerts.find(a => a.id === route.params.alertId) : undefined;
  const base = existing ?? { productId: route.params.productId, variantId: route.params.variantId, name: route.params.name, currency: route.params.currency, baselinePrice: route.params.baseline };
  const [type, setType] = useState<AlertRule['type']>(existing?.type ?? 'price_target');
  const [target, setTarget] = useState(existing?.targetPrice ?? '');
  const [pct, setPct] = useState(existing?.percent ?? '10');
  const [err, setErr] = useState<string | null>(null);
  const [askPush, setAskPush] = useState(false);
  const [del, setDel] = useState(false);

  const validate = () => {
    if (type === 'price_target' && !/^\d+(\.\d{1,2})?$/.test(target)) return t('alerts.errTarget');
    if (type === 'price_target' && Number(target) <= 0) return t('alerts.errTarget');
    if (type === 'percent_drop') {
      if (!/^\d+(\.\d+)?$/.test(pct) || Number(pct) <= 0 || Number(pct) >= 100) return t('alerts.errPct');
      if (!base.baselinePrice) return t('alerts.errBaseline');
    }
    return null;
  };
  const save = () => {
    const e = validate();
    if (e) { setErr(e); return; }
    const r = app.upsertAlert({ id: existing?.id, productId: base.productId, variantId: base.variantId, name: base.name, currency: base.currency, type,
      targetPrice: type === 'price_target' ? target : undefined, percent: type === 'percent_drop' ? pct : undefined, baselinePrice: base.baselinePrice });
    if (!r.ok) { setErr(r.error ?? t('state.error')); return; }
    // Contextual push-permission request (spec §11): only when the first alert is created, never at launch.
    if (Platform.OS !== 'web' && !app.prefs.notifications) setAskPush(true); else navigation.goBack();
  };

  return (
    <Screen>
      <BackHeader navigation={navigation} title={existing ? t('alerts.edit') : t('alerts.new')} />
      <T v="heading">{base.name}</T>
      <T v="small">{base.baselinePrice ? t('alerts.current', { p: money(base.baselinePrice, base.currency) }) : t('alerts.noCurrent')}</T>
      <Gap />
      <Segmented value={type} onChange={x => { setType(x); setErr(null); }} options={[{ key: 'price_target', label: t('alerts.target') }, { key: 'percent_drop', label: t('alerts.percent') }, { key: 'back_in_stock', label: t('alerts.stock') }]} />
      <Gap />
      {type === 'price_target' ? <Field label={t('alerts.targetLabel', { c: base.currency })} keyboardType="decimal-pad" value={target} onChangeText={v => { setTarget(v); setErr(null); }} hint={t('alerts.targetHint')} /> : null}
      {type === 'percent_drop' ? <Field label={t('alerts.pctLabel')} keyboardType="decimal-pad" value={pct} onChangeText={v => { setPct(v); setErr(null); }} hint={t('alerts.pctHint', { base: money(base.baselinePrice ?? null, base.currency) })} /> : null}
      {type === 'back_in_stock' ? <T v="small">{t('alerts.stockHint')}</T> : null}
      {err ? <T v="small" color={colors.danger} accessibilityRole="alert">{err}</T> : null}
      <Card elevated style={{ marginVertical: space.md }}><T v="small">{t('alerts.timing')}</T><T v="small" style={{ marginTop: 4 }}>{t('alerts.cooldown')}</T></Card>
      <Button label={existing ? t('common.save') : t('alerts.create')} onPress={save} />
      {existing ? <><Gap h={space.sm} /><Button label={existing.paused ? t('saved.resume') : t('saved.pause')} kind="secondary" onPress={() => { app.setAlertsPaused([existing.id], !existing.paused); navigation.goBack(); }} />
        <Gap h={space.sm} /><Button label={t('common.delete')} kind="danger" onPress={() => setDel(true)} /></> : null}

      <Confirm visible={askPush} title={t('alerts.pushTitle')} message={t('alerts.pushMsg')} confirmLabel={t('alerts.pushAllow')}
        onCancel={() => { setAskPush(false); navigation.goBack(); }}
        onConfirm={async () => {
          setAskPush(false);
          try { const res = await Notifications.requestPermissionsAsync(); app.setPrefs({ notifications: res.granted }); } catch { /* not available */ }
          navigation.goBack();
        }} />
      <Confirm visible={del} title={t('alerts.deleteTitle')} message={t('alerts.deleteMsg')} confirmLabel={t('common.delete')} danger onCancel={() => setDel(false)} onConfirm={() => { app.deleteAlerts([existing!.id]); navigation.goBack(); }} />
    </Screen>
  );
}
