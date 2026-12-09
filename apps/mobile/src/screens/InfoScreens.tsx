import React from 'react';
import { Badge, Card, Gap, Row, StateView, T, Screen } from '../components/ui';
import { t, StringKey } from '../i18n';
import { dateTime } from '../i18n/format';
import { useApp } from '../state/AppState';
import { useAuth } from '../state/auth';
import { space } from '../theme/tokens';
import { BackHeader } from './shared';

const PAGES: Record<string, { title: StringKey; body: StringKey[] }> = {
  privacy: { title: 'legal.privacy', body: ['legal.privacy1', 'legal.privacy2', 'legal.privacy3', 'legal.privacy4', 'legal.privacy5', 'legal.draft'] },
  terms: { title: 'legal.terms', body: ['legal.terms1', 'legal.terms2', 'legal.terms3', 'legal.terms4', 'legal.draft'] },
  affiliate: { title: 'legal.affiliate', body: ['legal.aff1', 'legal.aff2'] },
  help: { title: 'legal.help', body: ['legal.help1', 'legal.help2', 'legal.help3', 'legal.help4'] },
};

export function LegalScreen({ navigation, route }: any) {
  const page = PAGES[route.params?.page] ?? PAGES.help;
  return (
    <Screen>
      <BackHeader navigation={navigation} title={t(page.title)} />
      <Card>{page.body.map(k => <T key={k} style={{ marginBottom: space.md }}>{t(k)}</T>)}</Card>
    </Screen>
  );
}

export function ProvidersScreen({ navigation }: any) {
  const { meta, api } = useApp();
  const auth = useAuth();
  if (!meta) return <Screen><BackHeader navigation={navigation} title={t('providers.title')} /><StateView kind="loading" /></Screen>;
  const rows = [...meta.providers, { category: 'auth', label: t('providers.auth'), status: auth.configured ? 'CONFIGURED' : 'PENDING' }];
  return (
    <Screen>
      <BackHeader navigation={navigation} title={t('providers.title')} />
      <T v="small">{t('providers.intro')}</T>
      <Gap />
      {rows.map(p => (
        <Card key={p.category} style={{ marginBottom: space.sm }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T v="heading">{p.label}</T>
            <Badge kind={p.status === 'DEMO' ? 'demo' : p.status === 'PENDING' ? 'pending' : 'verified'} label={p.status} />
          </Row>
          <T v="small" style={{ marginTop: 4 }}>{t(`providers.${p.status === 'DEMO' ? 'demo' : p.status === 'PENDING' ? 'pending' : 'live'}` as StringKey)}</T>
        </Card>
      ))}
      <Card elevated style={{ marginTop: space.md }}>
        <T v="label">{t('providers.coverage')}</T>
        {meta.countries.map(c => <Row key={c.code} style={{ justifyContent: 'space-between', paddingVertical: 4 }}><T>{c.name}</T><Badge kind={c.supported ? (meta.isDemo ? 'demo' : 'verified') : 'unavailable'} label={c.supported ? (meta.isDemo ? t('providers.demoCoverage') : t('providers.covered')) : t('common.noCoverage')} /></Row>)}
        <T v="small" style={{ marginTop: space.sm }}>{t('providers.asOf', { when: dateTime(meta.asOf), mode: api.mode })}</T>
      </Card>
    </Screen>
  );
}
