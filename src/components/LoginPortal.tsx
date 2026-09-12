import React, { useState } from 'react';
import { UserRole, AuditPeriod, DepartmentName, QuadrimestreControl } from '../types';
import { ALL_DEPARTMENTS } from '../data/constants';
import { loginApi } from '../utils/authUtils';
import { ShieldCheck, UserCheck, FolderTree, Lock, ArrowRight, AlertCircle, Sparkles, Building2, Calendar, KeyRound } from 'lucide-react';

interface LoginPortalProps {
  quadrimestres: QuadrimestreControl[];
  onLoginSuccess: (role: UserRole, dept: DepartmentName, period: AuditPeriod) => void;
}

export const LoginPortal: React.FC<LoginPortalProps> = ({ quadrimestres, onLoginSuccess }) => {
  const [role, setRole] = useState<UserRole>('Auditor');
  const [selectedDept, setSelectedDept] = useState<DepartmentName>('Digital Development');
  const firstUnlocked = quadrimestres.find((q) => !q.locked)?.period || 'Q3';
  const [selectedPeriod, setSelectedPeriod] = useState<AuditPeriod>(firstUnlocked);
  const [password, setPassword] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sync selectedPeriod with available unlocked quadrimestre if currently locked
  React.useEffect(() => {
    if (role !== 'Editor') {
      const current = quadrimestres.find((q) => q.period === selectedPeriod);
      if (current && current.locked) {
        const nextUnlocked = quadrimestres.find((q) => !q.locked)?.period || 'Q3';
        setSelectedPeriod(nextUnlocked);
      }
    }
  }, [quadrimestres, role, selectedPeriod]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (role !== 'Editor') {
      const targetQuad = quadrimestres.find((q) => q.period === selectedPeriod);
      if (targetQuad && targetQuad.locked) {
        setErrorMsg(`O ${targetQuad.label || selectedPeriod} encontra-se bloqueado pelo Administrador. Acesso não autorizado.`);
        return;
      }
    }

    if (!password.trim()) {
      setErrorMsg('Por favor insere a palavra-passe de acesso.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await loginApi(role, password, selectedDept, selectedPeriod);
      if (res.success && res.session) {
        onLoginSuccess(role, selectedDept, selectedPeriod);
      } else {
        setErrorMsg(res.error || 'Credenciais inválidas. Por favor verifica a palavra-passe.');
      }
    } catch (err: any) {
      setErrorMsg('Erro ao autenticar. Verifica se o servidor está ativo.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0b1220] via-[#0f172a] to-[#151e33] text-white flex flex-col justify-between p-4 sm:p-6 lg:p-8 font-sans relative overflow-hidden">
      
      {/* Ambient background glows */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-[#ff6ef6]/10 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none"></div>

      {/* Top Brand Nav */}
      <div className="max-w-7xl mx-auto w-full flex items-center justify-between border-b border-slate-800/80 pb-4 relative z-10">
        <div className="flex items-center gap-3">
          <div className="bg-white rounded-xl p-1.5 shadow-md flex items-center justify-center">
            <img
              src="/assets/yme_logo.png"
              alt="YME Logo"
              className="w-8 h-8 object-contain"
            />
          </div>
          <div>
            <span className="text-sm font-black tracking-tight text-white uppercase flex items-center gap-1.5">
              YME <span className="text-[#ff6ef6]">&bull;</span> Audit & Quality Management
            </span>
            <span className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider block">
              Young Minho Enterprise &bull; Plataforma Institucional
            </span>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-xs font-semibold text-slate-400">
          <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
          <span>Sistema Ativo &bull; 2026</span>
        </div>
      </div>

      {/* Main Login Card */}
      <div className="max-w-md w-full mx-auto my-8 bg-[#0f172a]/90 backdrop-blur-xl border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-2xl relative z-10 ring-1 ring-[#ff6ef6]/20">
        
        <div className="mb-6 text-center space-y-2">
          <div className="inline-flex p-3 bg-slate-900 border border-slate-800 rounded-2xl shadow-inner mb-1">
            <img
              src="/assets/yme_logo.png"
              alt="YME Logo"
              className="w-12 h-12 object-contain bg-white rounded-xl p-1 shadow-sm"
            />
          </div>
          <h2 className="text-xl font-black text-white uppercase tracking-tight">
            Portal de Acesso YME
          </h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Seleciona o teu perfil, departamento e introduz a palavra-passe autorizada.
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4 text-xs">
          
          {/* Profile Selection */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-2">
              1. Perfil de Utilizador
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#151e33] border border-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setRole('Auditado')}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 text-[11px] uppercase tracking-wider font-extrabold rounded-lg transition-all focus:outline-none cursor-pointer ${
                  role === 'Auditado'
                    ? 'bg-[#ff6ef6] text-[#0b1220] shadow font-black'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Auditado</span>
              </button>

              <button
                type="button"
                onClick={() => setRole('Auditor')}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 text-[11px] uppercase tracking-wider font-extrabold rounded-lg transition-all focus:outline-none cursor-pointer ${
                  role === 'Auditor'
                    ? 'bg-[#ff6ef6] text-[#0b1220] shadow font-black'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Auditor</span>
              </button>

              <button
                type="button"
                onClick={() => setRole('Editor')}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 text-[11px] uppercase tracking-wider font-extrabold rounded-lg transition-all focus:outline-none cursor-pointer ${
                  role === 'Editor'
                    ? 'bg-[#ff6ef6] text-[#0b1220] shadow font-black'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <FolderTree className="w-3.5 h-3.5 shrink-0" />
                <span>Editor</span>
              </button>
            </div>
          </div>

          {/* Department Selection (Auditado & Auditor only) */}
          {role !== 'Editor' && (
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                2. Departamento / Taskgroup
              </label>
              <div className="relative">
                <select
                  value={selectedDept}
                  onChange={(e) => setSelectedDept(e.target.value as DepartmentName)}
                  className="w-full bg-[#151e33] border border-slate-700 text-white p-2.5 text-xs font-bold focus:border-[#ff6ef6] focus:ring-2 focus:ring-[#ff6ef6]/30 outline-none rounded-xl cursor-pointer"
                >
                  {ALL_DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Quadrimestre Selection (Auditado & Auditor only) */}
          {role !== 'Editor' && (
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                3. Quadrimestre
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {quadrimestres.map((q) => {
                  const isLocked = Boolean(q.locked);
                  const isSelected = selectedPeriod === q.period;

                  return (
                    <button
                      key={q.period}
                      type="button"
                      disabled={isLocked}
                      onClick={() => {
                        if (!isLocked) {
                          setSelectedPeriod(q.period);
                          setErrorMsg(null);
                        } else {
                          setErrorMsg(`O ${q.label || q.period} encontra-se bloqueado pelo Administrador.`);
                        }
                      }}
                      className={`p-2 text-center border rounded-xl transition-all focus:outline-none ${
                        isLocked
                          ? 'border-slate-800/80 bg-slate-900/40 text-slate-500 opacity-60 cursor-not-allowed'
                          : isSelected
                          ? 'border-[#ff6ef6] bg-[#ff6ef6]/15 text-white font-black ring-1 ring-[#ff6ef6] cursor-pointer'
                          : 'border-slate-700/80 bg-[#151e33] text-slate-300 hover:text-white hover:border-slate-500 cursor-pointer'
                      }`}
                    >
                      <span className="block text-xs font-bold">{q.period}</span>
                      <span className={`text-[9px] block mt-0.5 font-semibold ${isLocked ? 'text-rose-400' : isSelected ? 'text-[#ff6ef6]' : 'text-emerald-400'}`}>
                        {isLocked ? '🔒 Trancado' : '✅ Aberto'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Password Input */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5">
              {role === 'Editor' ? '2. Palavra-passe do Administrador' : '4. Palavra-passe de Acesso'}
            </label>

            <div className="relative">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Introduz a palavra-passe"
                className="w-full bg-[#151e33] border border-slate-700 text-white p-2.5 pr-10 text-xs font-mono focus:border-[#ff6ef6] focus:ring-2 focus:ring-[#ff6ef6]/30 outline-none rounded-xl"
              />
              <KeyRound className="w-4 h-4 text-slate-500 absolute right-3 top-3" />
            </div>
          </div>

          {/* Error Message */}
          {errorMsg && (
            <div className="p-3 bg-rose-950/60 border border-rose-600 text-rose-200 text-xs font-bold rounded-xl flex items-start gap-2 animate-shake">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading}
            className={`w-full bg-[#ff6ef6] hover:bg-pink-400 active:bg-pink-500 text-[#0b1220] font-black uppercase text-xs tracking-wider py-3 px-4 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-pink-500/10 transition-all focus:outline-none focus:ring-2 focus:ring-white/50 cursor-pointer ${
              isLoading ? 'opacity-70 cursor-not-allowed' : ''
            }`}
          >
            <span>{isLoading ? 'A autenticar no servidor...' : 'Entrar na Plataforma'}</span>
            <ArrowRight className="w-4 h-4 text-[#0b1220]" />
          </button>

        </form>

        <div className="mt-5 pt-3 border-t border-slate-800/80 text-center text-[11px] text-slate-400">
          Acesso reservado aos membros autorizados da Young Minho Enterprise.
        </div>
      </div>

      {/* Bottom Footer */}
      <footer className="max-w-7xl mx-auto w-full text-center text-xs text-slate-500 font-medium py-2 relative z-10">
        &copy; 2026 Young Minho Enterprise &bull; Todos os direitos reservados.
      </footer>
    </div>
  );
};
