import type {
  SMARTObjective,
  EvidenceSubmission,
  RatingOption,
  DepartmentMetrics,
  DepartmentName,
  AuditPeriod
} from '../types.ts';
import {
  calculateFormattingScore,
  calculateContentScore,
  calculateFinalDocumentScore
} from '../data/formatRules.ts';
import {
  evaluateObjectiveTimeline,
  getPeriodExpectedTargetByPeriodicity,
  normalizeStateToDecimal,
  formatStateDisplay
} from './auditEvaluationEngine.ts';

export {
  calculateFormattingScore,
  calculateContentScore,
  calculateFinalDocumentScore
};

/**
 * Calculates expected target count/value for a specific quadrimestre (Q1, Q2, Q3)
 * based strictly on periodicity and overall resultadoChave.
 */
export function getPeriodExpectedTarget(
  obj: SMARTObjective,
  period: AuditPeriod
): number {
  return getPeriodExpectedTargetByPeriodicity(
    obj.periodicidade || 'Anual',
    obj.resultadoChave || 1,
    period
  );
}

/**
 * Gets the raw achieved value for a specific period
 */
export function getPeriodAchievedValue(
  obj: SMARTObjective,
  period: AuditPeriod
): number {
  const sub = obj.submissions?.[period];
  if (sub?.incrementAchieved !== undefined && sub.incrementAchieved > 0) {
    return sub.incrementAchieved;
  }
  if (period === 'Q1') return obj.q1Achieved || 0;
  if (period === 'Q2') return obj.q2Achieved || 0;
  if (period === 'Q3') return obj.q3Achieved || 0;
  return obj.finalAchieved || 0;
}

/**
 * Calculates Period Compliance Percentage (0 - 100%) for the analyzed Quadrimestre
 * strictly derived from the central evaluation engine and period target.
 */
export function getPeriodCompliancePct(
  obj: SMARTObjective,
  period: AuditPeriod
): number {
  const sub = obj.submissions?.[period];
  if (sub?.finalDocumentScore !== undefined) {
    return sub.finalDocumentScore;
  }
  if (sub?.formattingEvaluation?.score !== undefined) {
    return sub.formattingEvaluation.score;
  }

  const normPer = (obj.periodicidade || 'Anual').trim().toLowerCase();
  const isAnual = normPer.includes('anual') || (!normPer.includes('quadrimestral') && !normPer.includes('mensal') && !normPer.includes('semestral'));

  if (!isAnual) {
    const target = getPeriodExpectedTarget(obj, period);
    const achieved = getPeriodAchievedValue(obj, period);
    if (target > 0) {
      return Math.min(100, Math.round((achieved / target) * 100));
    }
  }

  const timeline = evaluateObjectiveTimeline(obj);
  if (period === 'Q1') return timeline.q1Percentage;
  if (period === 'Q2') return timeline.q2Percentage;
  if (period === 'Q3') return timeline.q3Percentage;
  return timeline.finalPercentage;
}

/**
 * Calculates Global Year-to-Date Progress Percentage (0 - 100%)
 */
export function getGlobalProgressPct(
  obj: SMARTObjective,
  period: AuditPeriod = 'Q3'
): number {
  const timeline = evaluateObjectiveTimeline(obj);
  return timeline.globalProgressPct;
}

/**
 * Determines whether an objective was worked in a specific audit period (Q1, Q2, Q3, Final).
 * An objective is considered worked and included in the period report ONLY if:
 * 1. It has an active submission in this period (obj.submissions[period]).
 * 2. For Documento Elegível: It has an evidence link submitted AND was evaluated by the auditor.
 * 3. For Atividade Simples: It has a positive increment recorded for this period (> 0) or submitted evidence.
 */
