'use client';
import { useSyncExternalStore } from 'react';

export type Lang = 'zh-cn' | 'zh-tw' | 'en' | 'ja';

export const LANGS: { code: Lang; label: string; short: string }[] = [
  { code: 'zh-cn', label: '简体中文', short: '简' },
  { code: 'zh-tw', label: '繁體中文', short: '繁' },
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'ja', label: '日本語', short: '日' },
];

function normalize(v: string | null): Lang {
  if (v === 'zh-tw' || v === 'en' || v === 'ja' || v === 'zh-cn') return v;
  return 'zh-cn';
}

export function getLang(): Lang {
  if (typeof window === 'undefined') return 'zh-cn';
  try { return normalize(window.localStorage.getItem('tk_lang')); } catch (e) { return 'zh-cn'; }
}

export function setLang(code: Lang) {
  try { window.localStorage.setItem('tk_lang', code); } catch (e) {}
  try { document.documentElement.lang = code === 'zh-cn' ? 'zh-CN' : code === 'zh-tw' ? 'zh-TW' : code; } catch (e) {}
  try { window.dispatchEvent(new Event('tk-lang')); } catch (e) {}
}

function subscribe(cb: () => void) {
  const handler = () => cb();
  window.addEventListener('tk-lang', handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener('tk-lang', handler);
    window.removeEventListener('storage', handler);
  };
}

export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang, () => 'zh-cn' as Lang);
}