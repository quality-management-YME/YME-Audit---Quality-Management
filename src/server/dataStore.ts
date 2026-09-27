import fs from 'fs';
import path from 'path';
import type { SMARTObjective, QuadrimestreControl, AuditPeriod, DepartmentName, FormattingEvaluation, ContentEvaluation, SubmissionType, DepartmentAuditStatus } from '../types.ts';
import { initialObjectives, INITIAL_QUADRIMESTRES } from '../data/initialData.ts';
import { evaluateObjectiveTimeline } from '../utils/auditEvaluationEngine.ts';
import { isDatabaseConfigured, loadStateFromDb, saveStateToDb } from './db.ts';

const DATA_FILE = path.join(process.cwd(), 'data_store_persistence.json');

let inMemoryObjectives: SMARTObjective[] = [];
let inMemoryQuadrimestres: QuadrimestreControl[] = [];
let inMemoryConcludedAudits: Record<string, DepartmentAuditStatus> = {};
let inMemoryInterdepartmentalImpacts: Record<string, number> = {};
let currentDbVersion = 1;

/**
 * Normalizes an objective by re-evaluating timeline and ensuring finalAchieved is strictly 0 if not audited
 */
function normalizeObjective(obj: SMARTObjective): SMARTObjective {
  const hasFinalSub = Boolean(
    obj.submissions?.['Final']?.finalDocumentScore !== undefined ||
    obj.submissions?.['Final']?.incrementAchieved !== undefined
  );

  const finalAchieved = hasFinalSub ? (obj.finalAchieved ?? 0) : 0;

  const timeline = evaluateObjectiveTimeline({
    ...obj,
    finalAchieved
  });

  return {
    ...obj,
    q1Achieved: timeline.q1Achieved,
    q1Percentage: timeline.q1Percentage,
    q1Status: timeline.q1Status,
    q2Achieved: timeline.q2Achieved,
    q2Percentage: timeline.q2Percentage,
    q2Status: timeline.q2Status,
    q3Achieved: timeline.q3Achieved,
    q3Percentage: timeline.q3Percentage,
    q3Status: timeline.q3Status,
    finalAchieved: timeline.finalAchieved,
    finalPercentage: timeline.finalPercentage,
    finalStatus: timeline.finalStatus,
    status:
      timeline.globalProgressPct >= 100
        ? 'Atingido'
        : timeline.globalProgressPct >= 70
        ? 'Reta Final'
        : timeline.globalProgressPct > 0
        ? 'Em Execução'
        : 'Por Começar'
  };
}

/**
 * Helper to ensure strictly unique IDs across all objectives
 */
export function ensureUniqueObjectiveIds(objs: SMARTObjective[]): SMARTObjective[] {
  const seenIds = new Set<string>();
  return objs.map((obj, idx) => {
    let canonicalId = obj.id;
    let code = obj.objetivoCode || obj.id;

    // Fix known Excel duplication typos deterministically
    const titleLower = (obj.title || '').toLowerCase();
    if (obj.primaryDepartment === 'Quality Management' && titleLower.includes('excel de orçamentação')) {
      canonicalId = 'A.2.1.1.3.';
      code = 'A.2.1.1.3.';
    } else if (obj.primaryDepartment === 'Executive Board' && titleLower.includes('parecer do conselho fiscal')) {
      canonicalId = 'EB.A.2.1.1.3.';
      code = 'A.2.1.1.3.';
    } else if (obj.primaryDepartment === 'Legal & Finance' && titleLower.includes('faturas emitidas')) {
      canonicalId = 'A.2.1.2.2.';
      code = 'A.2.1.2.2.';
    } else if (obj.primaryDepartment === 'Legal & Finance' && titleLower.includes('emissão de faturas')) {
      canonicalId = 'A.2.1.2.4.';
      code = 'A.2.1.2.4.';
    } else if (obj.primaryDepartment === 'RSC' && titleLower.includes('participação dos membros da yme no greenopoly')) {
      canonicalId = 'C.1.1.2.10.';
      code = 'C.1.1.2.10.';
    } else if (obj.primaryDepartment === 'RSC' && titleLower.includes('atribuição de prémio ao vencedor do greenopoly')) {
      canonicalId = 'C.1.1.2.11.';
      code = 'C.1.1.2.11.';
    }

    if (seenIds.has(canonicalId)) {
      canonicalId = `${obj.primaryDepartment?.slice(0, 2) || 'OB'}.${obj.areaRespCode || 'OBJ.'}${idx + 1}.`;
    }

    seenIds.add(canonicalId);
    return { ...obj, id: canonicalId, objetivoCode: code };
  });
}

