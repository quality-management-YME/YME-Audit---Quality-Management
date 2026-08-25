import React, { useState } from 'react';
import { UserRole, AuditPeriod, DepartmentName, QuadrimestreControl } from '../types';
import { ALL_DEPARTMENTS } from '../data/initialData';
import { loginApi } from '../utils/authUtils';
import { ShieldCheck, UserCheck, FolderTree, Lock, ArrowRight, AlertCircle, Sparkles } from 'lucide-react';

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
    <div className="min-h-screen bg-[#151e33] text-white flex flex-col justify-between p-4 sm:p-6 lg:p-8 font-sans">
      
      {/* Top Brand Nav */}
      <div className="max-w-7xl mx-auto w-full flex items-center justify-between border-b border-white/10 pb-4">
        <div className="flex items-center gap-3">
          <img
            src="/assets/yme_logo.png"
            alt="YME Logo"
            className="w-10 h-10 object-contain bg-white rounded p-1"
          />
          <div>
            <span className="text-xs uppercase tracking-widest font-black text-[#ff6ef6] block">
              Audit & Quality Management
            </span>
            <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider">
              Young Minho Enterprise &bull; Portal de Autenticação
            </span>
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#ff6ef6] bg-[#0b1220] border border-[#ff6ef6]/30 px-3 py-1.5 rounded">
          <Sparkles className="w-3.5 h-3.5" />
          Acesso Seguro &bull; Servidor YME
        </div>
      </div>

      {/* Main Login Card */}
      <div className="max-w-lg w-full mx-auto my-8 bg-[#0b1220] border-2 border-[#151e33] rounded-2xl ring-1 ring-[#ff6ef6]/30 p-6 sm:p-8 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-[#ff6ef6]" />
        
        <div className="mb-6 space-y-2 text-center">
          <div className="flex justify-center">
            <img
              src="/assets/yme_logo.png"
              alt="YME Logo"
              className="w-14 h-14 object-contain bg-white rounded-xl p-1.5 shadow-md"
            />
          </div>
          <span className="text-xs font-bold text-[#ff6ef6] uppercase tracking-widest block">
            Autenticação no Servidor
          </span>
          <h2 className="text-2xl font-black text-white uppercase tracking-tight">
            Portal de Acesso YME
          </h2>
          <p className="text-xs text-slate-400">
            Seleciona o teu perfil, departamento e introduz as credenciais de acesso.
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-5 text-xs">
          
          {/* Profile Selection */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-300 mb-2">
              1. Seleciona o Perfil de Utilizador
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#151e33] border border-slate-700 rounded-lg">
              <button
                type="button"
                onClick={() => setRole('Auditado')}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 text-xs uppercase tracking-wider font-extrabold rounded transition-all focus:outline-none focus:ring-2 focus:ring-[#ff6ef6]/50 cursor-pointer ${
                  role === 'Auditado'
                    ? 'bg-[#ff6ef6] text-[#0b1220] shadow font-black'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Auditado</span>
              </button>

              <button
                type="button"
                onClick={() => setRole('Auditor')}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 text-xs uppercase tracking-wider font-extrabold rounded transition-all focus:outline-none focus:ring-2 focus:ring-[#ff6ef6]/50 cursor-pointer ${
                  role === 'Auditor'
                    ? 'bg-[#ff6ef6] text-[#0b1220] shadow font-black'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Auditor</span>
              </button>

              <button
                type="button"
                onClick={() => setRole('Editor')}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 text-xs uppercase tracking-wider font-extrabold rounded transition-all focus:outline-none focus:ring-2 focus:ring-[#ff6ef6]/50 cursor-pointer ${
                  role === 'Editor'
                    ? 'bg-[#ff6ef6] text-[#0b1220] shadow font-black'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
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
              <label className="block text-xs font-bold uppercase tracking-widest text-slate-300 mb-2">
                2. Seleciona o Departamento
              </label>
              <div className="relative">
                <select
                  value={selectedDept}
                  onChange={(e) => setSelectedDept(e.target.value as DepartmentName)}
                  className="w-full bg-[#151e33] border border-slate-700 text-white p-3 text-xs font-bold focus:border-[#ff6ef6] focus:ring-2 focus:ring-[#ff6ef6]/30 outline-none rounded-lg cursor-pointer"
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
              <label className="block text-xs font-bold uppercase tracking-widest text-slate-300 mb-2">
                3. Seleciona o Quadrimestre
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
                      className={`p-2.5 text-center border rounded-lg transition-all focus:outline-none ${
                        isLocked
                          ? 'border-slate-800 bg-slate-900/60 text-slate-500 opacity-60 cursor-not-allowed'
                          : isSelected
                          ? 'border-[#ff6ef6] bg-[#ff6ef6]/15 text-white font-black ring-1 ring-[#ff6ef6] cursor-pointer'
                          : 'border-slate-700 bg-[#151e33] text-slate-300 hover:text-white hover:border-slate-500 cursor-pointer'
                      }`}
                    >
                      <span className="block text-xs font-bold">{q.period}</span>
                      <span className={`text-[10px] block mt-0.5 font-semibold ${isLocked ? 'text-rose-400' : isSelected ? 'text-[#ff6ef6]' : 'text-emerald-400'}`}>
                        {isLocked ? '🔒 Bloqueado' : '✅ Aberto'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Password Input */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-300 mb-1.5">
              {role === 'Editor' ? '2. Palavra-passe do Administrador' : '4. Palavra-passe de Acesso'}
            </label>

            <div className="relative">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Introduz a palavra-passe"
                className="w-full bg-[#151e33] border border-slate-700 text-white p-3 pr-10 text-xs font-mono focus:border-[#ff6ef6] focus:ring-2 focus:ring-[#ff6ef6]/30 outline-none rounded-lg"
              />
              <Lock className="w-4 h-4 text-slate-500 absolute right-3 top-3.5" />
            </div>
          </div>

          {/* Error Message */}
          {errorMsg && (
            <div className="p-3 bg-rose-950/60 border border-rose-600 text-rose-200 text-xs font-bold rounded-lg flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading}
            className={`w-full bg-[#ff6ef6] hover:bg-pink-400 active:bg-pink-500 text-[#0b1220] font-black uppercase text-xs tracking-widest py-3.5 px-4 rounded-lg flex items-center justify-center gap-2 shadow-lg transition-all focus:outline-none focus:ring-2 focus:ring-white/50 cursor-pointer ${
              isLoading ? 'opacity-70 cursor-not-allowed' : ''
            }`}
          >
            <span>{isLoading ? 'A autenticar no servidor...' : 'Entrar no Sistema'}</span>
            <ArrowRight className="w-4 h-4 text-[#0b1220]" />
          </button>

        </form>

        <div className="mt-6 pt-4 border-t border-slate-800 text-center text-xs text-slate-400">
          Acesso reservado aos membros autorizados da Young Minho Enterprise.
        </div>
      </div>

      {/* Bottom Footer */}
      <footer className="max-w-7xl mx-auto w-full text-center text-xs text-slate-400 font-medium py-2">
        &copy; 2026 Young Minho Enterprise &bull; Qualidade, Rigor e Excelência Operacional.
      </footer>
    </div>
  );
};
