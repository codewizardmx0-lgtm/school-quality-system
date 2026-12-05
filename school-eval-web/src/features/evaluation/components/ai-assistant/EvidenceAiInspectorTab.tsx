import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  ShieldAlert,
  FileSearch,
  Eye,
  Cpu,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { evaluatorApi } from '../../api/evaluatorApi';
import { useEvidenceAiInspector } from '../../hooks/useEvidenceAiInspector';
import { AiInspectionResultView } from './AiInspectionResultView';
import { ConfirmationDialog } from '../../../../components/ui/ConfirmationDialog';
import type { EvidenceItem, EvaluatorScreen } from '../../api/evaluationTypes';

interface EvidenceAiInspectorTabProps {
  readOnly?: boolean;
  onNavigate?: (screen: EvaluatorScreen, param?: number) => void;
  onToast?: (type: 'success' | 'error', msg: string) => void;
}

export const EvidenceAiInspectorTab: React.FC<EvidenceAiInspectorTabProps> = ({
  readOnly = false,
  onNavigate,
  onToast,
}) => {
  const [evidences, setEvidences] = useState<EvidenceItem[]>([]);
  const [isLoadingList, setIsLoadingList] = useState<boolean>(true);
  const [scopeFilter, setScopeFilter] = useState<'pilot' | 'all'>('pilot');

  const {
    mvpScope,
    selectedInspection,
    inspectingVersionId,
    inspectError,
    pendingPrivacy,
    loadInspection,
    requestInspect,
    confirmPrivacyAndInspect,
    cancelPrivacyPrompt,
  } = useEvidenceAiInspector((res) => {
    setEvidences((prev) =>
      prev.map((ev) =>
        ev.id === res.documentVersionId
          ? {
              ...ev,
              latestAiInspection: {
                inspectionId: res.inspectionId,
                complianceStatus: res.complianceStatus,
                complianceScore: res.complianceScore,
                aiProvider: res.aiProvider,
                templateId: res.templateId,
                inspectedAt: res.inspectedAt,
              },
            }
          : ev
      )
    );
    onToast?.('success', `تم فحص الشاهد بنسبة تطابق ${res.complianceScore}% (${res.aiProviderLabel}).`);
  });

  useEffect(() => {
    let active = true;
    setIsLoadingList(true);
    evaluatorApi
      .getEvidences()
      .then((res) => {
        if (active) setEvidences(res.evidences || []);
      })
      .catch(() => {
        // واجهة فارغة آمنة عند تعذر التحميل
      })
      .finally(() => {
        if (active) setIsLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const pilotEvidences = useMemo(
    () =>
      evidences.filter(
        (ev) => ev.isAiPilotEligible || ev.latestAiInspection || ev.documentType === 'plan'
      ),
    [evidences]
  );

  const displayedEvidences = scopeFilter === 'pilot' && pilotEvidences.length > 0 ? pilotEvidences : evidences;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* 1. بطاقة حالة المرحلة الأولى والخصوصية */}
      <div
        style={{
          background: 'var(--brand-gradient)',
          borderRadius: '14px',
          padding: '20px 24px',
          color: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '14px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '46px',
              height: '46px',
              borderRadius: '12px',
              backgroundColor: 'rgba(255, 255, 255, 0.16)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <FileSearch size={24} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 800 }}>
              {mvpScope?.scope.phaseLabel ?? 'المرحلة 1 — فحص الشواهد الاستشاري (MVP)'}
            </h2>
            <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', opacity: 0.92 }}>
              النطاق المفعّل حالياً: القالب <strong>STD-01-1</strong> (الخطة العامة السنوية والمشاركة المجتمعية) + المؤشر{' '}
              <strong>2-1-1</strong> • {mvpScope?.scope.nextPhasePreview ?? 'يليها التوسع لأهم 5 قوالب'}
            </p>
          </div>
        </div>

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            backgroundColor: 'rgba(255,255,255,0.16)',
            padding: '7px 14px',
            borderRadius: '999px',
            fontSize: '12px',
            fontWeight: 700,
          }}
        >
          {mvpScope?.provider.hasLiveKey ? <Sparkles size={14} /> : <Cpu size={14} />}
          <span>
            المزود: {mvpScope?.provider.hasLiveKey ? mvpScope.provider.activeModel : 'الوضع المحلي الاحتياطي (Fallback)'}
          </span>
        </div>
      </div>

      {/* تنويه الخصوصية الدائم BR-AI-02 */}
      <div
        style={{
          backgroundColor: '#FFFBEB',
          border: '1px solid #FDE68A',
          borderRadius: '10px',
          padding: '11px 16px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          fontSize: '12.5px',
          color: '#92400E',
        }}
      >
        <ShieldAlert size={18} color="#D97706" style={{ flexShrink: 0 }} />
        <span>
          <strong>ضابط الخصوصية (BR-AI-02):</strong> يتم تجريد اسم المدرسة والبيانات التعريفية من النصوص قبل أي معالجة، والفحص اختياري بطلب صريح من المقيّم ولا يغيّر أي درجة رسمية.
        </span>
      </div>

      {inspectError && (
        <div
          style={{
            backgroundColor: '#FEF2F2',
            border: '1px solid #FECACA',
            borderRadius: '10px',
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            color: '#991B1B',
            fontSize: '12.5px',
            fontWeight: 700,
          }}
        >
          <AlertCircle size={16} />
          <span>{inspectError}</span>
        </div>
      )}

      {/* 2. شريط التبديل وقائمة الشواهد */}
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '12px',
          border: '1px solid #E2E8F0',
          padding: '16px 20px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            marginBottom: '14px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setScopeFilter('pilot')}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: scopeFilter === 'pilot' ? '1px solid var(--brand-primary)' : '1px solid #CBD5E1',
                backgroundColor: scopeFilter === 'pilot' ? 'var(--brand-soft)' : '#FFFFFF',
                color: scopeFilter === 'pilot' ? 'var(--brand-primary)' : '#475569',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              الشواهد المؤهلة للـ MVP ({pilotEvidences.length})
            </button>
            <button
              type="button"
              onClick={() => setScopeFilter('all')}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: scopeFilter === 'all' ? '1px solid var(--brand-primary)' : '1px solid #CBD5E1',
                backgroundColor: scopeFilter === 'all' ? 'var(--brand-soft)' : '#FFFFFF',
                color: scopeFilter === 'all' ? 'var(--brand-primary)' : '#475569',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              كافة شواهد المستودع ({evidences.length})
            </button>
          </div>

          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('evidences')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid #CBD5E1',
                backgroundColor: '#F8FAFC',
                color: '#334155',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <ExternalLink size={13} />
              <span>رفع أو إدارة الشواهد في المستودع</span>
            </button>
          )}
        </div>

        {isLoadingList ? (
          <div style={{ padding: '24px', textAlign: 'center', color: '#64748B', fontSize: '13px' }}>
            جاري تحميل قائمة الشواهد...
          </div>
        ) : displayedEvidences.length === 0 ? (
          <div style={{ padding: '28px', textAlign: 'center', color: '#64748B', fontSize: '13px' }}>
            لا توجد شواهد مرفوعة حالياً؛ انتقل إلى مستودع الشواهد لرفع خطة المدرسة وربطها بالمؤشر 2-1-1.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {displayedEvidences.slice(0, 20).map((ev) => {
              const insp = ev.latestAiInspection;
              const isBusy = inspectingVersionId === ev.id;
              return (
                <div
                  key={ev.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '10px',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    border:
                      selectedInspection?.documentVersionId === ev.id
                        ? '1px solid var(--brand-primary)'
                        : '1px solid #E2E8F0',
                    backgroundColor:
                      selectedInspection?.documentVersionId === ev.id ? 'var(--brand-soft)' : '#F8FAFC',
                  }}
                >
                  <div style={{ minWidth: 0, flex: '1 1 280px' }}>
                    <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A' }}>{ev.title}</div>
                    <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '2px' }}>
                      {ev.fileName} • المؤشر الأساسي: {ev.indicatorCode}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {insp ? (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '3px 9px',
                          borderRadius: '999px',
                          fontSize: '11.5px',
                          fontWeight: 800,
                          backgroundColor:
                            insp.complianceStatus === 'compliant'
                              ? '#DCFCE7'
                              : insp.complianceStatus === 'partial'
                                ? '#FEF3C7'
                                : '#FEE2E2',
                          color:
                            insp.complianceStatus === 'compliant'
                              ? '#166534'
                              : insp.complianceStatus === 'partial'
                                ? '#92400E'
                                : '#991B1B',
                        }}
                      >
                        <CheckCircle2 size={12} />
                        <span>مطابقة: {insp.complianceScore}%</span>
                      </span>
                    ) : (
                      <span style={{ fontSize: '11.5px', color: '#64748B' }}>لم يُفحص بعد</span>
                    )}

                    {insp && (
                      <button
                        type="button"
                        onClick={() => void loadInspection(ev.id)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '6px 11px',
                          borderRadius: '8px',
                          border: '1px solid #CBD5E1',
                          backgroundColor: '#FFFFFF',
                          color: '#334155',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        <Eye size={13} />
                        <span>عرض النتيجة</span>
                      </button>
                    )}

                    {!readOnly && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void requestInspect(ev, 'STD-01-1')}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '6px 13px',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor: 'var(--brand-primary)',
                          color: '#FFFFFF',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: isBusy ? 'wait' : 'pointer',
                          opacity: isBusy ? 0.7 : 1,
                        }}
                      >
                        <Sparkles size={13} />
                        <span>{isBusy ? 'جاري الفحص...' : insp ? 'إعادة فحص AI' : 'فحص AI (STD-01-1)'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. عرض النتيجة المفصلة */}
      {selectedInspection && <AiInspectionResultView inspection={selectedInspection} />}

      {/* 4. نافذة تأكيد الخصوصية لمرة واحدة في الجلسة للملفات PDF والصور */}
      <ConfirmationDialog
        isOpen={pendingPrivacy !== null}
        variant="info"
        title="تأكيد الخصوصية قبل فحص الشاهد"
        message="سيتم فحص هذا الملف (PDF/صورة) استرشادياً مقارنةً بالقالب الرسمي STD-01-1 دون تعديل أي درجة رسمية (BR-AI-01)، وتُجرّد البيانات التعريفية قدر الإمكان وفق (BR-AI-02). هل تود المتابعة؟"
        confirmLabel="موافق — ابدأ الفحص الاستشاري"
        cancelLabel="إلغاء"
        onConfirm={() => void confirmPrivacyAndInspect()}
        onCancel={cancelPrivacyPrompt}
      />
    </div>
  );
};
