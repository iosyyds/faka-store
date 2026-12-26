import type { CSSProperties } from 'react';

/**
 * 把后台配置的标签颜色（纯色 hex 或 linear-gradient 渐变）
 * 转成「浅色底 + 同色系深色文字」的柔和胶囊样式（小优商店 Tokyo 风格）。
 * 参考取值：橙 #cc4e00/#f6e6de、紫 #7e42af/#ece5f3、粉 #c34090/#f5e2ef、
 *          青 #006f89/#ddeaef、绿 #127b3c/#e8f6ed。
 */

type RGB = { r: number; g: number; b: number };

function hexToRgb(hex: string): RGB | null {
  let h = hex.replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (h.length === 8) h = h.slice(0, 6);
  if (h.length !== 6) return null;
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return null;
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHsl({ r, g, b }: RGB) {
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === R) h = ((G - B) / d + (G < B ? 6 : 0)) / 6;
    else if (max === G) h = ((B - R) / d + 2) / 6;
    else h = ((R - G) / d + 4) / 6;
  }
  return { h: h * 360, s: s * 100, l: l * 100 };
}

function hslToRgb(h: number, s: number, l: number): RGB {
  const H = ((h % 360) + 360) % 360 / 360;
  const S = s / 100, L = l / 100;
  if (S === 0) {
    const v = Math.round(L * 255);
    return { r: v, g: v, b: v };
  }
  const q = L < 0.5 ? L * (1 + S) : L + S - L * S;
  const p = 2 * L - q;
  const hue2rgb = (t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return { r: Math.round(hue2rgb(H + 1 / 3) * 255), g: Math.round(hue2rgb(H) * 255), b: Math.round(hue2rgb(H - 1 / 3) * 255) };
}

/** 把任意颜色压成适合浅底阅读的深色文字色 */
function toDeepText({ r, g, b }: RGB): string {
  const { h, s, l } = rgbToHsl({ r, g, b });
  const nl = Math.max(26, Math.min(46, l * 0.72));
  const ns = Math.max(45, Math.min(100, s * 1.05));
  const out = hslToRgb(h, ns, nl);
  return `rgb(${out.r},${out.g},${out.b})`;
}

function rgba(c: RGB, a: number): string {
  return `rgba(${c.r},${c.g},${c.b},${a})`;
}

export function softTagStyle(color?: string | null): CSSProperties {
  const raw = String(color || '').trim();
  const hexes = raw.match(/#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g) || [];
  const rgbs = hexes.map(hexToRgb).filter((x): x is RGB => !!x);

  // 未配置颜色 → 默认蓝（参考站 badge-soft-primary）
  if (rgbs.length === 0) {
    return { background: '#e2eef9', color: '#0d74ce' };
  }

  const first = rgbs[0];
  if (raw.includes('gradient') && rgbs.length >= 2) {
    const second = rgbs[1];
    return {
      background: `linear-gradient(135deg, ${rgba(first, 0.14)}, ${rgba(second, 0.13)})`,
      color: toDeepText(first),
    };
  }

  return {
    background: rgba(first, 0.12),
    color: toDeepText(first),
  };
}

/** 参考站的三种固定柔和徽章配色 */
export const SOFT_BADGE = {
  blue: { background: '#e2eef9', color: '#0d74ce' },
  cyan: { background: '#e5f6ff', color: '#0a76aa' },
  green: { background: '#e8f6ed', color: '#127b3c' },
  orange: { background: '#f6e6de', color: '#cc4e00' },
  purple: { background: '#ece5f3', color: '#7e42af' },
  pink: { background: '#f5e2ef', color: '#c34090' },
  teal: { background: '#ddeaef', color: '#006f89' },
  gray: { background: '#f0f0f3', color: '#555860' },
} as const;