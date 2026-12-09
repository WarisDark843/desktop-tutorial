// Externalised user-facing strings (spec §20). Add a locale by adding a dictionary with the same keys.
import { I18nManager } from 'react-native';
import en from './en';

export type StringKey = keyof typeof en;
const dictionaries: Record<string, Partial<Record<StringKey, string>>> = { en };
let current = 'en';

export const LANGUAGES = [{ code: 'en', name: 'English', rtl: false }];

export function setLanguage(code: string) {
  current = dictionaries[code] ? code : 'en';
  const rtl = LANGUAGES.find(l => l.code === current)?.rtl ?? false;
  if (I18nManager.isRTL !== rtl) I18nManager.allowRTL(rtl); // RTL-ready; takes effect on next app start
}

export function t(key: StringKey, vars?: Record<string, string | number>): string {
  let s = dictionaries[current]?.[key] ?? en[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}
