import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Cpu,
  ShieldCheck,
  FileText,
  Sparkles,
} from 'lucide-react';
import type { AiComplianceStatus, AiEvidenceInspectionResult } from '../../api/evaluationTypes';

interface AiInspectionResultViewProps {
  inspection: AiEvidenceInspectionResult;
}

const STATUS_BADGE_MAP: Record<
  AiComplianceStatus,
  { bg: string; text: string; border: string; icon: React.ReactNode }
> = {
  compliant: {
    bg: '#DCFCE7',
    text: '#166534',
    border: '#86EFAC',
    icon: <CheckCircle2 size={16} color="#15803D" />,
  },
  partial: {
    bg: '#FEF3C7',
    text: '#92400E',
    border: '#FDE68A',
    icon: <AlertTriangle size={16} color="#D97706" />,
  },
  non_compliant: {
    bg: '#FEE2E2',
    text: '#991B1B',
    border: '#FECACA',
    icon: <XCircle size={16} color="#DC2626" />,
  },
  unreadable: {
    bg: '#F1F5F9',
    text: '#475569',
    border: '#CBD5E1',
    icon: <FileText size={16} color="#64748B" />,
  },
};

export const AiInspectionResultView: React.FC<AiInspectionResultViewProps> = ({ inspection }) => {
  const style = STATUS_BADGE_MAP[inspection.complianceStatus] ?? STATUS_BADGE_MAP.partial;

  return (
    <div
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: '12px',
        border: '1px solid #E2E8F0',
        padding: '18px 20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
      }}
    >
      {/* الرأس ودرجة التطابق */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
          paddingBottom: '12px',
          borderBottom: '1px solid #F1F5F9',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '5px 12px',
              borderRadius: '999px',
              backgroundColor: style.bg,
              color: style.text,
              border: `1px solid ${style.border}`,
              fontSize: '12.5px',
              fontWeight: 800,
            }}
          >
            {style.icon}
            <span>{inspection.complianceStatusLabel}</span>
          </span>

          <span
            style={{
              fontSize: '14px',
              fontWeight: 900,
              color: 'var(--brand-primary)',
              backgroundColor: 'var(--brand-soft)',
              border: '1px solid var(--brand-border)',
              padding: '4px 12px',
              borderRadius: '8px',
            }}
          >
            نسبة التطابق الاسترشادية: {inspection.complianceScore}%
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              fontSize: '11.5px',
              fontWeight: 700,
              color: inspection.aiProvider === 'deterministic-fallback' ? 'var(--text-secondary)' : 'var(--sem-info-text)',
              backgroundColor:
                inspection.aiProvider === 'deterministic-fallback' ? 'var(--surface-subtle)' : 'var(--sem-info-bg)',
              border:
                inspection.aiProvider === 'deterministic-fallback'
                  ? '1px solid var(--surface-border-strong)'
                  : '1px solid var(--sem-info-border)',
              padding: '3px 10px',
              borderRadius: '999px',
            }}
          >
            {inspection.aiProvider === 'deterministic-fallback' ? <Cpu size={13} /> : <Sparkles size={13} color="var(--brand-primary)" />}
            <span>
              المزود: {inspection.aiProvider === 'deterministic-fallback' ? 'الوضع المحلي الاحتياطي' : inspection.aiProviderLabel}
            </span>
          </span>

          {inspection.cached && (
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: 'var(--sem-success-text)',
                backgroundColor: 'var(--sem-success-bg)',
                border: '1px solid var(--sem-success-border)',
                padding: '3px 8px',
                borderRadius: '999px',
              }}
            >
              نتيجة محفوظة (Cached)
            </span>
          )}

          {typeof inspection.latencyMs === 'number' && inspection.latencyMs >= 0 && (
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                fontFamily: 'monospace',
                color: 'var(--text-secondary)',
                backgroundColor: 'var(--surface-muted)',
                border: '1px solid var(--surface-border)',
                padding: '3px 8px',
                borderRadius: '999px',
              }}
            >
              {inspection.latencyMs} ms
            </span>
          )}

          {inspection.templateId && (
            <span
              style={{
                fontSize: '11.5px',
                fontWeight: 700,
                fontFamily: 'monospace',
                color: 'var(--sem-info-text)',
                backgroundColor: 'var(--sem-info-bg)',
                border: '1px solid var(--sem-info-border)',
                padding: '3px 8px',
                borderRadius: '6px',
              }}
            >
              {inspection.templateId} • مؤشر {inspection.indicatorCode}
            </span>
          )}
        </div>
      </div>

      {/* الملخص المستخلص */}
      {inspection.extractedSummary && (
        <div
          style={{
            backgroundColor: '#F8FAFC',
            borderRadius: '8px',
            border: '1px solid #E2E8F0',
            padding: '12px 14px',
          }}
        >
          <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#475569', marginBottom: '4px' }}>
            الخلاصة الموضوعية للشاهد:
          </div>
          <p style={{ margin: 0, fontSize: '13px', color: '#0F172A', lineHeight: 1.65 }}>
            {inspection.extractedSummary}
          </p>
        </div>
      )}

      {/* العناصر المتوفرة مقابل النواقص */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '12px',
        }}
      >
        <div
          style={{
            backgroundColor: '#F0FDF4',
            border: '1px solid #BBF7D0',
            borderRadius: '8px',
            padding: '12px 14px',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 800, color: '#166534', marginBottom: '6px' }}>
            العناصر المتوفرة ({inspection.matchedElements.length})
          </div>
          {inspection.matchedElements.length === 0 ? (
            <span style={{ fontSize: '12px', color: '#64748B' }}>لم يُرصد استيفاء عناصر رئيسية بعد.</span>
          ) : (
            <ul style={{ margin: 0, paddingRight: '18px', fontSize: '12.5px', color: '#14532D', lineHeight: 1.6 }}>
              {inspection.matchedElements.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          )}
        </div>

        <div
          style={{
            backgroundColor: '#FFFBEB',
            border: '1px solid #FDE68A',
            borderRadius: '8px',
            padding: '12px 14px',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 800, color: '#92400E', marginBottom: '6px' }}>
            النواقص والعناصر المقترح استكمالها ({inspection.missingElements.length})
          </div>
          {inspection.missingElements.length === 0 ? (
            <span style={{ fontSize: '12px', color: '#166534', fontWeight: 700 }}>
              ممتاز: جميع عناصر القالب الأساسية مغطاة.
            </span>
          ) : (
            <ul style={{ margin: 0, paddingRight: '18px', fontSize: '12.5px', color: '#78350F', lineHeight: 1.6 }}>
              {inspection.missingElements.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* تنويه الحوكمة BR-AI-01 */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          fontSize: '11.5px',
          color: '#475569',
          backgroundColor: '#F8FAFC',
          padding: '8px 12px',
          borderRadius: '8px',
        }}
      >
        <ShieldCheck size={15} color="var(--brand-primary)" style={{ flexShrink: 0 }} />
        <span>{inspection.governanceNotice}</span>
      </div>
    </div>
  );
};
