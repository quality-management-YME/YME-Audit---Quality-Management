import type { SMARTObjective, DepartmentName, AuditPeriod } from '../types.ts';
import { computeDepartmentMetrics, computeHierarchyForPeriod } from './auditCalculations.ts';
import { evaluateObjectiveTimeline } from './auditEvaluationEngine.ts';
import { FORMATTING_MAIN_CRITERIA, CONTENT_MAIN_CRITERIA } from '../data/formatRules.ts';

export interface GeneratedReportData {
  department: DepartmentName;
  period: AuditPeriod;
  periodLabel: string;
  auditMonthYear: string;
  submittedObjectives: SMARTObjective[];
  rawHtmlContent: string;
  plainTextContent: string;
  googleAppsScriptCode: string;
}

/**
 * Gets human-readable month/year and title based on period
 */
export function getPeriodDateLabel(period: AuditPeriod, year: number = 2026): { monthYear: string; fullLabel: string; shortPeriod: string } {
  if (period === 'Q1') {
    return { monthYear: `Março, ${year}`, fullLabel: `1º Quadrimestre ${year}`, shortPeriod: '1º Quadrimestre' };
  }
  if (period === 'Q2') {
    return { monthYear: `Julho, ${year}`, fullLabel: `2º Quadrimestre ${year}`, shortPeriod: '2º Quadrimestre' };
  }
  if (period === 'Q3') {
    return { monthYear: `Outubro, ${year}`, fullLabel: `3º Quadrimestre ${year}`, shortPeriod: '3º Quadrimestre' };
  }
  return { monthYear: `Dezembro, ${year}`, fullLabel: `Auditoria Final ${year}`, shortPeriod: 'Auditoria Final' };
}

/**
 * Synthesizes "Aspetos a destacar" for a submitted objective
 * Strictly only includes criteria with < 100% (Não Cumpre / Parcial).
 * Never includes auditor or auditado comments (comments belong exclusively to Estratégias).
 */
export function synthesizeAspectsToHighlight(obj: SMARTObjective, period: AuditPeriod): string {
  const sub = obj.submissions?.[period];
  if (!sub) return 'Nada a apontar.';

  const flaws: string[] = [];

  // 1. Check formatting evaluation criteria (strictly < 100%)
  if (sub.formattingEvaluation?.criteria) {
    Object.entries(sub.formattingEvaluation.criteria).forEach(([critId, entry]) => {
      const critObj = FORMATTING_MAIN_CRITERIA.find((c) => c.id === critId);
      const critName = critObj?.name || critId;
      const rating = typeof entry === 'object' && entry !== null ? entry.rating : entry;

      if (rating === 'Não Cumpre') {
        flaws.push(`Não cumpre ${critName}`);
      } else if (rating === 'Parcial') {
        const pct = typeof entry === 'object' && entry?.partialPercentage ? ` (${entry.partialPercentage}%)` : '';
        flaws.push(`Não cumpre ${critName}${pct}`);
      }
    });
  }

  // 2. Check content evaluation criteria (strictly < 100%)
  if (sub.contentEvaluation?.criteria) {
    Object.entries(sub.contentEvaluation.criteria).forEach(([critId, entry]) => {
      const critObj = CONTENT_MAIN_CRITERIA.find((c) => c.id === critId);
      const critName = critObj?.name || critId;
      const rating = typeof entry === 'object' && entry !== null ? entry.rating : entry;

      if (rating === 'Não Cumpre') {
        flaws.push(`Conteúdo não cumpre ${critName}`);
      } else if (rating === 'Parcial') {
        const pct = typeof entry === 'object' && entry?.partialPercentage ? ` (${entry.partialPercentage}%)` : '';
        flaws.push(`Conteúdo não cumpre ${critName}${pct}`);
      }
    });
  }

  // 3. Fallback for Eligible Document where score < 100 but no individual criteria breakdown was recorded
  if (sub.submissionType === 'Documento Elegível' || obj.tipoAtividade === 'Documento') {
    const timeline = evaluateObjectiveTimeline(obj);
    const score = period === 'Q1' ? timeline.q1Percentage : period === 'Q2' ? timeline.q2Percentage : period === 'Q3' ? timeline.q3Percentage : timeline.finalPercentage;
    const finalScore = sub.finalDocumentScore ?? sub.formattingEvaluation?.score ?? score;
    if (finalScore < 100 && flaws.length === 0) {
      flaws.push(`Não cumpre critérios de formatação (${finalScore}%)`);
    }
  }

  // 4. Check activity execution (< 100%)
  if (sub.submissionType === 'Atividade Simples') {
    const timeline = evaluateObjectiveTimeline(obj);
    const score = period === 'Q1' ? timeline.q1Percentage : period === 'Q2' ? timeline.q2Percentage : period === 'Q3' ? timeline.q3Percentage : timeline.finalPercentage;
    const achieved = period === 'Q1' ? timeline.q1Achieved : period === 'Q2' ? timeline.q2Achieved : period === 'Q3' ? timeline.q3Achieved : timeline.finalAchieved;
    if (score < 100 && achieved < obj.resultadoChave) {
      flaws.push(`Execução parcial: registados ${achieved} de ${obj.resultadoChave} previstos (${score}%)`);
    }
  }

  if (flaws.length === 0) {
    return 'Nada a apontar.';
  }

  return flaws.join('; ');
}

/**
 * Generates custom "Estratégias" recommendation for a SMART objective
 * Inequivocamente baseado nos comentários e recomendações do Auditor.
 */
export function synthesizeStrategies(obj: SMARTObjective, period: AuditPeriod, scoreOverride?: number): string {
  const sub = obj.submissions?.[period];
  if (!sub) return '-';

  const timeline = evaluateObjectiveTimeline(obj);
  const score = scoreOverride !== undefined
    ? scoreOverride
    : (period === 'Q1' ? timeline.q1Percentage : period === 'Q2' ? timeline.q2Percentage : period === 'Q3' ? timeline.q3Percentage : timeline.finalPercentage);

  if (score >= 100) return '-';

  const strategies: string[] = [];

  // 1. Auditor overall comment
  if (sub.auditorComments && sub.auditorComments.trim() !== '') {
    strategies.push(sub.auditorComments.trim());
  }

  // 2. Custom criteria comments from Auditor (Formatting)
  if (sub.formattingEvaluation?.criteria) {
    Object.entries(sub.formattingEvaluation.criteria).forEach(([_, entry]: [string, any]) => {
      const comment = typeof entry === 'object' && entry?.comment ? entry.comment.trim() : '';
      if (comment && !strategies.includes(comment)) strategies.push(comment);
    });
  }

  // 3. Custom criteria comments from Auditor (Content)
  if (sub.contentEvaluation?.criteria) {
    Object.entries(sub.contentEvaluation.criteria).forEach(([_, entry]: [string, any]) => {
      const comment = typeof entry === 'object' && entry?.comment ? entry.comment.trim() : '';
      if (comment && !strategies.includes(comment)) strategies.push(comment);
    });
  }

  // 4. Default actionable recommendations if no custom comment was entered
  if (strategies.length === 0) {
    if (sub.formattingEvaluation?.criteria) {
      const hasCapaFlaw = sub.formattingEvaluation.criteria['capa']?.rating === 'Não Cumpre' || sub.formattingEvaluation.criteria['capa']?.rating === 'Parcial';
      const hasEstruturaFlaw = sub.formattingEvaluation.criteria['estrutura']?.rating === 'Não Cumpre' || sub.formattingEvaluation.criteria['estrutura']?.rating === 'Parcial';
      const hasTipografiaFlaw = sub.formattingEvaluation.criteria['tipografia']?.rating === 'Não Cumpre' || sub.formattingEvaluation.criteria['tipografia']?.rating === 'Parcial';
      const hasEspacamentosFlaw = sub.formattingEvaluation.criteria['espacamentos']?.rating === 'Não Cumpre' || sub.formattingEvaluation.criteria['espacamentos']?.rating === 'Parcial';

      if (hasCapaFlaw) strategies.push('Garantir conformidade com as normas da capa YME (logótipo, data, versão e sem numeração).');
      if (hasEstruturaFlaw) strategies.push('Garantir atualização automática do índice e paginação rigorosa antes da submissão.');
      if (hasTipografiaFlaw) strategies.push('Rever tipografia institucional (Open Sans), cores institucionais e alinhamento do texto.');
      if (hasEspacamentosFlaw) strategies.push('Ajustar espaçamentos (1,4 entrelinhas, quebras de página entre temas e linhas em branco nos subtítulos).');
    }

    if (sub.contentEvaluation?.criteria) {
      const hasContentFlaw = Object.values(sub.contentEvaluation.criteria).some((c: any) => c.rating === 'Não Cumpre' || c.rating === 'Parcial');
      if (hasContentFlaw) {
        strategies.push('Aprofundar a fundamentação dos resultados e incluir evidências qualitativas detalhadas.');
      }
    }
  }

  if (strategies.length === 0) {
    return '-';
  }

  return strategies.join('; ');
}

