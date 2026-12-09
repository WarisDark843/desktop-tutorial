import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import { Image, Platform } from 'react-native';
import { Badge, Button, Card, Field, Gap, Row, StateView, T, Screen } from '../components/ui';
import type { ImageScanResult, UrlScanResult } from '../data/api';
import { t } from '../i18n';
import { useApp } from '../state/AppState';
import { colors, space } from '../theme/tokens';
import { BackHeader } from './shared';
import { needsLiveWebCamera, WebCamera } from '../components/WebCamera';

export function ScanImageScreen({ navigation }: any) {
  const { api } = useApp();
  const [denied, setDenied] = useState(false);
  const [uri, setUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<ImageScanResult | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [webCam, setWebCam] = useState(false);

  const process = async (a: { uri: string; mimeType?: string | null; fileSize?: number | null; width: number; height: number }) => {
    setBusy(true);
    try {
      const pre = await api.scanImage({ uri: a.uri, mimeType: a.mimeType, fileSize: a.fileSize, width: a.width, height: a.height });
      if (pre.status === 'invalid') { setRes(pre); return; }
      // Re-encode to drop EXIF (incl. GPS location) and cap size before anything leaves the device.
      const clean = await ImageManipulator.manipulateAsync(a.uri, a.width > 1600 ? [{ resize: { width: 1600 } }] : [], { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG });
      setUri(clean.uri);
      setRes(await api.scanImage({ uri: clean.uri, mimeType: 'image/jpeg', width: clean.width, height: clean.height }));
    } catch (e: any) { setErr(e?.message ?? t('state.error')); } finally { setBusy(false); }
  };

  const pick = async (source: 'camera' | 'library') => {
    setErr(null); setRes(null); setDenied(false);
    // Web: always a live camera view (never silently fall back to the gallery).
    if (source === 'camera' && needsLiveWebCamera()) { setWebCam(true); return; }
    try {
      // Permission requested only now, when the user chose this action (spec §6).
      if (Platform.OS !== 'web') {
        const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) { setDenied(true); return; }
      }
      // On phone browsers launchCameraAsync sets capture="environment", which opens the rear camera.
      const r = source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8, exif: false, cameraType: ImagePicker.CameraType.back })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, exif: false });
      if (r.canceled || !r.assets?.[0]) return;
      await process(r.assets[0]);
    } catch (e: any) { setErr(e?.message ?? t('state.error')); }
  };

  return (
    <Screen>
      <BackHeader navigation={navigation} title={t('scan.imageTitle')} />
      <Card><T v="small">{t('scan.imageWhy')}</T></Card>
      <Gap />
      <Row>
        <Button label={t('scan.camera')} icon="camera" onPress={() => pick('camera')} style={{ flex: 1 }} disabled={busy} />
        <Button label={t('scan.gallery')} kind="secondary" onPress={() => pick('library')} style={{ flex: 1 }} disabled={busy} />
      </Row>
      <Gap />
      {denied ? <StateView kind="permission" message={t('scan.denied')} /> : null}
      {busy ? <StateView kind="loading" title={t('scan.checking')} /> : null}
      {uri ? <Image source={{ uri }} style={{ width: '100%', height: 220, borderRadius: 16, backgroundColor: colors.bg2 }} resizeMode="contain" accessibilityLabel={t('scan.preview')} /> : null}
      {err ? <StateView kind="error" message={err} /> : null}
      {res?.status === 'invalid' ? <StateView kind="error" title={t('scan.invalid')} message={res.message} /> : null}
      {res?.status === 'provider_pending' ? (
        <Card style={{ marginTop: space.md }}>
          <Badge kind="pending" label={t('scan.pending')} />
          <T style={{ marginTop: space.sm }}>{res.message}</T>
          <T v="small" style={{ marginTop: space.sm }}>{t('scan.howItWillWork')}</T>
          <Gap />
          <Button label={t('scan.useText')} kind="secondary" onPress={() => navigation.navigate('Explore')} />
        </Card>
      ) : null}
      <T v="small" style={{ marginTop: space.lg }}>{t('scan.retention')}</T>
      <WebCamera visible={webCam} onClose={() => setWebCam(false)} onGallery={() => { setWebCam(false); pick('library'); }} onShot={shot => { setWebCam(false); process(shot); }} />
    </Screen>
  );
}

export function ScanUrlScreen({ navigation }: any) {
  const { api } = useApp();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<UrlScanResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const go = async () => {
    setBusy(true); setErr(null); setRes(null);
    try {
      const r = await api.scanUrl(url);
      if (r.status === 'matched') navigation.replace('Product', { id: r.productId, variantId: r.variantId });
      else setRes(r);
    } catch (e: any) { setErr(e?.message ?? t('state.error')); } finally { setBusy(false); }
  };
  return (
    <Screen>
      <BackHeader navigation={navigation} title={t('scan.urlTitle')} />
      <Field label={t('scan.urlLabel')} value={url} onChangeText={v => { setUrl(v); setRes(null); }} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://…" onSubmitEditing={go}
        error={res && res.status === 'invalid' ? res.message : null} />
      <Button label={t('scan.urlGo')} onPress={go} loading={busy} disabled={!url.trim()} />
      <Gap />
      {err ? <StateView kind="error" message={err} actionLabel={t('common.retry')} onAction={go} /> : null}
      {res && res.status !== 'invalid' && res.status !== 'matched' ? <StateView kind={res.status === 'unsupported_retailer' ? 'pending' : 'empty'} title={res.status === 'unsupported_retailer' ? t('scan.unsupported') : t('scan.notFound')} message={res.message} /> : null}
      <Card>
        <T v="label">{t('scan.supported')}</T>
        <T v="small" style={{ marginTop: 4 }}>{t('scan.supportedMsg')}</T>
        <Button label={t('scan.tryExample')} kind="ghost" onPress={() => setUrl('https://demo-mart-in.example/p/nw-as12-128-blk')} />
      </Card>
      <T v="small" style={{ marginTop: space.md }}>{t('scan.urlSafety')}</T>
    </Screen>
  );
}
