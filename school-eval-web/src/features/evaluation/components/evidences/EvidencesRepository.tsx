import { exportMultiSheetExcel, formatExportFilename } from '../../../admin/utils/exportUtils';
import React, { useState, useEffect, useMemo } from 'react';
import { useEvidences } from '../../hooks/useEvidences';
import { useCompletionRequest } from '../../hooks/useCompletionRequest';
import { EvaluationWorkflowStepper } from '../common/EvaluationWorkflowStepper';
import { evaluatorApi } from '../../api/evaluatorApi';
import { EvidencePresentationSection } from './EvidencePresentationSection';
import { EvidenceVaultStatsCards } from './EvidenceVaultStatsCards';
import { LinkEvidenceModal } from './LinkEvidenceModal';
import { EditEvidenceMetadataModal } from './EditEvidenceMetadataModal';
import { EvidenceInventoryPage } from './EvidenceInventoryPage';
import { useToast } from '../../../admin/components/common/useToast';
import { ToastNotification } from '../../../admin/components/common/ToastNotification';
import { ConfirmationDialog } from '../../../../components/ui/ConfirmationDialog';
import { UploadEvidenceModal } from './UploadEvidenceModal';
import { DocumentVersionsModal } from './DocumentVersionsModal';
import { OldEvidenceVersionsView } from './OldEvidenceVersionsView';
import { EvidenceInspectionModal } from './EvidenceInspectionModal';
import {
  resolveEvidenceTemplateId,
  useEvidenceAiInspector,
} from '../../hooks/useEvidenceAiInspector';
import { useAuth } from '../../../auth/AuthContext';
import { extractApiErrorMessage } from '../../../../api/apiTypes';
import { UnifiedTabs } from '../../../../components/ui/UnifiedTabs';
import { UnifiedFilterSortBar } from '../../../../components/ui/UnifiedFilterSortBar';
import type { EvidenceItem, EvaluatorScreen } from '../../api/evaluationTypes';
import {
  FolderLock,
  Lock,
  UploadCloud,
  Download,
  FileText,
  Table as TableIcon,
  LayoutGrid,
  RefreshCw,
  History,
} from 'lucide-react';

const STANDARD_OPTIONS = [
  { id: 1, code: 'STD-01', label: 'STD-01: القيادة والإدارة المدرسية' },
  { id: 2, code: 'STD-02', label: 'STD-02: التعليم والتعلم' },
  { id: 3, code: 'STD-03', label: 'STD-03: نواتج التعلم وسلوك الطلبة' },
  { id: 4, code: 'STD-04', label: 'STD-04: البيئة المدرسية والصحة والسلامة' },
  { id: 5, code: 'STD-05', label: 'STD-05: رعاية الطلبة وخدمات الدعم' },
  { id: 6, code: 'STD-06', label: 'STD-06: المشاركة المجتمعية والشراكات' },
  { id: 7, code: 'STD-07', label: 'STD-07: التطوير المدرسي المستمر والتخطيط' },
];

const FORMAT_OPTIONS = [
  { key: 'pdf', label: 'ملفات PDF', extensions: ['.pdf'], mimeSnippet: 'pdf' },
  { key: 'sheet', label: 'جداول Excel', extensions: ['.xlsx', '.xls', '.csv'], mimeSnippet: 'spreadsheet' },
  { key: 'word', label: 'مستندات Word', extensions: ['.docx', '.doc'], mimeSnippet: 'word' },
  { key: 'image', label: 'صور ميدانية', extensions: ['.png', '.jpg', '.jpeg', '.webp'], mimeSnippet: 'image' },
];

const DOC_TYPE_OPTIONS = [
  { key: 'evidence', label: 'شاهد توثيقي' },
  { key: 'minutes', label: 'محضر اجتماع' },
  { key: 'plan', label: 'خطة عمل' },
  { key: 'record', label: 'سجل رسمي' },
  { key: 'report', label: 'تقرير وإحصائية' },
  { key: 'board', label: 'لوحة إعلانات' },
  { key: 'image', label: 'صورة فوتوغرافية' },
  { key: 'other', label: 'أخرى / عام' },
];

