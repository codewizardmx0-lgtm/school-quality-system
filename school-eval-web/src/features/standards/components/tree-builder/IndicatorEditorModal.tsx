/**
 * Component: IndicatorEditorModal
 * نافذة أمامية منبثقة (Front Modal / Workspace Drawer) لتحرير وتفصيل المؤشر
 * - حفظ صريح فقط عند الضغط على زر "حفظ التعديلات" (لا حفظ تلقائي عند التنقل)
 * - مرونة كاملة في أدوات التحقق (1-4 أدوات بدون إجبار)
 * - إدارة متطلبات الشواهد (إضافة، تعديل، حذف، إلزامي/اختياري)
 * - استدعاء نافذة واصفات سلم التقدير
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  Save,
  Trash2,
  AlertCircle,
  Loader2,
  CheckSquare,
  Square,
  Plus,
  Sparkles,
  Lock,
  Edit2,
  Check,
  FileCheck,
  Layers,
} from 'lucide-react';
import type {
  IndicatorNode,
  UpdateIndicatorPayload,
  SaveEvidenceRequirementPayload,
  UpdateScoreDescriptorItem,
  EvidenceRequirement,
} from '../../api/standardsTypes';
import { EditScoreDescriptorsModal } from './EditScoreDescriptorsModal';
import { VerificationToolsManagerModal } from './VerificationToolsManagerModal';
import { extractApiErrorMessage } from '../../../../api/apiTypes';
import { standardsApi } from '../../api/standardsApi';

interface IndicatorEditorModalProps {
  isOpen: boolean;
  indicator: IndicatorNode | null;
  standardName?: string;
  subStandardName?: string;
  isDraft?: boolean;
  isSaving: boolean;
  onClose: () => void;
  onSave: (id: number, payload: UpdateIndicatorPayload) => Promise<unknown>;
  onDelete?: (id: number) => Promise<unknown>;
  onAddEvidenceRequirement?: (indicatorId: number, payload: SaveEvidenceRequirementPayload) => Promise<unknown>;
  onUpdateEvidenceRequirement?: (indicatorId: number, reqId: number, payload: SaveEvidenceRequirementPayload) => Promise<unknown>;
  onDeleteEvidenceRequirement?: (indicatorId: number, reqId: number) => Promise<unknown>;
  onUpdateScoreDescriptors?: (indicatorId: number, descriptors: UpdateScoreDescriptorItem[]) => Promise<unknown>;
}

const availableTools = [
  { id: 1, label: 'فحص الوثائق', desc: 'تقارير، محاضر اجتماعات، خطط مدرسية، وسجلات رسمية' },
  { id: 2, label: 'الملاحظة', desc: 'ملاحظة التدريس الصفي وسير الحصص والمرافق المدرسية' },
  { id: 3, label: 'المقابلة', desc: 'مقابلات مع القيادة المدرسية، المعلمين، والطلاب' },
  { id: 4, label: 'تحليل المضمون', desc: 'تحليل نتاجات التعلم ودفاتر التحضير والاختبارات' },
  { id: 5, label: 'استبانة', desc: 'استطلاع رأي موثق ومقاس رقمياً لقياس الرضا' },
  { id: 6, label: 'بطاقة ملاحظة', desc: 'بطاقة ملاحظة ميدانية مقننة لمعاينة البيئة والسلامة' },
];

export const IndicatorEditorModal: React.FC<IndicatorEditorModalProps> = ({
  isOpen,
  indicator,
  standardName,
  subStandardName,
  isDraft = true,
  isSaving,
  onClose,
  onSave,
  onDelete,
  onAddEvidenceRequirement,
  onUpdateEvidenceRequirement,
  onDeleteEvidenceRequirement,
  onUpdateScoreDescriptors,
}) => {
  // Local state for explicit editing without auto-save
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [weight, setWeight] = useState<number | ''>('');
  const [rubricNotes, setRubricNotes] = useState('');
  const [selectedTools, setSelectedTools] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'details' | 'tools' | 'descriptors' | 'evidence'>('details');

  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Score descriptors modal state
  const [isDescriptorsModalOpen, setIsDescriptorsModalOpen] = useState(false);

  // Dynamic verification tools management
  const [toolsList, setToolsList] = useState<Array<{ id: string | number; label: string; desc?: string }>>(availableTools);
  const [isToolsManagerOpen, setIsToolsManagerOpen] = useState(false);

  const fetchDynamicTools = async () => {
    try {
      const res = await standardsApi.getVerificationTools();
      if (res.tools && res.tools.length > 0) {
        setToolsList(
          res.tools.map((t) => ({
            id: t.toolId,
            label: t.name,
            desc: t.description || t.toolType || '',
          }))
        );
      }
    } catch {
      // Fallback to availableTools
    }
  };

  useEffect(() => {
    if (isOpen) {
      void Promise.resolve().then(() => fetchDynamicTools());
    }
  }, [isOpen]);

  // Evidence requirements state
  const [newReqTitle, setNewReqTitle] = useState('');
  const [newReqRequired, setNewReqRequired] = useState(true);
  const [isAddingReq, setIsAddingReq] = useState(false);
  const [editingReqId, setEditingReqId] = useState<number | null>(null);
  const [editingReqTitle, setEditingReqTitle] = useState('');
  const [editingReqRequired, setEditingReqRequired] = useState(true);

  // حماية التعديلات غير المحفوظة في بيانات المؤشر (الملاحظة 8)
  const handleRequestClose = () => {
    const isFormDirty =
      code !== (indicator?.code || '') ||
      name !== (indicator?.name || '') ||
      rubricNotes !== (indicator?.rubricNotes || indicator?.description || '') ||
      String(weight) !== String(indicator?.weight !== undefined && indicator?.weight !== null ? indicator.weight : '');

    if (isFormDirty && isDraft) {
      const proceed = window.confirm(
        'تنبيه: لديك تعديلات غير محفوظة في بيانات المؤشر المعياري.\nهل تريد المتابعة دون حفظ وإغلاق النافذة؟\n\n(موافق = المتابعة دون حفظ، إلغاء = البقاء لحفظ التعديلات)'
      );
      if (!proceed) return;
    }
    onClose();
  };

  // Initialize form when indicator changes or modal opens
  useEffect(() => {
    if (indicator && isOpen) {
      void Promise.resolve().then(() => {
        setCode(indicator.code || '');
        setName(indicator.name || '');
        setWeight(indicator.weight !== undefined && indicator.weight !== null ? indicator.weight : '');
        setRubricNotes(indicator.rubricNotes || indicator.description || '');

        const tools = indicator.verificationTools || [];
        if (tools.length === 0 && indicator.verificationMethod) {
          setSelectedTools(indicator.verificationMethod.split(' • ').map((s) => s.trim()).filter(Boolean));
        } else {
          setSelectedTools(tools);
        }

        setError(null);
        setSuccessMessage(null);
        setShowDeleteConfirm(false);
        setNewReqTitle('');
        setEditingReqId(null);
      });
    }
  }, [indicator, isOpen]);

  if (!isOpen || !indicator) return null;

  // Toggle tool checkbox (Flexible 1-N tools)
  const toggleTool = (toolLabel: string) => {
    if (!isDraft) return;
    setSelectedTools((prev) =>
      prev.includes(toolLabel)
        ? prev.filter((t) => t !== toolLabel)
        : [...prev, toolLabel]
    );
  };

  // Explicit Save handler
  const handleSave = async () => {
    if (!isDraft) return;
    if (!name.trim()) {
      setError('يرجى إدخال نص المؤشر المعياري.');
      setActiveTab('details');
      return;
    }

    const toolIds = selectedTools
      .map((label) => {
        const found = toolsList.find((t) => t.label === label || String(t.id) === label);
        return found && typeof found.id === 'number' ? found.id : null;
      })
      .filter((id): id is number => id !== null);

    setError(null);
    try {
      await onSave(indicator.indicatorId, {
        code: code.trim() || undefined,
        name: name.trim(),
        weight: weight !== '' ? Number(weight) : undefined,
        description: rubricNotes.trim() || undefined,
        rubric_notes: rubricNotes.trim() || undefined,
        verification_method: selectedTools.join(' • '),
        verification_tools: selectedTools,
        verification_tool_ids: toolIds.length > 0 ? toolIds : undefined,
      });
      setSuccessMessage('تم حفظ تعديلات المؤشر وأدوات التحقق بنجاح.');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err: unknown) {
      setError(extractApiErrorMessage(err, 'فشل حفظ تعديلات المؤشر.'));
    }
  };

  const handleDelete = async () => {
    if (!isDraft || !onDelete) return;
    try {
      await onDelete(indicator.indicatorId);
      setShowDeleteConfirm(false);
      onClose();
    } catch (err: unknown) {
      setError(extractApiErrorMessage(err, 'تعذر حذف المؤشر.'));
    }
  };

  const handleAddRequirement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isDraft || !newReqTitle.trim() || !onAddEvidenceRequirement) return;
    setIsAddingReq(true);
    try {
      await onAddEvidenceRequirement(indicator.indicatorId, {
        title: newReqTitle.trim(),
        required: newReqRequired,
      });
      setNewReqTitle('');
      setNewReqRequired(true);
    } catch (err: unknown) {
      setError(extractApiErrorMessage(err, 'تعذر إضافة متطلب الشاهد.'));
    } finally {
      setIsAddingReq(false);
    }
  };

  const handleStartEditReq = (req: EvidenceRequirement) => {
    if (!isDraft) return;
    setEditingReqId(req.requirementId);
    setEditingReqTitle(req.title);
    setEditingReqRequired(req.required);
  };

  const handleSaveEditReq = async (reqId: number) => {
    if (!isDraft || !editingReqTitle.trim() || !onUpdateEvidenceRequirement) return;
    try {
      await onUpdateEvidenceRequirement(indicator.indicatorId, reqId, {
        title: editingReqTitle.trim(),
        required: editingReqRequired,
      });
      setEditingReqId(null);
    } catch (err: unknown) {
      setError(extractApiErrorMessage(err, 'تعذر تحديث متطلب الشاهد.'));
    }
  };

  const handleDeleteReq = async (reqId: number) => {
    if (!isDraft || !onDeleteEvidenceRequirement) return;
    try {
      await onDeleteEvidenceRequirement(indicator.indicatorId, reqId);
    } catch (err: unknown) {
      setError(extractApiErrorMessage(err, 'تعذر حذف متطلب الشاهد.'));
    }
  };

  const evidenceReqs = indicator.evidenceRequirements || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-sm animate-fade-in text-slate-800">
      <div className="relative w-full max-w-4xl max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col text-right">
        
        {/* Immutability Banner if not Draft */}
        {!isDraft && (
          <div className="bg-[var(--brand-soft)] border-b border-[var(--brand-border)] px-6 py-2.5 text-xs font-bold text-[var(--brand-text)] flex items-center gap-2">
            <Lock className="w-4 h-4 text-[var(--brand-primary)] shrink-0" />
            <span>هذا الإصدار مُقرّ ونافذ — وضع القراءة والاطلاع فقط (التعديل متاح للمسودات قيد الإعداد فقط).</span>
          </div>
        )}

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--brand-soft)] border border-[var(--brand-border)] flex items-center justify-center text-[var(--brand-text)] font-mono font-extrabold text-sm shadow-sm">
              {indicator.code}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold text-slate-900">
                  لوحة تحرير وتفصيل المؤشر المعياري
                </h3>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--brand-soft)] text-[var(--brand-text)] font-bold">
                  {indicator.code}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {standardName ? `${standardName}` : ''}
                {subStandardName ? ` > ${subStandardName}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRequestClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
              title="إغلاق النافذة"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tabs Bar */}
        <div className="flex items-center gap-2 px-6 pt-3 bg-white border-b border-slate-200 overflow-x-auto text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab('details')}
            className={`pb-3 px-3.5 border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'details'
                ? 'border-[var(--brand-primary)] text-[var(--brand-text)] font-extrabold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>بيانات المؤشر والوزن</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('tools')}
            className={`pb-3 px-3.5 border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'tools'
                ? 'border-[var(--brand-primary)] text-[var(--brand-text)] font-extrabold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <CheckSquare className="w-4 h-4" />
            <span>أدوات التحقق المعتمدة ({selectedTools.length}/{toolsList.length || 4})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('descriptors')}
            className={`pb-3 px-3.5 border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'descriptors'
                ? 'border-[var(--brand-primary)] text-[var(--brand-text)] font-extrabold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>واصفات سلم التقدير (0 - 3)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('evidence')}
            className={`pb-3 px-3.5 border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'evidence'
                ? 'border-[var(--brand-primary)] text-[var(--brand-text)] font-extrabold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileCheck className="w-4 h-4" />
            <span>متطلبات الشواهد ({evidenceReqs.length})</span>
          </button>
        </div>

        {/* Notifications */}
        {error && (
          <div className="mx-6 mt-4 flex items-center gap-2 p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="mx-6 mt-4 flex items-center gap-2 p-3 text-xs text-[var(--brand-text)] bg-[var(--brand-soft)] border border-[var(--brand-border)] rounded-xl">
            <Check className="w-4 h-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* TAB 1: DETAILS */}
          {activeTab === 'details' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    رمز المؤشر المعياري <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    disabled={!isDraft}
                    placeholder="مثال: IND-1-1-1"
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--brand-ring)] focus:bg-white text-left font-mono disabled:opacity-60"
                    dir="ltr"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    الوزن النسبي للمؤشر (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={weight}
                    onChange={(e) => setWeight(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    disabled={!isDraft}
                    placeholder="افتراضي: يوزع بالتساوي"
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--brand-ring)] focus:bg-white text-left font-mono disabled:opacity-60"
                    dir="ltr"
                  />
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    (اختياري — إذا ترك فارغاً يُوزع بالتساوي داخل المعيار الفرعي)
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    حالة المؤشر
                  </label>
                  <div className="px-3.5 py-2 text-sm bg-slate-100 border border-slate-200 rounded-xl text-slate-700 font-semibold">
                    {indicator.status || 'معتمد في الوثيقة'}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  نص المؤشر المعياري الكامل <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={!isDraft}
                  placeholder="نص المؤشر الإجرائي القابل للملاحظة والقياس..."
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--brand-ring)] focus:bg-white resize-none disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  الوصف وإرشادات المقيم الميداني (Description & Guidance)
                </label>
                <textarea
                  rows={4}
                  value={rubricNotes}
                  onChange={(e) => setRubricNotes(e.target.value)}
                  disabled={!isDraft}
                  placeholder="وصف تفصيلي للمؤشر وتوجيهات للمقيمين الميدانيين حول كيفية تطبيق سلم التقدير وفحص الشواهد..."
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--brand-ring)] focus:bg-white resize-none disabled:opacity-60"
                />
              </div>
            </div>
          )}

          {/* TAB 2: VERIFICATION TOOLS (FLEXIBLE 1-N) */}
          {activeTab === 'tools' && (
            <div className="space-y-4">
              <div className="bg-[var(--brand-soft)] border border-[var(--brand-border)] rounded-xl p-4 flex items-center justify-between gap-4">
                <div>
                  <h4 className="text-xs font-bold text-[var(--brand-text)] mb-1">
                    مرونة اختيار أدوات التحقق (Verification Tools)
                  </h4>
                  <p className="text-xs text-[var(--brand-text)] leading-relaxed">
                    يمكن تحديد أي عدد من الأدوات المعتمدة حسب طبيعة المؤشر، أو إضافة أدوات مخصصة جديدة وحفظها صراحة.
                  </p>
                </div>
                {isDraft && (
                  <button
                    type="button"
                    onClick={() => setIsToolsManagerOpen(true)}
                    className="flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white rounded-lg text-xs font-bold shadow-xs transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إدارة الأدوات ({toolsList.length})</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {toolsList.map((tool) => {
                  const isChecked = selectedTools.includes(tool.label);
                  return (
                    <div
                      key={tool.id}
                      onClick={() => toggleTool(tool.label)}
                      className={`p-4 rounded-xl border-2 transition-all cursor-pointer flex items-start gap-3 ${
                        isChecked
                          ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] shadow-sm'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      } ${!isDraft ? 'cursor-not-allowed opacity-75' : ''}`}
                    >
                      <div className="mt-0.5 text-[var(--brand-primary)]">
                        {isChecked ? (
                          <CheckSquare className="w-5 h-5 fill-amber-100" />
                        ) : (
                          <Square className="w-5 h-5 text-slate-400" />
                        )}
                      </div>
                      <div className="flex-1">
                        <div className="text-xs font-extrabold text-slate-900 mb-0.5">
                          {tool.label}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {tool.desc}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600 flex items-center justify-between">
                <span>الأدوات المحددة حالياً: <strong>{selectedTools.length}</strong> من أصل {toolsList.length} أداة</span>
                <span className="font-mono text-xs text-[var(--brand-text)] font-bold">
                  {selectedTools.length > 0 ? selectedTools.join(' • ') : 'لم يتم اختيار أي أداة بعد'}
                </span>
              </div>
            </div>
          )}

          {/* TAB 3: SCORE DESCRIPTORS */}
          {activeTab === 'descriptors' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <h4 className="text-xs font-extrabold text-slate-900">
                    واصفات سلم التقدير اللفظي (Rubric Descriptors)
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    الواصفات المعتمدة للمستويات (0: غير متوفر، 1: متحقق بدرجة ضعيفة، 2: متحقق بدرجة متوسطة، 3: متحقق / مستوفٍ)
                  </p>
                </div>

                {isDraft && onUpdateScoreDescriptors && (
                  <button
                    type="button"
                    onClick={() => setIsDescriptorsModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[var(--brand-text)] bg-[var(--brand-soft)] hover:bg-[var(--brand-soft-hover)] border border-[var(--brand-border)] rounded-lg transition-colors cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>تعديل نصوص الواصفات</span>
                  </button>
                )}
              </div>

              {/* Readonly preview of descriptors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { level: 3, label: 'متميز (3)', color: 'emerald', border: 'border-[var(--sem-success-border)]', bg: 'bg-[var(--sem-success-bg)]/50' },
                  { level: 2, label: 'متحقق (2)', color: 'blue', border: 'border-[var(--brand-border)]', bg: 'bg-[var(--brand-soft)]/50' },
                  { level: 1, label: 'متحقق جزئياً (1)', color: 'amber', border: 'border-amber-200', bg: 'bg-amber-50/50' },
                  { level: 0, label: 'غير متحقق (0)', color: 'rose', border: 'border-rose-200', bg: 'bg-rose-50/50' },
                ].map((item) => {
                  const desc = indicator.scoreDescriptors?.find(
                    (d) => (d.scoreValue ?? d.scoreLevelId) === item.level
                  );
                  return (
                    <div
                      key={item.level}
                      className={`p-3.5 rounded-xl border ${item.border} ${item.bg} flex flex-col gap-1.5`}
                    >
                      <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                        <span className="font-extrabold">{item.label}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-white/80 border border-slate-200 text-slate-600 font-mono">
                          مستوى {item.level}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                        {desc?.description || 'لا يوجد واصف مدخل لهذا المستوى بعد.'}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: EVIDENCE REQUIREMENTS (278) */}
          {activeTab === 'evidence' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-extrabold text-slate-900">
                    متطلبات الشواهد والأدلة المقننة
                  </h4>
                  <p className="text-xs text-slate-500">
                    إدارة قائمة الأدلة المحددة في الوثيقة الوطنية لهذا المؤشر
                  </p>
                </div>
              </div>

              {/* Add Evidence Form */}
              {isDraft && onAddEvidenceRequirement && (
                <form
                  onSubmit={handleAddRequirement}
                  className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newReqTitle}
                      onChange={(e) => setNewReqTitle(e.target.value)}
                      placeholder="عنوان متطلب الشاهد الجديد (مثال: محضر اجتماع لجنة التوجيه الطلابي)..."
                      className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-ring)]"
                    />

                    <label className="flex items-center gap-1.5 text-xs text-slate-700 font-semibold cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={newReqRequired}
                        onChange={(e) => setNewReqRequired(e.target.checked)}
                        className="rounded text-[var(--brand-primary)] focus:ring-[var(--brand-ring)]"
                      />
                      <span>شاهد إلزامي</span>
                    </label>

                    <button
                      type="submit"
                      disabled={isAddingReq || !newReqTitle.trim()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {isAddingReq ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                      <span>إضافة</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Requirements List */}
              <div className="space-y-2">
                {evidenceReqs.length === 0 ? (
                  <div className="text-center py-6 text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-300">
                    لا توجد متطلبات شواهد مسجلة لهذا المؤشر بعد.
                  </div>
                ) : (
                  evidenceReqs.map((req, index) => {
                    const isEditingThis = editingReqId === req.requirementId;

                    return (
                      <div
                        key={req.requirementId}
                        className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-3 text-xs"
                      >
                        {isEditingThis ? (
                          <div className="flex-1 flex items-center gap-2">
                            <input
                              type="text"
                              value={editingReqTitle}
                              onChange={(e) => setEditingReqTitle(e.target.value)}
                              className="flex-1 px-2.5 py-1 text-xs border border-[var(--brand-border)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-ring)]"
                            />
                            <label className="flex items-center gap-1 text-[11px] font-bold text-slate-700">
                              <input
                                type="checkbox"
                                checked={editingReqRequired}
                                onChange={(e) => setEditingReqRequired(e.target.checked)}
                              />
                              <span>إلزامي</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => handleSaveEditReq(req.requirementId)}
                              className="p-1 text-[var(--brand-text)] hover:bg-[var(--brand-soft-hover)] rounded"
                              title="حفظ"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingReqId(null)}
                              className="p-1 text-slate-400 hover:bg-slate-100 rounded"
                              title="إلغاء"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-2.5 flex-1 min-w-0">
                              <span className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center text-[10px] font-bold text-slate-600 shrink-0">
                                {index + 1}
                              </span>
                              <span className="font-semibold text-slate-800 truncate">
                                {req.title}
                              </span>
                              {req.required ? (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                                  إلزامي
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                                  اختياري
                                </span>
                              )}
                            </div>

                            {isDraft && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleStartEditReq(req)}
                                  className="p-1 text-slate-500 hover:text-[var(--brand-primary)] hover:bg-[var(--brand-soft-hover)] rounded"
                                  title="تعديل"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteReq(req.requirementId)}
                                  className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                                  title="حذف"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions (Explicit Save & Cancel) */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-t border-slate-200">
          <div>
            {isDraft && onDelete && (
              <>
                {showDeleteConfirm ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-rose-700 font-bold">تأكيد حذف المؤشر نهائياً؟</span>
                    <button
                      type="button"
                      onClick={handleDelete}
                      className="px-2.5 py-1 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors cursor-pointer"
                    >
                      نعم، حذف
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowDeleteConfirm(false)}
                      className="px-2.5 py-1 text-xs font-bold text-slate-600 bg-slate-200 hover:bg-slate-300 rounded-lg transition-colors cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف المؤشر</span>
                  </button>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleRequestClose}
              disabled={isSaving}
              className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
            >
              إلغاء والتراجع
            </button>

            {isDraft && (
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="inline-flex items-center gap-2 px-6 py-2 text-xs font-bold text-white bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-hover)] hover:from-[var(--brand-primary)] hover:to-[var(--brand-primary-hover)] rounded-xl shadow-md shadow-amber-600/20 transition-all cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جاري الحفظ...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>حفظ التعديلات</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

      </div>

      {/* Edit Score Descriptors Modal */}
      {isDescriptorsModalOpen && onUpdateScoreDescriptors && (
        <EditScoreDescriptorsModal
          isOpen={isDescriptorsModalOpen}
          indicatorCode={indicator.code}
          indicatorName={indicator.name}
          descriptors={indicator.scoreDescriptors}
          onClose={() => setIsDescriptorsModalOpen(false)}
          onSave={async (descriptors: UpdateScoreDescriptorItem[]) => {
            await onUpdateScoreDescriptors(indicator.indicatorId, descriptors);
          }}
        />
      )}
      {/* Verification Tools Manager Modal */}
      {isToolsManagerOpen && (
        <VerificationToolsManagerModal
          isOpen={isToolsManagerOpen}
          onClose={() => setIsToolsManagerOpen(false)}
          onToolsUpdated={fetchDynamicTools}
        />
      )}
    </div>
  );
};
