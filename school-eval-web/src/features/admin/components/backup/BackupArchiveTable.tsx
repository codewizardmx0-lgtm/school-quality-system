import React, { useState, useMemo } from 'react';
import { Download, ShieldCheck, RotateCcw } from 'lucide-react';
import { theme } from '../../theme';
import { StatusBadge } from '../common/StatusBadge';
import { backupApi } from '../../api/backupApi';
import { formatRelativeArabic, formatFileSize } from '../../utils/dateUtils';
import { UnifiedFilterSortBar } from '../../../../components/ui/UnifiedFilterSortBar';
import type { BackupRecord } from '../../types/admin.types';

interface BackupArchiveTableProps {
  backups: BackupRecord[];
  onRestore: (backup: BackupRecord) => void;
  addToast: (type: 'success' | 'info' | 'warning', msg: string) => void;
}

export const BackupArchiveTable: React.FC<BackupArchiveTableProps> = ({
  backups,
  onRestore,
  addToast,
}) => {
  const [testingHashId, setTestingHashId] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState<'date' | 'size' | 'name'>('date');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  const filteredBackups = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = backups.filter((b) => {
      if (q && !b.fileName.toLowerCase().includes(q)) return false;
      if (selectedTypes.length > 0 && !selectedTypes.includes(b.backupType)) return false;
      if (selectedStatuses.length > 0 && !selectedStatuses.includes(b.status)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      let diff = 0;
      if (sortKey === 'name') {
        diff = a.fileName.localeCompare(b.fileName);
      } else if (sortKey === 'size') {
        diff = (a.sizeBytes || 0) - (b.sizeBytes || 0);
      } else {
        diff = new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
      }
      return sortDirection === 'asc' ? diff : -diff;
    });
  }, [backups, searchTerm, selectedTypes, selectedStatuses, sortKey, sortDirection]);

  const handleDownload = async (backup: BackupRecord) => {
    try {
      addToast('info', `جاري تنزيل ملف النسخة الاحتياطية (${backup.fileName})...`);
      await backupApi.downloadBackup(backup.backupId, backup.fileName);
      addToast('success', `اكتمل تنزيل ملف النسخة الاحتياطية (${backup.fileName}) بنجاح`);
    } catch {
      addToast('warning', `تعذر تنزيل النسخة الاحتياطية (${backup.fileName}) من الخادم`);
    }
  };

  const handleTestHash = async (backup: BackupRecord) => {
    setTestingHashId(backup.backupId);
    try {
      const res = await backupApi.verifyBackup(backup.backupId);
      if (backup.status === 'failed' || !res.data?.verified) {
        addToast('warning', `فشل اختبار سلامة الملف: البصمة الرقمية لا تطابق الأصل للملف ${backup.fileName}`);
      } else {
        addToast('info', `تم فحص النزاهة بنجاح: البصمة الرقمية SHA-256 متطابقة بنسبة 100%`);
      }
    } catch {
      addToast('warning', `تعذر التحقق من البصمة الرقمية للملف`);
    } finally {
      setTestingHashId(null);
    }
  };

  return (
    <div
      style={{
        backgroundColor: theme.colors.neutral.white,
        borderRadius: theme.radii.xl,
        border: `1px solid ${theme.colors.neutral[200]}`,
        overflow: 'hidden',
        boxShadow: theme.shadows.sm,
      }}
    >
      <div
        style={{
          padding: '16px 20px',
          borderBottom: `1px solid ${theme.colors.neutral[200]}`,
          backgroundColor: theme.colors.neutral[50],
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <span style={{ fontSize: theme.typography.fontSizes.sm, fontWeight: 700, color: theme.colors.neutral[800] }}>
          أرشيف النسخ الاحتياطية المتاحة ({backups.length} ملفات)
        </span>
        <span style={{ fontSize: '0.75rem', color: theme.colors.neutral[400] }}>
          تشفير AES-256 متزامن مع التخزين السحابي
        </span>
      </div>

      <div style={{ padding: '12px 16px', borderBottom: `1px solid ${theme.colors.neutral[200]}` }}>
        <UnifiedFilterSortBar
          compact
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="بحث باسم ملف النسخة الاحتياطية..."
          totalResultsCount={filteredBackups.length}
          onResetAll={() => {
            setSearchTerm('');
            setSelectedTypes([]);
            setSelectedStatuses([]);
            setSortKey('date');
            setSortDirection('desc');
          }}
          filterSections={[
            {
              id: 'type',
              label: 'نوع النسخة',
              mode: 'multi',
              selectedValues: selectedTypes,
              onChange: setSelectedTypes,
              options: [
                { value: 'full', label: 'شاملة' },
                { value: 'database', label: 'قاعدة بيانات' },
                { value: 'incremental', label: 'تفاضلية' },
              ],
            },
            {
              id: 'status',
              label: 'الحالة',
              mode: 'multi',
              selectedValues: selectedStatuses,
              onChange: setSelectedStatuses,
              options: [
                { value: 'completed', label: 'مكتملة' },
                { value: 'in_progress', label: 'جارية' },
                { value: 'failed', label: 'فاشلة' },
              ],
            },
          ]}
          sortKey={sortKey}
          sortDirection={sortDirection}
          onSortChange={(key, dir) => {
            setSortKey(key as 'date' | 'size' | 'name');
            setSortDirection(dir);
          }}
          sortOptions={[
            { key: 'date', label: 'تاريخ الإنشاء', defaultDirection: 'desc' },
            { key: 'size', label: 'حجم الملف', defaultDirection: 'desc' },
            { key: 'name', label: 'اسم الملف', defaultDirection: 'asc' },
          ]}
        />
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', minWidth: '650px', borderCollapse: 'collapse', textAlign: 'right' }}>
          <thead>
            <tr style={{ backgroundColor: theme.colors.neutral[50], borderBottom: `1px solid ${theme.colors.neutral[200]}` }}>
              <th style={{ padding: '12px 16px', fontSize: theme.typography.fontSizes.xs, fontWeight: 700, color: theme.colors.neutral[600] }}>
                اسم الملف والتاريخ
              </th>
              <th style={{ padding: '12px 16px', fontSize: theme.typography.fontSizes.xs, fontWeight: 700, color: theme.colors.neutral[600] }}>
                النوع
              </th>
              <th style={{ padding: '12px 16px', fontSize: theme.typography.fontSizes.xs, fontWeight: 700, color: theme.colors.neutral[600] }}>
                الحجم
              </th>
              <th style={{ padding: '12px 16px', fontSize: theme.typography.fontSizes.xs, fontWeight: 700, color: theme.colors.neutral[600] }}>
                الحالة
              </th>
              <th style={{ padding: '12px 16px', fontSize: theme.typography.fontSizes.xs, fontWeight: 700, color: theme.colors.neutral[600], textAlign: 'center' }}>
                الإجراءات
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredBackups.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ padding: '36px', textAlign: 'center', color: theme.colors.neutral[400], fontSize: theme.typography.fontSizes.sm }}>
                  لا توجد نسخ احتياطية مطابقة
                </td>
              </tr>
            ) : (
              filteredBackups.map((b, idx) => (
              <tr
                key={b.backupId}
                style={{
                  borderBottom: idx < filteredBackups.length - 1 ? `1px solid ${theme.colors.neutral[100]}` : 'none',
                  backgroundColor: idx % 2 === 0 ? theme.colors.neutral.white : '#FAFAFA',
                }}
              >
                {/* Filename & Date */}
                <td style={{ padding: '12px 16px' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: theme.colors.neutral[900], fontFamily: 'monospace' }}>
                    {b.fileName}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: theme.colors.neutral[400], marginTop: '2px' }}>
                    {formatRelativeArabic(b.createdAt)}
                  </div>
                </td>

                {/* Type */}
                <td style={{ padding: '12px 16px' }}>
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: '8px',
                      backgroundColor: b.backupType === 'full' ? 'var(--brand-soft)' : b.backupType === 'db_only' ? 'var(--brand-soft)' : '#FEF3C7',
                      color: b.backupType === 'full' ? 'var(--brand-primary-hover)' : b.backupType === 'db_only' ? 'var(--brand-text)' : '#B45309',
                      fontSize: '0.7rem',
                      fontWeight: 600,
                    }}
                  >
                    {b.backupType === 'full' ? 'شاملة' : b.backupType === 'db_only' ? 'قاعدة بيانات' : 'تفاضلية'}
                  </span>
                </td>

                {/* Size */}
                <td style={{ padding: '12px 16px', fontSize: '0.75rem', color: theme.colors.neutral[700], fontFamily: 'monospace' }}>
                  {formatFileSize(b.sizeBytes)}
                </td>

                {/* Status */}
                <td style={{ padding: '12px 16px' }}>
                  <StatusBadge
                    variant={b.status === 'completed' ? 'completed' : b.status === 'failed' ? 'failed' : 'in_progress'}
                    label={b.status === 'completed' ? 'مكتملة ✓' : b.status === 'failed' ? 'فاشلة ✗' : 'جارية...'}
                    size="sm"
                  />
                </td>

                {/* Actions */}
                <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    {/* Download */}
                    <button
                      onClick={() => handleDownload(b)}
                      title="تنزيل الملف"
                      style={{
                        padding: '5px 8px',
                        borderRadius: theme.radii.md,
                        border: `1px solid ${theme.colors.neutral[200]}`,
                        backgroundColor: theme.colors.neutral.white,
                        color: theme.colors.neutral[700],
                        fontSize: '0.7rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '3px',
                        fontFamily: theme.typography.fontFamily.sans,
                      }}
                    >
                      <Download size={12} />
                      تنزيل ↓
                    </button>

                    {/* Hash test */}
                    <button
                      onClick={() => handleTestHash(b)}
                      disabled={testingHashId === b.backupId}
                      title="فحص صحة التجزئة (SHA-256)"
                      style={{
                        padding: '5px 8px',
                        borderRadius: theme.radii.md,
                        border: '1px solid #BBF7D0',
                        backgroundColor: '#F0FDF4',
                        color: '#15803D',
                        fontSize: '0.7rem',
                        cursor: testingHashId === b.backupId ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '3px',
                        fontFamily: theme.typography.fontFamily.sans,
                      }}
                    >
                      <ShieldCheck size={12} />
                      {testingHashId === b.backupId ? 'فحص...' : 'فحص'}
                    </button>

                    {/* Restore */}
                    {b.status === 'completed' && (
                      <button
                        onClick={() => onRestore(b)}
                        title="استعادة هذه النسخة"
                        style={{
                          padding: '5px 8px',
                          borderRadius: theme.radii.md,
                          border: '1px solid #FED7AA',
                          backgroundColor: '#FFF7ED',
                          color: '#C2410C',
                          fontSize: '0.7rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '3px',
                          fontFamily: theme.typography.fontFamily.sans,
                        }}
                      >
                        <RotateCcw size={12} />
                        استعادة
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            )))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
