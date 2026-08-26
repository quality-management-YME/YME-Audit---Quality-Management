import type { SMARTObjective, AuditPeriod, DepartmentName } from '../types.ts';

export interface AuditTimelineResult {
  q1Achieved: number;
  q1Status: number;
  q1Percentage: number;

  q2Achieved: number;
  q2Status: number;
  q2Percentage: number;

  q3Achieved: number;
  q3Status: number;
  q3Percentage: number;

  finalAchieved: number;
  finalStatus: number;
  finalPercentage: number;

  globalProgressPct: number;
  reconciliationNotes: string[];
  explanation: string;
}

/**
 * Normalizes any number or string state to a clean decimal.
 * Allows > 1.0 (e.g. 1.25 = 125%) for Activity + Annual when applicable.
 */
export function normalizeStateToDecimal(val: any, meta: number = 1, isActivityAnnual: boolean = false): number {
  if (val === undefined || val === null || val === '') return 0;
  if (typeof val === 'number') {
    if (val < 0) return 0;
    if (val > 1 && val <= 100) {
      return Number((val / 100).toFixed(4));
    }
    if (val > 100) {
      return isActivityAnnual ? Number((val / 100).toFixed(4)) : 1.0;
    }
    return Number(val.toFixed(4));
  }
  const str = String(val).trim().replace(',', '.').replace('%', '');
  if (
    str === '' ||
    str === '0' ||
    str === '-' ||
    str.toLowerCase() === 'n/a' ||
    str.toLowerCase() === 'em execução' ||
    str.toLowerCase() === 'pendente'
  ) {
    return 0;
  }
  const num = parseFloat(str);
  if (isNaN(num) || num <= 0) return 0;
  if (num > 1 && num <= 100) {
    return Number((num / 100).toFixed(4));
  }
  if (num > 100) {
    return isActivityAnnual ? Number((num / 100).toFixed(4)) : 1.0;
  }
  return Number(num.toFixed(4));
}

/**
 * Formats a decimal number into standard clean representation (e.g. 0.25, 0.333, 0.5, 0.75, 1, 1.25).
 * Preserves values > 1.0 for Activity + Annual when applicable.
 */
export function formatStateDisplay(val: number, isActivityAnnual: boolean = false): number {
  if (val <= 0) return 0;
  if (val >= 1 && !isActivityAnnual) return 1;
  return Number(val.toFixed(3).replace(/0$/, '')); // preserves up to 3 decimal places (e.g. 0.333, 0.667, 1.25)
}

/**
 * Expected target for a specific quadrimestre based strictly on periodicity
 */
export function getPeriodExpectedTargetByPeriodicity(
  periodicidade: string,
  totalMeta: number,
  period: AuditPeriod
): number {
  const meta = totalMeta > 0 ? totalMeta : 1;
  const normPer = (periodicidade || 'Anual').trim().toLowerCase();

  if (normPer.includes('mensal')) {
    // 12 months distributed into 4 audit periods: 3 months per audit period
    return 3 * meta;
  }

  if (normPer.includes('quadrimestral') || normPer.includes('trimestral')) {
    // 1 milestone expected per quadrimestre
    return meta;
  }

  if (normPer.includes('semestral')) {
    // 1 milestone per semester
    return meta;
  }

  // Anual: Meta total
  return meta;
}

/**
 * Evaluates the full chronological timeline for an objective:
 * Meta + Periodicidade + Tipo + A1 + A2 + A3 + AF -> S1 + S2 + S3 + SF + Global Progress
 * 
 * Central Source of Truth across Editor, Auditor, Auditado, Consolidated Table, Dashboards and Restores.
 */
