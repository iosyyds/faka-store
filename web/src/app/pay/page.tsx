'use client';
import { useState, useEffect, useRef } from 'react';

const API_BASE = 'https://api.puaaa.cn/api';

const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif';

interface PayInfo {
  order_no: string;
  qr: string;
  amount: string;
  name: string;
  contact: string;
  quantity: number;
}

export default function PayPage() {
  const [info, setInfo] = useState<PayInfo | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [paid, setPaid] = useState(false);
  const [cards, setCards] = useState<string[]>([]);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [expired, setExpired] = useState(false);
  const timerRef = useRef<any>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orderNo = params.get('order_no') || '';
    let stored: PayInfo | null = null;
    try {
      const raw = sessionStorage.getItem('tk_pay');
      if (raw) stored = JSON.parse(raw);
    } catch (e) {}
    if (stored && stored.order_no && (!orderNo || String(stored.order_no) === String(orderNo))) {
      setInfo(stored);
      document.title = `支付宝收银台 - ¥${stored.amount}`;
    } else {
      setExpired(true);
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!info) return;
    let count = 0;
    let stopped = false;
    const tick = () => {
      count++;
      if (count > 150) { clearInterval(timerRef.current); return; } // 5 分钟
      const url = `${API_BASE}/order_status.php?order_no=${encodeURIComponent(info.order_no)}&contact=${encodeURIComponent(info.contact)}`;
      fetch(url).then(r => { if (!r.ok) throw new Error('fallback'); return r.json(); }).catch(() => {
        // 后端尚未升级时回退旧接口，保证付款后仍能出卡密
        return fetch(`${API_BASE}/order_query.php?order_no=${encodeURIComponent(info.order_no)}&contact=${encodeURIComponent(info.contact)}`).then(r => r.json());
      }).then(data => {
        if (stopped) return;
        const order = data?.data || data?.order || data;
        if (!order) return;
        const st = order.status;
        if (st === 'paid' || st === 1 || st === 'success') {
          clearInterval(timerRef.current);
          const list = Array.isArray(order.cards) ? order.cards.map((c: any) => typeof c === 'string' ? c : (c.content || c.card || '')) : [];
          setCards(list.filter(Boolean));
          setPaid(true);
        }
      }).catch(() => {});
    };
    tick();
    timerRef.current = setInterval(tick, 2000);
    return () => { stopped = true; clearInterval(timerRef.current); };
  }, [info]);

  const copyCard = (text: string, idx: number) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => { setCopiedIdx(idx); setTimeout(() => setCopiedIdx(null), 1500); }).catch(() => {});
    }
  };

  if (!loaded) {
    return <div style={{ minHeight: '100vh', background: '#f6f7f9' }} />;
  }

  if (expired || !info) {
    return (
      <div style={{ minHeight: '100vh', background: '#f6f7f9', fontFamily: FONT, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, boxSizing: 'border-box' }}>
        <div style={{ width: 'min(380px, 100%)', background: '#fff', borderRadius: 18, padding: '36px 28px 30px', textAlign: 'center', boxShadow: '0 8px 30px rgba(0,0,0,0.06)' }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#111827', marginBottom: 8 }}>订单信息已失效</div>
          <div style={{ fontSize: 13, color: '#7a808a', marginBottom: 22 }}>请返回商品页重新下单</div>
          <a href="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 7, height: 42, padding: '0 24px', borderRadius: 999, background: '#000', color: '#fff', fontSize: 13.5, fontWeight: 700, textDecoration: 'none' }}>返回商品列表</a>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f6f7f9', fontFamily: FONT, color: '#1c2024', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '72px 16px 40px', boxSizing: 'border-box' }}>
      {paid ? (
        /* ===== 支付成功 ===== */
        <div style={{ width: 'min(420px, 100%)', background: '#fff', borderRadius: 18, padding: '30px 28px 26px', boxShadow: '0 8px 30px rgba(0,0,0,0.06)' }}>
          <div style={{ width: 56, height: 56, margin: '0 auto 14px', borderRadius: '50%', background: '#34C759', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
          </div>
          <div style={{ fontSize: 19, fontWeight: 800, textAlign: 'center', marginBottom: 6 }}>支付成功</div>
          <div style={{ fontSize: 13, color: '#7a808a', textAlign: 'center', marginBottom: 4 }}>商品购买{info.amount}元</div>
          <div style={{ fontSize: 13, color: '#7a808a', textAlign: 'center', marginBottom: 18 }}>卡密已自动发送，请妥善保管</div>
          <div style={{ marginBottom: 18 }}>
            {cards.length === 0 && (
              <div style={{ padding: '12px 14px', background: '#f4f5f8', borderRadius: 12, fontSize: 12.5, color: '#555860', textAlign: 'center' }}>卡密正在发放中，请稍后到订单查询中查看</div>
            )}
            {cards.map((c, i) => (
              <div key={i} style={{ padding: '10px 12px', background: '#f4f5f8', borderRadius: 10, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12.5, fontFamily: 'monospace', color: '#1c2024', wordBreak: 'break-all', flex: 1 }}>{c}</span>
                <button onClick={() => copyCard(c, i)} style={{ padding: '6px 12px', background: copiedIdx === i ? '#34C759' : '#000', color: '#fff', border: 'none', borderRadius: 8, fontSize: 11.5, fontWeight: 600, cursor: 'pointer', flexShrink: 0, fontFamily: FONT }}>{copiedIdx === i ? '已复制' : '复制'}</button>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <a href="/" style={{ flex: 1, height: 42, borderRadius: 999, border: '1px solid #d9d9e0', background: '#fff', color: '#1c2024', fontSize: 13, fontWeight: 600, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>返回商品列表</a>
            <a href="/query" style={{ flex: 1, height: 42, borderRadius: 999, border: 'none', background: '#000', color: '#fff', fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>订单查询</a>
          </div>
        </div>
      ) : (
        /* ===== 支付宝收银台 ===== */
        <div style={{ width: 'min(380px, 100%)', background: '#fff', borderRadius: 18, boxShadow: '0 10px 34px rgba(15,23,42,0.07), 0 1px 3px rgba(15,23,42,0.04)', padding: '26px 28px 22px', boxSizing: 'border-box' }}>
          {/* 头部 */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, paddingBottom: 18, borderBottom: '1px solid #eef0f3' }}>
            <img src="/alipay-icon.png" alt="支付宝" style={{ width: 24, height: 24, borderRadius: 6, display: 'block' }} />
            <span style={{ fontSize: 15.5, fontWeight: 700, color: '#111827', letterSpacing: '-0.01em' }}>支付宝收银台</span>
          </div>

          {/* 金额 */}
          <div style={{ textAlign: 'center', paddingTop: 22 }}>
            <div style={{ fontSize: 13, color: '#7a808a' }}>商品购买{info.amount}元</div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 4, margin: '8px 0 12px', color: '#0b1220' }}>
              <span style={{ fontSize: 18, fontWeight: 700 }}>¥</span>
              <span style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.05 }}>{info.amount}</span>
            </div>
            <div style={{ fontSize: 13, color: '#555860' }}>使用手机支付宝扫码付款</div>
          </div>

          {/* 二维码 */}
          <div style={{ width: 236, height: 236, margin: '16px auto 12px', padding: 10, boxSizing: 'border-box', border: '1px solid #e6e8ec', borderRadius: 12, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {info.qr ? (
              <img src={`https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=0&data=${encodeURIComponent(info.qr)}`} alt="支付宝付款二维码" style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
            ) : (
              <span style={{ fontSize: 12.5, color: '#8a8f98', textAlign: 'center', lineHeight: 1.6 }}>未获取到付款二维码<br />请返回订单查询继续支付</span>
            )}
          </div>
          <div style={{ textAlign: 'center', fontSize: 12.5, color: '#1677ff', marginBottom: 16 }}>扫码后请在支付宝内确认付款金额</div>

          <div style={{ borderTop: '1px solid #eef0f3', paddingTop: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 12, color: '#8a8f98' }}>
              <span>打开支付宝</span>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#c3c8d0" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg>
              <span>扫描二维码</span>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#c3c8d0" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg>
              <span>确认付款</span>
            </div>
          </div>
        </div>
      )}

      {/* 底部说明 */}
      {!paid && (
        <div style={{ marginTop: 22, fontSize: 12, color: '#9aa0a8', textAlign: 'center', lineHeight: 1.8 }}>
          安全支付由支付宝提供保障
          <div style={{ marginTop: 10 }}>
            <a href="/" style={{ color: '#8a8f98', textDecoration: 'none' }}>返回商品列表</a>
          </div>
        </div>
      )}
    </div>
  );
}