'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useLang, getLang, type Lang } from '@/lib/i18n';
import { EN, JA, PATTERNS } from '@/lib/langDict';
import { TW_MAP, TW_PHRASES, TW_CHAR_FROM, TW_CHAR_TO } from '@/lib/twDict';

// 原文记录（跨语言切换保留，避免把已译文误当原文）
const originals = new WeakMap<Text, string>();
const applied = new WeakMap<Text, string>();
const origAttr = new WeakMap<Element, string>();
const appliedAttr = new WeakMap<Element, string>();
// 被翻译改动过的节点/属性，切回简体时用于还原
const touchedNodes = new Set<Text>();
const touchedAttrs = new Set<Element>();

// 单字繁简兜底表
const TW_CHAR: Record<string, string> = {};
for (let i = 0; i < TW_CHAR_FROM.length; i++) TW_CHAR[TW_CHAR_FROM[i]] = TW_CHAR_TO[i];

/** 简体 → 繁體（静态数据，同步完成，无网络等待） */
function toTW(s: string): string {
  const hit = TW_MAP[s];
  if (hit !== undefined) return hit;
  if (!/[\u4e00-\u9fff]/.test(s)) return s;
  let out = s;
  for (let i = 0; i < TW_PHRASES.length; i++) {
    const p = TW_PHRASES[i];
    if (out.indexOf(p[0]) !== -1) out = out.split(p[0]).join(p[1]);
  }
  let res = '';
  for (const ch of out) res += TW_CHAR[ch] ?? ch;
  return res;
}

function translateCore(core: string, lang: Lang): string {
  if (!core) return core;
  if (lang === 'zh-cn') return core;
  if (lang === 'zh-tw') return toTW(core);
  const dict = lang === 'en' ? EN : JA;
  const hit = dict[core];
  if (hit !== undefined) return hit;
  // 纯数字/英文/符号不处理
  if (!/[\u4e00-\u9fff]/.test(core)) return core;
  for (let i = 0; i < PATTERNS.length; i++) {
    const p = PATTERNS[i];
    if (p.re.test(core)) {
      return core.replace(p.re, (m, ...groups) => {
        let repl = lang === 'en' ? p.en : p.ja;
        groups.forEach((g, idx) => {
          if (typeof g !== 'string') return;
          const sub = dict[g];
          repl = repl.split('$' + (idx + 1)).join(sub !== undefined ? sub : g);
        });
        if (lang === 'en') {
          repl = repl.replace(/\b1 questions\b/, '1 question').replace(/\b1 orders\b/, '1 order').replace(/\b1 pcs\b/, '1 pc');
        }
        return repl;
      });
    }
  }
  return core;
}

function translateText(raw: string, lang: Lang): string {
  if (lang === 'zh-cn') return raw;
  const m = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!m) return raw;
  const core = m[2];
  if (!core) return raw;
  const out = translateCore(core, lang);
  return out === core ? raw : m[1] + out + m[3];
}

const SKIP_SEL = 'script,style,noscript,textarea,code,pre,[data-i18n-skip]';

/** 切回简体：只还原被翻译改动过的节点，React 后续写入的新内容不动 */
function restoreAll() {
  const clearPending = () => {
    try { document.documentElement.classList.remove('tk-i18n-pending'); } catch (e) {}
  };
  try {
    touchedNodes.forEach((node) => {
      if (!node.isConnected) { touchedNodes.delete(node); return; }
      const orig = originals.get(node);
      const last = applied.get(node);
      const cur = node.nodeValue || '';
      if (orig === undefined) return;
      if (last !== undefined && cur === last) {
        if (cur !== orig) node.nodeValue = orig;
        applied.set(node, orig);
      } else if (cur !== orig) {
        // 翻译后 React 写入的新内容，本身就是原文
        originals.set(node, cur);
        applied.set(node, cur);
      } else {
        applied.set(node, cur);
      }
    });
    touchedAttrs.forEach((el) => {
      if (!el.isConnected) { touchedAttrs.delete(el); return; }
      const orig = origAttr.get(el);
      const last = appliedAttr.get(el);
      const cur = el.getAttribute('placeholder') || '';
      if (orig === undefined) return;
      if (last !== undefined && cur === last) {
        if (cur !== orig) el.setAttribute('placeholder', orig);
        appliedAttr.set(el, orig);
      } else if (cur !== orig) {
        origAttr.set(el, cur);
        appliedAttr.set(el, cur);
      }
    });
  } finally {
    touchedNodes.clear();
    touchedAttrs.clear();
    clearPending();
  }
}

