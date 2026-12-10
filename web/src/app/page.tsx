'use client';
import { useState, useEffect, useCallback, useRef } from 'react';
import Navbar from '@/components/Navbar';

const API_BASE = 'https://api.puaaa.cn/api';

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

  const filteredProducts = Array.isArray(products) ? (activeCategory === 'all' ? products : products.filter(p => String(p?.category_id) === String(activeCategory))) : [];

  const openBuy = (p: any) => {
    setSelectedProduct(p);
    setQuantity(1);
    setContact('');
    setOrderResult(null);
    setQrCode('');
    setPolling(false);
    setDetail(null);
    setOpenSection('intro');
    setShowBuy(true);
    // 等弹窗动画播完再请求详情，避免动画期间重渲染整页导致掉帧
    setTimeout(() => {
      fetch(`${API_BASE}/product_detail.php?id=${p.id}`).then(r => r.json()).then(d => {
        if (d && d.code === 0 && d.data) setDetail(d.data);
      }).catch(() => {});
    }, 400);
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
    <div style={{ minHeight: '100vh', background: '#ffffff', color: '#1d1d1f', fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif' }}>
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
        <div style={{ maxWidth: 980, margin: '0 auto', padding: isMobile ? '82px 14px 32px' : '92px 22px 56px', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
          <div style={{ color: '#86868B', fontSize: 14 }}>加载中...</div>
        </div>
      ) : (
      <div style={{ maxWidth: 980, margin: '0 auto', padding: isMobile ? '82px 14px 32px' : '92px 22px 56px' }}>
        {/* Hero */}
        <div style={{ position: 'relative', textAlign: 'center', marginBottom: isMobile ? 28 : 48, padding: isMobile ? '8px 0 0' : '16px 0 0' }}>
          {/* 背景淡蓝光晕 */}
          <div style={{ position: 'absolute', left: '50%', top: isMobile ? -20 : -40, transform: 'translateX(-50%)', width: isMobile ? 320 : 640, height: isMobile ? 160 : 280, background: 'radial-gradient(ellipse at center, rgba(0,122,255,0.13) 0%, rgba(0,122,255,0.05) 45%, rgba(0,122,255,0) 72%)', filter: 'blur(30px)', zIndex: 0, pointerEvents: 'none' }} />
          <div style={{ position: 'relative', zIndex: 1, animation: 'slideUp 0.7s ease-out both' }}>
            {/* 信任状徽章 */}
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 14px', borderRadius: 980, background: 'rgba(0,122,255,0.10)', border: '1px solid rgba(0,122,255,0.15)', color: '#007AFF', fontSize: isMobile ? 11 : 12, fontWeight: 600, letterSpacing: 0.3, marginBottom: isMobile ? 14 : 20 }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 6a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>
              不越狱可用 · 全机型支持
            </div>
            <h1 style={{ fontSize: isMobile ? 28 : 48, fontWeight: 800, marginBottom: 14, lineHeight: 1.12, letterSpacing: '-0.02em', background: 'linear-gradient(180deg, #1d1d1f 0%, #1d1d1f 55%, #2f6fd6 100%)', WebkitBackgroundClip: 'text', backgroundClip: 'text', WebkitTextFillColor: 'transparent', color: 'transparent' }}>{site.banner_title || '苹果证书签名，即买即用。'}</h1>
            <p style={{ fontSize: isMobile ? 13 : 16, color: '#6e6e73', marginBottom: 0, letterSpacing: 0.2, lineHeight: 1.6 }}>{site.banner_subtitle || 'P12个人证书 · iOS自签 · IPA签名 · 微信多开 · 软件多开 · 破解版软件安装'}</p>
          </div>
        </div>

        {/* 分类 - 毛玻璃悬浮条 */}
        {Array.isArray(categories) && categories.length > 0 && (
          <div style={{ position: 'sticky', top: isMobile ? 74 : 84, zIndex: 20, marginBottom: isMobile ? 16 : 24, background: 'rgba(255,255,255,0.85)', backdropFilter: 'saturate(180%) blur(20px)', WebkitBackdropFilter: 'saturate(180%) blur(20px)', borderRadius: 980, boxShadow: '0 4px 20px rgba(0,0,0,0.06)', border: '1px solid rgba(0,0,0,0.04)', padding: 6 }}>
            <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingRight: isMobile ? 24 : 0, scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
              <span onClick={() => setActiveCategory('all')} style={{ padding: '7px 16px', borderRadius: 980, fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', background: activeCategory === 'all' ? '#fff' : 'transparent', color: activeCategory === 'all' ? '#007AFF' : '#1d1d1f', border: activeCategory === 'all' ? '1.5px solid #007AFF' : '1.5px solid transparent', transition: 'all 0.2s ease', flexShrink: 0 }}>全部</span>
              {categories.map((cat) => (
                <span key={cat.id} onClick={() => setActiveCategory(cat.id)} style={{ padding: '7px 16px', borderRadius: 980, fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', background: activeCategory === cat.id ? '#fff' : 'transparent', color: activeCategory === cat.id ? '#007AFF' : '#1d1d1f', border: activeCategory === cat.id ? '1.5px solid #007AFF' : '1.5px solid transparent', transition: 'all 0.2s ease', flexShrink: 0 }}>
                  {cat.name}
                </span>
              ))}
            </div>
            {isMobile && categories.length > 3 && (
              <div style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 28, background: 'linear-gradient(to right, transparent, rgba(255,255,255,0.85))', pointerEvents: 'none', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', borderRadius: '0 980 980 0' }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#86868B" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style={{ marginRight: 6 }}>
                  <path d="m9 18 6-6-6-6"/>
                </svg>
              </div>
            )}
          </div>
        )}

        {/* 商品列表 */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(220px, 1fr))', gap: isMobile ? 8 : 10, padding: isMobile ? '0 4px' : 0 }}>
          {filteredProducts.map((p) => {
            const isSoldOut = Number(p.stock) === 0;
            return (
            <div key={p.id} onClick={() => { if (isSoldOut) { showToast('该商品已缺货'); } else { openBuy(p); } }} onMouseEnter={() => !isSoldOut && setHoveredProduct(p.id)} onMouseLeave={() => setHoveredProduct(null)} style={{
              background: '#fff', borderRadius: isMobile ? 14 : 16, cursor: isSoldOut ? 'not-allowed' : 'pointer',
              opacity: isSoldOut ? 0.55 : 1,
              border: isMobile ? '1px solid rgba(0,0,0,0.08)' : (hoveredProduct === p.id ? '1px solid rgba(0,122,255,0.25)' : '1px solid rgba(0,0,0,0.08)'),
              boxShadow: isMobile ? '0 1px 4px rgba(0,0,0,0.04)' : (hoveredProduct === p.id ? '0 12px 32px rgba(0,0,0,0.1)' : '0 2px 10px rgba(0,0,0,0.05)'),
              padding: isMobile ? '8px 10px' : '10px 12px',
              display: 'flex', flexDirection: isMobile ? 'row' : 'column', gap: isMobile ? 12 : 0, alignItems: isMobile ? 'center' : 'stretch',
              transform: isMobile || isSoldOut ? 'none' : (hoveredProduct === p.id ? 'translateY(-2px) scale(1.01)' : 'translateY(0) scale(1)'),
              transition: isMobile ? 'none' : 'transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease'
            }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 4, flexWrap: 'wrap' }}>
                  {p.tag_text && <span className={(p.tag_color||'').includes('gradient') ? 'tag-sweep' : ''} style={{ padding: '2px 8px', borderRadius: 980, background: p.tag_color || '#FF9500', color: '#fff', fontSize: 10, fontWeight: 700, letterSpacing: 0.5 }}>{p.tag_text}</span>}
                  {p.is_hot == 1 && <span style={{ padding: '2px 8px', borderRadius: 980, background: 'linear-gradient(135deg, #FF9500, #FF3B30)', color: '#fff', fontSize: 10, fontWeight: 700, letterSpacing: 0.5 }}>热门</span>}
                  {p.is_top == 1 && <span style={{ padding: '2px 8px', borderRadius: 980, background: 'linear-gradient(135deg, #AF52DE, #5856D6)', color: '#fff', fontSize: 10, fontWeight: 700, letterSpacing: 0.5 }}>置顶</span>}
                  {p.category_name && <span style={{ padding: '2px 8px', borderRadius: 980, background: '#F2F2F7', color: '#86868B', fontSize: 10, fontWeight: 500 }}>{p.category_name}</span>}
                </div>
                <div style={{ fontSize: isMobile ? 14 : 15, fontWeight: 600, marginBottom: 4, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: isMobile ? 1 : 2, WebkitBoxOrient: 'vertical', lineHeight: 1.4, color: p.stock === 0 ? '#86868B' : '#1d1d1f' }}>{p.name}</div>
                {p.description && <div style={{ fontSize: isMobile ? 11 : 12, color: '#86868B', marginBottom: 4, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: isMobile ? 1 : 1, WebkitBoxOrient: 'vertical', lineHeight: 1.4 }}>{p.description}</div>}
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                  <span style={{ fontSize: isMobile ? 16 : 19, fontWeight: 700, color: '#FF3B30' }}><span style={{ fontSize: isMobile ? 10 : 12, fontWeight: 600 }}>¥</span>{Number(p.price).toFixed(2)}</span>
                  {p.original_price && Number(p.original_price) > Number(p.price) && <span style={{ fontSize: isMobile ? 10 : 12, color: '#86868B', textDecoration: 'line-through' }}>¥{Number(p.original_price).toFixed(2)}</span>}
                </div>
                {!isMobile && <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, fontSize: 11, color: '#86868B' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6L9 17l-5-5"/></svg>已售 {p.sales || 0}</span>
                  <span style={{ width: 3, height: 3, borderRadius: '50%', background: '#E5E5EA' }}/>
                  <span style={{ color: p.stock === 0 ? '#FF3B30' : (p.stock <= 10 ? '#FF9500' : '#34C759'), fontWeight: 500 }}>{p.stock === 0 ? '已售罄' : (p.stock <= 10 ? '库存紧张' : '库存充足')}</span>
                </div>}
                {isMobile && <div style={{ fontSize: 10, color: '#86868B', marginTop: 4 }}>已售{p.sales || 0} · <span style={{ color: p.stock === 0 ? '#FF3B30' : (p.stock <= 10 ? '#FF9500' : '#34C759') }}>{p.stock === 0 ? '无货' : (p.stock <= 10 ? '仅剩少量' : '库存充足')}</span></div>}
              </div>
              {isMobile ? (
                <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'center' }}>
                  <span style={{ padding: '6px 16px', borderRadius: 980, background: p.stock > 0 ? '#007AFF' : '#F2F2F7', color: p.stock > 0 ? '#fff' : '#86868B', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}>{p.stock > 0 ? '立即购买' : '缺货'}</span>
                </div>
              ) : (
                <div style={{ marginTop: 6, display: 'flex', justifyContent: 'flex-end' }}>
                  <span style={{ padding: '6px 16px', borderRadius: 980, background: p.stock > 0 ? '#007AFF' : '#F2F2F7', color: p.stock > 0 ? '#fff' : '#86868B', fontSize: 12, fontWeight: 600, transition: 'all 0.2s ease', transform: hoveredProduct === p.id ? 'scale(1.05)' : 'scale(1)' }}>{p.stock > 0 ? '立即购买' : '缺货'}</span>
                </div>
              )}
            </div>
          )
          })}
        </div>

        {filteredProducts.length === 0 && (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: '#86868B' }}>
            <div style={{ marginBottom: 12, opacity: 0.3 }}>
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#86868B" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/>
                <path d="m3.3 7 8.7 5 8.7-5"/>
                <path d="M12 22V12"/>
              </svg>
            </div>
            <div style={{ fontSize: 14 }}>{loadError || '该分类暂无商品'}</div>
            {loadError && <button onClick={() => window.location.reload()} style={{ marginTop: 12, padding: '8px 20px', borderRadius: 980, background: '#007AFF', color: '#fff', border: 'none', fontSize: 13, fontWeight: 500, cursor: 'pointer' }}>刷新重试</button>}
          </div>
        )}
      </div>
      )}

      {/* 页脚 - AppStore 风格 */}
      <footer style={{ borderTop: '1px solid rgba(0,0,0,0.05)', background: '#F5F5F7' }}>
        <div style={{ maxWidth: 980, margin: '0 auto', padding: isMobile ? '20px 20px 16px' : '24px 22px 16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr', marginBottom: isMobile ? 16 : 20 }}>
            {/* 品牌区 */}
            <div style={{ textAlign: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, justifyContent: 'center' }}>
                <img src="/logo.png" alt="logo" style={{ width: 32, height: 32, borderRadius: 9, objectFit: 'cover', display: 'block' }} />
                <span style={{ fontSize: 17, fontWeight: 700, color: '#1d1d1f' }}>{site.site_name || '甜甜发卡'}</span>
              </div>
              <p style={{ fontSize: 12, color: '#86868B', lineHeight: 1.7, maxWidth: isMobile ? 280 : 300, margin: '0 auto' }}>{site.footer_desc || '专注苹果 iOS P12 个人证书签名，支持 IPA 签名、微信多开、软件多开与破解版软件安装，全能签、轻松签、万能签自签工具一站式自助下单。'}</p>
            </div>
          </div>
          {/* 底部版权 */}
          <div style={{ borderTop: '1px solid rgba(0,0,0,0.05)', paddingTop: 12, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: '#86868B', marginBottom: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <span>© {new Date().getFullYear()} {site.site_name || '甜甜发卡'}</span>
              {site.footer_link_text && site.footer_link_url && (
                <>
                  <span style={{ color: '#D1D1D6' }}>·</span>
                  <a href={site.footer_link_url} target="_blank" rel="noopener noreferrer" style={{ color: '#007AFF', textDecoration: 'none', fontSize: 11, lineHeight: 1.5, fontWeight: 400 }}>{site.footer_link_text}</a>
                </>
              )}
            </div>
            <div style={{ fontSize: 11, color: '#AEAEB2' }}>{site.icp_number || ''}</div>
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
          <div style={{ background: '#fff', borderRadius: 20, width: '100%', maxWidth: 400, maxHeight: '88vh', overflowY: 'auto', animation: 'scaleIn 0.22s cubic-bezier(0.4, 0, 0.2, 1)', boxShadow: '0 20px 60px rgba(0,0,0,0.18)', willChange: 'transform, opacity', transform: 'translateZ(0)' }}>
            <div style={{ padding: '18px 20px 14px', borderBottom: '1px solid #F2F2F7', display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'sticky', top: 0, background: '#fff', zIndex: 1 }}>
              <div style={{ fontSize: 17, fontWeight: 600 }}>{orderResult ? '订单详情' : '确认购买'}</div>
              <button onClick={closeModal} style={{ cursor: 'pointer', color: '#86868B', width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', background: '#F2F2F7', border: 'none', padding: 0, transition: 'all 0.2s ease' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#E5E5EA'; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#F2F2F7'; }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 6 6 18"/><path d="m6 6 12 12"/>
                </svg>
              </button>
            </div>
            <div style={{ padding: 20 }}>
              {/* 支付中 */}
              {qrCode && !orderResult?.cards && (
                <div style={{ textAlign: 'center' }}>
                  <div style={{ width: 180, height: 180, margin: '0 auto 16px', padding: 12, background: '#fff', border: '1px solid #E5E5EA', borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <img src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(qrCode)}`} alt="支付二维码" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                  </div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', background: '#F5F5F7', borderRadius: 980, fontSize: 13, color: '#007AFF', marginBottom: 12 }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#007AFF' }}></span>等待支付中...
                  </div>
                  <div style={{ fontSize: 13, color: '#86868B', marginBottom: 16 }}>订单号：{orderResult?.order_no || ''}</div>
                  <div style={{ fontSize: 24, fontWeight: 700, marginBottom: 16 }}>¥{Number(selectedProduct.price * quantity).toFixed(2)}</div>
                  <a href={qrCode} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 24px', background: '#1677FF', color: '#fff', borderRadius: 980, fontSize: 14, fontWeight: 600, textDecoration: 'none', transition: 'all 0.2s ease' }} onMouseDown={(e) => { e.currentTarget.style.transform = 'scale(0.97)'; }} onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }} onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}>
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
                        <button onClick={() => copyCard(typeof c === 'string' ? c : c.content, i)} style={{ padding: '5px 12px', background: copiedIdx === i ? '#34C759' : '#007AFF', color: '#fff', border: 'none', borderRadius: 8, fontSize: 11, fontWeight: 500, cursor: 'pointer', flexShrink: 0 }}>{copiedIdx === i ? '已复制' : '复制'}</button>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={closeModal} style={{ flex: 1, padding: '10px', borderRadius: 12, border: 'none', background: '#F2F2F7', color: '#1d1d1f', fontSize: 13, cursor: 'pointer' }}>关闭</button>
                    <button onClick={goQuery} style={{ flex: 1, padding: '10px', borderRadius: 12, border: 'none', background: '#007AFF', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>订单查询</button>
                  </div>
                </div>
              )}
              {/* 购买表单 */}
              {!qrCode && !orderResult?.cards && (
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