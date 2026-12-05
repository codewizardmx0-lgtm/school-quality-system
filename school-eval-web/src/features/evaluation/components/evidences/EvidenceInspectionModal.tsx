import React from 'react';
import { X, Sparkles } from 'lucide-react';
import type { AiEvidenceInspectionResult, EvidenceItem } from '../../api/evaluationTypes';
import { AiInspectionResultView } from '../ai-assistant/AiInspectionResultView';

interface EvidenceInspectionModalProps {
  isOpen: boolean;
  evidence: EvidenceItem | null;
  inspection: AiEvidenceInspectionResult | null;
  isLoading: boolean;
  error: string | null;
  readOnly?: boolean;
  onReInspect?: () => void;
  onClose: () => void;
}

export const EvidenceInspectionModal: React.FC<EvidenceInspectionModalProps> = ({
  isOpen,
  evidence,
  inspection,
  isLoading,
  error,
  readOnly = false,
  onReInspect,
  onClose,
}) => {
  if (!isOpen || !evidence) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 8500,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        backdropFilter: 'blur(4px)',
        padding: '16px',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isLoading) onClose();
      }}
    >
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '14px',
          maxWidth: '720px',
          width: '100%',
          maxHeight: '88vh',
          overflowY: 'auto',
          padding: '22px 24px',
          direction: 'rtl',
          boxShadow: '0 20px 50px rgba(0,0,0,0.2)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '16px',
            gap: '12px',
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: '#0F172A' }}>
              الفحص الاستشاري للشاهد: {evidence.title}
            </h3>
            <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>
              فحص استشاري لقوالب Word (.docx)
              {(inspection?.templateId || evidence.suggestedTemplateId) && (
                <> • القالب {inspection?.templateId || evidence.suggestedTemplateId}</>
              )}
              {(inspection?.indicatorCode || evidence.indicatorCode) && (
                <> • المؤشر {inspection?.indicatorCode || evidence.indicatorCode}</>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              border: '1px solid #E2E8F0',
              backgroundColor: '#F8FAFC',
              color: '#475569',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={16} />
          </button>
        </div>

        {error && (
          <div
            style={{
              backgroundColor: '#FEF2F2',
              border: '1px solid #FECACA',
              borderRadius: '8px',
              padding: '10px 14px',
              color: '#991B1B',
              fontSize: '12.5px',
              fontWeight: 700,
              marginBottom: '12px',
            }}
          >
            {error}
          </div>
        )}

        {isLoading ? (
          <div style={{ padding: '32px', textAlign: 'center', color: '#64748B', fontSize: '13.5px', fontWeight: 600 }}>
            جاري قراءة ملف Word (.docx) وتحليله استشارياً...
          </div>
        ) : inspection ? (
          <AiInspectionResultView inspection={inspection} />
        ) : (
          <div style={{ padding: '24px', textAlign: 'center', color: '#64748B', fontSize: '13px' }}>
            لم يُفحص هذا الشاهد بعد؛ يمكنك تشغيل الفحص الاستشاري الآن.
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '16px' }}>
          {!readOnly && onReInspect && (
            <button
              type="button"
              disabled={isLoading}
              onClick={onReInspect}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 16px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: 'var(--brand-primary)',
                color: '#FFFFFF',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: isLoading ? 'wait' : 'pointer',
              }}
            >
              <Sparkles size={14} />
              <span>{inspection ? 'إعادة فحص AI' : 'تشغيل فحص AI الآن'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              border: '1px solid #CBD5E1',
              backgroundColor: '#FFFFFF',
              color: '#334155',
              fontSize: '12.5px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
