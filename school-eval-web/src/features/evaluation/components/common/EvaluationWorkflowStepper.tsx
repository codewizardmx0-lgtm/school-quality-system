import React from 'react';
import { WorkflowStepper, type WorkflowStepItem } from '../../../../components/ui/WorkflowStepper';
import type { EvaluatorScreen } from '../../api/evaluationTypes';

export type EvaluationWorkflowStage =
  | 'standards-tree'
  | 'evidences'
  | 'gap-analysis'
  | 'improvement-plan'
  | 'audit-review';

interface EvaluationWorkflowStepperProps {
  currentStage: EvaluationWorkflowStage;
  onNavigate?: (screen: EvaluatorScreen) => void;
}

const STAGES: Array<{ id: EvaluationWorkflowStage; title: string; target: EvaluatorScreen }> = [
  { id: 'standards-tree', title: 'رصد المعايير والدرجات', target: 'standards-tree' },
  { id: 'evidences', title: 'مستودع الشواهد', target: 'evidences' },
  { id: 'gap-analysis', title: 'تحليل الفجوات', target: 'ai-assistant' },
  { id: 'improvement-plan', title: 'خطة التحسين', target: 'improvement-plan' },
  { id: 'audit-review', title: 'المراجعة والرفع', target: 'audit-hub' },
];

export const EvaluationWorkflowStepper: React.FC<EvaluationWorkflowStepperProps> = ({
  currentStage,
  onNavigate,
}) => {
  const activeIdx = STAGES.findIndex((s) => s.id === currentStage);

  const steps: WorkflowStepItem[] = STAGES.map((stage, idx) => ({
    id: stage.id,
    stepNumber: idx + 1,
    title: stage.title,
    meta: idx === activeIdx ? 'أنت هنا' : idx < activeIdx ? 'مرحلة سابقة' : 'مرحلة لاحقة',
    status: idx < activeIdx ? 'completed' : idx === activeIdx ? 'active' : 'pending',
    onClick: onNavigate ? () => onNavigate(stage.target) : undefined,
  }));

  return (
    <div style={{ marginBottom: '16px' }}>
      <WorkflowStepper steps={steps} />
    </div>
  );
};