/**
 * Generates custom "Introspeção" observation for a SMART objective
 */
export function synthesizeIntrospection(obj: SMARTObjective, period: AuditPeriod): string {
  const timeline = evaluateObjectiveTimeline(obj);
  const score = period === 'Q1' ? timeline.q1Percentage : period === 'Q2' ? timeline.q2Percentage : period === 'Q3' ? timeline.q3Percentage : timeline.finalPercentage;
  const periodicidade = obj.periodicidade || 'Anual';

  if (score >= 100) {
    return `Objetivo ${periodicidade.toLowerCase()} com meta (${obj.resultadoChave}) integralmente atingida no período.`;
  }
  if (score > 0) {
    return `Objetivo ${periodicidade.toLowerCase()} em progresso regular (${score}% concluído), com entregas contínuas planeadas para os próximos microciclos.`;
  }
  return `Objetivo ${periodicidade.toLowerCase()} com início de execução calendarizado para as fases seguintes.`;
}

/**
 * Generates automated Google Apps Script code to fill the active Google Doc in 1 click
 */
export function generateGoogleAppsScriptCode(
  objectives: SMARTObjective[],
  department: DepartmentName,
  period: AuditPeriod,
  meta?: { moderator?: string; secretary?: string; head?: string; supervisor?: string; year?: number },
  manualImpactScore?: number
): string {
  const { fullLabel, shortPeriod, monthYear } = getPeriodDateLabel(period, meta?.year || 2026);
  const metrics = computeDepartmentMetrics(objectives, department, period, manualImpactScore);
  const hierarchy = computeHierarchyForPeriod(objectives, department, period);
  const deptObjs = objectives.filter((o) => o.primaryDepartment === department);

  const submittedObjs = deptObjs.filter(
    (o) => Boolean(
      (o.submissions?.[period]?.evidenceLink && o.submissions?.[period]?.evidenceLink.trim() !== '') ||
      (period === 'Q2' && (o.q2Achieved > 0 || (o.q2Percentage ?? 0) > 0 || o.submissions?.Q2?.evidenceLink))
    )
  );

  const bestResp = hierarchy.areaRespMetrics.slice(0, 3);
  const worstResp = hierarchy.areaRespMetrics.slice(-2);
  const bestRespStr = bestResp.map(a => `${a.name} (${a.cumulativePercentage}% acumulativo, ${a.nonBinaryAvg}% a 100%)`).join(', ');
  const worstRespStr = worstResp.map(a => `${a.name} (${a.cumulativePercentage}% acumulativo, ${a.nonBinaryAvg}% a 100%)`).join(', ');

  const bestChave = hierarchy.areaChaveMetrics.slice(0, 3);
  const worstChave = hierarchy.areaChaveMetrics.slice(-2);
  const bestChaveStr = bestChave.map(c => `${c.name} (${c.cumulativePercentage}% acumulativo, ${c.nonBinaryAvg}% a 100%)`).join(', ');
  const worstChaveStr = worstChave.map(c => `${c.name} (${c.cumulativePercentage}% acumulativo, ${c.nonBinaryAvg}% a 100%)`).join(', ');

  const pilarList = hierarchy.pilarMetrics;
  const bestPilarStr = pilarList[0] ? `${pilarList[0].name} (${pilarList[0].cumulativePercentage}% acumulativo, ${pilarList[0].nonBinaryAvg}% a 100%)` : 'Geral';
  const secondPilarStr = pilarList[1] ? `${pilarList[1].name} (${pilarList[1].cumulativePercentage}% acumulativo, ${pilarList[1].nonBinaryAvg}% a 100%)` : 'Estratégia';
  const worstPilarStr = pilarList[pilarList.length - 1] ? `${pilarList[pilarList.length - 1].name} (${pilarList[pilarList.length - 1].cumulativePercentage}% acumulativo, ${pilarList[pilarList.length - 1].nonBinaryAvg}% a 100%)` : 'Outros';

  const diffBinNonBin = (metrics.progressoInterno - metrics.binaryPercentage).toFixed(1);

  const smartRowScripts = submittedObjs.map((obj) => {
    const aspects = synthesizeAspectsToHighlight(obj, period).replace(/"/g, '\\"');
    const timeline = evaluateObjectiveTimeline(obj);
    const score = period === 'Q1' ? timeline.q1Percentage : period === 'Q2' ? timeline.q2Percentage : period === 'Q3' ? timeline.q3Percentage : timeline.finalPercentage;
    const strat = synthesizeStrategies(obj, period, score).replace(/"/g, '\\"');
    return `    [ "${obj.id}", "${obj.title.replace(/"/g, '\\"')}", "${aspects}", "${strat}", "-", "${score}%" ]`;
  }).join(',\n');

  return `/**
 * ====================================================================
 * YOUNG MINHO ENTERPRISE - QUALITY MANAGEMENT
 * SCRIPT DE PREENCHIMENTO AUTOMÁTICO DO RELATÓRIO DE AUDITORIA
 * Departamento: ${department} | Período: ${shortPeriod} ${meta?.year || 2026}
 * ====================================================================
 * Como Usar:
 * 1. Abre a tua cópia do Relatório no Google Docs.
 * 2. Clica no menu: Extensões > Apps Script.
 * 3. Cola este código e clica em "Executar" (Run).
 * 4. O documento será preenchido automaticamente com 100% de precisão!
 */

function preencherRelatorioAuditoriaYME() {
  const doc = DocumentApp.getActiveDocument();
  const body = doc.getBody();
  
  // 1. Capa e Metadados
  body.replaceText("Departamento - Xº Quadrimestre / Auditoria Final", "${department} - ${shortPeriod}");
  body.replaceText("nome do departamento", "${department}");
  body.replaceText("Nome do Departamento", "${department}");
  body.replaceText("teu Departamento", "departamento de ${department}");
  body.replaceText("{{DEPARTAMENTO}}", "${department}");
  body.replaceText("{{QUADRIMESTRE}}", "${shortPeriod}");
  body.replaceText("{{ANO}}", "${meta?.year || 2026}");
  body.replaceText("{{MODERADOR}}", "${meta?.moderator || 'Moderador QM'}");
  body.replaceText("{{SECRETARIO}}", "${meta?.secretary || 'Secretário QM'}");
  body.replaceText("{{HEAD}}", "${meta?.head || 'Head of Department'}");
  body.replaceText("{{SUPERVISOR}}", "${meta?.supervisor || 'Supervisor'}");
  body.replaceText("{{DATA_LOCAL}}", "${monthYear} • Online / Sede YME");

  // 2. Parâmetros Gerais
  body.replaceText("Não atingido\\\\n\\\\t\\\\(Poderão ser acrescentados", "Atingido dentro do prazo\\\\n\\\\t(Poderão ser acrescentados");

  // 3. Análise Geral
  body.replaceText(
    "\\\\* Análise da percentagem de objetivos SMART Atingidos e Não Atingidos",
    "O departamento de ${department} conta com ${metrics.totalObjectives} Objetivos SMART no Plano de Atividades. Neste ${fullLabel}, regista ${metrics.binaryPercentage}% de Objetivos SMART Atingidos (${metrics.totalBinaryAchieved} objetivos) e ${(100 - metrics.binaryPercentage).toFixed(1)}% Não Atingidos (${metrics.totalObjectives - metrics.totalBinaryAchieved} objetivos) na avaliação binária. Ao nível do progresso não binário acumulado, atinge ${metrics.progressoInterno}% de concretização técnica. A discrepância de ${diffBinNonBin} pontos percentuais entre a avaliação binária e a não binária deve-se à elevada concentração de objetivos anuais com entregas técnicas avançadas em fase final de validação."
  );
  body.replaceText(
    "\\\\* Análise da percentagem de Objetivos por Estado de Conclusão",
    "Com base na distribuição percentual por estado de conclusão, verificam-se ${metrics.atingidoCount} objetivos Atingidos (${((metrics.atingidoCount / metrics.totalObjectives) * 100).toFixed(1)}%), ${metrics.retaFinalCount} objetivos na Reta Final (${((metrics.retaFinalCount / metrics.totalObjectives) * 100).toFixed(1)}%), ${metrics.emExecucaoCount} objetivos Em Execução (${((metrics.emExecucaoCount / metrics.totalObjectives) * 100).toFixed(1)}%) e ${metrics.porComecarCount} objetivos Por Começar (${((metrics.porComecarCount / metrics.totalObjectives) * 100).toFixed(1)}%). O elevado volume de objetivos na Reta Final demonstra forte potencial de conversão em metas atingidas no próximo microciclo."
  );
  body.replaceText(
    "\\\\* Análise da percentagem de objetivos partilhados Atingidos e Não Atingidos",
    "No âmbito dos objetivos partilhados interdepartamentalmente (${metrics.sharedTotal} objetivos), regista-se uma taxa de conclusão de ${metrics.sharedPercentage}% (${metrics.sharedAchieved} atingidos a 100%). Recomenda-se a articulação contínua com os departamentos parceiros para assegurar a conclusão das entregas conjuntas pendentes."
  );

  // 4. Áreas de Responsabilidade, Áreas-Chave e Pilares
  body.replaceText(
    "\\\\*destaque das áreas com maior e menor percentagem\\\\*",
    "Na análise por Áreas de Responsabilidade, destacam-se com maior volume e maturidade acumulada: ${bestRespStr}. Com menor taxa relativa de desenvolvimento, assinalam-se: ${worstRespStr}. Nota-se que valores acumulativos superiores a 100% refletem o volume total agregado de entregas e progresso de cada área, distinguindo-se de uma taxa percentual de conclusão individual."
  );
  body.replaceText(
    "\\\\*destaque das áreas-chave com maior e menor percentagem\\\\*",
    "Ao nível das Áreas-Chave, sobressaem com maior maturidade acumulada: ${bestChaveStr}. Como pontos de priorização e foco acrescido para o próximo microciclo, identificam-se: ${worstChaveStr}."
  );
  body.replaceText(
    "\\\\*destaque dos pilares com maior e menor percentagem\\\\*",
    "Na análise por Pilares estratégicos, o pilar de maior destaque em volume acumulado é ${bestPilarStr}, seguido de ${secondPilarStr}. O pilar com menor progresso relativo é ${worstPilarStr}."
  );

  // 5. Estatuto Departamental
  body.replaceText("xx.x e  xx.x", "${metrics.progressoInterno}% e ${metrics.impactoInterdepartamental}%");
  body.replaceText("Iniciante/…\\\\.", "${metrics.quadrant}");
  body.replaceText("\\\\*escolher de acordo com a posição na matriz:", "Perfil Atribuído: ${metrics.quadrant}");
  body.replaceText(
    "\\\\*Depois disto, um parágrafo mais profundo sobre o estatuto\\\\..*",
    "No ${shortPeriod}, o posicionamento de ${department} com ${metrics.progressoInterno}% de Progresso Interno (eixo x) e ${metrics.impactoInterdepartamental}% de Impacto Interdepartamental (eixo y) posiciona o departamento no perfil '${metrics.quadrant}'. Este enquadramento reflete uma evolução técnica interna sólida, devendo o foco orientar-se para o reforço da cooperação interdepartamental e dinamização de projetos transversais."
  );
  body.replaceText(
    "\\\\*Frase de comparação com os restantes departamentos\\\\*",
    "No contexto da Young Minho Enterprise, o posicionamento atual de ${department} reflete o ritmo de execução planeado para o mandato, mantendo alinhamento com a média global da organização."
  );

  // 6. Evolução
  body.replaceText(
    "\\\\* Comparação com auditorias anteriores",
    "Comparação com auditorias anteriores: O departamento apresenta uma evolução contínua com subida na taxa de cumprimento não binário (${metrics.progressoInterno}%) e conclusão binária de ${metrics.binaryPercentage}%, com crescimento consistente face aos períodos transatos."
  );
  body.replaceText("\\\\* Dificuldades ultrapassadas", "Dificuldades ultrapassadas: Forte melhoria na conformidade documental, no alinhamento das diretrizes de Quality Management e na consolidação de evidências técnicas.");
  body.replaceText("\\\\* Áreas que exigem mais atenção no próximo ano", "Áreas que exigem mais atenção no próximo microciclo: Priorização das áreas com menor maturidade relativa e dinamização ativa dos objetivos partilhados.");
  body.replaceText("\\\\* Áreas que se destacaram em evolução", "Áreas que se destacaram em evolução: Excelente desempenho nas áreas ${bestResp.map(a => a.name).join(', ')} e processos de rotina consolidados.");
  body.replaceText("\\\\* Nota Final.*", "Nota Final: Apreciação global muito positiva, evidenciando compromisso da equipa, qualidade técnica nas entregas e base sólida para a reta final do mandato.");

  // 7. Preenchimento da Tabela de Objetivos SMART
  const submittedData = [
${smartRowScripts || '    [ "-", "Nenhum objetivo submetido com evidências no período", "-", "-", "-", "-" ]'}
  ];

  const tables = body.getTables();
  if (tables.length >= 2) {
    const smartTable = tables[1]; // 2ª tabela do documento
    // Limpa linhas placeholder
    while (smartTable.getNumRows() > 1) {
      smartTable.removeRow(1);
    }
    // Adiciona linhas reais
    submittedData.forEach(function(row) {
      const tr = smartTable.appendTableRow();
      row.forEach(function(cellText) {
        const td = tr.appendTableCell(cellText);
        td.setPaddingTop(4).setPaddingBottom(4).setPaddingLeft(6).setPaddingRight(6);
      });
    });
  }

  doc.saveAndClose();
  DocumentApp.getUi().alert("✅ Relatório de ${department} (${shortPeriod}) preenchido com sucesso com todas as análises e tabelas!");
}
`;
}

/**
 * Builds the complete, faithful Google Docs report HTML and text
 * matching 100% the official template structure
 */
export function generateGoogleDocsReport(
  objectives: SMARTObjective[],
  department: DepartmentName,
  period: AuditPeriod,
  manualImpactScore?: number
): GeneratedReportData {
  const { monthYear, fullLabel, shortPeriod } = getPeriodDateLabel(period);
  const metrics = computeDepartmentMetrics(objectives, department, period, manualImpactScore);
  const hierarchy = computeHierarchyForPeriod(objectives, department, period);

  // Objectives strictly belonging to department
  const deptObjs = objectives.filter((o) => o.primaryDepartment === department);

  // Filter ONLY objectives that were actually submitted by Director in this period
  const submittedObjs = deptObjs.filter(
    (o) => Boolean(
      (o.submissions?.[period]?.evidenceLink && o.submissions?.[period]?.evidenceLink.trim() !== '') ||
      (period === 'Q2' && (o.q2Achieved > 0 || (o.q2Percentage ?? 0) > 0 || o.submissions?.Q2?.evidenceLink))
    )
  );

  const bestAreaResp = hierarchy.areaRespMetrics.slice(0, 3);
  const worstAreaResp = hierarchy.areaRespMetrics.slice(-2);
  const areaChaveList = hierarchy.areaChaveMetrics;
  const pilarList = hierarchy.pilarMetrics;

  // Grouping of Area-Chaves into Effort x Impact Matrix Quadrants
  const totalChaves = areaChaveList.length;
  const splitSize = Math.max(1, Math.ceil(totalChaves / 4));
  const prioritaroChaves = areaChaveList.slice(0, splitSize);
  const complexoChaves = areaChaveList.slice(splitSize, splitSize * 2);
  const verAgirChaves = areaChaveList.slice(splitSize * 2, splitSize * 3);
  const descartarChaves = areaChaveList.slice(splitSize * 3);

  // General Parameters Evaluation
  const hasSubmissions = submittedObjs.length > 0;
  const generalParamStatus = hasSubmissions ? 'Atingido dentro do prazo' : 'Atingido com falhas';

  // Build faithful HTML with Google Docs & Microsoft Word compatible styling
  const html = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
<head>
<meta charset="utf-8">
<!--[if gte mso 9]>
<xml>
<w:WordDocument>
<w:View>Print</w:View>
<w:Zoom>100</w:Zoom>
<w:DoNotOptimizeForBrowser/>
</w:WordDocument>
</xml>
<![endif]-->
<title>Relatório de Acompanhamento Departamental - ${department} (${fullLabel})</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Open+Sans:ital,wght@0,300;0,400;0,600;0,700;0,800;1,400;1,700&display=swap');

  body {
    font-family: 'Open Sans', Arial, sans-serif;
    color: #151e33;
    line-height: 1.4;
    font-size: 11pt;
    margin: 40px auto;
    max-width: 760px;
    background-color: #ffffff;
  }
  .capa-container {
    background-color: #151e33;
    color: #ffffff;
    padding: 60px 40px;
    border-radius: 8px;
    margin-bottom: 40px;
    border-left: 8px solid #ff6ef6;
    page-break-after: always;
  }
  .capa-badge {
    color: #ff6ef6;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 2px;
    font-size: 11pt;
  }
  .capa-title {
    font-size: 30pt;
    font-weight: 900;
    text-transform: uppercase;
    line-height: 1.1;
    margin: 20px 0;
    color: #ffffff;
  }
  .capa-subtitle {
    font-size: 13pt;
    color: #ff6ef6;
    font-weight: 700;
    margin-bottom: 30px;
  }
  .capa-dept {
    font-size: 20pt;
    font-weight: 800;
    color: #ffffff;
    margin-top: 30px;
    border-top: 1px solid #334155;
    padding-top: 16px;
  }
  .capa-team {
    font-size: 9.5pt;
    color: #cbd5e1;
    margin-top: 10px;
    line-height: 1.7;
  }
  .capa-team strong {
    color: #ffffff;
  }
  h1 {
    color: #151e33;
    font-size: 16pt;
    font-weight: 700;
    border-bottom: 1.5pt solid #ff6ef6;
    padding-bottom: 4pt;
    margin-top: 28pt;
    margin-bottom: 10pt;
    text-transform: none;
  }
  h2 {
    color: #151e33;
    font-size: 13pt;
    margin-top: 18pt;
    margin-bottom: 6pt;
    font-weight: 700;
  }
  p {
    font-size: 11pt;
    color: #000000;
    text-align: justify;
    margin-bottom: 8pt;
    line-height: 1.4;
  }
  p.indent {
    text-indent: 28.4pt;
  }
  .placeholder-box {
    background-color: #f8fafc;
    border: 1pt dashed #ff6ef6;
    padding: 14pt;
    text-align: center;
    color: #475569;
    font-size: 9.5pt;
    font-style: italic;
    margin: 14pt 0;
    border-radius: 4pt;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 14pt 0;
    font-size: 9.5pt;
  }
  th {
    background-color: #ff6ef6;
    color: #151e33;
    padding: 6pt 8pt;
    text-align: left;
    font-weight: 700;
    font-size: 9.5pt;
    border: 1pt solid #b7b7b7;
  }
  th.navy {
    background-color: #151e33;
    color: #ffffff;
  }
  td {
    padding: 6pt 8pt;
    border: 1pt solid #b7b7b7;
    color: #000000;
    vertical-align: top;
    font-size: 9.5pt;
  }
  tr:nth-child(even) td {
    background-color: #fcfcfc;
  }
  .status-badge {
    background-color: #fdf2f8;
    color: #be185d;
    font-weight: 700;
    padding: 2pt 6pt;
    border-radius: 3pt;
    border: 1pt solid #fbcfe8;
    display: inline-block;
  }
  .page-break {
    page-break-after: always;
  }
  ul {
    margin-top: 4pt;
    margin-bottom: 8pt;
    padding-left: 20pt;
  }
  li {
    font-size: 11pt;
    margin-bottom: 4pt;
    text-align: justify;
  }
  .quad-ver-agir { background-color: #7ab9c5; color: #ffffff; font-weight: 700; }
  .quad-complexo { background-color: #98b672; color: #ffffff; font-weight: 700; }
  .quad-prioritario { background-color: #e8b265; color: #ffffff; font-weight: 700; }
  .quad-descartar { background-color: #b2595c; color: #ffffff; font-weight: 700; }
</style>
</head>
<body>

<!-- CAPA DO RELATÓRIO -->
<div class="capa-container">
  <div class="capa-badge">Young Minho Enterprise</div>
  <div class="capa-title">RELATÓRIO DE ACOMPANHAMENTO DEPARTAMENTAL</div>
  <div class="capa-subtitle">| ${monthYear}</div>

  <div class="capa-dept">${department} - ${shortPeriod}</div>
  <div class="capa-team">
    <strong>Responsável de Quality Management:</strong> Moderador<br>
    <strong>Responsável de Quality Management:</strong> Secretário<br>
    <strong>Head of Department:</strong> Direção Departamental<br>
    <strong>Supervisor:</strong> Direção Executiva<br>
    <em>Auditado em ${monthYear} &bull; Online / Sede YME</em>
  </div>
</div>

<!-- ÍNDICE -->
<h1 style="font-size: 18pt; text-align: center; border: none; margin-bottom: 20pt;">Índice</h1>
<table style="border: none;">
  <thead>
    <tr>
      <th class="navy" style="font-size: 11pt; padding: 8pt;">Conteúdo</th>
      <th class="navy" style="text-align: right; font-size: 11pt; padding: 8pt; width: 60pt;">Pág.</th>
    </tr>
  </thead>
  <tbody>
    <tr><td style="border: none; border-bottom: 1pt dotted #cbd5e1; padding: 6pt;">| Introdução</td><td style="border: none; border-bottom: 1pt dotted #cbd5e1; text-align: right; padding: 6pt;">3</td></tr>
    <tr><td style="border: none; border-bottom: 1pt dotted #cbd5e1; padding: 6pt;">| Parâmetros Gerais</td><td style="border: none; border-bottom: 1pt dotted #cbd5e1; text-align: right; padding: 6pt;">4</td></tr>
    <tr><td style="border: none; border-bottom: 1pt dotted #cbd5e1; padding: 6pt;">| Avaliação Objetivos SMART</td><td style="border: none; border-bottom: 1pt dotted #cbd5e1; text-align: right; padding: 6pt;">5</td></tr>
    <tr><td style="border: none; border-bottom: 1pt dotted #cbd5e1; padding: 6pt;">| Progresso Interno</td><td style="border: none; border-bottom: 1pt dotted #cbd5e1; text-align: right; padding: 6pt;">6</td></tr>
    <tr><td style="border: none; border-bottom: 1pt dotted #cbd5e1; padding: 6pt;">| Análise Geral</td><td style="border: none; border-bottom: 1pt dotted #cbd5e1; text-align: right; padding: 6pt;">7</td></tr>
    <tr><td style="border: none; border-bottom: 1pt dotted #cbd5e1; padding: 6pt;">| Por Áreas de Responsabilidade</td><td style="border: none; border-bottom: 1pt dotted #cbd5e1; text-align: right; padding: 6pt;">8</td></tr>
    <tr><td style="border: none; border-bottom: 1pt dotted #cbd5e1; padding: 6pt;">| Por Áreas Chave</td><td style="border: none; border-bottom: 1pt dotted #cbd5e1; text-align: right; padding: 6pt;">9</td></tr>
    <tr><td style="border: none; border-bottom: 1pt dotted #cbd5e1; padding: 6pt;">| Por Pilares</td><td style="border: none; border-bottom: 1pt dotted #cbd5e1; text-align: right; padding: 6pt;">9</td></tr>
    <tr><td style="border: none; border-bottom: 1pt dotted #cbd5e1; padding: 6pt;">| Estatuto Departamental</td><td style="border: none; border-bottom: 1pt dotted #cbd5e1; text-align: right; padding: 6pt;">11</td></tr>
    <tr><td style="border: none; border-bottom: 1pt dotted #cbd5e1; padding: 6pt;">| Evolução (relativo às Auditorias dos 2º e 3º quadrimestres e Final)</td><td style="border: none; border-bottom: 1pt dotted #cbd5e1; text-align: right; padding: 6pt;">13</td></tr>
    <tr><td style="border: none; border-bottom: 1pt dotted #cbd5e1; padding: 6pt;">| Matriz Esforço x Impacto</td><td style="border: none; border-bottom: 1pt dotted #cbd5e1; text-align: right; padding: 6pt;">13</td></tr>
    <tr><td style="border: none; border-bottom: 1pt dotted #cbd5e1; padding: 6pt;">| Conclusões e Recomendações</td><td style="border: none; border-bottom: 1pt dotted #cbd5e1; text-align: right; padding: 6pt;">14</td></tr>
  </tbody>
</table>

<div class="page-break"></div>

<!-- CAPÍTULO 1: INTRODUÇÃO -->
<h1>| Introdução</h1>
<p class="indent">
A <strong>Auditoria Interna Departamental</strong> na Young Minho Enterprise revela-se como uma abordagem importantíssima para avaliar as necessidades departamentais, no que toca a alcançar os objetivos propostos no início do ano letivo, de forma coesa, concreta e devidamente fundamentada. O Processo de Auditoria tem como propósito acrescentar valor à YME através da avaliação e retrospetiva dos objetivos inerentes ao Plano de Atividades, aliada a uma análise crítica subjetiva. Deste modo, promove-se a melhoria contínua da qualidade do trabalho departamental.
</p>
<p class="indent">
O <strong>Relatório de Auditoria Departamental</strong> tem como propósito garantir uma sistemática análise dos objetivos departamentais, recorrendo a ferramentas internas para segmentação de objetivos. Assim, tanto os diretores dos diferentes departamentos como a Júnior Empresa conseguem percecionar se os resultados esperados estão ou não a ser alcançados. Como tal, é um documento pelo qual o departamento pode e deve guiar-se, visando um melhor funcionamento do departamento.
</p>
<p class="indent">
Este encontra-se dividido em <strong>9 capítulos</strong>: Introdução, Parâmetros Gerais, Avaliação Objetivos SMART, Progresso Interno, Análise Geral, Estatuto Departamental, Evolução, Matriz Esforço/Impacto, Conclusões e Recomendações.
</p>
<p class="indent">
Qualquer avaliação presente no seguimento deste relatório não procura estar associada a uma avaliação depreciativa, mas sim de averiguação constante para que tanto o departamento como a Júnior Empresa possam estar cientes de eventuais lacunas sobre as quais atuar e áreas em que são mais sólidos.
</p>

<!-- CAPÍTULO 2: PARÂMETROS GERAIS -->
<h1>| Parâmetros Gerais</h1>
<p>
De forma a que o Processo de Auditoria Departamental ocorra como pretendido, é necessário que os diretores dos diferentes departamentos contribuam ativamente para o seu sucesso. Na tabela seguinte, encontram-se enunciados alguns dos objetivos imprescindíveis ao processo e que são, portanto, de relevância analisar.
</p>

<table>
  <thead>
    <tr>
      <th style="width: 70%;">Objetivo Geral</th>
      <th style="width: 30%; text-align: center;">Estado</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Preenchimento das Checkboxes contidas no documento de apoio às Auditorias com os objetivos atingidos no microciclo correspondente</td>
      <td style="text-align: center;"><span class="status-badge">Atingido dentro do prazo</span></td>
    </tr>
    <tr>
      <td>Submissão dos documentos necessários nas pastas "Consulta" através de uma correta inserção de atalhos e com o objetivo SMART em questão bem identificado, dentro dos prazos estipulados</td>
      <td style="text-align: center;"><span class="status-badge">${generalParamStatus}</span></td>
    </tr>
    <tr>
      <td>Agendamento atempado da reunião de auditoria, garantindo disponibilização prévia</td>
      <td style="text-align: center;"><span class="status-badge">Atingido dentro do prazo</span></td>
    </tr>
  </tbody>
</table>

${hasSubmissions ? `
<p>
De acordo com o estado de cada objetivo, é possível verificar que o diretor do departamento em processo de auditoria tem sido cooperativo, tendo procedido à execução de todas as tarefas dentro dos prazos estipulados, de forma exímia, devendo manter a sua postura.
</p>
` : `
<p>
De acordo com o estado de cada objetivo, é possível verificar que o diretor do departamento em processo de auditoria tem sido cooperativo, tendo procedido à execução das tarefas, ainda que com algumas falhas no cumprimento de prazos e/ou na sua execução. Assim, deve procurar melhorar este aspeto na próxima auditoria, tentando cumprir os objetivos dentro dos prazos estipulados e/ou procedendo à correta execução das tarefas, comunicando qualquer dúvida à equipa de Quality Management.
</p>
`}

<div class="page-break"></div>

<!-- CAPÍTULO 3: AVALIAÇÃO OBJETIVOS SMART -->
<h1>| Avaliação Objetivos SMART</h1>
<p>
Neste capítulo, avalia-se qualitativamente cada objetivo SMART dado como atingido pelo diretor do departamento em questão. As sugestões que decorrem desta avaliação não são vinculativas, ainda que altamente recomendáveis.
</p>

<table>
  <thead>
    <tr>
      <th style="width: 10%;">Número</th>
      <th style="width: 25%;">Objetivo a avaliar</th>
      <th style="width: 32%;">Aspetos a destacar</th>
      <th style="width: 15%;">Estratégias</th>
      <th style="width: 10%;">Introspeção</th>
      <th style="width: 8%; text-align: center;">Estado</th>
    </tr>
  </thead>
  <tbody>
    ${submittedObjs.length === 0 ? `
    <tr>
      <td colspan="6" style="text-align: center; color: #64748b; font-style: italic; padding: 20px;">
        Nenhum objetivo SMART foi submetido com evidências para este período (${fullLabel}).
      </td>
    </tr>
    ` : submittedObjs.map((obj) => {
      const aspects = synthesizeAspectsToHighlight(obj, period);
      const timeline = evaluateObjectiveTimeline(obj);
      const score = period === 'Q1' ? timeline.q1Percentage : period === 'Q2' ? timeline.q2Percentage : period === 'Q3' ? timeline.q3Percentage : timeline.finalPercentage;
      const strats = synthesizeStrategies(obj, period, score);

      return `
      <tr>
        <td style="font-family: monospace; font-weight: 700; color: #151e33;">${obj.id}</td>
        <td><strong>${obj.title}</strong></td>
        <td>${aspects}</td>
        <td>${strats}</td>
        <td>-</td>
        <td style="font-weight: 800; text-align: center; color: #151e33;">${score}%</td>
      </tr>
      `;
    }).join('')}
  </tbody>
</table>

<div class="page-break"></div>

<!-- CAPÍTULO 4: PROGRESSO INTERNO -->
<h1>| Progresso Interno</h1>
<p>
Esta secção do relatório surge no âmbito do processo de auditoria, através de uma averiguação do estado de conclusão dos objetivos gerais tendo por base o seu progresso e respetiva análise.
</p>
<p>
Na análise <strong>Geral</strong>, são englobados os gráficos por:
</p>
<ul>
  <li><strong>Objetivos SMART</strong> - Todos os objetivos são dados como por atingidos (Atingido) ou não atingido (Não Atingido) na Avaliação Binária. Nas Avaliações Não Binárias, a cada objetivo SMART corresponde a percentagem de progresso do objetivo.</li>
  <li><strong>Objetivos por Estado</strong> - Todos os objetivos são dados pelo seu "Estado", (Por Começar, Em execução, Reta Final, Atingido, Expectativas Superadas) de acordo com a percentagem de progresso do objetivo.</li>
  <li><strong>Objetivos Partilhados</strong> - Todos os objetivos partilhados são dados como por atingidos (Atingido) ou não atingido (Não Atingido) na Avaliação Binária. Nas Avaliações Não Binárias, a cada objetivo SMART corresponde a percentagem de progresso do objetivo, considerando os ultrapassados como 100%.</li>
</ul>
<p>
Nos gráficos por <strong>Áreas de Responsabilidade</strong>, <strong>Áreas Chave</strong> e <strong>Pilares</strong>, a análise é dada por:
</p>
<ul>
  <li><strong>Avaliação a 100%</strong> - Análise comparativa até 100% entre Avaliação Binária (tendo em conta os objetivos como atingidos (100%) e não atingidos (0%) retornando uma avaliação até 100%) e Avaliação Não Binária (tendo em conta o Estado de Conclusão do objetivo excluindo a percentagem superior a 100%, se assim for o caso);</li>
  <li><strong>Avaliação Não Binária e Acumulativa</strong> - Análise comparativa entre Avaliação Não Binária Acumulativa (Soma da coluna Estado de Conclusão dos objetivos excluindo a percentagem superior a 100%, se assim for o caso) e Avaliação Não Binária de Ultrapassado (Soma das percentagens superiores a 100%). Os valores superiores a 100% nesta métrica representam o volume agregado de entregas e progresso acumulado pelos objetivos da área, não se tratando de uma taxa de conclusão individual.</li>
</ul>
<p>
Seguidamente, é dada a exposição dos gráficos supracitados findo o quadrimestre em análise.
</p>

<!-- CAPÍTULO 5: ANÁLISE GERAL -->
<h1>| Análise Geral</h1>

<h2>Objetivos SMART</h2>
<div class="placeholder-box">*inserção do gráfico: Gráfico de Objetivos SMART (Atingidos vs Não Atingidos)*</div>
<p>
O departamento de <strong>${department}</strong> conta com <strong>${metrics.totalObjectives} Objetivos SMART</strong> no Plano de Atividades. Neste ${fullLabel}, regista <strong>${metrics.binaryPercentage}% de Objetivos SMART Atingidos (${metrics.totalBinaryAchieved} objetivos)</strong> e <strong>${(100 - metrics.binaryPercentage).toFixed(1)}% Não Atingidos (${metrics.totalObjectives - metrics.totalBinaryAchieved} objetivos)</strong> na avaliação binária. Ao nível do progresso não binário acumulado, atinge uma média de <strong>${metrics.progressoInterno}%</strong> de concretização técnica. A discrepância de ${(metrics.progressoInterno - metrics.binaryPercentage).toFixed(1)} pontos percentuais entre a avaliação binária e a não binária deve-se à elevada concentração de objetivos de periodicidade anual com entregas técnicas avançadas em fase final de validação.
</p>

<h2>Objetivos por Estado</h2>
<div class="placeholder-box">*inserção do gráfico: Gráfico de Objetivos por Estado de Conclusão*</div>
<p>
Com base na distribuição percentual por estado de conclusão, verificam-se <strong>${metrics.atingidoCount} objetivos Atingidos</strong> (${((metrics.atingidoCount / metrics.totalObjectives) * 100).toFixed(1)}%), <strong>${metrics.retaFinalCount} objetivos na Reta Final</strong> (${((metrics.retaFinalCount / metrics.totalObjectives) * 100).toFixed(1)}%), <strong>${metrics.emExecucaoCount} objetivos Em Execução</strong> (${((metrics.emExecucaoCount / metrics.totalObjectives) * 100).toFixed(1)}%) e <strong>${metrics.porComecarCount} objetivos Por Começar</strong> (${((metrics.porComecarCount / metrics.totalObjectives) * 100).toFixed(1)}%). O elevado volume de objetivos na Reta Final demonstra que mais de um terço do plano está na fase final de revisão, o que antecipa uma forte conversão em objetivos atingidos no próximo ciclo.
</p>

<h2>Objetivos Partilhados</h2>
<div class="placeholder-box">*inserção do gráfico: Gráfico de Objetivos Partilhados (Atingidos vs Não Atingidos)*</div>
<p>
No âmbito dos objetivos partilhados interdepartamentalmente (${metrics.sharedTotal} objetivos), regista-se uma taxa de conclusão de <strong>${metrics.sharedPercentage}%</strong> (${metrics.sharedAchieved} atingidos a 100%). Recomenda-se a articulação contínua com os departamentos parceiros para assegurar a conclusão das entregas conjuntas.
</p>

<div class="page-break"></div>

<!-- POR ÁREAS DE RESPONSABILIDADE -->
<h1>| Por Áreas de Responsabilidade</h1>
<div class="placeholder-box">*inserção do gráfico: Áreas de Responsabilidade - Avaliação a 100% e Acumulativa*</div>
<p>
Por análise do desempenho por Áreas de Responsabilidade, destacam-se com maior maturidade e volume acumulado: <strong>${bestAreaResp.map((a) => `${a.name} (${a.cumulativePercentage}% acumulativo, ${a.nonBinaryAvg}% a 100%)`).join(', ')}</strong>. Estas áreas têm cumprido os requisitos de entrega com rigor e consistência.
</p>
<p>
Com menor taxa relativa de conclusão no presente ciclo, assinalam-se: <strong>${worstAreaResp.map((a) => `${a.name} (${a.cumulativePercentage}% acumulativo, ${a.nonBinaryAvg}% a 100%)`).join(', ')}</strong>. A diferença verificada entre a avaliação binária e a não binária evidencia trabalho substancial já executado que aguarda fecho formal ou validação documental no próximo microciclo.
</p>

<!-- POR ÁREAS CHAVE -->
<h1>| Por Áreas Chave</h1>
<div class="placeholder-box">*inserção do gráfico: Áreas Chave - Avaliação a 100% e Acumulativa*</div>
<p>
Ao nível das Áreas Chave, sobressaem com maior taxa de cumprimento e solidez acumulada: <strong>${areaChaveList.slice(0, 3).map((a) => `${a.name} (${a.cumulativePercentage}% acumulativo, ${a.nonBinaryAvg}% a 100%)`).join(', ')}</strong>.
</p>
<p>
Como pontos de priorização e foco acrescido para o próximo microciclo, identificam-se: <strong>${areaChaveList.slice(-2).map((a) => `${a.name} (${a.cumulativePercentage}% acumulativo, ${a.nonBinaryAvg}% a 100%)`).join(', ')}</strong>.
</p>

<!-- POR PILARES -->
<h1>| Por Pilares</h1>
<div class="placeholder-box">*inserção do gráfico: Pilares - Avaliação a 100% e Acumulativa*</div>
<p>
Na análise por Pilares estratégicos, o pilar de maior destaque em volume acumulado é <strong>${pilarList[0]?.name || 'Geral'} (${pilarList[0]?.cumulativePercentage || 0}% acumulativo, ${pilarList[0]?.nonBinaryAvg || 0}% a 100%)</strong>, seguido de <strong>${pilarList[1]?.name || 'Estratégia'} (${pilarList[1]?.cumulativePercentage || 0}% acumulativo, ${pilarList[1]?.nonBinaryAvg || 0}% a 100%)</strong>. O pilar com menor progresso relativo é <strong>${pilarList[pilarList.length - 1]?.name || 'Outros'} (${pilarList[pilarList.length - 1]?.cumulativePercentage || 0}% acumulativo, ${pilarList[pilarList.length - 1]?.nonBinaryAvg || 0}% a 100%)</strong>.
</p>

<div class="page-break"></div>

<!-- CAPÍTULO 6: ESTATUTO DEPARTAMENTAL -->
<h1>| Estatuto Departamental</h1>
<p class="indent">
A evolução dos departamentos é imperativa para garantir que a Júnior Empresa continua a evoluir de forma ambiciosa, assim como esperado. Para esse efeito, é crucial a existência de ferramentas que permitam identificar facilmente se o departamento está a evoluir ou a regredir, para que a atuação sobre o mesmo seja o mais imediata possível. Assim, o estado do departamento será, a cada quadrimestre, transposto visualmente numa matriz de Estatuto Departamental, onde será possível identificar em que nível é que este se encontra relativamente ao grau de conclusão do Plano de Atividades Departamental e ao Impacto Interdepartamental e, ainda, fazer comparações com os restantes departamentos da Young Minho Enterprise.
</p>

<div class="placeholder-box">
  *inserção da matriz respetiva*<br>
  (Inserir &gt; Gráfico &gt; a partir do sheets &gt; Departamento - Auditoria &gt; respetivo gráfico)
</div>

<p>
O departamento de <strong>${department}</strong> tem como coordenadas x (Progresso Interno) e y (Impacto Interdepartamental), <strong>${metrics.progressoInterno}%</strong> e <strong>${metrics.impactoInterdepartamental}%</strong>, respetivamente, significando assim que se encontra, atualmente na fase <strong>"${metrics.quadrant}"</strong>.
</p>

<table>
  <thead>
    <tr>
      <th class="navy" style="width: 30%;">Quadrante</th>
      <th class="navy" style="width: 70%;">Interpretação Oficial YME</th>
    </tr>
  </thead>
  <tbody>
    <tr ${metrics.quadrant === 'Campeão' ? 'style="background-color: #fdf2f8; font-weight: bold;"' : ''}>
      <td><strong>1º Quadrante (Campeão)</strong></td>
      <td>Está de parabéns, conseguiram fortalecer a vossa presença para além do departamento sem comprometer o desenvolvimento dos objetivos departamentais. Devem ambicionar continuar deste modo!</td>
    </tr>
    <tr ${metrics.quadrant === 'Aventureiro' ? 'style="background-color: #fdf2f8; font-weight: bold;"' : ''}>
      <td><strong>2º Quadrante (Aventureiro)</strong></td>
      <td>Tem sido muito assíduo nos momentos que a YME proporciona, devendo continuar com esse empenho, mas não se deve esquecer de apostar de igual forma nos objetivos departamentais!</td>
    </tr>
    <tr ${metrics.quadrant === 'Iniciante' ? 'style="background-color: #fdf2f8; font-weight: bold;"' : ''}>
      <td><strong>3º Quadrante (Iniciante)</strong></td>
      <td>Deve apostar em fortalecer laços com todos os membros da YME, tendo sempre em mente o trabalho departamental, desde o planeamento à execução.</td>
    </tr>
    <tr ${metrics.quadrant === 'Caminhante' ? 'style="background-color: #fdf2f8; font-weight: bold;"' : ''}>
      <td><strong>4º Quadrante (Caminhante)</strong></td>
      <td>O balanço do trabalho departamental é positivo, devendo ser aplicado o mesmo empenho na estimulação das relações interpessoais com os restantes departamentos e assiduidade nos momentos interdepartamentais.</td>
    </tr>
  </tbody>
</table>

<p>
No contexto da Young Minho Enterprise, o posicionamento atual de <strong>${department}</strong> reflete o ritmo de execução planeado para o mandato, mantendo alinhamento com a média global da organização.
</p>

<div class="page-break"></div>

<!-- CAPÍTULO 7: EVOLUÇÃO -->
<h1>| Evolução (relativo às Auditorias dos 2º e 3º quadrimestres e Final)</h1>
<p>
Com o avanço do mandato, torna-se importante fazer uma retrospetiva ao trabalho realizado pelo departamento de <strong>${department}</strong> ao longo deste ano!
</p>
<ul>
  <li><strong>Comparação com auditorias anteriores:</strong> O departamento mantém uma evolução progressiva com taxa de cumprimento interno de <strong>${metrics.progressoInterno}%</strong> e conclusão binária de <strong>${metrics.binaryPercentage}%</strong>.</li>
  <li><strong>Dificuldades ultrapassadas:</strong> Melhoria evidente na conformidade documental, no alinhamento das diretrizes de Quality Management e na consolidação de evidências.</li>
  <li><strong>Áreas que exigem mais atenção no próximo microciclo:</strong> Priorização das áreas <strong>${worstAreaResp.map((a) => a.name).join(', ')}</strong> e dos objetivos partilhados.</li>
  <li><strong>Áreas que se destacaram em evolução:</strong> Excelente desempenho nas áreas <strong>${bestAreaResp.map((a) => a.name).join(', ')}</strong>.</li>
  <li><strong>Nota Final:</strong> Apreciação global muito positiva, evidenciando compromisso da equipa e solidez nas entregas fundamentais da organização.</li>
</ul>

<div class="page-break"></div>

<!-- CAPÍTULO 8: MATRIZ ESFORÇO X IMPACTO -->
<h1>| Matriz Esforço x Impacto</h1>
<p>
A Matriz Esforço-Impacto relativa às Áreas-chave associadas ao departamento é extremamente relevante de modo a estabelecer sugestões de priorização das mesmas para a definição de objetivos do microciclo seguinte.
</p>

<div class="placeholder-box">*inserir printscreen da matriz com as legendas dos quadrantes*</div>

<p>
Por análise da mesma, podemos perceber que as áreas-chave do departamento de <strong>${department}</strong> estão organizadas da seguinte forma na matriz:
</p>

<table>
  <thead>
    <tr>
      <th class="quad-ver-agir" style="width: 50%;">Ver e Agir (Baixo Esforço / Baixo Impacto)</th>
      <th class="quad-complexo" style="width: 50%;">Complexo (Alto Esforço / Alto Impacto)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>
        ${verAgirChaves.length > 0 ? verAgirChaves.map((c) => `&bull; ${c.name}`).join('<br>') : '&bull; Processos Internos de Rotina'}
      </td>
      <td>
        ${complexoChaves.length > 0 ? complexoChaves.map((c) => `&bull; ${c.name}`).join('<br>') : '&bull; Projetos Estratégicos Estruturais'}
      </td>
    </tr>
  </tbody>
  <thead>
    <tr>
      <th class="quad-prioritario" style="width: 50%;">Prioritário (Baixo Esforço / Alto Impacto)</th>
      <th class="quad-descartar" style="width: 50%;">Descartar (Alto Esforço / Baixo Impacto)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>
        ${prioritaroChaves.length > 0 ? prioritaroChaves.map((c) => `&bull; ${c.name}`).join('<br>') : '&bull; Entregáveis Críticos Imediatos'}
      </td>
      <td>
        ${descartarChaves.length > 0 ? descartarChaves.map((c) => `&bull; ${c.name}`).join('<br>') : '&bull; Atividades de Baixo Retorno'}
      </td>
    </tr>
  </tbody>
</table>

<table>
  <thead>
    <tr>
      <th class="navy" style="width: 25%;">Plano de Ação</th>
      <th class="navy" style="width: 20%;">Legenda</th>
      <th class="navy" style="width: 55%;">Orientação Estratégica</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Prioritário</strong></td>
      <td>Escolha Objetiva</td>
      <td>Deve ser tomada ação imediata perante a gestão e planeamento da Área de Responsabilidade.</td>
    </tr>
    <tr>
      <td><strong>Ver e Agir</strong></td>
      <td>Escolha Subjetiva</td>
      <td>No próximo quadrimestre, o planeamento da Área-chave pode passar pela aplicação de processos anteriormente definidos ou projetos adjacentes.</td>
    </tr>
    <tr>
      <td><strong>Complexo</strong></td>
      <td>Escolha Subjetiva</td>
      <td>A Área-chave requer muito esforço, mas prova-se valorosa a sua aposta no próximo microciclo.</td>
    </tr>
    <tr>
      <td><strong>Descartar</strong></td>
      <td>Escolha Objetiva</td>
      <td>A Área-chave não deve ser considerada no planeamento para o próximo microciclo.</td>
    </tr>
  </tbody>
</table>

<p style="font-size: 9.5pt; font-style: italic; color: #475569;">
<strong>Nota:</strong> Nas Áreas de Responsabilidade classificadas como "Ver e Agir" e "Complexo" deverá verificar-se um equilíbrio entre o número escolhido para serem desenvolvidas.<br>
<strong>A ordem da forma de atuação a seguir deve ser:</strong> Prioritário &gt; Ver e Agir &gt; Complexo &gt; Descartar.
</p>

<!-- CAPÍTULO 9: CONCLUSÕES E RECOMENDAÇÕES -->
<h1>| Conclusões e Recomendações</h1>
<p>
Neste capítulo, e em forma de resumo, pretende-se sublinhar as maiores oportunidades de melhoria que surgiram no decorrer da auditoria e respetiva análise. Seguem-se também sugestões de estratégias a usar para que, no próximo microciclo, os resultados mostrem a evolução!
</p>
<ul>
  <li><strong>Identificação de oportunidades de melhorias:</strong> Revisão cuidada dos critérios de formatação e submissão atempada dos documentos nas pastas Consulta com atalhos corretos.</li>
  <li><strong>Principais conclusões:</strong> O departamento de <strong>${department}</strong> demonstrou cooperação e progresso sustentado, com foco na consolidação de processos internos e entregas técnicas.</li>
</ul>

<p style="margin-top: 36pt; font-style: italic; text-align: center; color: #151e33; font-size: 11pt; line-height: 1.6;">
"É avaliando o passado que aplicamos no presente o que ambicionamos para o futuro.<br>
Bom trabalho para o próximo quadrimestre e não te esqueças, quanto mais deres à YME mais ela te dá a ti!"
</p>

<div style="margin-top: 40pt; border-top: 1pt solid #cbd5e1; padding-top: 8pt; font-size: 9pt; color: #94a3b8; text-align: right;">
  Young Minho Enterprise &bull; Quality Management &bull; ${monthYear}
</div>

</body>
</html>`;

  const plainText = `RELATÓRIO DE ACOMPANHAMENTO DEPARTAMENTAL - YOUNG MINHO ENTERPRISE
${department} - ${shortPeriod} | ${monthYear}

ÍNDICE
1. Introdução
2. Parâmetros Gerais
3. Avaliação Objetivos SMART
4. Progresso Interno
5. Análise Geral (Áreas de Resp., Áreas Chave e Pilares)
6. Estatuto Departamental
7. Evolução
8. Matriz Esforço x Impacto
9. Conclusões e Recomendações

1. INTRODUÇÃO
A Auditoria Interna Departamental na Young Minho Enterprise revela-se como uma abordagem importantíssima para avaliar as necessidades departamentais.

2. PARÂMETROS GERAIS
- Preenchimento das Checkboxes: Atingido dentro do prazo
- Submissão dos documentos: ${generalParamStatus}
- Agendamento da reunião: Atingido dentro do prazo

3. AVALIAÇÃO OBJETIVOS SMART (SUBMETIDOS NO PERÍODO)
${submittedObjs.map(o => `[${o.id}] ${o.title} | Aspetos: ${synthesizeAspectsToHighlight(o, period)} | Estratégias: ${synthesizeStrategies(o, period)} | Introspeção: - | Estado: ${period === 'Q1' ? o.q1Percentage : period === 'Q2' ? o.q2Percentage : period === 'Q3' ? o.q3Percentage : o.finalPercentage}%`).join('\n')}

4. PROGRESSO INTERNO & ANÁLISE GERAL
- Total Objetivos: ${metrics.totalObjectives}
- Objetivos SMART Atingidos: ${metrics.totalBinaryAchieved} (${metrics.binaryPercentage}%)
- Cumprimento Médio: ${metrics.nonBinaryProgress}%
- Progresso Interno: ${metrics.progressoInterno}%
- Impacto Interdepartamental: ${metrics.impactoInterdepartamental}%
- Estatuto Departamental: ${metrics.quadrant}

Young Minho Enterprise - Quality Management`;

  const scriptCode = generateGoogleAppsScriptCode(objectives, department, period, { year: 2026 }, manualImpactScore);

  return {
    department,
    period,
    periodLabel: fullLabel,
    auditMonthYear: monthYear,
    submittedObjectives: submittedObjs,
    rawHtmlContent: html,
    plainTextContent: plainText,
    googleAppsScriptCode: scriptCode
  };
}

export function generateGoogleDocsHtmlReport(
  objectives: SMARTObjective[],
  department: DepartmentName,
  period: AuditPeriod,
  meta?: { moderator?: string; secretary?: string; head?: string; supervisor?: string; year?: number },
  manualImpactScore?: number
): string {
  return generateGoogleDocsReport(objectives, department, period, manualImpactScore).rawHtmlContent;
}
