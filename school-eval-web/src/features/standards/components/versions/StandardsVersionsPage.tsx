/**
 * Screen 1: Standards Versions Registry
 * إدارة إصدارات وثيقة معايير التقييم والاعتماد المدرسي
 * متوافقة مع كافة بنود UI_STANDARDS.md وتصميم Figma المعتمد
 */

import React, { useState, useMemo } from 'react';
import {
  FilePlus,
  ShieldCheck,
  GitFork,
  Scale,
  Calendar,
  Layers,
  Building2,
  Lock,
  Clock,
  ArrowRight,
  History,
  Copy,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Trash2,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import type { StandardVersionSummary, CreateDraftPayload } from '../../api/standardsTypes';
import { extractApiErrorMessage } from '../../../../api/apiTypes';
import { standardsApi } from '../../api/standardsApi';
import { UnifiedCycleLifecycleTracker } from '../../../../components/ui/UnifiedCycleLifecycleTracker';
import { CreateDraftModal } from './CreateDraftModal';
import { VersionRuleCallout } from './VersionRuleCallout';
import { EmptyStandardsState } from '../common/EmptyStandardsState';
import { UnifiedFilterSortBar } from '../../../../components/ui/UnifiedFilterSortBar';

interface StandardsVersionsPageProps {
  versions: StandardVersionSummary[];
  activeVersion: StandardVersionSummary | null;
  isLoading: boolean;
  error: string | null;
  onRefresh: () => void;
  onCreateDraft: (payload: CreateDraftPayload) => Promise<unknown>;
  onDuplicateVersion?: (sourceId: number, newNo: string) => Promise<unknown>;
  onDeleteVersion?: (versionId: number) => Promise<unknown>;
  onNavigateToTree: (versionId?: number) => void;
  onNavigateToWeights: (versionId?: number) => void;
  onNavigateToLock: (versionId?: number) => void;
}

type VersionSortKey =
  | 'versionNo'
  | 'issueDate'
  | 'status'
  | 'standardsCount'
  | 'activeSchoolsCount';
type SortDirection = 'asc' | 'desc';

export const StandardsVersionsPage: React.FC<StandardsVersionsPageProps> = ({
  versions,
  activeVersion,
  isLoading,
  error,
  onRefresh,
  onCreateDraft,
  onDeleteVersion,
  onNavigateToTree,
  onNavigateToWeights,
  onNavigateToLock,
}) => {
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [cloneSourceId, setCloneSourceId] = useState<number | undefined>(undefined);
  const [deleteTargetVersion, setDeleteTargetVersion] = useState<StandardVersionSummary | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [selectedSchoolLink, setSelectedSchoolLink] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState<VersionSortKey>('versionNo');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  const handleConfirmDelete = async () => {
    if (!deleteTargetVersion) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      if (onDeleteVersion) {
        await onDeleteVersion(deleteTargetVersion.versionId);
      } else {
        await standardsApi.deleteVersion(deleteTargetVersion.versionId);
        onRefresh();
      }
      setDeleteTargetVersion(null);
    } catch (err: unknown) {
      setDeleteError(extractApiErrorMessage(err, 'حدث خطأ أثناء حذف مسودة الإصدار.'));
    } finally {
      setIsDeleting(false);
    }
  };

  const draftVersionsCount = versions.filter((v) => v.status === 'Draft' || v.status === 'draft').length;

  const statusCounts = useMemo(() => {
    return {
      all: versions.length,
      active: versions.filter((v) => v.status?.toLowerCase() === 'active').length,
      approved: versions.filter((v) => v.status?.toLowerCase() === 'approved').length,
      draft: versions.filter((v) => v.status?.toLowerCase() === 'draft').length,
      archived: versions.filter((v) => v.status?.toLowerCase() === 'archived').length,
    };
  }, [versions]);

  const handleSort = (key: VersionSortKey) => {
    if (sortKey === key) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDirection(key === 'versionNo' || key === 'issueDate' ? 'desc' : 'asc');
    }
  };

  const renderSortIndicator = (key: VersionSortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown size={13} style={{ opacity: 0.35, flexShrink: 0 }} />;
    }
    return sortDirection === 'asc' ? (
      <ArrowUp size={13} style={{ color: '#D97706', flexShrink: 0 }} />
    ) : (
      <ArrowDown size={13} style={{ color: '#D97706', flexShrink: 0 }} />
    );
  };

  const filteredAndSortedVersions = useMemo(() => {
    const list = versions.filter((v) => {
      // Status filter (Multi-select)
      if (selectedStatuses.length > 0 && !selectedStatuses.includes((v.status || '').toLowerCase())) {
        return false;
      }
      // Active schools linkage filter
      if (selectedSchoolLink.length > 0) {
        const hasSchools = (v.activeSchoolsCount ?? 0) > 0;
        const matchLinked = selectedSchoolLink.includes('linked') && hasSchools;
        const matchUnlinked = selectedSchoolLink.includes('unlinked') && !hasSchools;
        if (!matchLinked && !matchUnlinked) return false;
      }
      // Search filter
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const matchNo = String(v.versionNo || '').toLowerCase().includes(q);
        const matchOrg = String(v.sourceOrganization || '').toLowerCase().includes(q);
        const matchNum = String(v.sourceNumber || '').toLowerCase().includes(q);
        const matchDesc = String(v.sourceDescription || '').toLowerCase().includes(q);
        if (!matchNo && !matchOrg && !matchNum && !matchDesc) {
          return false;
        }
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sortKey === 'versionNo') {
        const comp = String(a.versionNo || '').localeCompare(String(b.versionNo || ''), undefined, { numeric: true });
        return sortDirection === 'asc' ? comp : -comp;
      }

      let valA: string | number;
      let valB: string | number;

      switch (sortKey) {
        case 'issueDate':
          valA = a.issueDate || '';
          valB = b.issueDate || '';
          break;
        case 'status':
          valA = a.status;
          valB = b.status;
          break;
        case 'standardsCount':
          valA = a.standardsCount ?? 7;
          valB = b.standardsCount ?? 7;
          break;
        case 'activeSchoolsCount':
          valA = a.activeSchoolsCount ?? 0;
          valB = b.activeSchoolsCount ?? 0;
          break;
        default:
          return 0;
      }

      if (typeof valA === 'number' && typeof valB === 'number') {
        return sortDirection === 'asc' ? valA - valB : valB - valA;
      }
      const strA = String(valA || '');
      const strB = String(valB || '');
      return sortDirection === 'asc'
        ? strA.localeCompare(strB, 'ar')
        : strB.localeCompare(strA, 'ar');
    });
  }, [versions, selectedStatuses, selectedSchoolLink, searchTerm, sortKey, sortDirection]);

  if (isLoading && versions.length === 0) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '96px 0' }}>
        <EmptyStandardsState
          title="جاري استرجاع سجل الإصدارات..."
          description="يتم الاتصال بقاعدة البيانات لجلب وثائق المعايير المعتمدة والمسودات."
        />
      </div>
    );
  }

  if (error && versions.length === 0) {
    return (
      <div style={{ padding: '32px', width: '100%', boxSizing: 'border-box' }}>
        <EmptyStandardsState
          title="تعذر تحميل سجل الإصدارات"
          description={error}
          isError={true}
          actionText="إعادة المحاولة"
          onAction={onRefresh}
        />
      </div>
    );
  }

  const getStatusBadge = (status: string) => {
    const s = status.toLowerCase();
    if (s === 'active') {
      return (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 12px',
            borderRadius: '9999px',
            fontSize: '11px',
            fontWeight: 700,
            backgroundColor: 'var(--brand-soft)',
            color: 'var(--brand-primary-hover)',
            border: '1px solid var(--brand-border)',
          }}
        >
          <span
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: 'var(--brand-primary)',
            }}
          />
          مُقرّ ونافذ للدورة الحالية
        </span>
      );
    }
    if (s === 'approved') {
      return (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 12px',
            borderRadius: '9999px',
            fontSize: '11px',
            fontWeight: 700,
            backgroundColor: 'var(--brand-soft)',
            color: 'var(--brand-primary-hover)',
            border: '1px solid var(--brand-border)',
          }}
        >
          <ShieldCheck size={12} color="var(--brand-primary)" />
          مُقرّ ومجدول للدورة القادمة
        </span>
      );
    }
    if (s === 'draft') {
      return (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 12px',
            borderRadius: '9999px',
            fontSize: '11px',
            fontWeight: 700,
            backgroundColor: '#FFFBEB',
            color: '#B45309',
            border: '1px solid #FDE68A',
          }}
        >
          <Clock size={12} color="#D97706" />
          مسودة قيد التحكيم والتطوير
        </span>
      );
    }
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '4px 12px',
          borderRadius: '9999px',
          fontSize: '11px',
          fontWeight: 600,
          backgroundColor: '#F1F5F9',
          color: '#475569',
          border: '1px solid #CBD5E1',
        }}
      >
        <Lock size={12} color="#64748B" />
        إصدار مؤرشف
      </span>
    );
  };

  return (
    <div style={{ width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '28px' }}>
      {/* 1. Top Header */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingBottom: '16px',
          borderBottom: '1px solid #E2E8F0',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: '#B45309',
                backgroundColor: '#FFFBEB',
                padding: '2px 10px',
                borderRadius: '9999px',
                border: '1px solid #FDE68A',
              }}
            >
              أمانة المعايير والمؤشرات الوطنية
            </span>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '11px',
                color: 'var(--brand-primary-hover)',
                fontWeight: 700,
                backgroundColor: 'var(--brand-soft)',
                padding: '2px 10px',
                borderRadius: '9999px',
                border: '1px solid var(--brand-border)',
              }}
            >
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: 'var(--brand-primary)' }} />
              إصدار رسمي مُقرّ ونافذ
            </div>
          </div>
          <h1 style={{ fontSize: '24px', fontWeight: 900, color: '#0F172A', letterSpacing: '-0.02em', margin: 0 }}>
            إدارة إصدارات وثيقة معايير التقييم وضمان الجودة
          </h1>
          <p style={{ fontSize: '13px', color: '#64748B', marginTop: '4px', margin: 0 }}>
            السجل المركزي المُقرّ لإصدارات الإطار الوطني المرجعي للتقويم المدرسي وضمان الجودة
          </p>
        </div>

        {/* Primary Action Button */}
        <div>
          <button
            type="button"
            onClick={() => setIsCreateModalOpen(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '11px 22px',
              fontSize: '13px',
              fontWeight: 700,
              color: '#FFFFFF',
              background: 'var(--brand-gradient)',
              borderRadius: '12px',
              boxShadow: 'var(--brand-glow)',
              cursor: 'pointer',
              border: 'none',
              transition: 'all 0.15s ease',
            }}
          >
            <FilePlus size={16} />
            <span>+ إنشاء مسودة إصدار جديد</span>
          </button>
        </div>
      </div>

      {/* 1.5 رحلة دورة الجودة الوطنية — موقع إدارة المعايير (المحطة 1) */}
      <UnifiedCycleLifecycleTracker
        mode="compact"
        portalRole="standards"
        title="موقع وثيقة المعايير في دورة الجودة الوطنية"
        steps={[
          { id: 1, label: 'إقرار المعايير', status: activeVersion ? 'completed' : 'current', date: activeVersion ? `${activeVersion.versionNo} مُقرّة` : 'قيد الإعداد' },
          { id: 2, label: 'تهيئة المدارس', status: 'completed', date: `${activeVersion?.uniqueSchoolsCount ?? 0} مدرسة` },
          { id: 3, label: 'إطلاق الدورة', status: (activeVersion?.evaluationCyclesCount ?? 0) > 0 ? 'completed' : 'pending', date: `${activeVersion?.evaluationCyclesCount ?? 0} دورة` },
          { id: 4, label: 'التقييم والشواهد (109)', status: 'pending', date: 'بوابة المقيّم' },
          { id: 5, label: 'الفجوات والتحسين', status: 'pending', date: 'بوابة المقيّم' },
          { id: 6, label: 'الرفع للوزارة', status: 'pending', date: 'المدير اختياري' },
          { id: 7, label: 'التدقيق والاستكمال', status: 'pending', date: 'بوابة الإشراف' },
          { id: 8, label: 'إتمام المراجعة والتقارير الختامية', status: 'pending', date: 'ختامي' },
        ]}
      />

      {/* 2. Three KPI Stat Cards Grid */}
      <div className="std-kpi-grid">
        {/* Card 1: Active Standard Version */}
        <div className="std-kpi-card">
          <div className="std-kpi-card-stripe" style={{ backgroundColor: 'var(--brand-primary)' }} />
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <div>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', display: 'block', marginBottom: '4px' }}>
                الإصدار المُقرّ الحاكم للدورات الحالية
              </span>
              <h3 style={{ fontSize: '20px', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                {activeVersion?.versionNo ? `الإصدار الوطني (${activeVersion.versionNo})` : 'الإصدار الوطني (2026.1)'}
              </h3>
              <p style={{ fontSize: '12px', color: 'var(--brand-primary-hover)', fontWeight: 600, marginTop: '6px', display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}>
                <ShieldCheck size={14} color="var(--brand-primary)" />
                <span>
                  مقفل برقم إقرار رسمي • مرتبط بـ {activeVersion?.uniqueSchoolsCount ?? activeVersion?.activeSchoolsCount ?? 0} مدرسة ({activeVersion?.evaluationCyclesCount ?? 0} دورة تقويم)
                </span>
              </p>
            </div>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--brand-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <ShieldCheck size={24} />
            </div>
          </div>
        </div>

        {/* Card 2: Tree Hierarchy Components */}
        <div className="std-kpi-card">
          <div className="std-kpi-card-stripe" style={{ backgroundColor: '#F59E0B' }} />
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <div>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', display: 'block', marginBottom: '4px' }}>
                مكونات الشجرة الهرمية النشطة
              </span>
              <h3 style={{ fontSize: '20px', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                7 معايير • {activeVersion?.indicatorsCount || 109} مؤشراً
              </h3>
              <p style={{ fontSize: '12px', color: '#B45309', fontWeight: 600, marginTop: '6px', display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}>
                <Layers size={14} color="#D97706" />
                <span>تتفرع إلى 56 عنصر تقييم بأدوات تحقق ملزمة</span>
              </p>
            </div>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                backgroundColor: '#FFFBEB',
                color: '#D97706',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Layers size={24} />
            </div>
          </div>
        </div>

        {/* Card 3: Drafts under review */}
        <div
          className="std-kpi-card"
          onClick={() =>
            setSelectedStatuses((prev) =>
              prev.length === 1 && prev[0] === 'draft' ? [] : ['draft']
            )
          }
          style={{
            cursor: 'pointer',
            border:
              selectedStatuses.length === 1 && selectedStatuses[0] === 'draft'
                ? '2px solid var(--brand-primary)'
                : undefined,
          }}
        >
          <div className="std-kpi-card-stripe" style={{ backgroundColor: 'var(--brand-primary)' }} />
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <div>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', display: 'block', marginBottom: '4px' }}>
                مسودات قيد المراجعة والتطوير
              </span>
              <h3 style={{ fontSize: '20px', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                {draftVersionsCount > 0 ? `${draftVersionsCount} مسودة نشطة` : 'لا توجد مسودات حالياً'}
              </h3>
              <p style={{ fontSize: '12px', color: 'var(--brand-primary)', fontWeight: 600, marginTop: '6px', display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}>
                <Clock size={14} color="var(--brand-primary)" />
                <span>انقر لتصفية المسودات</span>
              </p>
            </div>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--brand-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <GitFork size={24} />
            </div>
          </div>
        </div>
      </div>

      {/* 3. Versions Data Table Card */}
      <div className="std-table-card">
        {/* Unified Search, Filter & Sort Controls */}
        <div style={{ padding: '14px 18px', borderBottom: '1px solid #E2E8F0', backgroundColor: '#FDFBF7' }}>
          <UnifiedFilterSortBar
            compact
            searchValue={searchTerm}
            onSearchChange={setSearchTerm}
            searchPlaceholder="بحث برقم الإصدار، الجهة المصدرة، أو الوصف..."
            totalResultsCount={filteredAndSortedVersions.length}
            onResetAll={() => {
              setSearchTerm('');
              setSelectedStatuses([]);
              setSelectedSchoolLink([]);
              setSortKey('versionNo');
              setSortDirection('desc');
            }}
            filterSections={[
              {
                id: 'status',
                label: 'حالة الإصدار',
                mode: 'multi',
                selectedValues: selectedStatuses,
                onChange: setSelectedStatuses,
                options: [
                  { value: 'active', label: 'النافذ للدورة الجارية', count: statusCounts.active },
                  { value: 'approved', label: 'المُقرّ للدورة القادمة', count: statusCounts.approved },
                  { value: 'draft', label: 'المسودات قيد التطوير', count: statusCounts.draft },
                  { value: 'archived', label: 'الأرشيف', count: statusCounts.archived },
                ],
              },
              {
                id: 'schoolLink',
                label: 'الارتباط بمدارس',
                mode: 'multi',
                selectedValues: selectedSchoolLink,
                onChange: setSelectedSchoolLink,
                options: [
                  { value: 'linked', label: 'مرتبط بمدارس حالياً' },
                  { value: 'unlinked', label: 'غير مرتبط بمدارس' },
                ],
              },
            ]}
            sortKey={sortKey}
            sortDirection={sortDirection}
            onSortChange={(key, dir) => {
              setSortKey(key as VersionSortKey);
              setSortDirection(dir);
            }}
            sortOptions={[
              { key: 'versionNo', label: 'رقم الإصدار', defaultDirection: 'desc' },
              { key: 'issueDate', label: 'تاريخ الإصدار', defaultDirection: 'desc' },
              { key: 'status', label: 'الحالة', defaultDirection: 'asc' },
              { key: 'standardsCount', label: 'عدد المعايير', defaultDirection: 'desc' },
              { key: 'activeSchoolsCount', label: 'المدارس المرتبطة', defaultDirection: 'desc' },
            ]}
          />
        </div>

        {/* Table Scroll Containment Wrapper (§4 UI_STANDARDS) */}
        <div className="std-table-wrapper">
          <table className="std-data-table">
            <thead>
              <tr>
                <th
                  onClick={() => handleSort('versionNo')}
                  style={{
                    width: '28%',
                    cursor: 'pointer',
                    userSelect: 'none',
                    backgroundColor: sortKey === 'versionNo' ? '#FEF3C7' : undefined,
                    color: sortKey === 'versionNo' ? '#92400E' : undefined,
                  }}
                  title="انقر للفرز بحسب كود وعنوان الإصدار"
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>عنوان وكود الإصدار</span>
                    {renderSortIndicator('versionNo')}
                  </div>
                </th>

                <th
                  onClick={() => handleSort('issueDate')}
                  style={{
                    width: '16%',
                    cursor: 'pointer',
                    userSelect: 'none',
                    backgroundColor: sortKey === 'issueDate' ? '#FEF3C7' : undefined,
                    color: sortKey === 'issueDate' ? '#92400E' : undefined,
                  }}
                  title="انقر للفرز بحسب تاريخ القفل والإقرار"
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>تاريخ القفل والإقرار</span>
                    {renderSortIndicator('issueDate')}
                  </div>
                </th>

                <th
                  onClick={() => handleSort('status')}
                  style={{
                    width: '16%',
                    cursor: 'pointer',
                    userSelect: 'none',
                    backgroundColor: sortKey === 'status' ? '#FEF3C7' : undefined,
                    color: sortKey === 'status' ? '#92400E' : undefined,
                  }}
                  title="انقر للفرز بحسب حالة الإصدار"
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>حالة الإصدار</span>
                    {renderSortIndicator('status')}
                  </div>
                </th>

                <th
                  onClick={() => handleSort('standardsCount')}
                  style={{
                    width: '18%',
                    cursor: 'pointer',
                    userSelect: 'none',
                    backgroundColor: sortKey === 'standardsCount' ? '#FEF3C7' : undefined,
                    color: sortKey === 'standardsCount' ? '#92400E' : undefined,
                  }}
                  title="انقر للفرز بحسب عدد المعايير والمؤشرات"
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>الهيكل التنظيمي</span>
                    {renderSortIndicator('standardsCount')}
                  </div>
                </th>

                <th
                  onClick={() => handleSort('activeSchoolsCount')}
                  style={{
                    width: '12%',
                    cursor: 'pointer',
                    userSelect: 'none',
                    backgroundColor: sortKey === 'activeSchoolsCount' ? '#FEF3C7' : undefined,
                    color: sortKey === 'activeSchoolsCount' ? '#92400E' : undefined,
                  }}
                  title="انقر للفرز بحسب عدد المدارس والدورات المرتبطة"
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>الدورات المرتبطة</span>
                    {renderSortIndicator('activeSchoolsCount')}
                  </div>
                </th>

                <th style={{ width: '10%', textAlign: 'center' }}>الإجراءات</th>
              </tr>
            </thead>

            <tbody>
              {filteredAndSortedVersions.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '48px', textAlign: 'center' }}>
                    <EmptyStandardsState
                      title="لا توجد إصدارات مطابقة للتصفية"
                      description="لم يتم العثور على وثائق معايير تطابق معيار التصفية المحدد."
                      onAction={() => {
                        setSearchTerm('');
                        setSelectedStatuses([]);
                        setSelectedSchoolLink([]);
                      }}
                      actionText="إلغاء الفلاتر"
                    />
                  </td>
                </tr>
              ) : (
                filteredAndSortedVersions.map((v) => {
                  const isCurrentActive = v.status === 'Active' || v.status === 'active';
                  const isDraft = v.status === 'Draft' || v.status === 'draft';

                  return (
                    <tr key={v.versionId}>
                      {/* كود واسم الإصدار */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <div
                            style={{
                              width: '38px',
                              height: '38px',
                              borderRadius: '10px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontFamily: 'monospace',
                              fontSize: '11px',
                              fontWeight: 800,
                              flexShrink: 0,
                              backgroundColor: isCurrentActive ? 'var(--brand-soft)' : isDraft ? '#FFFBEB' : '#F1F5F9',
                              color: isCurrentActive ? 'var(--brand-primary-hover)' : isDraft ? '#B45309' : '#475569',
                              border: isCurrentActive ? '1px solid var(--brand-border)' : isDraft ? '1px solid #FDE68A' : '1px solid #CBD5E1',
                            }}
                          >
                            {String(v.versionNo).slice(0, 4)}
                          </div>
                          <div>
                            <span style={{ fontWeight: 800, color: '#0F172A', display: 'block', fontSize: '13px' }}>
                              وثيقة المعايير الوطنية ({v.versionNo})
                            </span>
                            <span style={{ fontSize: '11px', color: '#64748B' }}>
                              {v.sourceNumber || v.sourceOrganization || 'الإدارة العامة لتقويم الجودة المدرسية'}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* تاريخ القفل */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569', fontSize: '12px' }}>
                          <Calendar size={14} color="#94A3B8" />
                          <span>{v.issueDate ? String(v.issueDate).slice(0, 10) : '2026-01-01'}</span>
                        </div>
                      </td>

                      {/* الحالة */}
                      <td>{getStatusBadge(v.status)}</td>

                      {/* الهيكل التنظيمي */}
                      <td>
                        <div>
                          <span style={{ fontWeight: 700, color: '#1E293B', display: 'block', fontSize: '12px' }}>
                            {v.standardsCount || 7} معايير رئيسية
                          </span>
                          <span style={{ fontSize: '11px', color: '#64748B' }}>
                            {v.indicatorsCount || 109} مؤشراً • وزن {v.totalWeight || 100}%
                          </span>
                        </div>
                      </td>

                      {/* الدورات المرتبطة */}
                      <td>
                        {(v.evaluationCyclesCount && v.evaluationCyclesCount > 0) || (v.uniqueSchoolsCount && v.uniqueSchoolsCount > 0) || isCurrentActive ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', color: 'var(--brand-primary-hover)', fontWeight: 600, fontSize: '12px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <Building2 size={14} />
                              <span>{v.uniqueSchoolsCount ?? v.activeSchoolsCount ?? 0} مدرسة نشطة</span>
                            </div>
                            <span style={{ fontSize: '11px', color: '#64748B', fontWeight: 500 }}>
                              {v.evaluationCyclesCount ?? 0} دورة تقويم
                            </span>
                          </div>
                        ) : (
                          <span style={{ color: '#94A3B8', fontSize: '12px' }}>غير مرتبط بدورات</span>
                        )}
                      </td>

                      {/* الإجراءات المتاحة */}
                      <td style={{ textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}>
                          <button
                            type="button"
                            onClick={() => {
                              setCloneSourceId(v.versionId);
                              setIsCreateModalOpen(true);
                            }}
                            style={{
                              padding: '6px 12px',
                              borderRadius: '8px',
                              fontSize: '11px',
                              fontWeight: 700,
                              backgroundColor: '#F0FDF4',
                              color: '#15803D',
                              border: '1px solid #BBF7D0',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                            title={`استنساخ مسودة جديدة مبنية على الإصدار (${v.versionNo})`}
                          >
                            <Copy size={13} />
                            <span>استنساخ</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onNavigateToTree(v.versionId)}
                            style={{
                              padding: '6px 12px',
                              borderRadius: '8px',
                              fontSize: '11px',
                              fontWeight: 700,
                              backgroundColor: '#FFFBEB',
                              color: '#B45309',
                              border: '1px solid #FDE68A',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                            title="استعراض وتعديل الشجرة المعيارية"
                          >
                            <GitFork size={13} />
                            <span>الشجرة</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onNavigateToWeights(v.versionId)}
                            style={{
                              padding: '6px 12px',
                              borderRadius: '8px',
                              fontSize: '11px',
                              fontWeight: 700,
                              backgroundColor: '#F8FAFC',
                              color: '#334155',
                              border: '1px solid #CBD5E1',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                            title="معايرة الأوزان وسلالم التقدير"
                          >
                            <Scale size={13} />
                            <span>الأوزان</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onNavigateToLock(v.versionId)}
                            style={{
                              padding: '6px 12px',
                              borderRadius: '8px',
                              fontSize: '11px',
                              fontWeight: 700,
                              backgroundColor: isCurrentActive ? 'var(--brand-soft)' : '#FEF3C7',
                              color: isCurrentActive ? 'var(--brand-primary-hover)' : '#92400E',
                              border: isCurrentActive ? '1px solid var(--brand-border)' : '1px solid #FCD34D',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                            title="التدقيق والقفل الرسمي"
                          >
                            <ShieldCheck size={13} />
                            <span>{isCurrentActive ? 'الشهادة' : 'القفل'}</span>
                          </button>

                          {isDraft && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTargetVersion(v);
                              }}
                              style={{
                                padding: '6px 12px',
                                borderRadius: '8px',
                                fontSize: '11px',
                                fontWeight: 700,
                                backgroundColor: '#FEF2F2',
                                color: '#DC2626',
                                border: '1px solid #FECACA',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                              }}
                              title={`حذف مسودة الإصدار (${v.versionNo}) نهائياً`}
                            >
                              <Trash2 size={13} />
                              <span>حذف المسودة</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Immutable Governance Rules Callout (§1 UI_STANDARDS) */}
      <VersionRuleCallout />

      {/* 5. Bottom Actions Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '16px 20px',
          backgroundColor: '#FFFFFF',
          borderRadius: '16px',
          border: '1px solid #E2E8F0',
          boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#64748B' }}>
          <History size={16} color="#D97706" />
          <span>سجل التغييرات وحوكمة الوثائق يخضعان لرقابة الإدارة العامة لتقويم الجودة المدرسية والوزارة.</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            onClick={() => onNavigateToTree(activeVersion?.versionId)}
            className="std-btn-primary"
          >
            <span>الانتقال لبناء وتعديل الشجرة</span>
            <ArrowRight size={15} />
          </button>
        </div>
      </div>

      {/* Create Draft Modal */}
      {isCreateModalOpen && (
        <CreateDraftModal
          isOpen={isCreateModalOpen}
          activeVersions={versions}
          initialCloneId={cloneSourceId}
          onClose={() => {
            setIsCreateModalOpen(false);
            setCloneSourceId(undefined);
          }}
          onSubmit={async (payload) => {
            await onCreateDraft(payload);
            setIsCreateModalOpen(false);
            setCloneSourceId(undefined);
          }}
        />
      )}

      {/* Delete Draft Confirmation Modal */}
      {deleteTargetVersion && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '16px',
          }}
        >
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '16px',
              maxWidth: '480px',
              width: '100%',
              padding: '24px',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
              direction: 'rtl',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  backgroundColor: '#FEF2F2',
                  color: '#DC2626',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <AlertTriangle size={22} />
              </div>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                  تأكيد حذف مسودة الإصدار
                </h3>
                <p style={{ fontSize: '12px', color: '#64748B', margin: '4px 0 0 0' }}>
                  الإصدار رقم: <strong>{deleteTargetVersion.versionNo}</strong>
                </p>
              </div>
            </div>

            <p style={{ fontSize: '13px', color: '#475569', lineHeight: 1.6, marginBottom: '20px' }}>
              هل أنت متأكد من رغبتك في حذف مسودة هذا الإصدار نهائياً؟
              سيؤدي هذا الإجراء إلى حذف جميع المعايير والمؤشرات والواصفات التابعة له ولا يمكن التراجع عن هذا الإجراء.
            </p>

            {deleteError && (
              <div
                style={{
                  padding: '10px 14px',
                  backgroundColor: '#FEF2F2',
                  color: '#DC2626',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: 600,
                  marginBottom: '16px',
                }}
              >
                {deleteError}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTargetVersion(null)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '8px',
                  fontSize: '13px',
                  fontWeight: 600,
                  backgroundColor: '#F1F5F9',
                  color: '#475569',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                style={{
                  padding: '8px 16px',
                  borderRadius: '8px',
                  fontSize: '13px',
                  fontWeight: 700,
                  backgroundColor: '#DC2626',
                  color: '#FFFFFF',
                  border: 'none',
                  cursor: isDeleting ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                {isDeleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                <span>{isDeleting ? 'جارٍ الحذف...' : 'تأكيد الحذف نهائياً'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