export function isObjectiveWorkedInPeriod(
  obj: SMARTObjective,
  period: AuditPeriod
): boolean {
  const sub = obj.submissions?.[period];
  if (!sub) {
    return false;
  }

  const isDoc =
    sub.submissionType === 'Documento Elegível' ||
    (obj.tipoAtividade === 'Documento' && sub.submissionType !== 'Atividade Simples');
  const isActivity =
    sub.submissionType === 'Atividade Simples' ||
    (obj.tipoAtividade === 'Atividade' && sub.submissionType !== 'Documento Elegível');

  const hasEvidenceLink = Boolean(sub.evidenceLink && sub.evidenceLink.trim() !== '');
  const hasEvaluation = Boolean(
    sub.finalDocumentScore !== undefined ||
    (sub.formattingEvaluation && sub.formattingEvaluation.score !== undefined)
  );
  const hasIncrement = Boolean(sub.incrementAchieved !== undefined && sub.incrementAchieved > 0);

  if (isDoc) {
    // Para Documento Elegível:
    // Deve existir submissão com link de evidência E avaliação pelo auditor
    return hasEvidenceLink && hasEvaluation;
  }

  if (isActivity) {
    // Para Atividade Simples:
    // Deve existir incremento registado no período (> 0) ou evidência submetida
    return hasIncrement || hasEvidenceLink;
  }

  // Fallback genérico:
  return (hasEvidenceLink && hasEvaluation) || hasIncrement;
}

/**
 * Derives current Audit Workflow Status
 */
export function getAuditStatus(
  obj: SMARTObjective,
  period: AuditPeriod = 'Q3'
): 'Concluído' | 'Em Auditoria' | 'Pendente' {
  const globalPct = getGlobalProgressPct(obj, period);
  if (globalPct >= 100) {
    return 'Concluído';
  }

  const sub = obj.submissions?.[period];
  if (!sub || !sub.evidenceLink) {
    return 'Pendente';
  }

  return 'Em Auditoria';
}

/**
 * Randomly samples 25% of eligible documents for content audit in a department
 */
export function sampleEligibleDocuments(
  objectives: SMARTObjective[],
  department: DepartmentName,
  period: AuditPeriod,
  ratio: number = 0.25
): SMARTObjective[] {
  const deptEligible = objectives.filter(
    (o) =>
      o.primaryDepartment === department &&
      o.submissions?.[period]?.submissionType === 'Documento Elegível'
  );

  if (deptEligible.length === 0) return objectives;

  const countToSample = Math.max(1, Math.ceil(deptEligible.length * ratio));
  const shuffled = [...deptEligible].sort(() => 0.5 - Math.random());
  const sampledIds = new Set(shuffled.slice(0, countToSample).map((o) => o.id));

  return objectives.map((obj) => {
    if (obj.primaryDepartment !== department) return obj;
    const currentSub = obj.submissions?.[period];
    if (!currentSub || currentSub.submissionType !== 'Documento Elegível') return obj;

    return {
      ...obj,
      submissions: {
        ...obj.submissions,
        [period]: {
          ...currentSub,
          isSampledForContent: sampledIds.has(obj.id)
        }
      }
    };
  });
}

/**
 * Computes department metrics, progress, quadrant, and effort/impact matrix data
 */
