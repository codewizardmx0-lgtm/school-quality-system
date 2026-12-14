import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  History,
  X,
  UserCheck,
  Calendar,
  Paperclip,
  Target,
} from 'lucide-react';
import type { CompletionHistoryRequest } from '../../api/evaluationTypes';
import { UnifiedFilterSortBar } from '../../../../components/ui/UnifiedFilterSortBar';

interface PreviousCompletionRequestsTabProps {
  requests: CompletionHistoryRequest[];
  isLoading: boolean;
  onRefresh: () => void;
  onNavigateToIndicator?: (indicatorId: number) => void;
}

/**
 * تبويب «طلبات الاستكمال السابقة» في بوابة المدرسة (المقيّم والمدير).
 */
export const PreviousCompletionRequestsTab: React.FC<PreviousCompletionRequestsTabProps> = ({
  requests,
  isLoading,
  onRefresh,
  onNavigateToIndicator,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCycles, setSelectedCycles] = useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState<'issuedAt' | 'resolvedAt' | 'itemsCount'>('issuedAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [selectedDetail, setSelectedDetail] = useState<CompletionHistoryRequest | null>(null);

  const cycleOptions = useMemo(() => {
    const map = new Map<string, string>();
    requests.forEach((r) => {
      if (r.cycleName) map.set(r.cycleName, r.cycleName);
    });
    return Array.from(map.keys()).map((c) => ({ value: c, label: c }));
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = requests.filter((r) => {
      if (selectedCycles.length > 0 && !selectedCycles.includes(r.cycleName)) return false;
      if (selectedStatuses.length > 0 && !selectedStatuses.includes(r.status)) return false;
      if (q) {
        const matchCycle = (r.cycleName || '').toLowerCase().includes(q);
        const matchSup = (r.supervisorName || '').toLowerCase().includes(q);
        const matchItem = r.items.some(
          (i) =>
            (i.indicatorCode || '').toLowerCase().includes(q) ||
            (i.indicatorTitle || '').toLowerCase().includes(q)
        );
        if (!matchCycle && !matchSup && !matchItem) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      let diff = 0;
      if (sortKey === 'itemsCount') {
        diff = a.itemsCount - b.itemsCount;
      } else if (sortKey === 'resolvedAt') {
        diff = (a.resolvedAt || '').localeCompare(b.resolvedAt || '');
      } else {
        diff = (a.issuedAt || '').localeCompare(b.issuedAt || '');
      }
      return sortDirection === 'asc' ? diff : -diff;
    });
  }, [requests, searchQuery, selectedCycles, selectedStatuses, sortKey, sortDirection]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <UnifiedFilterSortBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="ابحث بالدورة التقييمية أو رمز المؤشر أو المشرف..."
        totalResultsCount={filteredRequests.length}
        onResetAll={() => {
          setSearchQuery('');
          setSelectedCycles([]);
          setSelectedStatuses([]);
          setSortKey('issuedAt');
          setSortDirection('desc');
        }}
        filterSections={[
          ...(cycleOptions.length > 0
            ? [
                {
                  id: 'cycle',
                  label: 'الدورة التقييمية',
                  mode: 'multi' as const,
                  selectedValues: selectedCycles,
                  onChange: setSelectedCycles,
                  options: cycleOptions,
                },
              ]
            : []),
          {
            id: 'status',
            label: 'حالة الطلب',
            mode: 'multi',
            selectedValues: selectedStatuses,
            onChange: setSelectedStatuses,
            options: [
              { value: 'Resolved', label: 'مغلق ومستوفى' },
              { value: 'UnderReview', label: 'أُعيد الرفع وبانتظار المراجعة' },
              { value: 'Open', label: 'قيد الاستيفاء' },
            ],
          },
        ]}
        sortKey={sortKey}
        sortDirection={sortDirection}
        onSortChange={(k, d) => {
          setSortKey(k as 'issuedAt' | 'resolvedAt' | 'itemsCount');
          setSortDirection(d);
        }}
        sortOptions={[
          { key: 'issuedAt', label: 'تاريخ الإصدار', defaultDirection: 'desc' },
          { key: 'resolvedAt', label: 'تاريخ الاستيفاء والإغلاق', defaultDirection: 'desc' },
          { key: 'itemsCount', label: 'عدد البنود', defaultDirection: 'desc' },
        ]}
        extraActions={
          <button
            type="button"
            onClick={onRefresh}
            style={{
              padding: '7px 12px',
              borderRadius: '8px',
              backgroundColor: '#FFFFFF',
              border: '1px solid #CBD5E1',
              color: '#334155',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            تحديث السجل
          </button>
        }
      />

      {isLoading && requests.length === 0 ? (
        <div style={{ padding: '40px', textAlign: 'center', backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', color: '#64748B' }}>
          جاري تحميل سجل طلبات الاستكمال السابقة...
        </div>
      ) : filteredRequests.length === 0 ? (
        <div style={{ padding: '48px 24px', textAlign: 'center', backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0' }}>
          <History size={38} color="#94A3B8" style={{ margin: '0 auto 10px' }} />
          <div style={{ fontSize: '15px', fontWeight: 800, color: '#0F172A' }}>لا توجد طلبات استكمال سابقة</div>
          <p style={{ fontSize: '12.5px', color: '#64748B', marginTop: '4px' }}>
            لم تصدر أي طلبات استكمال لهذه المدرسة في الدورات السابقة أو وفق الفلاتر المحددة.
          </p>
        </div>
      ) : (
        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'right', fontSize: '13px' }}>
              <thead>
                <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0', color: '#475569' }}>
                  <th style={{ padding: '12px 16px' }}>الطلب والدورة</th>
                  <th style={{ padding: '12px 14px' }}>المشرف المصدِر</th>
                  <th style={{ padding: '12px 14px' }}>البنود</th>
                  <th style={{ padding: '12px 14px' }}>تاريخ الإصدار</th>
                  <th style={{ padding: '12px 14px' }}>تاريخ الاستيفاء/الإغلاق</th>
                  <th style={{ padding: '12px 14px' }}>الحالة</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center' }}>التفاصيل</th>
                </tr>
              </thead>
              <tbody>
                {filteredRequests.map((req) => {
                  const isResolved = req.status === 'Resolved' || req.status === 'Closed';
                  return (
                    <tr key={req.requestId} style={{ borderBottom: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ fontWeight: 800, color: '#0F172A' }}>طلب #{req.requestId} — {req.cycleName}</div>
                        <div style={{ fontSize: '11px', color: '#64748B' }}>المحاولة {req.attemptNo} • {req.academicYear}</div>
                      </td>
                      <td style={{ padding: '12px 14px', fontSize: '12.5px', color: '#334155' }}>
                        {req.supervisorName}
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <span style={{ fontSize: '11.5px', fontWeight: 700, padding: '3px 8px', borderRadius: '8px', backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}>
                          {req.itemsCount} مؤشرات
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px', fontSize: '12px', color: '#475569' }}>
                        {req.issuedAt || '—'}
                      </td>
                      <td style={{ padding: '12px 14px', fontSize: '12px', color: '#475569' }}>
                        {req.resolvedAt || req.completionDeadline || '—'}
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '11px',
                            fontWeight: 800,
                            padding: '3px 9px',
                            borderRadius: '999px',
                            backgroundColor: isResolved ? '#DCFCE7' : req.status === 'UnderReview' ? 'var(--brand-soft)' : '#FEF3C7',
                            color: isResolved ? '#15803D' : req.status === 'UnderReview' ? 'var(--brand-primary)' : '#B45309',
                          }}
                        >
                          {isResolved ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                          <span>{req.statusArabic}</span>
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={() => setSelectedDetail(req)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '6px 12px',
                            borderRadius: '8px',
                            backgroundColor: '#FFFFFF',
                            border: '1px solid #CBD5E1',
                            color: 'var(--brand-primary)',
                            fontSize: '11.5px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          <Eye size={13} />
                          <span>عرض السجل الكامل</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* نافذة تفاصيل الطلب السابق الكاملة */}
      {selectedDetail && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(3px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
          onClick={() => setSelectedDetail(null)}
        >
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '820px',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              direction: 'rtl',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: '18px 22px', borderBottom: '1px solid #E2E8F0', backgroundColor: '#F8FAFC', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 900, color: '#0F172A' }}>
                  سجل طلب الاستكمال #{selectedDetail.requestId} — {selectedDetail.cycleName}
                </h3>
                <div style={{ fontSize: '12px', color: '#64748B', marginTop: '3px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <UserCheck size={13} /> {selectedDetail.supervisorName}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={13} /> صدر في: {selectedDetail.issuedAt || '—'}
                  </span>
                  {selectedDetail.resolvedAt && (
                    <span>تم الاستيفاء والإغلاق: {selectedDetail.resolvedAt}</span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748B', padding: '4px' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '20px 22px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {selectedDetail.supervisorGeneralNotes && (
                <div style={{ padding: '12px 14px', borderRadius: '10px', backgroundColor: '#FFFBEB', border: '1px solid #FDE68A', fontSize: '12.5px', color: '#92400E', lineHeight: 1.55 }}>
                  <strong>التوجيهات العامة للمشرف:</strong> {selectedDetail.supervisorGeneralNotes}
                </div>
              )}

              <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <FileText size={16} color="var(--brand-primary)" />
                <span>المؤشرات المطلوبة وردود المدرسة والشواهد المرفقة ({selectedDetail.items.length})</span>
              </div>

              {selectedDetail.items.map((item) => (
                <div key={item.itemId} style={{ padding: '14px', borderRadius: '12px', border: '1px solid #E2E8F0', backgroundColor: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0F172A' }}>
                      [{item.indicatorCode}] {item.indicatorTitle}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', backgroundColor: '#DCFCE7', color: '#15803D' }}>
                        {item.status === 'Resolved' ? 'مستوفى' : item.status}
                      </span>
                      {onNavigateToIndicator && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDetail(null);
                            onNavigateToIndicator(item.indicatorId);
                          }}
                          style={{
                            padding: '4px 10px',
                            borderRadius: '7px',
                            border: '1px solid var(--brand-border)',
                            backgroundColor: 'var(--brand-soft)',
                            color: 'var(--brand-primary)',
                            fontSize: '11px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <Target size={12} />
                          <span>الانتقال للمؤشر</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div style={{ fontSize: '12px', color: '#B45309', backgroundColor: '#FFFBEB', padding: '8px 10px', borderRadius: '8px' }}>
                    <strong>ملاحظة المشرف:</strong> {item.missingDescription}
                  </div>

                  <div style={{ fontSize: '12px', color: '#166534', backgroundColor: '#F0FDF4', padding: '8px 10px', borderRadius: '8px' }}>
                    <strong>رد ومعالجة المدرسة:</strong> {item.resolutionNotes || 'تم استيفاء المطلوب.'}
                  </div>

                  {item.evidences && item.evidences.length > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', fontSize: '11.5px', color: '#334155' }}>
                      <Paperclip size={13} color="var(--brand-primary)" />
                      <strong>الشواهد المرفقة:</strong>
                      {item.evidences.map((ev, idx) => (
                        <span key={ev.versionId ?? idx} style={{ padding: '2px 8px', borderRadius: '6px', backgroundColor: '#F1F5F9', border: '1px solid #CBD5E1' }}>
                          {ev.title} ({ev.fileName} — v{ev.versionNumber})
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