/**
 * Asynchronously synchronizes in-memory state with PostgreSQL database if configured
 */
export async function syncDataStoreWithDb(): Promise<void> {
  if (!isDatabaseConfigured()) return;

  try {
    const remote = await loadStateFromDb('main_store');
    if (remote && remote.data && Array.isArray(remote.data.objectives)) {
      inMemoryObjectives = ensureUniqueObjectiveIds(remote.data.objectives).map(normalizeObjective);
      inMemoryQuadrimestres = remote.data.quadrimestres || INITIAL_QUADRIMESTRES;
      inMemoryConcludedAudits = remote.data.concludedAudits || {};
      inMemoryInterdepartmentalImpacts = remote.data.interdepartmentalImpacts || {};
      currentDbVersion = remote.version;
      return;
    }

    // If remote DB is empty, seed from current in-memory / local JSON data
    await persistToDiskAsync();
  } catch (err) {
    console.error('[DataStore] Error syncing with database:', err);
  }
}

/**
 * Initialize data from persistence file or fallback to initialData
 */
export function initDataStore() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.objectives)) {
        inMemoryObjectives = ensureUniqueObjectiveIds(parsed.objectives).map(normalizeObjective);
        inMemoryQuadrimestres = parsed.quadrimestres || INITIAL_QUADRIMESTRES;
        inMemoryConcludedAudits = parsed.concludedAudits || {};
        inMemoryInterdepartmentalImpacts = parsed.interdepartmentalImpacts || {};
        console.log(`[DataStore] Loaded & normalized ${inMemoryObjectives.length} objectives from ${DATA_FILE}`);
        return;
      }
    }
  } catch (err) {
    console.error('[DataStore] Error loading data store, initializing fresh:', err);
  }

  // Initialize with initial data
  inMemoryObjectives = ensureUniqueObjectiveIds(JSON.parse(JSON.stringify(initialObjectives))).map(normalizeObjective);
  inMemoryQuadrimestres = JSON.parse(JSON.stringify(INITIAL_QUADRIMESTRES));
  inMemoryConcludedAudits = {};
  inMemoryInterdepartmentalImpacts = {};
}

/**
 * Persist current state asynchronously to PostgreSQL and disk
 */
export async function persistToDiskAsync(): Promise<void> {
  const payload = {
    updatedAt: new Date().toISOString(),
    quadrimestres: inMemoryQuadrimestres,
    concludedAudits: inMemoryConcludedAudits,
    interdepartmentalImpacts: inMemoryInterdepartmentalImpacts,
    objectives: inMemoryObjectives
  };

  // 1. If database configured, persist to PostgreSQL
  if (isDatabaseConfigured()) {
    try {
      const saveRes = await saveStateToDb('main_store', payload, currentDbVersion);
      if (saveRes.success) {
        currentDbVersion = saveRes.newVersion;
      }
    } catch (err) {
      console.error('[DataStore] Error persisting to PostgreSQL:', err);
    }
  }

  // 2. Persist to local disk if accessible
  try {
    if (!process.env.VERCEL) {
      fs.writeFileSync(DATA_FILE, JSON.stringify(payload, null, 2), 'utf-8');
    }
  } catch {}
}

/**
 * Persist current state to disk synchronously (and triggers async DB sync)
 */
