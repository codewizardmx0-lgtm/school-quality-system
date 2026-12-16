import React from 'react';
import {
  Check,
  Clock,
  AlertTriangle,
  RotateCcw,
  ArrowLeft,
  Compass,
  Info,
} from 'lucide-react';
import type { CycleStep } from '../../features/evaluation/api/evaluationTypes';

export type LifecyclePortalRole =
  | 'standards'
  | 'admin'
  | 'supervision'
  | 'evaluator'
  | 'principal';

interface UnifiedCycleLifecycleTrackerProps {
  steps: CycleStep[];
  portalRole?: LifecyclePortalRole;
  mode?: 'full' | 'compact';
  title?: string;
  subtitle?: string;
  onStepClick?: (step: CycleStep) => void;
  onCompletionActionClick?: () => void;
}

const DEFAULT_STATIONS: CycleStep[] = [
  { id: 1, stepKey: 'standards_approved', label: 'إقرار المعايير', status: 'completed', date: 'مُقرّة', description: 'إقرار وثيقة المعايير الوطنية وقفلها رقمياً.', actorRole: 'إدارة المعايير' },
  { id: 2, stepKey: 'schools_readiness', label: 'تهيئة المدارس والكوادر', status: 'completed', date: 'جاهزة', description: 'تجهيز بيانات المدرسة وتعيين المقيّم والمدير.', actorRole: 'إدارة النظام' },
  { id: 3, stepKey: 'cycle_launch', label: 'إطلاق الدورة', status: 'completed', date: 'نشطة', description: 'فتح الدورة التقييمية وتفعيل التقييم الذاتي.', actorRole: 'المشرف الوزاري' },
  { id: 4, stepKey: 'self_evaluation_evidence', label: 'التقييم الذاتي والشواهد (109)', status: 'current', date: 'قيد الإدخال', description: 'رصد تقديرات المؤشرات وربط الشواهد الداعمة.', actorRole: 'مقيّم المدرسة' },
  { id: 5, stepKey: 'gaps_improvement_plan', label: 'الفجوات وخطة التحسين', status: 'pending', date: 'مرحلة لاحقة', description: 'تحليل الفجوات وبناء إجراءات خطة التحسين للمؤشرات المتدنية.', actorRole: 'مقيّم المدرسة' },
  { id: 6, stepKey: 'ministry_submission', label: 'الرفع والتسليم للوزارة', status: 'pending', date: 'مراجعة المدير: اختيارية وغير حاجبة للرفع', description: 'رفع الملف للوزارة عبر مقيّم المدرسة (مراجعة المدير اختيارية وغير حاجبة للرفع).', actorRole: 'مقيّم المدرسة', isOptional: true },
  { id: 7, stepKey: 'supervision_audit', label: 'التدقيق الإشرافي والاستكمال', status: 'pending', date: 'بانتظار الرفع', description: 'تدقيق المشرف الوزاري، مع تفرّع مسار الاستكمال عند الحاجة.', actorRole: 'المشرف الوزاري' },
  { id: 8, stepKey: 'review_completed_reports', label: 'إتمام المراجعة والتقارير الختامية', status: 'pending', date: 'مسودة', description: 'إغلاق المراجعة الإشرافية بحالة مكتمل وإصدار التقارير الختامية.', actorRole: 'المشرف الوزاري' },
];

const ROLE_STATION_MAP: Record<LifecyclePortalRole, number[]> = {
  standards: [1],
  admin: [2],
  supervision: [3, 7, 8],
  evaluator: [4, 5, 6],
  principal: [6],
};

