'use client';
import { useEffect } from 'react';
import { useLang, getLang, type Lang } from '@/lib/i18n';
import { EN, JA, PATTERNS } from '@/lib/langDict';

type ConvFn = (s: string) => string;
// 原文记录（跨语言切换保留，避免把已译文误当原文）
const originals = new WeakMap<Text, string>();
const applied = new WeakMap<Text, string>();
const origAttr = new WeakMap<Element, string>();
const appliedAttr = new WeakMap<Element, string>();
let twConv: ConvFn | null = null;
let twLoading = false;

function translateCore(core: string, lang: Lang, tw: ConvFn | null): string {
  if (!core) return core;
  if (lang === 'zh-cn') return core;
  if (lang === 'zh-tw') return tw ? tw(core) : core;
  const dict = lang === 'en' ? EN : JA;
  const hit = dict[core];
  if (hit !== undefined) return hit;
  // 纯数字/英文/符号不处理
  if (!/[\u4e00-\u9fff]/.test(core)) return core;
  for (let i = 0; i < PATTERNS.length; i++) {
    const p = PATTERNS[i];
    if (p.re.test(core)) {
      // 先翻译命中片段里的状态词（如 库存紧张）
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

function translateText(raw: string, lang: Lang, tw: ConvFn | null): string {
  if (lang === 'zh-cn') return raw;
  const m = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!m) return raw;
  const core = m[2];
  if (!core) return raw;
  const out = translateCore(core, lang, tw);
  return out === core ? raw : m[1] + out + m[3];
}

const SKIP_SEL = 'script,style,noscript,textarea,code,pre,[data-i18n-skip]';

export default function LangTranslator() {
  const lang = useLang();

  useEffect(() => {
    // 直接从本地存储读取当前语言：水合首帧 useLang 仍是服务端快照 zh-cn，不能拿它决定是否翻译/解除隐藏
    const activeLang: Lang = getLang();
    let cancelled = false;
    let applying = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const apply = () => {
      if (cancelled || !document.body) return;
      const tw = twConv;
      // 繁體中文转换器尚未就绪时先不动 DOM，避免页面先闪回简体
      if (activeLang === 'zh-tw' && !tw) return;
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
            if (last !== undefined && cur !== last && cur !== orig) {
              // React 更新了该节点内容
              orig = cur;
              originals.set(node, orig);
            } else if (cur === orig && last !== undefined) {
              // 外部恢复成原文（React 重渲染）
            }
          }
          let out = translateText(orig, activeLang, tw);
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
            applied.set(node, out);
            node.nodeValue = out;
          } else if (applied.has(node)) {
            applied.set(node, cur);
          }
        }
        // placeholder / title 属性
        document.body.querySelectorAll('input[placeholder],textarea[placeholder]').forEach((el) => {
          const cur = el.getAttribute('placeholder') || '';
          let orig = origAttr.get(el);
          if (orig === undefined) {
            orig = cur;
            origAttr.set(el, orig);
          } else {
            const last = appliedAttr.get(el);
            if (last !== undefined && cur !== last && cur !== orig) {
              orig = cur;
              origAttr.set(el, orig);
            }
          }
          const out = translateText(orig, activeLang, tw);
          if (cur !== out) {
            appliedAttr.set(el, out);
            el.setAttribute('placeholder', out);
          }
        });
      } finally {
        applying = false;
        // 首屏翻译完成后解除预隐藏（避免中文/英文切换时闪动）
        try {
          if (activeLang !== 'zh-tw' || twConv) document.documentElement.classList.remove('tk-i18n-pending');
        } catch (e) {}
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

    let poll: ReturnType<typeof setInterval> | null = null;
    if (activeLang === 'zh-tw' && !twConv) {
      if (!twLoading) {
        twLoading = true;
        import('opencc-js/cn2t')
          .then((mod) => {
            try { twConv = mod.Converter({ from: 'cn', to: 'tw' }); } catch (e) { twConv = null; }
          })
          .catch(() => { twConv = null; })
          .finally(() => { twLoading = false; schedule(); });
      }
      poll = setInterval(() => {
        if (twConv) {
          if (poll) clearInterval(poll);
          poll = null;
          schedule();
        }
      }, 200);
    }

    return () => {
      cancelled = true;
      mo.disconnect();
      if (timer) clearTimeout(timer);
      if (poll) clearInterval(poll);
    };
  }, [lang]);

  return null;
}