export default function LangTranslator() {
  const lang = useLang();
  const pathname = usePathname();

  // 客户端路由切换（非简体）：先隐藏正文，等新页面文本翻译完成后再显示，避免源语言闪一下
  useEffect(() => {
    if (getLang() === 'zh-cn') return;
    try { document.documentElement.classList.add('tk-i18n-pending'); } catch (e) {}
    const t = setTimeout(() => {
      try { document.documentElement.classList.remove('tk-i18n-pending'); } catch (e) {}
    }, 2500);
    return () => clearTimeout(t);
  }, [pathname]);

  useEffect(() => {
    // 直接从本地存储读取当前语言：水合首帧 useLang 仍是服务端快照 zh-cn，不能拿它决定是否翻译/解除隐藏
    const activeLang: Lang = getLang();

    // 简体中文：不做任何 DOM 翻译（避免干扰 React 后续对文本节点的更新），只还原之前翻译过的内容
    if (activeLang === 'zh-cn') {
      restoreAll();
      return;
    }

    let cancelled = false;
    let applying = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const apply = () => {
      if (cancelled || !document.body) return;
      applying = true;
      try {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let n: Node | null = walker.nextNode();
        while (n) {
          const node = n as Text;
          n = walker.nextNode();
          const parent = node.parentElement;
          if (!parent) continue;
          if (parent.closest(SKIP_SEL)) continue;
          const cur = node.nodeValue || '';
          let orig = originals.get(node);
          if (orig === undefined) {
            orig = cur;
            originals.set(node, orig);
          } else {
            const last = applied.get(node);
            // React 写入了新内容（既不是译文也不是已知原文）→ 以当前内容为新原文
            if (cur !== orig && (last === undefined || cur !== last)) {
              orig = cur;
              originals.set(node, orig);
            }
          }
          let out = translateText(orig, activeLang);
          // 数字与量词被拆成相邻文本节点时（如 {n} 个问题），按前面的数字修正英文单复数
          if (activeLang === 'en' && out !== orig) {
            const prev = node.previousSibling;
            const prevTxt = prev && prev.nodeType === 3 ? (prev.nodeValue || '').trim() : '';
            const core = orig.trim();
            if (prevTxt === '1') {
              if (core === '个问题') out = out.replace(' questions', ' question');
              else if (core === '笔订单') out = out.replace(' orders', ' order');
              else if (core === '件') out = out.replace(' pcs', ' pc');
            }
          }
          if (cur !== out) {
            node.nodeValue = out;
            touchedNodes.add(node);
          }
          applied.set(node, out);
        }
        // placeholder 属性
        document.body.querySelectorAll('input[placeholder],textarea[placeholder]').forEach((el) => {
          const cur = el.getAttribute('placeholder') || '';
          let orig = origAttr.get(el);
          if (orig === undefined) {
            orig = cur;
            origAttr.set(el, orig);
          } else {
            const last = appliedAttr.get(el);
            if (cur !== orig && (last === undefined || cur !== last)) {
              orig = cur;
              origAttr.set(el, orig);
            }
          }
          const out = translateText(orig, activeLang);
          if (cur !== out) {
            el.setAttribute('placeholder', out);
            touchedAttrs.add(el);
          }
          appliedAttr.set(el, out);
        });
      } finally {
        applying = false;
        // 首屏翻译完成后解除预隐藏（避免中文/英文切换时闪动）
        try { document.documentElement.classList.remove('tk-i18n-pending'); } catch (e) {}
      }
    };

    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (!applying) apply();
      }, 40);
    };

    apply();
    const mo = new MutationObserver(() => schedule());
    mo.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['placeholder'],
    });

    return () => {
      cancelled = true;
      mo.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, [lang]);

  return null;
}