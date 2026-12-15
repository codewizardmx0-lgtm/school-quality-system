import type { AiStrengthWeakness } from '../api/evaluationTypes';

export interface SplitInitiativeDescription {
  operationalDescription: string;
  impactMetric: string;
}

export interface ParsedStrengthDetails {
  standardLabel: string;
  averageScore: number | null;
  advancedCount: number | null;
  topIndicatorCodes: string[];
  narrative: string;
}

export interface ParsedGapDetails {
  cleanTitle: string;
  indicatorCodes: string[];
  isStage1Conflict: boolean;
  gapSeverityTag: string;
}

const IMPACT_SEPARATOR = '| مؤشر قياس الأثر:';
const TOP_INDICATORS_SEPARATOR = '| أبرز المؤشرات المتميزة:';

/**
 * تفكيك الوصف الإجرائي عن مؤشر قياس الأثر لعرضهما وتعديلهما بشكل مستقل بصرياً.
 */
export function splitDescriptionAndImpactMetric(raw?: string | null): SplitInitiativeDescription {
  const text = (raw || '').trim();
  if (!text) {
    return { operationalDescription: '', impactMetric: '' };
  }

  const idx = text.indexOf(IMPACT_SEPARATOR);
  if (idx === -1) {
    return { operationalDescription: text, impactMetric: '' };
  }

  const operationalDescription = text.slice(0, idx).trim();
  const impactMetric = text.slice(idx + IMPACT_SEPARATOR.length).trim();
  return { operationalDescription, impactMetric };
}

/**
 * دمج الوصف الإجرائي مع مؤشر قياس الأثر بالصيغة القياسية المعتمدة في الواجهة الخلفية.
 */
export function composeDescriptionWithImpactMetric(
  operationalDescription: string,
  impactMetric?: string | null
): string {
  const cleanBase = splitDescriptionAndImpactMetric(operationalDescription).operationalDescription;
  const cleanImpact = (impactMetric || '').trim();
  if (!cleanImpact) return cleanBase;
  if (!cleanBase) return `مؤشر قياس الأثر: ${cleanImpact}`;
  return `${cleanBase} ${IMPACT_SEPARATOR} ${cleanImpact}`;
}

/**
 * استخلاص رموز المؤشرات الوطنية (مثل 2-1-1 أو 1-6 أو STD-01) من النص.
 */
export function extractIndicatorCodesFromText(text?: string | null): string[] {
  if (!text) return [];
  const matches = text.match(/\b(?:STD-\d{1,2}|\d+-\d+(?:-\d+)?)\b/g) || [];
  return Array.from(new Set(matches));
}

/**
 * استخلاص متوسط الدرجة وعدد المؤشرات وأبرز المؤشرات المتميزة لبطاقة نقاط القوة (FR-AI-01).
 */
export function parseStrengthSummaryDetails(strength: AiStrengthWeakness): ParsedStrengthDetails {
  const standardLabel = strength.title.replace(/^تفوق الأداء في مجال:\s*/u, '').trim() || strength.title;
  const rawDesc = strength.description || '';

  const [mainPart, codesPart] = rawDesc.split(TOP_INDICATORS_SEPARATOR);
  const avgMatch = mainPart.match(/بلغ\s+(\d+(?:\.\d+)?)\s+من\s+3/u);
  const countMatch = mainPart.match(/حقق المجال\s+(\d+)\s+مؤشراً/u);

  const averageScore = avgMatch ? Math.min(3, Math.max(0, parseFloat(avgMatch[1]))) : null;
  const advancedCount = countMatch ? parseInt(countMatch[1], 10) : null;

  const topIndicatorCodes = codesPart
    ? codesPart
        .split(/[،,]/)
        .map((c) => c.trim())
        .filter(Boolean)
    : extractIndicatorCodesFromText(rawDesc);

  return {
    standardLabel,
    averageScore,
    advancedCount,
    topIndicatorCodes,
    narrative: (mainPart || rawDesc).trim(),
  };
}

/**
 * استخلاص نوع الفجوة ورموز المؤشرات لعرض بطاقة الفجوات بتفصيل تربوي منظم.
 */
export function parseGapSummaryDetails(gap: AiStrengthWeakness): ParsedGapDetails {
  const combined = `${gap.title} ${gap.description}`;
  const indicatorCodes = extractIndicatorCodesFromText(combined);
  const isStage1Conflict =
    gap.title.includes('فجوة شاهد') ||
    gap.description.includes('في المرحلة الأولى') ||
    gap.title.includes('تباين');

  const hasZeroLevel = gap.description.includes('المستوى 0');
  const gapSeverityTag = isStage1Conflict
    ? 'تباين التقدير مع الشاهد (AI)'
    : hasZeroLevel
      ? 'فجوة حرجة (المستوى 0)'
      : gap.priority === 'High'
        ? 'فجوة ذات أولوية عالية'
        : 'فرصة تحسين (المستوى 1)';

  return {
    cleanTitle: gap.title,
    indicatorCodes,
    isStage1Conflict,
    gapSeverityTag,
  };
}
