import React from 'react';
import { CheckCircle2, ChevronLeft } from 'lucide-react';

export interface WorkflowStepItem {
  id: string;
  stepNumber: number;
  title: string;
  meta?: string;
  status: 'completed' | 'active' | 'pending';
  onClick?: () => void;
}

interface WorkflowStepperProps {
  steps: WorkflowStepItem[];
}

/**
 * مخطط خطوات مرئي مدمج وتفاعلي يوضح رحلة المقيّم عبر مراحل التحسين المتتالية.
 */
export const WorkflowStepper: React.FC<WorkflowStepperProps> = ({ steps }) => {
  return (
    <div
      className="hide-scrollbar"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '4px',
        padding: '8px 12px',
        backgroundColor: '#FFFFFF',
        border: '1px solid #E2E8F0',
        borderRadius: '14px',
        overflowX: 'auto',
        boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
      }}
    >
      {steps.map((step, index) => {
        const isCompleted = step.status === 'completed';
        const isActive = step.status === 'active';
        const clickable = Boolean(step.onClick);

        return (
          <React.Fragment key={step.id}>
            <button
              type="button"
              disabled={!clickable}
              onClick={step.onClick}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '5px 8px',
                borderRadius: '10px',
                border: isActive
                  ? '1.5px solid var(--brand-primary)'
                  : isCompleted
                    ? '1px solid var(--sem-success-border)'
                    : '1px solid transparent',
                backgroundColor: isActive
                  ? 'var(--brand-soft)'
                  : isCompleted
                    ? 'var(--sem-success-bg)'
                    : '#F8FAFC',
                cursor: clickable ? 'pointer' : 'default',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                transition: 'all 0.15s ease',
              }}
            >
              {isCompleted ? (
                <CheckCircle2 size={15} color="var(--sem-success-icon)" />
              ) : (
                <span
                  style={{
                    width: '18px',
                    height: '18px',
                    borderRadius: '999px',
                    backgroundColor: isActive ? 'var(--brand-primary)' : '#CBD5E1',
                    color: '#FFFFFF',
                    fontSize: '10.5px',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {step.stepNumber}
                </span>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', textAlign: 'right' }}>
                <span
                  style={{
                    fontSize: '11.5px',
                    fontWeight: isActive || isCompleted ? 800 : 600,
                    color: isActive
                      ? 'var(--brand-text)'
                      : isCompleted
                        ? 'var(--sem-success-text)'
                        : '#64748B',
                    lineHeight: 1.25,
                  }}
                >
                  {step.title}
                </span>
                {step.meta && (
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 600,
                      color: isActive ? 'var(--brand-primary)' : '#64748B',
                      lineHeight: 1.2,
                    }}
                  >
                    {step.meta}
                  </span>
                )}
              </div>
            </button>

            {index < steps.length - 1 && (
              <ChevronLeft size={13} color="#94A3B8" style={{ flexShrink: 0 }} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};