type SortField = 'standard' | 'title' | 'version' | 'size' | 'date' | 'links';
type SortDirection = 'asc' | 'desc';

interface EvidencesRepositoryProps {
  onNavigate?: (screen: EvaluatorScreen, param?: number) => void;
  readOnly?: boolean;
}

export const EvidencesRepository: React.FC<EvidencesRepositoryProps> = ({
  readOnly = false,
  onNavigate,
}) => {
  const {
    evidences,
    vaultStats,
    isUploading,
    uploadProgress,
    fetchEvidences,
    uploadEvidenceFile,
    versionsArchive,
    isLoadingArchive,
    fetchVersionsArchive,
    pruneVersionFile,
  } = useEvidences();

  const { isNeedsCompletionMode, completionData } = useCompletionRequest();
  const hasAnyUploadEvidencePermission = Boolean(
    completionData?.flaggedItems?.some(
      (item) =>
        item.status !== 'Resolved' &&
        (item.allowedActions || []).includes('upload_replace_evidence')
    )
  );
  const effectiveReadOnly = readOnly || (isNeedsCompletionMode && !hasAnyUploadEvidencePermission);

  const [searchTerm, setSearchTerm] = useState('');
  const [linkFilter, setLinkFilter] = useState<'all' | 'linked' | 'unlinked'>('all');
  const [selectedStandardIds, setSelectedStandardIds] = useState<number[]>([]);
  const [selectedFormats, setSelectedFormats] = useState<string[]>([]);
  const [selectedDocumentTypes, setSelectedDocumentTypes] = useState<string[]>([]);
  const [needsReplacementOnly, setNeedsReplacementOnly] = useState(false);
  const [sortField, setSortField] = useState<SortField>('standard');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [replaceDocId, setReplaceDocId] = useState<number | undefined>(undefined);
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('table');
  const [activeTab, setActiveTab] = useState<'repository' | 'inventory' | 'versions'>('repository');
  const [selectedEvidenceForLinking, setSelectedEvidenceForLinking] = useState<EvidenceItem | null>(null);
  const [editModalEvidence, setEditModalEvidence] = useState<EvidenceItem | null>(null);
  const [versionsModalEvidence, setVersionsModalEvidence] = useState<EvidenceItem | null>(null);
  const [aiInspectEvidence, setAiInspectEvidence] = useState<EvidenceItem | null>(null);
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const { toasts, addToast, dismissToast } = useToast();
  const { user } = useAuth();

  const {
    selectedInspection,
    setSelectedInspection,
    inspectingVersionId,
    isLoadingInspection,
    inspectError,
    setInspectError,
    loadInspection,
    requestInspect,
  } = useEvidenceAiInspector(
    (res) => {
      addToast('success', `تم فحص الشاهد بنسبة تطابق ${res.complianceScore}%.`);
      fetchEvidences();
    },
    (msg) => {
      addToast('error', msg);
    }
  );

  const handleOpenAiInspect = (ev: EvidenceItem) => {
    setAiInspectEvidence(ev);
    setInspectError(null);
    setSelectedInspection(null);
    if (ev.latestAiInspection) {
      void loadInspection(ev.id);
    } else if (!effectiveReadOnly) {
      const tpl = resolveEvidenceTemplateId(ev) ?? undefined;
      void requestInspect(ev, tpl);
    }
  };

  useEffect(() => {
    if (activeTab === 'versions') {
      fetchVersionsArchive();
    }
  }, [activeTab, fetchVersionsArchive]);

  const handleOpenLinkModal = (evidence: EvidenceItem) => {
    setSelectedEvidenceForLinking(evidence);
    setIsLinkModalOpen(true);
  };

  const handleOpenEditMetadata = (evidence: EvidenceItem) => {
    setEditModalEvidence(evidence);
  };

  const handleSaveMetadata = async (payload: {
    documentId: number;
    title: string;
    documentType: string;
    description: string;
    justification: string;
    linkId?: number;
  }) => {
    await evaluatorApi.updateDocumentMetadata(payload.documentId, payload);
    await fetchEvidences();
    addToast('success', 'تم تحديث بيانات الشاهد بنجاح.');
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await fetchEvidences();
      addToast('success', 'تم تحديث بيانات مستودع الشواهد بنجاح.');
    } catch {
      addToast('error', 'تعذر تحديث البيانات من الخادم.');
    } finally {
      setIsRefreshing(false);
    }
  };


  const stats = vaultStats || {
    totalEvidences: 0,
    compliantEvidences: 0,
    needsReplacement: 0,
    storageUsedMb: 0,
    storageLimitMb: 500,
    storagePercentage: 0,
    coveredIndicatorsCount: 0,
    totalIndicatorsCount: 109,
  };

  // حساب إجمالي المؤشرات الوطنية المغطاة بهذه الشواهد ديناميكياً
  const uniqueCoveredIndicatorsCount = useMemo(() => {
    const indicatorIds = new Set<number>();
    evidences.forEach((ev) => {
      if (ev.linkedIndicators && ev.linkedIndicators.length > 0) {
        ev.linkedIndicators.forEach((li) => {
          if (li.indicatorId) indicatorIds.add(li.indicatorId);
        });
      } else if (ev.indicatorId && !ev.isUnlinked) {
        indicatorIds.add(ev.indicatorId);
      }
    });
    return indicatorIds.size;
  }, [evidences]);

  const coveredIndicators = stats.coveredIndicatorsCount ?? (uniqueCoveredIndicatorsCount || 109);
  const totalIndicators = stats.totalIndicatorsCount ?? 109;

  const filteredEvidences = useMemo(() => {
    return evidences.filter((item) => {
      // 1. Search term
      if (searchTerm.trim()) {
        const term = searchTerm.trim().toLowerCase();
        const matchesMain =
          item.title.toLowerCase().includes(term) ||
          item.fileName.toLowerCase().includes(term) ||
          item.standardName.toLowerCase().includes(term) ||
          item.indicatorCode.toLowerCase().includes(term);
        const matchesLinked = Boolean(
          item.linkedIndicators &&
            item.linkedIndicators.some(
              (li) =>
                li.indicatorCode.toLowerCase().includes(term) ||
                li.indicatorTitle.toLowerCase().includes(term)
            )
        );
        if (!matchesMain && !matchesLinked) return false;
      }

      // 2. Standards multi-select
      if (selectedStandardIds.length > 0) {
        let hasMatchingStandard = false;
        if (item.linkedIndicators && item.linkedIndicators.length > 0) {
          hasMatchingStandard = item.linkedIndicators.some((li) => {
            if (li.standardId && selectedStandardIds.includes(li.standardId)) return true;
            if (li.standardCode) {
              const num = parseInt(li.standardCode.replace(/\D/g, ''), 10);
              if (!isNaN(num) && selectedStandardIds.includes(num)) return true;
            }
            return false;
          });
        }
        if (!hasMatchingStandard && item.standardCode) {
          const num = parseInt(item.standardCode.replace(/\D/g, ''), 10);
          if (!isNaN(num) && selectedStandardIds.includes(num)) {
            hasMatchingStandard = true;
          }
        }
        if (!hasMatchingStandard) return false;
      }

      // 3. Formats multi-select
      if (selectedFormats.length > 0) {
        const fileNameLower = (item.fileName || '').toLowerCase();
        const mimeLower = (item.mimeType || '').toLowerCase();
        const matchesFormat = selectedFormats.some((fmt) => {
          const opt = FORMAT_OPTIONS.find((o) => o.key === fmt);
          if (!opt) return false;
          const matchesExt = opt.extensions.some((ext) => fileNameLower.endsWith(ext));
          const matchesMime = mimeLower.includes(opt.mimeSnippet);
          return matchesExt || matchesMime;
        });
        if (!matchesFormat) return false;
      }

      // 4. Document Types multi-select
      if (selectedDocumentTypes.length > 0) {
        if (!selectedDocumentTypes.includes(item.documentType || 'other')) {
          return false;
        }
      }

      // 5. Link Status filter
      const isUnlinked = Boolean(item.isUnlinked || !item.indicatorId);
      if (linkFilter === 'linked' && isUnlinked) return false;
      if (linkFilter === 'unlinked' && !isUnlinked) return false;

      // 6. Replacement / Flagged filter
      if (needsReplacementOnly) {
        const needsRep = Boolean(item.needsReplacement || item.versionNumber > 1);
        if (!needsRep) return false;
      }

      return true;
    });
  }, [
    evidences,
    searchTerm,
    selectedStandardIds,
    selectedFormats,
    selectedDocumentTypes,
    linkFilter,
    needsReplacementOnly,
  ]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'title' || field === 'standard' ? 'asc' : 'desc');
    }
  };

  const sortedEvidences = React.useMemo(() => {
    return [...filteredEvidences].sort((a, b) => {
      let comparison: number;
      if (sortField === 'title') {
        comparison = a.title.localeCompare(b.title, 'ar');
      } else if (sortField === 'version') {
        comparison = (a.versionNumber || 1) - (b.versionNumber || 1);
      } else if (sortField === 'size') {
        comparison = (a.fileSize || 0) - (b.fileSize || 0);
      } else if (sortField === 'date') {
        comparison = new Date(a.uploadedAt || 0).getTime() - new Date(b.uploadedAt || 0).getTime();
      } else if (sortField === 'links') {
        const aLinks = a.linkedIndicators?.length || (a.indicatorId ? 1 : 0);
        const bLinks = b.linkedIndicators?.length || (b.indicatorId ? 1 : 0);
        comparison = aLinks - bLinks;
      } else {
        // 'standard' default: RTL indicator code numeric parsing
        const parseCodeNumeric = (code?: string): [number, number, number] => {
          if (!code) return [999, 999, 999];
          const parts = code.split(/[-._]/).map((p) => parseInt(p.replace(/\D/g, ''), 10)).filter((n) => !isNaN(n));
          if (parts.length >= 3) {
            return [parts[2] ?? 999, parts[1] ?? 999, parts[0] ?? 999];
          }
          return [parts[0] ?? 999, parts[1] ?? 999, parts[2] ?? 999];
        };
        const [sA, subA, iA] = parseCodeNumeric(a.indicatorCode);
        const [sB, subB, iB] = parseCodeNumeric(b.indicatorCode);
        if (sA !== sB) comparison = sA - sB;
        else if (subA !== subB) comparison = subA - subB;
        else if (iA !== iB) comparison = iA - iB;
        else comparison = a.id - b.id;
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });
  }, [filteredEvidences, sortField, sortDirection]);

  const handleOpenUpload = (docId?: number) => {
    if (effectiveReadOnly) return;
    setReplaceDocId(docId);
    setIsUploadModalOpen(true);
  };

  const handleDownloadEvidence = async (evidence: EvidenceItem) => {
    try {
      await evaluatorApi.downloadEvidence(evidence.id, evidence.fileName);
      addToast('success', `تم بدء تحميل الملف: ${evidence.fileName}`);
    } catch (err: unknown) {
      addToast('error', (err as Error)?.message || 'تعذر تحميل الملف من الخادم.');
    }
  };

  const [pendingDeleteEvidence, setPendingDeleteEvidence] = useState<EvidenceItem | null>(null);
  const [isDeletingUnlinked, setIsDeletingUnlinked] = useState(false);

  const handleDeleteUnlinked = (evidence: EvidenceItem) => {
    if (effectiveReadOnly) return;
    setPendingDeleteEvidence(evidence);
  };

  const confirmDeleteUnlinked = async () => {
    if (!pendingDeleteEvidence) return;
    setIsDeletingUnlinked(true);
    try {
      await evaluatorApi.deleteUnlinkedDocument(pendingDeleteEvidence.documentId);
      addToast('success', `تم حذف الشاهد «${pendingDeleteEvidence.title}» نهائياً بنجاح.`);
      setPendingDeleteEvidence(null);
      await fetchEvidences();
    } catch (err: unknown) {
      console.error('Failed to delete unlinked evidence:', err);
      addToast('error', extractApiErrorMessage(err, 'فشل حذف الشاهد.'));
    } finally {
      setIsDeletingUnlinked(false);
    }
  };

  const handleExportExcel = async () => {
    const schoolName = user?.school?.schoolName || 'المدرسة';
    const schoolCode = user?.school?.schoolCode || (user?.school?.schoolId ? `SCH-${user.school.schoolId}` : 'SCH-OFFICIAL');

    // الورقة 1: الشواهد السارية الفعالة في المستودع
    const sheet1Headers = ['معرف المستند', 'عنوان الشاهد', 'اسم الملف', 'المعيار', 'المؤشر', 'الإصدار', 'الحالة', 'الحجم', 'تاريخ الرفع'];
    const sheet1Rows = sortedEvidences.map((e) => [
      e.id,
      e.title,
      e.fileName,
      e.standardName,
      e.indicatorCode,
      `v${e.versionNumber}`,
      e.verificationStatusArabic,
      e.formattedSize,
      e.uploadedAt,
    ]);

    // الورقة 2: سجل الإصدارات والأرشيف التاريخي للشواهد (القرار 1 المعتمد)
    const sheet2Headers = ['معرف المستند', 'عنوان الشاهد', 'رقم الإصدار', 'الصفة', 'اسم الملف', 'حالة الملف التخزيني', 'الحجم', 'الملاحظات الأرشيفية', 'تاريخ الإيداع'];
    const sheet2Rows: (string | number | null | undefined)[][] = [];

    let archiveData = versionsArchive;
    if (!archiveData) {
      try {
        archiveData = await evaluatorApi.getVersionsArchive();
      } catch (err) {
        console.error('Failed to fetch versions archive for export:', err);
      }
    }

    const archiveDocs = archiveData?.documents || [];
    archiveDocs.forEach((doc) => {
      // النسخة الحالية
      if (doc.currentVersion) {
        sheet2Rows.push([
          doc.documentId,
          doc.title,
          `v${doc.currentVersion.versionNo}`,
          'النسخة الحالية الفعالة',
          doc.currentVersion.fileName,
          doc.currentVersion.isFilePruned ? 'مشطوب فيزيائياً (الأرشيف محفوظ)' : 'مخزن بالقرص',
          doc.currentVersion.formattedSize,
          doc.currentVersion.notes || 'الإصدار المعتمد للشاهد',
          doc.currentVersion.createdAt,
        ]);
      }
      // النسخ التاريخية السابقة
      doc.historicalVersions.forEach((ver) => {
        sheet2Rows.push([
          doc.documentId,
          doc.title,
          `v${ver.versionNo}`,
          'نسخة أرشيفية سابقة',
          ver.fileName,
          ver.isFilePruned ? 'مشطوب فيزيائياً (الأرشيف محفوظ)' : 'مخزن بالقرص',
          ver.formattedSize,
          ver.notes || 'نسخة قديمة مؤرشفة',
          ver.createdAt,
        ]);
      });
    });

    const filename = formatExportFilename('مستودع_الشواهد_وسجل_الإصدارات', 'xlsx');

    exportMultiSheetExcel(
      filename,
      [
        {
          sheetName: 'مستودع الشواهد الحالية',
          headers: sheet1Headers,
          rows: sheet1Rows,
        },
        {
          sheetName: 'سجل الإصدارات والأرشيف',
          headers: sheet2Headers,
          rows: sheet2Rows.length > 0 ? sheet2Rows : [['-', 'لا توجد إصدارات مؤرشفة', '-', '-', '-', '-', '-', '-', '-']],
        },
      ],
      {
        schoolName,
        schoolCode,
        reportTitle: 'سجل مستودع الشواهد والأدلة والأرشيف المدرسي',
      }
    );
  };

  return (
    <div style={{ padding: '24px', width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '22px' }}>
      <EvaluationWorkflowStepper currentStage="evidences" onNavigate={onNavigate} />
      {/* View Switcher: Repository vs Inventory */}
      <UnifiedTabs
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          {
            id: 'repository',
            label: 'مستودع وخزانة الشواهد',
            icon: <FolderLock size={16} />,
          },
          {
            id: 'inventory',
            label: 'جرد وحصر الشواهد (109 مؤشرات)',
            icon: <FileText size={16} />,
          },
          {
            id: 'versions',
            label: 'الإصدارات والنسخ القديمة',
            icon: <History size={16} />,
          },
        ]}
      />

      {isNeedsCompletionMode && (
        <div
          style={{
            padding: '12px 18px',
            borderRadius: '10px',
            backgroundColor: hasAnyUploadEvidencePermission ? 'var(--brand-soft)' : '#FFFBEB',
            border: hasAnyUploadEvidencePermission ? '1px solid var(--brand-border)' : '1px solid #FCD34D',
            color: hasAnyUploadEvidencePermission ? 'var(--brand-text)' : '#92400E',
            fontSize: '13px',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <Lock size={16} />
          <span>
            {hasAnyUploadEvidencePermission
              ? 'وضع طلب الاستكمال النشط: يُسمح برفع أو استبدال أو ربط الشواهد للمؤشرات المدرجة في طلب الاستكمال بصلاحية «رفع/استبدال الشواهد» فقط.'
              : 'وضع طلب الاستكمال النشط: مستودع الشواهد مقفل للقراءة فقط لأن طلب الاستكمال الحالي لا يتضمن صلاحية رفع أو تعديل الشواهد.'}
          </span>
        </div>
      )}

      {activeTab === 'inventory' ? (
        <EvidenceInventoryPage
          readOnly={effectiveReadOnly}
          onNavigate={onNavigate}
          onSuccessToast={(msg) => addToast('success', msg)}
          onErrorToast={(err) => addToast('error', err)}
        />
      ) : activeTab === 'versions' ? (
        <OldEvidenceVersionsView
          archiveData={versionsArchive}
          isLoading={isLoadingArchive}
          onRefresh={fetchVersionsArchive}
          onPruneFile={async (versionId) => {
            await pruneVersionFile(versionId);
            addToast('success', 'تم شطب وتفريغ الملف الفيزيائي بنجاح مع إبقاء السجل في الأرشيف.');
          }}
          readOnly={effectiveReadOnly}
        />
      ) : (
        <>

      {/* 1. Four Vault Stat Cards */}
      <EvidenceVaultStatsCards
        stats={stats}
        coveredIndicators={coveredIndicators}
        totalIndicators={totalIndicators}
      />

      {/* 2. شريط البحث والفلاتر والفرز الموحد */}
      <UnifiedFilterSortBar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="بحث في الشواهد أو المؤشرات..."
        totalResultsCount={sortedEvidences.length}
        onResetAll={() => {
          setSearchTerm('');
          setSelectedStandardIds([]);
          setSelectedFormats([]);
          setSelectedDocumentTypes([]);
          setLinkFilter('all');
          setNeedsReplacementOnly(false);
          setSortField('standard');
          setSortDirection('asc');
        }}
        filterSections={[
          {
            id: 'standards',
            label: 'المعايير الوطنية',
            mode: 'multi',
            searchable: true,
            selectedValues: selectedStandardIds.map(String),
            onChange: (vals) => setSelectedStandardIds(vals.map(Number)),
            options: STANDARD_OPTIONS.map((opt) => ({
              value: String(opt.id),
              label: opt.label,
            })),
          },
          {
            id: 'formats',
            label: 'صيغ الملفات',
            mode: 'multi',
            selectedValues: selectedFormats,
            onChange: setSelectedFormats,
            options: FORMAT_OPTIONS.map((f) => ({ value: f.key, label: f.label })),
          },
          {
            id: 'types',
            label: 'تصنيفات الوثائق',
            mode: 'multi',
            selectedValues: selectedDocumentTypes,
            onChange: setSelectedDocumentTypes,
            options: DOC_TYPE_OPTIONS.map((t) => ({ value: t.key, label: t.label })),
          },
          {
            id: 'linkStatus',
            label: 'حالة الربط بالمؤشرات',
            mode: 'single',
            selectedValues: linkFilter === 'all' ? [] : [linkFilter],
            onChange: (vals) => setLinkFilter((vals[0] as 'all' | 'linked' | 'unlinked') ?? 'all'),
            options: [
              { value: 'linked', label: 'مرتبطة بمؤشرات' },
              { value: 'unlinked', label: 'غير مرتبطة بأي مؤشر' },
            ],
          },
        ]}
        quickToggles={[
          {
            id: 'needsReplacement',
            label: `بحاجة لتحديث (${stats.needsReplacement})`,
            active: needsReplacementOnly,
            onToggle: () => setNeedsReplacementOnly((p) => !p),
            count: stats.needsReplacement,
          },
        ]}
        sortOptions={[
          { key: 'standard', label: 'الترتيب المعياري', defaultDirection: 'asc' },
          { key: 'date', label: 'تاريخ الرفع', defaultDirection: 'desc' },
          { key: 'size', label: 'حجم الملف', defaultDirection: 'desc' },
          { key: 'title', label: 'عنوان الشاهد (أبجدياً)', defaultDirection: 'asc' },
          { key: 'version', label: 'رقم الإصدار', defaultDirection: 'desc' },
        ]}
        sortKey={sortField}
        sortDirection={sortDirection}
        onSortChange={(key, dir) => {
          setSortField(key as SortField);
          setSortDirection(dir);
        }}
        extraActions={
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', backgroundColor: '#F1F5F9', borderRadius: '8px', padding: '3px' }}>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                style={{
                  padding: '6px 10px',
                  borderRadius: '8px',
                  backgroundColor: viewMode === 'table' ? '#FFFFFF' : 'transparent',
                  color: viewMode === 'table' ? 'var(--brand-primary)' : '#64748B',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                }}
                title="عرض كجدول"
              >
                <TableIcon size={16} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                style={{
                  padding: '6px 10px',
                  borderRadius: '8px',
                  backgroundColor: viewMode === 'grid' ? '#FFFFFF' : 'transparent',
                  color: viewMode === 'grid' ? 'var(--brand-primary)' : '#64748B',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                }}
                title="عرض كبطاقات"
              >
                <LayoutGrid size={16} />
              </button>
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 12px',
                borderRadius: '8px',
                backgroundColor: '#FFFFFF',
                color: '#475569',
                border: '1px solid #CBD5E1',
                fontSize: '12px',
                fontWeight: 600,
                cursor: isRefreshing ? 'wait' : 'pointer',
              }}
              title="تحديث قائمة الشواهد والأدلة"
            >
              <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
              <span>تحديث</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 12px',
                borderRadius: '8px',
                backgroundColor: '#F8FAFC',
                color: '#334155',
                border: '1px solid #CBD5E1',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <Download size={14} />
              <span>Excel</span>
            </button>

            {!effectiveReadOnly ? (
              <button
                type="button"
                onClick={() => handleOpenUpload()}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--brand-primary)',
                  color: '#FFFFFF',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  border: 'none',
                  cursor: 'pointer',
                  boxShadow: 'var(--brand-glow)',
                }}
              >
                <UploadCloud size={15} />
                <span>رفع شاهد جديد</span>
              </button>
            ) : (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 12px',
                  borderRadius: '8px',
                  backgroundColor: '#FEF3C7',
                  border: '1px solid #FCD34D',
                  color: '#92400E',
                  fontSize: '11.5px',
                  fontWeight: 700,
                }}
                title="رفع وتعديل الشواهد محصور بمقيم المدرسة المعتمد"
              >
                <Lock size={13} />
                <span>وضع استعراض الشواهد</span>
              </div>
            )}
          </div>
        }
      />

      {/* 3. Evidences Presentation (Table or Grid) */}
      <EvidencePresentationSection
        viewMode={viewMode}
        filteredEvidences={filteredEvidences}
        sortedEvidences={sortedEvidences}
        sortField={sortField}
        sortDirection={sortDirection}
        onSort={handleSort}
        readOnly={effectiveReadOnly}
        onNavigate={onNavigate}
        onDownload={handleDownloadEvidence}
        onManageLinks={handleOpenLinkModal}
        onEditMetadata={handleOpenEditMetadata}
        onReplaceVersion={(docId) => handleOpenUpload(docId)}
        onViewVersions={(evidence) => setVersionsModalEvidence(evidence)}
        onDeleteUnlinked={handleDeleteUnlinked}
        onInspectAi={handleOpenAiInspect}
      />

        </>
      )}

      {/* Document Versions History Modal */}
      <DocumentVersionsModal
        isOpen={Boolean(versionsModalEvidence)}
        onClose={() => setVersionsModalEvidence(null)}
        documentId={versionsModalEvidence?.documentId || versionsModalEvidence?.id || null}
        documentTitle={versionsModalEvidence?.title}
      />

      {/* Edit Evidence Metadata Modal */}
      <EditEvidenceMetadataModal
        isOpen={Boolean(editModalEvidence)}
        onClose={() => setEditModalEvidence(null)}
        evidence={editModalEvidence}
        onSave={handleSaveMetadata}
      />

      {/* Link Evidence Modal */}
      <LinkEvidenceModal
        isOpen={isLinkModalOpen}
        onClose={() => {
          setIsLinkModalOpen(false);
          setSelectedEvidenceForLinking(null);
        }}
        evidence={selectedEvidenceForLinking}
        onSuccess={(msg) => { addToast('success', msg); fetchEvidences(); }}
        onError={(err) => addToast('error', err)}
      />

      {/* Toasts */}
      <ToastNotification toasts={toasts} onDismiss={dismissToast} />

      {/* Modal for upload / replace */}
      <UploadEvidenceModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onUpload={async (data) => {
          await uploadEvidenceFile(data);
          addToast('success', replaceDocId ? 'تم استبدال الشاهد بنسخة أحدث ونقل كافة الروابط بنجاح.' : 'تم رفع الشاهد وتوثيقه بنجاح.');
        }}
        documentIdToReplace={replaceDocId}
        isUploading={isUploading}
        uploadProgress={uploadProgress}
      />
      <ConfirmationDialog
        isOpen={pendingDeleteEvidence !== null}
        title="حذف شاهد غير مرتبط"
        message={
          pendingDeleteEvidence
            ? `هل أنت متأكد من حذف الشاهد غير المرتبط «${pendingDeleteEvidence.title}» نهائياً من مستودع المدرسة؟\nلا يمكن التراجع عن هذا الإجراء.`
            : ''
        }
        confirmLabel="حذف نهائي"
        variant="danger"
        isLoading={isDeletingUnlinked}
        onConfirm={confirmDeleteUnlinked}
        onCancel={() => setPendingDeleteEvidence(null)}
      />
      <EvidenceInspectionModal
        isOpen={aiInspectEvidence !== null}
        evidence={aiInspectEvidence}
        inspection={selectedInspection}
        isLoading={isLoadingInspection || inspectingVersionId === aiInspectEvidence?.id}
        error={inspectError}
        readOnly={effectiveReadOnly}
        onReInspect={
          aiInspectEvidence && !effectiveReadOnly
            ? () =>
                void requestInspect(
                  aiInspectEvidence,
                  resolveEvidenceTemplateId(aiInspectEvidence) ?? undefined,
                  undefined,
                  Boolean(selectedInspection)
                )
            : undefined
        }
        onClose={() => {
          setAiInspectEvidence(null);
          setSelectedInspection(null);
        }}
      />
    </div>
  );
};