export function persistToDisk() {
  const payload = {
    updatedAt: new Date().toISOString(),
    quadrimestres: inMemoryQuadrimestres,
    concludedAudits: inMemoryConcludedAudits,
    interdepartmentalImpacts: inMemoryInterdepartmentalImpacts,
    objectives: inMemoryObjectives
  };

  // Local disk sync
  try {
    if (!process.env.VERCEL) {
      fs.writeFileSync(DATA_FILE, JSON.stringify(payload, null, 2), 'utf-8');
    }
  } catch (err) {
    // Read-only filesystem in serverless is expected; DB handles persistence
  }

  // Trigger async DB sync if configured
  if (isDatabaseConfigured()) {
    persistToDiskAsync().catch(() => {});
  }
}

/**
 * Get objectives list (strictly filtered by primary department)
 */
export function getObjectives(department?: DepartmentName): SMARTObjective[] {
  if (inMemoryObjectives.length === 0) {
    initDataStore();
  }
  if (department) {
    return inMemoryObjectives.filter(
      (o) => o.primaryDepartment === department
    );
  }
  return inMemoryObjectives;
}

/**
 * Get quadrimestre controls
 */
export function getQuadrimestres(): QuadrimestreControl[] {
  if (inMemoryQuadrimestres.length === 0) {
    initDataStore();
  }
  return inMemoryQuadrimestres;
}

/**
 * Update quadrimestre controls
 */
export function updateQuadrimestres(quads: QuadrimestreControl[]): QuadrimestreControl[] {
  inMemoryQuadrimestres = quads;
  persistToDisk();
  return inMemoryQuadrimestres;
}

/**
 * Check if submissions are locked for a specific period
 */
export function isPeriodSubmissionsLocked(period: AuditPeriod): boolean {
  if (inMemoryQuadrimestres.length === 0) {
    initDataStore();
  }
  const q = inMemoryQuadrimestres.find((item) => item.period === period);
  return Boolean(q?.locked || q?.submissionsLocked);
}

/**
 * Toggle or set submissions lock for a specific period
 */
export function setPeriodSubmissionsLock(period: AuditPeriod, locked: boolean): QuadrimestreControl[] {
  if (inMemoryQuadrimestres.length === 0) {
    initDataStore();
  }
  inMemoryQuadrimestres = inMemoryQuadrimestres.map((q) => {
    if (q.period === period) {
      return { ...q, submissionsLocked: locked };
    }
    return q;
  });
  persistToDisk();
  return inMemoryQuadrimestres;
}

/**
 * Save / Edit a single objective and re-evaluate timeline
 */
export function saveObjective(obj: SMARTObjective): SMARTObjective {
  const updated = normalizeObjective(obj);

  const idx = inMemoryObjectives.findIndex((o) => o.id === obj.id);
  if (idx >= 0) {
    inMemoryObjectives[idx] = updated;
  } else {
    inMemoryObjectives.push(updated);
  }

  persistToDisk();
  return updated;
}

/**
 * Import objectives with mode: 'replace' | 'merge'
 */
export function importObjectives(
  newObjs: SMARTObjective[],
  mode: 'replace' | 'merge'
): { total: number; added: number; updated: number } {
  if (mode === 'replace') {
    inMemoryObjectives = newObjs.map(normalizeObjective);
    persistToDisk();
    return { total: inMemoryObjectives.length, added: inMemoryObjectives.length, updated: 0 };
  }

  // Merge Mode: update existing matched by ID or composite key, append new
  let added = 0;
  let updated = 0;

  for (const item of newObjs) {
    const existingIdx = inMemoryObjectives.findIndex(
      (o) =>
        (item.id && o.id === item.id) ||
        (o.title && item.title && o.title.trim().toLowerCase() === item.title.trim().toLowerCase())
    );

    const normalizedItem = normalizeObjective(item);

    if (existingIdx >= 0) {
      const existing = inMemoryObjectives[existingIdx];
      inMemoryObjectives[existingIdx] = normalizeObjective({
        ...existing,
        ...normalizedItem,
        submissions: {
          ...existing.submissions,
          ...normalizedItem.submissions
        }
      });
      updated++;
    } else {
      inMemoryObjectives.push(normalizedItem);
      added++;
    }
  }

  persistToDisk();
  return { total: inMemoryObjectives.length, added, updated };
}

