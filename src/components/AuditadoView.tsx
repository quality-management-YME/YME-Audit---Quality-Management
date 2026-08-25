import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  SMARTObjective,
  AuditPeriod,
  DepartmentName,
  QuadrimestreControl
} from '../types';
import {
  FORMATTING_MAIN_CRITERIA,
  CONTENT_MAIN_CRITERIA
} from '../data/formatRules';
import {
  getGlobalProgressPct,
  getAuditStatus
} from '../utils/auditCalculations';
import {
  Building2,
  CheckCircle2,
  FolderTree,
  ChevronDown,
  ChevronRight,
  Layers,
  ArrowRight,
  ArrowLeft,
  ExternalLink,
  Square,
  CheckSquare,
  Search,
  BookOpen,
  Check,
  Trash2,
  Edit2,
  FileCheck,
  ShieldCheck,
  Lock
} from 'lucide-react';

interface AuditadoViewProps {
  objectives: SMARTObjective[];
  selectedDept: DepartmentName;
  selectedPeriod: AuditPeriod;
  quadrimestres?: QuadrimestreControl[];
  activeTab?: string;
  setActiveTab?: (tab: string) => void;
  onSubmitEvidence: (
    objId: string,
    period: AuditPeriod,
    evidenceLink: string,
    notes: string,
    incrementAchieved: number
  ) => void;
  onSubmitBatchEvidence?: (
    submissions: Array<{
      objectiveId: string;
      period: AuditPeriod;
      evidenceLink: string;
      notes: string;
      incrementAchieved?: number;
    }>
  ) => Promise<void>;
  onDeleteSubmission?: (objId: string, period: AuditPeriod) => void;
}