export function evaluateObjectiveTimeline(
  obj: Partial<SMARTObjective> & {
    resultadoChave: number;
    periodicidade: string;
    tipoAtividade: string;
  },
  inputs?: {
    rawA1?: number;
    rawS1?: any;
    rawA2?: number;
    rawS2?: any;
    rawA3?: number;
    rawS3?: any;
    rawAF?: number;
    rawSF?: any;
  }
): AuditTimelineResult {
  const meta = obj.resultadoChave > 0 ? obj.resultadoChave : 1;
  const periodicidade = (obj.periodicidade || 'Anual').trim();
  const normPer = periodicidade.toLowerCase();
  const isAnual = normPer.includes('anual') || (!normPer.includes('quadrimestral') && !normPer.includes('mensal') && !normPer.includes('semestral'));
  
  // Determine effective activity classification:
  // Pre-selection in submissions takes precedence over raw Excel column 12
  const hasSubActivity = Object.values(obj.submissions || {}).some(
    (s) => s?.submissionType === 'Atividade Simples'
  );
  const hasSubDoc = Object.values(obj.submissions || {}).some(
    (s) => s?.submissionType === 'Documento Elegível'
  );

  let isActivity = false;
  if (hasSubActivity) {
    isActivity = true;
  } else if (hasSubDoc) {
    isActivity = false;
  } else {
    isActivity = (obj.tipoAtividade || '').trim().toLowerCase().includes('atividade');
  }

  const isDoc = !isActivity;
  const isActivityAnnual = isActivity && isAnual;

  const reconciliationNotes: string[] = [];

  // Parse raw inputs or extract from objective
  let a1 = inputs?.rawA1 !== undefined ? Number(inputs.rawA1) : (obj.q1Achieved ?? 0);
  let s1 = inputs?.rawS1 !== undefined ? normalizeStateToDecimal(inputs.rawS1, meta, isActivityAnnual) : normalizeStateToDecimal(obj.q1Status ?? obj.q1Percentage, meta, isActivityAnnual);

  let a2 = inputs?.rawA2 !== undefined ? Number(inputs.rawA2) : (obj.q2Achieved ?? 0);
  let s2 = inputs?.rawS2 !== undefined ? normalizeStateToDecimal(inputs.rawS2, meta, isActivityAnnual) : normalizeStateToDecimal(obj.q2Status ?? obj.q2Percentage, meta, isActivityAnnual);

  let a3 = inputs?.rawA3 !== undefined ? Number(inputs.rawA3) : (obj.q3Achieved ?? 0);
  let s3 = inputs?.rawS3 !== undefined ? normalizeStateToDecimal(inputs.rawS3, meta, isActivityAnnual) : normalizeStateToDecimal(obj.q3Status ?? obj.q3Percentage, meta, isActivityAnnual);

  let aF = inputs?.rawAF !== undefined ? Number(inputs.rawAF) : (obj.finalAchieved ?? 0);
  let sF = inputs?.rawSF !== undefined ? normalizeStateToDecimal(inputs.rawSF, meta, isActivityAnnual) : normalizeStateToDecimal(obj.finalStatus ?? obj.finalPercentage, meta, isActivityAnnual);

  // Check active submissions for evaluated document quality scores or activity increments
  const q1Sub = obj.submissions?.['Q1'];
  if (q1Sub) {
    if (q1Sub.submissionType === 'Documento Elegível' && q1Sub.finalDocumentScore !== undefined) {
      const score = Number((q1Sub.finalDocumentScore / 100).toFixed(4));
      s1 = score;
      if (meta === 1) a1 = score;
    } else if (q1Sub.incrementAchieved !== undefined && q1Sub.incrementAchieved > 0) {
      a1 = q1Sub.incrementAchieved;
    }
  }

  const q2Sub = obj.submissions?.['Q2'];
  if (q2Sub) {
    if (q2Sub.submissionType === 'Documento Elegível' && q2Sub.finalDocumentScore !== undefined) {
      const score = Number((q2Sub.finalDocumentScore / 100).toFixed(4));
      s2 = score;
      if (meta === 1) a2 = score;
    } else if (q2Sub.incrementAchieved !== undefined && q2Sub.incrementAchieved > 0) {
      a2 = q2Sub.incrementAchieved;
    }
  }

  const q3Sub = obj.submissions?.['Q3'];
  if (q3Sub) {
    if (q3Sub.submissionType === 'Documento Elegível' && q3Sub.finalDocumentScore !== undefined) {
      const score = Number((q3Sub.finalDocumentScore / 100).toFixed(4));
      s3 = score;
      if (meta === 1) a3 = score;
    } else if (q3Sub.incrementAchieved !== undefined && q3Sub.incrementAchieved > 0) {
      a3 = q3Sub.incrementAchieved;
    }
  }

  const qFSub = obj.submissions?.['Final'];
  if (qFSub) {
    if (qFSub.submissionType === 'Documento Elegível' && qFSub.finalDocumentScore !== undefined) {
      const score = Number((qFSub.finalDocumentScore / 100).toFixed(4));
      sF = score;
      if (meta === 1) aF = score;
    } else if (qFSub.incrementAchieved !== undefined && qFSub.incrementAchieved > 0) {
      aF = qFSub.incrementAchieved;
    }
  }

  // =========================================================================
  // MODEL 1: PERIODICIDADE ANUAL
  // =========================================================================
  if (isAnual) {

    // -----------------------------------------------------------------------
    // 1.A: ATIVIDADE ANUAL (Lógica Especial de Incremento + Permite > 100%)
    // -----------------------------------------------------------------------
    if (isActivityAnnual) {
      // Q1:
      let calcA1 = a1;
      let calcS1 = s1;
      if (calcA1 > 0) {
        calcS1 = calcA1 / meta;
      } else if (calcS1 > 0 && calcA1 === 0) {
        calcA1 = calcS1 * meta;
      }
      calcS1 = formatStateDisplay(calcS1, true);

      // Q2: Incremento somado ao estado acumulado anterior
      let calcA2 = a2;
      let calcS2 = calcS1;
      if (calcA2 > 0) {
        calcS2 = calcS1 + (calcA2 / meta);
      } else if (inputs?.rawS2 !== undefined && s2 > calcS1) {
        calcS2 = s2;
        calcA2 = (calcS2 - calcS1) * meta;
      }
      calcS2 = formatStateDisplay(calcS2, true);

      // Q3: Incremento somado ao estado acumulado anterior
      let calcA3 = a3;
      let calcS3 = calcS2;
      if (calcA3 > 0) {
        calcS3 = calcS2 + (calcA3 / meta);
      } else if (inputs?.rawS3 !== undefined && s3 > calcS2) {
        calcS3 = s3;
        calcA3 = (calcS3 - calcS2) * meta;
      }
      calcS3 = formatStateDisplay(calcS3, true);

      // Final: Incremento somado ao estado acumulado anterior
      let calcAF = aF;
      let calcSF = calcS3;
      if (calcAF > 0) {
        calcSF = calcS3 + (calcAF / meta);
      } else if (inputs?.rawSF !== undefined && sF > calcS3) {
        calcSF = sF;
        calcAF = (calcSF - calcS3) * meta;
      }
      calcSF = formatStateDisplay(calcSF, true);

      const globalPct = Math.round(calcSF * 100);

      return {
        q1Achieved: calcA1,
        q1Status: calcS1,
        q1Percentage: Math.round(calcS1 * 100),

        q2Achieved: calcA2,
        q2Status: calcS2,
        q2Percentage: Math.round(calcS2 * 100),

        q3Achieved: calcA3,
        q3Status: calcS3,
        q3Percentage: Math.round(calcS3 * 100),

        finalAchieved: calcAF,
        finalStatus: calcSF,
        finalPercentage: globalPct,

        globalProgressPct: globalPct,
        reconciliationNotes,
        explanation: `Atividade Anual (Meta=${meta}): Q1=${calcA1} (${Math.round(calcS1*100)}%), Q2=${calcA2} (+${Math.round((calcA2/meta)*100)}% -> ${Math.round(calcS2*100)}%), Q3=${calcA3} (+${Math.round((calcA3/meta)*100)}% -> ${Math.round(calcS3*100)}%), Final=${calcAF} (${globalPct}%).`
      };
    }

    // -----------------------------------------------------------------------
    // 1.B: DOCUMENTO ANUAL (Regra de Não-Regressão MAX() + Teto Rigoroso 100%)
    // -----------------------------------------------------------------------
    // Q1:
    let calcA1 = a1;
    let calcS1 = s1;
    if (q1Sub?.finalDocumentScore !== undefined) {
      calcS1 = Number((q1Sub.finalDocumentScore / 100).toFixed(4));
      if (meta === 1) calcA1 = calcS1;
    } else if (calcA1 > 0) {
      calcS1 = meta === 1 && calcA1 <= 1 ? calcA1 : calcA1 / meta;
    } else if (calcS1 > 0 && calcA1 === 0) {
      calcA1 = meta === 1 ? calcS1 : Math.round(calcS1 * meta);
    }
    calcS1 = Math.min(1.0, formatStateDisplay(calcS1, false));

    // Q2: Documento não pode descer (MAX com estado anterior ou acumulação de melhorias)
    let calcA2 = a2;
    let rawScore2 = calcS1;
    let hasQ2Audited = Boolean(q2Sub?.finalDocumentScore !== undefined || calcA2 > 0 || (inputs?.rawS2 !== undefined && s2 > 0));

    if (q2Sub?.finalDocumentScore !== undefined) {
      rawScore2 = Number((q2Sub.finalDocumentScore / 100).toFixed(4));
      if (meta === 1) calcA2 = rawScore2;
    } else if (calcA2 > 0) {
      if (meta > 1) {
        // Multi-unit document (cumulative unit count)
        rawScore2 = (calcA1 + calcA2) / meta;
      } else {
        rawScore2 = calcA2 < 1 ? calcS1 + calcA2 : (calcA2 <= 100 ? calcA2 / 100 : 1.0);
      }
    }
    if (inputs?.rawS2 !== undefined && s2 > 0) {
      rawScore2 = Math.max(rawScore2, s2);
    } else if (s2 > 0) {
      rawScore2 = Math.max(rawScore2, s2);
    }

    let calcS2 = calcS1;
    if (hasQ2Audited) {
      calcS2 = Math.min(1.0, formatStateDisplay(Math.max(calcS1, rawScore2), false));
    }

    // Q3: Documento não pode descer (MAX com estado anterior ou acumulação de melhorias)
    let calcA3 = a3;
    let rawScore3 = calcS2;
    let hasQ3Audited = Boolean(q3Sub?.finalDocumentScore !== undefined || calcA3 > 0 || (inputs?.rawS3 !== undefined && s3 > 0));

    if (q3Sub?.finalDocumentScore !== undefined) {
      rawScore3 = Number((q3Sub.finalDocumentScore / 100).toFixed(4));
      if (meta === 1) calcA3 = rawScore3;
    } else if (calcA3 > 0) {
      if (meta > 1) {
        rawScore3 = (calcA1 + calcA2 + calcA3) / meta;
      } else {
        rawScore3 = calcA3 < 1 ? calcS2 + calcA3 : (calcA3 <= 100 ? calcA3 / 100 : 1.0);
      }
    }
    if (inputs?.rawS3 !== undefined && s3 > 0) {
      rawScore3 = Math.max(rawScore3, s3);
    } else if (s3 > 0) {
      rawScore3 = Math.max(rawScore3, s3);
    }

    let calcS3 = calcS2;
    if (hasQ3Audited) {
      calcS3 = Math.min(1.0, formatStateDisplay(Math.max(calcS2, rawScore3), false));
    }

    // Final: Documento não pode descer (MAX com estado anterior ou acumulação de melhorias)
    let calcAF = aF;
    let rawScoreF = calcS3;
    let hasFAudited = Boolean(qFSub?.finalDocumentScore !== undefined || calcAF > 0 || (inputs?.rawSF !== undefined && sF > 0));

    if (qFSub?.finalDocumentScore !== undefined) {
      rawScoreF = Number((qFSub.finalDocumentScore / 100).toFixed(4));
      if (meta === 1) calcAF = rawScoreF;
    } else if (calcAF > 0) {
      if (meta > 1) {
        rawScoreF = (calcA1 + calcA2 + calcA3 + calcAF) / meta;
      } else {
        rawScoreF = calcAF < 1 ? calcS3 + calcAF : (calcAF <= 100 ? calcAF / 100 : 1.0);
      }
    }
    if (inputs?.rawSF !== undefined && sF > 0) {
      rawScoreF = Math.max(rawScoreF, sF);
    } else if (sF > 0) {
      rawScoreF = Math.max(rawScoreF, sF);
    }

    let calcSF = calcS3;
    if (hasFAudited) {
      calcSF = Math.min(1.0, formatStateDisplay(Math.max(calcS3, rawScoreF), false));
    }

    const globalPct = Math.round(calcSF * 100);

    return {
      q1Achieved: calcA1,
      q1Status: calcS1,
      q1Percentage: Math.round(calcS1 * 100),

      q2Achieved: calcA2,
      q2Status: calcS2,
      q2Percentage: Math.round(calcS2 * 100),

      q3Achieved: calcA3,
      q3Status: calcS3,
      q3Percentage: Math.round(calcS3 * 100),

      finalAchieved: calcAF,
      finalStatus: calcSF,
      finalPercentage: globalPct,

      globalProgressPct: globalPct,
      reconciliationNotes,
      explanation: `Documento Anual (Meta=${meta}): Q1=${calcA1} (${Math.round(calcS1*100)}%), Q2=${calcA2} (${Math.round(calcS2*100)}%), Q3=${calcA3} (${Math.round(calcS3*100)}%), Final=${calcAF} (${globalPct}%).`
    };
  }

  // =========================================================================
  // MODEL 2: PERIODICIDADE QUADRIMESTRAL (3 quadrimestres independentes no ano)
  // =========================================================================
  if (normPer.includes('quadrimestral') || normPer.includes('trimestral')) {
    // Each quadrimestre is independent against target meta
    const calcA1 = a1;
    const calcS1 = Math.min(1.0, calcA1 / meta);

    const calcA2 = a2;
    const calcS2 = Math.min(1.0, calcA2 / meta);

    const calcA3 = a3;
    const calcS3 = Math.min(1.0, calcA3 / meta);

    const calcAF = aF;

    // Cumulative YTD progress up to each period:
    const q1CumPct = Math.round((Math.min(meta, calcA1) / (3 * meta)) * 100);
    const q2CumPct = Math.round(((Math.min(meta, calcA1) + Math.min(meta, calcA2)) / (3 * meta)) * 100);
    const q3CumPct = Math.round(((Math.min(meta, calcA1) + Math.min(meta, calcA2) + Math.min(meta, calcA3)) / (3 * meta)) * 100);

    // Coluna 21: Proporção de quadrimestres cumpridos no ano (Total esperado = 3 * meta)
    const completedUnitsYTD = Math.min(meta, calcA1) + Math.min(meta, calcA2) + Math.min(meta, calcA3) + Math.min(meta, calcAF);
    const globalFraction = Math.min(1.0, completedUnitsYTD / (3 * meta));
    const globalPct = Math.round(globalFraction * 100);

    return {
      q1Achieved: calcA1,
      q1Status: formatStateDisplay(calcS1),
      q1Percentage: q1CumPct > 0 ? q1CumPct : Math.round(calcS1 * 100),

      q2Achieved: calcA2,
      q2Status: formatStateDisplay(calcS2),
      q2Percentage: q2CumPct > 0 ? q2CumPct : Math.round(calcS2 * 100),

      q3Achieved: calcA3,
      q3Status: formatStateDisplay(calcS3),
      q3Percentage: q3CumPct > 0 ? q3CumPct : Math.round(calcS3 * 100),

      finalAchieved: calcAF,
      finalStatus: formatStateDisplay(globalFraction), // Coluna 21: Resultado Global do Objetivo (ex: 33.3%, 66.7%, 100%)
      finalPercentage: globalPct,

      globalProgressPct: globalPct,
      reconciliationNotes,
      explanation: `Objetivo Quadrimestral (Meta=${meta}/quadrimestre, 3 quadrimestres no ano): Q1=${calcA1}/${meta} (YTD ${q1CumPct}%), Q2=${calcA2}/${meta} (YTD ${q2CumPct}%), Q3=${calcA3}/${meta} (YTD ${q3CumPct}%) -> Resultado Global (Col 21) = ${completedUnitsYTD}/${3*meta} (${globalPct}%).`
    };
  }

  // =========================================================================
  // MODEL 3: PERIODICIDADE SEMESTRAL (2 semestres independentes no ano)
  // =========================================================================
  if (normPer.includes('semestral')) {
    // S1 é avaliado no Q1/Q2; S2 é avaliado no Q3/Final
    const calcA1 = a1;
    const calcS1 = Math.min(1.0, calcA1 / meta);

    const calcA2 = a2;
    const calcS2 = Math.min(1.0, calcA2 / meta);

    const calcA3 = a3;
    const calcS3 = Math.min(1.0, calcA3 / meta);

    const calcAF = aF;

    const totalExpectedAnnual = 2 * meta;
    const q1CumPct = Math.round((Math.min(meta, calcA1) / totalExpectedAnnual) * 100);
    const q2CumPct = Math.round(((Math.min(meta, calcA1) + Math.min(meta, calcA2)) / totalExpectedAnnual) * 100);
    const q3CumPct = Math.round(((Math.min(meta, calcA1) + Math.min(meta, calcA2) + Math.min(meta, calcA3)) / totalExpectedAnnual) * 100);

    // Total anual esperado = 2 semestres * meta
    const completedUnitsYTD = Math.min(meta, calcA1) + Math.min(meta, calcA2) + Math.min(meta, calcA3) + Math.min(meta, calcAF);
    const globalFraction = Math.min(1.0, completedUnitsYTD / totalExpectedAnnual);
    const globalPct = Math.round(globalFraction * 100);

    return {
      q1Achieved: calcA1,
      q1Status: formatStateDisplay(calcS1),
      q1Percentage: q1CumPct > 0 ? q1CumPct : Math.round(calcS1 * 100),

      q2Achieved: calcA2,
      q2Status: formatStateDisplay(calcS2),
      q2Percentage: q2CumPct > 0 ? q2CumPct : Math.round(calcS2 * 100),

      q3Achieved: calcA3,
      q3Status: formatStateDisplay(calcS3),
      q3Percentage: q3CumPct > 0 ? q3CumPct : Math.round(calcS3 * 100),

      finalAchieved: calcAF,
      finalStatus: formatStateDisplay(globalFraction), // Coluna 21: Resultado Global do Objetivo (ex: 50%, 75%, 100%)
      finalPercentage: globalPct,

      globalProgressPct: globalPct,
      reconciliationNotes,
      explanation: `Objetivo Semestral (Meta=${meta}/semestre, Total Anual=${totalExpectedAnnual}): Q1=${calcA1}/${meta} (YTD ${q1CumPct}%), Q2=${calcA2}/${meta} (YTD ${q2CumPct}%), Q3=${calcA3}/${meta} (YTD ${q3CumPct}%) -> Resultado Global (Col 21) = ${completedUnitsYTD}/${totalExpectedAnnual} (${globalPct}%).`
    };
  }

  // =========================================================================
  // MODEL 4: PERIODICIDADE MENSAL (12 Meses / 4 Auditorias de 3 meses)
  // =========================================================================
  if (normPer.includes('mensal')) {
    const expectedMonthsPerAudit = 3 * meta;
    const totalExpectedMonthsAnnual = 12 * meta;

    // Q1: Meses 1 a 3
    const monthsQ1 = Math.max(0, a1);
    const calcS1 = Math.min(1.0, monthsQ1 / expectedMonthsPerAudit);

    // Q2: Meses 4 a 6
    const monthsQ2 = Math.max(0, a2);
    const calcS2 = Math.min(1.0, monthsQ2 / expectedMonthsPerAudit);

    // Q3: Meses 7 a 9
    const monthsQ3 = Math.max(0, a3);
    const calcS3 = Math.min(1.0, monthsQ3 / expectedMonthsPerAudit);

    // Final: Meses 10 a 12
    const monthsFinal = Math.max(0, aF);

    // Resultado Global (Coluna 21): Total de meses cumpridos no ano / (12 * meta)
    const totalMonthsYTD = monthsQ1 + monthsQ2 + monthsQ3 + monthsFinal;
    const globalFraction = Math.min(1.0, totalMonthsYTD / totalExpectedMonthsAnnual);
    const globalPct = Math.round(globalFraction * 100);

    return {
      q1Achieved: monthsQ1,
      q1Status: formatStateDisplay(calcS1),
      q1Percentage: Math.round(calcS1 * 100),

      q2Achieved: monthsQ2,
      q2Status: formatStateDisplay(calcS2),
      q2Percentage: Math.round(calcS2 * 100),

      q3Achieved: monthsQ3,
      q3Status: formatStateDisplay(calcS3),
      q3Percentage: Math.round(calcS3 * 100),

      finalAchieved: monthsFinal,
      finalStatus: formatStateDisplay(globalFraction), // Coluna 21: Resultado Global do Objetivo (ex: 25%, 50%, 58.3%, 100%)
      finalPercentage: globalPct,

      globalProgressPct: globalPct,
      reconciliationNotes,
      explanation: `Objetivo Mensal (12 meses / 4 auditorias de 3 meses): Q1=${monthsQ1}/3 (${Math.round(calcS1*100)}%), Q2=${monthsQ2}/3 (${Math.round(calcS2*100)}%), Q3=${monthsQ3}/3 (${Math.round(calcS3*100)}%) -> Resultado Global (Col 21) = ${totalMonthsYTD}/${totalExpectedMonthsAnnual} (${globalPct}%).`
    };
  }

  // Fallback seguro
  return {
    q1Achieved: a1,
    q1Status: formatStateDisplay(s1),
    q1Percentage: Math.round(s1 * 100),
    q2Achieved: a2,
    q2Status: formatStateDisplay(s2),
    q2Percentage: Math.round(s2 * 100),
    q3Achieved: a3,
    q3Status: formatStateDisplay(s3),
    q3Percentage: Math.round(s3 * 100),
    finalAchieved: aF,
    finalStatus: formatStateDisplay(sF),
    finalPercentage: Math.round(sF * 100),
    globalProgressPct: Math.round(sF * 100),
    reconciliationNotes,
    explanation: 'Objetivo Padrão'
  };
}
