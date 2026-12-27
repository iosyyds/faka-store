'use client';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import NoticeModal, { NoticeItem } from '@/components/NoticeModal';
import { LANGS, useLang, getLang, setLang, type Lang } from '@/lib/i18n';

const API_BASE = 'https://api.puaaa.cn/api';
const NOTICE_READ_KEY = 'tk_notice_read_at';
const NOTICE_COOLDOWN_MS = 60 * 60 * 1000; // 点击「我已阅读」后 1 小时内不再自动弹出

const NAV_FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif';

interface NavbarProps {
  primaryText?: string;
  primaryHref?: string;
  secondaryText?: string;
  secondaryHref?: string;
  // 兼容旧调用：buttonText / buttonHref 等价于主按钮
  buttonText?: string;
  buttonHref?: string;
}

const NAV_SHADOW = '0 3px 6px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.07)';

/** 按文案匹配图标（全部为 SVG，不使用 emoji） */
function NavIcon({ text }: { text: string }) {
  const t = text || '';
  const common = { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, style: { flexShrink: 0 } };
  if (t.includes('首页')) {
    return (
      <svg {...common}><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
    );
  }
  if (t.includes('查询')) {
    return (
      <svg {...common}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/></svg>
    );
  }
  if (t.includes('问题') || t.includes('FAQ') || t.includes('faq')) {
    return (
      <svg {...common}><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>
    );
  }
  if (t.includes('购物') || t.includes('首页')) {
    return (
      <svg {...common}><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></svg>
    );
  }
  return (
    <svg {...common}><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
  );
}

