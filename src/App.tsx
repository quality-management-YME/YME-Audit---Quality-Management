import React, { useState, useEffect, useCallback } from 'react';
import {
  SMARTObjective,
  UserRole,
  AuditPeriod,
  DepartmentName,
  SubmissionType,
  FormattingEvaluation,
  ContentEvaluation,
  QuadrimestreControl
} from './types';
import { INITIAL_QUADRIMESTRES } from './data/constants';
import { sampleEligibleDocuments } from './utils/auditCalculations';
import { evaluateObjectiveTimeline } from './utils/auditEvaluationEngine';
import { getStoredToken, clearStoredToken, fetchSessionApi, logoutApi } from './utils/authUtils';
import { LoginPortal } from './components/LoginPortal';
import { Header } from './components/Header';
import { RotateCcw, AlertTriangle, X, Check } from 'lucide-react';
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/react';

// Code-split heavy views to make initial bundle lightning fast
const AuditadoView = React.lazy(() => import('./components/AuditadoView').then((m) => ({ default: m.AuditadoView })));
const AuditorView = React.lazy(() => import('./components/AuditorView').then((m) => ({ default: m.AuditorView })));
const ConsolidatedDashboard = React.lazy(() => import('./components/ConsolidatedDashboard').then((m) => ({ default: m.ConsolidatedDashboard })));
const EditorView = React.lazy(() => import('./components/EditorView').then((m) => ({ default: m.EditorView })));

