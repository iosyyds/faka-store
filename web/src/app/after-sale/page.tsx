'use client';
import { useState } from 'react';
import Navbar from '@/components/Navbar';

const API_BASE = 'https://api.puaaa.cn/api';

export default function AfterSalePage() {
  const [orderNo, setOrderNo] = useState('');
  const [contact, setContact] = useState('');
  const [desc, setDesc] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  async function handleSubmit() {
    if (!orderNo.trim()) { setErr('请输入订单号'); return; }
    if (!contact.trim()) { setErr('请输入联系方式'); return; }
    if (!desc.trim()) { setErr('请描述问题'); return; }
    setSubmitting(true); setErr(''); setMsg('');
    try {
      const res = await fetch(`${API_BASE}/after_sale.php`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ order_no: orderNo.trim(), contact: contact.trim(), content: desc.trim() }) });
      const data = await res.json();
      if (data.code === 0) { setMsg('提交成功，客服会尽快处理'); setOrderNo(''); setContact(''); setDesc(''); }
      else setErr(data.msg || '提交失败');
    } catch { setErr('提交失败，请重试'); }
    finally { setSubmitting(false); }
  }

  const inputStyle: React.CSSProperties = { width: '100%', height: 46, padding: '0 14px', border: '1px solid #d9d9e0', background: '#ffffff', borderRadius: 14, fontSize: 14, outline: 'none', boxSizing: 'border-box', color: '#1c2024', transition: 'all 0.2s ease', fontFamily: 'inherit' };

  return (
    <div style={{ minHeight: '100vh', background: '#f0f0f3', fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif', color: '#1c2024' }}>
      <Navbar primaryText="返回首页" primaryHref="/" secondaryText="订单查询" secondaryHref="/query" />
      <div style={{ width: 'min(560px, calc(100% - 24px))', margin: '0 auto', padding: '88px 0 48px' }}>
        <div style={{ padding: '10px 2px 16px' }}>
          <p style={{ margin: '0 0 10px', color: '#60646c', fontSize: 11.2, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', lineHeight: 1.4 }}>After Sale</p>
          <h1 style={{ margin: 0, color: '#000000', fontSize: 'clamp(1.9rem, 4vw, 2.5rem)', fontWeight: 800, letterSpacing: '-0.055em', lineHeight: 1.05 }}>售后反馈</h1>
          <p style={{ margin: '12px 0 0', color: '#60646c', fontSize: 14.5, lineHeight: 1.5 }}>如遇卡密无效、商品问题，请填写以下信息。</p>
        </div>
        <div style={{ background: '#ffffff', borderRadius: 24, padding: 20, boxShadow: '0 3px 6px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.07)', border: '1px solid #e0e1e6' }}>
          <div style={{ padding: '2px 2px 14px', marginBottom: 14, borderBottom: '1px solid #e0e1e6', color: '#60646c', fontSize: 11.2, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Feedback</div>
          <div style={{ marginBottom: 14 }}>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#60646c', marginBottom: 6 }}>订单号 *</label>
            <input type="text" placeholder="请输入您的订单号" value={orderNo} onChange={(e) => setOrderNo(e.target.value)} style={inputStyle} onFocus={(e) => { e.currentTarget.style.borderColor = '#000'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(0,0,0,0.06)'; }} onBlur={(e) => { e.currentTarget.style.borderColor = '#d9d9e0'; e.currentTarget.style.boxShadow = 'none'; }} />
          </div>
          <div style={{ marginBottom: 14 }}>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#60646c', marginBottom: 6 }}>微信号 *</label>
            <input type="text" placeholder="请输入微信号" value={contact} onChange={(e) => setContact(e.target.value)} style={inputStyle} onFocus={(e) => { e.currentTarget.style.borderColor = '#000'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(0,0,0,0.06)'; }} onBlur={(e) => { e.currentTarget.style.borderColor = '#d9d9e0'; e.currentTarget.style.boxShadow = 'none'; }} />
          </div>
          <div style={{ marginBottom: 18 }}>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#60646c', marginBottom: 6 }}>问题描述 *</label>
            <textarea placeholder="请详细描述您遇到的问题..." value={desc} onChange={(e) => setDesc(e.target.value)} rows={4} style={{ ...inputStyle, height: 'auto', padding: '12px 14px', resize: 'vertical' }} onFocus={(e) => { e.currentTarget.style.borderColor = '#000'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(0,0,0,0.06)'; }} onBlur={(e) => { e.currentTarget.style.borderColor = '#d9d9e0'; e.currentTarget.style.boxShadow = 'none'; }} />
          </div>
          {err && <div style={{ marginBottom: 12, padding: '10px 14px', background: 'rgba(217,45,32,0.08)', borderRadius: 12, color: '#d92d20', fontSize: 13, fontWeight: 500 }}>{err}</div>}
          {msg && <div style={{ marginBottom: 12, padding: '10px 14px', background: 'rgba(18,123,60,0.08)', borderRadius: 12, color: '#127b3c', fontSize: 13, fontWeight: 600 }}>{msg}</div>}
          <button onClick={handleSubmit} disabled={submitting} style={{ width: '100%', height: 46, borderRadius: 999, border: 'none', background: '#000000', color: '#fff', fontSize: 14, fontWeight: 700, cursor: submitting ? 'not-allowed' : 'pointer', opacity: submitting ? 0.6 : 1, fontFamily: 'inherit' }}>{submitting ? '提交中...' : '提交反馈'}</button>
        </div>
      </div>
    </div>
  );
}
