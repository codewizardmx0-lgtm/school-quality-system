import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Cpu,
  ShieldCheck,
  FileText,
  Sparkles,
  MapPin,
  Eye,
} from 'lucide-react';
import type { AiComplianceStatus, AiEvidenceInspectionResult, AiMissingDetailItem } from '../../api/evaluationTypes';

interface AiInspectionResultViewProps {
  inspection: AiEvidenceInspectionResult;
  onPreviewEvidence?: () => void;
  extraActions?: React.ReactNode;
}

const STATUS_BADGE_MAP: Record<
  AiComplianceStatus,
  { bg: string; text: string; border: string; icon: React.ReactNode }
> = {
  compliant: {
    bg: 'var(--sem-success-bg)',
    text: 'var(--sem-success-text)',
    border: 'var(--sem-success-border)',
    icon: <CheckCircle2 size={16} color="var(--sem-success-icon)" />,
  },
  partial: {
    bg: 'var(--sem-warning-bg)',
    text: 'var(--sem-warning-text)',
    border: 'var(--sem-warning-border)',
    icon: <AlertTriangle size={16} color="var(--sem-warning-icon)" />,
  },
  non_compliant: {
    bg: 'var(--sem-danger-bg)',
    text: 'var(--sem-danger-text)',
    border: 'var(--sem-danger-border)',
    icon: <XCircle size={16} color="var(--sem-danger-icon)" />,
  },
  unreadable: {
    bg: 'var(--surface-muted)',
    text: 'var(--text-secondary)',
    border: 'var(--surface-border-strong)',
    icon: <FileText size={16} color="var(--text-muted)" />,
  },
};

function parseMissingElementItem(raw: string): AiMissingDetailItem | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  if (cleaned.includes('| النقص:') && cleaned.includes('← المطلوب:')) {
    const [locPart, rest] = cleaned.split('| النقص:');
    const [issuePart, actionPart] = (rest || '').split('← المطلوب:');
    return {
      location: locPart.replace(/^📍\s*/, '').trim(),
      issue: (issuePart || '').trim(),
      action: (actionPart || '').trim(),
    };
  }
  return null;
}

export const AiInspectionResultView: React.FC<AiInspectionResultViewProps> = ({
  inspection,
  onPreviewEvidence,
  extraActions,
}) => {
  const style = STATUS_BADGE_MAP[inspection.complianceStatus] ?? STATUS_BADGE_MAP.partial;

  const structuredMissing: AiMissingDetailItem[] =
    inspection.missingDetails && inspection.missingDetails.length > 0
      ? inspection.missingDetails
      : inspection.missingElements
          .map(parseMissingElementItem)
          .filter((x): x is AiMissingDetailItem => x !== null);

  return (
    <div
      style={{
        backgroundColor: 'var(--surface-card)',
        borderRadius: '12px',
        border: '1px solid var(--surface-border)',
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
          borderBottom: '1px solid var(--surface-border)',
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
            backgroundColor: 'var(--surface-subtle)',
            borderRadius: '8px',
            border: '1px solid var(--surface-border)',
            padding: '12px 14px',
          }}
        >
          <div style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '4px' }}>
            الخلاصة الموضوعية للشاهد:
          </div>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-primary)', lineHeight: 1.65 }}>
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
            backgroundColor: 'var(--sem-success-bg)',
            border: '1px solid var(--sem-success-border)',
            borderRadius: '8px',
            padding: '12px 14px',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--sem-success-text)', marginBottom: '6px' }}>
            العناصر المتوفرة ({inspection.matchedElements.length})
          </div>
          {inspection.matchedElements.length === 0 ? (
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>لم يُرصد استيفاء عناصر رئيسية بعد.</span>
          ) : (
            <ul style={{ margin: 0, paddingRight: '18px', fontSize: '12.5px', color: 'var(--sem-success-text)', lineHeight: 1.6 }}>
              {inspection.matchedElements.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          )}
        </div>

        <div
          style={{
            backgroundColor: 'var(--sem-warning-bg)',
            border: '1px solid var(--sem-warning-border)',
            borderRadius: '8px',
            padding: '12px 14px',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--sem-warning-text)', marginBottom: '8px' }}>
            النواقص والعناصر المقترح استكمالها ({inspection.missingElements.length})
          </div>
          {inspection.missingElements.length === 0 && structuredMissing.length === 0 ? (
            <span style={{ fontSize: '12px', color: 'var(--sem-success-text)', fontWeight: 700 }}>
              ممتاز: جميع عناصر القالب الأساسية مغطاة.
            </span>
          ) : structuredMissing.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {structuredMissing.map((detail, idx) => (
                <div
                  key={idx}
                  style={{
                    backgroundColor: 'var(--surface-card)',
                    border: '1px solid var(--sem-warning-border)',
                    borderRadius: '8px',
                    padding: '8px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      fontSize: '11.5px',
                      fontWeight: 800,
                      color: 'var(--sem-warning-text)',
                    }}
                  >
                    <MapPin size={12} style={{ flexShrink: 0 }} />
                    <span>{detail.location}</span>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-primary)', lineHeight: 1.5 }}>
                    <strong>النقص:</strong> {detail.issue}
                  </div>
                  {detail.action && (
                    <div style={{ fontSize: '11.5px', color: 'var(--brand-text)', fontWeight: 600, lineHeight: 1.5 }}>
                      <strong>المطلوب إضافته:</strong> {detail.action}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <ul style={{ margin: 0, paddingRight: '18px', fontSize: '12.5px', color: 'var(--sem-warning-text)', lineHeight: 1.6 }}>
              {inspection.missingElements.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* أزرار المعاينة والانتقال السياقية + تنويه الحوكمة BR-AI-01 */}
      {(onPreviewEvidence || extraActions) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-start',
            flexWrap: 'wrap',
            gap: '8px',
            paddingTop: '4px',
          }}
        >
          {onPreviewEvidence && (
            <button
              type="button"
              onClick={onPreviewEvidence}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid var(--surface-border-strong)',
                backgroundColor: 'var(--surface-subtle)',
                color: 'var(--text-primary)',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Eye size={13} />
              <span>عرض الشاهد</span>
            </button>
          )}
          {extraActions}
        </div>
      )}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          fontSize: '11.5px',
          color: 'var(--text-secondary)',
          backgroundColor: 'var(--surface-subtle)',
          border: '1px solid var(--surface-border)',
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
