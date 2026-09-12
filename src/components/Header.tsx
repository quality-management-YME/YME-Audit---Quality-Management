import React from 'react';
import { UserRole, AuditPeriod, DepartmentName, QuadrimestreControl } from '../types';
import { LogOut, RotateCcw, Building2, UserCheck, ShieldCheck, Lock, BookOpen, BarChart3, FileCheck, User } from 'lucide-react';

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

  const currentQuad = quadrimestres?.find((q) => q.period === selectedPeriod);
  const isLocked = Boolean(currentQuad?.locked || currentQuad?.submissionsLocked);

  return (
    <header className="bg-[#0f172a] text-white border-b border-slate-800 sticky top-0 z-40 backdrop-blur-md bg-opacity-95 shadow-lg">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Top Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-3.5">
          
          {/* Logo & Brand Hierarchy */}
          <div className="flex items-center gap-3.5">
            <div className="relative group shrink-0">
              <div className="absolute -inset-0.5 bg-gradient-to-r from-[#ff6ef6] to-pink-400 rounded-xl blur opacity-30 group-hover:opacity-60 transition duration-300"></div>
              <div className="relative bg-white rounded-xl p-1.5 shadow-md flex items-center justify-center">
                <img
                  src="/assets/yme_logo.png"
                  alt="Young Minho Enterprise"
                  className="w-8 h-8 object-contain"
                />
              </div>
            </div>

            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="text-sm font-black tracking-tight text-white uppercase flex items-center gap-1.5">
                  YME <span className="text-[#ff6ef6] font-bold">&bull;</span>
                  <span className="text-slate-200 font-extrabold tracking-normal">Audit & Quality Management</span>
                </span>
              </div>
              
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#ff6ef6]">
                  Young Minho Enterprise
                </span>
                <span className="text-slate-600 text-xs">&bull;</span>
                <span className="text-[11px] font-medium text-slate-400">
                  {role === 'Editor' ? 'Plataforma de Administração' : `${selectedDept} (${periodLabel})`}
                </span>
              </div>
            </div>
          </div>

          {/* User Context & Actions */}
          <div className="flex items-center gap-3">
            
            {/* Context Pill (For Auditado & Auditor) */}
            {role !== 'Editor' && (
              <div className="hidden md:flex items-center gap-2 bg-slate-900/90 border border-slate-800 rounded-full px-3.5 py-1 text-xs">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                <span className="font-bold text-slate-300">{selectedDept}</span>
                <span className="text-slate-600">/</span>
                <span className="font-extrabold text-[#ff6ef6]">{selectedPeriod}</span>
                {isLocked && (
                  <span className="ml-1 text-[10px] bg-rose-950/80 text-rose-300 border border-rose-800/60 px-1.5 py-0.2 rounded-full font-bold">
                    🔒 Trancado
                  </span>
                )}
              </div>
            )}

            {/* Role Badge */}
            <div className="flex items-center gap-1.5 bg-slate-800/70 border border-slate-700/60 rounded-full px-3 py-1 text-xs">
              <User className="w-3.5 h-3.5 text-[#ff6ef6]" />
              <span className="font-extrabold uppercase tracking-wider text-slate-200 text-[11px]">{role}</span>
            </div>

            {/* Reset Button (Editor Only) */}
            {role === 'Editor' && onOpenResetModal && (
              <button
                type="button"
                onClick={onOpenResetModal}
                title="Restauração de Dados do Sistema"
                className="flex items-center gap-1.5 text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-[#ff6ef6] text-xs font-bold uppercase tracking-wider px-3 py-1.5 rounded-lg transition-all focus:outline-none focus:ring-2 focus:ring-[#ff6ef6]/50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#ff6ef6]" />
                <span className="hidden sm:inline">Restaurar</span>
              </button>
            )}

            {/* Logout Button */}
            <button
              type="button"
              onClick={onLogout}
              title="Terminar Sessão"
              className="flex items-center gap-1.5 bg-[#ff6ef6] hover:bg-pink-400 active:bg-pink-500 text-[#0b1220] font-black uppercase text-xs tracking-wider px-3.5 py-1.5 rounded-lg transition-all shadow-md hover:shadow-pink-500/20 focus:outline-none focus:ring-2 focus:ring-white/50 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair</span>
            </button>
          </div>

        </div>

        {/* Navigation Bar / Tabs */}
        <nav className="flex items-center gap-2 overflow-x-auto py-1 border-t border-slate-800/60 scrollbar-none">
          
          {/* AUDITADO TABS */}
          {role === 'Auditado' && (() => {
            const isSubmissionsLocked = Boolean(
              quadrimestres?.find((q) => q.period === selectedPeriod)?.submissionsLocked ||
              quadrimestres?.find((q) => q.period === selectedPeriod)?.locked
            );

            return (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('plano')}
                  className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                    activeTab === 'plano'
                      ? 'bg-[#ff6ef6] text-[#0b1220] shadow-sm font-black'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                  }`}
                >
                  <Building2 className="w-4 h-4 shrink-0" />
                  <span>Plano de Atividades</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('submissao')}
                  className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                    activeTab === 'submissao'
                      ? 'bg-[#ff6ef6] text-[#0b1220] shadow-sm font-black'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                  }`}
                >
                  {isSubmissionsLocked ? (
                    <>
                      <FileCheck className="w-4 h-4 shrink-0" />
                      <span>Resumo das Submissões</span>
                      <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded-full font-bold ml-1">
                        🔒 Bloqueado
                      </span>
                    </>
                  ) : (
                    <>
                      <UserCheck className="w-4 h-4 shrink-0" />
                      <span>Submissão de Evidências</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('instrucoes')}
                  className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                    activeTab === 'instrucoes'
                      ? 'bg-[#ff6ef6] text-[#0b1220] shadow-sm font-black'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                  }`}
                >
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span>Critérios & Normas de Qualidade</span>
                </button>
              </>
            );
          })()}

          {/* AUDITOR TABS */}
          {role === 'Auditor' && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('auditoria')}
                className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'auditoria'
                    ? 'bg-[#ff6ef6] text-[#0b1220] shadow-sm font-black'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Fluxo de Auditoria</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'dashboard'
                    ? 'bg-[#ff6ef6] text-[#0b1220] shadow-sm font-black'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}
              >
                <BarChart3 className="w-4 h-4 shrink-0" />
                <span>Dashboard Operacional</span>
              </button>
            </>
          )}

          {/* EDITOR TABS */}
          {role === 'Editor' && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('plano')}
                className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'plano'
                    ? 'bg-[#ff6ef6] text-[#0b1220] shadow-sm font-black'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}
              >
                <Building2 className="w-4 h-4 shrink-0" />
                <span>Plano de Atividades</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('importacao')}
                className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'importacao'
                    ? 'bg-[#ff6ef6] text-[#0b1220] shadow-sm font-black'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}
              >
                <UserCheck className="w-4 h-4 shrink-0" />
                <span>Importar Excel / CSV</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('quadrimestres')}
                className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'quadrimestres'
                    ? 'bg-[#ff6ef6] text-[#0b1220] shadow-sm font-black'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}
              >
                <Lock className="w-4 h-4 shrink-0" />
                <span>Controlo de Quadrimestres</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'dashboard'
                    ? 'bg-[#ff6ef6] text-[#0b1220] shadow-sm font-black'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}
              >
                <BarChart3 className="w-4 h-4 shrink-0" />
                <span>Dashboard Consolidado</span>
              </button>
            </>
          )}

        </nav>

      </div>
    </header>
  );
};
