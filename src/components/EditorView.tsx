import React, { useState, useMemo } from 'react';
import {
  SMARTObjective,
  DepartmentName,
  AuditPeriod,
  QuadrimestreControl,
  ActivityType
} from '../types';
import { ALL_DEPARTMENTS } from '../data/constants';
import { parseExcelOrCsvFile, ParsedRowResult } from '../utils/excelParser';
import { evaluateObjectiveTimeline } from '../utils/auditEvaluationEngine';
import { getStoredToken } from '../utils/authUtils';
import {
  LayoutDashboard,
  FileSpreadsheet,
  Layers,
  Calendar,
  Upload,
  Download,
  Plus,
  Search,
  CheckCircle2,
  Lock,
  Unlock,
  AlertTriangle,
  Edit2,
  Trash2,
  Eye,
  ArrowRight,
  FolderTree,
  Building2,
  Table as TableIcon,
  X,
  RotateCcw,
  Check,
  Sparkles,
  AlertCircle,
  Database
} from 'lucide-react';

interface EditorViewProps {
  objectives: SMARTObjective[];
  onSaveObjective: (obj: SMARTObjective) => Promise<void>;
  onImportObjectives: (objectives: SMARTObjective[], mode: 'replace' | 'merge') => Promise<void>;
  quadrimestres: QuadrimestreControl[];
  onToggleQuadrimestreLock: (period: AuditPeriod) => void;
  onResetAllData: () => Promise<void>;
  onResetAuditData: (dept: DepartmentName | 'TODOS', period: AuditPeriod) => Promise<void>;
  activeSubTab?: 'plano' | 'importacao' | 'quadrimestres' | 'dashboard';
  setActiveSubTab?: (tab: 'plano' | 'importacao' | 'quadrimestres' | 'dashboard') => void;
}

