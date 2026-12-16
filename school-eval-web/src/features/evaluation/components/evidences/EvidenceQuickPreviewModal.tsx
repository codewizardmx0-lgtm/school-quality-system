import React, { useEffect, useState } from 'react';
import { X, Download, FileText, Loader2, AlertCircle } from 'lucide-react';
import { evaluatorApi } from '../../api/evaluatorApi';
import type { DocumentPreviewContentResponse } from '../../api/evaluationTypes';

interface EvidenceQuickPreviewModalProps {
  isOpen: boolean;
  versionId: number | null;
  title?: string;
  fileName?: string;
  mimeType?: string;
  onClose: () => void;
}

export const EvidenceQuickPreviewModal: React.FC<EvidenceQuickPreviewModalProps> = ({
  isOpen,
  versionId,
  title,
  fileName,
  mimeType,
  onClose,
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<DocumentPreviewContentResponse | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    if (!isOpen || !versionId) {
      setPreviewData(null);
      setError(null);
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;

    const loadPreview = async () => {
      setIsLoading(true);
      setError(null);
      setPreviewData(null);
      setBlobUrl(null);
      try {
        const res = await evaluatorApi.previewDocumentContent(versionId);
        if (cancelled) return;
        setPreviewData(res);

        if (res.mode === 'binary') {
          const lowerName = (res.fileName || fileName || '').toLowerCase();
          const lowerMime = (res.mimeType || mimeType || '').toLowerCase();
          const isPdf = lowerName.endsWith('.pdf') || lowerMime.includes('pdf');
          const isImage = /\.(png|jpe?g|webp|gif)$/i.test(lowerName) || lowerMime.startsWith('image/');
          if (isPdf || isImage) {
            const blob = await evaluatorApi.fetchDocumentBlob(
              versionId,
              isPdf ? 'application/pdf' : res.mimeType || mimeType
            );
            if (cancelled) return;
            createdUrl = window.URL.createObjectURL(blob);
            setBlobUrl(createdUrl);
          }
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error && err.message ? err.message : 'تعذر تحميل معاينة الشاهد.');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void loadPreview();

    return () => {
      cancelled = true;
      if (createdUrl) {
        window.URL.revokeObjectURL(createdUrl);
      }
    };
  }, [isOpen, versionId, fileName, mimeType]);

  if (!isOpen || !versionId) return null;

  const displayName = previewData?.fileName || fileName || `evidence_${versionId}`;
  const lowerName = displayName.toLowerCase();
  const isImageFile =
    /\.(png|jpe?g|webp|gif)$/i.test(lowerName) ||
    (previewData?.mimeType || mimeType || '').toLowerCase().startsWith('image/');
  const isPdfFile =
    lowerName.endsWith('.pdf') ||
    (previewData?.mimeType || mimeType || '').toLowerCase().includes('pdf');

  const handleDownloadOriginal = async () => {
    setIsDownloading(true);
    try {
      await evaluatorApi.downloadEvidence(versionId, displayName);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`معاينة الشاهد ${title || displayName}`}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9200,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(15, 23, 42, 0.62)',
        backdropFilter: 'blur(4px)',
        padding: '16px',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          backgroundColor: 'var(--surface-card)',
          color: 'var(--text-primary)',
          border: '1px solid var(--surface-border)',
          borderRadius: '14px',
          maxWidth: '860px',
          width: '100%',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          direction: 'rtl',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.25)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid var(--surface-border)',
            backgroundColor: 'var(--surface-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '8px',
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--brand-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <FileText size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h3
                style={{
                  margin: 0,
                  fontSize: '15px',
                  fontWeight: 800,
                  color: 'var(--text-primary)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                معاينة الشاهد: {title || displayName}
              </h3>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                <bdi dir="ltr">{displayName}</bdi>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق المعاينة"
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              border: '1px solid var(--surface-border-strong)',
              backgroundColor: 'var(--surface-card)',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '18px 20px', overflowY: 'auto', flex: 1 }}>
          {isLoading ? (
            <div
              style={{
                padding: '48px 16px',
                textAlign: 'center',
                color: 'var(--text-muted)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '10px',
                fontSize: '13px',
                fontWeight: 600,
              }}
            >
              <Loader2 size={24} className="animate-spin" color="var(--brand-primary)" />
              <span>جاري تجهيز معاينة محتوى الشاهد...</span>
            </div>
          ) : error ? (
            <div
              style={{
                padding: '14px 16px',
                borderRadius: '10px',
                backgroundColor: 'var(--sem-danger-bg)',
                border: '1px solid var(--sem-danger-border)',
                color: 'var(--sem-danger-text)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '13px',
                fontWeight: 700,
              }}
            >
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          ) : previewData?.mode === 'binary' ? (
            blobUrl && isImageFile ? (
              <div style={{ textAlign: 'center' }}>
                <img
                  src={blobUrl}
                  alt={displayName}
                  style={{ maxWidth: '100%', maxHeight: '62vh', borderRadius: '8px', border: '1px solid var(--surface-border)' }}
                />
              </div>
            ) : blobUrl && isPdfFile ? (
              <iframe
                src={blobUrl}
                title={displayName}
                style={{ width: '100%', height: '62vh', border: '1px solid var(--surface-border)', borderRadius: '8px' }}
              />
            ) : (
              <div
                style={{
                  padding: '28px',
                  textAlign: 'center',
                  borderRadius: '10px',
                  backgroundColor: 'var(--surface-subtle)',
                  border: '1px solid var(--surface-border)',
                  color: 'var(--text-secondary)',
                  fontSize: '13px',
                }}
              >
                لا تتوفر معاينة مباشرة لهذه الصيغة داخل المتصفح. يمكنك تنزيل الملف الأصلي من الزر أدناه.
              </div>
            )
          ) : previewData && previewData.blocks.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {previewData.blocks.map((block, idx) => {
                if (block.type === 'heading') {
                  return (
                    <h4
                      key={idx}
                      style={{
                        margin: '6px 0 0 0',
                        fontSize: '14px',
                        fontWeight: 800,
                        color: 'var(--brand-text)',
                        paddingBottom: '4px',
                        borderBottom: '1px solid var(--surface-border)',
                      }}
                    >
                      {block.text}
                    </h4>
                  );
                }
                if (block.type === 'table' && block.rows && block.rows.length > 0) {
                  return (
                    <div
                      key={idx}
                      style={{
                        overflowX: 'auto',
                        border: '1px solid var(--surface-border)',
                        borderRadius: '8px',
                      }}
                    >
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'right' }}>
                        <thead>
                          <tr style={{ backgroundColor: 'var(--surface-subtle)', borderBottom: '1px solid var(--surface-border)' }}>
                            {block.rows[0].map((cell, cIdx) => (
                              <th
                                key={cIdx}
                                style={{
                                  padding: '8px 10px',
                                  fontWeight: 800,
                                  color: 'var(--text-primary)',
                                  borderLeft: '1px solid var(--surface-border)',
                                }}
                              >
                                {cell || '—'}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {block.rows.slice(1).map((row, rIdx) => (
                            <tr key={rIdx} style={{ borderBottom: '1px solid var(--surface-border)' }}>
                              {row.map((cell, cIdx) => (
                                <td
                                  key={cIdx}
                                  style={{
                                    padding: '7px 10px',
                                    color: 'var(--text-secondary)',
                                    borderLeft: '1px solid var(--surface-border)',
                                    lineHeight: 1.5,
                                  }}
                                >
                                  {cell || '—'}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                }
                return (
                  <p key={idx} style={{ margin: 0, fontSize: '13px', color: 'var(--text-body)', lineHeight: 1.65 }}>
                    {block.text}
                  </p>
                );
              })}
            </div>
          ) : (
            <div
              style={{
                padding: '28px',
                textAlign: 'center',
                borderRadius: '10px',
                backgroundColor: 'var(--surface-subtle)',
                border: '1px solid var(--surface-border)',
                color: 'var(--text-muted)',
                fontSize: '13px',
              }}
            >
              {previewData?.note || 'لا يوجد نص قابل للعرض في هذا الملف.'}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid var(--surface-border)',
            backgroundColor: 'var(--surface-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '10px',
          }}
        >
          <button
            type="button"
            disabled={isDownloading}
            onClick={() => void handleDownloadOriginal()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: 'var(--brand-primary)',
              color: '#FFFFFF',
              fontSize: '12.5px',
              fontWeight: 700,
              cursor: isDownloading ? 'wait' : 'pointer',
            }}
          >
            <Download size={14} />
            <span>{isDownloading ? 'جاري التنزيل...' : 'تنزيل الملف الأصلي'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '7px 14px',
              borderRadius: '8px',
              border: '1px solid var(--surface-border-strong)',
              backgroundColor: 'var(--surface-card)',
              color: 'var(--text-secondary)',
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
