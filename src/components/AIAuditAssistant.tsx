import React, { useState } from 'react';
import { DepartmentName } from '../types';
import { Bot, Sparkles, Send, CheckCircle2, AlertCircle, FileText } from 'lucide-react';

interface AIAuditAssistantProps {
  selectedDept: DepartmentName;
}

export const AIAuditAssistant: React.FC<AIAuditAssistantProps> = ({ selectedDept }) => {
  const [docTitle, setDocTitle] = useState<string>('');
  const [docSnippet, setDocSnippet] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRunAiAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || !docSnippet.trim()) {
      alert('Por favor insere o título e o excerto do documento.');
      return;
    }

    setLoading(true);
    setAiAnalysis(null);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/ai/evaluate-formatting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentTitle: docTitle,
          documentSnippet: docSnippet,
          department: selectedDept
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro na avaliação da IA');
      }

      setAiAnalysis(data.evaluation);
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao ligar ao serviço de IA.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      
      {/* Banner */}
      <div className="bg-[#151e33] text-white p-6 border-b-4 border-[#ff6ef6] flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="bg-[#ff6ef6] text-slate-950 font-black text-[10px] uppercase tracking-widest px-2.5 py-0.5 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              IA Gemini Integrada
            </span>
            <span className="text-xs text-slate-300 font-bold uppercase tracking-widest">
              Assistente de Conformidade
            </span>
          </div>
          <h2 className="text-2xl font-black uppercase tracking-tight text-white">
            Verificação Automática de Conformidade YME
          </h2>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl">
            Cola um excerto ou estrutura de documento para a IA verificar instantaneamente as regras formais da YME (Capa, Open Sans, Cores, Índice) e gerar o parecer oficial do auditor.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Form (5 Cols) */}
        <div className="lg:col-span-5 bg-white p-6 border border-[#151e33] space-y-4">
          <h3 className="text-xs font-bold text-[#151e33] uppercase tracking-widest flex items-center gap-2 border-b border-[#151e33] pb-2">
            <FileText className="w-4 h-4 text-[#ff6ef6]" />
            Submeter Documento para Pré-Análise IA
          </h3>

          <form onSubmit={handleRunAiAudit} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 uppercase tracking-widest text-[10px] mb-1">
                Título do Documento *
              </label>
              <input
                type="text"
                required
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Ex: Manual de Execução Técnica de Web Design V2"
                className="w-full bg-gray-50 border border-gray-300 px-3 py-2 text-xs text-slate-900 focus:border-[#ff6ef6] outline-none font-mono"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 uppercase tracking-widest text-[10px] mb-1">
                Excerto / Estrutura / Texto do Documento *
              </label>
              <textarea
                rows={8}
                required
                value={docSnippet}
                onChange={(e) => setDocSnippet(e.target.value)}
                placeholder="Cole o índice, texto do 1º parágrafo, informações de capa ou subtítulos do documento aqui..."
                className="w-full bg-gray-50 border border-gray-300 px-3 py-2 text-xs text-slate-900 focus:border-[#ff6ef6] outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#ff6ef6] hover:bg-pink-400 text-slate-950 font-bold uppercase text-[11px] py-3 px-4 tracking-widest flex items-center justify-center gap-2 transition-all disabled:opacity-50"
            >
              {loading ? (
                <span>A analisar com Gemini AI...</span>
              ) : (
                <>
                  <Bot className="w-4 h-4 text-slate-950" />
                  Executar Verificação de Conformidade
                </>
              )}
            </button>
          </form>
        </div>

        {/* AI Output Result (7 Cols) */}
        <div className="lg:col-span-7 bg-white p-6 border border-[#151e33] space-y-4">
          <h3 className="text-xs font-bold text-[#151e33] border-b border-[#151e33] pb-2 flex items-center gap-2 uppercase tracking-widest">
            <Sparkles className="w-4 h-4 text-[#ff6ef6]" />
            Parecer do Assistente Virtual
          </h3>

          {errorMsg && (
            <div className="bg-[#fef2f2] text-rose-800 border-l-2 border-[#ff6ef6] text-xs p-4 flex items-center gap-2 font-bold uppercase tracking-wider">
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
              {errorMsg}
            </div>
          )}

          {aiAnalysis ? (
            <div className="bg-gray-50 border border-gray-200 p-5 space-y-3 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
              <div className="flex items-center gap-2 text-emerald-800 font-bold uppercase tracking-widest text-[10px] border-b pb-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Análise de Conformidade Concluída
              </div>
              <p className="text-slate-800">{aiAnalysis}</p>
            </div>
          ) : (
            <div className="text-center py-16 text-slate-400 space-y-2">
              <Bot className="w-12 h-12 text-slate-300 mx-auto" />
              <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">
                Ainda não foi executada nenhuma análise.
              </p>
              <p className="text-[11px]">
                Preenche os campos à esquerda para obter parecer instantâneo sobre as regras de formatação YME.
              </p>
            </div>
          )}
        </div>

      </div>

    </div>
  );
};
