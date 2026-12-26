'use client';
import { useState, useEffect } from 'react';
import Navbar from '@/components/Navbar';

const API_BASE = 'https://api.puaaa.cn/api';
interface Faq { id: number; question: string; answer: string; sort: number; }
const appleBlue = '#007AFF';
const appleGray = '#F2F2F7';
const appleText = '#1D1D1F';
const appleSubtext = '#86868B';

export default function FaqPage() {
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [openId, setOpenId] = useState<number | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    setIsMobile(window.innerWidth < 768);
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    fetch(`${API_BASE}/faq.php`).then(r => r.json()).then(d => { if (d.code === 0 && d.data) setFaqs(d.data); }).catch(() => {});
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const list = faqs;

  /* ===== 电脑端：小优商店风格（手机端保持原样） ===== */
  if (!isMobile) {
    return (
      <div style={{ minHeight: '100vh', background: '#f0f0f3', fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif', color: '#1c2024' }}>
        <Navbar />
        <div style={{ width: 'min(960px, calc(100% - 32px))', margin: '0 auto', padding: '104px 0 64px' }}>
          {/* 返回商品列表 */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <a href="/" className="tk-pill-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 38, padding: '0 14px', border: '1px solid #e0e1e6', borderRadius: 999, background: '#ffffff', color: '#1c2024', fontSize: 13.4, fontWeight: 600, letterSpacing: '-0.02em', textDecoration: 'none', boxShadow: '0 3px 6px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.07)', boxSizing: 'border-box' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
              返回商品列表
            </a>
          </div>

          {/* 页面标题 */}
          <div style={{ padding: '14px 0 22px' }}>
            <p style={{ margin: '0 0 12px', color: '#60646c', fontSize: 11.2, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', lineHeight: 1.4 }}>Help Center</p>
            <h1 style={{ margin: 0, color: '#000000', fontSize: 'clamp(1.9rem, 4vw, 3.2rem)', fontWeight: 800, letterSpacing: '-0.06em', lineHeight: 1.05 }}>常见问题</h1>
            <p style={{ margin: '14px 0 0', maxWidth: 760, color: '#60646c', fontSize: 15, lineHeight: 1.45 }}>关于下单、发货与售后的常见疑问，都在这里。</p>
          </div>

          {/* 问题列表 */}
          <div style={{ border: '1px solid #e0e1e6', borderRadius: 24, background: '#ffffff', boxShadow: '0 3px 6px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.07)', marginBottom: 22 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14, padding: '22px 22px 16px', borderBottom: '1px solid #e0e1e6' }}>
              <span style={{ color: '#60646c', fontSize: 11.2, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', lineHeight: 1.4 }}>Questions</span>
              {list.length > 0 && <span style={{ fontSize: 12, color: '#60646c', background: '#f0f0f3', borderRadius: 999, padding: '3px 10px', fontWeight: 600, lineHeight: 1.4 }}>{list.length} 个问题</span>}
            </div>
            {list.length === 0 ? (
              <div style={{ padding: 22, display: 'grid', placeItems: 'center', gap: 8, minHeight: 190, textAlign: 'center' }}>
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#60646c" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>
                <h3 style={{ margin: 0, color: '#000000', fontSize: 18, fontWeight: 700, letterSpacing: '-0.04em' }}>暂无常见问题</h3>
                <p style={{ margin: 0, maxWidth: 520, color: '#60646c', fontSize: 14 }}>暂时还没有发布常见问题，可先返回首页浏览商品。</p>
              </div>
            ) : (
              <div style={{ padding: '6px 22px 10px' }}>
                {list.map((f, i) => {
                  const open = openId === f.id;
                  return (
                    <div key={f.id} style={{ borderBottom: i === list.length - 1 ? 'none' : '1px solid #e0e1e6' }}>
                      <button
                        type="button"
                        onClick={() => setOpenId(open ? null : f.id)}
                        style={{
                          width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14,
                          padding: '18px 4px', background: 'transparent', border: 'none', cursor: 'pointer',
                          fontSize: 15, fontWeight: 600, letterSpacing: '-0.02em', color: '#1c2024',
                          textAlign: 'left', fontFamily: 'inherit',
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                          <span style={{ width: 26, height: 26, flex: '0 0 26px', borderRadius: 9, background: open ? '#000000' : '#f0f0f3', color: open ? '#ffffff' : '#60646c', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11.5, fontWeight: 800, transition: 'all .2s ease' }}>Q</span>
                          <span>{f.question}</span>
                        </span>
                        <span style={{ color: '#60646c', transition: 'transform .25s ease', transform: open ? 'rotate(180deg)' : 'none', display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                        </span>
                      </button>
                      {open && (
                        <div style={{ padding: '0 4px 18px 40px', fontSize: 14, color: '#60646c', lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{f.answer || '暂无解答'}</div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: '#ffffff', fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", sans-serif', color: appleText }}>
      <Navbar primaryText="返回首页" primaryHref="/" secondaryText="订单查询" secondaryHref="/query" />
      <div style={{ maxWidth: 600, margin: '0 auto', padding: '96px 22px 36px' }}>
        <h2 style={{ fontSize: 28, fontWeight: 700, margin: '0 0 24px', textAlign: 'center', letterSpacing: -0.8 }}>常见问题</h2>
        {list.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: appleSubtext, fontSize: 14 }}>暂无常见问题</div>
        ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {list.map((f) => (
            <div key={f.id} style={{ background: '#fff', borderRadius: 14, overflow: 'hidden', boxShadow: '0 2px 10px rgba(0,0,0,0.04)', border: '1px solid rgba(0,0,0,0.04)' }}>
              <div onClick={() => setOpenId(openId === f.id ? null : f.id)} style={{ padding: '14px 18px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14, fontWeight: 500 }}>
                <span>{f.question}</span>
                <span style={{ color: appleSubtext, transition: 'transform .3s', transform: openId === f.id ? 'rotate(180deg)' : 'none', display: 'flex', alignItems: 'center' }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                </span>
              </div>
              {openId === f.id && <div style={{ padding: '0 18px 16px', fontSize: 13, color: appleSubtext, lineHeight: 1.7, borderTop: '1px solid #F2F2F7', paddingTop: 12 }}>{f.answer}</div>}
            </div>
          ))}
        </div>
        )}
      </div>
    </div>
  );
}