export const UnifiedCycleLifecycleTracker: React.FC<UnifiedCycleLifecycleTrackerProps> = ({
  steps,
  portalRole,
  mode = 'full',
  title = 'رحلة دورة الجودة الوطنية',
  subtitle,
  onStepClick,
  onCompletionActionClick,
}) => {
  const effectiveSteps = steps && steps.length > 0 ? steps : DEFAULT_STATIONS;
  const activeStep = effectiveSteps.find((s) => s.status === 'current')
    || effectiveSteps[effectiveSteps.length - 1];
  const completedCount = effectiveSteps.filter((s) => s.status === 'completed').length;
  const branch = effectiveSteps.find((s) => s.completionBranch)?.completionBranch;
  const ownStationIds = portalRole ? ROLE_STATION_MAP[portalRole] : [];

  if (mode === 'compact') {
    return (
      <div
        dir="rtl"
        data-testid="unified-cycle-lifecycle-compact"
        style={{
          backgroundColor: 'var(--surface-card)',
          border: '1px solid var(--surface-border)',
          borderRadius: 'var(--radius-card)',
          padding: '12px 16px',
          marginBottom: '16px',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
            marginBottom: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Compass size={16} color="var(--brand-primary)" />
            <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text-primary)' }}>
              {title}
            </span>
            {activeStep && (
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '2px 10px',
                  borderRadius: '999px',
                  backgroundColor: 'var(--brand-soft)',
                  color: 'var(--brand-text)',
                  border: '1px solid var(--brand-border)',
                }}
              >
                المحطة {activeStep.id}: {activeStep.label}
              </span>
            )}
          </div>
          {branch && (
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                padding: '2px 10px',
                borderRadius: '999px',
                backgroundColor: branch.isExpired ? 'var(--sem-danger-bg)' : 'var(--sem-warning-bg)',
                color: branch.isExpired ? 'var(--sem-danger-text)' : 'var(--sem-warning-text)',
                border: `1px solid ${branch.isExpired ? 'var(--sem-danger-border)' : 'var(--sem-warning-border)'}`,
              }}
            >
              {branch.summary}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {effectiveSteps.map((step) => {
            const isCompleted = step.status === 'completed';
            const isCurrent = step.status === 'current';
            const isOwn = ownStationIds.includes(step.id);
            const clickable = Boolean(onStepClick && step.targetScreen);

            return (
              <button
                key={step.id}
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onStepClick?.(step)}
                title={step.description}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 8px',
                  borderRadius: '8px',
                  textAlign: 'right',
                  border: isCurrent
                    ? '1px solid var(--brand-primary)'
                    : isOwn
                    ? '1px dashed var(--brand-border)'
                    : '1px solid var(--surface-border)',
                  backgroundColor: isCurrent
                    ? 'var(--brand-soft)'
                    : isCompleted
                    ? 'var(--sem-success-bg)'
                    : 'var(--surface-subtle)',
                  cursor: clickable ? 'pointer' : 'default',
                  minWidth: 0,
                }}
              >
                <span
                  style={{
                    width: '20px',
                    height: '20px',
                    borderRadius: '50%',
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '10px',
                    fontWeight: 800,
                    backgroundColor: isCompleted
                      ? 'var(--sem-success-icon)'
                      : isCurrent
                      ? 'var(--brand-primary)'
                      : 'var(--surface-border)',
                    color: isCompleted || isCurrent ? '#FFFFFF' : 'var(--text-secondary)',
                  }}
                >
                  {isCompleted ? <Check size={12} strokeWidth={3} /> : step.id}
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: '11px',
                      fontWeight: isCurrent ? 800 : 600,
                      color: isCurrent
                        ? 'var(--brand-text)'
                        : isCompleted
                        ? 'var(--sem-success-text)'
                        : 'var(--text-secondary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {step.label}
                  </div>
                  <div
                    style={{
                      fontSize: '9.5px',
                      fontWeight: 600,
                      color: 'var(--text-muted)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {step.actorRole || DEFAULT_STATIONS[step.id - 1]?.actorRole || 'النظام'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <section
      dir="rtl"
      data-testid="unified-cycle-lifecycle-tracker"
      style={{
        backgroundColor: 'var(--surface-card)',
        border: '1px solid var(--surface-border)',
        borderRadius: 'var(--radius-card)',
        padding: '18px 20px',
        marginBottom: '20px',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      {/* Header Row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
          marginBottom: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              backgroundColor: 'var(--brand-soft)',
              border: '1px solid var(--brand-border)',
              color: 'var(--brand-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Compass size={18} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
                {title}
              </h2>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '2px 10px',
                  borderRadius: '999px',
                  backgroundColor: 'var(--brand-soft)',
                  color: 'var(--brand-text)',
                  border: '1px solid var(--brand-border)',
                }}
              >
                {completedCount} / {effectiveSteps.length} محطات منجزة
              </span>
            </div>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--text-secondary)' }}>
              {subtitle || (activeStep ? `المحطة الحالية (${activeStep.id}): ${activeStep.label} — ${activeStep.date}` : '')}
            </p>
          </div>
        </div>

        {portalRole === 'principal' && (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '5px 12px',
              borderRadius: '999px',
              backgroundColor: 'var(--sem-info-bg)',
              border: '1px solid var(--sem-info-border)',
              color: 'var(--sem-info-text)',
              fontSize: '11.5px',
              fontWeight: 700,
            }}
          >
            <Info size={14} />
            <span>دور المدير: مراجعة اختيارية وغير حاجبة للرفع</span>
          </div>
        )}
      </div>

      {/* 8-Station Responsive Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        {effectiveSteps.map((step) => {
          const isCompleted = step.status === 'completed';
          const isCurrent = step.status === 'current';
          const isOwn = ownStationIds.includes(step.id);
          const clickable = Boolean(onStepClick && (step.targetScreen || step.stepKey));

          return (
            <button
              key={step.id}
              type="button"
              disabled={!clickable}
              onClick={() => clickable && onStepClick?.(step)}
              title={step.description}
              style={{
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '6px',
                padding: '10px 10px',
                borderRadius: '12px',
                textAlign: 'right',
                border: isCurrent
                  ? '1.5px solid var(--brand-primary)'
                  : isOwn
                  ? '1.5px dashed var(--brand-border)'
                  : '1px solid var(--surface-border)',
                backgroundColor: isCurrent
                  ? 'var(--brand-soft)'
                  : isCompleted
                  ? 'var(--surface-card)'
                  : 'var(--surface-subtle)',
                boxShadow: isCurrent ? '0 4px 12px rgba(15, 23, 42, 0.06)' : 'none',
                cursor: clickable ? 'pointer' : 'default',
                transition: 'transform 0.15s ease, border-color 0.15s ease',
                minWidth: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '4px' }}>
                <span
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '11.5px',
                    fontWeight: 800,
                    flexShrink: 0,
                    backgroundColor: isCompleted
                      ? 'var(--sem-success-icon)'
                      : isCurrent
                      ? 'var(--brand-primary)'
                      : 'var(--surface-border)',
                    color: isCompleted || isCurrent ? '#FFFFFF' : 'var(--text-secondary)',
                  }}
                >
                  {isCompleted ? <Check size={14} strokeWidth={3} /> : isCurrent ? <Clock size={13} /> : step.id}
                </span>

                {isOwn && (
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 800,
                      padding: '2px 6px',
                      borderRadius: '999px',
                      backgroundColor: isCurrent ? 'var(--brand-primary)' : 'var(--brand-soft)',
                      color: isCurrent ? '#FFFFFF' : 'var(--brand-text)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    دورك هنا
                  </span>
                )}
              </div>

              <div style={{ width: '100%', minWidth: 0 }}>
                <div
                  style={{
                    fontSize: '12px',
                    fontWeight: isCurrent ? 800 : 700,
                    color: isCurrent
                      ? 'var(--brand-text)'
                      : isCompleted
                      ? 'var(--text-primary)'
                      : 'var(--text-secondary)',
                    lineHeight: 1.35,
                    marginBottom: '3px',
                  }}
                >
                  {step.label}
                </div>
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    color: 'var(--text-secondary)',
                    marginBottom: '3px',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  المسؤول: {step.actorRole || DEFAULT_STATIONS[step.id - 1]?.actorRole || 'النظام'}
                </div>
                <div
                  style={{
                    fontSize: '10.5px',
                    fontWeight: 600,
                    color: isCompleted
                      ? 'var(--sem-success-text)'
                      : isCurrent
                      ? 'var(--brand-primary)'
                      : 'var(--text-muted)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {step.badgeText || step.date}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Live Completion Branch Banner (Station 7 sub-flow) */}
      {branch && branch.active && (
        <div
          style={{
            marginTop: '12px',
            padding: '10px 14px',
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            backgroundColor: branch.isExpired
              ? 'var(--sem-danger-bg)'
              : branch.status === 'UnderReview'
              ? 'var(--sem-info-bg)'
              : 'var(--sem-warning-bg)',
            border: `1px solid ${
              branch.isExpired
                ? 'var(--sem-danger-border)'
                : branch.status === 'UnderReview'
                ? 'var(--sem-info-border)'
                : 'var(--sem-warning-border)'
            }`,
            color: branch.isExpired
              ? 'var(--sem-danger-text)'
              : branch.status === 'UnderReview'
              ? 'var(--sem-info-text)'
              : 'var(--sem-warning-text)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '12.5px', fontWeight: 700 }}>
            {branch.isExpired ? (
              <AlertTriangle size={16} />
            ) : (
              <RotateCcw size={16} />
            )}
            <span>مسار الاستكمال (المحطة 7): {branch.summary}</span>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 800,
                padding: '2px 10px',
                borderRadius: '999px',
                backgroundColor: 'rgba(255,255,255,0.75)',
                border: '1px solid currentColor',
              }}
            >
              المحاولة {branch.attemptNo} من 3 • متبقي {branch.remainingAttempts ?? Math.max(0, 3 - branch.attemptNo)} إعادة رفع
            </span>
          </div>

          {onCompletionActionClick && branch.status === 'Open' && (
            <button
              type="button"
              onClick={onCompletionActionClick}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: 'var(--brand-primary)',
                color: '#FFFFFF',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <span>معالجة بنود الاستكمال</span>
              <ArrowLeft size={14} />
            </button>
          )}
        </div>
      )}
    </section>
  );
};