export default function App() {
  // Objectives and Quadrimestres State (Single source of truth synced with Backend)
  const [objectives, setObjectives] = useState<SMARTObjective[]>([]);
  const [quadrimestres, setQuadrimestres] = useState<QuadrimestreControl[]>(INITIAL_QUADRIMESTRES);
  const [concludedAudits, setConcludedAudits] = useState<Record<string, any>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Session State
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [role, setRole] = useState<UserRole>('Auditado');
  const [selectedDept, setSelectedDept] = useState<DepartmentName>('Digital Development');
  const [selectedPeriod, setSelectedPeriod] = useState<AuditPeriod>('Q3');
  const [activeTab, setActiveTab] = useState<string>('plano');

  // Full Database Reset Modal State (Editor only)
  const [showFullResetModal, setShowFullResetModal] = useState<boolean>(false);
  const [isResetting, setIsResetting] = useState<boolean>(false);

  // Helper: Auth headers
  const getAuthHeaders = useCallback(() => {
    const token = getStoredToken();
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    };
  }, []);

  // Fetch Objectives from Backend
  const loadObjectives = useCallback(async () => {
    try {
      const res = await fetch('/api/objectives', { headers: getAuthHeaders() });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.objectives) && data.objectives.length > 0) {
          setObjectives(data.objectives);
          return;
        }
      }
    } catch (err) {
      console.warn('Fallback: loaded local objectives');
    }
  }, [getAuthHeaders]);

  // Fetch Quadrimestres from Backend
  const loadQuadrimestres = useCallback(async () => {
    try {
      const res = await fetch('/api/quadrimestres', { headers: getAuthHeaders() });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.quadrimestres)) {
          setQuadrimestres(data.quadrimestres);
        }
      }
    } catch (err) {}
  }, [getAuthHeaders]);

  // Fetch Audit Conclusions from Backend
  const loadAuditConclusions = useCallback(async () => {
    try {
      const res = await fetch('/api/audits/conclusions', { headers: getAuthHeaders() });
      if (res.ok) {
        const data = await res.json();
        if (data.conclusions) {
          setConcludedAudits(data.conclusions);
        }
      }
    } catch (err) {}
  }, [getAuthHeaders]);

  // Initial App Mount: Verify session & load data
  useEffect(() => {
    async function initApp() {
      setIsLoading(true);
      try {
        const [session, quadsRes] = await Promise.all([
          fetchSessionApi(),
          fetch('/api/quadrimestres').then(r => r.ok ? r.json() : null).catch(() => null)
        ]);

        const currentQuads = quadsRes?.quadrimestres || INITIAL_QUADRIMESTRES;
        setQuadrimestres(currentQuads);

        if (session) {
          if (session.role !== 'Editor' && session.period) {
            const isLocked = currentQuads.find((q: any) => q.period === session.period)?.locked;
            if (isLocked) {
              clearStoredToken();
              setIsAuthenticated(false);
              alert(`O quadrimestre ${session.period} encontra-se bloqueado pelo Administrador. Acesso revogado.`);
              return;
            }
          }

          setIsAuthenticated(true);
          setRole(session.role);
          if (session.department) setSelectedDept(session.department);
          if (session.period) setSelectedPeriod(session.period);
          setActiveTab(session.role === 'Auditado' ? 'plano' : session.role === 'Auditor' ? 'auditoria' : 'plano');

          await Promise.all([loadObjectives(), loadQuadrimestres(), loadAuditConclusions()]);
        }
      } catch (err) {
        console.error('Session verify failed:', err);
      } finally {
        setIsLoading(false);
      }
    }
    initApp();
  }, [loadObjectives, loadQuadrimestres, loadAuditConclusions]);

  // Handle Login Success
  const handleLoginSuccess = (userRole: UserRole, dept: DepartmentName, period: AuditPeriod) => {
    setRole(userRole);
    setSelectedDept(dept);
    setSelectedPeriod(period);
    setIsAuthenticated(true);
    setActiveTab(userRole === 'Auditado' ? 'plano' : userRole === 'Auditor' ? 'auditoria' : 'plano');
    loadObjectives();
    loadQuadrimestres();
    loadAuditConclusions();
  };

  // Handle Logout
  const handleLogout = async () => {
    await logoutApi();
    setIsAuthenticated(false);
    clearStoredToken();
  };

  // Handler: Save / Edit single Objective (Editor)
  const handleSaveObjective = async (obj: SMARTObjective) => {
    try {
      const res = await fetch(`/api/objectives/${obj.id}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify(obj)
      });
      if (res.ok) {
        const data = await res.json();
        if (data.objective) {
          setObjectives((prev) =>
            prev.map((o) => (o.id === data.objective.id ? data.objective : o))
          );
        }
      }
    } catch (err) {
      console.error('Error saving objective:', err);
    }
  };

  // Handler: Import / Merge Objectives (Editor)
  const handleImportObjectives = async (newObjectives: SMARTObjective[], mode: 'replace' | 'merge') => {
    try {
      const res = await fetch('/api/objectives/import', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ objectives: newObjectives, mode })
      });
      if (res.ok) {
        await loadObjectives();
      }
    } catch (err) {
      console.error('Error importing objectives:', err);
      throw err;
    }
  };

  // Handler: Reset All Audit Progress (STRICTLY Editor)
  const handleFullReset = async (mode: 'clear_all' | 'reset_audits' = 'reset_audits') => {
    if (role !== 'Editor') {
      alert('Apenas o Editor tem permissão para restaurar a base de dados.');
      return;
    }

    setIsResetting(true);
    try {
      const res = await fetch('/api/data/reset-all', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ mode })
      });
      const text = await res.text();
      let data: any = {};
      try {
        data = JSON.parse(text);
      } catch {
        data = { error: text || `HTTP ${res.status}` };
      }

      if (res.ok && data.success) {
        await loadObjectives();
        setShowFullResetModal(false);
      } else {
        alert(`Erro ao restaurar: ${data.error || 'Falha na operação'}`);
      }
    } catch (err: any) {
      alert(`Falha ao restaurar dados: ${err.message || String(err)}`);
    } finally {
      setIsResetting(false);
    }
  };

  // Handler: Reset Specific Audit (STRICTLY Editor)
  const handleResetAuditData = async (dept: DepartmentName | 'TODOS', period: AuditPeriod) => {
    if (role !== 'Editor') {
      alert('Apenas o Editor pode restaurar auditorias.');
      return;
    }

    const res = await fetch('/api/data/reset-audit', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ department: dept, period })
    });
    const text = await res.text();
    let data: any = {};
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text || `HTTP ${res.status}` };
    }

    if (res.ok && data.success) {
      await loadObjectives();
    } else {
      throw new Error(data.error || 'Erro ao restaurar auditoria');
    }
  };

  // Handler: Toggle Quadrimestre Lock (Editor)
  const handleToggleQuadrimestreLock = async (period: AuditPeriod) => {
    const updated = quadrimestres.map((q) =>
      q.period === period ? { ...q, locked: !q.locked } : q
    );
    setQuadrimestres(updated);

    try {
      await fetch('/api/quadrimestres', {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ quadrimestres: updated })
      });
    } catch (err) {
      console.error('Error toggling quadrimestre lock:', err);
    }
  };

  // Handler: Submit Evidence Batch (Auditado)
  const handleSubmitBatchEvidence = async (
    submissionsList: Array<{
      objectiveId: string;
      period: AuditPeriod;
      evidenceLink: string;
      notes: string;
      incrementAchieved?: number;
    }>
  ) => {
    try {
      const res = await fetch('/api/submissions/batch', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ submissions: submissionsList })
      });
      const text = await res.text();
      let data: any = {};
      try {
        data = JSON.parse(text);
      } catch {
        data = { error: text || `HTTP ${res.status}` };
      }

      if (res.ok && data.success) {
        if (Array.isArray(data.objectives)) {
          setObjectives(data.objectives);
        } else {
          await loadObjectives();
        }
      } else {
        alert(`Erro ao submeter evidências: ${data.error || 'Falha na submissão'}`);
        throw new Error(data.error || 'Falha na submissão');
      }
    } catch (err) {
      console.error('Error submitting batch evidence:', err);
      throw err;
    }
  };

  // Handler: Submit Evidence (Auditado)
  const handleSubmitEvidence = async (
    objectiveId: string,
    period: AuditPeriod,
    evidenceLink: string,
    notes: string,
    incrementAchieved: number
  ) => {
    try {
      const res = await fetch('/api/submissions', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          objectiveId,
          period,
          evidenceLink,
          notes,
          incrementAchieved
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.objective) {
          setObjectives((prev) =>
            prev.map((o) => (o.id === data.objective.id ? data.objective : o))
          );
        }
      }
    } catch (err) {
      console.error('Error submitting evidence:', err);
    }
  };

  // Handler: Delete Submission (Auditado)
  const handleDeleteSubmission = async (objectiveId: string, period: AuditPeriod) => {
    try {
      const res = await fetch(`/api/submissions/${objectiveId}/${period}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      if (res.ok) {
        setObjectives((prev) =>
          prev.map((o) => {
            if (o.id !== objectiveId) return o;
            const updatedSubs = { ...o.submissions };
            delete updatedSubs[period];
            return { ...o, submissions: updatedSubs };
          })
        );
      }
    } catch (err) {
      console.error('Error deleting submission:', err);
    }
  };

  // Handler: Update Submission Type in Step 1 (Auditor)
  const handleUpdateSubmissionType = async (
    objectiveId: string,
    period: AuditPeriod,
    type: SubmissionType
  ) => {
    try {
      const res = await fetch('/api/audits/submission-type', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ objectiveId, period, submissionType: type })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.objective) {
          setObjectives((prev) =>
            prev.map((o) => (o.id === data.objective.id ? data.objective : o))
          );
        }
      }
    } catch (err) {
      console.error('Error updating submission type:', err);
    }
  };

  // Handler: Update Activity Metric in Step 2 (Auditor)
  const handleUpdateActivityMetric = async (
    objectiveId: string,
    period: AuditPeriod,
    increment: number
  ) => {
    try {
      const res = await fetch('/api/audits/activity-metric', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ objectiveId, period, increment })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.objective) {
          setObjectives((prev) =>
            prev.map((o) => (o.id === data.objective.id ? data.objective : o))
          );
        }
      }
    } catch (err) {
      console.error('Error updating activity metric:', err);
    }
  };

  // Handler: Unlock Submission Audit (Auditor)
  const handleUnlockAudit = async (
    objectiveId: string,
    period: AuditPeriod
  ) => {
    try {
      const res = await fetch('/api/audits/unlock', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ objectiveId, period })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.objective) {
          setObjectives((prev) =>
            prev.map((o) => (o.id === data.objective.id ? data.objective : o))
          );
        }
      }
    } catch (err) {
      console.error('Error unlocking audit:', err);
    }
  };

  // Handler: Save Unified Document Evaluation (Auditor)
  const handleSaveUnifiedAudit = async (
    objectiveId: string,
    period: AuditPeriod,
    formatEval: FormattingEvaluation,
    contentEval: ContentEvaluation,
    isSampled: boolean
  ) => {
    try {
      const finalDocScore = isSampled
        ? Math.round(formatEval.score * 0.6 + contentEval.score * 0.4)
        : formatEval.score;

      const res = await fetch('/api/audits/evaluate', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          objectiveId,
          period,
          formattingEvaluation: formatEval,
          contentEvaluation: contentEval,
          isSampled,
          finalScore: finalDocScore
        })
      });

      if (res.ok) {
        const data = await res.json();
        if (data.objective) {
          setObjectives((prev) =>
            prev.map((o) => (o.id === data.objective.id ? data.objective : o))
          );
        }
      }
    } catch (err) {
      console.error('Error evaluating audit:', err);
    }
  };

  // Handler: Random 25% Sampling for Content Audit
  const handleSampleRandom25 = () => {
    setObjectives((prev) =>
      sampleEligibleDocuments(prev, selectedDept, selectedPeriod, 0.25)
    );
  };

  // Handler: Toggle Submissions Lock for a Period (Auditor)
  const handleToggleSubmissionsLock = async (period: AuditPeriod, locked: boolean) => {
    try {
      const res = await fetch('/api/audits/lock-submissions', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ period, locked })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.quadrimestres) {
          setQuadrimestres(data.quadrimestres);
        }
      }
    } catch (err) {
      console.error('Error toggling submissions lock:', err);
    }
  };

  // Handler: Conclude Audit
  const handleConcludeAudit = async (dept: DepartmentName, period: AuditPeriod) => {
    try {
      const res = await fetch('/api/audits/conclude', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ department: dept, period })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.result?.status) {
          const key = `${dept}_${period}`;
          setConcludedAudits((prev) => ({ ...prev, [key]: data.result.status }));
        }
        await loadObjectives();
      }
    } catch (err) {
      console.error('Error concluding audit:', err);
    }
  };

  // Handler: Reopen Concluded Audit for Editing
  const handleReopenAudit = async (dept: DepartmentName, period: AuditPeriod) => {
    try {
      const res = await fetch('/api/audits/reopen', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ department: dept, period })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.result?.status) {
          const key = `${dept}_${period}`;
          setConcludedAudits((prev) => ({ ...prev, [key]: data.result.status }));
        }
        await loadObjectives();
      }
    } catch (err) {
      console.error('Error reopening audit:', err);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#151e33] flex items-center justify-center text-white">
        <div className="text-center space-y-3">
          <img src="/assets/yme_logo.png" alt="YME" className="w-12 h-12 mx-auto bg-white p-1 rounded-xl animate-pulse" />
          <p className="text-xs uppercase font-bold tracking-widest text-[#ff6ef6]">A carregar sistema YME...</p>
        </div>
      </div>
    );
  }

  // Not Authenticated -> Show Secure Login Portal
  if (!isAuthenticated) {
    return (
      <LoginPortal
        quadrimestres={quadrimestres}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  }

  const currentAuditKey = `${selectedDept}_${selectedPeriod}`;
  const isAuditConcluded = Boolean(concludedAudits[currentAuditKey]?.isConcluded);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900">
      
      {/* Universal Header (Only Editor sees Restaurar Dados) */}
      <Header
        role={role}
        selectedDept={selectedDept}
        selectedPeriod={selectedPeriod}
        quadrimestres={quadrimestres}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onLogout={handleLogout}
        onOpenResetModal={role === 'Editor' ? () => setShowFullResetModal(true) : undefined}
      />

      {/* Main View Area */}
      <main className="flex-1 pb-16">
        <React.Suspense
          fallback={
            <div className="flex items-center justify-center p-16 text-slate-500 font-bold text-xs uppercase tracking-wider">
              <div className="text-center space-y-3">
                <img src="/assets/yme_logo.png" alt="YME" className="w-10 h-10 mx-auto bg-white p-1 rounded-xl shadow-sm animate-pulse" />
                <span className="text-slate-600 block font-bold">A carregar módulo...</span>
              </div>
            </div>
          }
        >
          {/* AUDITADO VIEW */}
          {role === 'Auditado' && (
            <AuditadoView
              objectives={objectives}
              selectedDept={selectedDept}
              selectedPeriod={selectedPeriod}
              quadrimestres={quadrimestres}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              onSubmitEvidence={handleSubmitEvidence}
              onSubmitBatchEvidence={handleSubmitBatchEvidence}
              onDeleteSubmission={handleDeleteSubmission}
            />
          )}

          {/* AUDITOR VIEW */}
          {role === 'Auditor' && (
            <>
              {activeTab === 'auditoria' && (
                <AuditorView
                  objectives={objectives}
                  selectedDept={selectedDept}
                  selectedPeriod={selectedPeriod}
                  quadrimestres={quadrimestres}
                  onToggleSubmissionsLock={handleToggleSubmissionsLock}
                  isAuditConcluded={isAuditConcluded}
                  onUpdateSubmissionType={handleUpdateSubmissionType}
                  onUpdateActivityMetric={handleUpdateActivityMetric}
                  onUnlockAudit={handleUnlockAudit}
                  onSaveUnifiedAudit={handleSaveUnifiedAudit}
                  onSaveFormattingAudit={(id, p, f) => handleSaveUnifiedAudit(id, p, f, { criteria: {}, score: 0, evaluatedAt: '', evaluator: '' }, false)}
                  onSaveContentAudit={(id, p, c, s) => handleSaveUnifiedAudit(id, p, { criteria: {}, score: 0, evaluatedAt: '', evaluator: '' }, c, s)}
                  onSampleRandom25={handleSampleRandom25}
                  onConcludeAudit={handleConcludeAudit}
                  onReopenAudit={handleReopenAudit}
                />
              )}

              {activeTab === 'dashboard' && (
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                  <ConsolidatedDashboard
                    objectives={objectives}
                    selectedDept={selectedDept}
                    selectedPeriod={selectedPeriod}
                  />
                </div>
              )}
            </>
          )}

          {/* EDITOR VIEW */}
          {role === 'Editor' && (
            <EditorView
              objectives={objectives}
              onSaveObjective={handleSaveObjective}
              onImportObjectives={handleImportObjectives}
              quadrimestres={quadrimestres}
              onToggleQuadrimestreLock={handleToggleQuadrimestreLock}
              onResetAllData={handleFullReset}
              onResetAuditData={handleResetAuditData}
              activeSubTab={activeTab as any}
              setActiveSubTab={setActiveTab as any}
            />
          )}
        </React.Suspense>
      </main>

      {/* MODAL: RESTAURAR BASE DE DADOS COMPLETA (EDITOR ONLY) */}
      {showFullResetModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white max-w-md w-full rounded-2xl shadow-2xl border-2 border-rose-600 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2 text-rose-600">
                <AlertTriangle className="w-6 h-6 shrink-0" />
                <h4 className="text-base font-black uppercase text-slate-900">Restaurar Base de Dados Completa</h4>
              </div>
              <button
                type="button"
                onClick={() => setShowFullResetModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Esta ação repõe a base de dados a zero e <strong>elimina todos os objetivos existentes (0 objetivos)</strong>, permitindo começar do zero ou carregar um novo ficheiro Excel.
            </p>

            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs font-bold text-rose-800">
              ⚠️ Esta operação apaga todos os registos e não pode ser desfeita.
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowFullResetModal(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg text-xs font-bold uppercase cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isResetting}
                onClick={handleFullReset}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-black uppercase text-xs rounded-lg cursor-pointer shadow-md flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{isResetting ? 'A restaurar...' : 'Sim, Restaurar Tudo'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="bg-[#151e33] text-white border-t border-slate-800 py-4 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <img src="/assets/yme_logo.png" alt="YME" className="w-5 h-5 object-contain bg-white rounded p-0.5" />
            <span className="font-bold text-slate-300 uppercase">Young Minho Enterprise &bull; Audit & Quality Management</span>
          </div>
          <span>&copy; 2026 Todos os direitos reservados.</span>
        </div>
      </footer>

      {/* Vercel Web Analytics & Speed Insights */}
      <Analytics />
      <SpeedInsights />

    </div>
  );
}
