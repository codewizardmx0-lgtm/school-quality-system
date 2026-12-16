import React from 'react';
import { CheckCircle2 } from 'lucide-react';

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
 * شريط مسار عمل خطي متصل رشيق (Flat Connected Timeline)
 * مصمم ليكون مختلفاً بصرياً بالكامل عن التبويبات ومحددات السياق.
 */
export const WorkflowStepper: React.FC<WorkflowStepperProps> = ({ steps }) => {
  return (
    <nav
      aria-label="مسار مراحل العمل"
      className="hide-scrollbar"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '4px 2px 10px',
        borderBottom: '1px solid #E2E8F0',
        overflowX: 'auto',
        backgroundColor: 'transparent',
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
                gap: '7px',
                padding: '3px 4px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: 'transparent',
                cursor: clickable ? 'pointer' : 'default',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                transition: 'opacity 0.15s ease',
                opacity: step.status === 'pending' && !clickable ? 0.72 : 1,
              }}
            >
              {isCompleted ? (
                <CheckCircle2 size={17} color="var(--sem-success-icon)" style={{ flexShrink: 0 }} />
              ) : (
                <span
                  style={{
                    width: '20px',
                    height: '20px',
                    borderRadius: '999px',
                    backgroundColor: isActive ? 'var(--brand-primary)' : '#E2E8F0',
                    color: isActive ? '#FFFFFF' : '#475569',
                    fontSize: '11px',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    boxShadow: isActive ? '0 0 0 3px var(--brand-soft)' : 'none',
                  }}
                >
                  {step.stepNumber}
                </span>
              )}

              <span
                style={{
                  fontSize: '12px',
                  fontWeight: isActive ? 800 : isCompleted ? 700 : 600,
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

              {isActive && (
                <span
                  style={{
                    fontSize: '10px',
                    fontWeight: 800,
                    padding: '1px 7px',
                    borderRadius: '999px',
                    backgroundColor: 'var(--brand-soft)',
                    color: 'var(--brand-primary)',
                    border: '1px solid var(--brand-border)',
                    lineHeight: 1.35,
                  }}
                >
                  {step.meta || 'أنت هنا'}
                </span>
              )}
            </button>

            {index < steps.length - 1 && (
              <div
                aria-hidden="true"
                style={{
                  flex: 1,
                  minWidth: '16px',
                  height: '1.5px',
                  backgroundColor: isCompleted ? 'var(--sem-success-border)' : '#CBD5E1',
                  borderRadius: '999px',
                }}
              />
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
};