/**
 * Reset all data:
 * - mode 'reset_audits': clears columns 14-21 (audit progress & states) for all objectives, keeping objective structure intact.
 * - mode 'clear_all': completely empties the database to 0 objectives.
 */
export function resetAllData(mode: 'clear_all' | 'reset_audits' = 'reset_audits'): { success: boolean; count: number } {
  if (mode === 'clear_all') {
    inMemoryObjectives = [];
  } else {
    inMemoryObjectives = inMemoryObjectives.map((obj) => ({
      ...obj,
      q1Achieved: 0,
      q1Percentage: 0,
      q1Status: 0,
      q2Achieved: 0,
      q2Percentage: 0,
      q2Status: 0,
      q3Achieved: 0,
      q3Percentage: 0,
      q3Status: 0,
      finalAchieved: 0,
      finalPercentage: 0,
      finalStatus: 0,
      submissions: {},
      status: 'Por Começar'
    }));
  }
  inMemoryQuadrimestres = JSON.parse(JSON.stringify(INITIAL_QUADRIMESTRES));
  persistToDisk();
  return { success: true, count: inMemoryObjectives.length };
}

/**
 * Reset audit for a specific quadrimestre (optionally filtered by department or all)
 */
export function resetAuditData(
  department: DepartmentName | 'TODOS',
  period: AuditPeriod
): { success: boolean; affectedObjectives: number } {
  let count = 0;

  inMemoryObjectives = inMemoryObjectives.map((obj) => {
    if (department !== 'TODOS' && obj.primaryDepartment !== department) {
      return obj;
    }

    count++;
    const updatedSubmissions = { ...obj.submissions };
    delete updatedSubmissions[period];

    let q1Ach = obj.q1Achieved;
    let q1Pct = obj.q1Percentage;
    let q1St = obj.q1Status;

    let q2Ach = obj.q2Achieved;
    let q2Pct = obj.q2Percentage;
    let q2St = obj.q2Status;

    let q3Ach = obj.q3Achieved;
    let q3Pct = obj.q3Percentage;
    let q3St = obj.q3Status;

    let finalAch = obj.finalAchieved;
    let finalPct = obj.finalPercentage;
    let finalSt = obj.finalStatus;

    if (period === 'Q1') { q1Ach = 0; q1Pct = 0; q1St = 0; }
    if (period === 'Q2') { q2Ach = 0; q2Pct = 0; q2St = 0; }
    if (period === 'Q3') { q3Ach = 0; q3Pct = 0; q3St = 0; }
    if (period === 'Final') { finalAch = 0; finalPct = 0; finalSt = 0; }

    return normalizeObjective({
      ...obj,
      submissions: updatedSubmissions,
      q1Achieved: q1Ach,
      q1Percentage: q1Pct,
      q1Status: q1St,
      q2Achieved: q2Ach,
      q2Percentage: q2Pct,
      q2Status: q2St,
      q3Achieved: q3Ach,
      q3Percentage: q3Pct,
      q3Status: q3St,
      finalAchieved: finalAch,
      finalPercentage: finalPct,
      finalStatus: finalSt
    });
  });

  persistToDisk();
  return { success: true, affectedObjectives: count };
}

/**
 * Sanitizes evidence URL to prevent XSS via javascript: or data: URIs
 */
export function sanitizeEvidenceUrl(url?: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return '';
  }
  if (!lower.startsWith('http://') && !lower.startsWith('https://')) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

/**
 * Submit single evidence
 */