export const AuditadoView: React.FC<AuditadoViewProps> = ({
  objectives,
  selectedDept,
  selectedPeriod,
  quadrimestres,
  activeTab = 'plano',
  setActiveTab,
  onSubmitEvidence,
  onSubmitBatchEvidence,
  onDeleteSubmission
}) => {
  // Step in submission flow: 1 = Selection, 2 = Links/Evidence, 3 = Summary
  const [submissionStep, setSubmissionStep] = useState<1 | 2 | 3>(1);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Search & Filter in Plano de Atividades
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('Todos');

  // Filter department objectives strictly (memoized to prevent re-render cascades)
  const deptObjectives = useMemo(() => {
    return objectives.filter((obj) => obj.primaryDepartment === selectedDept);
  }, [objectives, selectedDept]);

  const isSubmissionsLocked = Boolean(
    quadrimestres?.find((q) => q.period === selectedPeriod)?.submissionsLocked ||
    quadrimestres?.find((q) => q.period === selectedPeriod)?.locked
  );

  // Initialize selected IDs with objectives that already have active submissions for this period
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    return deptObjectives
      .filter((o) => Boolean(o.submissions?.[selectedPeriod]?.evidenceLink && o.submissions?.[selectedPeriod]?.evidenceLink.trim() !== ''))
      .map((o) => o.id);
  });

  // State maps for submission form
  const [linksMap, setLinksMap] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    deptObjectives.forEach((o) => {
      if (o.submissions?.[selectedPeriod]?.evidenceLink) {
        map[o.id] = o.submissions[selectedPeriod]!.evidenceLink;
      }
    });
    return map;
  });

  const [notesMap, setNotesMap] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    deptObjectives.forEach((o) => {
      if (o.submissions?.[selectedPeriod]?.notes) {
        map[o.id] = o.submissions[selectedPeriod]!.notes;
      }
    });
    return map;
  });

  const [incrementsMap, setIncrementsMap] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    deptObjectives.forEach((o) => {
      if (typeof o.submissions?.[selectedPeriod]?.incrementAchieved === 'number') {
        map[o.id] = o.submissions[selectedPeriod]!.incrementAchieved!;
      }
    });
    return map;
  });

  // Safely sync submission state maps when backend data loads or when department/period changes
  const lastDeptRef = useRef(selectedDept);
  const lastPeriodRef = useRef(selectedPeriod);

  useEffect(() => {
    const deptChanged = lastDeptRef.current !== selectedDept;
    const periodChanged = lastPeriodRef.current !== selectedPeriod;
    lastDeptRef.current = selectedDept;
    lastPeriodRef.current = selectedPeriod;

    const newLinks: Record<string, string> = {};
    const newNotes: Record<string, string> = {};
    const newIncrements: Record<string, number> = {};
    const newSelected: string[] = [];

    deptObjectives.forEach((o) => {
      const sub = o.submissions?.[selectedPeriod];
      if (sub?.evidenceLink && sub.evidenceLink.trim() !== '') {
        newLinks[o.id] = sub.evidenceLink;
        newSelected.push(o.id);
      }
      if (sub?.notes) {
        newNotes[o.id] = sub.notes;
      }
      if (typeof sub?.incrementAchieved === 'number') {
        newIncrements[o.id] = sub.incrementAchieved;
      }
    });

    if (deptChanged || periodChanged) {
      setLinksMap(newLinks);
      setNotesMap(newNotes);
      setIncrementsMap(newIncrements);
      setSelectedIds(newSelected);
    } else {
      setLinksMap((prev) => ({ ...newLinks, ...prev }));
      setNotesMap((prev) => ({ ...newNotes, ...prev }));
      setIncrementsMap((prev) => ({ ...newIncrements, ...prev }));
      setSelectedIds((prev) => Array.from(new Set([...prev, ...newSelected])));
    }
  }, [objectives, selectedDept, selectedPeriod, deptObjectives]);

  // Inline editing state for Step 3 (Summary Table)
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [editingUrl, setEditingUrl] = useState<string>('');
  const [editingNotes, setEditingNotes] = useState<string>('');

  // Accordion collapsed state for pilares
  const [collapsedPilares, setCollapsedPilares] = useState<Record<string, boolean>>({});

  const togglePilarCollapse = (pilar: string) => {
    setCollapsedPilares((prev) => ({
      ...prev,
      [pilar]: !prev[pilar]
    }));
  };

  // Filtered objectives for Plano de Atividades Tab
  const filteredPlanoObjectives = useMemo(() => {
    return deptObjectives.filter((obj) => {
      const matchesSearch =
        (obj.title || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (obj.id || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (obj.areaResponsabilidade || '').toLowerCase().includes(searchTerm.toLowerCase());

      const auditStatus = getAuditStatus(obj, selectedPeriod);
      const matchesStatus =
        selectedStatusFilter === 'Todos' || auditStatus === selectedStatusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [deptObjectives, searchTerm, selectedStatusFilter, selectedPeriod]);

  // Grouped structure for Plano de Atividades
  const hierarchyGrouped = useMemo(() => {
    const groups: Record<
      string,
      Record<string, Record<string, Record<string, SMARTObjective[]>>>
    > = {};

    filteredPlanoObjectives.forEach((obj) => {
      const dimKey = obj.dimensaoEstrategica || 'Geral';
      const pilarKey = obj.pilar || 'Pilar Geral';
      const areaChaveKey = obj.areaChave || 'Área-Chave Geral';
      const areaRespKey = obj.areaResponsabilidade || 'Área de Responsabilidade';

      if (!groups[dimKey]) groups[dimKey] = {};
      if (!groups[dimKey][pilarKey]) groups[dimKey][pilarKey] = {};
      if (!groups[dimKey][pilarKey][areaChaveKey]) groups[dimKey][pilarKey][areaChaveKey] = {};
      if (!groups[dimKey][pilarKey][areaChaveKey][areaRespKey]) {
        groups[dimKey][pilarKey][areaChaveKey][areaRespKey] = [];
      }

      groups[dimKey][pilarKey][areaChaveKey][areaRespKey].push(obj);
    });

    return groups;
  }, [filteredPlanoObjectives]);

  // Toggle objective selection (cannot select if already 100%)
  const toggleObjective = (id: string) => {
    const obj = deptObjectives.find((o) => o.id === id);
    if (!obj) return;

    const globalProg = getGlobalProgressPct(obj, selectedPeriod);
    if (globalProg >= 100) {
      alert(`O objetivo ${id} já se encontra a 100% de progresso global (Concluído).`);
      return;
    }

    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleSelectAllPending = () => {
    const pendingIds = deptObjectives
      .filter((o) => getGlobalProgressPct(o, selectedPeriod) < 100)
      .map((o) => o.id);
    setSelectedIds(pendingIds);
  };

  const handleClearAll = () => {
    setSelectedIds([]);
  };

  // Helper to normalize entered URL
  const normalizeUrl = (u: string) => {
    const trimmed = (u || '').trim();
    if (!trimmed) return '';
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
      return `https://${trimmed}`;
    }
    return trimmed;
  };

  // Step 2 Submission Handler
  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0 || isSubmitting) return;

    const missingLinks = selectedIds.filter((id) => !linksMap[id]?.trim());
    if (missingLinks.length > 0) {
      alert(`Por favor insere o link para a evidência em todos os objetivos selecionados (${missingLinks.join(', ')}).`);
      return;
    }

    setIsSubmitting(true);
    try {
      const submissionsList = selectedIds.map((id) => ({
        objectiveId: id,
        period: selectedPeriod,
        department: selectedDept,
        evidenceLink: normalizeUrl(linksMap[id]),
        notes: notesMap[id] || '',
        incrementAchieved: incrementsMap[id] ?? 1
      }));

      if (onSubmitBatchEvidence) {
        await onSubmitBatchEvidence(submissionsList);
      } else {
        for (const item of submissionsList) {
          onSubmitEvidence(
            item.objectiveId,
            item.period,
            item.evidenceLink,
            item.notes,
            item.incrementAchieved
          );
        }
      }

      setSubmissionStep(3);
    } catch (err) {
      console.error('Erro ao submeter evidências:', err);
      alert('Ocorreu um erro ao submeter as evidências. Por favor tenta novamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveEditedLink = (objId: string) => {
    if (!editingUrl.trim()) return;
    onSubmitEvidence(
      objId,
      selectedPeriod,
      editingUrl,
      editingNotes || notesMap[objId] || '',
      incrementsMap[objId] ?? 1
    );
    setLinksMap({ ...linksMap, [objId]: editingUrl });
    setNotesMap({ ...notesMap, [objId]: editingNotes });
    setEditingDocId(null);
  };

  const handleRemoveSubmission = (objId: string) => {
    if (confirm(`Tens a certeza que desejas remover a submissão do objetivo ${objId}?`)) {
      if (onDeleteSubmission) {
        onDeleteSubmission(objId, selectedPeriod);
      }
      setSelectedIds((prev) => prev.filter((id) => id !== objId));
      setLinksMap((prev) => {
        const copy = { ...prev };
        delete copy[objId];
        return copy;
      });
      setNotesMap((prev) => {
        const copy = { ...prev };
        delete copy[objId];
        return copy;
      });
    }
  };

  const submittedObjectivesList = deptObjectives.filter(
    (o) => Boolean(o.submissions?.[selectedPeriod]?.evidenceLink && o.submissions?.[selectedPeriod]?.evidenceLink.trim() !== '')
  );

  const selectedObjectivesList = deptObjectives.filter((o) => selectedIds.includes(o.id));
  const completedCount = deptObjectives.filter((o) => getGlobalProgressPct(o, selectedPeriod) >= 100).length;
  const pendingCount = deptObjectives.length - completedCount;

  // ==========================================
  // ABA: GUIA DE CRITÉRIOS E AVALIAÇÃO
  // ==========================================
  if (activeTab === 'instrucoes') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 font-sans">
        {/* Banner */}
        <div className="bg-[#151e33] text-white p-6 border-b-4 border-[#ff6ef6] rounded-2xl shadow-md space-y-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#ff6ef6]" />
            <span className="text-xs font-bold uppercase tracking-widest text-[#ff6ef6]">
              Manual do Auditado YME
            </span>
          </div>
          <h2 className="text-2xl font-black uppercase tracking-tight">
            Guia Completo de Critérios de Avaliação & Formatação
          </h2>
          <p className="text-xs text-slate-300 max-w-3xl leading-relaxed">
            Consulta este manual de referência antes de submeter documentos. A equipa de Quality Management (QM) avalia cada submissão formal com base nestas regras institucionais.
          </p>
        </div>

        {/* 4 Formatting Criteria */}
        <div className="bg-white p-6 border border-slate-200 rounded-2xl shadow-sm space-y-6">
          <div className="border-b border-slate-200 pb-3 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-[#ff6ef6] uppercase tracking-widest block">
                PARTE 1: NORMAS FORMAIS DE DOCUMENTAÇÃO
              </span>
              <h3 className="text-lg font-black text-[#151e33] uppercase mt-0.5">
                4 Critérios Principais de Formatação
              </h3>
            </div>
            <FileCheck className="w-6 h-6 text-[#ff6ef6]" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {FORMATTING_MAIN_CRITERIA.map((crit) => (
              <div key={crit.id} className="bg-slate-50 p-5 border border-slate-200 rounded-xl space-y-3">
                <div className="flex items-center justify-between border-b pb-2">
                  <h4 className="font-extrabold text-sm text-[#151e33] uppercase tracking-wider">
                    {crit.name}
                  </h4>
                  <span className="bg-[#151e33] text-white text-xs px-2 py-0.5 rounded font-mono font-bold">
                    Peso: {crit.weightPct}%
                  </span>
                </div>
                <ul className="space-y-2 text-xs">
                  {crit.items.map((sub) => (
                    <li key={sub.id} className="text-slate-700 flex items-start gap-2">
                      <span className="text-[#ff6ef6] font-bold">&bull;</span>
                      <div>
                        <strong className="text-slate-900">{sub.name}:</strong> {sub.validationRule}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* 5 Content Criteria */}
        <div className="bg-white p-6 border border-slate-200 rounded-2xl shadow-sm space-y-6">
          <div className="border-b border-slate-200 pb-3 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-[#ff6ef6] uppercase tracking-widest block">
                PARTE 2: QUALIDADE E RIGOR DE CONTEÚDO (AMOSTRAGEM 25%)
              </span>
              <h3 className="text-lg font-black text-[#151e33] uppercase mt-0.5">
                5 Critérios Principais de Conteúdo
              </h3>
            </div>
            <ShieldCheck className="w-6 h-6 text-[#ff6ef6]" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {CONTENT_MAIN_CRITERIA.map((crit) => (
              <div key={crit.id} className="bg-slate-50 p-5 border border-slate-200 rounded-xl space-y-3">
                <div className="flex items-center justify-between border-b pb-2">
                  <h4 className="font-extrabold text-sm text-[#151e33] uppercase tracking-wider">
                    {crit.name}
                  </h4>
                  <span className="bg-[#151e33] text-white text-xs px-2 py-0.5 rounded font-mono font-bold">
                    Peso: {crit.weightPct}%
                  </span>
                </div>
                <ul className="space-y-1.5 text-xs">
                  {crit.questions.map((q, idx) => (
                    <li key={idx} className="text-slate-700 flex items-start gap-2">
                      <span className="text-[#ff6ef6] font-bold">&bull;</span>
                      <span>{q}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // ABA: PLANO DE ATIVIDADES
  // ==========================================
  if (activeTab === 'plano') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 font-sans">
        
        {/* Banner */}
        <div className="bg-[#151e33] text-white p-6 border-b-4 border-[#ff6ef6] rounded-2xl shadow-md flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <span className="text-xs font-bold text-[#ff6ef6] uppercase tracking-widest block">
              Departamento: {selectedDept}
            </span>
            <h2 className="text-2xl font-black uppercase tracking-tight mt-0.5">
              Plano de Atividades & Objetivos SMART (2026)
            </h2>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl">
              Consulta os objetivos estratégicos do teu departamento. Marca os objetivos trabalhados neste quadrimestre para submeter comprovativos.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="bg-[#0b1220] p-3 rounded-xl border border-slate-700 text-center">
              <span className="text-xs font-bold uppercase text-slate-400 block tracking-wider">Objetivos Totais</span>
              <span className="text-2xl font-black text-white">{deptObjectives.length}</span>
            </div>

            <div className="bg-[#0b1220] p-3 rounded-xl border border-slate-700 text-center">
              <span className="text-xs font-bold uppercase text-slate-400 block tracking-wider">Submetidos {selectedPeriod}</span>
              <span className="text-2xl font-black text-[#ff6ef6]">{submittedObjectivesList.length}</span>
            </div>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="bg-white p-4 border border-slate-200 rounded-xl shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Pesquisar por código, título ou área..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 pl-9 pr-3 py-2 text-xs rounded-lg focus:border-[#ff6ef6] focus:ring-2 focus:ring-[#ff6ef6]/30 outline-none"
            />
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            {isSubmissionsLocked ? (
              setActiveTab && (
                <button
                  type="button"
                  onClick={() => setActiveTab('submissao')}
                  className="bg-[#151e33] hover:bg-slate-900 text-white font-black uppercase text-xs px-4 py-2 tracking-wider rounded-lg shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <FileCheck className="w-4 h-4 text-[#ff6ef6]" />
                  <span>Ver Resumo das Submissões ({submittedObjectivesList.length})</span>
                </button>
              )
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="text-xs font-bold uppercase tracking-wider px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-slate-400 cursor-pointer"
                >
                  Limpar Seleção
                </button>

                {setActiveTab && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('submissao')}
                    className="bg-[#ff6ef6] hover:bg-pink-400 active:bg-pink-500 text-[#0b1220] font-black uppercase text-xs px-4 py-2 tracking-wider rounded-lg shadow-sm flex items-center gap-1.5 transition-all focus:outline-none focus:ring-2 focus:ring-white cursor-pointer"
                  >
                    <span>Submeter Evidências ({selectedIds.length})</span>
                    <ArrowRight className="w-4 h-4 text-[#0b1220]" />
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Hierarchical Structure View */}
        {Object.keys(hierarchyGrouped).length === 0 ? (
          <div className="bg-white p-12 text-center border border-slate-200 rounded-2xl space-y-3 shadow-sm">
            <FolderTree className="w-12 h-12 text-slate-300 mx-auto" />
            <h3 className="text-sm font-black uppercase text-slate-800 tracking-wider">
              Nenhum objetivo encontrado
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Não existem objetivos do departamento <strong>{selectedDept}</strong> que correspondam aos filtros selecionados.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {Object.entries(hierarchyGrouped).map(([dimensao, pilares]) => (
              <div key={dimensao} className="space-y-4">
                <div className="bg-[#151e33] text-white px-4 py-2.5 rounded-xl border-l-4 border-[#ff6ef6] flex items-center justify-between shadow-sm">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#ff6ef6]" />
                    <h3 className="text-xs font-black uppercase tracking-wider">
                      {dimensao}
                    </h3>
                  </div>
                </div>

                {Object.entries(pilares).map(([pilar, areasChave]) => {
                  const isCollapsed = collapsedPilares[pilar];

                  return (
                    <div key={pilar} className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
                      <div
                        onClick={() => togglePilarCollapse(pilar)}
                        className="bg-slate-100 hover:bg-slate-200/80 px-4 py-3 border-b border-slate-200 cursor-pointer flex items-center justify-between transition-colors"
                      >
                        <div className="flex items-center gap-2">
                          {isCollapsed ? (
                            <ChevronRight className="w-4 h-4 text-slate-500" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-500" />
                          )}
                          <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                            {pilar}
                          </h4>
                        </div>
                      </div>

                      {!isCollapsed && (
                        <div className="p-4 space-y-6">
                          {Object.entries(areasChave).map(([areaChave, areasResp]) => (
                            <div key={areaChave} className="space-y-4 pl-2 border-l-2 border-slate-200">
                              <div className="text-xs font-bold text-slate-600 uppercase tracking-wider bg-slate-50 px-3 py-1.5 rounded inline-block">
                                &bull; Área-Chave: {areaChave}
                              </div>

                              {Object.entries(areasResp).map(([areaResp, objs]) => (
                                <div key={areaResp} className="space-y-3 pl-3">
                                  <div className="text-xs font-semibold text-slate-800">
                                    <strong>Área de Responsabilidade:</strong> {areaResp}
                                  </div>

                                  <div className="space-y-2.5">
                                    {objs.map((obj) => {
                                      const globalProg = getGlobalProgressPct(obj, selectedPeriod);
                                      const is100 = globalProg >= 100;
                                      const isChecked = selectedIds.includes(obj.id);

                                      return (
                                        <div
                                          key={obj.id}
                                          className={`p-4 border rounded-xl transition-all ${
                                            is100
                                              ? 'bg-emerald-50/50 border-emerald-300'
                                              : isChecked
                                              ? 'bg-purple-50/40 border-l-4 border-l-[#ff6ef6] border-slate-300 shadow-sm'
                                              : 'bg-white border-slate-200 hover:border-slate-400'
                                          }`}
                                        >
                                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                                            <div className="space-y-1">
                                              <div className="flex items-center gap-2">
                                                <span className="font-mono font-bold text-xs bg-[#151e33] text-white px-2 py-0.5 rounded">
                                                  {obj.id}
                                                </span>
                                                <span className="text-xs text-slate-500 font-bold">
                                                  Periodicidade: {obj.periodicidade} &bull; Meta: {obj.resultadoChave}
                                                </span>
                                              </div>
                                              <h5 className="font-bold text-sm text-[#151e33]">
                                                {obj.title}
                                              </h5>
                                            </div>

                                            <div className="shrink-0 flex items-center gap-2">
                                              {isSubmissionsLocked ? (
                                                obj.submissions?.[selectedPeriod]?.evidenceLink ? (
                                                  <span className="text-xs font-bold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-300 px-3 py-1.5 rounded-lg flex items-center gap-1.5">
                                                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                                    <span>Submetido</span>
                                                  </span>
                                                ) : (
                                                  <span className="text-xs font-semibold text-slate-400 italic px-2 py-1">
                                                    Não submetido
                                                  </span>
                                                )
                                              ) : (
                                                <button
                                                  type="button"
                                                  onClick={() => toggleObjective(obj.id)}
                                                  className={`text-xs font-black uppercase px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition-all focus:outline-none focus:ring-2 focus:ring-[#ff6ef6]/50 cursor-pointer ${
                                                    isChecked
                                                      ? 'bg-[#ff6ef6] text-[#0b1220] shadow-sm'
                                                      : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300'
                                                  }`}
                                                >
                                                  {isChecked ? (
                                                    <>
                                                      <CheckSquare className="w-4 h-4 text-[#0b1220]" />
                                                      <span>Selecionado para Auditoria</span>
                                                    </>
                                                  ) : (
                                                    <>
                                                      <Square className="w-4 h-4 text-slate-400" />
                                                      <span>Selecionar para Auditoria</span>
                                                    </>
                                                  )}
                                                </button>
                                              )}
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ==========================================
  // ABA: RESUMO QUANDO SUBMISSÕES BLOQUEADAS
  // ==========================================
  if (isSubmissionsLocked) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 font-sans">
        {/* Banner: Submissões Bloqueadas */}
        <div className="bg-amber-50 border-2 border-amber-300 p-6 rounded-2xl shadow-xs flex items-start gap-4 text-amber-950">
          <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-800 shrink-0 mt-0.5">
            <Lock className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="bg-[#151e33] text-white text-[10px] font-bold uppercase px-2.5 py-0.5 rounded">
                {selectedDept} &bull; {selectedPeriod}
              </span>
              <h2 className="text-base sm:text-lg font-black uppercase text-amber-900 tracking-wider">
                Submissões Bloqueadas
              </h2>
            </div>
            <p className="text-xs text-amber-900 font-medium leading-relaxed max-w-3xl">
              O Auditor iniciou a auditoria deste quadrimestre e bloqueou novas submissões. Podes consultar os objetivos e as evidências já submetidas no Resumo.
            </p>
          </div>
        </div>

        {/* Resumo Table in Read-Only */}
        <div className="bg-white p-6 border border-slate-200 rounded-2xl shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-3">
            <div>
              <span className="text-xs font-bold text-[#ff6ef6] uppercase tracking-widest block">
                RESUMO DE SUBMISSÕES EFETUADAS ({selectedPeriod})
              </span>
              <h3 className="text-lg font-black text-[#151e33] uppercase mt-0.5">
                Evidências Submetidas para {selectedDept} ({submittedObjectivesList.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Submissões protegidas em modo somente leitura.
              </p>
            </div>
          </div>

          {submittedObjectivesList.length === 0 ? (
            <div className="p-12 text-center border-2 border-dashed border-slate-200 rounded-xl space-y-3">
              <FileCheck className="w-10 h-10 text-slate-300 mx-auto" />
              <h4 className="font-bold text-sm text-slate-700 uppercase">
                Nenhuma evidência submetida
              </h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Não foram registadas submissões de documentos antes do bloqueio deste quadrimestre.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {submittedObjectivesList.map((obj) => {
                const sub = obj.submissions?.[selectedPeriod];
                return (
                  <div key={obj.id} className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2">
                      <div>
                        <span className="font-mono font-bold text-xs bg-[#151e33] text-white px-2 py-0.5 rounded">
                          {obj.id}
                        </span>
                        <h4 className="font-bold text-sm text-[#151e33] mt-1">
                          {obj.title}
                        </h4>
                      </div>
                      <span className="text-[11px] font-bold text-slate-500 bg-white border border-slate-200 px-2.5 py-1 rounded flex items-center gap-1">
                        <Lock className="w-3 h-3 text-slate-400" />
                        Somente Leitura
                      </span>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div>
                        <span className="font-bold text-slate-500 uppercase tracking-wider block text-xs">
                          Link da Evidência:
                        </span>
                        <a
                          href={sub?.evidenceLink}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#ff6ef6] hover:text-pink-600 underline font-bold inline-flex items-center gap-1"
                        >
                          {sub?.evidenceLink} <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>

                      {sub?.notes && (
                        <div className="p-2.5 bg-blue-50/80 border-l-4 border-blue-600 rounded-r text-xs text-slate-800">
                          <strong className="text-blue-900 block text-xs uppercase mb-0.5">Comentário:</strong>
                          <p className="italic">"{sub.notes}"</p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==========================================
  // ABA: SUBMISSÃO DE EVIDÊNCIAS (INTERATIVO)
  // ==========================================
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 font-sans">
      
      {/* Banner */}
      <div className="bg-white p-6 border-l-4 border-[#ff6ef6] border border-slate-200 rounded-2xl shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <span className="bg-[#151e33] text-white text-xs font-bold uppercase tracking-widest px-2.5 py-1 rounded">
              {selectedDept}
            </span>
            <span className="text-xs font-bold text-[#ff6ef6] uppercase tracking-widest">
              Painel do Auditado &bull; Submissão de Evidências
            </span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-[#151e33] tracking-tight uppercase">
            Submissão de Evidências — {selectedPeriod}
          </h2>
          <p className="text-xs text-slate-600 mt-1 max-w-3xl">
            Passo 1: Seleciona os objetivos trabalhados neste quadrimestre. Passo 2: Insere os links de evidência e comentários para avaliação.
          </p>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center bg-[#151e33] text-white p-1.5 border border-[#ff6ef6] rounded-xl">
          <button
            type="button"
            onClick={() => setSubmissionStep(1)}
            className={`px-3 py-1.5 text-xs font-bold uppercase tracking-widest cursor-pointer transition-all rounded-lg ${
              submissionStep === 1 ? 'bg-[#ff6ef6] text-[#0b1220] font-black' : 'text-slate-400 hover:text-white'
            }`}
          >
            1. Seleção ({selectedIds.length})
          </button>
          <button
            type="button"
            onClick={() => setSubmissionStep(2)}
            className={`px-3 py-1.5 text-xs font-bold uppercase tracking-widest cursor-pointer transition-all rounded-lg ${
              submissionStep === 2 ? 'bg-[#ff6ef6] text-[#0b1220] font-black' : 'text-slate-400 hover:text-white'
            }`}
          >
            2. Evidências & Comentários
          </button>
          <button
            type="button"
            onClick={() => setSubmissionStep(3)}
            className={`px-3 py-1.5 text-xs font-bold uppercase tracking-widest cursor-pointer transition-all rounded-lg ${
              submissionStep === 3 ? 'bg-[#ff6ef6] text-[#0b1220] font-black' : 'text-slate-400 hover:text-white'
            }`}
          >
            3. Resumo ({submittedObjectivesList.length})
          </button>
        </div>
      </div>

      {/* STEP 1: SELEÇÃO DE OBJETIVOS */}
      {submissionStep === 1 && (
        <div className="bg-white p-6 border border-slate-200 rounded-2xl shadow-sm space-y-6">
          <div className="border-b border-slate-200 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold text-[#ff6ef6] uppercase tracking-widest block">
                PASSO 1 DE 2: SELEÇÃO DE OBJETIVOS
              </span>
              <h3 className="text-lg font-black text-[#151e33] uppercase mt-0.5">
                Objetivos do Departamento ({deptObjectives.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isSubmissionsLocked
                  ? 'As submissões encontram-se bloqueadas. Podes consultar os objetivos e o resumo.'
                  : `Marca a checkbox dos objetivos trabalhados em ${selectedPeriod} para os quais vais submeter evidências.`}
              </p>
            </div>

            {!isSubmissionsLocked && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAllPending}
                  className="text-xs font-bold uppercase tracking-wider px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-[#151e33] border border-slate-300 rounded-lg cursor-pointer"
                >
                  Selecionar Pendentes ({pendingCount})
                </button>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="text-xs font-bold uppercase tracking-wider px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-300 rounded-lg cursor-pointer"
                >
                  Limpar Seleção
                </button>
              </div>
            )}
          </div>

          <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1 text-xs">
            {deptObjectives.map((obj) => {
              const globalProg = getGlobalProgressPct(obj, selectedPeriod);
              const is100 = globalProg >= 100;
              const isChecked = selectedIds.includes(obj.id);
              const submission = obj.submissions?.[selectedPeriod];

              return (
                <div
                  key={obj.id}
                  onClick={() => {
                    if (!is100 && !isSubmissionsLocked) toggleObjective(obj.id);
                  }}
                  className={`p-4 border rounded-xl transition-all flex items-start gap-4 ${
                    is100
                      ? 'bg-emerald-50/40 border-emerald-200 opacity-80 cursor-default'
                      : isSubmissionsLocked
                      ? 'bg-white border-slate-200 cursor-default opacity-90'
                      : isChecked
                      ? 'bg-purple-50/40 border-l-4 border-l-[#ff6ef6] border-slate-300 shadow-sm cursor-pointer'
                      : 'bg-white border-slate-200 hover:border-slate-400 cursor-pointer'
                  }`}
                >
                  <button
                    type="button"
                    disabled={is100 || isSubmissionsLocked}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!is100 && !isSubmissionsLocked) toggleObjective(obj.id);
                    }}
                    className="mt-0.5 shrink-0 disabled:cursor-not-allowed"
                  >
                    {is100 ? (
                      <Check className="w-5 h-5 text-emerald-600 stroke-[3]" />
                    ) : isChecked ? (
                      <CheckSquare className="w-5 h-5 text-[#ff6ef6]" />
                    ) : (
                      <Square className="w-5 h-5 text-slate-400" />
                    )}
                  </button>

                  <div className="flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-xs bg-[#151e33] text-white px-2 py-0.5 rounded">
                          {obj.id}
                        </span>
                        <span className="text-slate-500 font-semibold text-xs">
                          {obj.areaResponsabilidade}
                        </span>
                      </div>

                      {is100 ? (
                        <span className="text-xs font-black uppercase tracking-wider bg-emerald-100 text-emerald-900 px-2.5 py-0.5 rounded border border-emerald-300">
                          ✓ 100% Concluído
                        </span>
                      ) : (
                        <span className="text-xs font-bold uppercase tracking-wider bg-slate-100 px-2 py-0.5 text-slate-700 rounded">
                          Progresso: {globalProg}% &bull; Meta: {obj.resultadoChave}
                        </span>
                      )}
                    </div>

                    <h4 className="font-bold text-sm text-[#151e33]">
                      {obj.title}
                    </h4>

                    {submission?.evidenceLink && (
                      <div className="pt-1 text-xs text-emerald-700 font-bold uppercase tracking-wider flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        Evidência Registada: {submission.evidenceLink}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Action Bar */}
          <div className="bg-slate-50 p-4 border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4 rounded-xl">
            <span className="text-xs font-bold text-[#151e33] uppercase tracking-wider">
              {isSubmissionsLocked
                ? `${submittedObjectivesList.length} submissão(ões) registada(s) neste período`
                : `${selectedIds.length} objetivo(s) selecionado(s) para submissão`}
            </span>

            {isSubmissionsLocked ? (
              <button
                type="button"
                onClick={() => setSubmissionStep(3)}
                className="bg-[#151e33] hover:bg-slate-900 text-white font-black uppercase text-xs px-6 py-3 tracking-widest flex items-center gap-2 transition-all rounded-lg shadow-sm cursor-pointer"
              >
                <span>Ver Resumo de Submissões Existentes</span>
                <ArrowRight className="w-4 h-4 text-[#ff6ef6]" />
              </button>
            ) : (
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() => setSubmissionStep(2)}
                className="bg-[#ff6ef6] hover:bg-pink-400 active:bg-pink-500 text-[#0b1220] font-black uppercase text-xs px-6 py-3 tracking-widest flex items-center gap-2 transition-all rounded-lg shadow-sm disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <span>Avançar para Passo 2 (Submeter Links)</span>
                <ArrowRight className="w-4 h-4 text-[#0b1220]" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* STEP 2: REGISTO DE LINKS E COMENTÁRIOS */}
      {submissionStep === 2 && (
        <form onSubmit={handleFinalSubmit} className="bg-white p-6 border border-slate-200 rounded-2xl shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <span className="text-xs font-bold text-[#ff6ef6] uppercase tracking-widest block">
                PASSO 2 DE 2: REGISTO DE EVIDÊNCIAS & COMENTÁRIOS
              </span>
              <h3 className="text-lg font-black text-[#151e33] uppercase mt-0.5">
                Inserir Comprovativos dos Objetivos Selecionados ({selectedObjectivesList.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Insere o link do documento e o comentário explicativo para cada objetivo a auditar.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSubmissionStep(1)}
              className="text-xs font-bold uppercase tracking-wider px-4 py-2 bg-slate-100 hover:bg-slate-200 text-[#151e33] border border-slate-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-[#151e33]" />
              Voltar ao Passo 1 (Seleção)
            </button>
          </div>

          <div className="space-y-6">
            {selectedObjectivesList.map((obj) => {
              const alreadyHasSubmission = Boolean(obj.submissions?.[selectedPeriod]?.evidenceLink && obj.submissions?.[selectedPeriod]?.evidenceLink.trim() !== '');

              return (
                <div key={obj.id} className="p-5 rounded-xl space-y-4 border border-slate-200 bg-slate-50">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-200 pb-2 gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-xs bg-[#151e33] text-white px-2 py-0.5 rounded">
                          {obj.id}
                        </span>
                        {alreadyHasSubmission && (
                          <span className="text-xs font-bold uppercase tracking-wider bg-emerald-100 text-emerald-900 border border-emerald-300 px-2 py-0.5 rounded flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Evidência Ativa Registada
                          </span>
                        )}
                      </div>
                      <h4 className="font-bold text-sm text-[#151e33] mt-1">
                        {obj.title}
                      </h4>
                    </div>

                    <span className="text-xs font-bold uppercase tracking-wider bg-slate-200 px-2.5 py-1 text-slate-800 rounded">
                      {obj.periodicidade} &bull; Meta: {obj.resultadoChave}
                    </span>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block font-bold text-slate-700 uppercase tracking-widest text-xs mb-1">
                        Link da Evidência (Google Drive / Share) *
                      </label>
                      <input
                        type="text"
                        required
                        value={linksMap[obj.id] || ''}
                        onChange={(e) => setLinksMap({ ...linksMap, [obj.id]: e.target.value })}
                        placeholder="https://drive.google.com/... ou link de partilha"
                        className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-slate-900 focus:border-[#ff6ef6] focus:ring-2 focus:ring-[#ff6ef6]/30 outline-none"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 uppercase tracking-widest text-xs mb-1">
                        Comentário ou Notas para a Auditoria (Opcional)
                      </label>
                      <textarea
                        rows={2}
                        value={notesMap[obj.id] || ''}
                        onChange={(e) => setNotesMap({ ...notesMap, [obj.id]: e.target.value })}
                        placeholder="Insere contexto sobre o documento, versão, notas ou esclarecimentos para o auditor..."
                        className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-slate-900 focus:border-[#ff6ef6] focus:ring-2 focus:ring-[#ff6ef6]/30 outline-none"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-between items-center">
            <button
              type="button"
              onClick={() => setSubmissionStep(1)}
              className="bg-slate-100 hover:bg-slate-200 text-[#151e33] font-bold uppercase text-xs px-6 py-3 tracking-widest flex items-center gap-2 border border-slate-300 rounded-lg cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-[#151e33]" />
              <span>Voltar</span>
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className={`bg-[#ff6ef6] hover:bg-pink-400 active:bg-pink-500 text-[#0b1220] font-black uppercase text-xs px-8 py-3.5 tracking-widest rounded-lg flex items-center gap-2 shadow-md transition-all cursor-pointer ${
                isSubmitting ? 'opacity-60 cursor-not-allowed' : ''
              }`}
            >
              <Check className="w-4 h-4 text-[#0b1220]" />
              <span>{isSubmitting ? 'A submeter evidências...' : `Submeter Todas as Evidências (${selectedObjectivesList.length})`}</span>
            </button>
          </div>
        </form>
      )}

      {/* STEP 3: RESUMO DE SUBMISSÕES */}
      {submissionStep === 3 && (
        <div className="bg-white p-6 border border-slate-200 rounded-2xl shadow-sm space-y-6">
          <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold text-[#ff6ef6] uppercase tracking-widest block">
                COMPROVATIVOS ENVIADOS PARA A EQUIPA QM
              </span>
              <h3 className="text-lg font-black text-[#151e33] uppercase mt-0.5">
                Resumo das Submissões Registadas ({submittedObjectivesList.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isSubmissionsLocked
                  ? 'O período está bloqueado. As submissões efetuadas encontram-se em modo de apenas leitura.'
                  : 'Podes editar o link/comentário ou remover submissões antes do encerramento da auditoria.'}
              </p>
            </div>

            {isSubmissionsLocked ? (
              <span className="text-xs font-black uppercase tracking-wider bg-amber-100 text-amber-900 px-3.5 py-2 rounded-lg border border-amber-300 flex items-center gap-1.5 shadow-xs">
                <Lock className="w-3.5 h-3.5 text-amber-700" />
                Submissões Bloqueadas
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setSubmissionStep(1)}
                className="bg-[#151e33] hover:bg-slate-900 text-white font-bold uppercase text-xs px-4 py-2.5 tracking-wider rounded-lg flex items-center gap-2 border border-[#ff6ef6] cursor-pointer shadow-sm"
              >
                <Edit2 className="w-3.5 h-3.5 text-[#ff6ef6]" />
                <span>Adicionar / Editar Submissões</span>
              </button>
            )}
          </div>

          <div className="space-y-4">
            {submittedObjectivesList.map((obj) => {
              const sub = obj.submissions?.[selectedPeriod];
              const isEditing = editingDocId === obj.id;

              return (
                <div key={obj.id} className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2">
                    <div>
                      <span className="font-mono font-bold text-xs bg-[#151e33] text-white px-2 py-0.5 rounded">
                        {obj.id}
                      </span>
                      <h4 className="font-bold text-sm text-[#151e33] mt-1">
                        {obj.title}
                      </h4>
                    </div>

                    {!isSubmissionsLocked ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDocId(obj.id);
                            setEditingUrl(sub?.evidenceLink || '');
                            setEditingNotes(sub?.notes || '');
                          }}
                          className="px-3 py-1.5 text-xs font-bold uppercase bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg flex items-center gap-1 cursor-pointer"
                        >
                          <Edit2 className="w-3 h-3 text-slate-500" />
                          Editar
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoveSubmission(obj.id)}
                          className="px-3 py-1.5 text-xs font-bold uppercase bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3 text-rose-600" />
                          Eliminar
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] font-bold text-slate-500 bg-white border border-slate-200 px-2.5 py-1 rounded flex items-center gap-1">
                        <Lock className="w-3 h-3 text-slate-400" />
                        Bloqueado
                      </span>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="space-y-3 bg-white p-4 border border-purple-200 rounded-lg text-xs">
                      <div>
                        <label className="block font-bold text-slate-700 uppercase mb-1">
                          Link da Evidência
                        </label>
                        <input
                          type="url"
                          value={editingUrl}
                          onChange={(e) => setEditingUrl(e.target.value)}
                          className="w-full border border-slate-300 rounded p-2 text-xs outline-none focus:border-[#ff6ef6]"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 uppercase mb-1">
                          Comentário do Auditado
                        </label>
                        <input
                          type="text"
                          value={editingNotes}
                          onChange={(e) => setEditingNotes(e.target.value)}
                          className="w-full border border-slate-300 rounded p-2 text-xs outline-none focus:border-[#ff6ef6]"
                        />
                      </div>

                      <div className="flex items-center gap-2 justify-end">
                        <button
                          type="button"
                          onClick={() => setEditingDocId(null)}
                          className="px-3 py-1.5 bg-slate-100 text-slate-600 rounded text-xs font-bold uppercase cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEditedLink(obj.id)}
                          className="px-4 py-1.5 bg-[#ff6ef6] text-[#0b1220] rounded text-xs font-black uppercase cursor-pointer"
                        >
                          Guardar Alterações
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2 text-xs">
                      <div>
                        <span className="font-bold text-slate-500 uppercase tracking-wider block text-xs">
                          Link da Evidência:
                        </span>
                        <a
                          href={sub?.evidenceLink}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#ff6ef6] hover:text-pink-600 underline font-bold inline-flex items-center gap-1"
                        >
                          {sub?.evidenceLink} <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>

                      {sub?.notes && (
                        <div className="p-2.5 bg-blue-50/80 border-l-4 border-blue-600 rounded-r text-xs text-slate-800">
                          <strong className="text-blue-900 block text-xs uppercase mb-0.5">Comentário:</strong>
                          <p className="italic">"{sub.notes}"</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

    </div>
  );
};
