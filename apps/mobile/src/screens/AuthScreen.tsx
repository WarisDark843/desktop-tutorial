import React, { useState } from 'react';
import { Button, Card, Field, Gap, Segmented, StateView, T, Screen } from '../components/ui';
import { t } from '../i18n';
import { googleAuthEnabled, passwordIssues, useAuth, validateEmail } from '../state/auth';
import { colors, space } from '../theme/tokens';
import { BackHeader } from './shared';

type Mode = 'signIn' | 'register' | 'forgot' | 'reset';

export default function AuthScreen({ navigation, route }: any) {
  const auth = useAuth();
  const [mode, setMode] = useState<Mode>(route.params?.mode ?? 'signIn');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<{ email?: string; pw?: string; pw2?: string }>({});
  const [showResend, setShowResend] = useState(false);

  const done = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Tabs'));
  const submit = async () => {
    setError(null); setInfo(null);
    const fe: typeof fieldErr = {};
    if (mode !== 'reset' && !validateEmail(email)) fe.email = t('auth.errEmail');
    if ((mode === 'register' || mode === 'reset') && passwordIssues(pw).length) fe.pw = t('auth.errPw', { issues: passwordIssues(pw).join(', ') });
    if (mode === 'signIn' && !pw) fe.pw = t('auth.errPwEmpty');
    if ((mode === 'register' || mode === 'reset') && pw !== pw2) fe.pw2 = t('auth.errMatch');
    setFieldErr(fe);
    if (Object.keys(fe).length) return;
    setBusy(true);
    const r = mode === 'signIn' ? await auth.signIn(email, pw) : mode === 'register' ? await auth.signUp(email, pw) : mode === 'forgot' ? await auth.sendReset(email) : await auth.updatePassword(pw);
    setBusy(false);
    if (!r.ok) { setError(r.error); setShowResend(r.error.includes('verify')); return; }
    if (mode === 'signIn') done();
    else { setInfo(r.message ?? null); if (mode === 'register') setShowResend(true); }
  };

  return (
    <Screen>
      <BackHeader navigation={navigation} title={{ signIn: t('auth.signIn'), register: t('auth.register'), forgot: t('auth.forgot'), reset: t('auth.newPassword') }[mode]} />
      {route.params?.reason ? <Card elevated style={{ marginBottom: space.md }}><T v="small">{route.params.reason}</T></Card> : null}
      {!auth.configured ? <StateView kind="pending" title={t('auth.pendingTitle')} message={t('auth.pendingMsg')} /> : null}
      {mode === 'signIn' || mode === 'register' ? <><Segmented value={mode} onChange={m => { setMode(m); setError(null); setInfo(null); }} options={[{ key: 'signIn', label: t('auth.signIn') }, { key: 'register', label: t('auth.register') }]} /><Gap /></> : null}
      {mode !== 'reset' ? <Field label={t('auth.email')} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" error={fieldErr.email} /> : null}
      {mode !== 'forgot' ? <Field label={mode === 'reset' ? t('auth.newPassword') : t('auth.password')} value={pw} onChangeText={setPw} secureTextEntry autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'} error={fieldErr.pw} hint={mode !== 'signIn' ? t('auth.pwHint') : undefined} /> : null}
      {mode === 'register' || mode === 'reset' ? <Field label={t('auth.confirmPassword')} value={pw2} onChangeText={setPw2} secureTextEntry autoComplete="new-password" error={fieldErr.pw2} /> : null}
      {error ? <T v="small" color={colors.danger} accessibilityRole="alert" style={{ marginBottom: space.sm }}>{error}</T> : null}
      {info ? <T v="small" color={colors.accent} accessibilityLiveRegion="polite" style={{ marginBottom: space.sm }}>{info}</T> : null}
      <Button label={{ signIn: t('auth.signIn'), register: t('auth.createAccount'), forgot: t('auth.sendLink'), reset: t('auth.updatePassword') }[mode]} onPress={submit} loading={busy} disabled={!auth.configured} />
      {mode === 'signIn' || mode === 'register' ? (
        <>
          <Gap h={space.sm} />
          {googleAuthEnabled && <Button label={t('auth.google')} kind="secondary" disabled={!auth.configured} onPress={async () => { setError(null); const r = await auth.signInWithGoogle(); if (r.ok) done(); else setError(r.error); }} />}
        </>
      ) : null}
      {showResend ? <><Gap h={space.sm} /><Button label={t('auth.resend')} kind="ghost" onPress={async () => { const r = await auth.resendVerification(email); r.ok ? setInfo(r.message ?? null) : setError(r.error); }} /></> : null}
      {mode === 'signIn' ? <Button label={t('auth.forgotLink')} kind="ghost" onPress={() => { setMode('forgot'); setError(null); }} /> : null}
      {mode === 'forgot' ? <Button label={t('auth.backToSignIn')} kind="ghost" onPress={() => setMode('signIn')} /> : null}
      <Gap />
      <Button label={t('auth.continueGuest')} kind="ghost" onPress={done} />
      <T v="small" style={{ marginTop: space.md }}>{t('auth.privacyNote')}</T>
    </Screen>
  );
}
