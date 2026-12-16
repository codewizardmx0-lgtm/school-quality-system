import React, { useEffect, useState } from 'react';
import { X, Save, Edit3, Target, FileText, Flag, MessageSquare } from 'lucide-react';
import type { AiInitiative, AiRecommendationUpdatePayload, PriorityLevel } from '../../api/evaluationTypes';
import { splitDescriptionAndImpactMetric } from '../../utils/aiRecommendationUtils';

interface EditInitiativeModalProps {
  isOpen: boolean;
  initiative: AiInitiative | null;
  onClose: () => void;
  onSave: (id: number, payload: AiRecommendationUpdatePayload) => Promise<void>;
}

/**
 * نافذة التعديل البشري الشامل لعناصر المبادرة المقترحة (FR-AI-03 / BR-AI-02):
 * تتيح تعديل العنوان، الوصف الإجرائي، مؤشر قياس الأثر، الأولوية، وملاحظة التعديل البشري
 * وحفظها مباشرةً في سجل ai_recommendations بحالة Modified.
 */
export const EditInitiativeModal: React.FC<EditInitiativeModalProps> = ({
  isOpen,
  initiative,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [operationalDescription, setOperationalDescription] = useState('');
  const [impactMetric, setImpactMetric] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('High');
  const [humanModifications, setHumanModifications] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen && initiative) {
      const split = splitDescriptionAndImpactMetric(initiative.description);
      setTitle(initiative.title || '');
      setOperationalDescription(split.operationalDescription);
      setImpactMetric(split.impactMetric);
      setPriority(initiative.priority || 'High');
      setHumanModifications(initiative.humanModifications || '');
    }
  }, [isOpen, initiative]);

  if (!isOpen || !initiative) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setIsSaving(true);
    try {
      await onSave(initiative.id, {
        title: title.trim(),
        description: operationalDescription.trim(),
        impactMetric: impactMetric.trim(),
        priority,
        humanModifications: humanModifications.trim(),
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9998,
        backgroundColor: 'rgba(15, 23, 42, 0.62)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
      onClick={() => !isSaving && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-initiative-modal-title"
        style={{
          width: '100%',
          maxWidth: '640px',
          maxHeight: '90vh',
          overflowY: 'auto',
          borderRadius: '16px',
          backgroundColor: 'var(--surface-card)',
          border: '1px solid var(--surface-border)',
          boxShadow: 'var(--shadow-modal)',
          direction: 'rtl',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '18px 24px',
            backgroundColor: 'var(--surface-subtle)',
            borderBottom: '1px solid var(--surface-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--brand-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Edit3 size={19} />
            </div>
            <div>
              <h3 id="edit-initiative-modal-title" style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)' }}>
                تعديل وتخصيص عناصر المبادرة (FR-AI-03)
              </h3>
              <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                مراجعة بشرية كاملة لصياغة المبادرة ومؤشر الأثر قبل أو أثناء الإدراج بالخطة (BR-AI-02)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="إغلاق نافذة التعديل"
            style={{
              border: 'none',
              background: 'transparent',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '6px',
              borderRadius: '8px',
              display: 'flex',
            }}
          >
            <X size={20} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '14px' }}
        >
          {/* 1. عنوان المبادرة */}
          <div>
            <label
              htmlFor="edit-init-title"
              style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-body)', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}
            >
              <FileText size={14} color="var(--brand-primary)" />
              <span>عنوان المبادرة</span>
            </label>
            <input
              id="edit-init-title"
              type="text"
              maxLength={200}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 12px',
                borderRadius: '8px',
                border: '1px solid var(--surface-border-strong)',
                backgroundColor: 'var(--surface-page)',
                color: 'var(--text-primary)',
                fontSize: '13px',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {/* 2. الوصف الإجرائي التفصيلي */}
          <div>
            <label
              htmlFor="edit-init-desc"
              style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-body)', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}
            >
              <FileText size={14} color="var(--brand-primary)" />
              <span>الوصف الإجرائي التفصيلي</span>
            </label>
            <textarea
              id="edit-init-desc"
              rows={3}
              required
              value={operationalDescription}
              onChange={(e) => setOperationalDescription(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 12px',
                borderRadius: '8px',
                border: '1px solid var(--surface-border-strong)',
                backgroundColor: 'var(--surface-page)',
                color: 'var(--text-primary)',
                fontSize: '12.5px',
                lineHeight: 1.55,
                boxSizing: 'border-box',
                resize: 'vertical',
              }}
            />
          </div>

          {/* 3. مؤشر قياس الأثر */}
          <div>
            <label
              htmlFor="edit-init-impact"
              style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-body)', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}
            >
              <Target size={14} color="var(--brand-primary)" />
              <span>مؤشر قياس الأثر القابل للقياس</span>
            </label>
            <textarea
              id="edit-init-impact"
              rows={2}
              value={impactMetric}
              onChange={(e) => setImpactMetric(e.target.value)}
              placeholder="مثال: رفع نسبة التغطية بالزيارات الصفية إلى 90% خلال 8 أسابيع..."
              style={{
                width: '100%',
                padding: '9px 12px',
                borderRadius: '8px',
                border: '1px solid var(--brand-border)',
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--text-primary)',
                fontSize: '12.5px',
                lineHeight: 1.5,
                boxSizing: 'border-box',
                resize: 'vertical',
              }}
            />
          </div>

          {/* 4. الأولوية & 5. ملاحظة المراجعة البشرية */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <div>
              <label
                htmlFor="edit-init-priority"
                style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-body)', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}
              >
                <Flag size={14} color="var(--brand-primary)" />
                <span>مستوى الأولوية</span>
              </label>
              <select
                id="edit-init-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--surface-border-strong)',
                  backgroundColor: 'var(--surface-page)',
                  color: 'var(--text-primary)',
                  fontSize: '13px',
                  boxSizing: 'border-box',
                }}
              >
                <option value="High">عالية (High)</option>
                <option value="Medium">متوسطة (Medium)</option>
                <option value="Low">منخفضة (Low)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="edit-init-human-notes"
                style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-body)', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}
              >
                <MessageSquare size={14} color="var(--brand-primary)" />
                <span>ملاحظة المراجعة البشرية (BR-AI-02)</span>
              </label>
              <input
                id="edit-init-human-notes"
                type="text"
                value={humanModifications}
                onChange={(e) => setHumanModifications(e.target.value)}
                placeholder="سبب التعديل أو التوجيه المدرسي (اختياري)..."
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--surface-border-strong)',
                  backgroundColor: 'var(--surface-page)',
                  color: 'var(--text-primary)',
                  fontSize: '12.5px',
                  boxSizing: 'border-box',
                }}
              />
            </div>
          </div>

          {/* Footer */}
          <div
            style={{
              paddingTop: '12px',
              borderTop: '1px solid var(--surface-border)',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '10px',
            }}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                border: '1px solid var(--surface-border-strong)',
                backgroundColor: 'var(--surface-card)',
                color: 'var(--text-secondary)',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSaving}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 20px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: 'var(--brand-primary)',
                color: '#FFFFFF',
                fontSize: '13px',
                fontWeight: 700,
                cursor: isSaving ? 'wait' : 'pointer',
                opacity: isSaving ? 0.75 : 1,
                boxShadow: 'var(--brand-glow)',
              }}
            >
              <Save size={15} />
              <span>{isSaving ? 'جاري حفظ التعديل...' : 'حفظ التعديلات في السجل'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
