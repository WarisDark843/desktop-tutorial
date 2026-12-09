import React from 'react';
import {
  ActivityIndicator, Modal, Pressable, ScrollView, StyleProp, StyleSheet, Switch, Text, TextInput, TextInputProps, TextStyle, View, ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '../i18n';
import { colors, minTouch, radius, space, type } from '../theme/tokens';
import { Icon, IconName } from './Icon';

// ---------- text ----------
type TV = keyof typeof type;
export function T({ v = 'body', color, style, children, ...rest }: { v?: TV; color?: string; style?: StyleProp<TextStyle>; children: React.ReactNode } & React.ComponentProps<typeof Text>) {
  return <Text {...rest} style={[type[v] as TextStyle, { color: color ?? (v === 'small' || v === 'label' ? colors.text2 : colors.text) }, style]}>{children}</Text>;
}

// ---------- layout ----------
export function Screen({ children, scroll = true, padded = true, edges }: { children: React.ReactNode; scroll?: boolean; padded?: boolean; edges?: ('top' | 'bottom')[] }) {
  const inner = <View style={[padded && { paddingHorizontal: space.lg }, { paddingBottom: space.xxl }]}>{children}</View>;
  return (
    <SafeAreaView edges={edges ?? ['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, maxWidth: 760, width: '100%', alignSelf: 'center' }}>{inner}</ScrollView>
        : <View style={{ flex: 1, maxWidth: 760, width: '100%', alignSelf: 'center' }}>{inner}</View>}
    </SafeAreaView>
  );
}
export function Card({ children, style, elevated, glow }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; elevated?: boolean; glow?: boolean }) {
  return <View style={[s.card, elevated && { backgroundColor: colors.elevated }, glow && s.glow, style]}>{children}</View>;
}
export const Row = ({ children, style, gap = space.sm }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) =>
  <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
export const Gap = ({ h = space.md }: { h?: number }) => <View style={{ height: h }} />;
export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: space.xl, marginBottom: space.sm }}>
      <T v="heading" accessibilityRole="header">{title}</T>
      {action && onAction ? <Pressable onPress={onAction} accessibilityRole="button" style={s.linkBtn}><T v="label" color={colors.accent}>{action}</T></Pressable> : null}
    </Row>
  );
}

