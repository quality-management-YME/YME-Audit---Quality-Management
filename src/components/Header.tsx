import React from 'react';
import { UserRole, AuditPeriod, DepartmentName, QuadrimestreControl } from '../types';
import { LogOut, RotateCcw, Building2, UserCheck, ShieldCheck, Lock, BookOpen, BarChart3, FileCheck } from 'lucide-react';

interface HeaderProps {
  role: UserRole;
  selectedDept: DepartmentName;
  selectedPeriod: AuditPeriod;
  quadrimestres?: QuadrimestreControl[];
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onLogout: () => void;
  onOpenResetModal?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  role,
  selectedDept,
  selectedPeriod,
  quadrimestres,
  activeTab,
  setActiveTab,
  onLogout,
  onOpenResetModal
}) => {
  const periodLabel =
    selectedPeriod === 'Q1'
      ? '1.º Quadrimestre'
      : selectedPeriod === 'Q2'
      ? '2.º Quadrimestre'
      : selectedPeriod === 'Q3'
      ? '3.º Quadrimestre'
      : 'Auditoria Final';

  return (
    <header className="bg-[#151e33] text-white border-b-4 border-[#ff6ef6] shrink-0">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 space-y-3">
        
        {/* Top Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          
          {/* Logo & Context Identification */}
          <div className="flex items-center space-x-3.5">
            <img
              src="/assets/yme_logo.png"
              alt="Young Minho Enterprise"
              className="w-10 h-10 object-contain bg-white rounded p-1 shrink-0 shadow-sm"
            />
            <div className="h-8 w-[1px] bg-white/20 hidden sm:block"></div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {role === 'Editor' ? (
                  <h1 className="text-base sm:text-lg font-black tracking-tight uppercase text-white">
                    <span>Editor &bull; <span className="text-[#ff6ef6]">Gestão do Plano de Atividades</span></span>
                  </h1>
                ) : (
                  <h1 className="text-base sm:text-lg font-black tracking-tight uppercase text-white flex items-center gap-1.5">
                    <span>{selectedDept}</span>
                    <span className="text-slate-400">&bull;</span>
                    <span className="text-[#ff6ef6]">{periodLabel}</span>
                  </h1>
                )}
              </div>
              <p className="text-xs text-slate-300 uppercase tracking-widest font-bold mt-0.5">
                Young Minho Enterprise
              </p>
            </div>
          </div>

          {/* Actions: Reset (Editor Only) & Logout */}
          <div className="flex items-center gap-2.5">
            {/* ONLY EDITOR CAN RESTORE DATA */}
            {role === 'Editor' && onOpenResetModal && (
              <button
                onClick={onOpenResetModal}
                title="Restauração de Dados do Sistema"
                className="flex items-center gap-1.5 text-slate-200 hover:text-white bg-[#0b1220] border border-slate-700 hover:border-[#ff6ef6] text-xs font-bold uppercase tracking-wider px-3.5 py-1.5 rounded transition-all focus:outline-none focus:ring-2 focus:ring-[#ff6ef6]/50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#ff6ef6]" />
                <span>Restaurar Dados</span>
              </button>
            )}

            <button
              onClick={onLogout}
              title="Terminar Sessão"
              className="flex items-center gap-1.5 bg-[#ff6ef6] hover:bg-pink-400 active:bg-pink-500 text-[#0b1220] font-black uppercase text-xs tracking-widest px-4 py-1.5 rounded transition-all shadow-sm focus:outline-none focus:ring-2 focus:ring-white/50 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 text-[#0b1220]" />
              <span>Sair</span>
            </button>
          </div>

        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-6 border-t border-slate-800/80 pt-2.5 overflow-x-auto text-xs uppercase tracking-widest font-bold">
          
          {/* AUDITADO TABS (No operational dashboard!) */}
          {role === 'Auditado' && (() => {
            const isSubmissionsLocked = Boolean(
              quadrimestres?.find((q) => q.period === selectedPeriod)?.submissionsLocked ||
              quadrimestres?.find((q) => q.period === selectedPeriod)?.locked
            );

            return (
              <>
                <button
                  onClick={() => setActiveTab('plano')}
                  className={`flex items-center gap-2 pb-2 transition-all whitespace-nowrap cursor-pointer ${
                    activeTab === 'plano'
                      ? 'text-[#ff6ef6] border-b-2 border-[#ff6ef6]'
                      : 'text-slate-300 hover:text-white opacity-60 hover:opacity-100'
                  }`}
                >
                  <Building2 className="w-4 h-4 text-[#ff6ef6]" />
                  Plano de Atividades (2026)
                </button>

                <button
                  onClick={() => setActiveTab('submissao')}
                  className={`flex items-center gap-2 pb-2 transition-all whitespace-nowrap cursor-pointer ${
                    activeTab === 'submissao'
                      ? 'text-[#ff6ef6] border-b-2 border-[#ff6ef6]'
                      : 'text-slate-300 hover:text-white opacity-60 hover:opacity-100'
                  }`}
                >
                  {isSubmissionsLocked ? (
                    <>
                      <FileCheck className="w-4 h-4 text-[#ff6ef6]" />
                      <span>Resumo das Submissões</span>
                      <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded font-bold">
                        🔒 Bloqueado
                      </span>
                    </>
                  ) : (
                    <>
                      <UserCheck className="w-4 h-4 text-[#ff6ef6]" />
                      <span>Submissão de Evidências</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => setActiveTab('instrucoes')}
                  className={`flex items-center gap-2 pb-2 transition-all whitespace-nowrap cursor-pointer ${
                    activeTab === 'instrucoes'
                      ? 'text-[#ff6ef6] border-b-2 border-[#ff6ef6]'
                      : 'text-slate-300 hover:text-white opacity-60 hover:opacity-100'
                  }`}
                >
                  <BookOpen className="w-4 h-4 text-[#ff6ef6]" />
                  Critérios & Regras
                </button>
              </>
            );
          })()}

          {/* AUDITOR TABS */}
          {role === 'Auditor' && (
            <>
              <button
                onClick={() => setActiveTab('auditoria')}
                className={`flex items-center gap-2 pb-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'auditoria'
                    ? 'text-[#ff6ef6] border-b-2 border-[#ff6ef6]'
                    : 'text-slate-300 hover:text-white opacity-60 hover:opacity-100'
                }`}
              >
                <ShieldCheck className="w-4 h-4 text-[#ff6ef6]" />
                Fluxo Sequencial de Auditoria
              </button>

              <button
                onClick={() => setActiveTab('dashboard')}
                className={`flex items-center gap-2 pb-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'dashboard'
                    ? 'text-[#ff6ef6] border-b-2 border-[#ff6ef6]'
                    : 'text-slate-300 hover:text-white opacity-60 hover:opacity-100'
                }`}
              >
                <BarChart3 className="w-4 h-4 text-[#ff6ef6]" />
                Dashboard Operacional
              </button>
            </>
          )}

          {/* EDITOR TABS */}
          {role === 'Editor' && (
            <>
              <button
                onClick={() => setActiveTab('plano')}
                className={`flex items-center gap-2 pb-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'plano'
                    ? 'text-[#ff6ef6] border-b-2 border-[#ff6ef6]'
                    : 'text-slate-300 hover:text-white opacity-60 hover:opacity-100'
                }`}
              >
                <Building2 className="w-4 h-4 text-[#ff6ef6]" />
                Plano de Atividades & Objetivos
              </button>

              <button
                onClick={() => setActiveTab('importacao')}
                className={`flex items-center gap-2 pb-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'importacao'
                    ? 'text-[#ff6ef6] border-b-2 border-[#ff6ef6]'
                    : 'text-slate-300 hover:text-white opacity-60 hover:opacity-100'
                }`}
              >
                <UserCheck className="w-4 h-4 text-[#ff6ef6]" />
                Importar Excel / CSV
              </button>

              <button
                onClick={() => setActiveTab('quadrimestres')}
                className={`flex items-center gap-2 pb-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'quadrimestres'
                    ? 'text-[#ff6ef6] border-b-2 border-[#ff6ef6]'
                    : 'text-slate-300 hover:text-white opacity-60 hover:opacity-100'
                }`}
              >
                <Lock className="w-4 h-4 text-[#ff6ef6]" />
                Controlo de Quadrimestres
              </button>

              <button
                onClick={() => setActiveTab('dashboard')}
                className={`flex items-center gap-2 pb-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'dashboard'
                    ? 'text-[#ff6ef6] border-b-2 border-[#ff6ef6]'
                    : 'text-slate-300 hover:text-white opacity-60 hover:opacity-100'
                }`}
              >
                <BarChart3 className="w-4 h-4 text-[#ff6ef6]" />
                Dashboard Consolidado
              </button>
            </>
          )}

        </div>

      </div>
    </header>
  );
};
