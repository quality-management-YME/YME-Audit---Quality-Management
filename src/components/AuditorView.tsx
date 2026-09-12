import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  SMARTObjective,
  AuditPeriod,
  DepartmentName,
  SubmissionType,
  RatingOption,
  FormattingEvaluation,
  ContentEvaluation,
  QuadrimestreControl
} from '../types';
import {
  FORMATTING_MAIN_CRITERIA,
  CONTENT_MAIN_CRITERIA,
  calculateFormattingScore,
  calculateContentScore,
  calculateFinalDocumentScore
} from '../data/formatRules';
import {
  computeDepartmentMetrics,
  getPeriodExpectedTarget
} from '../utils/auditCalculations';
import { evaluateObjectiveTimeline } from '../utils/auditEvaluationEngine';
import {
  ShieldCheck,
  FileCheck,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  Printer,
  Building2,
  Shuffle,
  AlertCircle,
  MessageSquare,
  Sparkles,
  Info,
  Check,
  Lock,
  Unlock,
  Pencil,
  Percent,
  FileText,
  Link2,
  Layers
} from 'lucide-react';
import { exportPeriodObjectivesToExcel } from '../utils/excelExporter';
import { GoogleDocModal } from './GoogleDocModal';

interface AuditorViewProps {
  objectives: SMARTObjective[];
  selectedDept: DepartmentName;
  selectedPeriod: AuditPeriod;
  quadrimestres?: QuadrimestreControl[];
  onToggleSubmissionsLock?: (period: AuditPeriod, locked: boolean) => void;
  isAuditConcluded?: boolean;
  onUpdateSubmissionType: (objId: string, period: AuditPeriod, type: SubmissionType) => void;
  onUpdateActivityMetric: (objId: string, period: AuditPeriod, increment: number) => void;
  onUnlockAudit?: (objId: string, period: AuditPeriod) => void;
  onSaveUnifiedAudit?: (
    objId: string,
    period: AuditPeriod,
    formatEval: FormattingEvaluation,
    contentEval: ContentEvaluation,
    isSampled: boolean
  ) => void;
  onSaveFormattingAudit: (objId: string, period: AuditPeriod, evalData: FormattingEvaluation) => void;
  onSaveContentAudit: (objId: string, period: AuditPeriod, evalData: ContentEvaluation, isSampled: boolean) => void;
  onSampleRandom25: () => void;
  onConcludeAudit: (dept: DepartmentName, period: AuditPeriod) => void;
  onReopenAudit?: (dept: DepartmentName, period: AuditPeriod) => void;
}

