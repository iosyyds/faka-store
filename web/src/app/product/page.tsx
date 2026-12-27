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

// 下单前逐条勾选确认（参考站「购买前请确认」三项）
const CONFIRM_ITEMS = [
  '已知晓卡密为虚拟商品，已阅读商品介绍，一经发货不支持退款换货',
  '已知晓如遇官方风控/登录报错（未知错误、连接失败等），需按说明自行多次尝试，客服不予解答且不退款',
  '已知晓下单需填对并牢记手机号，付款后未自动跳转请凭手机号自助查询订单',
];

/** 勾选方框（SVG，勾选态黑底白勾） */
function CheckBox({ checked }: { checked: boolean }) {
  return (
    <span style={{
      width: 20, height: 20, flex: '0 0 20px', marginTop: 1, borderRadius: 6,
      border: checked ? '1.5px solid #000' : '1.5px solid #cfd3da',
      background: checked ? '#000' : '#fff',
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      transition: 'all .15s ease', boxSizing: 'border-box',
    }}>
      {checked && (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
      )}
    </span>
  );
}

export default function ProductPage() {
  const [product, setProduct] = useState<any>(null);
  const [site, setSite] = useState<any>({});
  const [notFound, setNotFound] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [isWechat, setIsWechat] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [selectedSpecId, setSelectedSpecId] = useState(0);
  const [contact, setContact] = useState('');
  const [ordering, setOrdering] = useState(false);
  const [toast, setToast] = useState('');
  // 购买须知（进页逐条勾选）
  const [noticeItems, setNoticeItems] = useState<string[]>([]);
  const [noticeChecked, setNoticeChecked] = useState<boolean[]>([]);
  const [noticeOpen, setNoticeOpen] = useState(false);
  // 购买前请确认（点击立即购买后逐条勾选）
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmChecked, setConfirmChecked] = useState<boolean[]>(CONFIRM_ITEMS.map(() => false));
  // 正在打开支付页面
  const [openingPay, setOpeningPay] = useState(false);
  // 等待支付完成（新窗口打开收银台后，本页轮询）
  const [waitingOpen, setWaitingOpen] = useState(false);
  const [payOrderNo, setPayOrderNo] = useState('');
  const [payContact, setPayContact] = useState('');
  const [orderCopied, setOrderCopied] = useState(false);
  const pollTimerRef = useRef<any>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2000);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pid = params.get('id') || '';
    const mobile = window.innerWidth < 768;
    setIsMobile(mobile);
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
          const specs = Array.isArray(d.data.specs) ? d.data.specs : [];
          if (specs.length > 0) {
            const firstAvailable = specs.find((sp: any) => Number(sp.stock) > 0) || specs[0];
            setSelectedSpecId(Number(firstAvailable.id));
          } else {
            setSelectedSpecId(0);
          }
          if (document && d.data.name) document.title = `${d.data.name} - 甜甜发卡`;
          // 购买须知：按行拆成逐条勾选事项，PC 端进页强提示
          const raw = String(d.data.purchase_notice || '').trim();
          const items = raw ? raw.split(/\r?\n/).map((s: string) => s.replace(/^\s*(\d+[\.、\)．]|[-•·])\s*/, '').trim()).filter(Boolean) : [];
          if (items.length > 0 && !mobile) {
            setNoticeItems(items);
            setNoticeChecked(items.map(() => false));
            setNoticeOpen(true);
          }
        } else {
          setNotFound(true);
        }
      }).catch(() => setNotFound(true)).finally(() => setLoaded(true));
    }
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // 点击「立即购买」：先弹出「购买前请确认」逐条勾选
  const handleBuy = () => {
    if (!contact.trim()) { showToast('请填写手机号'); return; }
    if (String(contact).trim().length < 6) { showToast('请填写正确的手机号'); return; }
    if (!product) return;
    if (hasSpecs && !activeSpec) { showToast('请选择规格'); return; }
    if (isSoldOut) { showToast(hasSpecs ? '该规格已售罄' : '该商品已缺货'); return; }
    if (quantity > availableStock) { showToast('库存不足'); return; }
    setConfirmChecked(CONFIRM_ITEMS.map(() => false));
    setConfirmOpen(true);
  };

  // 确认并继续付款：创单 → 新窗口打开收银台 → 本页显示「等待支付完成」并轮询
  const createOrderAndPay = () => {
    if (!product) return;
    setConfirmOpen(false);
    setOrdering(true);
    // 必须在点击的同步阶段先开空白窗口，异步回调里再 window.open 会被浏览器拦截
    let payWin: Window | null = null;
    try { payWin = window.open('about:blank', '_blank'); } catch (e) { payWin = null; }
    fetch(`${API_BASE}/order_create.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: product.id, spec_id: hasSpecs && activeSpec ? Number(activeSpec.id) : 0, quantity, contact, pay_method: 'alipay' })
    }).then(r => r.json()).then(data => {
      if (data.code === 0 || data.code === 200 || data.success) {
        const order = data.data || data.order || data;
        const qr = order.qr_code || order.qrcode || order.code_url || '';
        const orderNo = String(order.order_no || order.order_id || order.id || '');
        try {
          const payPayload = JSON.stringify({
            order_no: orderNo, qr, amount: Number(order.total_amount || unitPrice * quantity).toFixed(2),
            name: product.name + (hasSpecs && activeSpec ? ` - ${activeSpec.spec_name}` : ''), contact, quantity,
          });
          sessionStorage.setItem('tk_pay', payPayload);
          // 新窗口是下单前就打开的空白页，sessionStorage 不含本单信息，这里同步写入
          if (payWin && !payWin.closed) payWin.sessionStorage.setItem('tk_pay', payPayload);
        } catch (e) {}
        setOrdering(false);
        setPayOrderNo(orderNo);
        setPayContact(contact);
        setOpeningPay(true);
        setTimeout(() => {
          if (payWin === null) {
            // 弹窗被浏览器拦截：当前窗口直接进入收银台
            window.location.href = `/pay?order_no=${encodeURIComponent(orderNo)}`;
            return;
          }
          try { if (!payWin.closed) payWin.location.href = `/pay?order_no=${encodeURIComponent(orderNo)}`; } catch (e) {}
          setOpeningPay(false);
          setWaitingOpen(true);
        }, 900);
      } else {
        try { if (payWin && !payWin.closed) payWin.close(); } catch (e) {}
        showToast(data.msg || data.message || '下单失败');
        setOrdering(false);
      }
    }).catch(() => {
      try { if (payWin && !payWin.closed) payWin.close(); } catch (e) {}
      showToast('网络错误，请重试');
      setOrdering(false);
    });
  };

  // 等待支付完成：每 2 秒查一次订单状态，付款成功后自动跳转订单查询页
  useEffect(() => {
    if (!waitingOpen || !payOrderNo) return;
    let count = 0;
    let stopped = false;
    const tick = () => {
      count++;
      if (count > 180) { clearInterval(pollTimerRef.current); return; } // 6 分钟
      const url = `${API_BASE}/order_status.php?order_no=${encodeURIComponent(payOrderNo)}&contact=${encodeURIComponent(payContact)}`;
      fetch(url).then(r => { if (!r.ok) throw new Error('fallback'); return r.json(); }).catch(() => {
        // 后端尚未升级时回退旧接口
        return fetch(`${API_BASE}/order_query.php?order_no=${encodeURIComponent(payOrderNo)}&contact=${encodeURIComponent(payContact)}`).then(r => r.json());
      }).then(data => {
        if (stopped) return;
        const order = data?.data || data?.order || data;
        if (!order) return;
        const st = order.status;
        if (st === 'paid' || st === 1 || st === 'success') {
          clearInterval(pollTimerRef.current);
          stopped = true;
          window.location.href = `/query?contact=${encodeURIComponent(payContact)}`;
        }
      }).catch(() => {});
    };
    tick();
    pollTimerRef.current = setInterval(tick, 2000);
    return () => { stopped = true; clearInterval(pollTimerRef.current); };
  }, [waitingOpen, payOrderNo, payContact]);

  const copyOrderNo = () => {
    if (!payOrderNo) return;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(payOrderNo).then(() => { setOrderCopied(true); setTimeout(() => setOrderCopied(false), 1500); }).catch(() => {});
    }
  };

  const reopenPayPage = () => {
    const url = `/pay?order_no=${encodeURIComponent(payOrderNo)}`;
    const w = window.open(url, '_blank');
    if (!w) window.location.href = url;
  };

  const shareProduct = () => {
    const url = window.location.href;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => showToast('链接已复制，快去分享吧')).catch(() => showToast(url));
    } else {
      showToast(url);
    }
  };

  const specs: any[] = Array.isArray(product?.specs) ? product.specs : [];
  const hasSpecs = specs.length > 0;
  const activeSpec = hasSpecs ? (specs.find((sp) => Number(sp.id) === Number(selectedSpecId)) || null) : null;
  const unitPrice = hasSpecs ? Number(activeSpec?.price ?? 0) : Number(product?.price || 0);
  const unitOriginalPrice = hasSpecs
    ? (activeSpec?.original_price ? Number(activeSpec.original_price) : null)
    : (product?.original_price ? Number(product.original_price) : null);
  const availableStock = product ? (hasSpecs ? Number(activeSpec?.stock ?? 0) : Number(product.stock || 0)) : 0;
  const isSoldOut = product ? (hasSpecs ? (!activeSpec || Number(activeSpec.stock) <= 0) : Number(product.stock) <= 0) : false;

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
      {isSoldOut ? (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 28, padding: '0 11px', borderRadius: 999, background: '#fde8e8', color: '#c8281e', fontSize: 12, fontWeight: 700, letterSpacing: '0.01em', lineHeight: 1 }}>已售罄</span>
      ) : (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 28, padding: '0 11px', borderRadius: 999, ...SOFT_BADGE.green, fontSize: 12, fontWeight: 700, letterSpacing: '0.01em', lineHeight: 1 }}>{`库存 ${availableStock} 件`}</span>
      )}
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 28, padding: '0 11px', borderRadius: 999, ...SOFT_BADGE.gray, fontSize: 12, fontWeight: 700, letterSpacing: '0.01em', lineHeight: 1 }}>{`已售 ${product?.sales || 0}`}</span>
      <button onClick={shareProduct} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, minHeight: 28, padding: '0 11px', borderRadius: 999, border: 'none', ...SOFT_BADGE.blue, fontSize: 12, fontWeight: 700, letterSpacing: '0.01em', lineHeight: 1, cursor: 'pointer', fontFamily: 'inherit', transition: 'filter .2s ease' }} onMouseEnter={(e) => { e.currentTarget.style.filter = 'brightness(0.96)'; }} onMouseLeave={(e) => { e.currentTarget.style.filter = 'none'; }}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
        分享
      </button>
    </div>
  );

  /* ===== 购买区 ===== */
  const buyPanel = !product ? null : (
    <div>
      <div style={{ fontSize: isMobile ? 20 : 24, fontWeight: 750, color: TK.black, letterSpacing: '-0.03em', lineHeight: 1.25, wordBreak: 'break-word' }}>{product.name}</div>
      <div style={{ marginTop: 10 }}>{tagsRow}</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, margin: '16px 0 0' }}>
        <span style={{ fontSize: 30, fontWeight: 800, color: TK.black, letterSpacing: '-0.03em' }}>¥{unitPrice.toFixed(2)}</span>
        {unitOriginalPrice !== null && unitOriginalPrice > unitPrice && (
          <span style={{ fontSize: 14, color: TK.mutedSoft, textDecoration: 'line-through' }}>¥{unitOriginalPrice.toFixed(2)}</span>
        )}
      </div>

      {hasSpecs && (
        <div style={{ marginTop: 18, marginBottom: isMobile ? 0 : 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: TK.text }}>规格</div>
            {activeSpec && (
              <div style={{ fontSize: 12, color: TK.muted, display: 'inline-flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                <span style={{ flexShrink: 0 }}>已选</span>
                <span style={{ color: TK.text, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{activeSpec.spec_name}</span>
              </div>
            )}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {specs.map((sp: any) => {
              const selected = Number(sp.id) === Number(selectedSpecId);
              const soldOut = Number(sp.stock) <= 0;
              return (
                <button
                  key={sp.id}
                  type="button"
                  disabled={soldOut}
                  aria-pressed={selected}
                  onClick={() => {
                    if (soldOut) return;
                    setSelectedSpecId(Number(sp.id));
                    setQuantity((q) => Math.min(Math.max(1, Number(sp.stock) || 1), Math.max(1, q)));
                  }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minHeight: 40, padding: '0 14px', borderRadius: 999, border: `1.5px solid ${selected ? TK.black : '#d9d9e0'}`, background: selected ? TK.black : '#fff', color: selected ? '#fff' : TK.text, fontSize: 13, fontWeight: 600, cursor: soldOut ? 'not-allowed' : 'pointer', opacity: soldOut ? 0.45 : 1, fontFamily: 'inherit', transition: 'all .15s ease', boxSizing: 'border-box' }}
                >
                  <span style={{ textDecoration: soldOut ? 'line-through' : 'none' }}>{sp.spec_name}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, opacity: selected ? 0.82 : 0.6 }}>¥{Number(sp.price).toFixed(2)}</span>
                  {soldOut && <span style={{ fontSize: 11, fontWeight: 700 }}>已售罄</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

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
            <button onClick={() => setQuantity(Math.min(Math.max(1, availableStock), quantity + 1))} disabled={isSoldOut || quantity >= availableStock} style={{ width: 42, height: 40, opacity: isSoldOut || quantity >= availableStock ? 0.45 : 1, cursor: isSoldOut || quantity >= availableStock ? 'not-allowed' : 'pointer', border: '1px solid #d9d9e0', borderRadius: '0 10px 10px 0', background: '#fff', fontSize: 15, fontWeight: 500, display: 'flex', alignItems: 'center', justifyContent: 'center', color: TK.text, transition: 'background .2s ease' }} onMouseEnter={(e) => { e.currentTarget.style.background = TK.bg; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; }}>+</button>
          </div>
        </div>
        <span style={{ fontSize: 12, color: isSoldOut ? '#c8281e' : TK.muted, marginBottom: 8 }}>{isSoldOut ? '已售罄' : `库存 ${availableStock} 件`}</span>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', background: TK.bg, borderRadius: 12, marginBottom: 18 }}>
        <span style={{ fontSize: 13, color: TK.muted }}>合计</span>
        <span style={{ fontSize: 20, fontWeight: 800, color: TK.black, letterSpacing: '-0.02em' }}>¥{(unitPrice * quantity).toFixed(2)}</span>
      </div>

      {/* 付款方式：浅灰容器 + 紧凑胶囊选项（不铺满整行） */}
      <div style={{ marginBottom: 18 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: TK.text, marginBottom: 8 }}>付款方式</div>
        <div style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 8, padding: 8, background: TK.bg, borderRadius: 16, maxWidth: '100%' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, height: 38, padding: '0 14px 0 11px', borderRadius: 999, background: '#fff', border: `1.5px solid ${TK.black}`, boxShadow: '0 1px 2px rgba(0,0,0,0.05)', boxSizing: 'border-box' }}>
            <img src="/alipay-icon.png" alt="支付宝" style={{ width: 20, height: 20, borderRadius: 5, objectFit: 'cover', display: 'block', flexShrink: 0 }} />
            <span style={{ fontSize: 13, fontWeight: 600, color: TK.text, whiteSpace: 'nowrap' }}>支付宝</span>
            <span style={{ width: 15, height: 15, borderRadius: '50%', border: `1.5px solid ${TK.black}`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginLeft: 2 }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: TK.black }}></span>
            </span>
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

  const noticeAllChecked = noticeChecked.length > 0 && noticeChecked.every(Boolean);
  const noticeCount = noticeChecked.filter(Boolean).length;
  const confirmAllChecked = confirmChecked.length > 0 && confirmChecked.every(Boolean);
  const confirmCount = confirmChecked.filter(Boolean).length;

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
        {/* 返回商品列表（白底胶囊按钮） */}
        <a href="/" className="tk-pill-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, height: 42, padding: '0 18px 0 14px', borderRadius: 999, background: '#fff', border: '1px solid rgba(224,225,230,0.9)', boxShadow: '0 4px 10px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.06)', color: TK.text, fontSize: 13.5, fontWeight: 700, letterSpacing: '-0.01em', textDecoration: 'none', transition: 'all .2s ease' }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>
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

      {/* ===== 购买须知（进页逐条勾选弹窗） ===== */}
      {noticeOpen && noticeItems.length > 0 && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(0,0,0,0.48)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px 12px', boxSizing: 'border-box' }}>
          <div style={{ width: 'min(560px, 100%)', maxHeight: '88vh', overflowY: 'auto', background: '#fff', borderRadius: 24, boxShadow: '0 24px 60px rgba(0,0,0,0.22)', animation: 'scaleIn 0.2s cubic-bezier(0.4, 0, 0.2, 1)' }}>
            <div style={{ padding: '24px 26px 18px', borderBottom: '1px solid #eceef1' }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.16em', color: '#8a8f98', textTransform: 'uppercase', marginBottom: 8 }}>Notice</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 21, fontWeight: 800, color: '#111', letterSpacing: '-0.03em', lineHeight: 1.2 }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/></svg>
                <span>购买须知</span>
              </div>
              <div style={{ fontSize: 12.5, color: '#8a8f98', marginTop: 7 }}>{product?.name}</div>
            </div>
            <div style={{ padding: '18px 26px 4px' }}>
              <div style={{ fontSize: 13.5, color: '#555860', marginBottom: 12 }}>请逐条勾选以下事项后继续查看</div>
              {noticeItems.map((it, i) => {
                const checked = !!noticeChecked[i];
                return (
                  <label key={i} onClick={() => setNoticeChecked(prev => prev.map((v, j) => j === i ? !v : v))} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '14px 16px', border: checked ? '1px solid #1c2024' : '1px solid #e6e8ec', borderRadius: 14, marginBottom: 10, cursor: 'pointer', background: checked ? '#fafafa' : '#fff', transition: 'all .15s ease' }}>
                    <CheckBox checked={checked} />
                    <span style={{ fontSize: 13.5, lineHeight: 1.55, color: '#1c2024', wordBreak: 'break-word' }}>{it}</span>
                  </label>
                );
              })}
            </div>
            <div style={{ padding: '14px 26px 24px', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button onClick={() => { window.location.href = '/'; }} className="tk-pill-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 42, padding: '0 20px', borderRadius: 999, border: `1px solid ${TK.borderStrong}`, background: '#fff', color: TK.text, fontSize: 13.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>
                暂不购买
              </button>
              <button disabled={!noticeAllChecked} onClick={() => setNoticeOpen(false)} className={noticeAllChecked ? 'tk-btn-dark' : ''} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 42, padding: '0 22px', borderRadius: 999, border: 'none', background: noticeAllChecked ? TK.black : '#6d7178', color: '#fff', fontSize: 13.5, fontWeight: 700, cursor: noticeAllChecked ? 'pointer' : 'not-allowed', fontFamily: 'inherit', transition: 'background .2s ease' }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
                我已阅读 ({noticeCount}/{noticeItems.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== 购买前请确认（点击立即购买后逐条勾选） ===== */}
      {confirmOpen && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 310, background: 'rgba(0,0,0,0.48)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px 12px', boxSizing: 'border-box' }}>
          <div style={{ width: 'min(600px, 100%)', maxHeight: '88vh', overflowY: 'auto', background: '#fff', borderRadius: 24, boxShadow: '0 24px 60px rgba(0,0,0,0.22)', animation: 'scaleIn 0.2s cubic-bezier(0.4, 0, 0.2, 1)' }}>
            <div style={{ padding: '24px 26px 18px', borderBottom: '1px solid #eceef1' }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.16em', color: '#8a8f98', textTransform: 'uppercase', marginBottom: 8 }}>Confirm</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 21, fontWeight: 800, color: '#111', letterSpacing: '-0.03em', lineHeight: 1.2 }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/></svg>
                <span>购买前请确认</span>
              </div>
              <div style={{ fontSize: 12.5, color: '#8a8f98', marginTop: 7 }}>{product?.name}</div>
            </div>
            <div style={{ padding: '18px 26px 4px' }}>
              <div style={{ fontSize: 13.5, color: '#555860', marginBottom: 12 }}>请逐条勾选以下事项后继续付款</div>
              {CONFIRM_ITEMS.map((it, i) => {
                const checked = !!confirmChecked[i];
                return (
                  <label key={i} onClick={() => setConfirmChecked(prev => prev.map((v, j) => j === i ? !v : v))} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '14px 16px', border: checked ? '1px solid #1c2024' : '1px solid #e6e8ec', borderRadius: 14, marginBottom: 10, cursor: 'pointer', background: checked ? '#fafafa' : '#fff', transition: 'all .15s ease' }}>
                    <CheckBox checked={checked} />
                    <span style={{ fontSize: 13.5, lineHeight: 1.55, color: '#1c2024', wordBreak: 'break-word' }}>{it}</span>
                  </label>
                );
              })}
            </div>
            <div style={{ padding: '14px 26px 24px', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button onClick={() => setConfirmOpen(false)} className="tk-pill-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 42, padding: '0 20px', borderRadius: 999, border: `1px solid ${TK.borderStrong}`, background: '#fff', color: TK.text, fontSize: 13.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                暂不付款
              </button>
              <button disabled={!confirmAllChecked || ordering} onClick={createOrderAndPay} className={confirmAllChecked ? 'tk-btn-dark' : ''} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 42, padding: '0 22px', borderRadius: 999, border: 'none', background: confirmAllChecked ? TK.black : '#6d7178', color: '#fff', fontSize: 13.5, fontWeight: 700, cursor: confirmAllChecked ? 'pointer' : 'not-allowed', fontFamily: 'inherit', transition: 'background .2s ease' }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
                {ordering ? '正在创建订单...' : `确认并继续付款 (${confirmCount}/${CONFIRM_ITEMS.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== 等待支付完成（新窗口打开收银台后，本页轮询状态） ===== */}
      {waitingOpen && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 390, background: 'rgba(0,0,0,0.32)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px 12px', boxSizing: 'border-box' }}>
          <div style={{ position: 'relative', width: 'min(408px, 100%)', background: '#fff', borderRadius: 24, padding: '30px 30px 22px', textAlign: 'center', boxShadow: '0 24px 60px rgba(0,0,0,0.20)', overflow: 'hidden', animation: 'scaleIn 0.2s cubic-bezier(0.4, 0, 0.2, 1)' }}>
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4, background: 'linear-gradient(90deg, #1e6bff, #4f8cff)' }} />

            {/* 旋转圈 */}
            <div style={{ width: 46, height: 46, margin: '8px auto 20px', borderRadius: '50%', border: '3.5px solid #e6e9f0', borderTopColor: '#0b63f6', animation: 'tkSpin 0.9s linear infinite' }} />

            <div style={{ fontSize: 21, fontWeight: 800, color: '#111827', letterSpacing: '-0.02em', marginBottom: 8 }}>等待支付完成</div>
            <div style={{ fontSize: 13, color: '#7a808a', lineHeight: 1.7, margin: '0 auto 18px', maxWidth: 300 }}>已在新窗口打开支付页面，付款后本页会自动跳转到订单</div>

            {/* 订单号 + 复制 */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '12px 12px 12px 16px', background: '#f4f5f8', borderRadius: 12, marginBottom: 16 }}>
              <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 8, minWidth: 0 }}>
                <span style={{ fontSize: 12.5, color: '#7a808a', flexShrink: 0 }}>订单号</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: '#1c2024', letterSpacing: '-0.01em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{payOrderNo}</span>
              </span>
              <button onClick={copyOrderNo} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, height: 30, padding: '0 10px', borderRadius: 8, border: '1px solid #e2e4e9', background: '#fff', color: '#1c2024', fontSize: 12, fontWeight: 600, cursor: 'pointer', flexShrink: 0, fontFamily: 'inherit', transition: 'all .15s ease' }}>
                {orderCopied ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#12a150" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
                ) : (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
                )}
                {orderCopied ? '已复制' : '复制'}
              </button>
            </div>

            {/* 状态胶囊 */}
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, height: 36, padding: '0 18px', borderRadius: 999, background: '#eef4fe', border: '1px solid #c5d9fc', color: '#1b64f2', fontSize: 13, fontWeight: 600, marginBottom: 20 }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#1b64f2', animation: 'tkPulse 1.4s ease-out infinite' }} />
              正在检测付款状态...
            </div>

            {/* 主按钮：我已付款，查看订单 */}
            <button onClick={() => { window.location.href = `/query?contact=${encodeURIComponent(payContact)}`; }} style={{ width: '100%', height: 48, borderRadius: 14, border: 'none', background: 'linear-gradient(180deg, #2f6bff, #1a56f0)', color: '#fff', fontSize: 15.5, fontWeight: 800, letterSpacing: '-0.01em', cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 6px 16px rgba(26,86,240,0.28)', transition: 'filter .15s ease, transform .15s ease' }} onMouseEnter={(e) => { e.currentTarget.style.filter = 'brightness(1.05)'; }} onMouseLeave={(e) => { e.currentTarget.style.filter = 'none'; e.currentTarget.style.transform = 'none'; }} onMouseDown={(e) => { e.currentTarget.style.transform = 'scale(0.985)'; }} onMouseUp={(e) => { e.currentTarget.style.transform = 'none'; }}>
              我已付款，查看订单
            </button>

            {/* 次按钮：重新打开支付页 */}
            <button onClick={reopenPayPage} style={{ width: '100%', height: 46, marginTop: 10, borderRadius: 14, border: 'none', background: '#f1f2f4', color: '#1c2024', fontSize: 14.5, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7, cursor: 'pointer', fontFamily: 'inherit', transition: 'background .15s ease' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#e9eaee'; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#f1f2f4'; }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>
              重新打开支付页
            </button>

            {/* 取消 */}
            <button onClick={() => setWaitingOpen(false)} style={{ marginTop: 16, padding: '4px 10px', border: 'none', background: 'transparent', color: '#9aa0a8', fontSize: 12.5, cursor: 'pointer', fontFamily: 'inherit' }}>
              取消，不再提示
            </button>
          </div>
        </div>
      )}

      {/* ===== 正在打开支付页面 ===== */}
      {openingPay && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 400, background: 'rgba(244,245,248,0.94)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ position: 'relative', width: 'min(400px, 100%)', background: '#fff', borderRadius: 20, padding: '40px 28px 34px', textAlign: 'center', boxShadow: '0 18px 50px rgba(15,23,42,0.12), 0 2px 6px rgba(15,23,42,0.05)', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: 'linear-gradient(90deg, #1e6bff, #4f8cff)' }} />
            <div style={{ width: 46, height: 46, margin: '6px auto 20px', borderRadius: '50%', border: '3.5px solid #e6e9f0', borderTopColor: '#0b63f6', animation: 'tkSpin 0.9s linear infinite' }} />
            <div style={{ fontSize: 19, fontWeight: 800, color: '#111827', letterSpacing: '-0.02em', marginBottom: 8 }}>正在打开支付页面</div>
            <div style={{ fontSize: 13, color: '#7a808a' }}>正在安全前往支付网关，请稍候...</div>
          </div>
        </div>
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