'use client';
import { useState, useRef, useEffect } from 'react';
import Navbar from '@/components/Navbar';

const API_BASE = 'https://api.puaaa.cn/api';
const appleBlue = '#007AFF';
const appleGray = '#F2F2F7';
const appleText = '#1D1D1F';
const appleSubtext = '#86868B';

interface OrderInfo {
  order_no: string; product_name: string; spec_name: string; quantity: number; total_amount: string;
  status: number; paid_at: string | null; created_at: string; cards: { content: string }[]; contact: string;
}
interface SiteInfo {
  site_name: string; site_logo: string; customer_service: string; qq_group: string; copyright: string;
}

function makeToken() {
  return Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
}

function genCaptchaText() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

export default function QueryPage() {
  const [loaded, setLoaded] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [isWechat, setIsWechat] = useState(false);
  const [site, setSite] = useState<SiteInfo>({ site_name: '甜甜发卡', site_logo: '', customer_service: '', qq_group: '', copyright: '' });
  const [phone, setPhone] = useState('');
  const [captchaInput, setCaptchaInput] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaErr, setCaptchaErr] = useState(false);
  const [serverCaptcha, setServerCaptcha] = useState(false);
  const [captchaText, setCaptchaText] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [qtoken, setQtoken] = useState('');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [orders, setOrders] = useState<OrderInfo[]>([]);
  const [searched, setSearched] = useState(false);
  const [detail, setDetail] = useState<OrderInfo | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedOrderNo, setCopiedOrderNo] = useState(false);

  useEffect(() => {
    setLoaded(true);
    setIsMobile(window.innerWidth < 768);
    setIsWechat(/MicroMessenger/i.test(navigator.userAgent));
    setCaptchaToken(makeToken());
    setCaptchaText(genCaptchaText());
    try {
      const prefill = new URLSearchParams(window.location.search).get('contact') || '';
      if (/^1\d{10}$/.test(prefill)) setPhone(prefill);
    } catch (e) {}
    // 探测后端是否已升级（captcha.php 返回 svg 才算升级），未升级则回退本地验证码
    fetch(`${API_BASE}/captcha.php?t=probe${makeToken()}`, { cache: 'no-store' }).then(r => {
      const ct = (r.headers.get('content-type') || '').toLowerCase();
      setServerCaptcha(r.ok && ct.includes('svg'));
    }).catch(() => setServerCaptcha(false));
    fetch(`${API_BASE}/site.php`, { cache: 'no-store' }).then(r => r.json()).then(d => {
      const data = d?.data && typeof d.data === 'object' ? d.data : d && typeof d === 'object' ? d : {};
      setSite(data);
    }).catch(() => {});
  }, []);

  useEffect(() => { if (!serverCaptcha) drawCaptcha(); }, [captchaText, serverCaptcha, loaded]);

  function drawCaptcha() {
    const canvas = canvasRef.current;
    if (!canvas || !captchaText) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const charWidth = w / captchaText.length;
    for (let i = 0; i < captchaText.length; i++) {
      ctx.save();
      ctx.font = 'bold 24px -apple-system, "SF Pro Display", sans-serif';
      ctx.fillStyle = '#007AFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const x = charWidth * i + charWidth / 2;
      const y = h / 2 + (Math.random() - 0.5) * 4;
      ctx.translate(x, y);
      ctx.rotate((Math.random() - 0.5) * 0.15);
      ctx.fillText(captchaText[i], 0, 0);
      ctx.restore();
    }
  }

  const refreshCaptcha = () => {
    setCaptchaToken(makeToken());
    setCaptchaText(genCaptchaText());
    setCaptchaInput('');
    setCaptchaErr(false);
  };

  async function handleQuery() {
    if (!phone.trim()) { setErr('请输入手机号'); return; }
    if (!/^1\d{10}$/.test(phone.trim())) { setErr('手机号格式不正确，请检查后重新输入'); return; }
    if (!captchaInput.trim()) { setErr('请输入验证码'); return; }
    if (!serverCaptcha && captchaInput.trim().toUpperCase() !== captchaText) { setErr('验证码错误，请重新输入'); refreshCaptcha(); return; }
    setLoading(true); setErr(''); setOrders([]); setSearched(false);
    try {
      const qs = serverCaptcha
        ? `contact=${encodeURIComponent(phone.trim())}&token=${encodeURIComponent(captchaToken)}&code=${encodeURIComponent(captchaInput.trim())}`
        : `contact=${encodeURIComponent(phone.trim())}`;
      const res = await fetch(`${API_BASE}/order_query.php?${qs}`);
      const data = await res.json();
      if (data.code === 0 && data.data) {
        setOrders((data.data.list || []).map((o: any) => o));
        if (data.data.qtoken) setQtoken(data.data.qtoken);
      } else {
        setErr(data.msg || '查询失败，请稍后重试');
      }
    } catch { setErr('网络异常，请稍后重试'); }
    finally { setLoading(false); setSearched(true); refreshCaptcha(); }
  }

  async function openDetail(o: OrderInfo) {
    setDetail(o);
    setCopiedIdx(null);
    setCopiedAll(false);
    setCopiedOrderNo(false);
    if (!serverCaptcha) return;
    if (o.status !== 1 || !qtoken) return;
    setDetailLoading(true);
    try {
      const qs = `order_no=${encodeURIComponent(o.order_no)}&contact=${encodeURIComponent(phone.trim())}&qtoken=${encodeURIComponent(qtoken)}`;
      const res = await fetch(`${API_BASE}/order_query.php?${qs}`);
      const data = await res.json();
      if (data.code === 0 && data.data) setDetail({ ...o, ...data.data });
      else if (data.code === 403) setErr('查询凭证已失效，请重新输入手机号和验证码');
    } catch { /* 忽略 */ }
    finally { setDetailLoading(false); }
  }

  function copy(text: string, idx: number) {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1500);
    }).catch(() => {});
  }

  function copyOrderNo() {
    if (!detail) return;
    navigator.clipboard?.writeText(detail.order_no).then(() => {
      setCopiedOrderNo(true);
      setTimeout(() => setCopiedOrderNo(false), 1500);
    }).catch(() => {});
  }

  function copyAllCards() {
    if (!detail || !Array.isArray(detail.cards) || detail.cards.length === 0) return;
    const text = detail.cards.map((c) => c.content).join('\n');
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 1800);
    }).catch(() => {});
  }

  function downloadCards() {
    if (!detail || !Array.isArray(detail.cards) || detail.cards.length === 0) return;
    const text = detail.cards.map((c) => c.content).join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${detail.order_no}-卡密.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const statusMap: Record<number, { label: string; color: string }> = {
    0: { label: '待支付', color: '#FF9500' },
    1: { label: '已完成', color: '#34C759' },
    2: { label: '已取消', color: appleSubtext },
    3: { label: '已退款', color: '#FF3B30' },
  };

  const inputStyle: React.CSSProperties = { width: '100%', padding: '8px 12px', border: '1px solid #E5E5EA', background: '#fff', borderRadius: 10, fontSize: 13, outline: 'none', height: 38, boxSizing: 'border-box', color: appleText, transition: 'all 0.2s ease' };

  if (!loaded) {
    return <div style={{ minHeight: '100vh', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: appleSubtext, fontSize: 14 }}>加载中...</div>;
  }

  /* ===== 电脑端：小优商店订单查询页（手机端保持原样） ===== */
    const pcInputBase: React.CSSProperties = {
      height: 46, border: '1px solid #d9d9e0', borderRadius: 14, background: '#ffffff',
      color: '#1c2024', fontSize: 14, outline: 'none', boxSizing: 'border-box',
      transition: 'border-color .2s ease, box-shadow .2s ease', fontFamily: 'inherit',
    };
    const focusOn = (e: React.FocusEvent<HTMLInputElement>) => { e.currentTarget.style.borderColor = '#2547d0'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(37,71,208,0.12)'; };
    const focusOff = (e: React.FocusEvent<HTMLInputElement>) => { e.currentTarget.style.borderColor = '#d9d9e0'; e.currentTarget.style.boxShadow = 'none'; };
    const panelStyle: React.CSSProperties = { border: '1px solid #e0e1e6', borderRadius: isMobile ? 22 : 24, background: '#ffffff', boxShadow: '0 3px 6px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.07)', marginBottom: isMobile ? 16 : 22 };
    const emptyPanel: React.CSSProperties = { padding: 22, display: 'grid', placeItems: 'center', gap: 8, minHeight: 190, textAlign: 'center' };
    return (
      <div style={{ minHeight: '100vh', background: '#f0f0f3', fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif', color: '#1c2024' }}>
        <Navbar primaryText="返回首页" primaryHref="/" secondaryText="常见问题" secondaryHref="/faq" />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }
          .tk-order-card:hover { border-color: #d9d9e0 !important; box-shadow: 0 6px 16px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.06); transform: translateY(-1px); }
        `}</style>

        <div style={{ width: isMobile ? 'calc(100% - 24px)' : 'min(960px, calc(100% - 32px))', margin: '0 auto', padding: isMobile ? '84px 0 48px' : '104px 0 64px' }}>
          {/* 返回商品列表 */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <a href="/" className="tk-pill-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 38, padding: '0 14px', border: '1px solid #e0e1e6', borderRadius: 999, background: '#ffffff', color: '#1c2024', fontSize: 13.4, fontWeight: 600, letterSpacing: '-0.02em', textDecoration: 'none', boxShadow: '0 3px 6px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.07)', boxSizing: 'border-box' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
              返回商品列表
            </a>
          </div>

          {/* 页面标题 */}
          <div style={{ padding: isMobile ? '10px 2px 16px' : '14px 0 22px' }}>
            <p style={{ margin: '0 0 10px', color: '#60646c', fontSize: 11.2, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', lineHeight: 1.4 }}>Order Lookup</p>
            <h1 style={{ margin: 0, color: '#000000', fontSize: isMobile ? '2rem' : 'clamp(1.9rem, 4vw, 3.2rem)', fontWeight: 800, letterSpacing: '-0.055em', lineHeight: 1.05 }}>订单查询</h1>
            <p style={{ margin: isMobile ? '12px 0 0' : '14px 0 0', maxWidth: 760, color: '#60646c', fontSize: isMobile ? 14.5 : 15, lineHeight: 1.5 }}>输入下单手机号和验证码，查看你的购买记录。</p>
          </div>

          {/* 搜索面板 */}
          <div style={panelStyle}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14, padding: isMobile ? '16px 18px 13px' : '22px 22px 16px', borderBottom: '1px solid #e0e1e6' }}>
              <span style={{ color: '#60646c', fontSize: 11.2, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', lineHeight: 1.4 }}>Search</span>
            </div>
            <div style={{ padding: isMobile ? 14 : 22 }}>
              <div style={{ display: 'flex', gap: isMobile ? 10 : 12, alignItems: 'center', flexWrap: isMobile ? 'wrap' : 'nowrap' }}>
                <input type="tel" placeholder="请输入下单手机号" value={phone} maxLength={11} onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, ''))} onKeyDown={(e) => e.key === 'Enter' && handleQuery()} onFocus={focusOn} onBlur={focusOff} style={{ ...pcInputBase, flex: isMobile ? '1 1 100%' : 1, width: isMobile ? '100%' : undefined, minWidth: 0, padding: '0 14px' }} />
                <input type="text" placeholder="验证码" value={captchaInput} onChange={(e) => setCaptchaInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleQuery()} onFocus={focusOn} onBlur={focusOff} maxLength={4} style={{ ...pcInputBase, width: isMobile ? 'auto' : 112, flex: isMobile ? '1 1 90px' : '0 0 112px', minWidth: 0, padding: '0 12px' }} />
                {serverCaptcha ? (
                  captchaErr ? (
                    <div onClick={refreshCaptcha} style={{ width: 96, height: 46, borderRadius: 14, border: '1px solid #d9d9e0', background: '#f5f5f7', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, lineHeight: 1.3 }}>
                      <span style={{ fontSize: 10.5, color: '#60646c' }}>加载失败</span>
                      <span style={{ fontSize: 10.5, color: '#0d74ce' }}>点击重试</span>
                    </div>
                  ) : (
                    <img src={`${API_BASE}/captcha.php?t=${captchaToken}`} alt="验证码" onClick={refreshCaptcha} width={96} height={46} onError={() => setCaptchaErr(true)} onLoad={() => setCaptchaErr(false)} style={{ borderRadius: 14, cursor: 'pointer', border: '1px solid #d9d9e0', width: 96, height: 46, flexShrink: 0, boxSizing: 'border-box', objectFit: 'cover', background: '#f5f5f7' }} title="点击刷新" />
                  )
                ) : (
                  <canvas ref={canvasRef} width={96} height={46} onClick={refreshCaptcha} style={{ borderRadius: 14, cursor: 'pointer', border: '1px solid #d9d9e0', width: 96, height: 46, flexShrink: 0, boxSizing: 'border-box', background: '#f5f5f7' }} title="点击刷新" />
                )}
                <button onClick={handleQuery} disabled={loading} className="tk-btn-dark" style={{ height: 46, padding: '0 20px', borderRadius: 999, border: '1px solid #000', background: '#000', color: '#ffffff', fontSize: 13.5, fontWeight: 600, letterSpacing: '-0.01em', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7, cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.6 : 1, fontFamily: 'inherit', flex: isMobile ? '1 1 100%' : undefined, flexShrink: 0, whiteSpace: 'nowrap' }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                  {loading ? '查询中...' : '查询订单'}
                </button>
              </div>
              {err && (
                <div style={{ marginTop: 14, padding: '10px 14px', background: 'rgba(255,59,48,0.08)', borderRadius: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#d92d20" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                  <span style={{ fontSize: 13, color: '#d92d20', fontWeight: 500 }}>{err}</span>
                </div>
              )}
            </div>
          </div>

          {/* 查询中 */}
          {loading && (
            <div style={panelStyle}>
              <div style={emptyPanel}>
                <span style={{ width: 26, height: 26, borderRadius: '50%', border: '3px solid #e0e1e6', borderTopColor: '#1c2024', display: 'inline-block', animation: 'spin 0.8s linear infinite' }} />
                <h3 style={{ margin: 0, color: '#000000', fontSize: 18, fontWeight: 700, letterSpacing: '-0.04em' }}>正在查询订单信息</h3>
                <p style={{ margin: 0, color: '#60646c', fontSize: 14 }}>请稍候，系统正在拉取订单记录。</p>
              </div>
            </div>
          )}

          {/* 未找到 */}
          {searched && !loading && !err && orders.length === 0 && (
            <div style={panelStyle}>
              <div style={emptyPanel}>
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#60646c" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                <h3 style={{ margin: 0, color: '#000000', fontSize: 18, fontWeight: 700, letterSpacing: '-0.04em' }}>未找到相关订单</h3>
                <p style={{ margin: 0, maxWidth: 520, color: '#60646c', fontSize: 14 }}>请确认下单手机号是否正确，必要时可联系客服协助处理。</p>
              </div>
            </div>
          )}

          {/* 查询结果 */}
          {searched && !loading && orders.length > 0 && (
            <div style={{ ...panelStyle }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14, padding: '22px 22px 16px', borderBottom: '1px solid #e0e1e6' }}>
                <span style={{ color: '#60646c', fontSize: 11.2, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', lineHeight: 1.4 }}>Results</span>
                <span style={{ fontSize: 12, color: '#60646c', background: '#f0f0f3', borderRadius: 999, padding: '3px 10px', fontWeight: 600, lineHeight: 1.4 }}>{orders.length} 笔订单</span>
              </div>
              <div style={{ padding: 22, display: 'grid', gap: 14 }}>
                {orders.map((o) => {
                  const st = statusMap[o.status] || { label: '-', color: '#60646c' };
                  return (
                    <div key={o.order_no} className="tk-order-card" onClick={() => openDetail(o)} style={{ padding: 20, border: '1px solid #e0e1e6', borderRadius: 20, background: '#fbfbfc', cursor: 'pointer', transition: 'all .2s ease' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, paddingBottom: 16, marginBottom: 16, borderBottom: '1px solid #e0e1e6' }}>
                        <div style={{ display: 'grid', gap: 6, minWidth: 0 }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, justifySelf: 'start', padding: '4px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700, background: st.color + '1a', color: st.color }}>
                            {o.status === 0 ? (
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                            ) : o.status === 1 ? (
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/></svg>
                            ) : (
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg>
                            )}
                            {st.label}
                          </span>
                          <div style={{ fontSize: 14, fontWeight: 700, color: '#1c2024', letterSpacing: '0.01em', wordBreak: 'break-all' }}>#<span style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' }}>{o.order_no}</span></div>
                          <div style={{ fontSize: 12.5, color: '#60646c' }}>下单时间：<span style={{ color: '#1c2024' }}>{o.created_at}</span></div>
                          <div style={{ fontSize: 12.5, color: '#60646c' }}>付款时间：<span style={{ color: '#1c2024' }}>{o.paid_at || '-'}</span></div>
                        </div>
                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <div style={{ fontSize: 11.5, color: '#60646c', marginBottom: 6 }}>订单金额</div>
                          <div style={{ fontSize: 24, fontWeight: 800, color: '#000000', letterSpacing: '-0.04em', lineHeight: 1 }}><span style={{ fontSize: 14, fontWeight: 700, marginRight: 2 }}>¥</span>{parseFloat(o.total_amount || '0').toFixed(2)}</div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div style={{ width: 54, height: 54, borderRadius: 14, border: '1px solid #e0e1e6', background: '#f0f0f3', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, overflow: 'hidden' }}>
                          <svg width="40" height="40" viewBox="0 0 44 44">
                            <defs>
                              <linearGradient id={`qp12-${o.order_no}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0" stopColor="#0A84FF"/>
                                <stop offset="1" stopColor="#0066D6"/>
                              </linearGradient>
                            </defs>
                            <rect x="2" y="4" width="40" height="36" rx="9" fill={`url(#qp12-${o.order_no})`}/>
                            <circle cx="22" cy="9.5" r="1.8" fill="rgba(255,255,255,0.4)"/>
                            <text x="22" y="25.5" textAnchor="middle" fontFamily="-apple-system, 'SF Pro Display', sans-serif" fontSize="13" fontWeight="800" fill="#ffffff">P12</text>
                            <rect x="13" y="30" width="18" height="1.6" rx="0.8" fill="rgba(255,255,255,0.45)"/>
                          </svg>
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 15, fontWeight: 700, color: '#1c2024', letterSpacing: '-0.02em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.product_name}</div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 23, padding: '0 9px', borderRadius: 999, background: 'rgba(171,100,0,0.12)', color: '#8c5200', fontSize: 11.5, fontWeight: 700 }}>数量: {o.quantity}</span>
                            {o.spec_name && <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 23, padding: '0 9px', borderRadius: 999, background: 'rgba(13,116,206,0.1)', color: '#0d74ce', fontSize: 11.5, fontWeight: 700 }}>规格: {o.spec_name}</span>}
                          </div>
                        </div>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 13, fontWeight: 600, color: '#0d74ce', flexShrink: 0 }}>
                          查看详情
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* 订单详情弹窗 */}
        {detail && (
          <div style={{ position: 'fixed', inset: 0, zIndex: 9998, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
            <div style={{ background: '#ffffff', borderRadius: 24, padding: '24px 26px', width: '100%', maxWidth: 480, maxHeight: '85vh', overflowY: 'auto', boxShadow: '0 24px 60px rgba(0,0,0,0.22), 0 6px 16px rgba(0,0,0,0.08)', border: '1px solid #e0e1e6' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, paddingBottom: 14, borderBottom: '1px solid #e0e1e6' }}>
                <span style={{ fontWeight: 700, fontSize: 17, letterSpacing: '-0.02em' }}>{detail.product_name}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ padding: '5px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700, background: (statusMap[detail.status]?.color || '#60646c') + '1a', color: statusMap[detail.status]?.color || '#60646c' }}>{statusMap[detail.status]?.label}</span>
                  <button onClick={() => setDetail(null)} style={{ cursor: 'pointer', color: '#60646c', width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', background: '#f0f0f3', border: 'none', padding: 0 }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                  </button>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 13, color: '#60646c', marginBottom: 6 }}>
                <span>订单号：<span style={{ color: '#1c2024', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' }}>{detail.order_no}</span></span>
                <button onClick={copyOrderNo} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 26, padding: '0 9px', borderRadius: 999, border: '1px solid #e0e1e6', background: '#fff', color: copiedOrderNo ? '#127b3c' : '#1c2024', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                  {copiedOrderNo ? '已复制' : '复制'}
                </button>
              </div>
              {detail.spec_name && <div style={{ fontSize: 13, color: '#60646c', marginBottom: 6 }}>{`规格: ${detail.spec_name}`}</div>}
              <div style={{ fontSize: 13, color: '#60646c', marginBottom: 6 }}>数量：<span style={{ color: '#1c2024' }}>{detail.quantity}</span> · 金额：<span style={{ color: '#000', fontWeight: 700 }}>¥{detail.total_amount}</span></div>
              <div style={{ fontSize: 13, color: '#60646c', marginBottom: 16 }}>下单时间：<span style={{ color: '#1c2024' }}>{detail.created_at}</span></div>

              {detail.status === 1 && detailLoading && (
                <div style={{ padding: '16px 14px', background: '#f0f0f3', borderRadius: 12, display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#60646c' }}>
                  <span style={{ width: 14, height: 14, borderRadius: '50%', border: '2px solid #c7c7cc', borderTopColor: '#0d74ce', display: 'inline-block', animation: 'spin 0.8s linear infinite' }} />
                  正在加载卡密...
                </div>
              )}

              {detail.status === 1 && !detailLoading && Array.isArray(detail.cards) && detail.cards.length > 0 && (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0d74ce" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/></svg>
                      卡密 ({detail.cards.length}条)
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <button onClick={copyAllCards} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, height: 32, padding: '0 12px', borderRadius: 999, border: '1px solid #d9d9e0', background: copiedAll ? '#e8f6ed' : '#fff', color: copiedAll ? '#127b3c' : '#1c2024', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', transition: 'all .15s ease' }}>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
                        {copiedAll ? '已复制' : '复制全部'}
                      </button>
                      <button onClick={downloadCards} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, height: 32, padding: '0 12px', borderRadius: 999, border: '1px solid #d9d9e0', background: '#fff', color: '#1c2024', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>
                        下载 TXT
                      </button>
                    </div>
                  </div>
                  {detail.cards.map((c, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', background: '#f0f0f3', borderRadius: 12, marginBottom: 8 }}>
                      <span style={{ width: 24, height: 24, borderRadius: '50%', background: '#000', color: '#fff', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{i + 1}</span>
                      <span style={{ flex: 1, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontSize: 13, wordBreak: 'break-all', color: '#1c2024' }}>{c.content}</span>
                      <button onClick={() => copy(c.content, i)} style={{ padding: '6px 14px', background: copiedIdx === i ? '#127b3c' : '#000', color: '#fff', border: 'none', borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: 'pointer', flexShrink: 0, transition: 'all .2s', minWidth: 56, fontFamily: 'inherit' }}>{copiedIdx === i ? '已复制' : '复制'}</button>
                    </div>
                  ))}
                  {(copiedIdx !== null || copiedAll) && (
                    <div style={{ marginTop: 8, padding: '10px 14px', background: 'rgba(18,123,60,0.08)', borderRadius: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#127b3c" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M20 6 9 17l-5-5"/></svg>
                      <span style={{ fontSize: 13, color: '#127b3c', fontWeight: 600 }}>{copiedAll ? '已复制全部卡密到剪贴板' : '卡密已复制到剪贴板'}</span>
                    </div>
                  )}
                </div>
              )}

              {detail.status === 0 && (
                <div style={{ padding: '12px 14px', background: 'rgba(171,100,0,0.1)', borderRadius: 12, display: 'flex', alignItems: 'center', gap: 10 }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8c5200" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                  <span style={{ fontSize: 13, color: '#8c5200', fontWeight: 600 }}>订单待支付，请尽快完成付款</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
}
