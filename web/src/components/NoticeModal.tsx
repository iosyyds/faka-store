'use client';
import React, { useEffect } from 'react';

const NOTICE_FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif';

export interface NoticeItem {
  id?: string | number;
  title?: string;
  content?: string;
  is_popup?: number | string;
}

interface NoticeModalProps {
  items: NoticeItem[];
  onClose: () => void;
  onRead: () => void;
}

/** 首页公告弹窗（小优商店 Tokyo 主题同款：NOTICE / 公告 + 取消 / 我已阅读） */
export default function NoticeModal({ items, onClose, onRead }: NoticeModalProps) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [onClose]);

  if (!items || items.length === 0) return null;

  return (
    <div
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      style={{
        position: 'fixed', inset: 0, zIndex: 300,
        background: 'rgba(0,0,0,0.45)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 20, boxSizing: 'border-box',
        fontFamily: NOTICE_FONT,
        animation: 'tkFadeIn 0.2s ease both',
      }}
    >
      <div style={{
        width: 'min(760px, 100%)',
        maxHeight: 'min(calc(100vh - 40px), 760px)',
        display: 'flex', flexDirection: 'column',
        background: '#ffffff',
        border: '1px solid #e0e1e6',
        borderRadius: 28,
        boxShadow: '0 24px 60px rgba(0,0,0,0.22), 0 6px 16px rgba(0,0,0,0.08)',
        overflow: 'hidden',
        animation: 'tkScaleIn 0.22s cubic-bezier(0.4, 0, 0.2, 1) both',
      }}>
        {/* 头部：NOTICE / 公告 */}
        <div style={{
          display: 'grid', gap: 8,
          padding: '24px 24px 18px',
          borderBottom: '1px solid #e0e1e6',
          background: 'linear-gradient(180deg, rgba(240,240,243,0.58), rgba(255,255,255,0))',
          flexShrink: 0,
        }}>
          <span style={{ color: '#60646c', fontSize: 11.8, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', lineHeight: 1 }}>NOTICE</span>
          <h2 style={{ display: 'inline-flex', alignItems: 'center', gap: 10, margin: 0, color: '#000000', fontSize: 21.6, fontWeight: 800, letterSpacing: '-0.05em', lineHeight: 1.2 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#555860" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>
            公告
          </h2>
        </div>

        {/* 正文（可滚动） */}
        <div className="tk-notice-body" style={{
          flex: '1 1 auto', minHeight: 0,
          padding: '12px 14px 18px',
          color: '#1c2024', fontSize: 14.4, lineHeight: 1.75,
          overflowWrap: 'anywhere', overflowY: 'auto',
        }}>
          {items.map((it, idx) => {
            const html = String(it.content || '').trim();
            const hasTag = /<[a-z][\s\S]*>/i.test(html);
            return (
              <div key={it.id ?? idx} style={{ marginTop: idx > 0 ? 18 : 0, paddingTop: idx > 0 ? 18 : 0, borderTop: idx > 0 ? '1px dashed #e0e1e6' : 'none' }}>
                {items.length > 1 && it.title && (
                  <h3 style={{ margin: '4px 0 8px', fontSize: 16, fontWeight: 800, color: '#000', letterSpacing: '-0.02em' }}>{it.title}</h3>
                )}
                {html ? (
                  hasTag
                    ? <div dangerouslySetInnerHTML={{ __html: html }} />
                    : <div style={{ whiteSpace: 'pre-wrap' }}>{html}</div>
                ) : (
                  <div style={{ color: '#60646c' }}>{it.title || '暂无公告内容'}</div>
                )}
              </div>
            );
          })}
        </div>

        {/* 操作按钮 */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, padding: '0 24px 12px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={onClose}
            className="tk-notice-btn-light"
            style={{
              height: 40, padding: '0 18px', borderRadius: 999,
              border: '1px solid #d9d9e0', background: '#ffffff', color: '#1c2024',
              fontSize: 13.5, fontWeight: 600, letterSpacing: '-0.01em',
              display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer',
              fontFamily: NOTICE_FONT, transition: 'all .15s ease',
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
            取消
          </button>
          <button
            type="button"
            onClick={onRead}
            className="tk-notice-btn-dark"
            style={{
              height: 40, padding: '0 18px', borderRadius: 999,
              border: '1px solid #000', background: '#000', color: '#ffffff',
              fontSize: 13.5, fontWeight: 600, letterSpacing: '-0.01em',
              display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer',
              fontFamily: NOTICE_FONT, transition: 'all .15s ease',
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
            我已阅读
          </button>
        </div>

        {/* 底部提示 */}
        <p style={{ margin: 0, padding: '0 24px 22px', textAlign: 'right', color: '#60646c', fontSize: 12.2, lineHeight: 1.5, flexShrink: 0 }}>
          点击「我已阅读」后，1 小时内不再弹出
        </p>
      </div>
    </div>
  );
}