export function computeDepartmentMetrics(
  objectives: SMARTObjective[],
  department: DepartmentName,
  period: AuditPeriod = 'Q3',
  manualImpactScore?: number
): DepartmentMetrics {
  // STRICT RESPONSIBILITY: Objective belongs ONLY to its responsible primaryDepartment
  const deptObjectives = objectives.filter(
    (obj) => obj.primaryDepartment === department
  );

  const totalObjectives = deptObjectives.length;
  if (totalObjectives === 0) {
    const impacto = manualImpactScore !== undefined ? manualImpactScore : 0;
    return {
      department,
      totalObjectives: 0,
      totalBinaryAchieved: 0,
      binaryPercentage: 0,
      porComecarCount: 0,
      emExecucaoCount: 0,
      retaFinalCount: 0,
      atingidoCount: 0,
      expectativasSuperadasCount: 0,
      sharedTotal: 0,
      sharedAchieved: 0,
      sharedPercentage: 0,
      nonBinaryProgress: 0,
      progressoInterno: 0,
      impactoInterdepartamental: impacto,
      quadrant: 'Iniciante',
      avgFormatScore: 0,
      avgContentScore: 0,
      avgFinalDocScore: 0
    };
  }

  let totalBinaryAchieved = 0;
  let porComecarCount = 0;
  let emExecucaoCount = 0;
  let retaFinalCount = 0;
  let atingidoCount = 0;
  let expectativasSuperadasCount = 0;

  let sharedTotal = 0;
  let sharedAchieved = 0;

  let sumNonBinaryPercentage = 0;
  let totalDocFormattingScoreSum = 0;
  let totalDocFormattingCount = 0;
  let totalDocContentScoreSum = 0;
  let totalDocContentCount = 0;
  let totalFinalDocScoreSum = 0;
  let totalFinalDocCount = 0;

  deptObjectives.forEach((obj) => {
    const periodPct = getPeriodCompliancePct(obj, period);

    sumNonBinaryPercentage += periodPct;

    // Status counting based on audited period progress
    if (periodPct >= 100) {
      atingidoCount++;
      totalBinaryAchieved++;
    } else if (periodPct >= 70) {
      retaFinalCount++;
    } else if (periodPct > 0) {
      emExecucaoCount++;
    } else {
      porComecarCount++;
    }

    // Shared objectives check
    if (obj.sharedDepartments && obj.sharedDepartments.length > 0) {
      sharedTotal++;
      if (periodPct >= 100) sharedAchieved++;
    }

    // Check evidence formatting/content scores if evaluated for this period
    const sub = obj.submissions?.[period];
    if (sub && sub.formattingEvaluation) {
      totalDocFormattingScoreSum += sub.formattingEvaluation.score;
      totalDocFormattingCount++;
    }
    if (sub && sub.contentEvaluation && sub.isSampledForContent) {
      totalDocContentScoreSum += sub.contentEvaluation.score;
      totalDocContentCount++;
    }
    if (sub && sub.finalDocumentScore !== undefined) {
      totalFinalDocScoreSum += sub.finalDocumentScore;
      totalFinalDocCount++;
    }
  });

  const binaryPercentage = Math.round((totalBinaryAchieved / totalObjectives) * 100);
  const sharedPercentage = sharedTotal > 0 ? Math.round((sharedAchieved / sharedTotal) * 100) : 0;
  const nonBinaryProgress = Number((sumNonBinaryPercentage / totalObjectives).toFixed(2));

  const progressoInterno = nonBinaryProgress;
  const impactoInterdepartamental =
    manualImpactScore !== undefined
      ? manualImpactScore
      : (sharedTotal > 0 ? Number(((sharedAchieved / sharedTotal) * 100).toFixed(2)) : Number((nonBinaryProgress * 0.7).toFixed(2)));

  let quadrant: 'Campeão' | 'Aventureiro' | 'Iniciante' | 'Caminhante' = 'Iniciante';
  if (progressoInterno >= 50 && impactoInterdepartamental >= 50) {
    quadrant = 'Campeão'; // 1º Quadrante
  } else if (progressoInterno < 50 && impactoInterdepartamental >= 50) {
    quadrant = 'Aventureiro'; // 2º Quadrante
  } else if (progressoInterno < 50 && impactoInterdepartamental < 50) {
    quadrant = 'Iniciante'; // 3º Quadrante
  } else {
    quadrant = 'Caminhante'; // 4º Quadrante (progressoInterno >= 50 && impactoInterdepartamental < 50)
  }

  return {
    department,
    totalObjectives,
    totalBinaryAchieved,
    binaryPercentage,
    porComecarCount,
    emExecucaoCount,
    retaFinalCount,
    atingidoCount,
    expectativasSuperadasCount,
    sharedTotal,
    sharedAchieved,
    sharedPercentage,
    nonBinaryProgress,
    progressoInterno,
    impactoInterdepartamental,
    quadrant,
    avgFormatScore: totalDocFormattingCount > 0 ? Math.round(totalDocFormattingScoreSum / totalDocFormattingCount) : 0,
    avgContentScore: totalDocContentCount > 0 ? Math.round(totalDocContentScoreSum / totalDocContentCount) : 0,
    avgFinalDocScore: totalFinalDocCount > 0 ? Math.round(totalFinalDocScoreSum / totalFinalDocCount) : 0
  };
}

export interface HierarchyItemMetrics {
  name: string;
  code?: string;
  totalObjectives: number;
  binaryAchievedCount: number;
  binaryPercentage: number;
  nonBinaryAvg: number;
  cumulativePercentage: number;
  objectives: SMARTObjective[];
}

