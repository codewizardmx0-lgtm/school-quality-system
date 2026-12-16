import React, { useEffect, useState } from 'react';
import { FileText, Link2, Loader2, Paperclip, Upload, X } from 'lucide-react';
import { evaluatorApi } from '../../api/evaluatorApi';
import type { EvidenceItem, ImprovementPlanAction } from '../../api/evaluationTypes';

interface ActionEvidenceModalProps {
  isOpen: boolean;
  action: ImprovementPlanAction | null;
  readOnly?: boolean;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
}

export const ActionEvidenceModal: React.FC<ActionEvidenceModalProps> = ({
  isOpen,
  action,
  readOnly = false,
  onClose,
  onSuccess,
  onError,
}) => {
  const [mode, setMode] = useState<'upload' | 'existing'>('upload');
  const [title, setTitle] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [vaultItems, setVaultItems] = useState<EvidenceItem[]>([]);
  const [isLoadingVault, setIsLoadingVault] = useState(false);
  const [selectedVaultKey, setSelectedVaultKey] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen || !action) return;
    setTitle('');
    setSelectedFile(null);
    setSelectedVaultKey('');

    if (!readOnly && typeof evaluatorApi.getEvidences === 'function') {
      setIsLoadingVault(true);
      evaluatorApi
        .getEvidences()
        .then((res) => {
          setVaultItems(Array.isArray(res?.evidences) ? res.evidences : []);
        })
        .catch(() => {
          setVaultItems([]);
        })
        .finally(() => setIsLoadingVault(false));
    }
  }, [isOpen, action, readOnly]);

  if (!isOpen || !action) return null;

  const attachedEvidences = action.evidences || [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || isSubmitting) return;

    if (mode === 'upload') {
      if (!selectedFile) {
        onError('يرجى اختيار ملف شاهد التنفيذ المراد رفعه.');
        return;
      }
      setIsSubmitting(true);
      try {
        await evaluatorApi.attachActionEvidence(action.actionId, {
          file: selectedFile,
          title: title.trim() || selectedFile.name,
        });
        await onSuccess('تم رفع وربط شاهد التنفيذ بالإجراء بنجاح.');
        onClose();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'تعذر رفع وربط شاهد التنفيذ.';
        onError(msg);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!selectedVaultKey) {
      onError('يرجى اختيار شاهد من مستودع الشواهد لربطه بالإجراء.');
      return;
    }

    const [kind, rawId] = selectedVaultKey.split(':');
    const numericId = Number(rawId);
    if (!numericId) {
      onError('معرف الشاهد المحدد غير صالح.');
      return;
    }

    setIsSubmitting(true);
    try {
      await evaluatorApi.attachActionEvidence(
        action.actionId,
        kind === 'link'
          ? { evidenceLinkId: numericId }
          : { documentVersionId: numericId }
      );
      await onSuccess('تم ربط الشاهد من المستودع بالإجراء التنفيذي بنجاح.');
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'تعذر ربط الشاهد بالإجراء.';
      onError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 60,
        padding: '16px',
      }}
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '580px',
          boxShadow: '0 24px 48px rgba(15, 23, 42, 0.25)',
          overflow: 'hidden',
          direction: 'rtl',
        }}
      >
        <div
          style={{
            padding: '18px 22px',
            borderBottom: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#F8FAFC',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Paperclip size={18} color="var(--brand-primary)" />
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: '#0F172A' }}>
                شواهد تنفيذ الإجراء
              </h3>
              <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#64748B' }}>
                {action.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => !isSubmitting && onClose()}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: '#64748B',
              padding: '4px',
            }}
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* الشواهد المرتبطة حالياً */}
          <div>
            <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '8px' }}>
              الشواهد المرتبطة بالإجراء ({attachedEvidences.length})
            </div>
            {attachedEvidences.length === 0 ? (
              <div
                style={{
                  padding: '12px',
                  borderRadius: '10px',
                  border: '1px dashed #CBD5E1',
                  backgroundColor: '#F8FAFC',
                  fontSize: '12px',
                  color: '#64748B',
                }}
              >
                لا توجد شواهد تنفيذ مرتبطة بهذا الإجراء بعد.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '140px', overflowY: 'auto' }}>
                {attachedEvidences.map((ev) => (
                  <div
                    key={ev.evidenceId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      backgroundColor: 'var(--brand-soft)',
                      border: '1px solid var(--brand-border)',
                      fontSize: '12.5px',
                    }}
                  >
                    <FileText size={14} color="var(--brand-primary)" />
                    <span style={{ fontWeight: 700, color: '#0F172A' }}>{ev.title}</span>
                    {ev.fileName && (
                      <span style={{ fontSize: '11px', color: '#64748B' }}>({ev.fileName})</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {!readOnly && (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px', borderTop: '1px solid #E2E8F0', paddingTop: '16px' }}>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setMode('upload')}
                  style={{
                    flex: 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    border: mode === 'upload' ? '1.5px solid var(--brand-primary)' : '1px solid #CBD5E1',
                    backgroundColor: mode === 'upload' ? 'var(--brand-soft)' : '#FFFFFF',
                    color: mode === 'upload' ? 'var(--brand-primary)' : '#475569',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <Upload size={14} />
                  <span>رفع ملف شاهد جديد</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('existing')}
                  style={{
                    flex: 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    border: mode === 'existing' ? '1.5px solid var(--brand-primary)' : '1px solid #CBD5E1',
                    backgroundColor: mode === 'existing' ? 'var(--brand-soft)' : '#FFFFFF',
                    color: mode === 'existing' ? 'var(--brand-primary)' : '#475569',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <Link2 size={14} />
                  <span>ربط من مستودع الشواهد</span>
                </button>
              </div>

              {mode === 'upload' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                      عنوان شاهد التنفيذ (اختياري)
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="مثال: محضر تنفيذ الورشة التدريبية الأولى"
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: '8px',
                        border: '1px solid #CBD5E1',
                        fontSize: '13px',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                      ملف الشاهد (PDF / Word / Excel / صورة) *
                    </label>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
                      onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                      style={{ fontSize: '12.5px' }}
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    اختر شاهداً من مستودع المدرسة *
                  </label>
                  {isLoadingVault ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#64748B' }}>
                      <Loader2 size={14} className="animate-spin" />
                      <span>جاري تحميل الشواهد...</span>
                    </div>
                  ) : (
                    <select
                      value={selectedVaultKey}
                      onChange={(e) => setSelectedVaultKey(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        border: '1px solid #CBD5E1',
                        fontSize: '13px',
                        backgroundColor: '#FFFFFF',
                      }}
                    >
                      <option value="">— اختر شاهداً من المستودع —</option>
                      {vaultItems.map((item) => {
                        const val = item.linkId ? `link:${item.linkId}` : `version:${item.id}`;
                        return (
                          <option key={`${item.id}-${item.linkId ?? 'unlinked'}`} value={val}>
                            {item.title} — ({item.fileName}) {item.indicatorCode ? `[${item.indicatorCode}]` : ''}
                          </option>
                        );
                      })}
                    </select>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', paddingTop: '8px' }}>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSubmitting}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    backgroundColor: '#FFFFFF',
                    color: '#475569',
                    fontSize: '13px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  إغلاق
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  style={{
                    padding: '8px 18px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: 'var(--brand-primary)',
                    color: '#FFFFFF',
                    fontSize: '13px',
                    fontWeight: 700,
                    cursor: isSubmitting ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  {isSubmitting && <Loader2 size={14} className="animate-spin" />}
                  <span>حفظ وربط الشاهد</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
