/**
 * Component: OfficialLockSealModal
 * نافذة الختم الرقمي والاعتماد الوزاري النهائي
 * متوافقة مع UI_STANDARDS (§1):
 * استخدام SYSTEM_FULL_NAME «منصة ارتقاء للتقييم الذاتي والتحسين المدرسي»
 */

import React from 'react';
import { Award, ShieldCheck, FileDown, X } from 'lucide-react';

interface OfficialLockSealModalProps {
  isOpen: boolean;
  onClose: () => void;
  versionNo: string;
  approvalCode: string;
  hash: string;
  onDownloadReport: () => void;
}

export const OfficialLockSealModal: React.FC<OfficialLockSealModalProps> = ({
  isOpen,
  onClose,
  versionNo,
  approvalCode,
  hash,
  onDownloadReport,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-fade-in text-slate-800">
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border-2 border-[var(--brand-primary)]/40 overflow-hidden text-right">
        {/* Seal Badge Decoration Header */}
        <div className="bg-gradient-to-br from-[var(--brand-primary)] via-[var(--brand-primary)] to-[var(--brand-primary-hover)] text-white p-8 text-center relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 left-4 p-1.5 text-white/70 hover:text-white rounded-full bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="w-20 h-20 mx-auto rounded-full bg-white/15 border-2 border-white/40 flex items-center justify-center shadow-lg mb-4">
            <Award className="w-10 h-10 text-[var(--brand-primary)]" />
          </div>

          <span className="text-[11px] font-bold tracking-wider uppercase bg-[var(--brand-primary)] text-[var(--brand-primary)] px-3 py-1 rounded-full border border-[var(--brand-primary)]/30">
            أمانة المعايير والمؤشرات الوطنية
          </span>

          <h3 className="text-xl font-black mt-2">
            تم قفل وإقرار وثيقة المعايير رسمياً
          </h3>
          <p className="text-xs text-[var(--brand-primary)] mt-1 max-w-sm mx-auto">
            منصة ارتقاء للتقييم الذاتي والتحسين المدرسي
          </p>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4">
          <div className="space-y-2.5 text-xs text-slate-700 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">كود الإصدار المُقرّ:</span>
              <span className="font-mono font-bold text-slate-900">{versionNo}</span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-500">رقم قرار الإقرار المعياري:</span>
              <span className="font-mono font-bold text-[var(--brand-text)]">{approvalCode}</span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-500">حالة المناعة المنهجية:</span>
              <span className="font-bold text-[var(--brand-text)] flex items-center gap-1">
                <ShieldCheck className="w-4 h-4 text-[var(--brand-text)]" />
                <span>مُقرّ ومجمد للتعديل (Immutable)</span>
              </span>
            </div>

            <div className="pt-2 border-t border-slate-200">
              <span className="text-slate-500 block mb-1">بصمة النزاهة الرقمية (SHA-256):</span>
              <span className="font-mono text-[11px] text-slate-800 break-all bg-white p-2 rounded-lg border border-slate-300 block">
                {hash}
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={onDownloadReport}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-[var(--brand-text)] bg-[var(--brand-soft)] hover:bg-[var(--brand-soft-hover)] border border-[var(--brand-border)] rounded-xl transition-colors cursor-pointer"
            >
              <FileDown className="w-4 h-4 text-[var(--brand-text)]" />
              <span>تحميل تقرير الإقرار المعياري (PDF)</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
            >
              إغلاق ومتابعة السجل
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