/**
 * Computes hierarchy aggregations for Áreas de Responsabilidade, Áreas-Chave, and Pilares
 * strictly derived from the audited period.
 */
export function computeHierarchyForPeriod(
  objectives: SMARTObjective[],
  department: DepartmentName,
  period: AuditPeriod = 'Q3'
): {
  areaRespMetrics: HierarchyItemMetrics[];
  areaChaveMetrics: HierarchyItemMetrics[];
  pilarMetrics: HierarchyItemMetrics[];
} {
  const deptObjectives = objectives.filter((o) => o.primaryDepartment === department);

  // 1. Áreas de Responsabilidade
  const respMap: Record<string, { code?: string; objs: SMARTObjective[] }> = {};
  deptObjectives.forEach((obj) => {
    const key = obj.areaResponsabilidade || 'Geral';
    if (!respMap[key]) respMap[key] = { code: obj.areaRespCode, objs: [] };
    respMap[key].objs.push(obj);
  });

  const areaRespMetrics: HierarchyItemMetrics[] = Object.entries(respMap).map(([name, data]) => {
    const objs = data.objs;
    const scores = objs.map((o) => getPeriodCompliancePct(o, period));
    const binaryCount = scores.filter((s) => s >= 100).length;
    const sumScore = scores.reduce((a, b) => a + b, 0);
    return {
      name,
      code: data.code,
      totalObjectives: objs.length,
      binaryAchievedCount: binaryCount,
      binaryPercentage: Math.round((binaryCount / objs.length) * 100),
      nonBinaryAvg: Math.round(sumScore / objs.length),
      cumulativePercentage: Math.round(sumScore),
      objectives: objs
    };
  }).sort((a, b) => b.nonBinaryAvg - a.nonBinaryAvg);

  // 2. Áreas-Chave
  const chaveMap: Record<string, { code?: string; objs: SMARTObjective[] }> = {};
  deptObjectives.forEach((obj) => {
    const key = obj.areaChave || 'Geral';
    if (!chaveMap[key]) chaveMap[key] = { code: obj.areaChaveCode, objs: [] };
    chaveMap[key].objs.push(obj);
  });

  const areaChaveMetrics: HierarchyItemMetrics[] = Object.entries(chaveMap).map(([name, data]) => {
    const objs = data.objs;
    const scores = objs.map((o) => getPeriodCompliancePct(o, period));
    const binaryCount = scores.filter((s) => s >= 100).length;
    const sumScore = scores.reduce((a, b) => a + b, 0);
    return {
      name,
      code: data.code,
      totalObjectives: objs.length,
      binaryAchievedCount: binaryCount,
      binaryPercentage: Math.round((binaryCount / objs.length) * 100),
      nonBinaryAvg: Math.round(sumScore / objs.length),
      cumulativePercentage: Math.round(sumScore),
      objectives: objs
    };
  }).sort((a, b) => b.nonBinaryAvg - a.nonBinaryAvg);

  // 3. Pilares
  const pilarMap: Record<string, { code?: string; objs: SMARTObjective[] }> = {};
  deptObjectives.forEach((obj) => {
    const key = obj.pilar || 'Geral';
    if (!pilarMap[key]) pilarMap[key] = { code: obj.pilarCode, objs: [] };
    pilarMap[key].objs.push(obj);
  });

  const pilarMetrics: HierarchyItemMetrics[] = Object.entries(pilarMap).map(([name, data]) => {
    const objs = data.objs;
    const scores = objs.map((o) => getPeriodCompliancePct(o, period));
    const binaryCount = scores.filter((s) => s >= 100).length;
    const sumScore = scores.reduce((a, b) => a + b, 0);
    return {
      name,
      code: data.code,
      totalObjectives: objs.length,
      binaryAchievedCount: binaryCount,
      binaryPercentage: Math.round((binaryCount / objs.length) * 100),
      nonBinaryAvg: Math.round(sumScore / objs.length),
      cumulativePercentage: Math.round(sumScore),
      objectives: objs
    };
  }).sort((a, b) => b.nonBinaryAvg - a.nonBinaryAvg);

  return {
    areaRespMetrics,
    areaChaveMetrics,
    pilarMetrics
  };
}
