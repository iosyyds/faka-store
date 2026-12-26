'use client';
import { useState, useEffect, useRef } from 'react';
import Navbar from '@/components/Navbar';
import { softTagStyle, SOFT_BADGE } from '@/lib/tag';

const API_BASE = 'https://api.puaaa.cn/api';

// PC 端桌面风格配色（与首页一致）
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

export default function ProductPage() {
  const [product, setProduct] = useState<any>(null);
  const [site, setSite] = useState<any>({});
  const [notFound, setNotFound] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [isWechat, setIsWechat] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [contact, setContact] = useState('');
  const [ordering, setOrdering] = useState(false);
  const [orderResult, setOrderResult] = useState<any>(null);
  const [qrCode, setQrCode] = useState('');
  const [polling, setPolling] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [toast, setToast] = useState('');
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2000);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pid = params.get('id') || '';
    setIsMobile(window.innerWidth < 768);
    setIsWechat(/MicroMessenger/i.test(navigator.userAgent));
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);

    fetch(`${API_BASE}/site.php`).then(r => r.json()).then(d => setSite(d?.data && typeof d.data === 'object' ? d.data : {})).catch(() => {});

    if (!pid) { setNotFound(true); setLoaded(true); }
    else {
      fetch(`${API_BASE}/product_detail.php?id=${pid}`).then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      }).then(d => {
        if (d && d.code === 0 && d.data) {
          setProduct(d.data);
          if (document && d.data.name) document.title = `${d.data.name} - ${site.site_name || '甜甜发卡'}`;
        } else {
          setNotFound(true);
        }
      }).catch(() => setNotFound(true)).finally(() => setLoaded(true));
    }
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const pollOrder = (orderId: string) => {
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
  };

  const handleBuy = () => {
    if (!contact.trim()) { showToast('请填写手机号'); return; }
    if (!product) return;
    setOrdering(true);
    fetch(`${API_BASE}/order_create.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: product.id, quantity, contact, pay_method: 'alipay' })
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
    }).catch(() => showToast('网络错误，请重试')).finally(() => setOrdering(false));
  };

  const copyCard = (text: string, idx: number) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => { setCopiedIdx(idx); setTimeout(() => setCopiedIdx(null), 1500); }).catch(() => {});
    }
  };

  const shareProduct = () => {
    const url = window.location.href;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => showToast('链接已复制，快去分享吧')).catch(() => showToast(url));
    } else {
      showToast(url);
    }
  };

  const isSoldOut = product ? Number(product.stock) === 0 : false;
  const hasCards = Array.isArray(orderResult?.cards) && orderResult.cards.length > 0;

  /* ===== 商品缩略图 SVG（无图时的默认图标，SVG 不用 emoji） ===== */
  const thumbSvg = (size: number, gradId: string) => (
    <svg width={size} height={size} viewBox="0 0 44 44">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0A84FF"/>
          <stop offset="1" stopColor="#0066D6"/>
        </linearGradient>
      </defs>
      <rect x="2" y="4" width="40" height="36" rx="9" fill={`url(#${gradId})`}/>
      <circle cx="22" cy="9.5" r="1.8" fill="rgba(255,255,255,0.4)"/>
      <text x="22" y="25.5" textAnchor="middle" fontFamily="-apple-system, 'SF Pro Display', sans-serif" fontSize="13" fontWeight="800" fill="#ffffff">P12</text>
      <rect x="13" y="30" width="18" height="1.6" rx="0.8" fill="rgba(255,255,255,0.45)"/>
      <rect x="16" y="33.5" width="12" height="1.6" rx="0.8" fill="rgba(255,255,255,0.25)"/>
    </svg>
  );

  const tagsRow = (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
      {product?.tag_text && <span className={(product.tag_color || '').includes('gradient') ? 'tag-sweep' : ''} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 28, padding: '0 11px', borderRadius: 999, ...softTagStyle(product.tag_color), fontSize: 12, fontWeight: 700, letterSpacing: '0.01em', lineHeight: 1 }}>{product.tag_text}</span>}
      {product?.is_hot == 1 && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 28, padding: '0 11px', borderRadius: 999, ...SOFT_BADGE.orange, fontSize: 12, fontWeight: 700, letterSpacing: '0.01em', lineHeight: 1 }}>热门</span>}
      {product?.is_top == 1 && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 28, padding: '0 11px', borderRadius: 999, ...SOFT_BADGE.blue, fontSize: 12, fontWeight: 700, letterSpacing: '0.01em', lineHeight: 1 }}>置顶</span>}
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 28, padding: '0 11px', borderRadius: 999, ...SOFT_BADGE.green, fontSize: 12, fontWeight: 700, letterSpacing: '0.01em', lineHeight: 1 }}>库存 {product?.stock} 件</span>
      <button onClick={shareProduct} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, minHeight: 28, padding: '0 11px', borderRadius: 999, border: 'none', ...SOFT_BADGE.blue, fontSize: 12, fontWeight: 700, letterSpacing: '0.01em', lineHeight: 1, cursor: 'pointer', fontFamily: 'inherit', transition: 'filter .2s ease' }} onMouseEnter={(e) => { e.currentTarget.style.filter = 'brightness(0.96)'; }} onMouseLeave={(e) => { e.currentTarget.style.filter = 'none'; }}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
        分享
      </button>
    </div>
  );

  /* ===== 购买区三态 ===== */
  const buyPanel = !product ? null : hasCards ? (
    /* 支付成功 */
    <div>
      <div style={{ width: 56, height: 56, margin: '0 0 14px', borderRadius: '50%', background: '#34C759', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
      </div>
      <div style={{ fontSize: 18, fontWeight: 700, color: TK.text, marginBottom: 6 }}>支付成功</div>
      <div style={{ fontSize: 13, color: TK.muted, marginBottom: 16 }}>卡密已自动发送，请妥善保管</div>
      <div style={{ marginBottom: 16 }}>
        {orderResult.cards.map((c: any, i: number) => (
          <div key={i} style={{ padding: '10px 12px', background: TK.bg, borderRadius: 10, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, fontFamily: 'monospace', color: TK.text, wordBreak: 'break-all', flex: 1 }}>{typeof c === 'string' ? c : c.content}</span>
            <button onClick={() => copyCard(typeof c === 'string' ? c : c.content, i)} style={{ padding: '5px 12px', background: copiedIdx === i ? '#34C759' : TK.black, color: '#fff', border: 'none', borderRadius: 8, fontSize: 11, fontWeight: 500, cursor: 'pointer', flexShrink: 0 }}>{copiedIdx === i ? '已复制' : '复制'}</button>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <a href="/" style={{ flex: 1, height: 44, borderRadius: 999, border: `1px solid ${TK.borderStrong}`, background: '#fff', color: TK.text, fontSize: 13, fontWeight: 600, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>返回商品列表</a>
        <a href="/query" style={{ flex: 1, height: 44, borderRadius: 999, border: 'none', background: TK.black, color: '#fff', fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>订单查询</a>
      </div>
    </div>
  ) : qrCode ? (
    /* 支付中 */
    <div style={{ textAlign: 'center' }}>
      <div style={{ width: 180, height: 180, margin: '0 auto 16px', padding: 12, background: '#fff', border: `1px solid ${TK.border}`, borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <img src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(qrCode)}`} alt="支付二维码" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
      </div>
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', background: TK.bg, borderRadius: 980, fontSize: 13, color: TK.text, marginBottom: 12 }}>
        <span style={{ width: 8, height: 8, borderRadius: '50%', background: TK.text }}></span>等待支付中...
      </div>
      <div style={{ fontSize: 13, color: TK.muted, marginBottom: 16 }}>订单号：{orderResult?.order_no || ''}</div>
      <div style={{ fontSize: 24, fontWeight: 800, color: TK.black, marginBottom: 16, letterSpacing: '-0.02em' }}>¥{Number(product.price * quantity).toFixed(2)}</div>
      <a href={qrCode} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 28px', background: TK.black, color: '#fff', borderRadius: 999, fontSize: 14, fontWeight: 700, textDecoration: 'none', transition: 'all 0.2s ease' }} onMouseDown={(e) => { e.currentTarget.style.transform = 'scale(0.97)'; }} onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }} onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}>
        <img src="/alipay-icon.png" alt="支付宝" style={{ width: 20, height: 20, borderRadius: 5, objectFit: 'cover', display: 'block' }} />
        打开支付宝支付
      </a>
      <div style={{ marginTop: 14 }}>
        <a href="/" style={{ fontSize: 12.5, color: TK.muted, textDecoration: 'none' }}>返回商品列表</a>
      </div>
    </div>
  ) : (
    /* 购买表单 */
    <div>
      <div style={{ fontSize: isMobile ? 20 : 24, fontWeight: 750, color: TK.black, letterSpacing: '-0.03em', lineHeight: 1.25, wordBreak: 'break-word' }}>{product.name}</div>
      <div style={{ marginTop: 10 }}>{tagsRow}</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, margin: '16px 0 0' }}>
        <span style={{ fontSize: 30, fontWeight: 800, color: TK.black, letterSpacing: '-0.03em' }}>¥{Number(product.price).toFixed(2)}</span>
        {product.original_price && Number(product.original_price) > Number(product.price) && (
          <span style={{ fontSize: 14, color: TK.mutedSoft, textDecoration: 'line-through' }}>¥{Number(product.original_price).toFixed(2)}</span>
        )}
      </div>

      <div style={{ borderTop: `1px solid ${TK.border}`, margin: '20px 0', display: isMobile ? 'block' : 'none' }} />

      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: TK.text, marginBottom: 8 }}>联系方式</div>
        <input type="tel" placeholder="请输入手机号" value={contact} onChange={(e) => setContact(e.target.value.replace(/[^0-9]/g, ''))} maxLength={11} style={{ width: '100%', height: 44, padding: '0 14px', border: '1px solid #d9d9e0', background: '#fff', borderRadius: 12, fontSize: 14, color: TK.text, outline: 'none', boxSizing: 'border-box', transition: 'all 0.2s ease' }} onFocus={(e) => { e.currentTarget.style.borderColor = TK.black; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(0,0,0,0.06)'; }} onBlur={(e) => { e.currentTarget.style.borderColor = '#d9d9e0'; e.currentTarget.style.boxShadow = 'none'; }} />
        <div style={{ marginTop: 6, fontSize: 11.5, color: TK.mutedSoft, display: 'flex', alignItems: 'center', gap: 5 }}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
          仅用于查询订单，不会发送任何信息
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, color: TK.text, marginBottom: 8 }}>购买数量</div>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <button onClick={() => setQuantity(Math.max(1, quantity - 1))} style={{ width: 42, height: 40, border: '1px solid #d9d9e0', borderRadius: '10px 0 0 10px', background: '#fff', cursor: 'pointer', fontSize: 15, fontWeight: 500, display: 'flex', alignItems: 'center', justifyContent: 'center', color: TK.text, transition: 'background .2s ease' }} onMouseEnter={(e) => { e.currentTarget.style.background = TK.bg; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; }}>-</button>
            <span style={{ fontSize: 15, fontWeight: 700, minWidth: 56, height: 40, textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #d9d9e0', borderLeft: 'none', borderRight: 'none', background: '#fff', color: TK.text }}>{quantity}</span>
            <button onClick={() => setQuantity(Math.min(product.stock, quantity + 1))} style={{ width: 42, height: 40, border: '1px solid #d9d9e0', borderRadius: '0 10px 10px 0', background: '#fff', cursor: 'pointer', fontSize: 15, fontWeight: 500, display: 'flex', alignItems: 'center', justifyContent: 'center', color: TK.text, transition: 'background .2s ease' }} onMouseEnter={(e) => { e.currentTarget.style.background = TK.bg; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; }}>+</button>
          </div>
        </div>
        <span style={{ fontSize: 12, color: TK.muted, marginBottom: 8 }}>库存 {product.stock} 件</span>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', background: TK.bg, borderRadius: 12, marginBottom: 18 }}>
        <span style={{ fontSize: 13, color: TK.muted }}>合计</span>
        <span style={{ fontSize: 20, fontWeight: 800, color: TK.black, letterSpacing: '-0.02em' }}>¥{Number(product.price * quantity).toFixed(2)}</span>
      </div>

      <div style={{ marginBottom: 18 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: TK.text, marginBottom: 8 }}>付款方式</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 14px', border: `1.5px solid ${TK.black}`, borderRadius: 12, background: '#fff' }}>
          <img src="/alipay-icon.png" alt="支付宝" style={{ width: 28, height: 28, borderRadius: 7, objectFit: 'cover', display: 'block', flexShrink: 0 }} />
          <span style={{ fontSize: 13.5, fontWeight: 600, color: TK.text, flex: 1 }}>支付宝</span>
          <div style={{ width: 18, height: 18, borderRadius: '50%', border: `2px solid ${TK.black}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: TK.black }}></div>
          </div>
        </div>
      </div>

      <button onClick={handleBuy} disabled={ordering || isSoldOut} className="tk-btn-dark" style={{ width: '100%', height: 48, borderRadius: 999, border: 'none', background: isSoldOut ? TK.bg : TK.black, color: isSoldOut ? TK.mutedSoft : '#fff', fontSize: 14.5, fontWeight: 700, cursor: isSoldOut ? 'not-allowed' : 'pointer', opacity: ordering ? 0.6 : 1, fontFamily: 'inherit' }}>{ordering ? '处理中...' : isSoldOut ? '已售罄' : '立即购买'}</button>

      <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 11.5, color: TK.muted }}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        支付成功后自动发货，卡密可在订单查询中查看
      </div>
    </div>
  );

  /* ===== 宝贝详情 ===== */
  const detailSections = product ? [
    { key: 'intro', title: '商品介绍', text: product.description || '' },
    { key: 'notice', title: '购买须知', text: product.purchase_notice || '' },
    { key: 'tutorial', title: '使用教程', text: product.tutorial || '' },
  ].filter((s) => String(s.text || '').trim() !== '') : [];

  if (!loaded) {
    return (
      <div style={{ minHeight: '100vh', background: TK.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', color: TK.muted, fontSize: 14, fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif' }}>加载中...</div>
    );
  }

  if (notFound) {
    return (
      <div style={{ minHeight: '100vh', background: TK.bg, fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif' }}>
        <Navbar secondaryText="常见问题" secondaryHref="/faq" primaryText="订单查询" primaryHref="/query" />
        <div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ background: '#fff', border: `1px solid ${TK.border}`, borderRadius: 24, boxShadow: TK.shadow, padding: '48px 40px', textAlign: 'center', width: 'min(420px, calc(100% - 32px))' }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: TK.text, marginBottom: 8 }}>商品不存在或已下架</div>
            <div style={{ fontSize: 13, color: TK.muted, marginBottom: 20 }}>请返回商品列表看看其他商品</div>
            <a href="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 7, height: 42, padding: '0 24px', borderRadius: 999, background: TK.black, color: '#fff', fontSize: 13.5, fontWeight: 700, textDecoration: 'none' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>
              返回商品列表
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: TK.bg, color: TK.text, fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif' }}>
      <Navbar secondaryText="常见问题" secondaryHref="/faq" primaryText="订单查询" primaryHref="/query" />

      {/* 微信内提示（手机端） */}
      {isWechat && isMobile && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <div style={{ background: '#fff', borderRadius: 24, padding: '28px 24px 24px', maxWidth: 360, width: '100%', boxShadow: '0 24px 64px rgba(0,0,0,0.15)' }}>
            <div style={{ fontSize: 19, fontWeight: 700, color: '#1d1d1f', textAlign: 'center', marginBottom: 8 }}>请在浏览器中打开</div>
            <div style={{ fontSize: 13, color: '#86868B', textAlign: 'center', lineHeight: 1.6, marginBottom: 20 }}>微信内无法正常使用支付功能，请按以下步骤操作</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 14px', background: '#F5F5F7', borderRadius: 12 }}>
                <div style={{ width: 26, height: 26, borderRadius: '50%', background: '#007AFF', color: '#fff', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>1</div>
                <div style={{ fontSize: 13, color: '#1d1d1f', fontWeight: 500 }}>点击右上角「···」菜单</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 14px', background: '#F5F5F7', borderRadius: 12 }}>
                <div style={{ width: 26, height: 26, borderRadius: '50%', background: '#007AFF', color: '#fff', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>2</div>
                <div style={{ fontSize: 13, color: '#1d1d1f', fontWeight: 500 }}>选择「在浏览器打开」</div>
              </div>
            </div>
          </div>
        </div>
      )}

      <div style={{ width: 'min(1360px, calc(100% - 32px))', margin: '0 auto', padding: '92px 0 64px' }}>
        {/* 返回商品列表 */}
        <a href="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 13.5, fontWeight: 600, color: TK.muted, textDecoration: 'none', transition: 'color .2s ease' }} onMouseEnter={(e) => { e.currentTarget.style.color = TK.black; }} onMouseLeave={(e) => { e.currentTarget.style.color = TK.muted; }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>
          返回商品列表
        </a>

        {/* 商品主卡片 */}
        <div style={{ background: '#fff', border: `1px solid ${TK.border}`, borderRadius: 24, boxShadow: TK.shadow, padding: isMobile ? 18 : 28, marginTop: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'minmax(280px, 380px) minmax(0, 1fr)', gap: isMobile ? 20 : 40, alignItems: 'start' }}>
            {/* 左侧大图 */}
            <div style={{ aspectRatio: '1 / 1', borderRadius: 18, border: `1px solid ${TK.border}`, background: '#fcfcfd', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', maxWidth: isMobile ? 300 : 'none', margin: isMobile ? '0 auto' : undefined, width: isMobile ? '100%' : undefined }}>
              {product.image ? (
                <img src={product.image} alt={product.name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              ) : (
                thumbSvg(120, 'p12detail')
              )}
            </div>
            {/* 右侧购买区 */}
            <div>{buyPanel}</div>
          </div>

          {/* 宝贝详情 */}
          {detailSections.length > 0 && (
            <div style={{ borderTop: `1px solid ${TK.border}`, marginTop: 32, paddingTop: 24 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 17, fontWeight: 750, color: TK.black, letterSpacing: '-0.02em', marginBottom: 16 }}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                宝贝详情
              </div>
              {detailSections.map((s) => (
                <div key={s.key} style={{ marginBottom: 20 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 14, fontWeight: 700, color: TK.text, marginBottom: 8 }}>
                    <span style={{ width: 4, height: 14, borderRadius: 2, background: TK.black, display: 'inline-block' }} />
                    {s.title}
                  </div>
                  <div style={{ fontSize: 13.5, lineHeight: 1.8, color: TK.mutedStrong, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{s.text}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 页脚 */}
      <footer style={{ borderTop: `1px solid ${TK.border}`, background: '#fff' }}>
        <div style={{ maxWidth: 980, margin: '0 auto', padding: '24px 22px 16px', textAlign: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, justifyContent: 'center' }}>
            <img src="/logo.png" alt="logo" style={{ width: 32, height: 32, borderRadius: 9, objectFit: 'cover', display: 'block' }} />
            <span style={{ fontSize: 17, fontWeight: 700, color: TK.text }}>{site.site_name || '甜甜发卡'}</span>
          </div>
          <div style={{ borderTop: '1px solid rgba(0,0,0,0.05)', paddingTop: 12 }}>
            <div style={{ fontSize: 11, color: TK.muted, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <span>© {new Date().getFullYear()} {site.site_name || '甜甜发卡'}</span>
              {site.footer_link_text && site.footer_link_url && (
                <>
                  <span style={{ color: TK.borderStrong }}>·</span>
                  <a href={site.footer_link_url} target="_blank" rel="noopener noreferrer" style={{ color: TK.link, textDecoration: 'none', fontSize: 11, lineHeight: 1.5 }}>{site.footer_link_text}</a>
                </>
              )}
            </div>
          </div>
        </div>
      </footer>

      {/* PC 端悬浮联系按钮 */}
      {!isMobile && (
        <a href={site.customer_service || '/faq'} target={site.customer_service ? '_blank' : undefined} rel="noopener noreferrer" style={{ position: 'fixed', right: 24, bottom: 24, zIndex: 90, height: 46, padding: '0 20px', borderRadius: 999, background: '#1e90ff', color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 600, textDecoration: 'none', boxShadow: '0 8px 24px rgba(30,144,255,0.35)', fontFamily: 'inherit' }}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
          联系我们
        </a>
      )}

      {/* Toast 提示 */}
      {toast && (
        <div style={{ position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', zIndex: 9999, background: 'rgba(0,0,0,0.75)', color: '#fff', padding: '12px 24px', borderRadius: 12, fontSize: 14, fontWeight: 500, backdropFilter: 'blur(10px)', animation: 'fadeIn 0.2s ease', boxShadow: '0 8px 32px rgba(0,0,0,0.2)', maxWidth: '80vw', wordBreak: 'break-all' }}>
          {toast}
        </div>
      )}
    </div>
  );
}