export const AuditorView: React.FC<AuditorViewProps> = ({
  objectives,
  selectedDept,
  selectedPeriod,
  quadrimestres,
  onToggleSubmissionsLock,
  isAuditConcluded = false,
  onUpdateSubmissionType,
  onUpdateActivityMetric,
  onUnlockAudit,
  onSaveUnifiedAudit,
  onSaveFormattingAudit,
  onSaveContentAudit,
  onSampleRandom25,
  onConcludeAudit,
  onReopenAudit
}) => {
  // Current active step in Auditor flow (1 to 4)
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [savedDocToast, setSavedDocToast] = useState<string | null>(null);
  const [isGoogleDocModalOpen, setIsGoogleDocModalOpen] = useState<boolean>(false);

  // Local editing & lock state
  const [unlockedActivities, setUnlockedActivities] = useState<Record<string, boolean>>({});
  const [activityValues, setActivityValues] = useState<Record<string, number>>({});
  const [unlockedDocs, setUnlockedDocs] = useState<Record<string, boolean>>({});

  // Expanded accordion sections for criteria details
  const [expandedDetails, setExpandedDetails] = useState<Record<string, boolean>>({});

  const toggleDetails = (critId: string) => {
    setExpandedDetails((prev) => ({ ...prev, [critId]: !prev[critId] }));
  };

  // Filter department objectives strictly belonging to the responsible department (memoized)
  const deptObjectives = useMemo(() => {
    return objectives.filter((obj) => obj.primaryDepartment === selectedDept);
  }, [objectives, selectedDept]);

  const isSubmissionsLocked = Boolean(
    quadrimestres?.find((q) => q.period === selectedPeriod)?.submissionsLocked ||
    quadrimestres?.find((q) => q.period === selectedPeriod)?.locked
  );

  // Submitted objectives ONLY (must have valid non-empty evidence link) (memoized)
  const submittedObjectives = useMemo(() => {
    return deptObjectives.filter((obj) => {
      const link = obj.submissions?.[selectedPeriod]?.evidenceLink;
      return typeof link === 'string' && link.trim() !== '';
    });
  }, [deptObjectives, selectedPeriod]);

  // Active objectives in Step 3 for unified audit ("Documento Elegível")
  const eligibleDocObjectives = useMemo(() => {
    return submittedObjectives.filter(
      (obj) => obj.submissions?.[selectedPeriod]?.submissionType === 'Documento Elegível'
    );
  }, [submittedObjectives, selectedPeriod]);

  // Automatic initial 25% sampling if not already sampled
  const samplingAttemptedRef = useRef(false);
  useEffect(() => {
    if (eligibleDocObjectives.length > 0) {
      const hasAnySampled = eligibleDocObjectives.some(
        (o) => o.submissions?.[selectedPeriod]?.isSampledForContent
      );
      if (!hasAnySampled && !samplingAttemptedRef.current) {
        samplingAttemptedRef.current = true;
        onSampleRandom25();
      }
    }
  }, [eligibleDocObjectives.length, selectedPeriod, onSampleRandom25]);

  const [activeDocId, setActiveDocId] = useState<string>('');

  // Keep activeDocId strictly aligned with eligibleDocObjectives (never select an activity)
  useEffect(() => {
    if (eligibleDocObjectives.length > 0) {
      if (!activeDocId || !eligibleDocObjectives.some((o) => o.id === activeDocId)) {
        setActiveDocId(eligibleDocObjectives[0].id);
      }
    } else {
      setActiveDocId('');
    }
  }, [eligibleDocObjectives, activeDocId]);

  // activeDocObj is strictly from eligibleDocObjectives ONLY
  const activeDocObj = useMemo(() => {
    if (eligibleDocObjectives.length === 0) return null;
    return eligibleDocObjectives.find((o) => o.id === activeDocId) || eligibleDocObjectives[0];
  }, [eligibleDocObjectives, activeDocId]);

  const activeSub = activeDocObj?.submissions?.[selectedPeriod];

  // Check if active document is locked
  const isDocLocked = Boolean(
    activeSub?.finalDocumentScore !== undefined &&
    activeSub?.isLocked !== false &&
    !unlockedDocs[activeDocObj?.id || '']
  );

  // Formatting state for active doc (criteriaId -> { rating, comment, partialPercentage })
  const [formattingRatings, setFormattingRatings] = useState<
    Record<string, { rating: RatingOption; comment?: string; partialPercentage?: number; partialScore?: number }>
  >(activeSub?.formattingEvaluation?.criteria || {});

  // Content state for active doc (criteriaId -> { rating, comment, partialPercentage })
  const [contentRatings, setContentRatings] = useState<
    Record<string, { rating: RatingOption; comment?: string; partialPercentage?: number; partialScore?: number }>
  >(activeSub?.contentEvaluation?.criteria || {});

  // Synchronize ratings when active document, department, or period changes
  const lastActiveKeyRef = useRef('');
  useEffect(() => {
    const key = `${selectedDept}_${selectedPeriod}_${activeDocId}_${activeSub?.evaluatedAt || ''}_${activeSub?.finalDocumentScore ?? ''}`;
    if (lastActiveKeyRef.current !== key) {
      lastActiveKeyRef.current = key;
      if (activeSub) {
        setFormattingRatings((activeSub.formattingEvaluation?.criteria as any) || {});
        setContentRatings((activeSub.contentEvaluation?.criteria as any) || {});
      } else {
        setFormattingRatings({});
        setContentRatings({});
      }
    }
  }, [activeDocId, selectedDept, selectedPeriod, activeSub?.evaluatedAt, activeSub?.finalDocumentScore]);

  // Validation: Check if formatting criteria are complete for active doc
  const formatValidation = useMemo(() => {
    return calculateFormattingScore(formattingRatings);
  }, [formattingRatings]);

  // Validation: Check if content criteria are complete for active doc (if sampled)
  const isSampledForContent = activeSub?.isSampledForContent || false;
  const contentValidation = useMemo(() => {
    return calculateContentScore(contentRatings);
  }, [contentRatings]);

  const isDocEvaluationComplete = useMemo(() => {
    if (!formatValidation.complete) return false;
    if (isSampledForContent && !contentValidation.complete) return false;
    return true;
  }, [formatValidation.complete, isSampledForContent, contentValidation.complete]);

  const currentFinalDocScore = useMemo(() => {
    if (!isDocEvaluationComplete) return null;
    return calculateFinalDocumentScore(
      formatValidation.score,
      contentValidation.score,
      isSampledForContent
    );
  }, [isDocEvaluationComplete, formatValidation.score, contentValidation.score, isSampledForContent]);

  // Update formatting rating
  const handleFormatChange = (critId: string, rating: RatingOption, comment?: string, partialPct?: number) => {
    setFormattingRatings((prev) => {
      const current = prev[critId];
      const effectivePartial = partialPct !== undefined 
        ? partialPct 
        : (current?.partialPercentage !== undefined ? current.partialPercentage : 50);

      return {
        ...prev,
        [critId]: {
          rating,
          comment: comment !== undefined ? comment : (current?.comment || ''),
          partialPercentage: rating === 'Parcial' ? effectivePartial : undefined
        }
      };
    });
  };

  // Update content rating
  const handleContentChange = (critId: string, rating: RatingOption, comment?: string, partialPct?: number) => {
    setContentRatings((prev) => {
      const current = prev[critId];
      const effectivePartial = partialPct !== undefined 
        ? partialPct 
        : (current?.partialPercentage !== undefined ? current.partialPercentage : 50);

      return {
        ...prev,
        [critId]: {
          rating,
          comment: comment !== undefined ? comment : (current?.comment || ''),
          partialPercentage: rating === 'Parcial' ? effectivePartial : undefined
        }
      };
    });
  };

  // Save unified audit for current active document
  const handleSaveUnifiedAudit = () => {
    if (!activeDocObj || !isDocEvaluationComplete) return;

    const formatEval: FormattingEvaluation = {
      criteria: formattingRatings,
      score: formatValidation.score,
      evaluatedAt: new Date().toISOString(),
      evaluator: 'Auditor QM'
    };

    const contentEval: ContentEvaluation = {
      criteria: contentRatings,
      score: isSampledForContent ? contentValidation.score : 0,
      evaluatedAt: new Date().toISOString(),
      evaluator: 'Auditor QM'
    };

    const targetId = activeDocObj.id;

    if (onSaveUnifiedAudit) {
      onSaveUnifiedAudit(
        targetId,
        selectedPeriod,
        formatEval,
        contentEval,
        isSampledForContent
      );
    } else {
      onSaveFormattingAudit(targetId, selectedPeriod, formatEval);
      if (isSampledForContent) {
        onSaveContentAudit(targetId, selectedPeriod, contentEval, true);
      }
    }

    setUnlockedDocs((prev) => ({ ...prev, [targetId]: false }));
    setSavedDocToast(targetId);
    setTimeout(() => {
      setSavedDocToast((prev) => (prev === targetId ? null : prev));
    }, 4000);
  };

  // CSV Export for Step 4
  const handleExportCSV = () => {
    const headers = [
      '# Dimensão Estratégica',
      'Dimensão Estratégica',
      '# Pilar',
      'Pilar',
      '# Área-Chave',
      'Área-Chave',
      '# Área de Responsabilidade',
      'Área de Responsabilidade',
      '# Objetivos',
      'Objetivos',
      'Periodicidade',
      'Tipo de Atividade',
      'Resultado Chave',
      'Auditoria #1 (Março)',
      'Estado',
      'Auditoria #2 (Junho)',
      'Estado',
      'Auditoria #3 (Outubro)',
      'Estado',
      'Auditoria #4 (Dezembro)',
      'Estado',
      'Responsável'
    ];

    const escapeCsv = (str: any) => {
      const val = String(str ?? '').replace(/"/g, '""');
      return `"${val}"`;
    };

    const rows = deptObjectives.map((o) => {
      const timeline = evaluateObjectiveTimeline(o);
      return [
        escapeCsv(o.dimensaoCode || 'A'),
        escapeCsv(o.dimensaoEstrategica),
        escapeCsv(o.pilarCode || 'A.1'),
        escapeCsv(o.pilar),
        escapeCsv(o.areaChaveCode || 'A.1.1'),
        escapeCsv(o.areaChave),
        escapeCsv(o.areaRespCode || 'A.1.1.1'),
        escapeCsv(o.areaResponsabilidade),
        escapeCsv(o.objetivoCode || o.id),
        escapeCsv(o.title),
        escapeCsv(o.periodicidade),
        escapeCsv(o.tipoAtividade),
        escapeCsv(o.resultadoChave),
        escapeCsv(timeline.q1Achieved),
        escapeCsv(timeline.q1Status),
        escapeCsv(timeline.q2Achieved),
        escapeCsv(timeline.q2Status),
        escapeCsv(timeline.q3Achieved),
        escapeCsv(timeline.q3Status),
        escapeCsv(timeline.finalAchieved),
        escapeCsv(timeline.finalStatus),
        escapeCsv(o.responsavel || `${o.primaryDepartment}R`)
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Plano_Atividades_Auditoria_${selectedDept.replace(/\s+/g, '_')}_${selectedPeriod}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const deptMetrics = computeDepartmentMetrics(objectives, selectedDept);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 font-sans">
      
      {/* Top Banner */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#0f172a] via-[#151e33] to-[#1e293b] text-white p-6 sm:p-8 rounded-3xl shadow-xl border border-slate-800/80 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="absolute top-0 right-0 w-80 h-80 bg-[#ff6ef6]/5 rounded-full blur-3xl pointer-events-none -mr-16 -mt-16" />
        <div className="relative z-10 space-y-2">
          <div className="flex items-center gap-2">
            <span className="bg-[#ff6ef6] text-[#0f172a] font-black text-xs uppercase tracking-wider px-3 py-1 rounded-full shadow-sm">
              Auditor QM
            </span>
            <span className="text-xs text-slate-300 font-bold uppercase tracking-wider bg-slate-800/80 px-3 py-1 rounded-full border border-slate-700/80">
              Equipa de Quality Management YME
            </span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white uppercase font-display">
            Fluxo Sequencial de Auditoria — {selectedDept} ({selectedPeriod})
          </h2>
          <p className="text-xs sm:text-sm text-slate-300">
            Processo de auditoria técnica estruturado em 4 passos conforme a metodologia oficial YME.
          </p>
        </div>
      </div>

      {/* Audit Concluded Top Protection Banner */}
      {isAuditConcluded && (
        <div className="bg-emerald-950/90 text-white p-5 rounded-3xl border-2 border-emerald-500/80 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-4 animate-fadeIn">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold shrink-0 border border-emerald-500/30">
              <Lock className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-emerald-400">Auditoria Concluída e Trancada</span>
                <span className="bg-emerald-900 text-emerald-200 text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-emerald-700">Modo Protegido</span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                A auditoria de <strong>{selectedDept}</strong> ({selectedPeriod}) está trancada para evitar edições acidentais. Podes navegar pelas etapas, consultar notas e gerar o relatório oficial.
              </p>
            </div>
          </div>
          {onReopenAudit && (
            <button
              type="button"
              onClick={() => onReopenAudit(selectedDept, selectedPeriod)}
              className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider rounded-xl flex items-center gap-2 cursor-pointer shadow-md transition-all shrink-0"
            >
              <Pencil className="w-4 h-4 text-slate-950" />
              <span>Reabrir Auditoria para Edição</span>
            </button>
          )}
        </div>
      )}

      {/* Sequential 4-Step Navigation Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { num: 1, title: '1. Pré-Triagem', desc: 'Documento vs Atividade' },
          { num: 2, title: '2. Atividades & Metas', desc: 'Cálculo de Incremento' },
          { num: 3, title: '3. Documentos Elegíveis', desc: 'Formatação + Conteúdo' },
          { num: 4, title: '4. Dashboard & Relatório', desc: 'Resultados & Exportação' }
        ].map((s) => (
          <button
            key={s.num}
            type="button"
            onClick={() => setStep(s.num as any)}
            className={`p-5 rounded-2xl text-left transition-all cursor-pointer border ${
              step === s.num
                ? 'bg-[#0f172a] text-white border-l-4 border-l-[#ff6ef6] border-slate-700 shadow-md'
                : 'bg-white text-slate-800 border-slate-200/80 hover:border-slate-300 shadow-xs'
            }`}
          >
            <span className={`text-[10px] font-black uppercase tracking-wider block ${step === s.num ? 'text-[#ff6ef6]' : 'text-slate-400'}`}>
              PASSO {s.num}
            </span>
            <h3 className="font-extrabold text-xs uppercase tracking-tight mt-1">
              {s.title}
            </h3>
            <p className={`text-[11px] mt-0.5 ${step === s.num ? 'text-slate-300' : 'text-slate-500'}`}>
              {s.desc}
            </p>
          </button>
        ))}
      </div>

      {/* Empty Callout */}
      {submittedObjectives.length === 0 ? (
        <div className="bg-white p-10 border border-slate-200/80 rounded-3xl text-center space-y-6 shadow-xs">
          <div className="w-16 h-16 rounded-3xl bg-pink-50 text-[#ff6ef6] flex items-center justify-center mx-auto shadow-xs">
            <Building2 className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-lg font-black text-[#0f172a] uppercase">
              Nenhuma Submissão Registada para {selectedDept} ({selectedPeriod})
            </h3>
            <p className="text-xs text-slate-500 max-w-lg mx-auto">
              O auditado ainda não submeteu evidências para este departamento no quadrimestre selecionado.
            </p>
          </div>

          {/* Submission Lock Control */}
          <div className="max-w-md mx-auto p-4 bg-slate-50/80 border border-slate-200/80 rounded-2xl flex items-center justify-between gap-3 text-left">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 block">
                Submissões do Auditado ({selectedPeriod})
              </span>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                {isSubmissionsLocked ? 'Período atualmente bloqueado' : 'Período aberto para submissões'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onToggleSubmissionsLock?.(selectedPeriod, !isSubmissionsLocked)}
              className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all shadow-xs cursor-pointer ${
                isSubmissionsLocked
                  ? 'bg-white hover:bg-slate-100 text-slate-800 border border-slate-200'
                  : 'bg-[#0f172a] hover:bg-slate-900 text-white border border-[#ff6ef6]'
              }`}
            >
              <Lock className="w-3.5 h-3.5 text-[#ff6ef6]" />
              <span>{isSubmissionsLocked ? 'Desbloquear' : 'Bloquear Submissões'}</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* ========================================== */}
          {/* PASSO 1: PRÉ-TRIAGEM DE ELEGIBILIDADE */}
          {/* ========================================== */}
          {step === 1 && (
            <div className="bg-white p-6 sm:p-8 border border-slate-200/80 rounded-3xl shadow-xs space-y-6">
              
              {/* Prominent Submissions Lock Action in Pre-Triagem */}
              <div className="p-5 bg-slate-50/80 border-2 border-pink-200/80 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-black uppercase tracking-wider text-[#0f172a]">
                      Estado de Submissões do Auditado ({selectedPeriod}):
                    </span>
                    <span className={`px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider ${
                      isSubmissionsLocked ? 'bg-rose-100 text-rose-800 border border-rose-300' : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    }`}>
                      {isSubmissionsLocked ? '🔒 Submissões Bloqueadas' : '🔓 Submissões Abertas'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {isSubmissionsLocked
                      ? 'O auditado está impedido de adicionar novas evidências ou editar submissões neste quadrimestre.'
                      : 'Bloqueia o período para garantir que nenhuma evidência é alterada pelo auditado durante a auditoria.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleSubmissionsLock?.(selectedPeriod, !isSubmissionsLocked)}
                  className={`px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all shadow-sm cursor-pointer shrink-0 ${
                    isSubmissionsLocked
                      ? 'bg-white hover:bg-slate-100 text-slate-800 border border-slate-300'
                      : 'bg-[#0f172a] hover:bg-slate-900 text-white border-2 border-[#ff6ef6]'
                  }`}
                >
                  <Lock className={`w-4 h-4 ${isSubmissionsLocked ? 'text-slate-600' : 'text-[#ff6ef6]'}`} />
                  <span>{isSubmissionsLocked ? 'Desbloquear Submissões' : 'Bloquear Submissões do Auditado'}</span>
                </button>
              </div>

              <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-extrabold text-[#ff6ef6] uppercase tracking-wider block">
                    PASSO 1 DE 4: TRIAGEM DE SUBMISSÕES
                  </span>
                  <h3 className="text-lg sm:text-xl font-black text-[#0f172a] uppercase mt-0.5">
                    Classificação de Elegibilidade ({submittedObjectives.length} Itens Submetidos)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Classifica cada submissão como "Documento Elegível" (requer auditoria formal) ou "Atividade Simples / Meta".
                  </p>
                </div>
              </div>

              {/* Submissions List */}
              <div className="space-y-4">
                {submittedObjectives.map((obj) => {
                  const sub = obj.submissions?.[selectedPeriod];
                  const currentType = sub?.submissionType || (obj.tipoAtividade === 'Documento' ? 'Documento Elegível' : 'Atividade Simples');

                  return (
                    <div key={obj.id} className="p-5 sm:p-6 bg-slate-50/80 border border-slate-200/80 rounded-2xl space-y-3.5 hover:shadow-xs transition-all">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="space-y-2 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-black text-xs bg-[#0f172a] text-[#ff6ef6] px-2.5 py-0.5 rounded-md shadow-xs">
                              {obj.id}
                            </span>
                            <span className="text-xs font-bold uppercase text-slate-500">
                              {obj.areaResponsabilidade}
                            </span>
                          </div>

                          <h4 className="font-bold text-sm text-[#0f172a]">
                            {obj.title}
                          </h4>

                          {sub?.evidenceLink && (
                            <a
                              href={sub.evidenceLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#ff6ef6] hover:text-pink-600 underline text-xs font-bold inline-flex items-center gap-1.5 bg-pink-50/50 px-3 py-1 rounded-lg border border-pink-200/60"
                            >
                              <Link2 className="w-3.5 h-3.5" />
                              <span>Abrir Evidência Submetida</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}

                          {/* AUDITADO COMMENT DISPLAY */}
                          {typeof sub?.notes === 'string' && sub.notes.trim() !== '' && (
                            <div className="mt-2.5 p-3.5 bg-blue-50/80 border-l-4 border-blue-600 rounded-r-xl text-xs text-slate-800 space-y-1">
                              <span className="font-bold text-blue-900 uppercase tracking-wider text-xs flex items-center gap-1.5">
                                <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                                Comentário do Auditado:
                              </span>
                              <p className="italic font-medium text-slate-700 leading-relaxed">
                                "{sub.notes}"
                              </p>
                            </div>
                          )}
                        </div>

                        {/* Classification Buttons */}
                        <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
                          <button
                            type="button"
                            disabled={isAuditConcluded}
                            onClick={() => onUpdateSubmissionType(obj.id, selectedPeriod, 'Documento Elegível')}
                            className={`px-4 py-2 text-xs font-bold uppercase tracking-wider border rounded-xl transition-all ${
                              isAuditConcluded ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
                            } ${
                              currentType === 'Documento Elegível'
                                ? 'bg-[#0f172a] text-[#ff6ef6] border-[#ff6ef6] shadow-sm font-black'
                                : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            Documento Elegível
                          </button>

                          <button
                            type="button"
                            disabled={isAuditConcluded}
                            onClick={() => onUpdateSubmissionType(obj.id, selectedPeriod, 'Atividade Simples')}
                            className={`px-4 py-2 text-xs font-bold uppercase tracking-wider border rounded-xl transition-all ${
                              isAuditConcluded ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
                            } ${
                              currentType === 'Atividade Simples'
                                ? 'bg-[#0f172a] text-[#ff6ef6] border-[#ff6ef6] shadow-sm font-black'
                                : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            Atividade / Meta
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Bottom Navigation */}
              <div className="pt-5 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="bg-[#ff6ef6] hover:bg-pink-400 active:bg-pink-500 text-[#0b1220] font-black uppercase text-xs px-8 py-3.5 tracking-wider rounded-xl flex items-center gap-2 transition-all shadow-md cursor-pointer"
                >
                  <span>Próximo Passo: Avaliação de Atividades (Passo 2)</span>
                  <ArrowRight className="w-4 h-4 text-[#0b1220]" />
                </button>
              </div>
            </div>
          )}

          {/* ========================================== */}
          {/* PASSO 2: AVALIAÇÃO DE ATIVIDADES E METAS */}
          {/* ========================================== */}
          {step === 2 && (
            <div className="bg-white p-6 sm:p-8 border border-slate-200/80 rounded-3xl shadow-xs space-y-6">
              <div className="border-b border-slate-100 pb-4">
                <span className="text-xs font-extrabold text-[#ff6ef6] uppercase tracking-wider block">
                  PASSO 2 DE 4
                </span>
                <h3 className="text-lg sm:text-xl font-black text-[#0f172a] uppercase mt-0.5">
                  Auditoria de Atividades & Metas Diretas
                </h3>
              </div>

              {submittedObjectives.filter(
                (obj) => obj.submissions?.[selectedPeriod]?.submissionType === 'Atividade Simples'
              ).length === 0 ? (
                <div className="p-10 text-center bg-slate-50/80 border border-slate-200/80 rounded-2xl">
                  <p className="text-xs text-slate-600 font-bold uppercase tracking-wider">
                    Nenhuma Atividade Simples identificada no Passo 1 (Pré-Triagem) para este departamento.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {submittedObjectives
                    .filter(
                      (obj) => obj.submissions?.[selectedPeriod]?.submissionType === 'Atividade Simples'
                    )
                    .map((obj) => {
                      const sub = obj.submissions?.[selectedPeriod];
                      const isActLocked = isAuditConcluded || Boolean(sub?.isLocked === true && !unlockedActivities[obj.id]);
                      const currentIncrement = activityValues[obj.id] !== undefined
                        ? activityValues[obj.id]
                        : (sub?.incrementAchieved ?? 0);

                      const periodicidade = obj.periodicidade || 'Anual';
                      const expectedTarget = getPeriodExpectedTarget(obj, selectedPeriod);
                      const periodCompliance = expectedTarget > 0 ? Math.min(100, Math.round((currentIncrement / expectedTarget) * 100)) : 100;
                      const isAnual = periodicidade === 'Anual' || (!periodicidade.includes('Quadrimestral') && !periodicidade.includes('Mensal') && !periodicidade.includes('Semestral'));
                      const timeline = evaluateObjectiveTimeline(obj);
                      
                      // Calculate prior accumulated progress strictly from previous period
                      let prevProgressPct = 0;
                      if (selectedPeriod === 'Q2') prevProgressPct = timeline.q1Percentage;
                      else if (selectedPeriod === 'Q3') prevProgressPct = timeline.q2Percentage;
                      else if (selectedPeriod === 'Final') prevProgressPct = timeline.q3Percentage;

                      // Calculate increment percentage for current period
                      const meta = obj.resultadoChave > 0 ? obj.resultadoChave : 1;
                      let incPct = 0;
                      if (isAnual) {
                        if (meta === 1) {
                          incPct = currentIncrement <= 1 && currentIncrement > 0 ? Math.round(currentIncrement * 100) : Math.round(currentIncrement);
                        } else {
                          incPct = Math.round((currentIncrement / meta) * 100);
                        }
                      } else {
                        incPct = expectedTarget > 0 ? Math.round((currentIncrement / expectedTarget) * 100) : 100;
                      }

                      const newCalculatedProgress = isAnual ? prevProgressPct + incPct : incPct;

                      return (
                        <div key={obj.id} className="p-5 sm:p-6 bg-slate-50/80 border border-slate-200/80 rounded-2xl space-y-4 hover:shadow-xs transition-all">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="space-y-2 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono font-black text-xs bg-[#0f172a] text-[#ff6ef6] px-2.5 py-0.5 rounded-md shadow-xs">
                                  {obj.id}
                                </span>
                                <span className={`text-xs font-black uppercase px-2.5 py-0.5 rounded-full border ${
                                  periodicidade === 'Mensal'
                                    ? 'bg-indigo-50 text-indigo-900 border-indigo-200'
                                    : periodicidade === 'Quadrimestral'
                                    ? 'bg-pink-50 text-pink-900 border-pink-200'
                                    : 'bg-slate-100 text-slate-800 border-slate-300'
                                }`}>
                                  Periodicidade: {periodicidade}
                                </span>
                                {isAnual && newCalculatedProgress > 100 && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-900 px-2.5 py-0.5 rounded-full border border-emerald-300">
                                    <Sparkles className="w-3 h-3 text-emerald-600" />
                                    Superação ({newCalculatedProgress}%)
                                  </span>
                                )}
                                {isActLocked && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 px-2.5 py-0.5 rounded-full border border-amber-300">
                                    <Lock className="w-3 h-3 text-amber-700" />
                                    Bloqueado
                                  </span>
                                )}
                              </div>
                              <h4 className="font-bold text-sm text-[#0f172a]">
                                {obj.title}
                              </h4>

                              {sub?.evidenceLink && (
                                <a
                                  href={sub.evidenceLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[#ff6ef6] hover:text-pink-600 underline text-xs font-bold inline-flex items-center gap-1.5 bg-pink-50/50 px-3 py-1 rounded-lg border border-pink-200/60"
                                >
                                  <Link2 className="w-3.5 h-3.5" />
                                  <span>Abrir Evidência Submetida</span>
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}

                              {/* AUDITADO COMMENT DISPLAY */}
                              {typeof sub?.notes === 'string' && sub.notes.trim() !== '' ? (
                                <div className="mt-2.5 p-3.5 bg-blue-50/90 border-l-4 border-blue-600 rounded-r-xl text-xs text-slate-800 space-y-1">
                                  <span className="font-bold text-blue-900 uppercase tracking-wider text-xs flex items-center gap-1.5">
                                    <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                                    Comentário do Auditado:
                                  </span>
                                  <p className="italic font-medium text-slate-700 leading-relaxed">
                                    "{sub.notes}"
                                  </p>
                                </div>
                              ) : (
                                <div className="mt-2 p-2.5 bg-slate-100/80 border-l-4 border-slate-300 rounded-r-xl text-xs text-slate-500">
                                  <span className="font-bold text-slate-600 uppercase tracking-wider text-[11px] flex items-center gap-1">
                                    <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                                    Sem comentário submetido.
                                  </span>
                                </div>
                              )}
                            </div>

                            <div className="shrink-0 flex items-center gap-2 self-start sm:self-auto">
                              <span className={`text-xs font-black px-3.5 py-1.5 uppercase tracking-wider rounded-xl ${
                                (isAnual ? newCalculatedProgress : periodCompliance) >= 100
                                  ? 'text-emerald-700 bg-emerald-100 border border-emerald-300'
                                  : (isAnual ? newCalculatedProgress : periodCompliance) >= 60
                                  ? 'text-amber-800 bg-amber-100 border border-amber-300'
                                  : 'text-rose-700 bg-rose-100 border border-rose-300'
                              }`}>
                                {isAnual ? `${newCalculatedProgress}% Progresso Acumulado` : `${periodCompliance}% Cumprimento (${selectedPeriod})`}
                              </span>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs bg-white p-4 border border-slate-200/80 rounded-2xl items-center shadow-xs">
                            <div>
                              <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                                Meta Total
                              </span>
                              <span className="font-black text-[#0f172a] text-sm font-mono">
                                {obj.resultadoChave}
                              </span>
                            </div>

                            {isAnual ? (
                              <div>
                                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                                  Progresso Atual
                                </span>
                                <span className="font-black text-[#0f172a] text-sm font-mono">
                                  {newCalculatedProgress}%
                                </span>
                              </div>
                            ) : (
                              <div>
                                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                                  Previsto no {selectedPeriod}
                                </span>
                                <span className="font-black text-[#0f172a] text-sm font-mono">
                                  {expectedTarget} {periodicidade === 'Mensal' ? 'ações / meses' : 'ação'}
                                </span>
                              </div>
                            )}

                            <div>
                              <label className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider mb-1">
                                Incremento Realizado ({selectedPeriod})
                              </label>
                              {isActLocked ? (
                                <div className="flex items-center justify-between bg-slate-100 border border-slate-200 rounded-xl px-3 py-2">
                                  <span className="font-black text-[#0f172a] text-xs font-mono">
                                    {currentIncrement} {isAnual && meta === 1 && currentIncrement <= 1 && currentIncrement > 0 ? `(${Math.round(currentIncrement * 100)}%)` : ''}
                                  </span>
                                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                                </div>
                              ) : (
                                <div className="space-y-1">
                                  <input
                                    type="number"
                                    step={isAnual && meta === 1 ? "0.01" : "1"}
                                    min="0"
                                    value={currentIncrement}
                                    onChange={(e) => {
                                      const val = e.target.value === '' ? 0 : Number(e.target.value);
                                      setActivityValues((prev) => ({
                                        ...prev,
                                        [obj.id]: isNaN(val) ? 0 : Math.max(0, val)
                                      }));
                                    }}
                                    className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:border-[#ff6ef6] focus:ring-2 focus:ring-[#ff6ef6]/20 outline-none w-full transition-all"
                                  />
                                  {isAnual && (
                                    <span className="text-[10px] text-emerald-700 font-bold block">
                                      +{incPct}% no {selectedPeriod}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="flex flex-col justify-center space-y-1">
                              <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                                Ação / Estado
                              </span>
                              {isAuditConcluded ? (
                                <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-slate-500 bg-slate-100 border border-slate-200 rounded-xl py-2 px-3">
                                  <Lock className="w-3 h-3" />
                                  <span>Bloqueado</span>
                                </div>
                              ) : isActLocked ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (onUnlockAudit) onUnlockAudit(obj.id, selectedPeriod);
                                    setUnlockedActivities((prev) => ({ ...prev, [obj.id]: true }));
                                    setActivityValues((prev) => ({ ...prev, [obj.id]: currentIncrement }));
                                  }}
                                  className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold uppercase text-[11px] tracking-wider rounded-xl border border-amber-300 flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-xs"
                                >
                                  <Pencil className="w-3 h-3 text-amber-700" />
                                  <span>Editar</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onUpdateActivityMetric(obj.id, selectedPeriod, currentIncrement);
                                    setUnlockedActivities((prev) => ({ ...prev, [obj.id]: false }));
                                  }}
                                  className="px-3.5 py-2 bg-[#0f172a] hover:bg-slate-900 text-white font-bold uppercase text-[11px] tracking-wider rounded-xl border border-[#ff6ef6] flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-xs"
                                >
                                  <Check className="w-3 h-3 text-[#ff6ef6]" />
                                  <span>Guardar Avaliação</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {periodicidade === 'Mensal' && (
                            <p className="text-xs text-slate-500 font-medium italic">
                              💡 Regra Mensal (3 meses por auditoria): 1 ação = 33% | 2 ações = 67% | 3 ações = 100% no período auditado.
                            </p>
                          )}
                          {(periodicidade === 'Quadrimestral' || periodicidade === 'Trimestral') && (
                            <p className="text-xs text-slate-500 font-medium italic">
                              💡 Regra Quadrimestral: Cada quadrimestre é avaliado de forma independente contra a meta. A Coluna 21 acumula a média dos 3 períodos do ano.
                            </p>
                          )}
                          {periodicidade === 'Semestral' && (
                            <p className="text-xs text-slate-500 font-medium italic">
                              💡 Regra Semestral: Cada semestre é avaliado de forma independente. A Coluna 21 acumula a proporção anual (2 semestres).
                            </p>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}

              {/* Sequential Navigation */}
              <div className="pt-5 border-t border-slate-100 flex justify-between items-center flex-wrap gap-4">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="bg-slate-100 hover:bg-slate-200 text-[#0f172a] font-bold uppercase text-xs px-6 py-3 tracking-wider flex items-center gap-2 border border-slate-200 rounded-xl cursor-pointer transition-all"
                >
                  <ArrowLeft className="w-4 h-4 text-[#0f172a]" />
                  <span>Voltar ao Passo 1</span>
                </button>

                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="bg-[#ff6ef6] hover:bg-pink-400 active:bg-pink-500 text-[#0b1220] font-black uppercase text-xs px-8 py-3.5 tracking-wider rounded-xl flex items-center gap-2 transition-all shadow-md cursor-pointer"
                >
                  <span>Próximo Passo: Avaliação de Documentos (Passo 3)</span>
                  <ArrowRight className="w-4 h-4 text-[#0b1220]" />
                </button>
              </div>
            </div>
          )}

          {/* ========================================== */}
          {/* PASSO 3: AVALIAÇÃO UNIFICADA DE DOCUMENTOS */}
          {/* ========================================== */}
          {step === 3 && (
            <div className="bg-white p-6 sm:p-7 border border-slate-200/80 rounded-3xl shadow-xs space-y-6">
              <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-[11px] font-black text-[#ff6ef6] uppercase tracking-widest block">
                    PASSO 3 DE 4
                  </span>
                  <h3 className="text-xl font-black text-[#0f172a] tracking-tight mt-0.5">
                    Auditoria de Formatação (4 Critérios) e Conteúdo (5 Critérios)
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={onSampleRandom25}
                  className="bg-[#0f172a] hover:bg-slate-900 text-white font-bold uppercase text-xs tracking-wider px-4 py-2.5 rounded-xl flex items-center gap-2 border border-[#ff6ef6]/50 cursor-pointer shadow-xs transition-all shrink-0"
                >
                  <Shuffle className="w-3.5 h-3.5 text-[#ff6ef6]" />
                  <span>Reamostragem (25% Conteúdo)</span>
                </button>
              </div>

              {/* Selector Tabs for Eligible Documents */}
              <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-100">
                {eligibleDocObjectives.map((doc) => {
                  const isSelected = doc.id === activeDocId;
                  const docSub = doc.submissions?.[selectedPeriod];
                  const isSampled = docSub?.isSampledForContent;
                  const isLocked = Boolean(docSub?.finalDocumentScore !== undefined && docSub?.isLocked !== false);

                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => {
                        setActiveDocId(doc.id);
                        setFormattingRatings((doc.submissions?.[selectedPeriod]?.formattingEvaluation?.criteria as any) || {});
                        setContentRatings((doc.submissions?.[selectedPeriod]?.contentEvaluation?.criteria as any) || {});
                      }}
                      className={`px-3.5 py-2 text-xs font-bold uppercase tracking-wider border rounded-xl whitespace-nowrap transition-all cursor-pointer flex items-center gap-2 ${
                        isSelected
                          ? 'bg-[#0f172a] text-white border-[#ff6ef6] shadow-xs font-black'
                          : 'bg-slate-50/80 text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                      }`}
                    >
                      <span className="font-mono">{doc.id}</span>
                      {isLocked && (
                        <Lock className="w-3 h-3 text-amber-400" />
                      )}
                      {isSampled && (
                        <span className="text-[10px] bg-[#ff6ef6] text-[#0b1220] px-1.5 py-0.5 rounded font-black">
                          25% Amostra
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Active Document Details */}
              {activeDocObj ? (
                <div className="space-y-6">
                  
                  {/* Lock Banner */}
                  {isDocLocked && (
                    <div className="p-4 bg-amber-50/80 border border-amber-300/80 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                      <div className="flex items-center gap-3 text-amber-950 font-bold text-xs">
                        <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
                          <Lock className="w-4 h-4 text-amber-700" />
                        </div>
                        <div>
                          <span className="block font-black uppercase tracking-wider text-amber-900">Avaliação Bloqueada</span>
                          <span className="text-amber-800 font-medium text-[11px]">Esta auditoria está concluída e protegida contra alterações acidentais.</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (onUnlockAudit) onUnlockAudit(activeDocObj.id, selectedPeriod);
                          setUnlockedDocs((prev) => ({ ...prev, [activeDocObj.id]: true }));
                        }}
                        className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-black text-xs uppercase tracking-wider rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-all shrink-0"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Editar Avaliação</span>
                      </button>
                    </div>
                  )}

                  {/* Document Status Header */}
                  <div className="p-5 bg-slate-50/70 border border-slate-200/80 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-black bg-[#0f172a] text-[#ff6ef6] px-2.5 py-0.5 rounded-lg shadow-xs">
                          {activeDocObj.id}
                        </span>
                        {isDocLocked && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 px-2 py-0.5 rounded-md border border-amber-200">
                            <Lock className="w-3 h-3 text-amber-700" />
                            Bloqueado
                          </span>
                        )}
                      </div>
                      <h4 className="font-extrabold text-base text-[#0f172a] tracking-tight">
                        {activeDocObj.title}
                      </h4>
                      {activeSub?.evidenceLink && (
                        <a
                          href={activeSub.evidenceLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 bg-pink-50/50 hover:bg-pink-100/60 px-3 py-1 rounded-lg border border-pink-200/60 text-[#ff6ef6] hover:text-pink-600 text-xs font-bold transition-all shadow-2xs mt-1"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Abrir Documento Submetido</span>
                        </a>
                      )}

                      {/* Prominent Auditado Comment */}
                      {typeof activeSub?.notes === 'string' && activeSub.notes.trim() !== '' && (
                        <div className="mt-3 p-3.5 bg-blue-50/80 border-l-4 border-blue-500 rounded-r-xl text-xs text-slate-800 space-y-1">
                          <span className="font-bold text-blue-950 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                            <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                            Comentário do Auditado:
                          </span>
                          <p className="italic font-medium text-slate-700 leading-relaxed">
                            "{activeSub.notes}"
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Sampling & Score Card */}
                    <div className="shrink-0 text-right space-y-2">
                      {isSampledForContent ? (
                        <span className="bg-[#ff6ef6] text-[#0b1220] text-xs font-black uppercase tracking-wider px-3 py-1.5 rounded-xl block shadow-xs">
                          Amostrado para Conteúdo (25%)
                        </span>
                      ) : (
                        <span className="bg-slate-200/80 text-slate-700 text-xs font-bold uppercase tracking-wider px-3 py-1.5 rounded-xl block">
                          Não Amostrado (Nota = 100% Formatação)
                        </span>
                      )}

                      <div className="pt-1">
                        {isDocEvaluationComplete ? (
                          <div className="inline-flex items-center gap-2 bg-emerald-50 px-3 py-1 rounded-xl border border-emerald-200/70">
                            <span className="text-xs font-bold text-slate-600">Nota Calculada:</span>
                            <span className="text-base font-mono font-black text-emerald-700">{currentFinalDocScore}%</span>
                          </div>
                        ) : (
                          <span className="text-xs font-bold text-rose-600 block">
                            ⚠️ Avaliação Incompleta
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Warning banner if incomplete */}
                  {!isDocEvaluationComplete && !isDocLocked && (
                    <div className="p-3.5 bg-rose-50 border-l-4 border-rose-500 rounded-r-xl text-xs text-rose-900 font-bold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>Para concluir a avaliação, preencha todos os critérios obrigatórios (Cumpre, Parcial ou Não Cumpre).</span>
                    </div>
                  )}

                  {/* ========================================== */}
                  {/* SEÇÃO 1: FORMATAÇÃO (4 CRITÉRIOS PRINCIPAIS) */}
                  {/* ========================================== */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                      <h4 className="text-xs font-black text-[#0f172a] uppercase tracking-wider flex items-center gap-2">
                        <FileCheck className="w-4 h-4 text-[#ff6ef6]" />
                        1. Avaliação de Formatação (4 Critérios Oficiais YME)
                      </h4>
                      <span className="text-xs font-mono font-black text-[#ff6ef6] bg-[#0f172a] px-3 py-1 rounded-lg uppercase tracking-wider shadow-xs">
                        Nota: {formatValidation.complete ? `${formatValidation.score}%` : 'Pendente'}
                      </span>
                    </div>

                    <div className="space-y-3 text-xs">
                      {FORMATTING_MAIN_CRITERIA.map((crit) => {
                        const entry = formattingRatings[crit.id];
                        const currentRating = typeof entry === 'object' && entry !== null ? entry.rating : entry;
                        const isExpanded = expandedDetails[crit.id] || false;

                        return (
                          <div key={crit.id} className="p-4 bg-slate-50/70 border border-slate-200/70 rounded-2xl space-y-3 hover:border-slate-300 transition-all">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <h5 className="font-extrabold text-sm text-[#0f172a]">
                                    {crit.name}
                                  </h5>
                                  <span className="text-[11px] font-bold bg-slate-200/80 text-slate-700 px-2 py-0.5 rounded-md">
                                    Peso: {crit.weightPct}%
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => toggleDetails(crit.id)}
                                  className="text-xs text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <span>{isExpanded ? 'Ocultar detalhes da avaliação' : 'Ver detalhes da avaliação'}</span>
                                  {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                </button>
                              </div>

                              {/* 3 Rating Buttons */}
                              <div className="flex items-center gap-2 shrink-0">
                                {(['Cumpre', 'Parcial', 'Não Cumpre'] as RatingOption[]).map((opt) => {
                                  const isSelected = currentRating === opt;
                                  return (
                                    <button
                                      key={opt}
                                      type="button"
                                      disabled={isDocLocked}
                                      onClick={() => handleFormatChange(crit.id, opt, typeof entry === 'object' ? entry?.comment : '', typeof entry === 'object' ? entry?.partialPercentage : 50)}
                                      className={`px-3.5 py-1.5 text-xs uppercase tracking-wider font-extrabold rounded-xl transition-all shadow-xs ${
                                        isDocLocked ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'
                                      } ${
                                        isSelected
                                          ? opt === 'Cumpre'
                                            ? 'bg-[#0f172a] text-white shadow-xs font-black'
                                            : opt === 'Parcial'
                                            ? 'bg-[#ff6ef6] text-[#0b1220] shadow-xs font-black'
                                            : 'bg-rose-600 text-white shadow-xs font-black'
                                          : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                                      }`}
                                    >
                                      {opt}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Accordion: Sub-criteria Details */}
                            {isExpanded && (
                              <div className="mt-3 p-3.5 bg-white border border-slate-200/80 rounded-xl space-y-2 text-xs">
                                <span className="font-bold text-slate-800 uppercase tracking-wider block text-xs border-b border-slate-100 pb-1">
                                  Detalhes Avaliados em "{crit.name}":
                                </span>
                                <ul className="space-y-1.5 pl-2">
                                  {crit.items.map((subItem) => (
                                    <li key={subItem.id} className="text-slate-700 flex items-start gap-2">
                                      <span className="text-[#ff6ef6] font-bold">&bull;</span>
                                      <div>
                                        <strong className="text-slate-900">{subItem.name}:</strong> {subItem.validationRule}
                                      </div>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {/* Interactive Partial Percentage Selector */}
                            {currentRating === 'Parcial' && (
                              <div className="mt-2 p-3.5 bg-pink-50/50 border border-pink-200/70 rounded-xl space-y-2.5">
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                                    <Percent className="w-3.5 h-3.5 text-[#ff6ef6]" />
                                    Percentagem Efetiva Obtida no Critério:
                                  </span>
                                  <span className="font-black text-[#0f172a] text-xs bg-white px-2.5 py-1 border border-pink-200 rounded-lg shadow-2xs">
                                    {entry?.partialPercentage ?? 50}% &rarr; <strong className="text-emerald-700 font-mono font-black">{(crit.weightPct * ((entry?.partialPercentage ?? 50) / 100)).toFixed(2)}%</strong> (de {crit.weightPct}%)
                                  </span>
                                </div>
                                <div className="flex items-center gap-3">
                                  <input
                                    type="range"
                                    min="1"
                                    max="99"
                                    step="1"
                                    disabled={isDocLocked}
                                    value={entry?.partialPercentage ?? 50}
                                    onChange={(e) => handleFormatChange(crit.id, 'Parcial', entry?.comment, Number(e.target.value))}
                                    className="flex-1 accent-[#ff6ef6] cursor-pointer"
                                  />
                                  <input
                                    type="number"
                                    min="1"
                                    max="99"
                                    disabled={isDocLocked}
                                    value={entry?.partialPercentage ?? 50}
                                    onChange={(e) => {
                                      const val = Math.max(1, Math.min(99, Number(e.target.value) || 1));
                                      handleFormatChange(crit.id, 'Parcial', entry?.comment, val);
                                    }}
                                    className="w-16 bg-white border border-pink-200 rounded-lg px-2 py-1 text-xs font-bold text-center text-slate-900 outline-none focus:border-[#ff6ef6]"
                                  />
                                  <span className="text-xs font-bold text-slate-500">%</span>
                                </div>
                                <p className="text-[10px] text-slate-500 font-medium italic">
                                  * Intervalo permitido: &gt; 0% e &lt; 100% (&gt; 0% e &lt; {crit.weightPct}% do total do critério).
                                </p>
                              </div>
                            )}

                            {/* Comment Input for Non-conformity */}
                            {(currentRating === 'Parcial' || currentRating === 'Não Cumpre') && (
                              <input
                                type="text"
                                disabled={isDocLocked}
                                value={typeof entry === 'object' ? entry.comment || '' : ''}
                                onChange={(e) => handleFormatChange(crit.id, currentRating, e.target.value, entry?.partialPercentage)}
                                placeholder="Descreve a não conformidade encontrada neste critério..."
                                className="w-full bg-white border border-rose-200 rounded-xl px-3.5 py-2 text-xs text-slate-900 focus:border-rose-400 outline-none disabled:bg-slate-100 disabled:cursor-not-allowed transition-all shadow-2xs"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* ========================================== */}
                  {/* SEÇÃO 2: CONTEÚDO (5 CRITÉRIOS PRINCIPAIS) */}
                  {/* ========================================== */}
                  <div className="space-y-4 pt-4 border-t border-slate-100">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                      <h4 className="text-xs font-black text-[#0f172a] uppercase tracking-wider flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#ff6ef6]" />
                        2. Avaliação de Conteúdo (5 Critérios Oficiais YME)
                      </h4>
                      <span className="text-xs font-mono font-black text-[#ff6ef6] bg-[#0f172a] px-3 py-1 rounded-lg uppercase tracking-wider shadow-xs">
                        Nota: {isSampledForContent ? (contentValidation.complete ? `${contentValidation.score}%` : 'Pendente') : 'N/A (100% Formatação)'}
                      </span>
                    </div>

                    {!isSampledForContent ? (
                      <div className="p-4 bg-slate-100/80 text-slate-700 text-xs font-bold rounded-2xl flex items-center gap-2.5">
                        <Info className="w-4 h-4 text-slate-500 shrink-0" />
                        <span>Este documento não foi sorteado na amostragem aleatória de 25%. A Nota Final corresponde integralmente à Avaliação de Formatação.</span>
                      </div>
                    ) : (
                      <div className="space-y-3 text-xs">
                        {CONTENT_MAIN_CRITERIA.map((crit) => {
                          const entry = contentRatings[crit.id];
                          const currentRating = typeof entry === 'object' && entry !== null ? entry.rating : entry;
                          const isExpanded = expandedDetails[crit.id] || false;

                          return (
                            <div key={crit.id} className="p-4 bg-slate-50/70 border border-slate-200/70 rounded-2xl space-y-3 hover:border-slate-300 transition-all">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="space-y-1">
                                  <div className="flex items-center gap-2">
                                    <h5 className="font-extrabold text-sm text-[#0f172a]">
                                      {crit.name}
                                    </h5>
                                    <span className="text-[11px] font-bold bg-slate-200/80 text-slate-700 px-2 py-0.5 rounded-md">
                                      Peso: {crit.weightPct}%
                                    </span>
                                  </div>

                                  <button
                                   type="button"
                                    onClick={() => toggleDetails(crit.id)}
                                    className="text-xs text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                  >
                                    <span>{isExpanded ? 'Ocultar perguntas orientadoras' : 'Ver perguntas orientadoras'}</span>
                                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                  </button>
                                </div>

                                {/* 3 Rating Buttons */}
                                <div className="flex items-center gap-2 shrink-0">
                                  {(['Cumpre', 'Parcial', 'Não Cumpre'] as RatingOption[]).map((opt) => {
                                    const isSelected = currentRating === opt;
                                    return (
                                      <button
                                        key={opt}
                                        type="button"
                                        disabled={isDocLocked}
                                        onClick={() => handleContentChange(crit.id, opt, typeof entry === 'object' ? entry?.comment : '', typeof entry === 'object' ? entry?.partialPercentage : 50)}
                                        className={`px-3.5 py-1.5 text-xs uppercase tracking-wider font-extrabold rounded-xl transition-all shadow-xs ${
                                          isDocLocked ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'
                                        } ${
                                          isSelected
                                            ? opt === 'Cumpre'
                                              ? 'bg-[#0f172a] text-white shadow-xs font-black'
                                              : opt === 'Parcial'
                                              ? 'bg-[#ff6ef6] text-[#0b1220] shadow-xs font-black'
                                              : 'bg-rose-600 text-white shadow-xs font-black'
                                            : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                                        }`}
                                      >
                                        {opt}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* Accordion: Guiding Questions */}
                              {isExpanded && (
                                <div className="mt-3 p-3.5 bg-white border border-slate-200/80 rounded-xl space-y-2 text-xs">
                                  <span className="font-bold text-slate-800 uppercase tracking-wider block text-xs border-b border-slate-100 pb-1">
                                    Perguntas de Verificação para "{crit.name}":
                                  </span>
                                  <ul className="space-y-1.5 pl-2">
                                    {crit.questions.map((q, idx) => (
                                      <li key={idx} className="text-slate-700 flex items-start gap-2">
                                        <span className="text-[#ff6ef6] font-bold">&bull;</span>
                                        <span>{q}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}

                              {/* Interactive Partial Percentage Selector for Content */}
                              {currentRating === 'Parcial' && (
                                <div className="mt-2 p-3.5 bg-pink-50/50 border border-pink-200/70 rounded-xl space-y-2.5">
                                  <div className="flex items-center justify-between">
                                    <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                                      <Percent className="w-3.5 h-3.5 text-[#ff6ef6]" />
                                      Percentagem Efetiva Obtida no Critério:
                                    </span>
                                    <span className="font-black text-[#0f172a] text-xs bg-white px-2.5 py-1 border border-pink-200 rounded-lg shadow-2xs">
                                      {entry?.partialPercentage ?? 50}% &rarr; <strong className="text-emerald-700 font-mono font-black">{(crit.weightPct * ((entry?.partialPercentage ?? 50) / 100)).toFixed(2)}%</strong> (de {crit.weightPct}%)
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-3">
                                    <input
                                      type="range"
                                      min="1"
                                      max="99"
                                      step="1"
                                      disabled={isDocLocked}
                                      value={entry?.partialPercentage ?? 50}
                                      onChange={(e) => handleContentChange(crit.id, 'Parcial', entry?.comment, Number(e.target.value))}
                                      className="flex-1 accent-[#ff6ef6] cursor-pointer"
                                    />
                                    <input
                                      type="number"
                                      min="1"
                                      max="99"
                                      disabled={isDocLocked}
                                      value={entry?.partialPercentage ?? 50}
                                      onChange={(e) => {
                                        const val = Math.max(1, Math.min(99, Number(e.target.value) || 1));
                                        handleContentChange(crit.id, 'Parcial', entry?.comment, val);
                                      }}
                                      className="w-16 bg-white border border-pink-200 rounded-lg px-2 py-1 text-xs font-bold text-center text-slate-900 outline-none focus:border-[#ff6ef6]"
                                    />
                                    <span className="text-xs font-bold text-slate-500">%</span>
                                  </div>
                                  <p className="text-[10px] text-slate-500 font-medium italic">
                                    * Intervalo permitido: &gt; 0% e &lt; 100% (&gt; 0% e &lt; {crit.weightPct}% do total do critério).
                                  </p>
                                </div>
                              )}

                              {/* Optional Comment */}
                              <input
                                type="text"
                                disabled={isDocLocked}
                                value={typeof entry === 'object' ? entry.comment || '' : ''}
                                onChange={(e) => handleContentChange(crit.id, currentRating, e.target.value, entry?.partialPercentage)}
                                placeholder="Comentários sobre o conteúdo (opcional)..."
                                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-900 focus:border-[#ff6ef6] outline-none disabled:bg-slate-100 disabled:cursor-not-allowed transition-all shadow-2xs"
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Feedback Message */}
                  {savedDocToast === activeDocObj.id && (
                    <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-2xl text-emerald-800 text-xs font-bold flex items-center gap-2.5 animate-fadeIn shadow-xs">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      <span>Avaliação do documento <strong>{activeDocObj.id}</strong> gravada e bloqueada com sucesso!</span>
                    </div>
                  )}

                  {/* Save / Lock Button */}
                  {isDocLocked ? (
                    <div className="p-4 bg-slate-100/80 border border-slate-200/80 rounded-2xl text-center text-xs font-bold text-slate-600 flex items-center justify-center gap-2">
                      <Lock className="w-4 h-4 text-slate-500" />
                      <span>Avaliação guardada e bloqueada. Para alterar critérios, clica em <strong>"Editar Avaliação"</strong> no topo.</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!isDocEvaluationComplete}
                      onClick={handleSaveUnifiedAudit}
                      className={`w-full font-bold uppercase text-xs py-3.5 px-4 tracking-wider flex items-center justify-center gap-2 rounded-xl transition-all shadow-xs ${
                        isDocEvaluationComplete
                          ? 'bg-[#0f172a] hover:bg-slate-900 text-white border border-[#ff6ef6] cursor-pointer'
                          : 'bg-slate-200 text-slate-400 border border-slate-300 cursor-not-allowed'
                      }`}
                    >
                      <Check className="w-4 h-4 text-[#ff6ef6]" />
                      <span>Guardar Avaliação do Documento ({activeDocObj.id})</span>
                    </button>
                  )}

                </div>
              ) : null}

              {/* Sequential Navigation */}
              <div className="pt-5 border-t border-slate-100 flex justify-between items-center flex-wrap gap-4">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="bg-slate-100 hover:bg-slate-200 text-[#0f172a] font-bold uppercase text-xs px-6 py-3 tracking-wider flex items-center gap-2 border border-slate-200 rounded-xl cursor-pointer transition-all"
                >
                  <ArrowLeft className="w-4 h-4 text-[#0f172a]" />
                  <span>Voltar ao Passo 2</span>
                </button>

                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="bg-[#ff6ef6] hover:bg-pink-400 active:bg-pink-500 text-[#0b1220] font-black uppercase text-xs px-8 py-3.5 tracking-wider rounded-xl flex items-center gap-2 transition-all shadow-md cursor-pointer"
                >
                  <span>Concluir Auditoria: Ver Dashboard & Exportação (Passo 4)</span>
                  <ArrowRight className="w-4 h-4 text-[#0b1220]" />
                </button>
              </div>
            </div>
          )}

          {/* ========================================== */}
          {/* PASSO 4: DASHBOARD CONSOLIDADO & EXPORTAÇÃO */}
          {/* ========================================== */}
          {step === 4 && (
            <div className="space-y-6">
              
              {/* Executive Summary Bar */}
              <div className="bg-[#0f172a] text-white p-7 border-b-4 border-[#ff6ef6] rounded-3xl shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div>
                  <span className="text-[11px] font-black text-[#ff6ef6] uppercase tracking-widest block">
                    PASSO 4 DE 4
                  </span>
                  <h3 className="text-2xl font-black uppercase tracking-tight mt-0.5">
                    Relatório
                  </h3>
                  <p className="text-xs text-slate-300 mt-1">
                    Departamento: <strong className="text-white">{selectedDept}</strong> &bull; Período: <strong className="text-[#ff6ef6]">{selectedPeriod}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {isAuditConcluded ? (
                    <button
                      type="button"
                      onClick={() => onReopenAudit?.(selectedDept, selectedPeriod)}
                      className="bg-emerald-700 hover:bg-emerald-600 text-white font-black uppercase text-xs tracking-wider px-5 py-3 rounded-xl flex items-center gap-2 shadow-xs transition-all cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                      <span>Reabrir Auditoria para Edição</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onConcludeAudit(selectedDept, selectedPeriod)}
                      className="bg-[#ff6ef6] hover:bg-pink-400 active:bg-pink-500 text-[#0b1220] font-black uppercase text-xs tracking-wider px-5 py-3 rounded-xl flex items-center gap-2 shadow-md transition-all cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[#0b1220]" />
                      <span>Concluir & Gravar Auditoria ({selectedPeriod})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => exportPeriodObjectivesToExcel(objectives, selectedDept, selectedPeriod)}
                    className="bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold uppercase text-xs tracking-wider px-4 py-3 rounded-xl flex items-center gap-2 shadow-xs transition-all cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-white" />
                    <span>Exportar Excel (.xlsx)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsGoogleDocModalOpen(true)}
                    className="bg-slate-800 hover:bg-slate-700 text-white font-bold uppercase text-xs tracking-wider px-4 py-3 rounded-xl flex items-center gap-2 shadow-xs transition-all border border-slate-700 cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-[#ff6ef6]" />
                    <span>Gerar Relatório (Google Docs)</span>
                  </button>
                </div>
              </div>

              {/* 22-Column Official Excel Table */}
              <div className="bg-white border border-slate-200/80 rounded-3xl shadow-xs overflow-hidden space-y-4">
                <div className="p-5 bg-slate-50/70 border-b border-slate-200/80 flex items-center justify-between">
                  <h4 className="font-extrabold text-sm uppercase text-[#0f172a] tracking-wide">
                    Tabela Oficial Consolidada — {selectedDept} ({deptObjectives.length} Objetivos)
                  </h4>
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider bg-slate-200/80 px-2.5 py-1 rounded-md">
                    Estrutura de 22 Colunas
                  </span>
                </div>

                <div className="overflow-x-auto max-h-[600px]">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-[#0f172a] text-white uppercase text-xs tracking-wider sticky top-0 z-10 font-bold">
                      <tr>
                        <th className="p-3 border border-slate-800"># Dim</th>
                        <th className="p-3 border border-slate-800 min-w-[140px]">Dimensão Estratégica</th>
                        <th className="p-3 border border-slate-800"># Pilar</th>
                        <th className="p-3 border border-slate-800 min-w-[140px]">Pilar</th>
                        <th className="p-3 border border-slate-800"># Área</th>
                        <th className="p-3 border border-slate-800 min-w-[140px]">Área-Chave</th>
                        <th className="p-3 border border-slate-800"># Resp</th>
                        <th className="p-3 border border-slate-800 min-w-[140px]">Área Responsabilidade</th>
                        <th className="p-3 border border-slate-800"># Obj</th>
                        <th className="p-3 border border-slate-800 min-w-[200px]">Objetivo</th>
                        <th className="p-3 border border-slate-800 text-center">Periodicidade</th>
                        <th className="p-3 border border-slate-800 text-center">Tipo</th>
                        <th className="p-3 border border-slate-800 text-center">Meta</th>

                        <th className={`p-3 border border-slate-800 text-center ${selectedPeriod === 'Q1' ? 'bg-pink-950/60 text-[#ff6ef6] font-black' : ''}`}>Auditoria #1</th>
                        <th className={`p-3 border border-slate-800 text-center ${selectedPeriod === 'Q1' ? 'bg-pink-950/60 text-[#ff6ef6] font-black' : ''}`}>Estado Q1</th>

                        <th className={`p-3 border border-slate-800 text-center ${selectedPeriod === 'Q2' ? 'bg-pink-950/60 text-[#ff6ef6] font-black' : ''}`}>Auditoria #2</th>
                        <th className={`p-3 border border-slate-800 text-center ${selectedPeriod === 'Q2' ? 'bg-pink-950/60 text-[#ff6ef6] font-black' : ''}`}>Estado Q2</th>

                        <th className={`p-3 border border-slate-800 text-center ${selectedPeriod === 'Q3' ? 'bg-pink-950/60 text-[#ff6ef6] font-black' : ''}`}>Auditoria #3</th>
                        <th className={`p-3 border border-slate-800 text-center ${selectedPeriod === 'Q3' ? 'bg-pink-950/60 text-[#ff6ef6] font-black' : ''}`}>Estado Q3</th>

                        <th className={`p-3 border border-slate-800 text-center ${selectedPeriod === 'Final' ? 'bg-pink-950/60 text-[#ff6ef6] font-black' : ''}`}>Auditoria Final</th>
                        
                        {/* Coluna 21 - Estado Final is ALWAYS visually highlighted */}
                        <th className="p-3 border-2 border-amber-400 bg-amber-950 text-amber-300 text-center font-black">Estado Final</th>

                        <th className="p-3 border border-slate-800">Responsável</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-medium">
                      {deptObjectives.map((obj) => {
                        const timeline = evaluateObjectiveTimeline(obj);
                        const isSubmitted = submittedObjectives.some((s) => s.id === obj.id);

                        return (
                          <tr key={obj.id} className={`hover:bg-slate-50/80 transition-colors ${isSubmitted ? 'bg-pink-50/20' : ''}`}>
                            <td className="p-3 border border-slate-200 font-mono text-xs text-slate-500">{obj.dimensaoCode || 'A'}</td>
                            <td className="p-3 border border-slate-200 text-xs">{obj.dimensaoEstrategica}</td>
                            <td className="p-3 border border-slate-200 font-mono text-xs text-slate-500">{obj.pilarCode || 'A.1'}</td>
                            <td className="p-3 border border-slate-200 text-xs">{obj.pilar}</td>
                            <td className="p-3 border border-slate-200 font-mono text-xs text-slate-500">{obj.areaChaveCode || 'A.1.1'}</td>
                            <td className="p-3 border border-slate-200 text-xs">{obj.areaChave}</td>
                            <td className="p-3 border border-slate-200 font-mono text-xs text-slate-500">{obj.areaRespCode || 'A.1.1.1'}</td>
                            <td className="p-3 border border-slate-200 text-xs">{obj.areaResponsabilidade}</td>
                            <td className="p-3 border border-slate-200 font-mono text-xs font-bold text-[#0f172a]">{obj.objetivoCode || obj.id}</td>
                            <td className="p-3 border border-slate-200 text-xs font-semibold text-[#0f172a]">{obj.title}</td>
                            <td className="p-3 border border-slate-200 text-center text-xs text-slate-600">{obj.periodicidade}</td>
                            <td className="p-3 border border-slate-200 text-center text-xs">
                              <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                obj.tipoAtividade === 'Documento' ? 'bg-blue-50 text-blue-800 border border-blue-200/60' : 'bg-emerald-50 text-emerald-800 border border-emerald-200/60'
                              }`}>
                                {obj.tipoAtividade}
                              </span>
                            </td>
                            <td className="p-3 border border-slate-200 text-center font-mono font-bold text-xs">{obj.resultadoChave}</td>

                            <td className={`p-3 border border-slate-200 text-center font-mono text-xs ${selectedPeriod === 'Q1' ? 'border-pink-300 bg-pink-50/50 font-black text-pink-900' : ''}`}>{timeline.q1Achieved}</td>
                            <td className={`p-3 border border-slate-200 text-center font-mono text-xs font-bold ${selectedPeriod === 'Q1' ? 'border-pink-300 bg-pink-50/50 font-black text-pink-900' : 'text-slate-700'}`}>{timeline.q1Status}</td>

                            <td className={`p-3 border border-slate-200 text-center font-mono text-xs ${selectedPeriod === 'Q2' ? 'border-pink-300 bg-pink-50/50 font-black text-pink-900' : ''}`}>{timeline.q2Achieved}</td>
                            <td className={`p-3 border border-slate-200 text-center font-mono text-xs font-bold ${selectedPeriod === 'Q2' ? 'border-pink-300 bg-pink-50/50 font-black text-pink-900' : 'text-slate-700'}`}>{timeline.q2Status}</td>

                            <td className={`p-3 border border-slate-200 text-center font-mono text-xs ${selectedPeriod === 'Q3' ? 'border-pink-300 bg-pink-50/50 font-black text-pink-900' : ''}`}>
                              {timeline.q3Achieved}
                            </td>
                            <td className={`p-3 border border-slate-200 text-center font-mono text-xs font-bold ${selectedPeriod === 'Q3' ? 'border-pink-300 bg-pink-50/50 font-black text-pink-900' : 'text-slate-700'}`}>
                              {timeline.q3Status}
                            </td>

                            <td className={`p-3 border border-slate-200 text-center font-mono text-xs ${selectedPeriod === 'Final' ? 'border-pink-300 bg-pink-50/50 font-black text-pink-900' : ''}`}>{timeline.finalAchieved}</td>
                            
                            {/* Coluna 21 - Estado Final is ALWAYS highlighted */}
                            <td className="p-3 border-2 border-amber-300 bg-amber-50 text-center font-mono font-black text-xs text-amber-950">
                              {timeline.finalStatus}
                            </td>

                            <td className="p-3 border border-slate-200 text-xs font-mono text-slate-500">{obj.responsavel || `${obj.primaryDepartment}R`}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Bottom Navigation */}
              <div className="pt-5 border-t border-slate-100 flex justify-between items-center">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="bg-slate-100 hover:bg-slate-200 text-[#0f172a] font-bold uppercase text-xs px-6 py-3 tracking-wider flex items-center gap-2 border border-slate-200 rounded-xl cursor-pointer transition-all"
                >
                  <ArrowLeft className="w-4 h-4 text-[#0f172a]" />
                  <span>Voltar ao Passo 3</span>
                </button>
              </div>

            </div>
          )}
        </>
      )}

      {/* Google Docs Generation & Export Modal */}
      <GoogleDocModal
        isOpen={isGoogleDocModalOpen}
        onClose={() => setIsGoogleDocModalOpen(false)}
        objectives={objectives}
        department={selectedDept}
        period={selectedPeriod}
      />

    </div>
  );
};
