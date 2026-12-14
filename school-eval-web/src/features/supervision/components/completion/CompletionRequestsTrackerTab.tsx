/**
 * Component: CompletionRequestsTrackerTab
 * التبويب الأول: سجل ومتابعة طلبات الاستكمال في النطاق الجغرافي للمشرف
 * منصة ارتقاء للتقييم والتحسين المدرسي
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  FileText,
  Clock,
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  Plus,
  Eye,
  Loader2,
  Building,
  RefreshCw,
} from 'lucide-react';
import { supervisionApi } from '../../api/supervisionApi';
import { CompletionItemDetailsModal } from './CompletionItemDetailsModal';
import { ExtendDeadlineModal } from './ExtendDeadlineModal';
import { UnifiedFilterSortBar, type FilterSectionConfig } from '../../../../components/ui/UnifiedFilterSortBar';
import { StaticKpiCard } from '../../../../components/ui/StaticKpiCard';
import type {
  CompletionTrackerResponse,
  CompletionTrackerItem,
  CompletionTrackerSummary,
} from '../../api/supervisionTypes';

interface CompletionRequestsTrackerTabProps {
  scopeMode?: 'central' | 'school';
  schoolId?: number;
  onNavigateToComposer: () => void;
  onNavigateToReview: (submissionId: number, schoolId: number, targetTab?: 'standards' | 'decision', targetIndicatorId?: number) => void;
}

export const CompletionRequestsTrackerTab: React.FC<CompletionRequestsTrackerTabProps> = ({
  scopeMode = 'central',
  schoolId,
  onNavigateToComposer,
  onNavigateToReview,
}) => {
  const [data, setData] = useState<CompletionTrackerResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [selectedAttempts, setSelectedAttempts] = useState<string[]>([]);
  const [selectedSchools, setSelectedSchools] = useState<string[]>([]);
  const [selectedCycles, setSelectedCycles] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortKey, setSortKey] = useState<'issuedAt' | 'deadline' | 'itemsCount' | 'schoolName'>('issuedAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // حالة النوافذ المنبثقة
  const [selectedDetailsRequest, setSelectedDetailsRequest] = useState<CompletionTrackerItem | null>(null);
  const [selectedExtendRequest, setSelectedExtendRequest] = useState<CompletionTrackerItem | null>(null);

  const fetchData = async () => {
    if (scopeMode === 'school' && !schoolId) {
      setData({
        summary: { totalRequests: 0, openRequests: 0, resubmittedRequests: 0, overdueRequests: 0, resolvedRequests: 0 },
        requests: [],
      });
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const res = await supervisionApi.getCompletionRequestsTracker(
        scopeMode === 'school'
          ? { schoolId, includeAllCycles: true }
          : { includeAllCycles: true }
      );
      setData(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل سجل طلبات الاستكمال.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void Promise.resolve().then(() => fetchData());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeMode, schoolId]);

  const summary: CompletionTrackerSummary = data?.summary || {
    totalRequests: 0,
    openRequests: 0,
    resubmittedRequests: 0,
    overdueRequests: 0,
    resolvedRequests: 0,
  };

  const availableSchoolOptions = useMemo(() => {
    if (data?.availableSchools && data.availableSchools.length > 0) {
      return data.availableSchools.map((s) => ({ value: String(s.schoolId), label: s.schoolName }));
    }
    const map = new Map<string, string>();
    (data?.requests || []).forEach((r) => {
      if (r.schoolId) map.set(String(r.schoolId), r.schoolName);
    });
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [data]);

  const availableCycleOptions = useMemo(() => {
    if (data?.availableCycles && data.availableCycles.length > 0) {
      return data.availableCycles.map((c) => ({ value: String(c.cycleId), label: c.cycleName }));
    }
    const map = new Map<string, string>();
    (data?.requests || []).forEach((r) => {
      if (r.cycleId) map.set(String(r.cycleId), r.cycleName || `دورة ${r.cycleId}`);
    });
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [data]);

  const filteredRequests = useMemo(() => {
    if (!data?.requests) return [];

    const q = searchQuery.trim().toLowerCase();

    const filtered = data.requests.filter((req) => {
      if (selectedStatuses.length > 0) {
        const isResolved = req.status === 'Resolved' || req.status === 'Closed';
        const matchOpen = selectedStatuses.includes('open') && req.status === 'Open' && !req.isOverdue;
        const matchResub = selectedStatuses.includes('resubmitted') && req.isResubmitted;
        const matchOverdue = selectedStatuses.includes('overdue') && req.isOverdue;
        const matchResolved = selectedStatuses.includes('resolved') && isResolved;
        if (!matchOpen && !matchResub && !matchOverdue && !matchResolved) return false;
      }

      if (selectedAttempts.length > 0 && !selectedAttempts.includes(String(req.attemptNo || 1))) {
        return false;
      }

      if (scopeMode === 'central' && selectedSchools.length > 0 && !selectedSchools.includes(String(req.schoolId))) {
        return false;
      }

      if (selectedCycles.length > 0 && !selectedCycles.includes(String(req.cycleId || ''))) {
        return false;
      }

      if (q) {
        const matchesSchool = req.schoolName?.toLowerCase().includes(q);
        const matchesCode = req.schoolCode?.toLowerCase().includes(q);
        const matchesGov = req.governorate?.toLowerCase().includes(q);
        const matchesCycle = req.cycleName?.toLowerCase().includes(q);
        const matchesItem = req.items?.some((i) => i.code?.toLowerCase().includes(q) || i.title?.toLowerCase().includes(q));
        if (!matchesSchool && !matchesCode && !matchesGov && !matchesCycle && !matchesItem) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      let diff = 0;
      if (sortKey === 'schoolName') {
        diff = (a.schoolName || '').localeCompare(b.schoolName || '', 'ar');
      } else if (sortKey === 'itemsCount') {
        diff = (a.items?.length || 0) - (b.items?.length || 0);
      } else if (sortKey === 'deadline') {
        diff = new Date(a.deadline || 0).getTime() - new Date(b.deadline || 0).getTime();
      } else {
        diff = new Date(a.issuedAt || 0).getTime() - new Date(b.issuedAt || 0).getTime();
      }
      return sortDirection === 'asc' ? diff : -diff;
    });
  }, [data, selectedStatuses, selectedAttempts, selectedSchools, selectedCycles, scopeMode, searchQuery, sortKey, sortDirection]);

  const filterSections: FilterSectionConfig[] = [
    ...(scopeMode === 'central' && availableSchoolOptions.length > 0
      ? [
          {
            id: 'school',
            label: 'المدرسة',
            mode: 'multi' as const,
            searchable: true,
            selectedValues: selectedSchools,
            onChange: setSelectedSchools,
            options: availableSchoolOptions,
          },
        ]
      : []),
    ...(availableCycleOptions.length > 0
      ? [
          {
            id: 'cycle',
            label: 'الدورة التقييمية',
            mode: 'multi' as const,
            selectedValues: selectedCycles,
            onChange: setSelectedCycles,
            options: availableCycleOptions,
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
        { value: 'open', label: 'قيد الاستيفاء بالمدرسة', count: summary.openRequests },
        { value: 'resubmitted', label: 'أُعيد رفعها للمراجعة', count: summary.resubmittedRequests },
        { value: 'overdue', label: 'متأخرة عن المهلة', count: summary.overdueRequests },
        { value: 'resolved', label: 'مكتمل الاستيفاء ومغلق', count: summary.resolvedRequests ?? 0 },
      ],
    },
    {
      id: 'attempt',
      label: 'رقم المحاولة',
      mode: 'multi',
      selectedValues: selectedAttempts,
      onChange: setSelectedAttempts,
      options: [
        { value: '1', label: 'المحاولة الأولى (1)' },
        { value: '2', label: 'المحاولة الثانية (2)' },
        { value: '3', label: 'المحاولة الثالثة (3)' },
      ],
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* 1. بطاقات المؤشرات الرئيسية الساكنة (4 Static KPIs بدون نقر أو فلترة) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '16px',
        }}
      >
        <StaticKpiCard
          title="إجمالي طلبات الاستكمال"
          value={summary.totalRequests}
          subtitle={scopeMode === 'central' ? 'لكافة المدارس في النطاق الجغرافي' : 'كافة الطلبات عبر الدورات لهذه المدرسة'}
          icon={<FileText size={18} />}
          accentColor="var(--brand-primary)"
          borderAccentRight
        />

        <StaticKpiCard
          title="قيد الاستيفاء بالمدرسة"
          value={summary.openRequests}
          valueColor="#B45309"
          subtitle="تنتظر استكمال الشواهد من إدارة المدرسة"
          icon={<Clock size={18} />}
          accentColor="#D97706"
          iconBgColor="#FEF3C7"
          iconColor="#D97706"
          borderAccentRight
        />

        <StaticKpiCard
          title="أُعيد رفعها للمراجعة"
          value={summary.resubmittedRequests}
          valueColor="var(--brand-primary)"
          subtitle="مخرجات محدّثة جاهزة للفحص والإغلاق"
          icon={<RotateCcw size={18} />}
          accentColor="#059669"
          iconBgColor="#ECFDF5"
          iconColor="#059669"
          borderAccentRight
        />

        <StaticKpiCard
          title="متأخرة عن المهلة"
          value={summary.overdueRequests}
          valueColor="#DC2626"
          subtitle="تجاوزت التاريخ النهائي المحدد للمهلة"
          icon={<AlertTriangle size={18} />}
          accentColor="#DC2626"
          iconBgColor="#FEE2E2"
          iconColor="#DC2626"
          borderAccentRight
        />
      </div>

      {/* 2. شريط الأدوات والبحث والفلترة والفرز الموحد */}
      <UnifiedFilterSortBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={scopeMode === 'central' ? 'بحث بالمدرسة أو الدورة أو الكود أو المؤشر...' : 'بحث بالدورة أو المؤشر...'}
        totalResultsCount={filteredRequests.length}
        onResetAll={() => {
          setSelectedStatuses([]);
          setSelectedAttempts([]);
          setSelectedSchools([]);
          setSelectedCycles([]);
          setSearchQuery('');
          setSortKey('issuedAt');
          setSortDirection('desc');
        }}
        filterSections={filterSections}
        sortKey={sortKey}
        sortDirection={sortDirection}
        onSortChange={(key, dir) => {
          setSortKey(key as 'issuedAt' | 'deadline' | 'itemsCount' | 'schoolName');
          setSortDirection(dir);
        }}
        sortOptions={[
          { key: 'issuedAt', label: 'تاريخ الإصدار', defaultDirection: 'desc' },
          { key: 'deadline', label: 'المهلة المتبقية', defaultDirection: 'asc' },
          { key: 'itemsCount', label: 'عدد البنود', defaultDirection: 'desc' },
          { key: 'schoolName', label: 'اسم المدرسة', defaultDirection: 'asc' },
        ]}
        extraActions={
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={fetchData}
              title="تحديث البيانات"
              style={{
                padding: '7px 10px',
                backgroundColor: '#F8FAFC',
                border: '1px solid #E2E8F0',
                borderRadius: '10px',
                color: '#64748B',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
            </button>

            <button
              type="button"
              onClick={onNavigateToComposer}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                backgroundColor: 'var(--brand-primary)',
                color: '#FFFFFF',
                borderRadius: '10px',
                border: 'none',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
                boxShadow: 'var(--brand-glow)',
              }}
            >
              <Plus size={15} />
              <span>إصدار طلب استكمال</span>
            </button>
          </div>
        }
      />

      {/* تنبيه حالة تجاوز المهلة الحوكمي */}
      {summary.overdueRequests > 0 && (
        <div
          style={{
            marginBottom: '16px',
            padding: '12px 18px',
            backgroundColor: '#FEF2F2',
            borderRadius: '10px',
            border: '1px solid #FECACA',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '12.5px',
            color: '#991B1B',
            lineHeight: 1.5,
          }}
        >
          <AlertTriangle size={18} color="#DC2626" style={{ flexShrink: 0 }} />
          <span>
            <strong>تنويه للمشرف الوزاري حول الطلبات المتأخرة:</strong> لا تزال المدرسة قادرة على رفع الاستكمال ما دامت الدورة التقييمية نشطة، ويمكن للمشرف إما تمديد المهلة مع توثيق المبرر النظامي أو إغلاق المراجعة الإشرافية من شاشة المراجعة.
          </span>
        </div>
      )}

      {/* 3. جدول البيانات التفاعلي */}
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '12px',
          border: '1px solid #E2E8F0',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
          overflow: 'hidden',
        }}
      >
        {isLoading && (
          <div style={{ padding: '60px', textAlign: 'center', color: '#64748B' }}>
            <Loader2 size={32} className="animate-spin" style={{ margin: '0 auto 12px', color: '#D97706' }} />
            <p style={{ fontSize: '13px', fontWeight: 600 }}>جاري استرجاع سجل طلبات الاستكمال والمتابعة...</p>
          </div>
        )}

        {error && (
          <div style={{ padding: '24px', backgroundColor: '#FEF2F2', color: '#991B1B' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700 }}>
              <AlertTriangle size={18} />
              <span>{error}</span>
            </div>
          </div>
        )}

        {!isLoading && !error && filteredRequests.length === 0 && (
          <div style={{ padding: '60px 24px', textAlign: 'center', color: '#64748B' }}>
            <FileText size={44} style={{ margin: '0 auto 12px', color: '#CBD5E1' }} />
            <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#334155', margin: '0 0 6px 0' }}>
              لا توجد طلبات استكمال مطابقة
            </h3>
            <p style={{ fontSize: '12px', color: '#94A3B8', margin: '0 0 16px 0' }}>
              لم يتم رصد أي طلبات استكمال وفق محددات البحث المختارة
            </p>
            <button
              type="button"
              onClick={onNavigateToComposer}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 18px',
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--brand-primary)',
                border: '1px solid var(--brand-border)',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Plus size={15} />
              <span>صياغة طلب استكمال جديد لمدرسة</span>
            </button>
          </div>
        )}

        {!isLoading && !error && filteredRequests.length > 0 && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'right', fontSize: '13px' }}>
              <thead>
                <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                  <th style={{ padding: '12px 18px', fontWeight: 700, color: '#475569' }}>المدرسة والنطاق</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700, color: '#475569', width: '95px' }}>المحاولة</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700, color: '#475569', width: '100px' }}>البنود</th>
                  <th style={{ padding: '12px 16px', fontWeight: 700, color: '#475569' }}>تاريخ الإصدار</th>
                  <th style={{ padding: '12px 16px', fontWeight: 700, color: '#475569' }}>تاريخ المهلة</th>
                  <th style={{ padding: '12px 16px', fontWeight: 700, color: '#475569', width: '140px' }}>الحالة</th>
                  <th style={{ padding: '12px 18px', fontWeight: 700, color: '#475569', width: '160px', textAlign: 'center' }}>
                    الإجراءات
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredRequests.map((req, idx) => (
                  <tr
                    key={req.requestId}
                    style={{
                      borderBottom: idx < filteredRequests.length - 1 ? '1px solid #F1F5F9' : 'none',
                      backgroundColor: req.isOverdue
                        ? '#FFF5F5'
                        : req.isResubmitted
                        ? 'var(--brand-soft)'
                        : idx % 2 === 0
                        ? '#FFFFFF'
                        : '#FAFAFA',
                      transition: 'background-color 0.1s ease',
                    }}
                  >
                    {/* المدرسة والنطاق */}
                    <td style={{ padding: '12px 18px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Building size={16} color="#64748B" />
                        <div>
                          <div style={{ fontWeight: 800, color: '#0F172A' }}>
                            {req.schoolName}
                          </div>
                          <div style={{ fontSize: '11px', color: '#64748B' }}>
                            {req.schoolCode} • {req.governorate} — {req.directorate}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* المحاولة */}
                    <td style={{ padding: '12px 14px' }}>
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: '8px',
                          backgroundColor: '#F1F5F9',
                          color: '#334155',
                          display: 'inline-block',
                        }}
                      >
                        المحاولة {req.attemptNo}
                      </span>
                    </td>

                    {/* البنود */}
                    <td style={{ padding: '12px 14px' }}>
                      <button
                        type="button"
                        onClick={() => setSelectedDetailsRequest(req)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '11px',
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: '8px',
                          backgroundColor: 'var(--brand-soft)',
                          color: 'var(--brand-primary)',
                          border: '1px solid var(--brand-soft-hover)',
                          cursor: 'pointer',
                        }}
                      >
                        <Eye size={12} />
                        <span>{req.itemsCount} مؤشرات</span>
                      </button>
                    </td>

                    {/* تاريخ الإصدار */}
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ fontSize: '12px', fontWeight: 600, color: '#334155' }}>
                        {req.issuedAt ? new Date(req.issuedAt).toLocaleDateString('ar-YE') : '—'}
                      </div>
                      <div style={{ fontSize: '11px', color: '#94A3B8' }}>
                        بواسطة: {req.issuedByName || 'المشرف'}
                      </div>
                    </td>

                    {/* المهلة والمتبقي */}
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span
                          style={{
                            fontSize: '12px',
                            fontWeight: 800,
                            color: req.isOverdue ? '#DC2626' : '#92400E',
                          }}
                        >
                          {req.deadline || '—'}
                        </span>
                        {req.extensionsCount > 0 && (
                          <span
                            title={`تم تمديد المهلة ${req.extensionsCount} مرات`}
                            style={{
                              fontSize: '10px',
                              fontWeight: 700,
                              backgroundColor: '#FEF3C7',
                              color: '#B45309',
                              padding: '1px 5px',
                              borderRadius: '4px',
                            }}
                          >
                            +ت{req.extensionsCount}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '11px', marginTop: '2px' }}>
                        {req.isOverdue ? (
                          <span style={{ color: '#DC2626', fontWeight: 700 }}>
                            متأخر عن المهلة
                          </span>
                        ) : req.status === 'Open' ? (
                          <span style={{ color: 'var(--brand-primary)', fontWeight: 600 }}>
                            متبقي {req.daysRemaining} يوم
                          </span>
                        ) : (
                          <span style={{ color: '#94A3B8' }}>—</span>
                        )}
                      </div>
                    </td>

                    {/* الحالة النظامية */}
                    <td style={{ padding: '12px 16px' }}>
                      <span
                        title={
                          req.isOverdue
                            ? 'تنويه: لا تزال المدرسة قادرة على رفع الاستكمال ما دامت الدورة التقييمية نشطة، ويمكن للمشرف إما تمديد المهلة أو إغلاق المراجعة الإشرافية من شاشة المراجعة.'
                            : undefined
                        }
                        style={{
                          fontSize: '11px',
                          fontWeight: 800,
                          padding: '4px 10px',
                          borderRadius: '8px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          backgroundColor: req.isOverdue
                            ? '#FEE2E2'
                            : req.isResubmitted
                            ? 'var(--brand-soft)'
                            : req.status === 'Open'
                            ? '#FEF3C7'
                            : 'var(--brand-soft)',
                          color: req.isOverdue
                            ? '#DC2626'
                            : req.isResubmitted
                            ? 'var(--brand-primary)'
                            : req.status === 'Open'
                            ? '#B45309'
                            : 'var(--brand-primary)',
                        }}
                      >
                        {req.isOverdue ? (
                          <AlertTriangle size={12} />
                        ) : req.isResubmitted ? (
                          <RotateCcw size={12} />
                        ) : req.status === 'Open' ? (
                          <Clock size={12} />
                        ) : (
                          <CheckCircle2 size={12} />
                        )}
                        <span>{req.statusDisplay}</span>
                      </span>

                      {req.isOverdue && (
                        <span
                          title="تنويه: لا تزال المدرسة قادرة على رفع الاستكمال ما دامت الدورة التقييمية نشطة، ويمكن للمشرف إما تمديد المهلة أو إغلاق المراجعة الإشرافية من شاشة المراجعة."
                          style={{
                            display: 'block',
                            fontSize: '10px',
                            color: '#991B1B',
                            marginTop: '3px',
                            fontWeight: 600,
                          }}
                        >
                          متاح التمديد أو الإغلاق
                        </span>
                      )}
                    </td>

                    {/* الإجراءات */}
                    <td style={{ padding: '12px 18px', textAlign: 'center' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        {/* زر تفاصيل البنود */}
                        <button
                          type="button"
                          onClick={() => setSelectedDetailsRequest(req)}
                          title="عرض تفاصيل الطلب وبنوده"
                          style={{
                            padding: '6px 10px',
                            backgroundColor: '#FFFFFF',
                            border: '1px solid #CBD5E1',
                            borderRadius: '8px',
                            color: '#475569',
                            fontSize: '11px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <Eye size={13} />
                          <span>التفاصيل</span>
                        </button>

                        {/* زر تمديد المهلة (فقط إذا كان مفتوحاً) */}
                        {req.status === 'Open' && (
                          <button
                            type="button"
                            onClick={() => setSelectedExtendRequest(req)}
                            title="تمديد المهلة للمدرسة مع توثيق المبرر"
                            style={{
                              padding: '6px 10px',
                              backgroundColor: '#FFFBEB',
                              border: '1px solid #FDE68A',
                              borderRadius: '8px',
                              color: '#B45309',
                              fontSize: '11px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                          >
                            <Clock size={13} />
                            <span>تمديد</span>
                          </button>
                        )}

                        {/* أزرار المراجعة والإغلاق إذا أُعيد الرفع */}
                        {req.isResubmitted && (
                          <>
                            <button
                              type="button"
                              onClick={() => onNavigateToReview(req.submissionId, req.schoolId, 'standards')}
                              title="مراجعة المؤشرات والشواهد المحدثة"
                              style={{
                                padding: '6px 10px',
                                backgroundColor: '#FFFFFF',
                                border: '1px solid var(--brand-border)',
                                borderRadius: '8px',
                                color: 'var(--brand-primary)',
                                fontSize: '11px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                              }}
                            >
                              <RotateCcw size={13} />
                              <span>مراجعة</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onNavigateToReview(req.submissionId, req.schoolId, 'decision')}
                              title="الانتقال لتبويب القرار وإغلاق طلب الاستكمال وإنهاء المراجعة (مكتمل)"
                              style={{
                                padding: '6px 10px',
                                backgroundColor: 'var(--brand-primary)',
                                border: 'none',
                                borderRadius: '8px',
                                color: '#FFFFFF',
                                fontSize: '11px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                              }}
                            >
                              <CheckCircle2 size={13} />
                              <span>فحص وإغلاق (مكتمل)</span>
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* النوافذ المنبثقة */}
      <CompletionItemDetailsModal
        request={selectedDetailsRequest}
        onClose={() => setSelectedDetailsRequest(null)}
        onReviewUpdatedSubmission={(subId, schId) => onNavigateToReview(subId, schId, 'standards')}
        onNavigateToIndicator={(subId, schId, indicatorId) => onNavigateToReview(subId, schId, 'standards', indicatorId)}
      />

      <ExtendDeadlineModal
        request={selectedExtendRequest}
        onClose={() => setSelectedExtendRequest(null)}
        onSuccess={() => {
          fetchData();
        }}
      />
    </div>
  );
};