export function submitEvidence(
  objId: string,
  period: AuditPeriod,
  evidenceLink: string,
  notes: string,
  incrementAchieved: number,
  submittedBy: string,
  department?: string
): SMARTObjective | null {
  const obj = inMemoryObjectives.find(
    (o) => o.id === objId || (department && o.primaryDepartment === department && (o.id === objId || o.objetivoCode === objId))
  );
  if (!obj) return null;

  const sanitizedLink = sanitizeEvidenceUrl(evidenceLink);
  const currentSub = obj.submissions?.[period];
  const submission = {
    id: currentSub?.id || `SUB_${Date.now()}_${obj.id}`,
    objectiveId: obj.id,
    period,
    department: obj.primaryDepartment,
    evidenceLink: sanitizedLink,
    notes: notes || '',
    submittedAt: new Date().toISOString(),
    submittedBy,
    incrementAchieved: incrementAchieved ?? 1,
    submissionType: currentSub?.submissionType || (obj.tipoAtividade === 'Documento' ? 'Documento Elegível' as const : 'Atividade Simples' as const),
    formattingEvaluation: currentSub?.formattingEvaluation,
    contentEvaluation: currentSub?.contentEvaluation,
    isSampledForContent: currentSub?.isSampledForContent,
    finalDocumentScore: currentSub?.finalDocumentScore
  };

  obj.submissions = {
    ...obj.submissions,
    [period]: submission
  };

  const normalized = normalizeObjective(obj);
  const idx = inMemoryObjectives.findIndex((o) => o.id === obj.id);
  if (idx >= 0) inMemoryObjectives[idx] = normalized;

  persistToDisk();
  return normalized;
}

/**
 * Submit batch evidence in a single transaction
 */
export function submitBatchEvidence(
  submissionsList: Array<{
    objectiveId: string;
    period: AuditPeriod;
    evidenceLink: string;
    notes: string;
    department?: string;
    incrementAchieved?: number;
  }>,
  submittedBy: string
): SMARTObjective[] {
  for (const item of submissionsList) {
    const obj = inMemoryObjectives.find(
      (o) => o.id === item.objectiveId || (item.department && o.primaryDepartment === item.department && (o.id === item.objectiveId || o.objetivoCode === item.objectiveId))
    );
    if (!obj) continue;

    const sanitizedLink = sanitizeEvidenceUrl(item.evidenceLink);
    const currentSub = obj.submissions?.[item.period];
    const subRecord = {
      id: currentSub?.id || `SUB_${Date.now()}_${obj.id}`,
      objectiveId: obj.id,
      period: item.period,
      department: obj.primaryDepartment,
      evidenceLink: sanitizedLink,
      notes: item.notes || '',
      submittedAt: new Date().toISOString(),
      submittedBy,
      incrementAchieved: item.incrementAchieved ?? 1,
      submissionType: currentSub?.submissionType || (obj.tipoAtividade === 'Documento' ? 'Documento Elegível' as const : 'Atividade Simples' as const),
      formattingEvaluation: currentSub?.formattingEvaluation,
      contentEvaluation: currentSub?.contentEvaluation,
      isSampledForContent: currentSub?.isSampledForContent,
      finalDocumentScore: currentSub?.finalDocumentScore
    };

    obj.submissions = {
      ...obj.submissions,
      [item.period]: subRecord
    };
  }

  inMemoryObjectives = inMemoryObjectives.map(normalizeObjective);
  persistToDisk();
  return inMemoryObjectives;
}

/**
 * Delete submission
 */
export function deleteSubmission(objId: string, period: AuditPeriod): boolean {
  const obj = inMemoryObjectives.find((o) => o.id === objId);
  if (!obj || !obj.submissions) return false;

  delete obj.submissions[period];
  inMemoryObjectives = inMemoryObjectives.map(normalizeObjective);
  persistToDisk();
  return true;
}

/**
 * Evaluate document criteria and update objective scores
 */