export default function Navbar({
  primaryText, primaryHref, secondaryText, secondaryHref, buttonText, buttonHref,
}: NavbarProps) {
  const [isMobile, setIsMobile] = useState(false);
  const [titleHover, setTitleHover] = useState(false);
  // 直接读取当前路由：首帧就是正确的高亮项，避免先高亮「购物」再跳到实际页面的闪动
  const pathname = usePathname() || '/';
  // 公告弹窗（仅电脑端；手机端保持原样）
  const [annItems, setAnnItems] = useState<NoticeItem[]>([]);
  const [annLoaded, setAnnLoaded] = useState(false);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const noticeBootstrapRef = React.useRef(false);
  // 语言切换下拉（电脑端）
  const [langOpen, setLangOpen] = useState(false);
  // 手机端汉堡菜单与语言选择
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileLangOpen, setMobileLangOpen] = useState(false);
  const lang = useLang();
  const langRef = React.useRef<HTMLDivElement>(null);

  // 路由变化时自动收起手机端菜单
  useEffect(() => { setMobileMenuOpen(false); setMobileLangOpen(false); }, [pathname]);

  useEffect(() => {
    if (!langOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (langRef.current && !langRef.current.contains(e.target as Node)) setLangOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setLangOpen(false); };
    document.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('mousedown', onDocDown); window.removeEventListener('keydown', onKeyDown); };
  }, [langOpen]);

  const chooseLang = (code: Lang) => {
    setLangOpen(false);
    setLang(code);
  };

  const fetchAnnouncements = (): Promise<NoticeItem[]> => {
    return fetch(`${API_BASE}/announcements.php`).then(r => r.json()).then(d => {
      const list = Array.isArray(d?.data) ? d.data : (Array.isArray(d) ? d : []);
      return list.filter((x: any) => x && (x.content || x.title)) as NoticeItem[];
    }).catch(() => [] as NoticeItem[]);
  };

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // 电脑端首页：拉取公告，未在 1 小时冷却期内则自动弹窗
  useEffect(() => {
    if (annLoaded || noticeBootstrapRef.current) return;
    if (window.innerWidth < 768) return;
    noticeBootstrapRef.current = true;
    const curPath = (window.location.pathname || '/').replace(/\/index\.html$/, '/') || '/';
    fetchAnnouncements().then(list => {
      setAnnItems(list);
      setAnnLoaded(true);
      if (curPath === '/' && list.length > 0) {
        let last = 0;
        try { last = Number(localStorage.getItem(NOTICE_READ_KEY) || 0); } catch (e) {}
        if (!last || Date.now() - last > NOTICE_COOLDOWN_MS) {
          setTimeout(() => setNoticeOpen(true), 500);
        }
      }
    });
  }, [annLoaded]);

  const openNotice = () => {
    if (annItems.length > 0) { setNoticeOpen(true); return; }
    // 暂无公告：重新拉一次，仍为空则给出空态提示
    fetchAnnouncements().then(list => {
      setAnnItems(list.length > 0 ? list : [{ id: 'empty', title: '暂无公告', content: '当前还没有发布公告，敬请期待。' }]);
      setNoticeOpen(true);
    });
  };
  const closeNotice = () => setNoticeOpen(false);
  const readNotice = () => {
    try { localStorage.setItem(NOTICE_READ_KEY, String(Date.now())); } catch (e) {}
    setNoticeOpen(false);
  };

  const noticeModal = noticeOpen ? (
    <NoticeModal items={annItems} onClose={closeNotice} onRead={readNotice} />
  ) : null;

  // 站内切换用 Next Link（客户端路由，不整页刷新）；非简体时先隐藏正文，待新页面翻译完再显示，避免中文闪一下
  const markNav = () => {
    try {
      if (getLang() !== 'zh-cn') {
        const d = document.documentElement;
        d.classList.add('tk-i18n-pending');
        setTimeout(() => d.classList.remove('tk-i18n-pending'), 2500);
      }
    } catch (e) {}
  };

  const pText = primaryText ?? buttonText ?? '';
  const pHref = primaryHref ?? buttonHref ?? '/';
  const sText = secondaryText ?? '';
  const sHref = secondaryHref ?? '/';

  /* ===== 电脑端：小优商店风格胶囊导航 ===== */
  if (!isMobile) {
    // 左侧导航：购物 / 订单查询 / 公告 / 常见问题（所有电脑端页面统一）
    const leftLinks: { text: string; href: string; icon: string; match: string[] }[] = [
      { text: '购物', href: '/', icon: 'cart', match: ['/', '/product'] },
      { text: '订单查询', href: '/query', icon: 'query', match: ['/query'] },
    ];
    const rightLinks: { text: string; href: string; icon: string; match: string[] }[] = [
      { text: '常见问题', href: '/faq', icon: 'faq', match: ['/faq'] },
    ];
    const norm = (pathname || '/').replace(/\/index\.html$/, '/').replace(/\.html$/, '');
    const cur = norm === '' ? '/' : norm.replace(/\/+$/, '') || '/';
    const isLinkActive = (m: string[]) => m.includes(cur);
    const curLang = LANGS.find(l => l.code === lang) || LANGS[0];
    const renderLink = (l: { text: string; href: string; icon: string; match: string[] }) => {
      const active = isLinkActive(l.match);
      return (
        <Link
          key={l.href + l.text}
          href={l.href}
          onClick={markNav}
          className={'tk-nav-link' + (active ? ' is-active' : '')}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 7,
            padding: '9px 14px', borderRadius: 999,
            fontSize: 13.5, fontWeight: 500, letterSpacing: '-0.01em',
            textDecoration: 'none', whiteSpace: 'nowrap', transition: 'all 0.2s ease',
          }}
        >
          {l.icon === 'cart' ? (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></svg>
          ) : l.icon === 'query' ? (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M20 17a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3.9a2 2 0 0 1-1.69-.9l-.81-1.2a2 2 0 0 0-1.67-.9H8a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2Z"/><path d="M2 8v11a2 2 0 0 0 2 2h14"/></svg>
          ) : <NavIcon text={l.icon} />}
          {l.text}
        </Link>
      );
    };

    return (
      <>
      <nav style={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100,
        padding: '14px 0 0', boxSizing: 'border-box', fontFamily: NAV_FONT,
      }}>
        <div style={{
          width: 'min(1360px, calc(100% - 32px))', margin: '0 auto',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14,
          border: '1px solid rgba(224,225,230,0.95)', borderRadius: 999,
          background: 'rgba(240,240,243,0.88)',
          backdropFilter: 'saturate(180%) blur(18px)', WebkitBackdropFilter: 'saturate(180%) blur(18px)',
          boxShadow: NAV_SHADOW, padding: '10px 16px', boxSizing: 'border-box',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, minWidth: 0 }}>
            {/* 品牌：圆形 Logo + 渐隐下划线（同参考站） */}
            <Link
              href="/"
              onClick={markNav}
              className="tk-brand"
              onMouseEnter={() => setTitleHover(true)}
              onMouseLeave={() => setTitleHover(false)}
            >
              <img src="/logo.png" alt="logo" className="tk-brand-mark" />
              <span className="tk-brand-chip">
                <span className="tk-brand-name" style={{ color: titleHover ? '#0d74ce' : '#1c2024' }}>甜甜发卡</span>
              </span>
            </Link>
            {/* 导航链接：购物 / 订单查询 / 公告 / 常见问题 */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {leftLinks.map(renderLink)}
              {/* 公告 */}
              <button
                type="button"
                onClick={openNotice}
                className="tk-nav-link"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 7,
                  padding: '9px 14px', borderRadius: 999, border: 'none', background: 'transparent',
                  fontSize: 13.5, fontWeight: 500, letterSpacing: '-0.01em',
                  whiteSpace: 'nowrap', transition: 'all 0.2s ease', cursor: 'pointer',
                  fontFamily: NAV_FONT,
                }}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>
                公告
              </button>
              {rightLinks.map(renderLink)}
            </div>
          </div>

          {/* 右侧：语言切换下拉 */}
          <div ref={langRef} style={{ position: 'relative', display: 'flex', alignItems: 'center', flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => setLangOpen(v => !v)}
              aria-haspopup="listbox"
              aria-expanded={langOpen}
              aria-label="切换语言"
              title="语言"
              data-i18n-skip
              style={{
                height: 40, padding: '0 14px', borderRadius: 999,
                border: `1px solid ${langOpen ? '#b0b4ba' : '#d9d9e0'}`,
                background: '#ffffff', color: '#1c2024',
                fontSize: 13, fontWeight: 600, letterSpacing: '-0.01em',
                display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer',
                fontFamily: NAV_FONT, transition: 'border-color .2s ease, background .2s ease',
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#60646c" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
              <span>{curLang.short}</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#60646c" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: 1, flexShrink: 0, transform: langOpen ? 'rotate(180deg)' : 'none', transition: 'transform .2s ease' }}><path d="m6 9 6 6 6-6"/></svg>
            </button>
            {langOpen && (
              <div role="listbox" aria-label="语言" data-i18n-skip style={{
                position: 'absolute', top: 'calc(100% + 10px)', right: 0, minWidth: 172,
                padding: 8, border: '1px solid #e0e1e6', borderRadius: 18, background: '#ffffff',
                boxShadow: '0 16px 40px rgba(0,0,0,0.16), 0 2px 6px rgba(0,0,0,0.06)',
                display: 'grid', gap: 4, zIndex: 130, fontFamily: NAV_FONT,
                animation: 'tkFadeIn 0.15s ease both',
              }}>
                {LANGS.map((o) => {
                  const sel = lang === o.code;
                  return (
                    <button
                      key={o.code}
                      type="button"
                      role="option"
                      aria-selected={sel}
                      onClick={() => chooseLang(o.code)}
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
                        minHeight: 44, padding: '0 14px', border: 'none', borderRadius: 12,
                        background: sel ? 'rgba(0,0,0,0.05)' : 'transparent',
                        color: '#1c2024', fontSize: 15, fontWeight: sel ? 600 : 500,
                        cursor: 'pointer', fontFamily: NAV_FONT, textAlign: 'left',
                        whiteSpace: 'nowrap', transition: 'background .15s ease',
                      }}
                      onMouseEnter={(e) => { if (!sel) e.currentTarget.style.background = 'rgba(0,0,0,0.035)'; }}
                      onMouseLeave={(e) => { if (!sel) e.currentTarget.style.background = 'transparent'; }}
                    >
                      <span>{o.label}</span>
                      {sel && (
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0d74ce" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M20 6 9 17l-5-5"/></svg>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </nav>
      {noticeModal}
      </>
    );
  }

  /* ===== 手机端：小优商店 Tokyo 风格导航（胶囊 + 订单查询 + 汉堡菜单） ===== */
  const curM = (() => {
    const n = (pathname || '/').replace(/\/index\.html$/, '/').replace(/\.html$/, '');
    return n === '' ? '/' : n.replace(/\/+$/, '') || '/';
  })();
  const mActive = (m: string[]) => m.includes(curM);
  const curLangM = LANGS.find(l => l.code === lang) || LANGS[0];
  const mLinks: { text: string; href: string; icon: string; match: string[] }[] = [
    { text: '购物', href: '/', icon: 'cart', match: ['/', '/product'] },
    { text: '订单查询', href: '/query', icon: 'query', match: ['/query'] },
    { text: '常见问题', href: '/faq', icon: 'faq', match: ['/faq'] },
  ];
  const mIcon = (k: string) => {
    const c = { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, style: { flexShrink: 0 } };
    if (k === 'cart') return (<svg {...c}><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></svg>);
    if (k === 'query') return (<svg {...c}><path d="M20 17a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3.9a2 2 0 0 1-1.69-.9l-.81-1.2a2 2 0 0 0-1.67-.9H8a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2Z"/><path d="M2 8v11a2 2 0 0 0 2 2h14"/></svg>);
    if (k === 'faq') return (<svg {...c}><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>);
    if (k === 'notice') return (<svg {...c}><path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>);
    return null;
  };

  return (
    <>
      <nav className="tkm-nav">
        <div className="tkm-shell">
          <div className="tkm-row">
            <Link href="/" onClick={markNav} className="tkm-brand">
              <img src="/logo.png" alt="logo" />
              <span className="tkm-brand-chip">
                <span className="tkm-brand-name">甜甜发卡</span>
              </span>
            </Link>
            <div className="tkm-actions">
              <Link
                href="/query"
                onClick={() => { markNav(); setMobileMenuOpen(false); }}
                className={'tkm-query' + (mActive(['/query']) ? ' is-active' : '')}
              >
                {mIcon('query')}
                <span>订单查询</span>
              </Link>
              <button
                type="button"
                className="tkm-toggle"
                aria-label={mobileMenuOpen ? '关闭菜单' : '打开菜单'}
                aria-expanded={mobileMenuOpen}
                onClick={() => { setMobileMenuOpen(v => !v); setMobileLangOpen(false); }}
              >
                {mobileMenuOpen ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                ) : (
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/></svg>
                )}
              </button>
            </div>
          </div>

          {mobileMenuOpen && (
            <div className="tkm-panel">
              {mLinks.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  onClick={() => { markNav(); setMobileMenuOpen(false); }}
                  className={'tkm-link' + (mActive(l.match) ? ' is-active' : '')}
                >
                  {mIcon(l.icon)}
                  <span>{l.text}</span>
                </Link>
              ))}
              <button
                type="button"
                className="tkm-link"
                onClick={() => { setMobileMenuOpen(false); openNotice(); }}
              >
                {mIcon('notice')}
                <span>公告</span>
              </button>
              <button
                type="button"
                className={'tkm-link tkm-lang-btn' + (mobileLangOpen ? ' is-active' : '')}
                onClick={() => setMobileLangOpen(v => !v)}
                aria-expanded={mobileLangOpen}
                aria-label="切换语言"
                data-i18n-skip
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
                <span style={{ flex: 1, textAlign: 'left' }}>{curLangM.short}</span>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, transform: mobileLangOpen ? 'rotate(180deg)' : 'none', transition: 'transform .2s ease' }}><path d="m6 9 6 6 6-6"/></svg>
              </button>
              {mobileLangOpen && (
                <div className="tkm-lang-list" role="listbox" aria-label="语言" data-i18n-skip>
                  {LANGS.map((o) => {
                    const sel = lang === o.code;
                    return (
                      <button
                        key={o.code}
                        type="button"
                        role="option"
                        aria-selected={sel}
                        className={'tkm-lang-opt' + (sel ? ' is-sel' : '')}
                        onClick={() => { setLang(o.code); setMobileLangOpen(false); setMobileMenuOpen(false); }}
                      >
                        <span>{o.label}</span>
                        {sel && (
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0d74ce" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M20 6 9 17l-5-5"/></svg>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </nav>
      {noticeModal}
    </>
  );
}
