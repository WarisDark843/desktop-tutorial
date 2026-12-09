import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Icon } from '../components/Icon';
import { Badge, Button, Card, Confirm, Gap, Row, Segmented, StateView, T, Screen } from '../components/ui';
import { t } from '../i18n';
import { dateTime, money } from '../i18n/format';
import { useApp } from '../state/AppState';
import { useAuth } from '../state/auth';
import { colors, space } from '../theme/tokens';
import { LocalOnlyNote } from './shared';

type Tab = 'watchlist' | 'comparisons' | 'alerts' | 'history';

export default function SavedScreen({ navigation }: any) {
  const app = useApp();
  const auth = useAuth();
  const [tab, setTab] = useState<Tab>('watchlist');
  const [sel, setSel] = useState<string[]>([]);
  const [confirmDel, setConfirmDel] = useState(false);
  const [prices, setPrices] = useState<Record<string, string | null>>({});
  useEffect(() => setSel([]), [tab]);
  useEffect(() => {
    Promise.all(app.watchlist.map(w => app.api.latestPrice(w.variantId, w.currency).then(r => [w.variantId, r?.converted ?? null] as const))).then(e => setPrices(Object.fromEntries(e))).catch(() => undefined);
  }, [app.watchlist, app.api]);

  if (auth.configured && !auth.session) {
    return (
      <Screen>
        <T v="title" style={{ marginTop: space.md }}>{t('tab.saved')}</T>
        <StateView kind="permission" title={t('saved.signInTitle')} message={t('saved.signInMsg')} actionLabel={t('auth.signIn')} onAction={() => navigation.navigate('Auth')} />
      </Screen>
    );
  }
  const toggle = (id: string) => setSel(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]));
  const ids = tab === 'watchlist' ? app.watchlist.map(w => w.variantId) : tab === 'comparisons' ? app.comparisons.map(c => c.id) : tab === 'alerts' ? app.alerts.map(a => a.id) : [];
  const doDelete = () => {
    if (tab === 'watchlist') app.removeWatch(sel);
    if (tab === 'comparisons') app.removeComparisons(sel);
    if (tab === 'alerts') app.deleteAlerts(sel);
    setSel([]); setConfirmDel(false);
  };

  return (
    <Screen>
      <T v="title" accessibilityRole="header" style={{ marginTop: space.md, marginBottom: space.md }}>{t('tab.saved')}</T>
      <Segmented value={tab} onChange={setTab} options={[
        { key: 'watchlist', label: `${t('saved.watchlist')} (${app.watchlist.length})` }, { key: 'comparisons', label: `${t('saved.comparisons')} (${app.comparisons.length})` },
        { key: 'alerts', label: `${t('saved.alerts')} (${app.alerts.length})` }, { key: 'history', label: t('saved.history') },
      ]} />
      <LocalOnlyNote />
      {ids.length ? (
        <Row style={{ justifyContent: 'space-between', marginVertical: space.sm }}>
          <Pressable onPress={() => setSel(sel.length === ids.length ? [] : ids)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
            <T v="label" color={colors.accent}>{sel.length === ids.length ? t('saved.selectNone') : t('saved.selectAll')}</T>
          </Pressable>
          {sel.length ? (
            <Row>
              {tab === 'alerts' ? <><Button label={t('saved.pause')} kind="secondary" icon="pause" onPress={() => { app.setAlertsPaused(sel, true); setSel([]); }} />
                <Button label={t('saved.resume')} kind="secondary" icon="play" onPress={() => { app.setAlertsPaused(sel, false); setSel([]); }} /></> : null}
              <Button label={t('saved.delete', { n: sel.length })} kind="danger" icon="trash" onPress={() => setConfirmDel(true)} />
            </Row>
          ) : null}
        </Row>
      ) : null}

      {tab === 'watchlist' && (app.watchlist.length === 0 ? <StateView kind="empty" title={t('saved.watchEmpty')} message={t('saved.watchEmptyMsg')} actionLabel={t('tab.explore')} onAction={() => navigation.navigate('Explore')} /> :
        app.watchlist.map(w => (
          <SelectableCard key={w.variantId} selected={sel.includes(w.variantId)} onToggle={() => toggle(w.variantId)} onOpen={() => navigation.navigate('Product', { id: w.productId, variantId: w.variantId })}>
            <T v="heading">{w.name}</T>
            <T v="small">{t('saved.now', { price: prices[w.variantId] ? money(prices[w.variantId], w.currency) : t('common.noPrice') })} · {t('saved.added', { price: w.priceAtAdd ? money(w.priceAtAdd, w.currency) : '—', when: dateTime(w.addedAt) })}</T>
          </SelectableCard>
        )))}

      {tab === 'comparisons' && (app.comparisons.length === 0 ? <StateView kind="empty" title={t('saved.compEmpty')} message={t('saved.compEmptyMsg')} /> :
        app.comparisons.map(c => (
          <SelectableCard key={c.id} selected={sel.includes(c.id)} onToggle={() => toggle(c.id)} onOpen={() => navigation.navigate('Product', { id: c.productId, variantId: c.variantId, sort: c.sort })}>
            <T v="heading">{c.name}</T>
            <T v="small">{t('saved.compMeta', { dest: c.destination, cur: c.currency, when: dateTime(c.savedAt) })}</T>
          </SelectableCard>
        )))}

      {tab === 'alerts' && (
        <>
          <Card elevated style={{ marginBottom: space.md }}><T v="small">{t('alerts.timing')}</T></Card>
          {app.alerts.length === 0 ? <StateView kind="empty" title={t('saved.alertsEmpty')} message={t('saved.alertsEmptyMsg')} /> :
            app.alerts.map(a => (
              <SelectableCard key={a.id} selected={sel.includes(a.id)} onToggle={() => toggle(a.id)} onOpen={() => navigation.navigate('AlertEditor', { alertId: a.id })}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T v="heading" style={{ flex: 1 }}>{a.name}</T>
                  {a.paused ? <Badge kind="unavailable" label={t('alerts.paused')} /> : <Badge kind="verified" label={t('alerts.active')} />}
                </Row>
                <T v="small">{a.type === 'price_target' ? t('alerts.descTarget', { p: money(a.targetPrice ?? null, a.currency) }) : a.type === 'percent_drop' ? t('alerts.descPct', { pct: a.percent ?? '', base: money(a.baselinePrice ?? null, a.currency) }) : t('alerts.descStock')}</T>
                <Row gap={space.md} style={{ marginTop: 6 }}>
                  <Pressable onPress={() => app.setAlertsPaused([a.id], !a.paused)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
                    <Row gap={4}><Icon name={a.paused ? 'play' : 'pause'} size={16} color={colors.accent} /><T v="label" color={colors.accent}>{a.paused ? t('saved.resume') : t('saved.pause')}</T></Row>
                  </Pressable>
                  <Pressable onPress={() => navigation.navigate('AlertEditor', { alertId: a.id })} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
                    <Row gap={4}><Icon name="edit" size={16} color={colors.accent} /><T v="label" color={colors.accent}>{t('common.edit')}</T></Row>
                  </Pressable>
                </Row>
              </SelectableCard>
            ))}
        </>
      )}

      {tab === 'history' && (app.alertHistory.length === 0
        ? <StateView kind="empty" title={t('saved.historyEmpty')} message={t('saved.historyEmptyMsg')} />
        : app.alertHistory.map(e => <Card key={e.id} style={{ marginBottom: space.sm }}><T>{e.name}</T><T v="small">{e.message} · {dateTime(e.at)}</T></Card>))}

      <Confirm visible={confirmDel} title={t('saved.confirmDelTitle')} message={t('saved.confirmDelMsg', { n: sel.length })} confirmLabel={t('saved.delete', { n: sel.length })} danger onConfirm={doDelete} onCancel={() => setConfirmDel(false)} />
    </Screen>
  );
}

function SelectableCard({ children, selected, onToggle, onOpen }: { children: React.ReactNode; selected: boolean; onToggle: () => void; onOpen: () => void }) {
  return (
    <Card style={[{ marginBottom: space.sm, flexDirection: 'row', gap: space.md, alignItems: 'center' }, selected && { borderColor: colors.accent }]}>
      <Pressable onPress={onToggle} accessibilityRole="checkbox" accessibilityState={{ checked: selected }} accessibilityLabel={t('saved.select')} hitSlop={8}
        style={{ width: 26, height: 26, borderRadius: 6, borderWidth: 2, borderColor: selected ? colors.accent : colors.borderStrong, backgroundColor: selected ? colors.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {selected ? <Icon name="check" size={16} color={colors.onAccent} /> : null}
      </Pressable>
      <Pressable onPress={onOpen} accessibilityRole="button" style={{ flex: 1 }}>{children}</Pressable>
      <Icon name="chevron" size={16} color={colors.muted} />
    </Card>
  );
}
export { View, Gap };