export function evaluateAuditDocument(
  objId: string,
  period: AuditPeriod,
  formattingEval: FormattingEvaluation,
  contentEval?: ContentEvaluation,
  isSampled?: boolean,
  finalScore?: number,
  evaluator?: string
): SMARTObjective | null {
  const obj = inMemoryObjectives.find((o) => o.id === objId);
  if (!obj) return null;

  const currentSub = obj.submissions?.[period] || {
    id: `SUB_${Date.now()}_${objId}`,
    objectiveId: objId,
    period,
    department: obj.primaryDepartment,
    evidenceLink: '',
    submittedAt: new Date().toISOString(),
    submittedBy: 'Auditor QM'
  };

  const calculatedFinalScore = typeof finalScore === 'number' ? finalScore : (formattingEval?.score ?? 0);

  // Clear any conflicting activity increment so document quality score takes exclusive effect
  delete currentSub.incrementAchieved;

  const safeFormatting = formattingEval
    ? { ...formattingEval, isLocked: true }
    : { isLocked: true, score: calculatedFinalScore, subScores: {} as any };

  obj.tipoAtividade = 'Documento';
  obj.submissions = {
    ...obj.submissions,
    [period]: {
      ...currentSub,
      submissionType: 'Documento Elegível',
      formattingEvaluation: safeFormatting,
      contentEvaluation: contentEval ? { ...contentEval, isLocked: true } : undefined,
      isSampledForContent: isSampled,
      finalDocumentScore: calculatedFinalScore,
      status: calculatedFinalScore >= 70 ? 'Aprovado' : 'Não Conforme',
      isLocked: true
    }
  };

  // Convert percentage (e.g. 70%) to decimal note (0.7) for document
  const scoreDecimal = Math.round((calculatedFinalScore / 100) * 100) / 100;

  if (period === 'Q1') obj.q1Achieved = scoreDecimal;
  if (period === 'Q2') obj.q2Achieved = scoreDecimal;
  if (period === 'Q3') obj.q3Achieved = scoreDecimal;
  if (period === 'Final') obj.finalAchieved = scoreDecimal;

  const normalized = normalizeObjective(obj);
  Object.assign(obj, normalized);

  persistToDisk();
  return obj;
}

/**
 * Update activity metric (Step 2 of Auditor) and lock it
 */
export function updateActivityMetric(
  objId: string,
  period: AuditPeriod,
  increment: number,
  evaluator?: string
): SMARTObjective | null {
  const obj = inMemoryObjectives.find((o) => o.id === objId);
  if (!obj) return null;

  const currentSub = obj.submissions?.[period] || {
    id: `SUB_${Date.now()}_${objId}`,
    objectiveId: objId,
    period,
    department: obj.primaryDepartment,
    evidenceLink: '',
    submittedAt: new Date().toISOString(),
    submittedBy: evaluator || 'Auditor QM'
  };

  // Clear any conflicting document evaluation scores so activity metric takes exclusive effect
  delete currentSub.formattingEvaluation;
  delete currentSub.contentEvaluation;
  delete currentSub.finalDocumentScore;
  delete currentSub.isSampledForContent;

  obj.tipoAtividade = 'Atividade';
  obj.submissions = {
    ...obj.submissions,
    [period]: {
      ...currentSub,
      submissionType: 'Atividade Simples',
      incrementAchieved: increment,
      isLocked: true,
      status: increment > 0 ? 'Aprovado' : 'Pendente'
    }
  };

  if (period === 'Q1') obj.q1Achieved = increment;
  if (period === 'Q2') obj.q2Achieved = increment;
  if (period === 'Q3') obj.q3Achieved = increment;
  if (period === 'Final') obj.finalAchieved = increment;

  const normalized = normalizeObjective(obj);
  Object.assign(obj, normalized);

  persistToDisk();
  return obj;
}

/**
 * Change submission type (Step 1 Triagem) and immediately reset inapplicable evaluations
 */
