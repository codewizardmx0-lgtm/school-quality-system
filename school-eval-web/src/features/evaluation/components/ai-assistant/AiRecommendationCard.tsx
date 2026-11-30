import React, { useState } from 'react';
import type { AiInitiative, AiRecommendationStatus } from '../../api/evaluationTypes';
import { Target, Edit3, EyeOff, ArrowLeft } from 'lucide-react';

interface AiRecommendationCardProps {
  initiative: AiInitiative;
  onUpdateStatus: (id: number, status: AiRecommendationStatus, modifications?: string) => Promise<void>;
  onOpenTransferModal: (initiative: AiInitiative) => void;
  readOnly?: boolean;
}

export const AiRecommendationCard: React.FC<AiRecommendationCardProps> = ({
  initiative,
  onUpdateStatus,
  onOpenTransferModal,
  readOnly = false,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [modifications, setModifications] = useState(initiative.humanModifications || initiative.title);

  const isAccepted = initiative.status === 'Accepted';
  const isIgnored = initiative.status === 'Ignored';

  const handleSaveModification = async () => {
    await onUpdateStatus(initiative.id, 'Modified', modifications);
    setIsEditing(false);
  };

  return (
    <div
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: '12px',
        border: isAccepted ? '1.5px solid var(--brand-primary)' : isIgnored ? '1px dashed #CBD5E1' : '1px solid #E2E8F0',
        padding: '20px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: '14px',
        opacity: isIgnored ? 0.6 : 1,
        transition: 'all 0.2s',
        boxShadow: isAccepted ? 'var(--brand-glow)' : '0 1px 3px rgba(0,0,0,0.03)',
      }}
    >
      <div>
        {/* Top Badges */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
          <span
            style={{
              fontSize: '11px',
              fontWeight: 700,
              padding: '2px 8px',
              borderRadius: '8px',
              backgroundColor: initiative.priority === 'High' ? '#FEF2F2' : 'var(--brand-soft)',
              color: initiative.priority === 'High' ? '#EF4444' : 'var(--brand-primary)',
              border: `1px solid ${initiative.priority === 'High' ? '#FECACA' : 'var(--brand-border)'}`,
            }}
          >
            أولوية {initiative.priority === 'High' ? 'عالية' : 'متوسطة'}
          </span>

          <span
            style={{
              fontSize: '11.5px',
              fontWeight: 700,
              padding: '3px 10px',
              borderRadius: '12px',
              backgroundColor:
                initiative.status === 'Accepted'
                  ? 'var(--brand-soft)'
                  : initiative.status === 'Modified'
                  ? 'var(--brand-soft)'
                  : initiative.status === 'Ignored'
                  ? '#F1F5F9'
                  : '#FFFBEB',
              color:
                initiative.status === 'Accepted'
                  ? 'var(--brand-primary)'
                  : initiative.status === 'Modified'
                  ? 'var(--brand-primary)'
                  : initiative.status === 'Ignored'
                  ? '#64748B'
                  : '#D97706',
            }}
          >
            {initiative.status === 'Accepted'
              ? 'معتمدة بالخطة'
              : initiative.status === 'Modified'
              ? 'معدلة بشرياً'
              : initiative.status === 'Ignored'
              ? 'مستبعدة'
              : 'قيد المراجعة'}
          </span>
        </div>

        {/* Content or Edit Mode */}
        {isEditing ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <textarea
              value={modifications}
              onChange={(e) => setModifications(e.target.value)}
              rows={3}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: '8px',
                border: '1px solid var(--brand-primary)',
                fontSize: '13px',
                fontFamily: 'inherit',
                boxSizing: 'border-box',
              }}
            />
            <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setIsEditing(false)}
                style={{ padding: '4px 10px', borderRadius: '8px', backgroundColor: '#F1F5F9', border: 'none', cursor: 'pointer', fontSize: '11px' }}
              >
                إلغاء
              </button>
              <button
                onClick={handleSaveModification}
                style={{ padding: '4px 12px', borderRadius: '8px', backgroundColor: 'var(--brand-primary)', color: '#FFF', border: 'none', cursor: 'pointer', fontSize: '11px', fontWeight: 700 }}
              >
                حفظ التعديل
              </button>
            </div>
          </div>
        ) : (
          <div>
            <h4 style={{ fontSize: '14px', fontWeight: 800, color: '#0F172A', margin: '0 0 6px 0', lineHeight: 1.4 }}>
              {initiative.humanModifications || initiative.title}
            </h4>
            <p style={{ fontSize: '12px', color: '#64748B', margin: 0, lineHeight: 1.5 }}>
              {initiative.description}
            </p>
          </div>
        )}
      </div>

      {/* Action Footer */}
      {!readOnly && (
        <div
          style={{
            paddingTop: '12px',
            borderTop: '1px solid #F1F5F9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            flexWrap: 'wrap',
          }}
        >
          {/* Status Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              onClick={() => setIsEditing(!isEditing)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 12px',
                borderRadius: '8px',
                backgroundColor: '#F8FAFC',
                color: '#475569',
                border: '1px solid #CBD5E1',
                fontSize: '11.5px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
              title="تعديل نص التوصية وتوثيق التعديل البشري"
            >
              <Edit3 size={13} />
              تعديل
            </button>

            <button
              onClick={() => onUpdateStatus(initiative.id, isIgnored ? 'PendingReview' : 'Ignored')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 12px',
                borderRadius: '8px',
                backgroundColor: '#F8FAFC',
                color: '#64748B',
                border: '1px solid #E2E8F0',
                fontSize: '11.5px',
                fontWeight: 500,
                cursor: 'pointer',
              }}
              title="استبعاد التوصية من الخطة"
            >
              <EyeOff size={13} />
              {isIgnored ? 'استعادة' : 'استبعاد'}
            </button>
          </div>

          {/* Unified Adoption button */}
          <button
            onClick={() => onOpenTransferModal(initiative)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
              borderRadius: '7px',
              backgroundColor: 'var(--brand-primary)',
              color: '#FFFFFF',
              fontSize: '12px',
              fontWeight: 700,
              border: 'none',
              cursor: 'pointer',
              boxShadow: 'var(--brand-glow)',
            }}
            title="تبني المبادرة وتخصيصها كإجراء تنفيذي معتمد بالخطة"
          >
            <Target size={14} />
            <span>تبني وإدراج في الخطة</span>
            <ArrowLeft size={14} />
          </button>
        </div>
      )}
    </div>
  );
};