export const EditorView: React.FC<EditorViewProps> = ({
  objectives,
  onSaveObjective,
  onImportObjectives,
  quadrimestres,
  onToggleQuadrimestreLock,
  onResetAllData,
  onResetAuditData,
  activeSubTab = 'plano',
  setActiveSubTab
}) => {
  // Navigation
  const [currentTab, setCurrentTab] = useState<'plano' | 'importacao' | 'quadrimestres' | 'dashboard'>(
    activeSubTab
  );

  const activeTab = setActiveSubTab ? activeSubTab : currentTab;
  const setTab = setActiveSubTab ? setActiveSubTab : setCurrentTab;

  // Plano Tab sub-modes: 'table' or 'adicionar'
  const [planoMode, setPlanoMode] = useState<'table' | 'adicionar'>('table');

  // Search & Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<string>('TODOS');
  const [selectedPilarFilter, setSelectedPilarFilter] = useState<string>('TODOS');

  // Editing Objective Modal State
  const [editingObj, setEditingObj] = useState<SMARTObjective | null>(null);
  const [viewingDetailObj, setViewingDetailObj] = useState<SMARTObjective | null>(null);

  // Manual Add Form State
  const [newPilar, setNewPilar] = useState('A.1. Enquadramento Legal');
  const [newAreaChave, setNewAreaChave] = useState('A.1.1. Legalidade em Projetos');
  const [newAreaResp, setNewAreaResp] = useState('A.1.1.1. Projetos Externos');
  const [newDimensao, setNewDimensao] = useState('A. Gestão Financeira e Legal');
  const [newTitle, setNewTitle] = useState('');
  const [newPeriodicidade, setNewPeriodicidade] = useState<'Anual' | 'Semestral' | 'Quadrimestral' | 'Mensal'>('Anual');
  const [newTipoAtividade, setNewTipoAtividade] = useState<ActivityType>('Documento');
  const [newResultadoChave, setNewResultadoChave] = useState<number>(1);
  const [newDepartment, setNewDepartment] = useState<DepartmentName>('Digital Development');
  const [newResponsavel, setNewResponsavel] = useState('DigitalR');

  // File Upload State
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedRowResult[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importSuccessMsg, setImportSuccessMsg] = useState<string | null>(null);
  const [showConfirmReplaceModal, setShowConfirmReplaceModal] = useState(false);

  // Reset Modal State (for specific audit reset and all audits reset)
  const [showResetAuditModal, setShowResetAuditModal] = useState(false);
  const [showResetAllAuditsModal, setShowResetAllAuditsModal] = useState(false);
  const [resetAuditDept, setResetAuditDept] = useState<DepartmentName | 'TODOS'>('TODOS');
  const [resetAuditPeriod, setResetAuditPeriod] = useState<AuditPeriod>('Q3');
  const [isResetting, setIsResetting] = useState(false);

  // Filtered Objectives List
  const filteredObjectives = useMemo(() => {
    const cleanDept = selectedDeptFilter.trim();
    const cleanPilar = selectedPilarFilter.trim();
    const cleanSearch = searchTerm.trim().toLowerCase();

    return objectives.filter((obj) => {
      // 1. Department filter: STRICT
      if (cleanDept !== 'TODOS') {
        const objDept = (obj.primaryDepartment || '').trim();
        if (objDept !== cleanDept) {
          return false;
        }
      }

      // 2. Pilar filter: STRICT
      if (cleanPilar !== 'TODOS') {
        const objPilar = (obj.pilar || '').trim();
        if (objPilar !== cleanPilar) {
          return false;
        }
      }

      // 3. Search term filter
      if (cleanSearch !== '') {
        const matchesId = (obj.id || '').toLowerCase().includes(cleanSearch);
        const matchesCode = (obj.objetivoCode || '').toLowerCase().includes(cleanSearch);
        const matchesTitle = (obj.title || '').toLowerCase().includes(cleanSearch);
        const matchesArea = (obj.areaResponsabilidade || '').toLowerCase().includes(cleanSearch);
        const matchesPilar = (obj.pilar || '').toLowerCase().includes(cleanSearch);
        if (!matchesId && !matchesCode && !matchesTitle && !matchesArea && !matchesPilar) {
          return false;
        }
      }

      return true;
    });
  }, [objectives, searchTerm, selectedDeptFilter, selectedPilarFilter]);

  const distinctPilares = useMemo(() => {
    const relevantObjs =
      selectedDeptFilter === 'TODOS'
        ? objectives
        : objectives.filter((o) => (o.primaryDepartment || '').trim() === selectedDeptFilter.trim());
    return Array.from(new Set(relevantObjs.map((o) => o.pilar))).filter(Boolean);
  }, [objectives, selectedDeptFilter]);

  // Handle File Selection and Automatic Parsing
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadFile(file);
    setIsParsing(true);
    setParseError(null);
    setImportSuccessMsg(null);

    try {
      const results = await parseExcelOrCsvFile(file);
      setParsedRows(results.rows);
      if (results.rows.length === 0) {
        setParseError('O ficheiro não contém linhas de dados válidas.');
      }
    } catch (err: any) {
      setParseError(`Erro ao interpretar ficheiro: ${err.message || String(err)}`);
      setParsedRows([]);
    } finally {
      setIsParsing(false);
    }
  };

  // Convert parsed rows to SMARTObjectives
  const convertParsedRowsToObjectives = (rows: ParsedRowResult[]): SMARTObjective[] => {
    return rows
      .filter((r) => Boolean(r.objective))
      .map((r, idx) => {
        const o = r.objective!;
        const timeline = evaluateObjectiveTimeline(o);
        return {
          ...o,
          id: o.id || `OBJ_${Date.now()}_${idx}`,
          q1Achieved: timeline.q1Achieved,
          q1Percentage: timeline.q1Percentage,
          q1Status: timeline.q1Status,
          q2Achieved: timeline.q2Achieved,
          q2Percentage: timeline.q2Percentage,
          q2Status: timeline.q2Status,
          q3Achieved: timeline.q3Achieved,
          q3Percentage: timeline.q3Percentage,
          q3Status: timeline.q3Status,
          finalAchieved: timeline.finalAchieved,
          finalPercentage: timeline.finalPercentage,
          finalStatus: timeline.finalStatus
        };
      });
  };

  // Execute Import: Replace or Merge
  const executeImport = async (mode: 'replace' | 'merge') => {
    const validObjs = convertParsedRowsToObjectives(parsedRows);
    if (validObjs.length === 0) {
      alert('Não existem objetivos válidos para importar.');
      return;
    }

    setIsImporting(true);
    try {
      await onImportObjectives(validObjs, mode);
      setImportSuccessMsg(
        mode === 'replace'
          ? `Base de dados substituída com sucesso (${validObjs.length} objetivos carregados).`
          : `Dados integrados com sucesso (${validObjs.length} objetivos processados).`
      );
      setUploadFile(null);
      setParsedRows([]);
      setShowConfirmReplaceModal(false);
    } catch (err: any) {
      alert(`Erro na importação: ${err.message || String(err)}`);
    } finally {
      setIsImporting(false);
    }
  };

  // Save manual new objective
  const handleSaveNewObjective = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      alert('Por favor introduz o título do objetivo.');
      return;
    }

    const nextId = `OBJ.${Date.now().toString().slice(-6)}.`;
    const rawObj: SMARTObjective = {
      id: nextId,
      dimensaoEstrategica: newDimensao,
      pilar: newPilar,
      areaChave: newAreaChave,
      areaResponsabilidade: newAreaResp,
      title: newTitle.trim(),
      periodicidade: newPeriodicidade,
      tipoAtividade: newTipoAtividade,
      resultadoChave: newResultadoChave || 1,
      q1Achieved: 0,
      q1Percentage: 0,
      q1Status: 0,
      q2Achieved: 0,
      q2Percentage: 0,
      q2Status: 0,
      q3Achieved: 0,
      q3Percentage: 0,
      q3Status: 0,
      finalAchieved: 0,
      finalPercentage: 0,
      finalStatus: 0,
      responsavel: newResponsavel,
      primaryDepartment: newDepartment,
      sharedDepartments: [],
      submissions: {},
      status: 'Por Começar',
      esforço: 5,
      impacto: 5
    };

    await onSaveObjective(rawObj);
    setNewTitle('');
    setPlanoMode('table');
  };

  // Save edited objective (with audit notes update)
  const handleSaveEditedObj = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingObj) return;

    await onSaveObjective(editingObj);
    setEditingObj(null);
  };

  // Execute Specific Audit Reset
  const handleExecuteResetAudit = async () => {
    setIsResetting(true);
    try {
      await onResetAuditData(resetAuditDept, resetAuditPeriod);
      setShowResetAuditModal(false);
      alert(`Auditoria de ${resetAuditDept} (${resetAuditPeriod}) restaurada a zero com sucesso.`);
    } catch (err: any) {
      alert(`Erro ao restaurar auditoria: ${err.message || String(err)}`);
    } finally {
      setIsResetting(false);
    }
  };

  // Execute Reset of All Audits Progress (Columns 14-21)
  const handleExecuteResetAllAudits = async () => {
    setIsResetting(true);
    try {
      await onResetAllData();
      setShowResetAllAuditsModal(false);
      alert('Dados das auditorias de todos os objetivos restaurados a zero com sucesso.');
    } catch (err: any) {
      alert(`Erro ao restaurar dados: ${err.message || String(err)}`);
    } finally {
      setIsResetting(false);
    }
  };

  // Download complete JSON backup
  const handleDownloadBackup = async () => {
    try {
      const token = getStoredToken();
      const res = await fetch('/api/data/backup', {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) throw new Error('Falha ao descarregar cópia de segurança.');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `YME_Audit_Backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(`Erro ao descarregar cópia de segurança: ${err.message || String(err)}`);
    }
  };

  // Restore complete JSON backup
  const handleRestoreBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const confirmRestore = window.confirm(
      'Tens a certeza que desejas restaurar esta cópia de segurança? Todos os dados atuais serão substituídos pelo ficheiro selecionado.'
    );
    if (!confirmRestore) {
      e.target.value = '';
      return;
    }

    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const token = getStoredToken();
      const res = await fetch('/api/data/restore-backup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(json)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Falha ao restaurar cópia de segurança.');
      }
      alert('Cópia de segurança restaurada com sucesso! A aplicação será atualizada.');
      window.location.reload();
    } catch (err: any) {
      alert(`Erro ao restaurar cópia de segurança: ${err.message || String(err)}`);
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 font-sans">
      
      {/* Top Banner */}
      <div className="bg-[#0f172a] text-white p-7 border-b-4 border-[#ff6ef6] rounded-3xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="bg-[#ff6ef6] text-[#0b1220] font-black text-xs uppercase tracking-wider px-2.5 py-0.5 rounded-md shadow-xs">
              Perfil Editor
            </span>
            <span className="text-xs text-slate-300 font-bold uppercase tracking-wider">
              Administração Global do Plano de Atividades
            </span>
          </div>
          <h2 className="text-2xl font-black uppercase tracking-tight mt-0.5">
            Gestão & Controlo de Auditorias YME
          </h2>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
            Edição de objetivos, importação/merge de folhas de cálculo Excel/CSV, gestão de bloqueios de quadrimestres, cópias de segurança e persistência de dados.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadBackup}
            title="Descarregar ficheiro JSON com todos os objetivos e auditorias"
            className="bg-emerald-700/80 hover:bg-emerald-600 text-white border border-emerald-500/60 font-bold uppercase text-xs px-3.5 py-2.5 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
          >
            <Download className="w-3.5 h-3.5 text-emerald-200" />
            <span>Descarregar Backup JSON</span>
          </button>

          <label
            title="Restaurar a base de dados a partir de um ficheiro JSON de backup"
            className="bg-blue-700/80 hover:bg-blue-600 text-white border border-blue-500/60 font-bold uppercase text-xs px-3.5 py-2.5 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
          >
            <Upload className="w-3.5 h-3.5 text-blue-200" />
            <span>Restaurar Backup JSON</span>
            <input
              type="file"
              accept=".json"
              onChange={handleRestoreBackupFile}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={() => setShowResetAuditModal(true)}
            className="bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 hover:border-[#ff6ef6] font-bold uppercase text-xs px-3.5 py-2.5 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#ff6ef6]" />
            <span>Restaurar Quadrimestre</span>
          </button>

          <button
            type="button"
            onClick={() => setShowResetAllAuditsModal(true)}
            className="bg-rose-950/60 hover:bg-rose-900/80 text-rose-200 border border-rose-800/80 hover:border-rose-500 font-bold uppercase text-xs px-3.5 py-2.5 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
          >
            <RotateCcw className="w-3.5 h-3.5 text-rose-400" />
            <span>Restaurar Todos os Dados</span>
          </button>
        </div>
      </div>

      {/* Main Sub-Tab Bar */}
      <div className="bg-slate-100/90 p-1.5 rounded-2xl flex items-center gap-1.5 overflow-x-auto text-xs uppercase tracking-wider font-bold border border-slate-200/60">
        <button
          type="button"
          onClick={() => setTab('plano')}
          className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeTab === 'plano'
              ? 'bg-[#0f172a] text-white shadow-xs font-black'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
          }`}
        >
          <Building2 className="w-4 h-4 text-[#ff6ef6]" />
          <span>Plano de Atividades ({objectives.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('importacao')}
          className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeTab === 'importacao'
              ? 'bg-[#0f172a] text-white shadow-xs font-black'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
          }`}
        >
          <Upload className="w-4 h-4 text-[#ff6ef6]" />
          <span>Importar Excel / CSV</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('quadrimestres')}
          className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeTab === 'quadrimestres'
              ? 'bg-[#0f172a] text-white shadow-xs font-black'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
          }`}
        >
          <Lock className="w-4 h-4 text-[#ff6ef6]" />
          <span>Controlo de Quadrimestres</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('dashboard')}
          className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeTab === 'dashboard'
              ? 'bg-[#0f172a] text-white shadow-xs font-black'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
          }`}
        >
          <LayoutDashboard className="w-4 h-4 text-[#ff6ef6]" />
          <span>Dashboard Geral</span>
        </button>
      </div>

      {/* ========================================== */}
      {/* TAB 1: PLANO DE ATIVIDADES & OBJETIVOS */}
      {/* ========================================== */}
      {activeTab === 'plano' && (
        <div className="space-y-6">
          
          {/* Controls Bar */}
          <div className="bg-white p-5 border border-slate-200/80 rounded-3xl shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              <div className="relative w-full md:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  placeholder="Pesquisar objetivo..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-slate-50/80 border border-slate-200/90 pl-9 pr-3.5 py-2.5 text-xs rounded-xl focus:border-[#ff6ef6] focus:ring-2 focus:ring-[#ff6ef6]/20 outline-none text-slate-800 font-medium transition-all"
                />
              </div>

              <select
                value={selectedDeptFilter}
                onChange={(e) => setSelectedDeptFilter(e.target.value)}
                className="bg-slate-50/80 border border-slate-200/90 text-slate-800 text-xs font-bold px-3.5 py-2.5 rounded-xl outline-none cursor-pointer hover:border-slate-300 transition-all"
              >
                <option value="TODOS">Todos os Departamentos</option>
                {ALL_DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>

              <select
                value={selectedPilarFilter}
                onChange={(e) => setSelectedPilarFilter(e.target.value)}
                className="bg-slate-50/80 border border-slate-200/90 text-slate-800 text-xs font-bold px-3.5 py-2.5 rounded-xl outline-none cursor-pointer max-w-xs truncate hover:border-slate-300 transition-all"
              >
                <option value="TODOS">Todos os Pilares</option>
                {distinctPilares.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto justify-end">
              <button
                type="button"
                onClick={() => setPlanoMode(planoMode === 'adicionar' ? 'table' : 'adicionar')}
                className="bg-[#0f172a] hover:bg-slate-900 text-white font-bold uppercase text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 border border-[#ff6ef6]/50 shadow-xs cursor-pointer transition-all"
              >
                <Plus className="w-4 h-4 text-[#ff6ef6]" />
                <span>{planoMode === 'adicionar' ? 'Ver Tabela de Objetivos' : 'Adicionar Novo Objetivo'}</span>
              </button>
            </div>
          </div>

          {/* Form: Add Objective */}
          {planoMode === 'adicionar' ? (
            <form onSubmit={handleSaveNewObjective} className="bg-white p-7 border border-slate-200/80 rounded-3xl shadow-xs space-y-6">
              <div className="border-b border-slate-100 pb-3.5">
                <h3 className="text-lg font-black uppercase text-[#0f172a]">
                  Criar Novo Objetivo SMART
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1.5">Título do Objetivo *</label>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="ex: Implementar novo portal de auditorias..."
                    className="w-full bg-slate-50/80 border border-slate-200/90 rounded-xl p-3 text-xs focus:border-[#ff6ef6] outline-none text-slate-800"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1.5">Departamento Responsável *</label>
                  <select
                    value={newDepartment}
                    onChange={(e) => setNewDepartment(e.target.value as DepartmentName)}
                    className="w-full bg-slate-50/80 border border-slate-200/90 rounded-xl p-3 text-xs font-bold outline-none cursor-pointer text-slate-800"
                  >
                    {ALL_DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1.5">Periodicidade *</label>
                  <select
                    value={newPeriodicidade}
                    onChange={(e) => setNewPeriodicidade(e.target.value as any)}
                    className="w-full bg-slate-50/80 border border-slate-200/90 rounded-xl p-3 text-xs font-bold outline-none cursor-pointer text-slate-800"
                  >
                    <option value="Anual">Anual</option>
                    <option value="Quadrimestral">Quadrimestral</option>
                    <option value="Mensal">Mensal (12 meses / 3 meses por quadrimestre)</option>
                    <option value="Semestral">Semestral</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1.5">Tipo de Atividade *</label>
                  <select
                    value={newTipoAtividade}
                    onChange={(e) => setNewTipoAtividade(e.target.value as ActivityType)}
                    className="w-full bg-slate-50/80 border border-slate-200/90 rounded-xl p-3 text-xs font-bold outline-none cursor-pointer text-slate-800"
                  >
                    <option value="Documento">Documento (Elegível para Auditoria de Normas)</option>
                    <option value="Atividade">Atividade / Meta Numérica</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1.5">Meta Anual (Resultado-Chave) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={newResultadoChave}
                    onChange={(e) => setNewResultadoChave(Number(e.target.value))}
                    className="w-full bg-slate-50/80 border border-slate-200/90 rounded-xl p-3 text-xs font-bold outline-none text-slate-800"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1.5">Área de Responsabilidade</label>
                  <input
                    type="text"
                    value={newAreaResp}
                    onChange={(e) => setNewAreaResp(e.target.value)}
                    className="w-full bg-slate-50/80 border border-slate-200/90 rounded-xl p-3 text-xs outline-none text-slate-800"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPlanoMode('table')}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold uppercase cursor-pointer transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-[#ff6ef6] hover:bg-pink-400 active:bg-pink-500 text-[#0b1220] font-black uppercase text-xs rounded-xl cursor-pointer shadow-md transition-all"
                >
                  Gravar Objetivo
                </button>
              </div>
            </form>
          ) : (
            /* Objectives List Table */
            <div className="bg-white border border-slate-200/80 rounded-3xl shadow-xs overflow-hidden">
              <div className="p-5 bg-slate-50/70 border-b border-slate-200/80 flex items-center justify-between">
                <h4 className="font-extrabold text-sm uppercase text-[#0f172a] tracking-wide">
                  Lista Geral de Objetivos ({filteredObjectives.length} Apresentados)
                </h4>
                <span className="text-xs text-slate-500 font-bold uppercase">
                  Clica em Editar para alterar notas de auditorias ou parâmetros
                </span>
              </div>

              <div className="overflow-x-auto max-h-[650px]">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-[#0f172a] text-white uppercase text-xs tracking-wider sticky top-0 z-10 font-bold">
                    <tr>
                      <th className="p-3 border border-slate-800">Código</th>
                      <th className="p-3 border border-slate-800 min-w-[200px]">Título do Objetivo</th>
                      <th className="p-3 border border-slate-800">Departamento</th>
                      <th className="p-3 border border-slate-800 text-center">Periodicidade</th>
                      <th className="p-3 border border-slate-800 text-center">Tipo</th>
                      <th className="p-3 border border-slate-800 text-center">Meta</th>

                      <th className="p-3 border border-slate-800 text-center">Auditoria #1</th>
                      <th className="p-3 border border-slate-800 text-center">Estado Q1</th>

                      <th className="p-3 border border-slate-800 text-center">Auditoria #2</th>
                      <th className="p-3 border border-slate-800 text-center">Estado Q2</th>

                      <th className="p-3 border border-slate-800 text-center">Auditoria #3</th>
                      <th className="p-3 border border-slate-800 text-center">Estado Q3</th>

                      <th className="p-3 border border-slate-800 text-center">Auditoria Final</th>
                      <th className="p-3 border border-slate-800 text-center">Estado Final</th>

                      <th className="p-3 border border-slate-800 text-center">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-medium">
                    {filteredObjectives.map((obj) => {
                      return (
                        <tr key={`${obj.primaryDepartment}_${obj.id}`} className="hover:bg-slate-50/80 transition-colors">
                          <td className="p-3 border border-slate-200 font-mono font-bold text-xs text-[#0f172a]">
                            {obj.objetivoCode || obj.id}
                          </td>
                          <td className="p-3 border border-slate-200 text-xs font-semibold text-[#0f172a]">
                            {obj.title}
                          </td>
                          <td className="p-3 border border-slate-200 text-xs font-bold text-slate-700">
                            {obj.primaryDepartment}
                          </td>
                          <td className="p-3 border border-slate-200 text-center text-xs text-slate-600">
                            {obj.periodicidade}
                          </td>
                          <td className="p-3 border border-slate-200 text-center text-xs">
                            <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                              obj.tipoAtividade === 'Documento' ? 'bg-blue-50 text-blue-800 border border-blue-200/60' : 'bg-emerald-50 text-emerald-800 border border-emerald-200/60'
                            }`}>
                              {obj.tipoAtividade}
                            </span>
                          </td>
                          <td className="p-3 border border-slate-200 text-center font-mono font-bold text-xs">
                            {obj.resultadoChave}
                          </td>

                          <td className="p-3 border border-slate-200 text-center font-mono text-xs">{obj.q1Achieved ?? 0}</td>
                          <td className="p-3 border border-slate-200 text-center font-mono text-xs font-bold text-slate-700">{obj.q1Status ?? 0}</td>

                          <td className="p-3 border border-slate-200 text-center font-mono text-xs">{obj.q2Achieved ?? 0}</td>
                          <td className="p-3 border border-slate-200 text-center font-mono text-xs font-bold text-slate-700">{obj.q2Status ?? 0}</td>

                          <td className="p-3 border border-slate-200 text-center font-mono text-xs">{obj.q3Achieved ?? 0}</td>
                          <td className="p-3 border border-slate-200 text-center font-mono text-xs font-bold text-slate-700">{obj.q3Status ?? 0}</td>

                          <td className="p-3 border border-slate-200 text-center font-mono text-xs">{obj.finalAchieved ?? 0}</td>
                          <td className="p-3 border border-slate-200 text-center font-mono text-xs font-bold text-slate-700">{obj.finalStatus ?? 0}</td>

                          <td className="p-3 border border-slate-200 text-center">
                            <button
                              type="button"
                              onClick={() => setEditingObj({ ...obj })}
                              className="px-3 py-1 bg-slate-100 hover:bg-[#ff6ef6] hover:text-[#0b1220] text-slate-700 font-bold uppercase rounded-lg text-xs transition-all cursor-pointer shadow-2xs"
                            >
                              Editar
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================== */}
      {/* TAB 2: IMPORTAR EXCEL / CSV SIMPLIFICADO */}
      {/* ========================================== */}
      {activeTab === 'importacao' && (
        <div className="space-y-6">
          <div className="bg-white p-7 border border-slate-200/80 rounded-3xl shadow-xs space-y-6">
            <div className="border-b border-slate-100 pb-3.5">
              <span className="text-[11px] font-black text-[#ff6ef6] uppercase tracking-widest block">
                IMPORTAÇÃO INTELIGENTE DE DADOS
              </span>
              <h3 className="text-xl font-black uppercase text-[#0f172a] mt-0.5 tracking-tight">
                Upload de Folha de Cálculo (.xlsx, .xls, .csv)
              </h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                O sistema identifica automaticamente o formato do ficheiro. Após a análise, escolhe se pretendes substituir a base de dados ou fazer merge/atualização inteligente.
              </p>
            </div>

            {/* Upload Box */}
            <div className="border-2 border-dashed border-slate-200/90 hover:border-[#ff6ef6] rounded-3xl p-10 text-center transition-all bg-slate-50/50">
              <Upload className="w-12 h-12 text-[#ff6ef6] mx-auto mb-3.5" />
              <h4 className="text-sm font-black uppercase text-[#0f172a]">
                Seleciona o Ficheiro Excel ou CSV
              </h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 mb-5 leading-relaxed">
                Arrasta para aqui o ficheiro do Plano de Atividades oficial ou clica no botão abaixo.
              </p>

              <label className="bg-[#0f172a] hover:bg-slate-900 text-white font-bold uppercase text-xs px-6 py-3.5 rounded-xl border border-[#ff6ef6]/50 cursor-pointer shadow-xs inline-flex items-center gap-2 transition-all">
                <FileSpreadsheet className="w-4 h-4 text-[#ff6ef6]" />
                <span>Escolher Ficheiro (.xlsx, .xls, .csv)</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            {isParsing && (
              <div className="p-4 bg-pink-50/50 border border-pink-200/70 text-pink-900 text-xs font-bold rounded-2xl flex items-center gap-2.5 shadow-2xs">
                <Sparkles className="w-4 h-4 text-[#ff6ef6] animate-spin" />
                <span>A analisar ficheiro e estrutura das colunas...</span>
              </div>
            )}

            {parseError && (
              <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold rounded-2xl flex items-center gap-2.5 shadow-2xs">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{parseError}</span>
              </div>
            )}

            {importSuccessMsg && (
              <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold rounded-2xl flex items-center gap-2.5 shadow-2xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{importSuccessMsg}</span>
              </div>
            )}

            {/* Preview of Parsed Rows */}
            {parsedRows.length > 0 && (
              <div className="space-y-4 pt-4 border-t border-slate-100">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h4 className="font-extrabold text-sm text-[#0f172a] uppercase">
                      Pré-visualização: {parsedRows.length} linhas identificadas ({parsedRows.filter((r) => Boolean(r.objective)).length} válidas)
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Clica no botão para concluir a importação oficial dos dados:
                    </p>
                  </div>

                  {/* Single Import Action */}
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={isImporting}
                      onClick={() => setShowConfirmReplaceModal(true)}
                      className="bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-black uppercase text-xs px-6 py-3.5 rounded-xl cursor-pointer shadow-md flex items-center gap-2 transition-all"
                    >
                      <Check className="w-4 h-4 text-white" />
                      <span>Importar / Substituir Base de Dados Completa</span>
                    </button>
                  </div>
                </div>

                <div className="border border-slate-200/80 rounded-2xl overflow-hidden max-h-80 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#0f172a] uppercase text-xs font-bold text-white sticky top-0">
                      <tr>
                        <th className="p-2.5 border border-slate-800">#</th>
                        <th className="p-2.5 border border-slate-800">Código</th>
                        <th className="p-2.5 border border-slate-800">Título</th>
                        <th className="p-2.5 border border-slate-800">Departamento</th>
                        <th className="p-2.5 border border-slate-800 text-center">Periodicidade</th>
                        <th className="p-2.5 border border-slate-800 text-center">Meta</th>
                        <th className="p-2.5 border border-slate-800 text-center">Q1</th>
                        <th className="p-2.5 border border-slate-800 text-center">Q2</th>
                        <th className="p-2.5 border border-slate-800 text-center">Q3</th>
                        <th className="p-2.5 border border-slate-800 text-center">Final</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-medium">
                      {parsedRows.slice(0, 50).map((r, i) => (
                        <tr key={i} className="hover:bg-slate-50/80 transition-colors">
                          <td className="p-2.5 border border-slate-200 font-mono text-slate-400">{i + 1}</td>
                          <td className="p-2.5 border border-slate-200 font-mono font-bold text-[#0f172a]">{r.objective?.id || '-'}</td>
                          <td className="p-2.5 border border-slate-200 font-semibold text-slate-900">{r.objective?.title || '-'}</td>
                          <td className="p-2.5 border border-slate-200 text-slate-700">{r.objective?.primaryDepartment || '-'}</td>
                          <td className="p-2.5 border border-slate-200 text-center text-slate-600">{r.objective?.periodicidade || '-'}</td>
                          <td className="p-2.5 border border-slate-200 text-center font-mono font-bold">{r.objective?.resultadoChave || 0}</td>
                          <td className="p-2.5 border border-slate-200 text-center font-mono">{r.objective?.q1Achieved || 0}</td>
                          <td className="p-2.5 border border-slate-200 text-center font-mono">{r.objective?.q2Achieved || 0}</td>
                          <td className="p-2.5 border border-slate-200 text-center font-mono">{r.objective?.q3Achieved || 0}</td>
                          <td className="p-2.5 border border-slate-200 text-center font-mono">{r.objective?.finalAchieved || 0}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* TAB 3: CONTROLO DE QUADRIMESTRES */}
      {/* ========================================== */}
      {activeTab === 'quadrimestres' && (
        <div className="bg-white p-7 border border-slate-200/80 rounded-3xl shadow-xs space-y-6">
          <div className="border-b border-slate-100 pb-3.5">
            <span className="text-[11px] font-black text-[#ff6ef6] uppercase tracking-widest block">
              GESTÃO DE PERÍODOS DE AUDITORIA
            </span>
            <h3 className="text-xl font-black uppercase text-[#0f172a] mt-0.5 tracking-tight">
              Bloqueio / Abertura de Quadrimestres
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Quando um quadrimestre está bloqueado, Auditados e Auditores não conseguem efetuar submissões ou alterações para esse período.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {quadrimestres.map((q) => (
              <div
                key={q.period}
                className={`p-6 rounded-3xl border-2 transition-all space-y-4 shadow-xs ${
                  q.locked
                    ? 'bg-rose-50/40 border-rose-200'
                    : 'bg-emerald-50/40 border-emerald-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-slate-500">{q.period}</span>
                  <span className={`text-[11px] font-black uppercase px-2.5 py-0.5 rounded-md ${
                    q.locked ? 'bg-rose-100 text-rose-900 border border-rose-200' : 'bg-emerald-100 text-emerald-900 border border-emerald-200'
                  }`}>
                    {q.locked ? '🔒 Bloqueado' : '🔓 Aberto'}
                  </span>
                </div>

                <h4 className="font-extrabold text-base text-[#0f172a]">
                  {q.label}
                </h4>

                <button
                  type="button"
                  onClick={() => onToggleQuadrimestreLock(q.period)}
                  className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs ${
                    q.locked
                      ? 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white'
                      : 'bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white'
                  }`}
                >
                  {q.locked ? (
                    <>
                      <Unlock className="w-4 h-4" />
                      <span>Desbloquear Período</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>Bloquear Período</span>
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* TAB 4: DASHBOARD GERAL */}
      {/* ========================================== */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
            <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-1.5">
              <span className="text-xs uppercase font-bold text-slate-400 block tracking-wider">Total de Objetivos</span>
              <span className="text-3xl font-mono font-black text-[#0f172a]">{objectives.length}</span>
            </div>

            <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-1.5">
              <span className="text-xs uppercase font-bold text-slate-400 block tracking-wider">Departamentos Oficiais</span>
              <span className="text-3xl font-mono font-black text-[#ff6ef6]">{ALL_DEPARTMENTS.length}</span>
            </div>

            <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-1.5">
              <span className="text-xs uppercase font-bold text-slate-400 block tracking-wider">Períodos Abertos</span>
              <span className="text-3xl font-mono font-black text-emerald-600">{quadrimestres.filter((q) => !q.locked).length} / {quadrimestres.length}</span>
            </div>

            <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-1.5">
              <span className="text-xs uppercase font-bold text-slate-400 block tracking-wider">Pilares Estratégicos</span>
              <span className="text-3xl font-mono font-black text-blue-600">{distinctPilares.length}</span>
            </div>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* MODAL: EDIT OBJECTIVE & AUDIT NOTES */}
      {/* ========================================== */}
      {editingObj && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fadeIn">
          <form
            onSubmit={handleSaveEditedObj}
            className="bg-white max-w-2xl w-full rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="bg-[#0f172a] text-white p-5 flex items-center justify-between border-b-4 border-[#ff6ef6]">
              <div>
                <span className="text-[10px] font-black text-[#ff6ef6] uppercase tracking-widest">
                  Editar Objetivo & Notas de Auditoria
                </span>
                <h4 className="text-base font-black uppercase">{editingObj.id}</h4>
              </div>
              <button
                type="button"
                onClick={() => setEditingObj(null)}
                className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 sm:p-7 space-y-5 overflow-y-auto text-xs flex-1">
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1.5">Título do Objetivo</label>
                <input
                  type="text"
                  required
                  value={editingObj.title}
                  onChange={(e) => setEditingObj({ ...editingObj, title: e.target.value })}
                  className="w-full bg-slate-50/80 border border-slate-200/90 rounded-xl p-3 text-xs outline-none focus:border-[#ff6ef6] text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1.5">Periodicidade</label>
                  <select
                    value={editingObj.periodicidade}
                    onChange={(e) => setEditingObj({ ...editingObj, periodicidade: e.target.value as any })}
                    className="w-full bg-slate-50/80 border border-slate-200/90 rounded-xl p-3 text-xs font-bold outline-none cursor-pointer text-slate-800"
                  >
                    <option value="Anual">Anual</option>
                    <option value="Quadrimestral">Quadrimestral</option>
                    <option value="Mensal">Mensal</option>
                    <option value="Semestral">Semestral</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1.5">Meta Anual</label>
                  <input
                    type="number"
                    value={editingObj.resultadoChave}
                    onChange={(e) => setEditingObj({ ...editingObj, resultadoChave: Number(e.target.value) })}
                    className="w-full bg-slate-50/80 border border-slate-200/90 rounded-xl p-3 text-xs font-bold outline-none text-slate-800"
                  />
                </div>
              </div>

              {/* AUDIT SCORES ADJUSTMENT */}
              <div className="p-5 bg-pink-50/40 border border-pink-200/70 rounded-2xl space-y-3.5">
                <span className="font-extrabold text-xs text-[#0f172a] uppercase tracking-wider block">
                  Notas das Auditorias (Atualização Automática de Estados):
                </span>

                <div className="grid grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">Auditoria #1 (Q1)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={editingObj.q1Achieved}
                      onChange={(e) => setEditingObj({ ...editingObj, q1Achieved: Number(e.target.value) })}
                      className="w-full bg-white border border-slate-200/90 rounded-xl p-2.5 text-xs font-mono font-bold text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">Auditoria #2 (Q2)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={editingObj.q2Achieved}
                      onChange={(e) => setEditingObj({ ...editingObj, q2Achieved: Number(e.target.value) })}
                      className="w-full bg-white border border-slate-200/90 rounded-xl p-2.5 text-xs font-mono font-bold text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-[#0f172a] mb-1.5">Auditoria #3 (Q3)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={editingObj.q3Achieved}
                      onChange={(e) => setEditingObj({ ...editingObj, q3Achieved: Number(e.target.value) })}
                      className="w-full bg-white border border-pink-300 rounded-xl p-2.5 text-xs font-mono font-bold text-pink-950"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">Auditoria Final</label>
                    <input
                      type="number"
                      step="0.01"
                      value={editingObj.finalAchieved}
                      onChange={(e) => setEditingObj({ ...editingObj, finalAchieved: Number(e.target.value) })}
                      className="w-full bg-white border border-slate-200/90 rounded-xl p-2.5 text-xs font-mono font-bold text-slate-900"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-slate-50/80 p-5 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditingObj(null)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold uppercase cursor-pointer transition-all"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 bg-[#ff6ef6] hover:bg-pink-400 active:bg-pink-500 text-[#0b1220] font-black uppercase text-xs rounded-xl cursor-pointer shadow-md transition-all"
              >
                Guardar e Recalcular
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================== */}
      {/* MODAL: CONFIRM REPLACE DATABASE */}
      {/* ========================================== */}
      {showConfirmReplaceModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white max-w-md w-full rounded-3xl shadow-2xl border-2 border-rose-500 p-7 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <AlertTriangle className="w-8 h-8 shrink-0" />
              <h4 className="text-lg font-black uppercase">Substituir Base de Dados?</h4>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Esta ação irá <strong>substituir completamente</strong> todos os objetivos e dados existentes pelos dados deste ficheiro. Tens a certeza que desejas avançar?
            </p>
            <div className="flex items-center justify-end gap-3 pt-3">
              <button
                type="button"
                onClick={() => setShowConfirmReplaceModal(false)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold uppercase cursor-pointer transition-all"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => executeImport('replace')}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white font-black uppercase text-xs rounded-xl cursor-pointer shadow-md transition-all"
              >
                Sim, Substituir Tudo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* MODAL: RESET SPECIFIC AUDIT */}
      {/* ========================================== */}
      {showResetAuditModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white max-w-md w-full rounded-3xl shadow-2xl border border-slate-200 p-7 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-5 h-5 text-[#ff6ef6]" />
                <h4 className="text-base font-black uppercase text-[#0f172a]">Restaurar Auditoria</h4>
              </div>
              <button
                type="button"
                onClick={() => setShowResetAuditModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Esta operação repõe a zero a auditoria selecionada para o departamento indicado, limpando as submissões e recalculando o estado inicial.
            </p>

            <div className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1.5">Departamento</label>
                <select
                  value={resetAuditDept}
                  onChange={(e) => setResetAuditDept(e.target.value as DepartmentName | 'TODOS')}
                  className="w-full bg-slate-50/80 border border-slate-200/90 rounded-xl p-3 text-xs font-bold outline-none cursor-pointer text-slate-800"
                >
                  <option value="TODOS">🌐 Todos os Departamentos</option>
                  {ALL_DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1.5">Período / Quadrimestre</label>
                <select
                  value={resetAuditPeriod}
                  onChange={(e) => setResetAuditPeriod(e.target.value as AuditPeriod)}
                  className="w-full bg-slate-50/80 border border-slate-200/90 rounded-xl p-3 text-xs font-bold outline-none cursor-pointer text-slate-800"
                >
                  <option value="Q1">1.º Quadrimestre (Q1)</option>
                  <option value="Q2">2.º Quadrimestre (Q2)</option>
                  <option value="Q3">3.º Quadrimestre (Q3)</option>
                  <option value="Final">Auditoria Final</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3.5 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowResetAuditModal(false)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold uppercase cursor-pointer transition-all"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isResetting}
                onClick={handleExecuteResetAudit}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white font-black uppercase text-xs rounded-xl cursor-pointer shadow-md transition-all"
              >
                {isResetting ? 'A restaurar...' : 'Restaurar Quadrimestre'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* MODAL: RESET ALL AUDITS PROGRESS */}
      {/* ========================================== */}
      {showResetAllAuditsModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white max-w-md w-full rounded-3xl shadow-2xl border-2 border-rose-500 p-7 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <AlertTriangle className="w-8 h-8 shrink-0" />
              <h4 className="text-lg font-black uppercase text-[#0f172a]">Restaurar Todos os Dados</h4>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Esta ação irá <strong>apagar todos os resultados e estados das auditorias (Colunas 14 a 21)</strong> em todos os objetivos ({objectives.length} objetivos), repondo o progresso global a 0%. Os objetivos e a sua estrutura mantêm-se intactos.
            </p>
            <div className="flex items-center justify-end gap-3 pt-3">
              <button
                type="button"
                onClick={() => setShowResetAllAuditsModal(false)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold uppercase cursor-pointer transition-all"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isResetting}
                onClick={handleExecuteResetAllAudits}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white font-black uppercase text-xs rounded-xl cursor-pointer shadow-md transition-all"
              >
                {isResetting ? 'A restaurar...' : 'Sim, Restaurar Todos os Dados'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
