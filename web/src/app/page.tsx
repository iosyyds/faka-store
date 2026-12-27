'use client';
import { useState, useEffect, useCallback, useRef } from 'react';
import Navbar from '@/components/Navbar';
import { softTagStyle, SOFT_BADGE } from '@/lib/tag';

const API_BASE = 'https://api.puaaa.cn/api';

// PC 端桌面风格配色
const TK = {
  bg: '#f0f0f3',
  surface: '#ffffff',
  black: '#000000',
  text: '#1c2024',
  muted: '#60646c',
  mutedStrong: '#555860',
  mutedSoft: '#b0b4ba',
  link: '#0d74ce',
  border: '#e0e1e6',
  borderStrong: '#d9d9e0',
  shadow: '0 3px 6px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.07)',
};

export default function Home() {
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<{id: string, name: string, icon?: string}[]>([]);
  const [loadError, setLoadError] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [site, setSite] = useState<any>({});
  const [showBuy, setShowBuy] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<any>(null);
  const [quantity, setQuantity] = useState(1);
  const [contact, setContact] = useState('');
  const [ordering, setOrdering] = useState(false);
  const [orderResult, setOrderResult] = useState<any>(null);
  const [qrCode, setQrCode] = useState('');
  const [polling, setPolling] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [isWechat, setIsWechat] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [hoveredProduct, setHoveredProduct] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const [openSection, setOpenSection] = useState('intro');
  const [searchInput, setSearchInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [catExpanded, setCatExpanded] = useState(false);
  const [toast, setToast] = useState('');
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const pollTimerRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2000);
  };

  useEffect(() => {
    setLoaded(true);
    setIsMobile(window.innerWidth < 768);
    setIsWechat(/MicroMessenger/i.test(navigator.userAgent));
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    fetch(`${API_BASE}/site.php`).then(r => r.json()).then(d => setSite(d?.data && typeof d.data === 'object' ? d.data : d && typeof d === 'object' ? d : {})).catch(() => {});
    fetch(`${API_BASE}/products.php`).then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    }).then(d => {
      const list = Array.isArray(d?.data?.list) ? d.data.list : Array.isArray(d?.data) ? d.data : Array.isArray(d?.products) ? d.products : Array.isArray(d?.list) ? d.list : Array.isArray(d) ? d : [];
      setProducts(list);
      if (list.length === 0) setLoadError('暂无商品数据');
    }).catch((e) => { 
      console.error('products error:', e); 
      setLoadError('商品加载失败，请刷新重试'); 
    });
    fetch(`${API_BASE}/categories.php`).then(r => r.json()).then(d => {
      const cats = Array.isArray(d?.data) ? d.data.filter((c: any) => c && c.name) : [];
      setCategories(cats);
    }).catch(() => {});
  }, [loaded]);

  const kw = keyword.trim().toLowerCase();
  const filteredProducts = Array.isArray(products)
    ? (activeCategory === 'all' ? products : products.filter(p => String(p?.category_id) === String(activeCategory)))
        .filter((p: any) => !kw || String(p?.name || '').toLowerCase().includes(kw) || String(p?.description || '').toLowerCase().includes(kw))
    : [];
  const activeCat = Array.isArray(categories) ? categories.find((c: any) => String(c.id) === String(activeCategory)) : null;
  const catalogTitle = activeCategory === 'all' ? '全部商品' : (activeCat?.name || '商品目录');

  const openBuy = (p: any) => {
    // 电脑端与手机端统一：跳转到商品详情页（小优商店同款流程）
    window.location.href = `/product?id=${p.id}`;
  };

  const closeModal = () => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    setShowBuy(false);
    setOrderResult(null);
    setQrCode('');
    setPolling(false);
  };

  const goQuery = () => { window.location.href = '/query'; };
  const goHome = () => { window.location.href = '/'; };

  const pollOrder = useCallback((orderId: string) => {
    let count = 0;
    const timer = setInterval(() => {
      count++;
      if (count > 60) { clearInterval(timer); timerRef.current = null; setPolling(false); return; }
      const url = `${API_BASE}/order_status.php?order_no=${orderId}&contact=${encodeURIComponent(contact)}`;
      fetch(url).then(r => { if (!r.ok) throw new Error('fallback'); return r.json(); }).catch(() => {
        // 后端尚未升级时回退旧接口，保证付款后仍能出卡密
        return fetch(`${API_BASE}/order_query.php?order_no=${orderId}&contact=${encodeURIComponent(contact)}`).then(r => r.json());
      }).then(data => {
        const order = data.data || data.order || data;
        if (order.status === 'paid' || order.status === 1 || order.status === 'success') {
          clearInterval(timer);
          timerRef.current = null;
          setPolling(false);
          setOrderResult((prev: any) => ({ ...prev, ...order, cards: Array.isArray(order.cards) ? order.cards : [] }));
        }
      }).catch(() => {});
    }, 2000);
    timerRef.current = timer;
  }, [contact]);

  const handleBuy = () => {
    if (!contact.trim()) { showToast('请填写手机号'); return; }
    setOrdering(true);
    fetch(`${API_BASE}/order_create.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: selectedProduct.id, quantity, contact, pay_method: 'alipay' })
    }).then(r => r.json()).then(data => {
      if (data.code === 0 || data.code === 200 || data.success) {
        const order = data.data || data.order || data;
        setOrderResult(order);
        if (order.qr_code || order.qrcode || order.code_url) {
          setQrCode(order.qr_code || order.qrcode || order.code_url);
        }
        setPolling(true);
        pollOrder(order.order_no || order.order_id || order.id);
      } else {
        showToast(data.msg || data.message || '下单失败');
      }
    }).catch(() => alert('网络错误，请重试')).finally(() => setOrdering(false));
  };

  const copyCard = (text: string, idx: number) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => { setCopiedIdx(idx); setTimeout(() => setCopiedIdx(null), 1500); }).catch(() => {});
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: isMobile ? '#ffffff' : '#f0f0f3', color: '#1d1d1f', fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif' }}>
      {/* 微信提示 - AppStore 风格 */}
      {isWechat && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, animation: 'fadeIn 0.25s ease' }}>
          <div style={{ background: '#fff', borderRadius: 24, padding: '32px 28px 28px', maxWidth: 360, width: '100%', boxShadow: '0 24px 64px rgba(0,0,0,0.15)', animation: 'scaleIn 0.3s cubic-bezier(0.4, 0, 0.2, 1)' }}>
            {/* 图标 */}
            <div style={{ width: 64, height: 64, margin: '0 auto 20px', borderRadius: 18, background: 'linear-gradient(135deg, #007AFF, #5856D6)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 24px rgba(0,122,255,0.3)' }}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"/>
                <path d="M2 12h20"/>
                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
              </svg>
            </div>
            {/* 标题 */}
            <div style={{ fontSize: 20, fontWeight: 700, color: '#1d1d1f', textAlign: 'center', marginBottom: 8, letterSpacing: -0.3 }}>请在浏览器中打开</div>
            <div style={{ fontSize: 13, color: '#86868B', textAlign: 'center', lineHeight: 1.6, marginBottom: 24 }}>微信内无法正常使用支付功能，请按以下步骤操作</div>
            {/* 步骤 */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 24 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 14px', background: '#F5F5F7', borderRadius: 12 }}>
                <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#007AFF', color: '#fff', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>1</div>
                <div style={{ fontSize: 13, color: '#1d1d1f', fontWeight: 500 }}>点击右上角「···」菜单</div>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#007AFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: 'auto' }}><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 14px', background: '#F5F5F7', borderRadius: 12 }}>
                <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#007AFF', color: '#fff', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>2</div>
                <div style={{ fontSize: 13, color: '#1d1d1f', fontWeight: 500 }}>选择「在浏览器打开」</div>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#007AFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: 'auto' }}><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
              </div>
            </div>
            {/* 提示 - 无关闭按钮，强制去浏览器打开 */}
            <div style={{ textAlign: 'center', padding: '12px 0 4px' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 16px', background: '#F5F5F7', borderRadius: 980, fontSize: 12, color: '#86868B', fontWeight: 500 }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#007AFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                请在浏览器中打开后继续使用
              </div>
            </div>
          </div>
          <style>{`
            @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
            @keyframes scaleIn { from { opacity: 0; transform: scale(0.9); } to { opacity: 1; transform: scale(1); } }
          `}</style>
        </div>
      )}

      {/* 导航栏 */}
      <Navbar primaryText="订单查询" primaryHref="/query" secondaryText="常见问题" secondaryHref="/faq" />

      {/* 主内容 */}
      {!loaded ? (
        <div style={{ maxWidth: isMobile ? 980 : 1360, margin: '0 auto', padding: isMobile ? '82px 14px 32px' : '92px 22px 56px', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
          <div style={{ color: '#86868B', fontSize: 14 }}>加载中...</div>
        </div>
      ) : isMobile ? (
      /* ===== 手机端：小优商店 Tokyo 风格（分类卡片 + 目录卡片 + 商品卡片） ===== */
      <div style={{ maxWidth: 980, margin: '0 auto', padding: '82px 12px 28px' }}>
        {/* 商品分类 */}
        <section style={{ background: TK.surface, border: `1px solid ${TK.border}`, borderRadius: 24, boxShadow: TK.shadow, marginBottom: 16, overflow: 'hidden' }}>
          <div style={{ padding: '18px 18px 14px', borderBottom: `1px solid ${TK.border}` }}>
            <span style={{ display: 'block', fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: TK.muted }}>Categories</span>
            <h2 style={{ margin: '6px 0 0', fontSize: 24, fontWeight: 700, letterSpacing: '-0.04em', lineHeight: 1.1, color: TK.black }}>商品分类</h2>
          </div>
          <div style={{ padding: '10px 12px 12px', display: 'grid', gap: 4 }}>
            {(() => {
              const allCats = [{ id: 'all', name: '全部商品' }, ...(Array.isArray(categories) ? categories : [])];
              const collapsible = allCats.length > 2;
              const shown = collapsible && !catExpanded ? allCats.slice(0, 2) : allCats;
              return (
                <>
                  {shown.map((cat: any) => {
                    const active = String(activeCategory) === String(cat.id);
                    const cnt = cat.id === 'all' ? products.length : products.filter((p: any) => String(p?.category_id) === String(cat.id)).length;
                    const isUrl = cat.icon && /^https?:\/\//i.test(cat.icon);
                    return (
                      <button key={cat.id} className="tk-cat-link" onClick={() => setActiveCategory(String(cat.id))} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '8px 10px', border: `1px solid ${active ? TK.borderStrong : 'transparent'}`, borderRadius: 999, background: active ? TK.surface : 'transparent', color: active ? TK.text : TK.mutedStrong, fontSize: 14, fontWeight: 500, textAlign: 'left', cursor: 'pointer', boxShadow: active ? TK.shadow : 'none', transition: 'all .2s ease', fontFamily: 'inherit' }}>
                        <span style={{ width: 32, height: 32, flex: '0 0 32px', borderRadius: 10, background: active ? '#e8f3ff' : TK.bg, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: TK.link, overflow: 'hidden' }}>
                          {isUrl ? (
                            <img src={cat.icon} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                          ) : cat.id === 'all' ? (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>
                          ) : (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2 4 5v6c0 5 3.4 8.6 8 11 4.6-2.4 8-6 8-11V5l-8-3z"/><path d="m9 12 2 2 4-4"/></svg>
                          )}
                        </span>
                        <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cat.name}</span>
                        <span style={{ flexShrink: 0, minWidth: 26, height: 22, padding: '0 8px', borderRadius: 999, background: active ? TK.bg : 'rgba(240,240,243,0.7)', color: TK.muted, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' }}>{cnt}</span>
                      </button>
                    );
                  })}
                  {collapsible && (
                    <button
                      type="button"
                      onClick={() => setCatExpanded(v => !v)}
                      style={{ marginTop: 6, width: '100%', minHeight: 42, borderRadius: 999, border: `1px solid ${TK.border}`, background: TK.surface, color: TK.muted, fontSize: 13.5, fontWeight: 600, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, cursor: 'pointer', fontFamily: 'inherit' }}
                    >
                      {catExpanded ? '收起' : '展开全部'}
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ transform: catExpanded ? 'rotate(180deg)' : 'none', transition: 'transform .2s ease' }}><polyline points="6 9 12 15 18 9"/></svg>
                    </button>
                  )}
                </>
              );
            })()}
          </div>
        </section>

        {/* 商品目录 */}
        <section style={{ background: TK.surface, border: `1px solid ${TK.border}`, borderRadius: 24, boxShadow: TK.shadow, overflow: 'hidden' }}>
          <div style={{ padding: '18px 18px 16px', borderBottom: `1px solid ${TK.border}` }}>
            <span style={{ display: 'block', fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: TK.muted }}>Catalog</span>
            <h2 style={{ margin: '6px 0 0', fontSize: 24, fontWeight: 700, letterSpacing: '-0.04em', lineHeight: 1.15, color: TK.black, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{catalogTitle}</h2>
            <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 6, padding: 4, border: `1px solid ${TK.borderStrong}`, borderRadius: 999, background: TK.surface, boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.65)', boxSizing: 'border-box' }}>
              <label style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 8, height: 40, padding: '0 0 0 12px' }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={TK.muted} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                <input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') setKeyword(searchInput.trim()); }} placeholder="搜索商品关键词" style={{ flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent', fontSize: 14, color: TK.text }} />
              </label>
              <button onClick={() => setKeyword(searchInput.trim())} style={{ height: 36, padding: '0 14px', borderRadius: 999, border: 'none', background: TK.black, color: '#fff', fontSize: 12.5, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', flexShrink: 0, fontFamily: 'inherit' }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                搜索
              </button>
            </div>
          </div>

          <div style={{ padding: 12, display: 'grid', gap: 12 }}>
            {filteredProducts.map((p: any) => {
              const isSoldOut = Number(p.stock) === 0;
              return (
                <div
                  key={p.id}
                  onClick={() => { if (isSoldOut) showToast('该商品已缺货'); else openBuy(p); }}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 12px', border: `1px solid ${TK.border}`, borderRadius: 18, background: '#fcfcfd', cursor: isSoldOut ? 'not-allowed' : 'pointer', opacity: isSoldOut ? 0.65 : 1 }}
                >
                  <div style={{ width: 50, height: 50, flex: '0 0 50px', borderRadius: 15, border: `1px solid ${TK.border}`, background: TK.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                    {p.image ? (
                      <img src={p.image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                    ) : (
                      <svg width="34" height="34" viewBox="0 0 44 44">
                        <defs>
                          <linearGradient id={`mp12g-${p.id}`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0" stopColor="#0A84FF"/>
                            <stop offset="1" stopColor="#0066D6"/>
                          </linearGradient>
                        </defs>
                        <rect x="2" y="4" width="40" height="36" rx="9" fill={`url(#mp12g-${p.id})`}/>
                        <circle cx="22" cy="9.5" r="1.8" fill="rgba(255,255,255,0.4)"/>
                        <text x="22" y="25.5" textAnchor="middle" fontFamily="-apple-system, 'SF Pro Display', sans-serif" fontSize="13" fontWeight="800" fill="#ffffff">P12</text>
                        <rect x="13" y="30" width="18" height="1.6" rx="0.8" fill="rgba(255,255,255,0.45)"/>
                        <rect x="16" y="33.5" width="12" height="1.6" rx="0.8" fill="rgba(255,255,255,0.25)"/>
                      </svg>
                    )}
                  </div>
                  <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 7 }}>
                    <div style={{ fontSize: 14.2, fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.32, color: TK.text, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{p.name}</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 24, padding: '0 9px', borderRadius: 999, background: TK.bg, color: TK.black, fontSize: 12.5, fontWeight: 800, letterSpacing: '-0.01em' }}>¥{Number(p.price)}</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 24, padding: '0 9px', borderRadius: 999, background: TK.bg, color: isSoldOut ? '#d92d20' : TK.muted, fontSize: 11.5, fontWeight: 600 }}>{isSoldOut ? '缺货' : `库存 ${p.stock}`}</span>
                      {p.tag_text && <span className={(p.tag_color || '').includes('gradient') ? 'tag-sweep' : ''} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 24, padding: '0 9px', borderRadius: 999, ...softTagStyle(p.tag_color), fontSize: 11, fontWeight: 700 }}>{p.tag_text}</span>}
                      {p.is_hot == 1 && <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 24, padding: '0 9px', borderRadius: 999, ...SOFT_BADGE.orange, fontSize: 11, fontWeight: 700 }}>热门</span>}
                      {p.is_top == 1 && <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 24, padding: '0 9px', borderRadius: 999, ...SOFT_BADGE.blue, fontSize: 11, fontWeight: 700 }}>置顶</span>}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); if (isSoldOut) showToast('该商品已缺货'); else openBuy(p); }}
                    style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 36, padding: '0 11px', borderRadius: 999, border: 'none', background: isSoldOut ? TK.bg : TK.black, color: isSoldOut ? TK.mutedSoft : '#fff', fontSize: 12.5, fontWeight: 700, cursor: isSoldOut ? 'not-allowed' : 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
                    {isSoldOut ? '缺货' : '购买'}
                  </button>
                </div>
              );
            })}

            {filteredProducts.length === 0 && (
              <div style={{ textAlign: 'center', padding: '46px 16px', color: TK.muted }}>
                <div style={{ marginBottom: 12, opacity: 0.45, display: 'flex', justifyContent: 'center' }}>
                  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke={TK.muted} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/>
                    <path d="m3.3 7 8.7 5 8.7-5"/>
                    <path d="M12 22V12"/>
                  </svg>
                </div>
                <div style={{ fontSize: 13.5 }}>{loadError || (keyword ? '没有找到相关商品' : '该分类暂无商品')}</div>
                {loadError && <button onClick={() => window.location.reload()} style={{ marginTop: 14, padding: '9px 22px', borderRadius: 999, background: TK.black, color: '#fff', border: 'none', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>刷新重试</button>}
              </div>
            )}
          </div>
        </section>
      </div>
      ) : (
      /* ===== PC 端：左侧分类 + 右侧商品目录 ===== */
      <div style={{ width: 'min(1360px, calc(100% - 32px))', margin: '0 auto', padding: '92px 0 64px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(340px, 390px) minmax(0, 1fr)', gap: 24, alignItems: 'start' }}>
          {/* 分类侧栏 */}
          <aside style={{ position: 'sticky', top: 104, background: TK.surface, border: `1px solid ${TK.border}`, borderRadius: 24, boxShadow: TK.shadow }}>
            <div style={{ padding: '22px 22px 16px', borderBottom: `1px solid ${TK.border}` }}>
              <span style={{ display: 'block', fontSize: 11, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: TK.muted }}>Categories</span>
              <h2 style={{ margin: '6px 0 0', fontSize: 26, fontWeight: 700, letterSpacing: '-0.04em', lineHeight: 1.1, color: TK.black }}>商品分类</h2>
            </div>
            <div style={{ padding: 14, display: 'grid', gap: 4, maxHeight: 'calc(100vh - 220px)', overflowY: 'auto' }}>
              {[{ id: 'all', name: '全部商品' }, ...(Array.isArray(categories) ? categories : [])].map((cat: any) => {
                const active = String(activeCategory) === String(cat.id);
                const cnt = cat.id === 'all' ? products.length : products.filter((p: any) => String(p?.category_id) === String(cat.id)).length;
                const isUrl = cat.icon && /^https?:\/\//i.test(cat.icon);
                return (
                  <button key={cat.id} className="tk-cat-link" onClick={() => setActiveCategory(String(cat.id))} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '7px 10px', border: `1px solid ${active ? TK.borderStrong : 'transparent'}`, borderRadius: 999, background: active ? TK.surface : 'transparent', color: active ? TK.text : TK.mutedStrong, fontSize: 13.5, fontWeight: 500, textAlign: 'left', cursor: 'pointer', boxShadow: active ? TK.shadow : 'none', transition: 'all .2s ease', fontFamily: 'inherit' }}>
                    <span style={{ width: 32, height: 32, flex: '0 0 32px', borderRadius: 10, background: active ? '#e8f3ff' : TK.bg, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: TK.link, overflow: 'hidden' }}>
                      {isUrl ? (
                        <img src={cat.icon} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                      ) : cat.id === 'all' ? (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>
                      ) : (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2 4 5v6c0 5 3.4 8.6 8 11 4.6-2.4 8-6 8-11V5l-8-3z"/><path d="m9 12 2 2 4-4"/></svg>
                      )}
                    </span>
                    <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cat.name}</span>
                    <span style={{ flexShrink: 0, minWidth: 28, height: 22, padding: '0 8px', borderRadius: 999, background: TK.bg, color: TK.muted, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' }}>{cnt}</span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* 商品目录 */}
          <section style={{ alignSelf: 'start', background: TK.surface, border: `1px solid ${TK.border}`, borderRadius: 24, boxShadow: TK.shadow }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14, padding: '22px 22px 16px', borderBottom: `1px solid ${TK.border}` }}>
              <div style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 11, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: TK.muted }}>Catalog</span>
                <h2 style={{ margin: '6px 0 0', fontSize: 26, fontWeight: 700, letterSpacing: '-0.04em', lineHeight: 1.1, color: TK.black, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{catalogTitle}</h2>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: 4, border: `1px solid ${TK.borderStrong}`, borderRadius: 999, background: TK.surface, boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.65)', width: 'min(100%, 360px)', flexShrink: 0, boxSizing: 'border-box' }}>
                <label style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 8, height: 38, padding: '0 0 0 14px' }}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={TK.muted} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                  <input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') setKeyword(searchInput.trim()); }} placeholder="搜索商品关键词" style={{ flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent', fontSize: 13.5, color: TK.text }} />
                </label>
                <button onClick={() => setKeyword(searchInput.trim())} className="tk-btn-dark" style={{ height: 34, padding: '0 15px', borderRadius: 999, border: 'none', background: TK.black, color: '#fff', fontSize: 12.5, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', flexShrink: 0, fontFamily: 'inherit' }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                  搜索
                </button>
              </div>
            </div>

            <div style={{ padding: 22 }}>
              <div style={{ border: `1px solid ${TK.border}`, borderRadius: 18, background: '#fcfcfd', overflow: 'hidden' }}>
                {/* 表头 */}
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 108px 98px 118px', alignItems: 'center', padding: '14px 16px', background: 'rgba(240,240,243,0.6)', borderBottom: `1px solid ${TK.border}`, fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: TK.muted }}>
                  <span>商品</span>
                  <span style={{ textAlign: 'center' }}>价格</span>
                  <span style={{ textAlign: 'center' }}>库存</span>
                  <span />
                </div>

                {/* 商品行 */}
                {filteredProducts.map((p: any) => {
                  const isSoldOut = Number(p.stock) === 0;
                  return (
                    <div key={p.id} className="tk-row" onClick={() => { if (isSoldOut) showToast('该商品已缺货'); else openBuy(p); }} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 108px 98px 118px', alignItems: 'center', padding: '15px 16px', borderBottom: `1px solid ${TK.border}`, cursor: isSoldOut ? 'not-allowed' : 'pointer', opacity: isSoldOut ? 0.6 : 1, transition: 'background .2s ease' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                        <div style={{ width: 42, height: 42, flex: '0 0 42px', borderRadius: 14, border: `1px solid ${TK.border}`, background: TK.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                          {p.image ? (
                            <img src={p.image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                          ) : (
                            <svg width="30" height="30" viewBox="0 0 44 44">
                              <defs>
                                <linearGradient id={`p12g-${p.id}`} x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0" stopColor="#0A84FF"/>
                                  <stop offset="1" stopColor="#0066D6"/>
                                </linearGradient>
                              </defs>
                              <rect x="2" y="4" width="40" height="36" rx="9" fill={`url(#p12g-${p.id})`}/>
                              <circle cx="22" cy="9.5" r="1.8" fill="rgba(255,255,255,0.4)"/>
                              <text x="22" y="25.5" textAnchor="middle" fontFamily="-apple-system, 'SF Pro Display', sans-serif" fontSize="13" fontWeight="800" fill="#ffffff">P12</text>
                              <rect x="13" y="30" width="18" height="1.6" rx="0.8" fill="rgba(255,255,255,0.45)"/>
                              <rect x="16" y="33.5" width="12" height="1.6" rx="0.8" fill="rgba(255,255,255,0.25)"/>
                            </svg>
                          )}
                        </div>
                        <div style={{ display: 'grid', gap: 6, minWidth: 0 }}>
                          <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 14.5, fontWeight: 600, letterSpacing: '-0.02em', color: TK.text }}>{p.name}</div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {p.tag_text && <span className={(p.tag_color || '').includes('gradient') ? 'tag-sweep' : ''} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 23, padding: '0 9px', borderRadius: 999, ...softTagStyle(p.tag_color), fontSize: 11, fontWeight: 700, letterSpacing: '0.02em' }}>{p.tag_text}</span>}
                            {p.is_hot == 1 && <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 23, padding: '0 9px', borderRadius: 999, ...SOFT_BADGE.orange, fontSize: 11, fontWeight: 700 }}>热门</span>}
                            {p.is_top == 1 && <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 23, padding: '0 9px', borderRadius: 999, ...SOFT_BADGE.blue, fontSize: 11, fontWeight: 700 }}>置顶</span>}
                            <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 23, padding: '0 9px', borderRadius: 999, ...SOFT_BADGE.gray, fontSize: 11, fontWeight: 600 }}>已售 {p.sales || 0}</span>
                          </div>
                        </div>
                      </div>
                      <div style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <span style={{ fontSize: 15, fontWeight: 700, color: TK.black, letterSpacing: '-0.02em' }}>¥{Number(p.price)}</span>
                        {p.original_price && Number(p.original_price) > Number(p.price) && (
                          <span style={{ marginLeft: 5, fontSize: 11.5, color: TK.mutedSoft, textDecoration: 'line-through' }}>¥{Number(p.original_price)}</span>
                        )}
                      </div>
                      <div style={{ textAlign: 'center', fontSize: 13.5, color: isSoldOut ? '#d92d20' : TK.muted, whiteSpace: 'nowrap' }}>{isSoldOut ? '缺货' : p.stock}</div>
                      <div style={{ textAlign: 'right' }}>
                        <button onClick={(e) => { e.stopPropagation(); if (isSoldOut) showToast('该商品已缺货'); else openBuy(p); }} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 34, padding: '0 14px', borderRadius: 999, border: 'none', background: isSoldOut ? TK.bg : TK.black, color: isSoldOut ? TK.mutedSoft : '#fff', fontSize: 12.5, fontWeight: 700, cursor: isSoldOut ? 'not-allowed' : 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
                          {isSoldOut ? '缺货' : '购买'}
                        </button>
                      </div>
                    </div>
                  );
                })}

                {filteredProducts.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '56px 20px', color: TK.muted }}>
                    <div style={{ marginBottom: 12, opacity: 0.45, display: 'flex', justifyContent: 'center' }}>
                      <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke={TK.muted} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/>
                        <path d="m3.3 7 8.7 5 8.7-5"/>
                        <path d="M12 22V12"/>
                      </svg>
                    </div>
                    <div style={{ fontSize: 13.5 }}>{loadError || (keyword ? '没有找到相关商品' : '该分类暂无商品')}</div>
                    {loadError && <button className="tk-btn-dark" onClick={() => window.location.reload()} style={{ marginTop: 14, padding: '9px 22px', borderRadius: 999, background: TK.black, color: '#fff', border: 'none', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>刷新重试</button>}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
      )}

      {/* 悬浮联系按钮（电脑端与手机端统一，同参考站） */}
      {(
        <a href={site.customer_service || '/faq'} target={site.customer_service ? '_blank' : undefined} rel="noopener noreferrer" style={{ position: 'fixed', right: isMobile ? 14 : 24, bottom: isMobile ? 18 : 24, zIndex: 90, height: isMobile ? 44 : 46, padding: isMobile ? '0 16px' : '0 20px', borderRadius: 999, background: '#1e90ff', color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: isMobile ? 13.5 : 14, fontWeight: 600, textDecoration: 'none', boxShadow: '0 8px 24px rgba(30,144,255,0.35)', fontFamily: 'inherit' }}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
          联系我们
        </a>
      )}

      {/* 页脚 - Tokyo 风格 */}
      <footer style={{ borderTop: `1px solid ${TK.border}`, background: 'transparent' }}>
        <div style={{ maxWidth: 980, margin: '0 auto', padding: isMobile ? '22px 18px 18px' : '24px 22px 16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr', marginBottom: isMobile ? 16 : 20 }}>
            {/* 品牌区 */}
            <div style={{ textAlign: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, justifyContent: 'center' }}>
                <img src="/logo.png" alt="logo" style={{ width: 32, height: 32, borderRadius: 999, border: `1px solid ${TK.border}`, background: '#fff', boxSizing: 'border-box', objectFit: 'cover', display: 'block' }} />
                <span style={{ fontSize: 17, fontWeight: 800, letterSpacing: '-0.03em', color: TK.black }}>{site.site_name || '甜甜发卡'}</span>
              </div>
              <p style={{ fontSize: 12, color: TK.muted, lineHeight: 1.7, maxWidth: isMobile ? 300 : 320, margin: '0 auto' }}>{site.footer_desc || '专注苹果 iOS P12 个人证书签名，支持 IPA 签名、微信多开、软件多开与破解版软件安装，全能签、轻松签、万能签自签工具一站式自助下单。'}</p>
            </div>
          </div>
          {/* 底部版权 */}
          <div style={{ borderTop: `1px solid ${TK.border}`, paddingTop: 12, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: TK.muted, marginBottom: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <span>© {new Date().getFullYear()} {site.site_name || '甜甜发卡'}</span>
              {site.footer_link_text && site.footer_link_url && (
                <>
                  <span style={{ color: '#D1D1D6' }}>·</span>
                  <a href={site.footer_link_url} target="_blank" rel="noopener noreferrer" style={{ color: TK.link, textDecoration: 'none', fontSize: 11, lineHeight: 1.5, fontWeight: 500 }}>{site.footer_link_text}</a>
                </>
              )}
            </div>
            <div style={{ fontSize: 11, color: TK.mutedSoft }}>{site.icp_number || ''}</div>
          </div>
        </div>
      </footer>

      {/* 购买弹窗 */}
      {showBuy && selectedProduct && (
        <>
        {/* 毛玻璃底层：静态不参与动画，只合成一次，不随弹窗缩放重算 */}
        <div style={{
          position: 'fixed', inset: 0, zIndex: 200,
          background: 'rgba(0,0,0,0.38)',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
        }} />
        {/* 内容层：动画只在这一层跑，与模糊层互不干扰 */}
        <div style={{ position: 'fixed', inset: 0, zIndex: 201, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, animation: 'fadeIn 0.18s ease' }}>
          <div style={{ background: '#fff', borderRadius: isMobile ? 20 : 24, width: '100%', maxWidth: isMobile ? 400 : 460, maxHeight: '88vh', overflowY: 'auto', animation: 'scaleIn 0.22s cubic-bezier(0.4, 0, 0.2, 1)', boxShadow: isMobile ? '0 20px 60px rgba(0,0,0,0.18)' : '0 20px 50px rgba(0,0,0,0.12), 0 3px 6px rgba(0,0,0,0.08)', border: isMobile ? 'none' : '1px solid #e0e1e6', willChange: 'transform, opacity', transform: 'translateZ(0)' }}>
            <div style={{ padding: '18px 20px 14px', borderBottom: isMobile ? '1px solid #F2F2F7' : '1px solid #e0e1e6', display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'sticky', top: 0, background: '#fff', zIndex: 1 }}>
              <div style={{ fontSize: 17, fontWeight: isMobile ? 600 : 700 }}>{orderResult ? '订单详情' : '确认购买'}</div>
              <button onClick={closeModal} style={{ cursor: 'pointer', color: '#86868B', width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', background: '#F2F2F7', border: 'none', padding: 0, transition: 'all 0.2s ease' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#E5E5EA'; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#F2F2F7'; }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 6 6 18"/><path d="m6 6 12 12"/>
                </svg>
              </button>
            </div>
            <div style={{ padding: isMobile ? 20 : 24 }}>
              {/* 支付中 */}
              {qrCode && !orderResult?.cards && (
                <div style={{ textAlign: 'center' }}>
                  <div style={{ width: 180, height: 180, margin: '0 auto 16px', padding: 12, background: '#fff', border: '1px solid #E5E5EA', borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <img src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(qrCode)}`} alt="支付二维码" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                  </div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', background: isMobile ? '#F5F5F7' : '#f0f0f3', borderRadius: 980, fontSize: 13, color: isMobile ? '#007AFF' : '#1c2024', marginBottom: 12 }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: isMobile ? '#007AFF' : '#1c2024' }}></span>等待支付中...
                  </div>
                  <div style={{ fontSize: 13, color: '#86868B', marginBottom: 16 }}>订单号：{orderResult?.order_no || ''}</div>
                  <div style={{ fontSize: 24, fontWeight: 700, marginBottom: 16 }}>¥{Number(selectedProduct.price * quantity).toFixed(2)}</div>
                  <a href={qrCode} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 24px', background: isMobile ? '#1677FF' : '#000', color: '#fff', borderRadius: 980, fontSize: 14, fontWeight: 600, textDecoration: 'none', transition: 'all 0.2s ease' }} onMouseDown={(e) => { e.currentTarget.style.transform = 'scale(0.97)'; }} onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }} onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}>
                    <img src="/alipay-icon.png" alt="支付宝" style={{ width: 20, height: 20, borderRadius: 5, objectFit: 'cover', display: 'block' }} />
                    打开支付宝支付
                  </a>
                </div>
              )}
              {/* 支付成功 */}
              {Array.isArray(orderResult?.cards) && orderResult.cards.length > 0 && (
                <div style={{ textAlign: 'center' }}>
                  <div style={{ width: 56, height: 56, margin: '0 auto 14px', borderRadius: '50%', background: '#34C759', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20 6 9 17l-5-5"/>
                    </svg>
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 6 }}>支付成功</div>
                  <div style={{ fontSize: 13, color: '#86868B', marginBottom: 16 }}>卡密已自动发送，请妥善保管</div>
                  <div style={{ textAlign: 'left', marginBottom: 16 }}>
                    {orderResult.cards.map((c: any, i: number) => (
                      <div key={i} style={{ padding: '10px 12px', background: '#F5F5F7', borderRadius: 10, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 12, fontFamily: 'monospace', color: '#007AFF', wordBreak: 'break-all', flex: 1 }}>{typeof c === 'string' ? c : c.content}</span>
                        <button onClick={() => copyCard(typeof c === 'string' ? c : c.content, i)} style={{ padding: '5px 12px', background: copiedIdx === i ? '#34C759' : (isMobile ? '#007AFF' : '#000'), color: '#fff', border: 'none', borderRadius: 8, fontSize: 11, fontWeight: 500, cursor: 'pointer', flexShrink: 0 }}>{copiedIdx === i ? '已复制' : '复制'}</button>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={closeModal} style={{ flex: 1, padding: '10px', borderRadius: 12, border: 'none', background: '#F2F2F7', color: '#1d1d1f', fontSize: 13, cursor: 'pointer' }}>关闭</button>
                    <button onClick={goQuery} style={{ flex: 1, padding: '10px', borderRadius: 12, border: 'none', background: isMobile ? '#007AFF' : '#000', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>订单查询</button>
                  </div>
                </div>
              )}
              {/* 购买表单 */}
              {!qrCode && !orderResult?.cards && (
                isMobile ? (
                <>
                  <div style={{ padding: 12, background: '#F5F5F7', borderRadius: 12, marginBottom: 16, display: 'flex', gap: 12, alignItems: 'center' }}>
                    <div style={{ width: 48, height: 48, borderRadius: 10, background: '#E8E8ED', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <svg width="44" height="44" viewBox="0 0 44 44">
                        <defs>
                          <linearGradient id="p12card" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0" stopColor="#0A84FF"/>
                            <stop offset="1" stopColor="#0066D6"/>
                          </linearGradient>
                        </defs>
                        <rect x="2" y="4" width="40" height="36" rx="9" fill="url(#p12card)"/>
                        <circle cx="22" cy="9.5" r="1.8" fill="rgba(255,255,255,0.4)"/>
                        <text x="22" y="25.5" textAnchor="middle" fontFamily="-apple-system, 'SF Pro Display', sans-serif" fontSize="13" fontWeight="800" fill="#ffffff">P12</text>
                        <rect x="13" y="30" width="18" height="1.6" rx="0.8" fill="rgba(255,255,255,0.45)"/>
                        <rect x="16" y="33.5" width="12" height="1.6" rx="0.8" fill="rgba(255,255,255,0.25)"/>
                      </svg>
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{selectedProduct.name}</div>
                      <div style={{ fontSize: 12, color: '#86868B' }}>库存 {selectedProduct.stock} 件</div>
                    </div>
                    <div style={{ fontSize: 18, fontWeight: 700, color: '#FF3B30' }}>¥{Number(selectedProduct.price).toFixed(2)}</div>
                  </div>
                  {/* 商品详情 / 购买须知 / 使用教程 */}
                  {(() => {
                    const sections = [
                      { key: 'intro', title: '商品介绍', text: (detail?.description ?? selectedProduct.description ?? '') },
                      { key: 'notice', title: '购买须知', text: (detail?.purchase_notice ?? '') },
                      { key: 'tutorial', title: '使用教程', text: (detail?.tutorial ?? '') },
                    ].filter((s) => String(s.text || '').trim() !== '');
                    if (sections.length === 0) return null;
                    return (
                      <div style={{ border: '1px solid #E5E5EA', borderRadius: 12, marginBottom: 16, overflow: 'hidden' }}>
                        {sections.map((s, idx) => {
                          const open = openSection === s.key;
                          return (
                            <div key={s.key} style={{ borderTop: idx === 0 ? 'none' : '1px solid #F2F2F7' }}>
                              <button onClick={() => setOpenSection(open ? '' : s.key)} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '11px 14px', background: open ? '#F5F5F7' : '#fff', border: 'none', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left', transition: 'background 0.2s ease' }}>
                                <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: '#1d1d1f' }}>
                                  {s.key === 'intro' && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#007AFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>}
                                  {s.key === 'notice' && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FF9500" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>}
                                  {s.key === 'tutorial' && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34C759" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>}
                                  {s.title}
                                </span>
                                <span style={{ display: 'flex', alignItems: 'center', color: '#86868B', transition: 'transform .3s', transform: open ? 'rotate(180deg)' : 'none' }}>
                                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                                </span>
                              </button>
                              {open && (
                                <div style={{ padding: '0 14px 14px', background: '#F5F5F7', fontSize: 12.5, lineHeight: 1.75, color: '#4a4a4f', whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 220, overflowY: 'auto' }}>{s.text}</div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                  <div style={{ marginBottom: 14 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 6 }}>联系方式</div>
                    <input type="tel" placeholder="请输入手机号" value={contact} onChange={(e) => setContact(e.target.value.replace(/[^0-9]/g, ''))} maxLength={11} style={{ width: '100%', padding: '8px 12px', border: '1px solid #E5E5EA', background: '#fff', borderRadius: 10, fontSize: 13, outline: 'none', height: 38, boxSizing: 'border-box', transition: 'all 0.2s ease' }} onFocus={(e) => { e.currentTarget.style.borderColor = '#007AFF'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(0,122,255,0.1)'; }} onBlur={(e) => { e.currentTarget.style.borderColor = '#E5E5EA'; e.currentTarget.style.boxShadow = 'none'; }} />
                  </div>
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 6 }}>购买数量</div>
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      <button onClick={() => setQuantity(Math.max(1, quantity - 1))} style={{ width: 36, height: 36, border: '1px solid #E5E5EA', borderRight: 'none', background: '#F5F5F7', borderRadius: '10px 0 0 10px', cursor: 'pointer', fontSize: 16, fontWeight: 500, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>-</button>
                      <span style={{ fontSize: 16, fontWeight: 600, minWidth: 48, height: 36, textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #E5E5EA', background: '#fff' }}>{quantity}</span>
                      <button onClick={() => setQuantity(Math.min(selectedProduct.stock, quantity + 1))} style={{ width: 36, height: 36, border: '1px solid #E5E5EA', borderLeft: 'none', background: '#F5F5F7', borderRadius: '0 10px 10px 0', cursor: 'pointer', fontSize: 16, fontWeight: 500, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+</button>
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', background: '#F5F5F7', borderRadius: 10, marginBottom: 16 }}>
                    <span style={{ fontSize: 14, color: '#86868B' }}>合计</span>
                    <span style={{ fontSize: 20, fontWeight: 700, color: '#FF3B30' }}>¥{Number(selectedProduct.price * quantity).toFixed(2)}</span>
                  </div>
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 8 }}>支付方式</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', border: '1.5px solid #007AFF', borderRadius: 12, background: 'rgba(0,122,255,0.04)', transition: 'all 0.2s ease' }}>
                      <img src="/alipay-icon.png" alt="支付宝" style={{ width: 32, height: 32, borderRadius: 8, objectFit: 'cover', display: 'block', flexShrink: 0 }} />
                      <span style={{ fontSize: 14, fontWeight: 500, flex: 1 }}>支付宝</span>
                      <div style={{ width: 18, height: 18, borderRadius: '50%', border: '2px solid #007AFF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#007AFF' }}></div>
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <button onClick={closeModal} style={{ flex: 1, padding: '11px', borderRadius: 10, border: '1px solid #E5E5EA', background: '#fff', color: '#1d1d1f', fontSize: 14, fontWeight: 500, cursor: 'pointer', transition: 'all 0.2s ease' }} onMouseDown={(e) => { e.currentTarget.style.transform = 'scale(0.97)'; }} onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }} onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}>取消</button>
                    <button onClick={handleBuy} disabled={ordering || selectedProduct.stock <= 0} style={{ flex: 2, padding: '11px', borderRadius: 10, border: 'none', background: '#007AFF', color: '#fff', fontSize: 14, fontWeight: 600, cursor: ordering ? 'not-allowed' : 'pointer', opacity: ordering ? 0.6 : 1, transition: 'all 0.2s ease' }} onMouseDown={(e) => { if (!ordering) e.currentTarget.style.transform = 'scale(0.97)'; }} onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }} onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}>{ordering ? '处理中...' : '立即支付'}</button>
                  </div>
                  <div style={{ marginTop: 12, padding: '10px 14px', background: 'rgba(52,199,89,0.08)', borderRadius: 10, fontSize: 11, color: '#34C759', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                    </svg>
                    支付成功后自动发货，卡密可在订单查询中查看
                  </div>
                </>
                ) : (
                <>
                  {/* PC 端：小优商店风格购买表单 */}
                  <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', marginBottom: 16 }}>
                    <div style={{ width: 56, height: 56, flex: '0 0 56px', borderRadius: 14, border: `1px solid ${TK.border}`, background: TK.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                      {selectedProduct.image ? (
                        <img src={selectedProduct.image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                      ) : (
                        <svg width="40" height="40" viewBox="0 0 44 44">
                          <defs>
                            <linearGradient id="p12modal" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0" stopColor="#0A84FF"/>
                              <stop offset="1" stopColor="#0066D6"/>
                            </linearGradient>
                          </defs>
                          <rect x="2" y="4" width="40" height="36" rx="9" fill="url(#p12modal)"/>
                          <circle cx="22" cy="9.5" r="1.8" fill="rgba(255,255,255,0.4)"/>
                          <text x="22" y="25.5" textAnchor="middle" fontFamily="-apple-system, 'SF Pro Display', sans-serif" fontSize="13" fontWeight="800" fill="#ffffff">P12</text>
                          <rect x="13" y="30" width="18" height="1.6" rx="0.8" fill="rgba(255,255,255,0.45)"/>
                          <rect x="16" y="33.5" width="12" height="1.6" rx="0.8" fill="rgba(255,255,255,0.25)"/>
                        </svg>
                      )}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 600, color: TK.text, letterSpacing: '-0.02em', lineHeight: 1.4, wordBreak: 'break-word' }}>{selectedProduct.name}</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                        {selectedProduct.tag_text && <span className={(selectedProduct.tag_color || '').includes('gradient') ? 'tag-sweep' : ''} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 21, padding: '0 8px', borderRadius: 999, background: selectedProduct.tag_color || '#FF9500', color: '#fff', fontSize: 10.5, fontWeight: 700 }}>{selectedProduct.tag_text}</span>}
                        {selectedProduct.is_hot == 1 && <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 21, padding: '0 8px', borderRadius: 999, background: 'rgba(255,149,0,0.14)', color: '#b25a00', fontSize: 10.5, fontWeight: 700 }}>热门</span>}
                        {selectedProduct.is_top == 1 && <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 21, padding: '0 8px', borderRadius: 999, background: 'rgba(13,116,206,0.1)', color: TK.link, fontSize: 10.5, fontWeight: 700 }}>置顶</span>}
                        <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 21, padding: '0 8px', borderRadius: 999, background: TK.bg, color: TK.muted, fontSize: 10.5, fontWeight: 600 }}>库存 {selectedProduct.stock} 件</span>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 20 }}>
                    <span style={{ fontSize: 26, fontWeight: 800, color: TK.black, letterSpacing: '-0.03em' }}>¥{Number(selectedProduct.price).toFixed(2)}</span>
                    {selectedProduct.original_price && Number(selectedProduct.original_price) > Number(selectedProduct.price) && (
                      <span style={{ fontSize: 13, color: TK.mutedSoft, textDecoration: 'line-through' }}>¥{Number(selectedProduct.original_price).toFixed(2)}</span>
                    )}
                  </div>

                  <div style={{ marginBottom: 16 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: TK.text, marginBottom: 8 }}>联系方式</div>
                    <input type="tel" placeholder="请输入手机号" value={contact} onChange={(e) => setContact(e.target.value.replace(/[^0-9]/g, ''))} maxLength={11} style={{ width: '100%', height: 42, padding: '0 14px', border: '1px solid #d9d9e0', background: '#fff', borderRadius: 12, fontSize: 13.5, color: TK.text, outline: 'none', boxSizing: 'border-box', transition: 'all 0.2s ease' }} onFocus={(e) => { e.currentTarget.style.borderColor = TK.black; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(0,0,0,0.06)'; }} onBlur={(e) => { e.currentTarget.style.borderColor = '#d9d9e0'; e.currentTarget.style.boxShadow = 'none'; }} />
                    <div style={{ marginTop: 6, fontSize: 11.5, color: TK.mutedSoft, display: 'flex', alignItems: 'center', gap: 5 }}>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
                      仅用于查询订单，不会发送任何信息
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 16 }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: TK.text, marginBottom: 8 }}>购买数量</div>
                      <div style={{ display: 'flex', alignItems: 'center' }}>
                        <button onClick={() => setQuantity(Math.max(1, quantity - 1))} style={{ width: 40, height: 38, border: '1px solid #d9d9e0', borderRadius: '10px 0 0 10px', background: '#fff', cursor: 'pointer', fontSize: 15, fontWeight: 500, display: 'flex', alignItems: 'center', justifyContent: 'center', color: TK.text, transition: 'background .2s ease' }} onMouseEnter={(e) => { e.currentTarget.style.background = TK.bg; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; }}>-</button>
                        <span style={{ fontSize: 15, fontWeight: 700, minWidth: 52, height: 38, textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #d9d9e0', borderLeft: 'none', borderRight: 'none', background: '#fff', color: TK.text }}>{quantity}</span>
                        <button onClick={() => setQuantity(Math.min(selectedProduct.stock, quantity + 1))} style={{ width: 40, height: 38, border: '1px solid #d9d9e0', borderRadius: '0 10px 10px 0', background: '#fff', cursor: 'pointer', fontSize: 15, fontWeight: 500, display: 'flex', alignItems: 'center', justifyContent: 'center', color: TK.text, transition: 'background .2s ease' }} onMouseEnter={(e) => { e.currentTarget.style.background = TK.bg; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; }}>+</button>
                      </div>
                    </div>
                    <span style={{ fontSize: 12, color: TK.muted, marginBottom: 6 }}>库存 {selectedProduct.stock} 件</span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', background: TK.bg, borderRadius: 12, marginBottom: 16 }}>
                    <span style={{ fontSize: 13, color: TK.muted }}>合计</span>
                    <span style={{ fontSize: 20, fontWeight: 800, color: TK.black, letterSpacing: '-0.02em' }}>¥{Number(selectedProduct.price * quantity).toFixed(2)}</span>
                  </div>

                  {/* 商品详情 / 购买须知 / 使用教程 */}
                  {(() => {
                    const sections = [
                      { key: 'intro', title: '商品介绍', text: (detail?.description ?? selectedProduct.description ?? '') },
                      { key: 'notice', title: '购买须知', text: (detail?.purchase_notice ?? '') },
                      { key: 'tutorial', title: '使用教程', text: (detail?.tutorial ?? '') },
                    ].filter((s) => String(s.text || '').trim() !== '');
                    if (sections.length === 0) return null;
                    return (
                      <div style={{ border: `1px solid ${TK.border}`, borderRadius: 12, marginBottom: 18, overflow: 'hidden' }}>
                        {sections.map((s, idx) => {
                          const open = openSection === s.key;
                          return (
                            <div key={s.key} style={{ borderTop: idx === 0 ? 'none' : `1px solid ${TK.border}` }}>
                              <button onClick={() => setOpenSection(open ? '' : s.key)} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '11px 14px', background: open ? TK.bg : '#fff', border: 'none', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left', transition: 'background 0.2s ease' }}>
                                <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: TK.text }}>
                                  {s.key === 'intro' && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0d74ce" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>}
                                  {s.key === 'notice' && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FF9500" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>}
                                  {s.key === 'tutorial' && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34C759" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>}
                                  {s.title}
                                </span>
                                <span style={{ display: 'flex', alignItems: 'center', color: TK.muted, transition: 'transform .3s', transform: open ? 'rotate(180deg)' : 'none' }}>
                                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                                </span>
                              </button>
                              {open && (
                                <div style={{ padding: '0 14px 14px', background: TK.bg, fontSize: 12.5, lineHeight: 1.75, color: TK.mutedStrong, whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 220, overflowY: 'auto' }}>{s.text}</div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}

                  <div style={{ marginBottom: 18 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: TK.text, marginBottom: 8 }}>付款方式</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', border: `1.5px solid ${TK.black}`, borderRadius: 12, background: '#fff' }}>
                      <img src="/alipay-icon.png" alt="支付宝" style={{ width: 28, height: 28, borderRadius: 7, objectFit: 'cover', display: 'block', flexShrink: 0 }} />
                      <span style={{ fontSize: 13.5, fontWeight: 600, color: TK.text, flex: 1 }}>支付宝</span>
                      <div style={{ width: 18, height: 18, borderRadius: '50%', border: `2px solid ${TK.black}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <div style={{ width: 8, height: 8, borderRadius: '50%', background: TK.black }}></div>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 10 }}>
                    <button onClick={closeModal} style={{ flex: 1, height: 44, borderRadius: 999, border: '1px solid #d9d9e0', background: '#fff', color: TK.text, fontSize: 13.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', transition: 'all .2s ease' }} onMouseEnter={(e) => { e.currentTarget.style.background = TK.bg; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; }} onMouseDown={(e) => { e.currentTarget.style.transform = 'scale(0.97)'; }} onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}>取消</button>
                    <button onClick={handleBuy} disabled={ordering || selectedProduct.stock <= 0} className="tk-btn-dark" style={{ flex: 2, height: 44, borderRadius: 999, border: 'none', background: TK.black, color: '#fff', fontSize: 13.5, fontWeight: 700, cursor: ordering ? 'not-allowed' : 'pointer', opacity: ordering ? 0.6 : 1, fontFamily: 'inherit' }}>{ordering ? '处理中...' : '立即支付'}</button>
                  </div>

                  <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 11.5, color: TK.muted }}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                    </svg>
                    支付成功后自动发货，卡密可在订单查询中查看
                  </div>
                </>
                )
              )}
            </div>
          </div>
        </div>
        </>
      )}

      {/* Toast 提示 */}
      {toast && (
        <div style={{ position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', zIndex: 9999, background: 'rgba(0,0,0,0.75)', color: '#fff', padding: '12px 24px', borderRadius: 12, fontSize: 14, fontWeight: 500, backdropFilter: 'blur(10px)', animation: 'fadeIn 0.2s ease', boxShadow: '0 8px 32px rgba(0,0,0,0.2)' }}>
          {toast}
        </div>
      )}
    </div>
  );
}