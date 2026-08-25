import { GoogleGenAI } from '@google/genai';

let aiClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === '') {
    return null;
  }
  if (!aiClient) {
    try {
      aiClient = new GoogleGenAI({ apiKey });
    } catch {
      return null;
    }
  }
  return aiClient;
}

/**
 * Intelligent rule-based fallback compliance evaluation
 * used when Gemini API key is not set or rate-limited.
 */
function generateOfflineComplianceReport(
  documentTitle: string,
  documentSnippet: string,
  department: string
): string {
  const lowerSnippet = documentSnippet.toLowerCase();

  const hasCapaRef = lowerSnippet.includes('capa') || lowerSnippet.includes('versão') || lowerSnippet.includes('data');
  const hasIndiceRef = lowerSnippet.includes('índice') || lowerSnippet.includes('indice') || lowerSnippet.includes('sumário');
  const hasOpenSans = lowerSnippet.includes('open sans') || lowerSnippet.includes('fonte') || lowerSnippet.includes('tipografia');
  const hasColors = lowerSnippet.includes('#151e33') || lowerSnippet.includes('#ff6ef6') || lowerSnippet.includes('azul') || lowerSnippet.includes('rosa');

  const conformidades: string[] = [];
  const naoConformidades: string[] = [];

  if (hasCapaRef) {
    conformidades.push('Presença de elementos identificativos de capa (título, versão e metadados organizacionais).');
  } else {
    naoConformidades.push('Capa: Garantir título a 48pt Negrito, subtítulo a 14pt, logótipo no rodapé e ausência de numeração na página de rosto.');
  }

  if (hasIndiceRef) {
    conformidades.push('Estrutura organizada com índice de navegação claro.');
  } else {
    naoConformidades.push('Estrutura: Inserir índice automático com estilos de cabeçalho hierarquizados.');
  }

  if (hasOpenSans) {
    conformidades.push('Referência à tipografia padrão oficial Open Sans.');
  } else {
    naoConformidades.push('Tipografia: Todo o corpo de texto deve estar em Open Sans 11pt, subtítulos a 13pt com barra rosa (#ff6ef6).');
  }

  if (hasColors) {
    conformidades.push('Alinhamento com a paleta corporativa YME (Azul #151e33 e Rosa #ff6ef6).');
  } else {
    naoConformidades.push('Cores: Restringir cores institucionais exclusivamente ao Azul #151e33 e Rosa #ff6ef6.');
  }

  return `### 1. Resumo da Conformidade
O documento "${documentTitle}" do departamento de ${department} foi avaliado de acordo com o Manual de Normas Gráficas e Procedimentos de Auditoria Interna da YME.

### 2. Pontos Fortes
${conformidades.length > 0 ? conformidades.map(c => `- ${c}`).join('\n') : '- Estrutura de tópicos identificável para análise.'}

### 3. Não Conformidades ou Detalhes a Corrigir
${naoConformidades.length > 0 ? naoConformidades.map(nc => `- ${nc}`).join('\n') : '- Documentação alinhada com as normas de formatação base da YME.'}

### 4. Sugestão de Comentário Oficial do Auditor (Fase 3/4)
"Documento ${conformidades.length >= 3 ? 'conforme' : 'com necessidade de ajustes pontuais'}. Rever normas formais da YME (Open Sans, paleta #151e33 / #ff6ef6 e paginação correta) antes da validação final."`;
}

/**
 * Uses Gemini API to evaluate document snippet against YME rules
 * and generate structured recommendations / auditor comments.
 * Automatically falls back to offline analysis if API key is absent, limited, or times out.
 */
export async function evaluateDocumentCompliance(
  documentTitle: string,
  documentSnippet: string,
  department: string
): Promise<string> {
  const ai = getGeminiClient();

  if (ai) {
    const prompt = `
És o Auditor Virtual do Sistema de Gestão de Qualidade da Young Minho Enterprise (YME).
Analisa o seguinte texto/excerto ou estrutura de documento submetido pelo Departamento de "${department}":

Título do Documento: "${documentTitle}"
Conteúdo / Excerto do Documento:
"""
${documentSnippet}
"""

Regras Oficiais de Formatação da YME a verificar:
- Capa (Logótipo no fim, Título Open Sans 48pt Negrito, Subtítulo 14pt Negrito com ref Young Enterprise, Data atualizada, Versão explícita, Sem número na capa).
- Estrutura (Índice automático, Cabeçalho coerente, Numeração Open Sans 8.5pt Azul #151e33).
- Tipografia (Cores estritamente Azul #151e33 e Rosa #ff6ef6, Corpo Open Sans 11pt Preto, Subtítulos 13pt com barra rosa).
- Espaçamentos (1.4 linhas, 1 linha antes/depois de subtítulos, quebras de página claras).

Fornece uma resposta estruturada em Português Corporativo com:
1. Resumo da Conformidade
2. Pontos Fortes
3. Não Conformidades ou Detalhes a Corrigir
4. Sugestão de Comentário Oficial do Auditor para a FASE 3/4
    `;

    const modelCandidates = ['gemini-2.5-flash', 'gemini-1.5-flash', 'gemini-2.0-flash'];
    for (const modelName of modelCandidates) {
      try {
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Timeout na resposta do Gemini')), 6000)
        );

        const callPromise = ai.models.generateContent({
          model: modelName,
          contents: prompt
        });

        const response: any = await Promise.race([callPromise, timeoutPromise]);
        if (response && response.text) {
          return response.text;
        }
      } catch (geminiErr: any) {
        console.warn(`[GeminiAI] Model ${modelName} warning:`, geminiErr?.message || geminiErr);
      }
    }
  }

  // Fallback to intelligent offline evaluator
  return generateOfflineComplianceReport(documentTitle, documentSnippet, department);
}
