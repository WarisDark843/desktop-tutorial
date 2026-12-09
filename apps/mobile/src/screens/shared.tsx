import React, { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Icon } from '../components/Icon';
import { Badge, Card, IconButton, Row, T } from '../components/ui';
import type { BrowseItem } from '../data/api';
import { t } from '../i18n';
import { money } from '../i18n/format';
import { useAuth } from '../state/auth';
import { colors, radius, space } from '../theme/tokens';

export function SearchBox({ onSubmit, initial = '', autoFocus }: { onSubmit: (q: string) => void; initial?: string; autoFocus?: boolean }) {
  const [q, setQ] = useState(initial);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.bg2, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderStrong, paddingLeft: space.md, minHeight: 52 }}>
      <Icon name="search" color={colors.text2} />
      <TextInput value={q} onChangeText={setQ} placeholder={t('search.placeholder')} placeholderTextColor={colors.muted} autoFocus={autoFocus}
        returnKeyType="search" onSubmitEditing={() => q.trim() && onSubmit(q.trim())} accessibilityLabel={t('search.placeholder')}
        style={{ flex: 1, color: colors.text, fontSize: 16, minHeight: 48 }} />
      {q ? <Pressable onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel={t('search.clear')} style={{ padding: 12 }}><Icon name="close" size={18} color={colors.text2} /></Pressable> : null}
      <Pressable onPress={() => q.trim() && onSubmit(q.trim())} accessibilityRole="button" accessibilityLabel={t('search.go')} style={{ backgroundColor: colors.accent, borderRadius: radius.md, margin: 4, paddingHorizontal: 14, minHeight: 44, justifyContent: 'center' }}>
        <T v="label" color={colors.onAccent}>{t('search.go')}</T>
      </Pressable>
    </View>
  );
}

export function ProductTile({ item, onPress, demo }: { item: BrowseItem; onPress: () => void; demo: boolean }) {
  const p = item.product;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${p.brand} ${p.name}`}>
      <Card style={{ marginBottom: space.md }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <T v="heading">{p.name}</T>
            <T v="small">{p.brand} · {p.modelNumber}</T>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            {item.fromPrice ? <><T v="small">{t('explore.from')}</T><T v="heading" color={colors.accent2}>{money(item.fromPrice, item.fromCurrency)}</T></> : <T v="small">{t('common.noPrice')}</T>}
          </View>
        </Row>
        <Row gap={6} style={{ marginTop: space.sm, flexWrap: 'wrap' }}>
          {demo ? <Badge kind="demo" label="DEMO" /> : null}
          {item.matchKind ? <Badge kind="info" label={item.matchKind} /> : null}
          {item.offerCount ? <Badge kind="provider" label={t('explore.offers', { n: item.offerCount, c: item.countries.join(' ') })} /> : null}
          {item.fromPrice ? <Badge kind="estimated" label={t('offer.converted')} /> : null}
        </Row>
      </Card>
    </Pressable>
  );
}

/** Gate for registered-user features (spec §2, §5). */
export function useGate(navigation: any) {
  const auth = useAuth();
  return (feature: string, run: () => void) => {
    if (auth.configured && !auth.session) navigation.navigate('Auth', { reason: t('gate.reason', { feature }) });
    else run();
  };
}

export function LocalOnlyNote() {
  const auth = useAuth();
  const msg = auth.configured ? (auth.session ? t('saved.synced') : null) : t('saved.localOnly');
  if (!msg) return null;
  return <Row gap={6} style={{ marginVertical: space.sm }}><Icon name="lock" size={14} color={colors.text2} /><T v="small" style={{ flex: 1 }}>{msg}</T></Row>;
}

export function BackHeader({ navigation, title, right }: { navigation: any; title: string; right?: React.ReactNode }) {
  return (
    <Row style={{ marginTop: space.sm, marginBottom: space.md, justifyContent: 'space-between' }}>
      <Row style={{ flex: 1 }}>
        <IconButton icon="back" label={t('common.back')} onPress={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Tabs'))} />
        <T v="title" accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>{title}</T>
      </Row>
      {right}
    </Row>
  );
}