export function updateSubmissionType(
  objId: string,
  period: AuditPeriod,
  submissionType: SubmissionType
): SMARTObjective | null {
  const obj = inMemoryObjectives.find((o) => o.id === objId);
  if (!obj) return null;

  const currentSub = obj.submissions?.[period] || {
    id: `SUB_${Date.now()}_${objId}`,
    objectiveId: objId,
    period,
    department: obj.primaryDepartment,
    evidenceLink: '',
    submittedAt: new Date().toISOString(),
    submittedBy: 'Auditor QM'
  };

  if (submissionType === 'Atividade Simples') {
    // Switched to Activity: wipe document evaluation data
    delete currentSub.formattingEvaluation;
    delete currentSub.contentEvaluation;
    delete currentSub.finalDocumentScore;
    delete currentSub.isSampledForContent;
    currentSub.submissionType = 'Atividade Simples';
    currentSub.isLocked = false;
    obj.tipoAtividade = 'Atividade';
    
    // Clear achieved score if it came from document evaluation
    if (period === 'Q1') obj.q1Achieved = currentSub.incrementAchieved ?? 0;
    if (period === 'Q2') obj.q2Achieved = currentSub.incrementAchieved ?? 0;
    if (period === 'Q3') obj.q3Achieved = currentSub.incrementAchieved ?? 0;
    if (period === 'Final') obj.finalAchieved = currentSub.incrementAchieved ?? 0;
  } else {
    // Switched to Eligible Document: wipe activity increment
    delete currentSub.incrementAchieved;
    currentSub.submissionType = 'Documento Elegível';
    currentSub.isLocked = false;
    obj.tipoAtividade = 'Documento';

    if (period === 'Q1') obj.q1Achieved = 0;
    if (period === 'Q2') obj.q2Achieved = 0;
    if (period === 'Q3') obj.q3Achieved = 0;
    if (period === 'Final') obj.finalAchieved = 0;
  }

  obj.submissions = {
    ...obj.submissions,
    [period]: currentSub
  };

  const normalized = normalizeObjective(obj);
  Object.assign(obj, normalized);

  persistToDisk();
  return obj;
}

/**
 * Unlock submission evaluation for re-editing (via pencil button)
 */
export function unlockSubmissionAudit(
  objId: string,
  period: AuditPeriod
): SMARTObjective | null {
  const obj = inMemoryObjectives.find((o) => o.id === objId);
  if (!obj || !obj.submissions?.[period]) return null;

  obj.submissions[period]!.isLocked = false;
  if (obj.submissions[period]!.formattingEvaluation) {
    obj.submissions[period]!.formattingEvaluation!.isLocked = false;
  }
  if (obj.submissions[period]!.contentEvaluation) {
    obj.submissions[period]!.contentEvaluation!.isLocked = false;
  }

  persistToDisk();
  return obj;
}

/**
 * Conclude audit for a department
 */
export function concludeDepartmentAudit(
  department: DepartmentName,
  period: AuditPeriod,
  concludedBy: string
): { success: boolean; department: string; period: string; status: DepartmentAuditStatus } {
  // Mark all submissions of this department and period as locked
  inMemoryObjectives.forEach((obj, i) => {
    if (obj.primaryDepartment === department) {
      if (obj.submissions?.[period]) {
        obj.submissions[period]!.isLocked = true;
        if (obj.submissions[period]!.formattingEvaluation) {
          obj.submissions[period]!.formattingEvaluation!.isLocked = true;
        }
        if (obj.submissions[period]!.contentEvaluation) {
          obj.submissions[period]!.contentEvaluation!.isLocked = true;
        }
      }
      inMemoryObjectives[i] = normalizeObjective(obj);
    }
  });

  const auditKey = `${department}_${period}`;
  const status: DepartmentAuditStatus = {
    department,
    period,
    isConcluded: true,
    concludedAt: new Date().toISOString(),
    concludedBy: concludedBy || 'Auditor QM'
  };

  inMemoryConcludedAudits[auditKey] = status;
  persistToDisk();
  return { success: true, department, period, status };
}

