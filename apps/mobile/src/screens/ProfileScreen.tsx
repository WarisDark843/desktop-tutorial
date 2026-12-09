import * as Clipboard from 'expo-clipboard';
import React, { useState } from 'react';
import { Platform } from 'react-native';
import { Badge, Button, Card, Confirm, Field, Gap, ListRow, Picker, Row, SectionHeader, Sheet, T, Screen, ToggleRow } from '../components/ui';
import { LANGUAGES, t } from '../i18n';
import { useApp } from '../state/AppState';
import { useAuth } from '../state/auth';
import { colors, space } from '../theme/tokens';

export default function ProfileScreen({ navigation }: any) {
  const app = useApp();
  const auth = useAuth();
  const { prefs, setPrefs, meta } = app;
  const [picker, setPicker] = useState<null | 'country' | 'currency' | 'language' | 'destination'>(null);
  const [signOut, setSignOut] = useState(false);
  const [del, setDel] = useState(false);
  const [delPw, setDelPw] = useState('');
  const [delMsg, setDelMsg] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const countryName = (c: string) => meta?.countries.find(x => x.code === c)?.name ?? c;
  const exportJson = JSON.stringify({ exportedAt: new Date().toISOString(), account: auth.email, prefs, watchlist: app.watchlist, comparisons: app.comparisons, alerts: app.alerts, alertHistory: app.alertHistory }, null, 2);

  return (
    <Screen>
      <T v="title" accessibilityRole="header" style={{ marginTop: space.md }}>{t('tab.profile')}</T>
      <Card style={{ marginTop: space.md }} glow={!!auth.session}>
        {auth.session ? (
          <>
            <Row style={{ justifyContent: 'space-between' }}><T v="heading">{auth.email}</T><Badge kind="verified" label={t('profile.signedIn')} /></Row>
            <T v="small" style={{ marginTop: 4 }}>{t('profile.syncOn')}</T>
          </>
        ) : (
          <>
            <Row style={{ justifyContent: 'space-between' }}><T v="heading">{t('profile.guest')}</T><Badge kind="info" label={t('profile.guestBadge')} /></Row>
            <T v="small" style={{ marginTop: 4 }}>{auth.configured ? t('profile.guestMsg') : t('profile.authPending')}</T>
            <Gap h={space.sm} />
            <Button label={t('auth.signInOrRegister')} onPress={() => navigation.navigate('Auth')} />
          </>
        )}
      </Card>

      <SectionHeader title={t('profile.region')} />
      <Card style={{ paddingVertical: 4 }}>
        <ListRow title={t('profile.country')} value={countryName(prefs.country)} onPress={() => setPicker('country')} icon="globe" />
        <ListRow title={t('profile.currency')} value={prefs.currency} onPress={() => setPicker('currency')} />
        <ListRow title={t('profile.language')} value={LANGUAGES.find(l => l.code === prefs.language)?.name} onPress={() => setPicker('language')} />
        <ListRow title={t('profile.destination')} value={countryName(prefs.destination)} subtitle={t('profile.destinationHint')} onPress={() => setPicker('destination')} />
      </Card>

      <SectionHeader title={t('profile.notifications')} />
      <Card>
        <ToggleRow label={t('profile.priceAlerts')} value={prefs.notifications} hint={Platform.OS === 'web' ? t('profile.pushWeb') : t('profile.pushHint')} onChange={v => setPrefs({ notifications: v })} />
        <ListRow title={t('profile.manageAlerts')} onPress={() => navigation.navigate('Saved')} icon="bell" />
      </Card>

      <SectionHeader title={t('profile.privacy')} />
      <Card>
        <ToggleRow label={t('profile.analytics')} value={prefs.analytics} onChange={v => setPrefs({ analytics: v })} hint={t('profile.analyticsHint')} />
        <ListRow title={t('profile.export')} onPress={() => setExportOpen(true)} />
        <ListRow title={t('profile.clear')} onPress={() => setClearOpen(true)} />
      </Card>

      {auth.session ? (
        <>
          <SectionHeader title={t('profile.security')} />
          <Card>
            <ListRow title={t('profile.changePassword')} icon="lock" onPress={() => navigation.navigate('Auth', { mode: 'reset' })} />
            <ListRow title={t('profile.signOut')} onPress={() => setSignOut(true)} />
            <ListRow title={t('profile.delete')} danger icon="trash" onPress={() => setDel(true)} />
          </Card>
        </>
      ) : null}

      <SectionHeader title={t('profile.about')} />
      <Card>
        <ListRow title={t('profile.sources')} subtitle={t('profile.sourcesHint')} onPress={() => navigation.navigate('Providers')} />
        <ListRow title={t('legal.help')} onPress={() => navigation.navigate('Legal', { page: 'help' })} />
        <ListRow title={t('legal.privacy')} onPress={() => navigation.navigate('Legal', { page: 'privacy' })} />
        <ListRow title={t('legal.terms')} onPress={() => navigation.navigate('Legal', { page: 'terms' })} />
        <ListRow title={t('legal.affiliate')} onPress={() => navigation.navigate('Legal', { page: 'affiliate' })} />
      </Card>
      <T v="small" style={{ marginTop: space.md, textAlign: 'center' }}>PRICEX 1.0.0 · {app.api.mode === 'demo' ? t('profile.demoBuild') : t('profile.apiBuild')}</T>

      <Picker visible={picker === 'country'} title={t('profile.country')} value={prefs.country} onClose={() => setPicker(null)} onPick={v => setPrefs({ country: v })}
        options={(meta?.countries ?? []).map(c => ({ value: c.code, label: `${c.name} (${c.code})`, note: c.supported ? undefined : t('common.noCoverage') }))} />
      <Picker visible={picker === 'destination'} title={t('profile.destination')} value={prefs.destination} onClose={() => setPicker(null)} onPick={v => setPrefs({ destination: v })}
        options={(meta?.countries ?? []).map(c => ({ value: c.code, label: `${c.name} (${c.code})` }))} />
      <Picker visible={picker === 'currency'} title={t('profile.currency')} value={prefs.currency} onClose={() => setPicker(null)} onPick={v => setPrefs({ currency: v })}
        options={(meta?.currencies ?? []).map(c => ({ value: c, label: c }))} />
      <Picker visible={picker === 'language'} title={t('profile.language')} value={prefs.language} onClose={() => setPicker(null)} onPick={v => setPrefs({ language: v })}
        options={LANGUAGES.map(l => ({ value: l.code, label: l.name, note: t('profile.moreLanguages') }))} />

      <Confirm visible={signOut} title={t('profile.signOutTitle')} message={t('profile.signOutMsg')} confirmLabel={t('profile.signOut')}
        onCancel={() => setSignOut(false)} onConfirm={async () => { setSignOut(false); await auth.signOut(); await app.clearPersonalData(); }} />
      <Confirm visible={del} title={t('profile.deleteTitle')} message={t('profile.deleteMsg')} confirmLabel={t('profile.deleteConfirm')} danger
        onCancel={() => { setDel(false); setDelMsg(null); setDelPw(''); }}
        onConfirm={async () => {
          const r = await auth.deleteAccount(delPw);
          if (r.ok) { setDel(false); await app.clearPersonalData(); } else setDelMsg(r.error);
        }}>
        <Gap />
        <Field label={t('profile.deletePw')} secureTextEntry value={delPw} onChangeText={setDelPw} error={delMsg} autoComplete="current-password" />
      </Confirm>
      <Confirm visible={clearOpen} title={t('profile.clearTitle')} message={t('profile.clearMsg')} confirmLabel={t('profile.clear')} danger onCancel={() => setClearOpen(false)} onConfirm={async () => { setClearOpen(false); await app.clearPersonalData(); }} />
      <Sheet visible={exportOpen} onClose={() => { setExportOpen(false); setCopied(false); }} title={t('profile.export')}>
        <T v="small">{t('profile.exportMsg')}</T>
        <Gap h={space.sm} />
        <Button label={copied ? t('common.copied') : t('common.copy')} icon={copied ? 'check' : undefined} onPress={() => Clipboard.setStringAsync(exportJson).then(() => setCopied(true)).catch(() => undefined)} />
        <Gap h={space.sm} />
        <T v="small" selectable style={{ fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', color: colors.text2 }}>{exportJson}</T>
      </Sheet>
    </Screen>
  );
}