// ---------- controls ----------
export function Button({ label, onPress, kind = 'primary', icon, disabled, loading, style, a11yHint }: {
  label: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'ghost' | 'danger'; icon?: IconName; disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle>; a11yHint?: string;
}) {
  const fg = kind === 'primary' ? colors.onAccent : kind === 'danger' ? colors.danger : kind === 'ghost' ? colors.accent : colors.text;
  return (
    <Pressable onPress={onPress} disabled={disabled || loading} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={a11yHint}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      style={({ pressed }) => [s.btn, s[`btn_${kind}`], (disabled || loading) && { opacity: 0.45 }, pressed && { opacity: 0.8 }, style]}>
      {loading ? <ActivityIndicator color={fg} /> : <Row>{icon ? <Icon name={icon} size={18} color={fg} /> : null}<T v="heading" color={fg} style={{ fontSize: 15 }}>{label}</T></Row>}
    </Pressable>
  );
}
export function IconButton({ icon, label, onPress, color = colors.text, active }: { icon: IconName; label: string; onPress: () => void; color?: string; active?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!active }} style={({ pressed }) => [s.iconBtn, active && { borderColor: colors.accent }, pressed && { opacity: 0.7 }]}>
      <Icon name={icon} color={active ? colors.accent : color} />
    </Pressable>
  );
}
export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : 'text'} accessibilityState={{ selected: !!selected }} accessibilityLabel={label}
      style={[s.chip, selected && s.chipOn]}>
      <Row gap={6}>{selected ? <Icon name="check" size={14} color={colors.onAccent} /> : icon ? <Icon name={icon} size={14} color={colors.text2} /> : null}
        <T v="label" color={selected ? colors.onAccent : colors.text}>{label}</T></Row>
    </Pressable>
  );
}
export function Segmented<K extends string>({ options, value, onChange, disabledKeys = [] }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void; disabledKeys?: K[] }) {
  return (
    <View style={s.seg} accessibilityRole="tablist">
      {options.map(o => {
        const dis = disabledKeys.includes(o.key);
        return (
          <Pressable key={o.key} onPress={() => !dis && onChange(o.key)} disabled={dis} accessibilityRole="tab" accessibilityState={{ selected: value === o.key, disabled: dis }}
            accessibilityLabel={dis ? `${o.label}, ${t('history.noData')}` : o.label} style={[s.segItem, value === o.key && s.segOn]}>
            <T v="label" numberOfLines={1} adjustsFontSizeToFit color={value === o.key ? colors.onAccent : dis ? colors.muted : colors.text} style={[{ textAlign: 'center', fontSize: options.length > 3 ? 11 : 12 }, dis ? { textDecorationLine: 'line-through' } : null]}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}
export function Field({ label, error, hint, ...p }: TextInputProps & { label: string; error?: string | null; hint?: string }) {
  return (
    <View style={{ marginBottom: space.md }}>
      <T v="label" style={{ marginBottom: 6 }}>{label}</T>
      <TextInput placeholderTextColor={colors.muted} accessibilityLabel={label} {...p}
        style={[s.input, error ? { borderColor: colors.danger } : null, p.style]} />
      {error ? <Row gap={4} style={{ marginTop: 4 }}><Icon name="warn" size={14} color={colors.danger} /><T v="small" color={colors.danger}>{error}</T></Row>
        : hint ? <T v="small" style={{ marginTop: 4 }}>{hint}</T> : null}
    </View>
  );
}
export function ToggleRow({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <Row style={{ justifyContent: 'space-between', minHeight: minTouch, paddingVertical: 6 }}>
      <View style={{ flex: 1 }}><T>{label}</T>{hint ? <T v="small">{hint}</T> : null}</View>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} trackColor={{ true: colors.accent, false: colors.borderStrong }} thumbColor={value ? colors.accent2 : colors.text2} />
    </Row>
  );
}
export function ListRow({ title, subtitle, value, onPress, icon, danger }: { title: string; subtitle?: string; value?: string; onPress?: () => void; icon?: IconName; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : 'text'} accessibilityLabel={[title, value, subtitle].filter(Boolean).join(', ')}
      style={({ pressed }) => [s.listRow, pressed && { backgroundColor: colors.elevated }]}>
      {icon ? <Icon name={icon} size={20} color={danger ? colors.danger : colors.text2} /> : null}
      <View style={{ flex: 1 }}><T color={danger ? colors.danger : colors.text}>{title}</T>{subtitle ? <T v="small">{subtitle}</T> : null}</View>
      {value ? <T v="small" color={colors.text2}>{value}</T> : null}
      {onPress ? <Icon name="chevron" size={16} color={colors.muted} /> : null}
    </Pressable>
  );
}

// ---------- provenance badges (spec §1 "transparent uncertainty") ----------
export type BadgeKind = 'demo' | 'verified' | 'provider' | 'calculated' | 'estimated' | 'unavailable' | 'stale' | 'pending' | 'warning' | 'best' | 'info';
const BADGE: Record<BadgeKind, { fg: string; bg: string; icon: IconName }> = {
  demo: { fg: colors.onAccent, bg: colors.accent2, icon: 'info' },
  verified: { fg: colors.accent, bg: 'rgba(112,227,59,0.12)', icon: 'check' },
  provider: { fg: colors.text2, bg: colors.elevated, icon: 'info' },
  calculated: { fg: colors.accent2, bg: colors.elevated, icon: 'spark' },
  estimated: { fg: colors.warn, bg: 'rgba(217,227,111,0.10)', icon: 'info' },
  unavailable: { fg: colors.muted, bg: colors.bg2, icon: 'close' },
  stale: { fg: colors.warn, bg: 'rgba(217,227,111,0.10)', icon: 'warn' },
  pending: { fg: colors.text2, bg: colors.bg2, icon: 'lock' },
  warning: { fg: colors.danger, bg: 'rgba(240,138,122,0.10)', icon: 'warn' },
  best: { fg: colors.onAccent, bg: colors.accent, icon: 'check' },
  info: { fg: colors.text2, bg: colors.elevated, icon: 'info' },
};
export function Badge({ kind, label }: { kind: BadgeKind; label: string }) {
  const b = BADGE[kind];
  return (
    <View style={[s.badge, { backgroundColor: b.bg }]} accessibilityLabel={label} accessible>
      <Icon name={b.icon} size={11} color={b.fg} strokeWidth={2.2} /><Text style={[type.label, { color: b.fg, fontSize: 11 }]}>{label}</Text>
    </View>
  );
}
export function DemoBanner({ asOf }: { asOf?: string }) {
  return (
    <View style={s.demo} accessibilityRole="alert">
      <Icon name="info" size={16} color={colors.onAccent} />
      <T v="small" color={colors.onAccent} style={{ flex: 1, fontWeight: '600' }}>{t('demo.banner', { date: asOf?.slice(0, 10) ?? '' })}</T>
    </View>
  );
}

// ---------- states (spec §3: loading, empty, offline, partial, permission-denied, error) ----------
export function StateView({ kind, title, message, actionLabel, onAction }: {
  kind: 'loading' | 'empty' | 'offline' | 'partial' | 'permission' | 'error' | 'pending'; title?: string; message?: string; actionLabel?: string; onAction?: () => void;
}) {
  if (kind === 'loading') return <View style={s.state} accessibilityLabel={t('state.loading')} accessibilityLiveRegion="polite"><ActivityIndicator color={colors.accent} size="large" /><T v="small" style={{ marginTop: space.md }}>{title ?? t('state.loading')}</T></View>;
  const icon: IconName = { empty: 'search', offline: 'offline', partial: 'warn', permission: 'lock', error: 'warn', pending: 'lock' }[kind] as IconName;
  const defTitle = { empty: t('state.empty'), offline: t('state.offline'), partial: t('state.partial'), permission: t('state.permission'), error: t('state.error'), pending: t('state.pending') }[kind];
  return (
    <View style={[s.state, kind === 'partial' && { paddingVertical: space.md, alignItems: 'flex-start' }]} accessibilityRole={kind === 'error' ? 'alert' : undefined}>
      <Row style={kind === 'partial' ? undefined : { flexDirection: 'column' }}>
        <Icon name={icon} size={kind === 'partial' ? 18 : 32} color={kind === 'error' ? colors.danger : colors.text2} />
        <T v={kind === 'partial' ? 'label' : 'heading'} style={{ textAlign: kind === 'partial' ? 'left' : 'center', marginTop: kind === 'partial' ? 0 : space.sm }}>{title ?? defTitle}</T>
      </Row>
      {message ? <T v="small" style={{ textAlign: kind === 'partial' ? 'left' : 'center', marginTop: 6 }}>{message}</T> : null}
      {actionLabel && onAction ? <Button label={actionLabel} kind="secondary" onPress={onAction} style={{ marginTop: space.md }} /> : null}
    </View>
  );
}

// ---------- sheet / dialog (no native alerts so it works everywhere) ----------
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.overlay} onPress={onClose} accessibilityLabel={t('common.close')} accessibilityRole="button" />
      <View style={s.sheet} accessibilityViewIsModal>
        <Row style={{ justifyContent: 'space-between', marginBottom: space.md }}>
          <T v="title" accessibilityRole="header" style={{ flex: 1 }}>{title}</T>
          <IconButton icon="close" label={t('common.close')} onPress={onClose} />
        </Row>
        <ScrollView style={{ maxHeight: 560 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </View>
    </Modal>
  );
}
export function Confirm({ visible, title, message, confirmLabel, danger, onConfirm, onCancel, children }: {
  visible: boolean; title: string; message: string; confirmLabel: string; danger?: boolean; onConfirm: () => void; onCancel: () => void; children?: React.ReactNode;
}) {
  return (
    <Sheet visible={visible} onClose={onCancel} title={title}>
      <T color={colors.text2}>{message}</T>
      {children}
      <Gap h={space.lg} />
      <Button label={confirmLabel} kind={danger ? 'danger' : 'primary'} onPress={onConfirm} />
      <Gap h={space.sm} />
      <Button label={t('common.cancel')} kind="ghost" onPress={onCancel} />
    </Sheet>
  );
}
export function Picker<V extends string>({ visible, title, options, value, onPick, onClose }: { visible: boolean; title: string; options: { value: V; label: string; note?: string }[]; value: V; onPick: (v: V) => void; onClose: () => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      {options.map(o => (
        <Pressable key={o.value} onPress={() => { onPick(o.value); onClose(); }} accessibilityRole="radio" accessibilityState={{ checked: o.value === value }} style={s.listRow}>
          <View style={{ flex: 1 }}><T color={o.value === value ? colors.accent : colors.text}>{o.label}</T>{o.note ? <T v="small">{o.note}</T> : null}</View>
          {o.value === value ? <Icon name="check" color={colors.accent} /> : null}
        </Pressable>
      ))}
    </Sheet>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border },
  glow: { borderColor: colors.borderStrong, shadowColor: colors.accent, shadowOpacity: 0.25, shadowRadius: 18, shadowOffset: { width: 0, height: 0 }, elevation: 6 },
  btn: { minHeight: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.lg },
  btn_primary: { backgroundColor: colors.accent },
  btn_secondary: { backgroundColor: colors.elevated, borderWidth: 1, borderColor: colors.borderStrong },
  btn_ghost: { backgroundColor: 'transparent' },
  btn_danger: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.danger },
  iconBtn: { width: minTouch, height: minTouch, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg2 },
  linkBtn: { minHeight: minTouch, justifyContent: 'center', paddingHorizontal: 4 },
  chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong, justifyContent: 'center', backgroundColor: colors.bg2 },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  seg: { flexDirection: 'row', backgroundColor: colors.bg2, borderRadius: radius.md, padding: 3, borderWidth: 1, borderColor: colors.border },
  segItem: { flex: 1, minHeight: 38, paddingHorizontal: 2, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  segOn: { backgroundColor: colors.accent },
  input: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.bg2, color: colors.text, paddingHorizontal: space.md, fontSize: 16 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingVertical: 10, paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, alignSelf: 'flex-start' },
  demo: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.accent2, paddingHorizontal: space.md, paddingVertical: 8, borderRadius: radius.md, marginTop: space.sm },
  state: { alignItems: 'center', justifyContent: 'center', paddingVertical: space.xxl, paddingHorizontal: space.lg },
  overlay: { flex: 1, backgroundColor: colors.overlay },
  sheet: { backgroundColor: colors.bg2, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.lg, paddingBottom: space.xxl, borderTopWidth: 1, borderColor: colors.borderStrong, maxWidth: 760, width: '100%', alignSelf: 'center' },
});
