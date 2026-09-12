import React, { useState, useEffect, useMemo } from 'react';
import { DepartmentName, AuditPeriod, SMARTObjective } from '../types';
import { generateGoogleDocsReport } from '../utils/googleDocsReportGenerator';
import { computeDepartmentMetrics } from '../utils/auditCalculations';
import { getStoredToken } from '../utils/authUtils';
import {
  FileText,
  Copy,
  Download,
  ExternalLink,
  Check,
  X,
  Sparkles,
  Cloud,
  Loader2,
  CheckCircle2,
  AlertCircle,
  FileCheck2,
  RefreshCw,
  Gamepad2,
  Save
} from 'lucide-react';

interface GoogleDocModalProps {
  isOpen: boolean;
  onClose: () => void;
  objectives: SMARTObjective[];
  department: DepartmentName;
  period: AuditPeriod;
}

export const GoogleDocModal: React.FC<GoogleDocModalProps> = ({
  isOpen,
  onClose,
  objectives,
  department,
  period
}) => {
  const [copied, setCopied] = useState(false);
  const [previewTab, setPreviewTab] = useState<'pdf' | 'html'>('pdf');
  const [isGeneratingDriveDoc, setIsGeneratingDriveDoc] = useState(false);
  const [generatedDocId, setGeneratedDocId] = useState<string | null>(null);
  const [generatedDocUrl, setGeneratedDocUrl] = useState<string | null>(null);
  const [generatedPdfUrl, setGeneratedPdfUrl] = useState<string | null>(null);
  const [driveStatusMessage, setDriveStatusMessage] = useState<string | null>(null);
  const [isDriveConfigured, setIsDriveConfigured] = useState<boolean>(false);

  // Impacto Interdepartamental State
  const [impactInput, setImpactInput] = useState<string>('');
  const [isSavingImpact, setIsSavingImpact] = useState<boolean>(false);

  // Base progress until now (without manual override)
  const baseMetrics = useMemo(() => {
    return computeDepartmentMetrics(objectives, department, period);
  }, [objectives, department, period]);

  const defaultCalculatedProgress = baseMetrics.impactoInterdepartamental;

  useEffect(() => {
    if (isOpen) {
      // 1. Check Drive status
      fetch('/api/reports/google-drive-status')
        .then((res) => res.json())
        .then((data) => {
          if (data && typeof data.isConfigured === 'boolean') {
            setIsDriveConfigured(data.isConfigured);
          }
        })
        .catch(() => {});

      // 2. Fetch saved Interdepartmental Impact score
      fetch('/api/audits/interdepartmental-impact')
        .then((res) => res.json())
        .then((data) => {
          const key = `${department}_${period}`;
          if (data?.impacts && data.impacts[key] !== undefined) {
            setImpactInput(String(data.impacts[key]));
          } else {
            setImpactInput(String(defaultCalculatedProgress));
          }
        })
        .catch(() => {
          setImpactInput(String(defaultCalculatedProgress));
        });
    }
  }, [isOpen, department, period, defaultCalculatedProgress]);

  if (!isOpen) return null;

  const parsedImpact = parseFloat(impactInput.replace(',', '.'));
  const currentAppliedImpact = !isNaN(parsedImpact) ? Math.max(0, Math.min(100, parsedImpact)) : defaultCalculatedProgress;

  const reportData = generateGoogleDocsReport(objectives, department, period, currentAppliedImpact);

  // Helper to persist impact score before doc generation
  const persistCurrentImpact = async () => {
    if (currentAppliedImpact === undefined) return;
    const token = getStoredToken();
    try {
      await fetch('/api/audits/interdepartmental-impact', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          department,
          period,
          impactScore: currentAppliedImpact
        })
      });
    } catch (err) {
      console.warn('Could not persist impact score:', err);
    }
  };

  // Copy structured text to clipboard
  const handleCopyText = async () => {
    await persistCurrentImpact();
    try {
      const blobHtml = new Blob([reportData.rawHtmlContent], { type: 'text/html' });
      const blobText = new Blob([reportData.plainTextContent], { type: 'text/plain' });
      const clipboardItem = new ClipboardItem({
        'text/html': blobHtml,
        'text/plain': blobText
      });
      await navigator.clipboard.write([clipboardItem]);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch (err) {
      navigator.clipboard.writeText(reportData.plainTextContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    }
  };

  // Generate & Duplicate 1 Single Google Doc on Google Drive
  const handleGenerateNativeGoogleDoc = async (openInNewTab: boolean = true) => {
    if (isGeneratingDriveDoc) return; // Prevent concurrent requests / double clicks

    setIsGeneratingDriveDoc(true);
    setDriveStatusMessage(null);

    // Save impact percentage first so server and Google Doc use the exact updated value
    await persistCurrentImpact();

    const token = getStoredToken();
    try {
      const res = await fetch('/api/reports/generate-google-doc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          department,
          period,
          moderator: 'Moderador QM',
          secretary: 'Secretário QM',
          head: 'Head of Department',
          supervisor: 'Supervisor',
          year: 2026
        })
      });

      const text = await res.text();
      let data: any = {};
      try {
        data = JSON.parse(text);
      } catch {
        data = { error: text || `HTTP ${res.status}` };
      }

      if (data.success && data.docId) {
        setGeneratedDocId(data.docId);
        setGeneratedDocUrl(data.docUrl || `https://docs.google.com/document/d/${data.docId}/edit`);
        setGeneratedPdfUrl(data.pdfExportUrl || `/api/reports/pdf-stream?docId=${data.docId}&download=true`);
        setDriveStatusMessage(data.message || 'Documento oficial duplicado e preenchido com sucesso na Google Drive!');
        setPreviewTab('pdf');

        if (openInNewTab && data.docUrl) {
          window.open(data.docUrl, '_blank');
        }
        return data.docId;
      } else if (data.fallbackUrl) {
        if (openInNewTab) {
          window.open(data.fallbackUrl, '_blank');
        }
        setDriveStatusMessage('A abrir cópia oficial do template no Google Docs.');
        return null;
      } else {
        setDriveStatusMessage(data.message || data.error || 'Erro ao duplicar o documento.');
        return null;
      }
    } catch (err: any) {
      console.error('Error generating Google Doc:', err);
      setDriveStatusMessage(`Erro na geração: ${err?.message || err}`);
      return null;
    } finally {
      setIsGeneratingDriveDoc(false);
    }
  };

  // Download official PDF
  const handleDownloadPdf = async () => {
    await persistCurrentImpact();
    const token = getStoredToken();
    const authQuery = token ? `&token=${encodeURIComponent(token)}` : '';
    if (generatedDocId) {
      window.open(`/api/reports/pdf-stream?docId=${generatedDocId}&download=true${authQuery}`, '_blank');
    } else {
      const docId = await handleGenerateNativeGoogleDoc(false);
      if (docId) {
        window.open(`/api/reports/pdf-stream?docId=${docId}&download=true${authQuery}`, '_blank');
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200/80 w-full max-w-6xl h-[94vh] flex flex-col overflow-hidden">
        
        {/* Header */}
        <div className="p-6 bg-[#0f172a] text-white flex items-center justify-between border-b-4 border-[#ff6ef6]">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-white/10 flex items-center justify-center text-[#ff6ef6] font-bold shadow-xs">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-black text-[#ff6ef6] uppercase tracking-widest block">
                Google Docs &bull; Relatório Oficial de Auditoria YME
              </span>
              <h3 className="text-base sm:text-lg font-black uppercase text-white tracking-tight">
                {department} &bull; {reportData.periodLabel}
              </h3>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Impacto Interdepartamental Card */}
        <div className="p-4 sm:p-5 bg-pink-50/40 border-b border-pink-200/70 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Gamepad2 className="w-4 h-4 text-[#0f172a]" />
            <h4 className="text-xs font-black text-[#0f172a] uppercase tracking-wider">
              Impacto Interdepartamental
            </h4>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <label className="text-xs font-bold text-slate-700 whitespace-nowrap">
              Percentagem a considerar no relatório:
            </label>
            <div className="flex items-center gap-2">
              <div className="relative w-28">
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  placeholder={String(defaultCalculatedProgress)}
                  value={impactInput}
                  onChange={(e) => setImpactInput(e.target.value)}
                  className="w-full bg-white border border-pink-300/80 rounded-xl px-3 py-1.5 text-sm font-black text-center text-slate-900 focus:border-[#ff6ef6] focus:ring-2 focus:ring-[#ff6ef6]/20 outline-none shadow-2xs"
                />
                <span className="absolute right-3 top-2 text-xs font-bold text-slate-400">%</span>
              </div>
            </div>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="p-4 bg-slate-50/80 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            
            {/* 1. Duplicar & Preencher no Docs */}
            <button
              onClick={() => handleGenerateNativeGoogleDoc(true)}
              disabled={isGeneratingDriveDoc}
              className="bg-[#0f172a] hover:bg-slate-900 text-white font-black uppercase text-xs tracking-wider px-4 py-2.5 rounded-xl flex items-center gap-2 border border-[#ff6ef6] shadow-xs transition-all cursor-pointer disabled:opacity-60"
            >
              {isGeneratingDriveDoc ? (
                <Loader2 className="w-4 h-4 text-[#ff6ef6] animate-spin" />
              ) : generatedDocId ? (
                <RefreshCw className="w-4 h-4 text-[#ff6ef6]" />
              ) : (
                <Cloud className="w-4 h-4 text-[#ff6ef6]" />
              )}
              <span>
                {isGeneratingDriveDoc
                  ? 'A Gerar Documento...'
                  : generatedDocId
                  ? 'Regenerar no Docs'
                  : 'Duplicar & Preencher no Docs'}
              </span>
            </button>

            {/* 2. Descarregar PDF */}
            <button
              onClick={handleDownloadPdf}
              disabled={isGeneratingDriveDoc}
              className="bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-black uppercase text-xs tracking-wider px-4 py-2.5 rounded-xl flex items-center gap-2 shadow-xs transition-all cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              <span>Descarregar PDF</span>
            </button>

            {/* 3. Copiar Texto */}
            <button
              onClick={handleCopyText}
              className={`px-3.5 py-2.5 rounded-xl font-bold uppercase text-xs tracking-wider flex items-center gap-1.5 transition-all cursor-pointer ${
                copied
                  ? 'bg-slate-800 text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 shadow-2xs'
              }`}
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-slate-500" />}
              <span>{copied ? 'Copiado!' : 'Copiar Texto'}</span>
            </button>
          </div>

          {/* Preview Tab Selector */}
          <div className="flex items-center gap-1 bg-white border border-slate-200/80 rounded-xl p-1 shadow-2xs">
            <button
              onClick={() => setPreviewTab('pdf')}
              className={`px-3.5 py-1.5 text-xs font-bold uppercase rounded-lg transition-all cursor-pointer ${
                previewTab === 'pdf'
                  ? 'bg-[#0f172a] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Visualizar PDF Oficial
            </button>
            <button
              onClick={() => setPreviewTab('html')}
              className={`px-3.5 py-1.5 text-xs font-bold uppercase rounded-lg transition-all cursor-pointer ${
                previewTab === 'html'
                  ? 'bg-[#0f172a] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Estrutura HTML
            </button>
          </div>
        </div>

        {/* Status / Success Banner */}
        {driveStatusMessage && (
          <div className="px-6 py-3 bg-emerald-50 border-b border-emerald-200 text-emerald-950 text-xs font-medium flex items-center justify-between gap-3 animate-fadeIn">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{driveStatusMessage}</span>
            </div>
            {generatedDocUrl && (
              <a
                href={generatedDocUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-700 underline font-bold hover:text-emerald-900 flex items-center gap-1 shrink-0"
              >
                <span>Ver na Drive</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}

        {/* Main Preview Area */}
        <div className="flex-1 overflow-hidden p-4 sm:p-5 bg-slate-100/70 flex flex-col">
          {previewTab === 'pdf' ? (
            generatedDocId ? (
              <div className="w-full h-full flex-1 rounded-2xl overflow-hidden shadow-sm border border-slate-300 bg-slate-900 relative">
                <iframe
                  src={`/api/reports/pdf-stream?docId=${generatedDocId}${getStoredToken() ? `&token=${encodeURIComponent(getStoredToken() || '')}` : ''}#toolbar=1&navpanes=1`}
                  className="w-full h-full border-0"
                  title="Pré-visualização Oficial em PDF"
                />
              </div>
            ) : isGeneratingDriveDoc ? (
              <div className="w-full h-full flex-1 flex flex-col items-center justify-center bg-white rounded-2xl border border-slate-200/80 p-8 shadow-xs space-y-4">
                <Loader2 className="w-12 h-12 text-[#ff6ef6] animate-spin" />
                <div className="text-center space-y-1">
                  <h4 className="font-black text-slate-800 text-base uppercase">A Gerar Relatório Oficial na Google Drive...</h4>
                  <p className="text-xs text-slate-500 max-w-md leading-relaxed">
                    A duplicar o template oficial, preencher as 6 colunas da tabela SMART, dashboards operacionais e estatuto departamental.
                  </p>
                </div>
              </div>
            ) : (
              <div className="w-full h-full flex-1 flex flex-col items-center justify-center bg-white rounded-2xl border border-slate-200/80 p-8 shadow-xs text-center space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-pink-50/70 border border-pink-200/80 flex items-center justify-center text-[#ff6ef6] shadow-2xs">
                  <FileCheck2 className="w-8 h-8" />
                </div>
                <div className="space-y-1.5 max-w-md">
                  <h4 className="font-black text-slate-900 text-base uppercase">
                    Pré-Visualização do PDF Oficial
                  </h4>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Clica em <strong>"Duplicar & Preencher no Docs"</strong> ou <strong>"Descarregar PDF"</strong> para gerar a cópia oficial na Google Drive e visualizar o documento com a paginação e quebras de página exatas.
                  </p>
                </div>
                <button
                  onClick={() => handleGenerateNativeGoogleDoc(false)}
                  className="bg-[#0f172a] hover:bg-slate-900 text-white font-black uppercase text-xs tracking-wider px-5 py-3 rounded-xl flex items-center gap-2 border border-[#ff6ef6] shadow-xs transition-all cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-[#ff6ef6]" />
                  <span>Gerar e Pré-Visualizar PDF Agora</span>
                </button>
              </div>
            )
          ) : (
            <div className="w-full h-full flex-1 overflow-y-auto bg-white p-6 sm:p-10 rounded-2xl shadow-xs border border-slate-200/80">
              <div dangerouslySetInnerHTML={{ __html: reportData.rawHtmlContent }} />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-white border-t border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>{reportData.submittedObjectives.length} Objetivos SMART submetidos incluídos</span>
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold uppercase text-xs rounded-xl transition-colors cursor-pointer"
          >
            Fechar
          </button>
        </div>

      </div>
    </div>
  );
};
