// Web-only live camera (desktop browsers ignore the file-input `capture` hint, so
// "Take photo" would otherwise open the file picker). Uses getUserMedia, which is
// requested only after the user taps "Take photo". Native builds never render this.
import React, { useEffect, useRef, useState } from 'react';
import { Modal, Platform, View } from 'react-native';
import { t } from '../i18n';
import { colors, radius, space } from '../theme/tokens';
import { Button, Gap, StateView, T } from './ui';

export interface WebShot { uri: string; width: number; height: number; mimeType: string; fileSize: number }

/** True when the browser has no touch camera UI, so the file-input capture hint won't open a camera. */
export function needsLiveWebCamera(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return !coarse;
}

export function WebCamera({ visible, onClose, onShot }: { visible: boolean; onClose: () => void; onShot: (s: WebShot) => void }) {
  const videoRef = useRef<any>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [state, setState] = useState<'starting' | 'live' | 'blocked' | 'none'>('starting');

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setState('starting');
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!md?.getUserMedia) { setState('none'); return; }
    md.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false })
      .then(stream => {
        if (cancelled) { stream.getTracks().forEach(tr => tr.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play?.().catch(() => undefined); }
        setState('live');
      })
      .catch(e => setState(e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError' ? 'none' : 'blocked'));
    return () => { cancelled = true; streamRef.current?.getTracks().forEach(tr => tr.stop()); streamRef.current = null; };
  }, [visible]);

  const capture = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d')?.drawImage(v, 0, 0);
    // Canvas re-encode carries no EXIF/location metadata.
    const uri = c.toDataURL('image/jpeg', 0.85);
    onShot({ uri, width: c.width, height: c.height, mimeType: 'image/jpeg', fileSize: Math.round((uri.length - 23) * 0.75) });
  };

  if (Platform.OS !== 'web') return null;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: space.lg }}>
        <View style={{ backgroundColor: colors.bg2, borderRadius: radius.xl, padding: space.lg, borderWidth: 1, borderColor: colors.borderStrong, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
          <T v="title" accessibilityRole="header">{t('scan.camera')}</T>
          <Gap h={space.sm} />
          {state === 'blocked' ? <StateView kind="permission" title={t('scan.camBlocked')} message={t('scan.camBlockedMsg')} />
            : state === 'none' ? <StateView kind="error" title={t('scan.camNone')} message={t('scan.camNoneMsg')} />
            : (
              <View style={{ borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#000', aspectRatio: 4 / 3 }}>
                {React.createElement('video', { ref: videoRef, playsInline: true, muted: true, autoPlay: true, 'aria-label': t('scan.preview'), style: { width: '100%', height: '100%', objectFit: 'cover' } })}
                {state === 'starting' ? <View style={{ position: 'absolute', inset: 0, justifyContent: 'center' } as any}><StateView kind="loading" title={t('scan.camStarting')} /></View> : null}
              </View>
            )}
          <Gap />
          {state === 'live' ? <Button label={t('scan.capture')} icon="camera" onPress={capture} /> : null}
          <Gap h={space.sm} />
          <Button label={t('common.cancel')} kind="ghost" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}
