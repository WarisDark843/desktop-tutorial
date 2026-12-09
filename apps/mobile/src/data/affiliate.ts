// Affiliate links (commission on "Buy now"). IDs come from build-time config, never hardcoded,
// so the owner can add or change programs without code changes:
//   EXPO_PUBLIC_AFFILIATE_AMAZON_IN=yourtag-21   (Amazon Associates India tracking ID)
//   EXPO_PUBLIC_AFFILIATE_AMAZON_US=yourtag-20   EXPO_PUBLIC_AFFILIATE_AMAZON_UK=yourtag-21
//   EXPO_PUBLIC_AFFILIATE_AMAZON_DE=yourtag-21   EXPO_PUBLIC_AFFILIATE_AMAZON_JP=yourtag-22
//   EXPO_PUBLIC_AFFILIATE_FLIPKART=youraffid     (Flipkart Affiliate ID)
// Only exact retailer domains get a tag; every other link is opened unchanged (and the UI says so).

interface Program { hosts: string[]; param: string; id: string | undefined }

const env = process.env;
export const PROGRAMS: Program[] = [
  { hosts: ['amazon.in'], param: 'tag', id: env.EXPO_PUBLIC_AFFILIATE_AMAZON_IN },
  { hosts: ['amazon.com'], param: 'tag', id: env.EXPO_PUBLIC_AFFILIATE_AMAZON_US },
  { hosts: ['amazon.co.uk'], param: 'tag', id: env.EXPO_PUBLIC_AFFILIATE_AMAZON_UK },
  { hosts: ['amazon.de'], param: 'tag', id: env.EXPO_PUBLIC_AFFILIATE_AMAZON_DE },
  { hosts: ['amazon.co.jp'], param: 'tag', id: env.EXPO_PUBLIC_AFFILIATE_AMAZON_JP },
  { hosts: ['flipkart.com'], param: 'affid', id: env.EXPO_PUBLIC_AFFILIATE_FLIPKART },
];

const ID_OK = /^[A-Za-z0-9._-]{2,64}$/;

/** Adds the owner's affiliate ID to a retailer URL when a program is configured for that host. */
export function withAffiliate(url: string, programs: Program[] = PROGRAMS): { url: string; affiliate: boolean } {
  let u: URL;
  try { u = new URL(url); } catch { return { url, affiliate: false }; }
  if (u.protocol !== 'https:') return { url, affiliate: false };
  const host = u.hostname.toLowerCase();
  const p = programs.find(p => p.id && ID_OK.test(p.id) && p.hosts.some(h => host === h || host.endsWith('.' + h)));
  if (!p) return { url, affiliate: false };
  u.searchParams.set(p.param, p.id!);
  return { url: u.toString(), affiliate: true };
}