/**
 * Reopen concluded audit for re-editing (via pencil button)
 */
export function reopenDepartmentAudit(
  department: DepartmentName,
  period: AuditPeriod
): { success: boolean; department: string; period: string; status: DepartmentAuditStatus } {
  const auditKey = `${department}_${period}`;
  const status: DepartmentAuditStatus = {
    department,
    period,
    isConcluded: false
  };

  inMemoryConcludedAudits[auditKey] = status;
  persistToDisk();
  return { success: true, department, period, status };
}

/**
 * Get all concluded audits status map
 */
export function getAuditConclusions(): Record<string, DepartmentAuditStatus> {
  if (inMemoryObjectives.length === 0 && !fs.existsSync(DATA_FILE)) {
    initDataStore();
  }
  return inMemoryConcludedAudits;
}

/**
 * Get all saved interdepartmental impact scores (from Gamification)
 */
export function getInterdepartmentalImpacts(): Record<string, number> {
  if (inMemoryObjectives.length === 0 && !fs.existsSync(DATA_FILE)) {
    initDataStore();
  }
  return inMemoryInterdepartmentalImpacts;
}

/**
 * Get interdepartmental impact score for specific department and period
 */
export function getInterdepartmentalImpact(
  department: DepartmentName,
  period: AuditPeriod
): number | undefined {
  if (inMemoryObjectives.length === 0 && !fs.existsSync(DATA_FILE)) {
    initDataStore();
  }
  const key = `${department}_${period}`;
  return inMemoryInterdepartmentalImpacts[key];
}

/**
 * Set and persist interdepartmental impact score (0-100%) for department and period
 */
export function setInterdepartmentalImpact(
  department: DepartmentName,
  period: AuditPeriod,
  score: number
): { success: boolean; key: string; score: number } {
  if (inMemoryObjectives.length === 0 && !fs.existsSync(DATA_FILE)) {
    initDataStore();
  }
  const key = `${department}_${period}`;
  // Normalize score between 0 and 100
  const normalizedScore = Math.max(0, Math.min(100, Math.round(score <= 1 && score > 0 ? score * 100 : score)));
  inMemoryInterdepartmentalImpacts[key] = normalizedScore;
  persistToDisk();
  return { success: true, key, score: normalizedScore };
}

/**
 * Gets the complete database snapshot for backup export
 */
export function getFullDataStoreSnapshot() {
  if (inMemoryObjectives.length === 0) {
    initDataStore();
  }
  return {
    version: currentDbVersion,
    updatedAt: new Date().toISOString(),
    quadrimestres: inMemoryQuadrimestres,
    concludedAudits: inMemoryConcludedAudits,
    interdepartmentalImpacts: inMemoryInterdepartmentalImpacts,
    objectives: inMemoryObjectives
  };
}

/**
 * Restores the complete database state from a backup snapshot
 */
export async function restoreDataStoreSnapshot(snapshot: any): Promise<{ success: boolean; objectivesCount: number }> {
  if (!snapshot || !Array.isArray(snapshot.objectives)) {
    throw new Error('Formato de ficheiro de cópia de segurança inválido. É esperado um ficheiro JSON com a lista de objetivos.');
  }

  inMemoryObjectives = ensureUniqueObjectiveIds(snapshot.objectives).map(normalizeObjective);
  inMemoryQuadrimestres = Array.isArray(snapshot.quadrimestres) && snapshot.quadrimestres.length > 0
    ? snapshot.quadrimestres
    : JSON.parse(JSON.stringify(INITIAL_QUADRIMESTRES));
  inMemoryConcludedAudits = snapshot.concludedAudits || {};
  inMemoryInterdepartmentalImpacts = snapshot.interdepartmentalImpacts || {};

  await persistToDiskAsync();
  return { success: true, objectivesCount: inMemoryObjectives.length };
}
