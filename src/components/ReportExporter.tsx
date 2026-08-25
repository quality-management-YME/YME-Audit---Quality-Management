import React, { useState } from 'react';
import { SMARTObjective, DepartmentName, AuditPeriod } from '../types';
import { computeDepartmentMetrics } from '../utils/auditCalculations';
import { FileSpreadsheet, FileText, Sparkles } from 'lucide-react';
import { exportPeriodObjectivesToExcel } from '../utils/excelExporter';
import { GoogleDocModal } from './GoogleDocModal';

interface ReportExporterProps {
  objectives: SMARTObjective[];
  selectedDept: DepartmentName;
  selectedPeriod: AuditPeriod;
}

export const ReportExporter: React.FC<ReportExporterProps> = ({
  objectives,
  selectedDept,
  selectedPeriod
}) => {
  const [isGoogleDocModalOpen, setIsGoogleDocModalOpen] = useState(false);
  const metrics = computeDepartmentMetrics(objectives, selectedDept, selectedPeriod);

  const deptObjs = objectives.filter(
    (o) => o.primaryDepartment === selectedDept || (o.sharedDepartments && o.sharedDepartments.includes(selectedDept))
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      
      {/* Export Controls Bar */}
      <div className="bg-[#151e33] text-white p-6 border-b-4 border-[#ff6ef6] rounded-2xl shadow-md flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <span className="text-[10px] font-bold text-[#ff6ef6] uppercase tracking-widest block">
            Consolidação & Exportação Oficial
          </span>
          <h2 className="text-2xl font-black uppercase tracking-tight text-white mt-0.5">
            Relatório de Auditoria Departamental — YME
          </h2>
          <p className="text-xs text-slate-300 mt-1">
            Gera a versão oficial do relatório para Google Docs (com estrutura idêntica aos templates corporativos da YME) ou exporta a matriz de dados em Excel (.xlsx).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => exportPeriodObjectivesToExcel(objectives, selectedDept, selectedPeriod)}
            className="bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold uppercase text-[11px] tracking-widest px-4 py-3 rounded-lg transition-all flex items-center gap-2 shadow-md cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Exportar Excel (.xlsx)</span>
          </button>

          <button
            onClick={() => setIsGoogleDocModalOpen(true)}
            className="bg-[#ff6ef6] hover:bg-pink-400 active:bg-pink-500 text-slate-950 font-black uppercase text-[11px] tracking-widest px-4 py-3 rounded-lg transition-all flex items-center gap-2 shadow-md cursor-pointer"
          >
            <FileText className="w-4 h-4 text-slate-950" />
            <span>Gerar Relatório (Google Docs)</span>
          </button>
        </div>
      </div>

      {/* Overview Card */}
      <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-slate-900 font-black uppercase text-sm">
          <Sparkles className="w-4 h-4 text-[#ff6ef6]" />
          <span>Visão Geral dos Resultados Consolidados &bull; {selectedDept} ({selectedPeriod})</span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-2">
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-widest">Total Objetivos</span>
            <span className="text-2xl font-black text-[#151e33]">{deptObjs.length}</span>
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-widest">Cumprimento {selectedPeriod}</span>
            <span className="text-2xl font-black text-[#ff6ef6]">{metrics.nonBinaryProgress}%</span>
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-widest">Progresso Global YTD</span>
            <span className="text-2xl font-black text-blue-600">{metrics.binaryPercentage}%</span>
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-widest">Estatuto Departamental</span>
            <span className="text-2xl font-black text-emerald-600">{metrics.quadrant}</span>
          </div>
        </div>
      </div>

      {/* Google Docs Modal */}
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
