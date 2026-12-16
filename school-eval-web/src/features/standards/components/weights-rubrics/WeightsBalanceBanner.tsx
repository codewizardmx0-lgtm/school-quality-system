/**
 * Component: WeightsBalanceBanner
 * شريط التحقق الرياضي الحي لاتزان أوزان المعايير الثلاثية (معايير رئيسية 100%، فرعية، ومؤشرات)
 */

import React from 'react';
import { CheckCircle2, AlertTriangle, Scale, ShieldAlert } from 'lucide-react';

interface WeightsBalanceBannerProps {
  totalWeight: number;
  isBalanced: boolean;
  isMainBalanced?: boolean;
  isAllSubStandardsBalanced?: boolean;
  isAllIndicatorsBalanced?: boolean;
}

export const WeightsBalanceBanner: React.FC<WeightsBalanceBannerProps> = ({
  totalWeight,
  isBalanced,
  isMainBalanced,
  isAllSubStandardsBalanced,
  isAllIndicatorsBalanced,
}) => {
  if (isBalanced) {
    return (
      <div className="bg-[var(--brand-soft)] border border-[var(--brand-border)] rounded-2xl p-4 flex items-center justify-between text-[var(--brand-text)] animate-fade-in">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[var(--brand-soft)] border border-[var(--brand-border)] flex items-center justify-center text-[var(--brand-text)] shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <h4 className="text-sm font-extrabold flex items-center gap-2">
              <span>مجموع الأوزان الموزعة على المعايير السبعة = {totalWeight}%</span>
              <span className="text-xs bg-[var(--brand-soft)] text-[var(--brand-text)] px-2 py-0.5 rounded-full font-bold">
                متزن ومطابق 100% لكافة المستويات الثلاثة ✓
              </span>
            </h4>
            <p className="text-xs text-[var(--brand-text)]/90 mt-0.5">
              تم استيفاء شرط التوازن الثلاثي (معايير رئيسية 100%، وتطابق المعايير الفرعية مع الرئيسية، وتطابق المؤشرات مع الفرعية)، ومستوفٍ لشرط الإقرار الرسمي.
            </p>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-xs font-mono font-bold bg-white/80 px-3 py-1.5 rounded-xl border border-[var(--brand-border)]">
          <Scale className="w-4 h-4 text-[var(--brand-text)]" />
          <span>100.0% / 100.0%</span>
        </div>
      </div>
    );
  }

  const mainIsActually100 = isMainBalanced !== undefined ? isMainBalanced : Math.abs(totalWeight - 100) < 0.05;

  // إذا كانت المعايير الرئيسية متزنة 100%، ولكن الخلل في المعايير الفرعية
  if (mainIsActually100 && isAllSubStandardsBalanced === false) {
    return (
      <div className="bg-[var(--brand-soft)] border border-[var(--brand-border)] rounded-2xl p-4 flex items-center justify-between text-[var(--brand-text)] animate-fade-in">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[var(--brand-soft)] border border-[var(--brand-border)] flex items-center justify-center text-[var(--brand-text)] shrink-0 mt-0.5">
            <AlertTriangle className="w-6 h-6 text-[var(--brand-text)]" />
          </div>
          <div>
            <h4 className="text-sm font-extrabold flex items-center gap-2">
              <span>مجموع المعايير الرئيسية = {totalWeight}% (متزن)</span>
              <span className="text-xs bg-[var(--brand-soft)] text-[var(--brand-text)] px-2.5 py-0.5 rounded-full font-bold">
                توزيع المعايير الفرعية غير متطابق ⚠
              </span>
            </h4>
            <p className="text-xs text-[var(--brand-text)] mt-0.5 leading-relaxed">
              أوزان المعايير الرئيسية السبعة متطابقة بنسبة 100.0% تماماً، ولكن يوجد عدم تطابق بين أوزان بعض المعايير الفرعية والوزن المقرر لمعيارها الرئيسي. يرجى مراجعة وتعديل أوزان المعايير الفرعية في الجدول أدناه للوصول للتطابق التام.
            </p>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-xs font-mono font-bold bg-white/90 text-[var(--brand-text)] px-3 py-1.5 rounded-xl border border-[var(--brand-border)]">
          <ShieldAlert className="w-4 h-4 text-[var(--brand-text)]" />
          <span>معايرة الفروع مطلوبة</span>
        </div>
      </div>
    );
  }

  // إذا كانت المعايير الرئيسية والفرعية متزنة، ولكن الخلل في المؤشرات التابعة
  if (mainIsActually100 && isAllSubStandardsBalanced !== false && isAllIndicatorsBalanced === false) {
    return (
      <div className="bg-rose-50 border border-rose-400 rounded-2xl p-4 flex items-center justify-between text-rose-950 animate-fade-in">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-rose-100 border border-rose-400 flex items-center justify-center text-rose-700 shrink-0 mt-0.5">
            <AlertTriangle className="w-6 h-6 text-rose-700" />
          </div>
          <div>
            <h4 className="text-sm font-extrabold flex items-center gap-2">
              <span>المعايير الرئيسية والفرعية متزنة</span>
              <span className="text-xs bg-rose-200 text-rose-900 px-2.5 py-0.5 rounded-full font-bold">
                توزيع أوزان المؤشرات غير متطابق ⚠
              </span>
            </h4>
            <p className="text-xs text-rose-800 mt-0.5 leading-relaxed">
              مجموع المعايير الرئيسية والفرعية متطابق، ولكن مجموع أوزان المؤشرات في بعض المعايير الفرعية لا يساوي وزن المعيار الفرعي التابع له. يرجى توسيع المعيار الفرعي وضبط أوزان مؤشراته حتى يتعادل الميزان الحي تماماً.
            </p>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-xs font-mono font-bold bg-white/90 text-rose-900 px-3 py-1.5 rounded-xl border border-rose-300">
          <ShieldAlert className="w-4 h-4 text-rose-700" />
          <span>معايرة المؤشرات مطلوبة</span>
        </div>
      </div>
    );
  }

  const diff = Math.round((100 - totalWeight) * 10) / 10;
  const isOver = totalWeight > 100;

  return (
    <div className="bg-[var(--brand-soft)] border border-[var(--brand-border)] rounded-2xl p-4 flex items-center justify-between text-[var(--brand-text)] animate-fade-in">
      <div className="flex items-start gap-3.5">
        <div className="w-10 h-10 rounded-xl bg-[var(--brand-soft)] border border-[var(--brand-border)] flex items-center justify-center text-[var(--brand-text)] shrink-0 mt-0.5">
          <AlertTriangle className="w-6 h-6 text-[var(--brand-text)]" />
        </div>
        <div>
          <h4 className="text-sm font-extrabold flex items-center gap-2">
            <span>مجموع الأوزان الحالي = {totalWeight}%</span>
            <span className="text-xs bg-[var(--brand-soft)] text-[var(--brand-text)] px-2.5 py-0.5 rounded-full font-bold">
              غير متزن ({isOver ? `فائض +${Math.abs(diff)}%` : `عجز -${Math.abs(diff)}%`}) ⚠
            </span>
          </h4>
          <p className="text-xs text-[var(--brand-text)] mt-0.5 leading-relaxed">
            يجب أن يكون مجموع الأوزان الموزعة على المعايير السبعة مساوياً لـ 100.0% تماماً لإتاحة حفظ التوزيع والإقرار الرسمي.
          </p>
        </div>
      </div>

      <div className="hidden sm:flex items-center gap-2 text-xs font-mono font-bold bg-white/90 text-[var(--brand-text)] px-3 py-1.5 rounded-xl border border-[var(--brand-border)]">
        <ShieldAlert className="w-4 h-4 text-[var(--brand-text)]" />
        <span>المطلوب: 100.0%</span>
      </div>
    </div>
  );
};
