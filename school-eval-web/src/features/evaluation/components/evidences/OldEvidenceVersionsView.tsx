import React, { useState } from 'react';
import { ConfirmationDialog } from '../../../../components/ui/ConfirmationDialog';
import { useToast } from '../../../admin/components/common/useToast';
import { ToastNotification } from '../../../admin/components/common/ToastNotification';
import type { VersionsArchiveData, ArchivedDocumentItem, ArchivedVersionItem } from '../../api/evaluationTypes';
import {
  History,
  Download,
  Trash2,
  FileText,
  Layers,
  HardDrive,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  RefreshCw,
  Eye,
  X,
  Info,
  ChevronsDown,
  ChevronsUp,
} from 'lucide-react';
import { evaluatorApi } from '../../api/evaluatorApi';
import { UnifiedFilterSortBar } from '../../../../components/ui/UnifiedFilterSortBar';

interface OldEvidenceVersionsViewProps {
  archiveData: VersionsArchiveData | null;
  isLoading: boolean;
  onRefresh: () => Promise<void>;
  onPruneFile: (versionId: number) => Promise<void>;
  readOnly?: boolean;
}

export const OldEvidenceVersionsView: React.FC<OldEvidenceVersionsViewProps> = ({
  archiveData,
  isLoading,
  onRefresh,
  onPruneFile,
  readOnly = false,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [selectedVersionCounts, setSelectedVersionCounts] = useState<string[]>([]);
  const [selectedPruneStates, setSelectedPruneStates] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState<'code' | 'title' | 'versions' | 'date'>('code');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [pruningId, setPruningId] = useState<number | null>(null);
  const [expandedDocIds, setExpandedDocIds] = useState<Record<number, boolean>>({});
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [selectedDetails, setSelectedDetails] = useState<{
    document: ArchivedDocumentItem;
    version: ArchivedVersionItem;
    isCurrent: boolean;
  } | null>(null);

  const toggleExpand = (docId: number) => {
    setExpandedDocIds((prev) => ({ ...prev, [docId]: !prev[docId] }));
  };

  const handleExpandAll = () => {
    const all: Record<number, boolean> = {};
    documents.forEach((d) => (all[d.documentId] = true));
    setExpandedDocIds(all);
  };

  const handleCollapseAll = () => {
    const all: Record<number, boolean> = {};
    documents.forEach((d) => (all[d.documentId] = false));
    setExpandedDocIds(all);
  };

  const { toasts, addToast, dismissToast } = useToast();
  const [pendingPrune, setPendingPrune] = useState<{ doc: ArchivedDocumentItem; ver: ArchivedVersionItem } | null>(null);

  const handleDownload = async (version: ArchivedVersionItem) => {
    if (version.isFilePruned) return;
    try {
      setDownloadingId(version.versionId);
      await evaluatorApi.downloadEvidence(version.versionId, version.fileName);
    } catch (err) {
      console.error('Failed to download version:', err);
      addToast('error', 'تعذر تنزيل ملف الإصدار من الخادم.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handlePrune = (doc: ArchivedDocumentItem, ver: ArchivedVersionItem) => {
    if (readOnly) return;
    setPendingPrune({ doc, ver });
  };

  const confirmPrune = async () => {
    if (!pendingPrune) return;
    const { ver } = pendingPrune;
    try {
      setPruningId(ver.versionId);
      await onPruneFile(ver.versionId);
      setPendingPrune(null);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } } };
      console.error('Failed to prune version file:', err);
      addToast('error', apiErr?.response?.data?.message || 'تعذر شطب الملف الفيزيائي.');
    } finally {
      setPruningId(null);
    }
  };

  const stats = archiveData?.archiveStats || {
    totalDocuments: 0,
    totalVersions: 0,
    historicalVersionsCount: 0,
    prunedVersionsCount: 0,
  };

  const documents = archiveData?.documents || [];

  const filteredDocs = documents.filter((doc) => {
    const term = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !term ||
      doc.title.toLowerCase().includes(term) ||
      doc.description.toLowerCase().includes(term) ||
      doc.currentVersion?.fileName.toLowerCase().includes(term) ||
      doc.historicalVersions.some((v) => v.fileName.toLowerCase().includes(term));

    const matchesType = selectedTypes.length === 0 || selectedTypes.includes(doc.documentType);

    const totalVersions = 1 + doc.historicalVersions.length;
    const matchesCount =
      selectedVersionCounts.length === 0 ||
      selectedVersionCounts.some((c) => {
        if (c === '4+') return totalVersions >= 4;
        return String(totalVersions) === c;
      });

    const hasPruned = Boolean(doc.currentVersion?.isFilePruned) || doc.historicalVersions.some((v) => v.isFilePruned);
    const hasAvailable = Boolean(doc.currentVersion && !doc.currentVersion.isFilePruned) || doc.historicalVersions.some((v) => !v.isFilePruned);
    const matchesPrune =
      selectedPruneStates.length === 0 ||
      (selectedPruneStates.includes('available') && hasAvailable) ||
      (selectedPruneStates.includes('pruned') && hasPruned);

    return matchesSearch && matchesType && matchesCount && matchesPrune;
  });

  const parseCodeNumeric = (code?: string): [number, number, number] => {
    if (!code) return [999, 999, 999];
    const parts = code.split(/[-._]/).map((p) => parseInt(p.replace(/\D/g, ''), 10)).filter((n) => !isNaN(n));
    if (parts.length >= 3) {
      return [parts[2] ?? 999, parts[1] ?? 999, parts[0] ?? 999];
    }
    return [parts[0] ?? 999, parts[1] ?? 999, parts[2] ?? 999];
  };

  const sortedDocs = [...filteredDocs].sort((a, b) => {
    let diff = 0;
    if (sortKey === 'title') {
      diff = (a.title || '').localeCompare(b.title || '', 'ar');
    } else if (sortKey === 'versions') {
      diff = (1 + a.historicalVersions.length) - (1 + b.historicalVersions.length);
    } else if (sortKey === 'date') {
      const dateA = a.currentVersion?.createdAt ? new Date(a.currentVersion.createdAt).getTime() : 0;
      const dateB = b.currentVersion?.createdAt ? new Date(b.currentVersion.createdAt).getTime() : 0;
      diff = dateA - dateB;
    } else {
      const codeA = a.linkedIndicators?.[0]?.indicatorCode;
      const codeB = b.linkedIndicators?.[0]?.indicatorCode;
      const [sA, subA, iA] = parseCodeNumeric(codeA);
      const [sB, subB, iB] = parseCodeNumeric(codeB);
      if (sA !== sB) diff = sA - sB;
      else if (subA !== subB) diff = subA - subB;
      else if (iA !== iB) diff = iA - iB;
      else diff = a.documentId - b.documentId;
    }
    return sortDirection === 'asc' ? diff : -diff;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* 1. Header KPI Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '14px',
        }}
      >
        <div
          style={{
            backgroundColor: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: '12px',
            padding: '16px',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          }}
        >
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '10px',
              backgroundColor: 'var(--brand-soft)',
              color: 'var(--brand-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <FileText size={22} />
          </div>
          <div>
            <div style={{ fontSize: '11.5px', color: '#64748B', fontWeight: 600 }}>إجمالي الوثائق المعتمدة</div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>{stats.totalDocuments}</div>
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: '12px',
            padding: '16px',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          }}
        >
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '10px',
              backgroundColor: 'var(--brand-soft)',
              color: 'var(--brand-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <History size={22} />
          </div>
          <div>
            <div style={{ fontSize: '11.5px', color: '#64748B', fontWeight: 600 }}>إجمالي الإصدارات الكلية</div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>{stats.totalVersions}</div>
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: '12px',
            padding: '16px',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          }}
        >
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '10px',
              backgroundColor: '#FEF3C7',
              color: '#D97706',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Layers size={22} />
          </div>
          <div>
            <div style={{ fontSize: '11.5px', color: '#64748B', fontWeight: 600 }}>النسخ الأرشيفية السابقة</div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>{stats.historicalVersionsCount}</div>
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: '12px',
            padding: '16px',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          }}
        >
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '10px',
              backgroundColor: '#F1F5F9',
              color: '#475569',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <HardDrive size={22} />
          </div>
          <div>
            <div style={{ fontSize: '11.5px', color: '#64748B', fontWeight: 600 }}>الملفات الفيزيائية المفرغة</div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>{stats.prunedVersionsCount}</div>
          </div>
        </div>
      </div>

      {/* 2. Unified Search, Filter & Sort Toolbar */}
      <UnifiedFilterSortBar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="ابحث باسم الشاهد أو اسم الملف أو الملاحظات..."
        totalResultsCount={sortedDocs.length}
        onResetAll={() => {
          setSearchTerm('');
          setSelectedTypes([]);
          setSelectedVersionCounts([]);
          setSelectedPruneStates([]);
          setSortKey('code');
          setSortDirection('asc');
        }}
        filterSections={[
          {
            id: 'docType',
            label: 'نوع الوثيقة',
            mode: 'multi',
            selectedValues: selectedTypes,
            onChange: setSelectedTypes,
            options: [
              { value: 'minutes', label: 'محاضر اجتماعات' },
              { value: 'plan', label: 'خطط تشغيلية' },
              { value: 'record', label: 'سجلات توثيقية' },
              { value: 'report', label: 'تقارير إنجاز' },
              { value: 'board', label: 'لوحات بيانية' },
              { value: 'image', label: 'صور ميدانية' },
              { value: 'evidence', label: 'شواهد داعمة' },
              { value: 'other', label: 'أخرى' },
            ],
          },
          {
            id: 'versionCount',
            label: 'عدد الإصدارات',
            mode: 'multi',
            selectedValues: selectedVersionCounts,
            onChange: setSelectedVersionCounts,
            options: [
              { value: '1', label: 'إصدار واحد فقط (الحالي)' },
              { value: '2', label: 'إصداران (v1 + v2)' },
              { value: '3', label: '3 إصدارات' },
              { value: '4+', label: '4 إصدارات فأكثر' },
            ],
          },
          {
            id: 'physicalState',
            label: 'حالة الملف الفيزيائي',
            mode: 'multi',
            selectedValues: selectedPruneStates,
            onChange: setSelectedPruneStates,
            options: [
              { value: 'available', label: 'متاح للتحميل' },
              { value: 'pruned', label: 'تم شطبه لتوفير المساحة' },
            ],
          },
        ]}
        sortKey={sortKey}
        sortDirection={sortDirection}
        onSortChange={(key, dir) => {
          setSortKey(key as 'code' | 'title' | 'versions' | 'date');
          setSortDirection(dir);
        }}
        sortOptions={[
          { key: 'code', label: 'رمز المؤشر', defaultDirection: 'asc' },
          { key: 'title', label: 'عنوان الوثيقة', defaultDirection: 'asc' },
          { key: 'versions', label: 'عدد الإصدارات', defaultDirection: 'desc' },
          { key: 'date', label: 'تاريخ آخر إصدار', defaultDirection: 'desc' },
        ]}
        extraActions={
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              type="button"
              onClick={handleExpandAll}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '7px 11px',
                borderRadius: '10px',
                border: '1px solid #CBD5E1',
                backgroundColor: '#FFFFFF',
                color: '#475569',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
              title="توسيع كافة الوثائق لعرض تفاصيل الإصدارات"
            >
              <ChevronsDown size={14} />
              <span>توسيع الكل</span>
            </button>

            <button
              type="button"
              onClick={handleCollapseAll}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '7px 11px',
                borderRadius: '10px',
                border: '1px solid #CBD5E1',
                backgroundColor: '#FFFFFF',
                color: '#475569',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
              title="طي كافة الوثائق"
            >
              <ChevronsUp size={14} />
              <span>طي الكل</span>
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '7px 12px',
                borderRadius: '10px',
                border: '1px solid #CBD5E1',
                backgroundColor: '#F8FAFC',
                color: '#475569',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
              <span>تحديث</span>
            </button>
          </div>
        }
      />

      {/* 3. Document Versions List */}
      {isLoading && documents.length === 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {[1, 2, 3].map((i) => (
            <div key={i} style={{ height: '140px', backgroundColor: '#F1F5F9', borderRadius: '12px' }} className="animate-pulse" />
          ))}
        </div>
      ) : sortedDocs.length === 0 ? (
        <div
          style={{
            padding: '48px 24px',
            textAlign: 'center',
            backgroundColor: '#FFFFFF',
            borderRadius: '12px',
            border: '1px solid #E2E8F0',
          }}
        >
          <History size={48} color="#94A3B8" style={{ margin: '0 auto 12px' }} />
          <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#334155' }}>لا توجد وثائق مطابقة</h3>
          <p style={{ fontSize: '13px', color: '#64748B', margin: '6px 0 0' }}>
            لم يتم العثور على أي شواهد أو إصدارات مطابقة لمعايير البحث الحالية.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {sortedDocs.map((doc) => {
            const isExpanded = expandedDocIds[doc.documentId] ?? true;
            const hasHistory = doc.historicalVersions.length > 0;

            return (
              <div
                key={doc.documentId}
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '12px',
                  border: '1px solid #E2E8F0',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                  overflow: 'hidden',
                }}
              >
                {/* Document Header */}
                <div
                  style={{
                    padding: '16px 20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '14px',
                    backgroundColor: '#F8FAFC',
                    borderBottom: '1px solid #E2E8F0',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: '260px' }}>
                    <div
                      style={{
                        padding: '4px 10px',
                        borderRadius: '8px',
                        backgroundColor: 'var(--brand-soft)',
                        color: 'var(--brand-primary-hover)',
                        fontSize: '11px',
                        fontWeight: 800,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {doc.documentTypeArabic}
                    </div>
                    <div>
                      <h4 style={{ fontSize: '14px', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                        {doc.title}
                      </h4>
                      {doc.description && (
                        <p style={{ fontSize: '12px', color: '#64748B', margin: '3px 0 0' }}>
                          {doc.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span
                      style={{
                        fontSize: '11.5px',
                        fontWeight: 700,
                        padding: '3px 10px',
                        borderRadius: '12px',
                        backgroundColor: 'var(--brand-soft)',
                        color: 'var(--brand-text)',
                        border: '1px solid var(--brand-border)',
                      }}
                      title="المؤشرات المرتبطة بالنسخة الحالية"
                    >
                      مربوط بـ {doc.activeLinksCount} مؤشر(ات)
                    </span>

                    <span
                      style={{
                        fontSize: '11.5px',
                        fontWeight: 700,
                        padding: '3px 10px',
                        borderRadius: '12px',
                        backgroundColor: '#F1F5F9',
                        color: '#475569',
                      }}
                    >
                      {doc.totalVersionsCount} إصدار(ات)
                    </span>

                    <button
                      type="button"
                      onClick={() => toggleExpand(doc.documentId)}
                      style={{
                        padding: '6px',
                        borderRadius: '8px',
                        border: '1px solid #CBD5E1',
                        backgroundColor: '#FFFFFF',
                        color: '#64748B',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                      title={isExpanded ? 'طي تفاصيل الإصدارات' : 'توسيع تفاصيل الإصدارات'}
                    >
                      {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    {/* Current Version Card */}
                    {doc.currentVersion && (
                      <div
                        style={{
                          backgroundColor: '#F0FDF4',
                          border: '1px solid #BBF7D0',
                          borderRadius: '10px',
                          padding: '14px 18px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '14px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <ShieldCheck size={24} color="#16A34A" style={{ flexShrink: 0 }} />
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 800,
                                  backgroundColor: '#16A34A',
                                  color: '#FFFFFF',
                                  padding: '2px 8px',
                                  borderRadius: '8px',
                                }}
                              >
                                النسخة الحالية المعتمدة (v{doc.currentVersion.versionNo})
                              </span>
                              <span style={{ fontSize: '13px', fontWeight: 700, color: '#14532D' }}>
                                {doc.currentVersion.fileName}
                              </span>
                            </div>
                            <div style={{ fontSize: '11.5px', color: '#166534', margin: '4px 0 0' }}>
                              {doc.currentVersion.notes} • الحجم: {doc.currentVersion.formattedSize} • تاريخ الاعتماد: {doc.currentVersion.createdAt.split('T')[0]}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <button
                            type="button"
                            onClick={() => setSelectedDetails({ document: doc, version: doc.currentVersion!, isCurrent: true })}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '6px 14px',
                              borderRadius: '8px',
                              backgroundColor: '#FFFFFF',
                              color: '#15803D',
                              border: '1px solid #86EFAC',
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            <Eye size={13} />
                            <span>عرض التفاصيل</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDownload(doc.currentVersion!)}
                            disabled={downloadingId === doc.currentVersion.versionId}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '6px 14px',
                              borderRadius: '8px',
                              backgroundColor: '#16A34A',
                              color: '#FFFFFF',
                              fontSize: '12px',
                              fontWeight: 700,
                              border: 'none',
                              cursor: 'pointer',
                            }}
                          >
                            <Download size={13} />
                            <span>تنزيل النسخة الحالية</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Historical Versions Table */}
                    <div>
                      <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#475569', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <History size={14} />
                        <span>النسخ الأرشيفية السابقة (تاريخ التعديلات والاستبدال)</span>
                      </div>

                      {!hasHistory ? (
                        <div
                          style={{
                            padding: '16px',
                            borderRadius: '8px',
                            backgroundColor: '#F8FAFC',
                            border: '1px dashed #CBD5E1',
                            fontSize: '12px',
                            color: '#64748B',
                            textAlign: 'center',
                          }}
                        >
                          لا توجد نسخ سابقة لهذا الشاهد (الإصدار الحالي v1 هو الإصدار الأول).
                        </div>
                      ) : (
                        <div style={{ overflowX: 'auto', border: '1px solid #E2E8F0', borderRadius: '8px' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'right', fontSize: '12px' }}>
                            <thead>
                              <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0', color: '#64748B' }}>
                                <th style={{ padding: '10px 14px', fontWeight: 700 }}>الإصدار</th>
                                <th style={{ padding: '10px 14px', fontWeight: 700 }}>اسم الملف القديم</th>
                                <th style={{ padding: '10px 14px', fontWeight: 700 }}>الحجم</th>
                                <th style={{ padding: '10px 14px', fontWeight: 700 }}>تاريخ الرفع</th>
                                <th style={{ padding: '10px 14px', fontWeight: 700 }}>بيان الاستبدال / الملاحظات</th>
                                <th style={{ padding: '10px 14px', fontWeight: 700 }}>حالة الملف الفيزيائي</th>
                                <th style={{ padding: '10px 14px', fontWeight: 700, textAlign: 'center' }}>الإجراءات</th>
                              </tr>
                            </thead>
                            <tbody>
                              {doc.historicalVersions.map((ver) => (
                                <tr key={ver.versionId} style={{ borderBottom: '1px solid #F1F5F9' }}>
                                  <td style={{ padding: '12px 14px', fontWeight: 800, color: '#334155' }}>
                                    v{ver.versionNo}
                                  </td>
                                  <td style={{ padding: '12px 14px', color: '#1E293B', fontWeight: 600 }}>
                                    {ver.fileName}
                                  </td>
                                  <td style={{ padding: '12px 14px', color: '#64748B' }}>
                                    {ver.isFilePruned ? '0.00 MB' : ver.formattedSize}
                                  </td>
                                  <td style={{ padding: '12px 14px', color: '#64748B' }}>
                                    {ver.createdAt.split('T')[0]}
                                  </td>
                                  <td style={{ padding: '12px 14px', color: '#475569', maxWidth: '280px' }}>
                                    {ver.notes}
                                  </td>
                                  <td style={{ padding: '12px 14px' }}>
                                    {ver.isFilePruned ? (
                                      <span
                                        style={{
                                          fontSize: '11px',
                                          fontWeight: 700,
                                          padding: '2px 8px',
                                          borderRadius: '4px',
                                          backgroundColor: '#F1F5F9',
                                          color: '#64748B',
                                          border: '1px solid #E2E8F0',
                                        }}
                                      >
                                        محذوف فيزيائيًا (أرشيف فقط)
                                      </span>
                                    ) : (
                                      <span
                                        style={{
                                          fontSize: '11px',
                                          fontWeight: 700,
                                          padding: '2px 8px',
                                          borderRadius: '4px',
                                          backgroundColor: '#FEF3C7',
                                          color: '#B45309',
                                          border: '1px solid #FDE68A',
                                        }}
                                      >
                                        مخزن بالقرص
                                      </span>
                                    )}
                                  </td>
                                  <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                                      <button
                                        type="button"
                                        onClick={() => setSelectedDetails({ document: doc, version: ver, isCurrent: false })}
                                        style={{
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: '4px',
                                          padding: '5px 10px',
                                          borderRadius: '8px',
                                          border: '1px solid #CBD5E1',
                                          backgroundColor: '#FFFFFF',
                                          color: '#475569',
                                          fontSize: '11px',
                                          fontWeight: 700,
                                          cursor: 'pointer',
                                        }}
                                        title="عرض تفاصيل هذا الإصدار الأرشيفي"
                                      >
                                        <Eye size={12} />
                                        <span>تفاصيل</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => handleDownload(ver)}
                                        disabled={ver.isFilePruned || downloadingId === ver.versionId}
                                        style={{
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: '4px',
                                          padding: '5px 10px',
                                          borderRadius: '8px',
                                          border: '1px solid #CBD5E1',
                                          backgroundColor: ver.isFilePruned ? '#F8FAFC' : '#FFFFFF',
                                          color: ver.isFilePruned ? '#94A3B8' : 'var(--brand-primary)',
                                          fontSize: '11px',
                                          fontWeight: 700,
                                          cursor: ver.isFilePruned ? 'not-allowed' : 'pointer',
                                        }}
                                        title={ver.isFilePruned ? 'الملف الفيزيائي محذوف' : 'تحميل النسخة الأرشيفية'}
                                      >
                                        <Download size={12} />
                                        <span>تنزيل</span>
                                      </button>

                                      {!readOnly && !ver.isFilePruned && (
                                        <button
                                          type="button"
                                          onClick={() => handlePrune(doc, ver)}
                                          disabled={pruningId === ver.versionId}
                                          style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            padding: '5px 10px',
                                            borderRadius: '8px',
                                            border: '1px solid #FECACA',
                                            backgroundColor: '#FEF2F2',
                                            color: '#DC2626',
                                            fontSize: '11px',
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                          }}
                                          title="شطب وتفريغ الملف الفيزيائي من السيرفر مع إبقاء السجل في الأرشيف"
                                        >
                                          <Trash2 size={12} />
                                          <span>{pruningId === ver.versionId ? 'جاري الشطب...' : 'شطب الملف'}</span>
                                        </button>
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
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Version Details Modal */}
      {selectedDetails && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '16px',
            direction: 'rtl',
          }}
          onClick={() => setSelectedDetails(null)}
        >
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '560px',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '24px',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
              border: '1px solid #E2E8F0',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', borderBottom: '1px solid #F1F5F9', paddingBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '8px', backgroundColor: selectedDetails.isCurrent ? 'var(--brand-soft)' : '#FEF3C7', color: selectedDetails.isCurrent ? 'var(--brand-primary)' : '#D97706', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Info size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: '#0F172A' }}>تفاصيل إصدار الشاهد</h3>
                  <span style={{ fontSize: '11px', color: '#64748B' }}>{selectedDetails.isCurrent ? 'النسخة الحالية الفعالة في المستودع' : 'نسخة أرشيفية تاريخية سابقة'}</span>
                </div>
              </div>
              <button type="button" onClick={() => setSelectedDetails(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94A3B8' }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', marginBottom: '2px' }}>عنوان الشاهد / الوثيقة</div>
                <div style={{ fontWeight: 700, color: '#1E293B', fontSize: '14px' }}>{selectedDetails.document.title}</div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', marginBottom: '2px' }}>رقم الإصدار</div>
                  <div style={{ fontWeight: 800, color: selectedDetails.isCurrent ? '#16A34A' : '#D97706' }}>الإصدار v{selectedDetails.version.versionNo}</div>
                </div>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', marginBottom: '2px' }}>نوع الوثيقة</div>
                  <div style={{ fontWeight: 600, color: '#334155' }}>{selectedDetails.document.documentTypeArabic || selectedDetails.document.documentType}</div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', marginBottom: '2px' }}>اسم الملف التخزيني</div>
                  <div style={{ fontWeight: 600, color: '#1E293B', wordBreak: 'break-all' }}>{selectedDetails.version.fileName}</div>
                </div>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', marginBottom: '2px' }}>حجم الملف</div>
                  <div style={{ fontWeight: 600, color: '#334155' }}>{selectedDetails.version.isFilePruned ? '0.00 MB (مفرغ)' : selectedDetails.version.formattedSize}</div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', marginBottom: '2px' }}>تاريخ الاعتماد / الرفع</div>
                  <div style={{ fontWeight: 600, color: '#334155' }}>{selectedDetails.version.createdAt.split('T')[0]}</div>
                </div>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', marginBottom: '2px' }}>حالة التخزين الفيزيائي</div>
                  <div>
                    {selectedDetails.version.isFilePruned ? (
                      <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', backgroundColor: '#F1F5F9', padding: '2px 8px', borderRadius: '4px' }}>
                        تم تفريغ الملف الفيزيائي
                      </span>
                    ) : (
                      <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--brand-primary-hover)', backgroundColor: 'var(--brand-soft)', padding: '2px 8px', borderRadius: '4px' }}>
                        موجود على وسائط التخزين
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {selectedDetails.version.notes && (
                <div style={{ padding: '10px 12px', backgroundColor: '#F8FAFC', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', marginBottom: '4px' }}>ملاحظات الإصدار والاستبدال</div>
                  <div style={{ fontSize: '12.5px', color: '#334155', lineHeight: 1.6 }}>{selectedDetails.version.notes}</div>
                </div>
              )}

              {selectedDetails.document.linkedIndicators && selectedDetails.document.linkedIndicators.length > 0 && (
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', marginBottom: '6px' }}>المؤشرات المرتبطة بهذا الشاهد ({selectedDetails.document.linkedIndicators.length})</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {selectedDetails.document.linkedIndicators.map((l) => (
                      <div key={l.indicatorId} style={{ fontSize: '12px', padding: '6px 10px', backgroundColor: '#F0FDF4', borderRadius: '8px', border: '1px solid #BBF7D0', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <strong style={{ color: 'var(--brand-primary-hover)' }}>{l.indicatorCode}:</strong>
                        <span style={{ color: '#166534' }}>{l.indicatorTitle}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              {!selectedDetails.version.isFilePruned && (
                <button
                  type="button"
                  onClick={() => handleDownload(selectedDetails.version)}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    backgroundColor: '#16A34A',
                    color: '#FFFFFF',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Download size={14} />
                  <span>تنزيل الملف</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedDetails(null)}
                style={{
                  padding: '8px 18px',
                  borderRadius: '8px',
                  backgroundColor: '#334155',
                  color: '#FFFFFF',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
      <ConfirmationDialog
        isOpen={pendingPrune !== null}
        title="شطب الملف الفيزيائي للإصدار"
        message={
          pendingPrune
            ? `هل أنت متأكد من حذف الملف الفيزيائي للنسخة (الإصدار ${pendingPrune.ver.versionNo}) للشاهد «${pendingPrune.doc.title}» من الخادم؟\n\nتنبيه: سيتم مسح الملف الفعلي لتوفير مساحة التخزين مع الإبقاء التام على اسم الملف وسجل الإصدار وتاريخه وملاحظاته في الأرشيف.`
            : ''
        }
        confirmLabel="تأكيد الشطب"
        variant="danger"
        isLoading={pruningId !== null}
        onConfirm={confirmPrune}
        onCancel={() => setPendingPrune(null)}
      />
      <ToastNotification toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};
