// Dark-mode price chart (spec §4, §11): axes with units, legend, tap tooltip, gaps are
// drawn as breaks (never interpolated), and an accessible text summary.
import React, { useMemo, useState } from 'react';
import { LayoutChangeEvent, Pressable, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { dec, toNumberForPlot } from '../engine/decimal';
import type { Observation } from '../engine/types';
import { dateTime, money, shortDate } from '../i18n/format';
import { t } from '../i18n';
import { colors, space } from '../theme/tokens';
import { Row, T } from './ui';

const GAP_MS = 2 * 864e5;

export function PriceChart({ points, currency, retailerName }: { points: Observation[]; currency: string; retailerName: string }) {
  const [w, setW] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const H = 220, padL = 64, padR = 12, padT = 14, padB = 28;
  const geo = useMemo(() => {
    if (!points.length || !w) return null;
    const xs = points.map(p => Date.parse(p.observedAt));
    const ys = points.map(p => toNumberForPlot(dec(p.price)));
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    let y0 = Math.min(...ys), y1 = Math.max(...ys);
    const pad = (y1 - y0) * 0.12 || y1 * 0.02 || 1; y0 -= pad; y1 += pad;
    const X = (x: number) => padL + ((x - x0) / Math.max(1, x1 - x0)) * (w - padL - padR);
    const Y = (y: number) => padT + (1 - (y - y0) / (y1 - y0)) * (H - padT - padB);
    let d = '';
    points.forEach((p, i) => {
      const brk = i === 0 || xs[i] - xs[i - 1] > GAP_MS;
      d += `${brk ? 'M' : 'L'}${X(xs[i]).toFixed(1)},${Y(ys[i]).toFixed(1)}`;
    });
    const gaps = points.slice(1).map((p, i) => (xs[i + 1] - xs[i] > GAP_MS ? [X(xs[i]), X(xs[i + 1])] : null)).filter(Boolean) as number[][];
    const ticksY = [0, 0.5, 1].map(f => y0 + (y1 - y0) * f);
    const ticksX = [0, 0.5, 1].map(f => x0 + (x1 - x0) * f);
    return { X, Y, d, gaps, ticksY, ticksX, xs, ys };
  }, [points, w]);

  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  const pick = (x: number) => {
    if (!geo) return;
    let best = 0, bd = Infinity;
    geo.xs.forEach((v, i) => { const dd = Math.abs(geo.X(v) - x); if (dd < bd) { bd = dd; best = i; } });
    setSel(best);
  };
  const s = sel != null ? points[sel] : points[points.length - 1];
  const fmtAxis = (v: number) => (v >= 10000 ? `${Math.round(v / 1000)}k` : v >= 100 ? Math.round(v).toString() : v.toFixed(2));
  const first = points[0], last = points[points.length - 1];
  const summary = first && last ? t('chart.a11y', { n: points.length, from: shortDate(first.observedAt), to: shortDate(last.observedAt), first: money(first.price, currency), last: money(last.price, currency) }) : '';

  return (
    <View>
      <Row style={{ justifyContent: 'space-between', marginBottom: space.sm }}>
        <Row gap={6}><View style={{ width: 14, height: 3, backgroundColor: colors.accent, borderRadius: 2 }} /><T v="small">{t('chart.legend', { retailer: retailerName, currency })}</T></Row>
        {geo?.gaps.length ? <Row gap={6}><View style={{ width: 14, height: 8, backgroundColor: colors.elevated, borderWidth: 1, borderColor: colors.borderStrong, borderStyle: 'dashed' }} /><T v="small">{t('chart.gap')}</T></Row> : null}
      </Row>
      <Pressable onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={summary}
        onPress={e => pick(e.nativeEvent.locationX)} style={{ height: H }}>
        {geo ? (
          <Svg width={w} height={H}>
            {geo.gaps.map(([a, b], i) => <Rect key={i} x={a} y={padT} width={Math.max(2, b - a)} height={H - padT - padB} fill={colors.elevated} stroke={colors.borderStrong} strokeDasharray="3,3" />)}
            {geo.ticksY.map((v, i) => (
              <React.Fragment key={i}>
                <Line x1={padL} x2={w - padR} y1={geo.Y(v)} y2={geo.Y(v)} stroke={colors.border} strokeWidth={1} />
                <SvgText x={padL - 6} y={geo.Y(v) + 4} fill={colors.text2} fontSize={11} textAnchor="end">{fmtAxis(v)}</SvgText>
              </React.Fragment>
            ))}
            <SvgText x={4} y={padT + 2} fill={colors.text2} fontSize={10}>{currency}</SvgText>
            {geo.ticksX.map((v, i) => <SvgText key={i} x={geo.X(v)} y={H - 8} fill={colors.text2} fontSize={11} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}>{shortDate(new Date(v).toISOString())}</SvgText>)}
            <Line x1={padL} x2={padL} y1={padT} y2={H - padB} stroke={colors.borderStrong} />
            <Path d={geo.d} stroke={colors.accent} strokeWidth={2} fill="none" />
            {sel != null ? (
              <>
                <Line x1={geo.X(geo.xs[sel])} x2={geo.X(geo.xs[sel])} y1={padT} y2={H - padB} stroke={colors.accent2} strokeDasharray="2,3" />
                <Circle cx={geo.X(geo.xs[sel])} cy={geo.Y(geo.ys[sel])} r={5} fill={colors.bg} stroke={colors.accent} strokeWidth={2} />
              </>
            ) : null}
          </Svg>
        ) : null}
      </Pressable>
      {s ? (
        <View style={{ backgroundColor: colors.elevated, borderRadius: 10, padding: space.sm, marginTop: space.sm }} accessibilityLiveRegion="polite">
          <T v="small">{sel != null ? t('chart.selected') : t('chart.latest')}: <T v="small" color={colors.text}>{money(s.price, currency)}</T> · {dateTime(s.observedAt)} · {t('chart.source', { source: s.source })}</T>
        </View>
      ) : null}
    </View>
  );
}
