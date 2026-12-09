// Exact decimal arithmetic on BigInt (spec §17: never binary floating point for money).
const SCALE = 12;
const F = 10n ** BigInt(SCALE);

export type Dec = { readonly v: bigint };

export function dec(s: string | number | bigint): Dec {
  if (typeof s === 'bigint') return { v: s * F };
  if (typeof s === 'number') {
    if (!Number.isInteger(s)) throw new Error('Use strings for non-integer amounts');
    return { v: BigInt(s) * F };
  }
  const m = /^(-)?(\d+)(?:\.(\d+))?$/.exec(s.trim());
  if (!m) throw new Error(`Invalid decimal: ${s}`);
  const frac = (m[3] ?? '').padEnd(SCALE, '0').slice(0, SCALE);
  const v = BigInt(m[2]) * F + BigInt(frac || '0');
  return { v: m[1] ? -v : v };
}

export const add = (a: Dec, b: Dec): Dec => ({ v: a.v + b.v });
export const sub = (a: Dec, b: Dec): Dec => ({ v: a.v - b.v });
export const mul = (a: Dec, b: Dec): Dec => ({ v: divRound(a.v * b.v, F) });
export const div = (a: Dec, b: Dec): Dec => {
  if (b.v === 0n) throw new Error('Division by zero');
  return { v: divRound(a.v * F, b.v) };
};
export const cmp = (a: Dec, b: Dec) => (a.v < b.v ? -1 : a.v > b.v ? 1 : 0);
export const ZERO: Dec = { v: 0n };

function divRound(n: bigint, d: bigint): bigint {
  // half-even rounding of n/d
  const neg = (n < 0n) !== (d < 0n);
  const an = n < 0n ? -n : n;
  const ad = d < 0n ? -d : d;
  let q = an / ad;
  const r = an % ad;
  if (r * 2n > ad || (r * 2n === ad && q % 2n === 1n)) q += 1n;
  return neg ? -q : q;
}

export function quantize(a: Dec, places: number): Dec {
  const unit = 10n ** BigInt(SCALE - places);
  return { v: divRound(a.v, unit) * unit };
}

export function toFixed(a: Dec, places: number): string {
  const q = quantize(a, places);
  const neg = q.v < 0n;
  const abs = neg ? -q.v : q.v;
  const int = abs / F;
  const frac = (abs % F).toString().padStart(SCALE, '0').slice(0, places);
  return `${neg ? '-' : ''}${int}${places ? '.' + frac : ''}`;
}

/** Lossy: ONLY for chart pixel positions, never for money math or display. */
export const toNumberForPlot = (a: Dec) => Number(a.v) / Number(F);
