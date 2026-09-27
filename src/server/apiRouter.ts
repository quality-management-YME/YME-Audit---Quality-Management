import {
  validateCredentials,
  createSession,
  verifySession,
  revokeSession,
  checkPermission
} from './auth.ts';
import {
  getObjectives,
  getQuadrimestres,
  updateQuadrimestres,
  saveObjective,
  importObjectives,
  resetAllData,
  resetAuditData,
  submitEvidence,
  submitBatchEvidence,
  deleteSubmission,
  evaluateAuditDocument,
  updateActivityMetric,
  updateSubmissionType,
  unlockSubmissionAudit,
  concludeDepartmentAudit,
  reopenDepartmentAudit,
  getAuditConclusions,
  getInterdepartmentalImpacts,
  setInterdepartmentalImpact,
  isPeriodSubmissionsLocked,
  setPeriodSubmissionsLock,
  persistToDiskAsync,
  getFullDataStoreSnapshot,
  restoreDataStoreSnapshot
} from './dataStore.ts';
import { isDatabaseConfigured } from './db.ts';
import { evaluateDocumentCompliance } from './gemini.ts';
import { duplicateAndPopulateGoogleDoc, isGoogleDriveConfigured, fetchGoogleDocPdfBuffer } from './googleDocsService.ts';

/**
 * Parses JSON body from raw request if needed (Supports Vercel serverless pre-parsed body, strings, and streams)
 */
export async function parseJsonBody(req: any): Promise<any> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object') return req.body;
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body);
      } catch {
        return {};
      }
    }
  }
  return new Promise((resolve) => {
    let body = '';
    let finished = false;
    const done = (data: any) => {
      if (finished) return;
      finished = true;
      resolve(data);
    };

    req.on('data', (chunk: any) => {
      body += chunk;
    });
    req.on('end', () => {
      try {
        done(JSON.parse(body || '{}'));
      } catch {
        done({});
      }
    });

    // Safety timeout prevents hanging if serverless environment already consumed the stream
    setTimeout(() => {
      try {
        done(JSON.parse(body || '{}'));
      } catch {
        done({});
      }
    }, 200);
  });
}

/**
 * Helper to check if a period is locked
 */
function isPeriodLocked(period?: string): boolean {
  if (!period) return false;
  const quads = getQuadrimestres();
  const q = quads.find((item) => item.period === period);
  return Boolean(q && q.locked);
}

/**
 * Extracts normalized API route path from request across Vercel rewrites, proxies, and Express
 */
export function extractApiRoute(req: any): string {
  // 1. Check if rewritten with __path query parameter
  try {
    const rawReqUrl = req.url || '';
    if (rawReqUrl.includes('__path=')) {
      const parsed = new URL(rawReqUrl, 'http://localhost');
      const customPath = parsed.searchParams.get('__path');
      if (customPath) {
        return '/api/' + customPath.replace(/^\/+/, '');
      }
    }
  } catch {}

  // 2. Check query object (e.g. from serverless frameworks)
  if (req.query?.__path) {
    return '/api/' + String(req.query.__path).replace(/^\/+/, '');
  }

  // 3. Check Vercel original path headers
  const vercelOriginal = req.headers?.['x-vercel-original-path'] || req.headers?.['x-original-uri'];
  if (vercelOriginal && vercelOriginal.startsWith('/api')) {
    return vercelOriginal.split('?')[0];
  }

  // 4. Check raw req.url
  let rawUrl = (req.url || '').split('?')[0];
  if (rawUrl === '/api/index.ts' || rawUrl === '/api/index') {
    const matched = req.headers?.['x-matched-path'] || req.headers?.['x-vercel-matched-path'];
    if (matched && matched !== '/api/index.ts' && matched !== '/api/index' && matched.startsWith('/api')) {
      return matched.split('?')[0];
    }
  }

  if (!rawUrl.startsWith('/api') && rawUrl.startsWith('/')) {
    rawUrl = '/api' + rawUrl;
  }
  return rawUrl;
}

// In-memory sliding rate limiter for authentication
const loginAttempts = new Map<string, { count: number; resetTime: number }>();
function checkLoginRateLimit(ipKey: string): boolean {
  const now = Date.now();
  const record = loginAttempts.get(ipKey);
  if (!record || now > record.resetTime) {
    loginAttempts.set(ipKey, { count: 1, resetTime: now + 60000 });
    return true;
  }
  if (record.count >= 15) {
    return false; // Limit exceeded: max 15 login attempts per minute per IP
  }
  record.count += 1;
  return true;
}

/**
 * Handle incoming API requests in a unified manner
 */
export async function handleApiRequest(req: any, res: any): Promise<boolean> {
  const url = extractApiRoute(req);
  const method = req.method;

  if (!url.startsWith('/api/') && url !== '/api') {
    return false; // Not an API request
  }

  let authHeader = req.headers?.authorization || req.headers?.Authorization;
  if (!authHeader && req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      const queryToken = parsed.searchParams.get('token') || parsed.searchParams.get('auth');
      if (queryToken) {
        authHeader = queryToken.startsWith('Bearer ') ? queryToken : `Bearer ${queryToken}`;
      }
    } catch {}
  }
  const session = verifySession(authHeader);

  const sendJson = (statusCode: number, data: any) => {
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.end(JSON.stringify(data));
  };

  // 1. Health check & System Diagnostic
  if (url === '/api/health' && method === 'GET') {
    const isConfigured = isDatabaseConfigured();
    sendJson(200, {
      status: 'ok',
      databaseConfigured: isConfigured,
      time: new Date().toISOString()
    });
    return true;
  }

  // 1b. System Status & Diagnostic (Database and Data Store status)
  if (url === '/api/system/status' && method === 'GET') {
    const isConfigured = isDatabaseConfigured();
    const objectives = getObjectives();
    const snapshot = getFullDataStoreSnapshot();
    sendJson(200, {
      status: 'ok',
      databaseConfigured: isConfigured,
      databaseType: isConfigured ? 'PostgreSQL (Persistent Database)' : 'Local File / In-Memory (Ephemeral without DATABASE_URL on Vercel)',
      objectivesCount: objectives.length,
      updatedAt: snapshot.updatedAt,
      version: snapshot.version
    });
    return true;
  }

  // 2. Auth: Login
  if (url === '/api/auth/login' && method === 'POST') {
    const clientIp = req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'client';
    if (!checkLoginRateLimit(String(clientIp))) {
      sendJson(429, { error: 'Demasiadas tentativas de início de sessão. Por favor aguarde 1 minuto.' });
      return true;
    }

    const body = await parseJsonBody(req);
    const { role, department, period, password } = body;

    if (!role || !password) {
      sendJson(400, { error: 'Perfil e palavra-passe são obrigatórios.' });
      return true;
    }

    if (role !== 'Editor' && period && isPeriodLocked(period)) {
      sendJson(403, {
        error: `O quadrimestre ${period} encontra-se bloqueado pelo Administrador. Acesso não autorizado.`
      });
      return true;
    }

    const isValid = validateCredentials(role, password, department);
    if (!isValid) {
      sendJson(401, { error: 'Credenciais inválidas. Verifique a palavra-passe e o departamento.' });
      return true;
    }

    const newSession = createSession(role, department, period);
    sendJson(200, {
      success: true,
      session: newSession
    });
    return true;
  }

  // 3. Auth: Verify Session
  if (url === '/api/auth/session' && method === 'GET') {
    if (!session) {
      sendJson(401, { error: 'Sessão inválida ou expirada.' });
      return true;
    }
    if (session.role !== 'Editor' && session.period && isPeriodLocked(session.period)) {
      revokeSession(authHeader);
      sendJson(403, { error: `O quadrimestre ${session.period} encontra-se bloqueado pelo Administrador.` });
      return true;
    }
    sendJson(200, { success: true, session });
    return true;
  }

  // 4. Auth: Logout
  if (url === '/api/auth/logout' && method === 'POST') {
    revokeSession(authHeader);
    sendJson(200, { success: true, message: 'Sessão terminada.' });
    return true;
  }

  // 5. Quadrimestres
  if (url === '/api/quadrimestres' && method === 'GET') {
    const quads = getQuadrimestres();
    sendJson(200, { success: true, quadrimestres: quads });
    return true;
  }

  if (url === '/api/quadrimestres' && method === 'PUT') {
    if (!session || session.role !== 'Editor') {
      sendJson(403, { error: 'Apenas o Editor pode alterar o bloqueio de quadrimestres.' });
      return true;
    }
    const body = await parseJsonBody(req);
    const updated = updateQuadrimestres(body.quadrimestres || []);
    await persistToDiskAsync();
    sendJson(200, { success: true, quadrimestres: updated });
    return true;
  }

  // 6. Objectives: Get
  if (url === '/api/objectives' && method === 'GET') {
    let filterDept: any = undefined;
    if (session && session.role === 'Auditado' && session.department) {
      filterDept = session.department;
    } else {
      try {
        const rawUrl = req.url || '';
        const qIdx = rawUrl.indexOf('?');
        if (qIdx !== -1) {
          const searchParams = new URLSearchParams(rawUrl.slice(qIdx));
          const dept = searchParams.get('department');
          if (dept && dept !== 'TODOS') filterDept = dept;
        }
      } catch {}
    }
    const objectives = getObjectives(filterDept);
    sendJson(200, { success: true, objectives });
    return true;
  }

  // 7. Objectives: Save / Edit single objective (Editor only)
  if (url.startsWith('/api/objectives/') && method === 'PUT') {
    if (!session || session.role !== 'Editor') {
      sendJson(403, { error: 'Apenas o Editor tem permissão para editar objetivos.' });
      return true;
    }
    const body = await parseJsonBody(req);
    const saved = saveObjective(body);
    await persistToDiskAsync();
    sendJson(200, { success: true, objective: saved });
    return true;
  }

  // 8. Objectives: Import / Merge / Replace (Editor only)
  if (url === '/api/objectives/import' && method === 'POST') {
    if (!session || session.role !== 'Editor') {
      sendJson(403, { error: 'Apenas o Editor pode importar ou substituir dados.' });
      return true;
    }
    const body = await parseJsonBody(req);
    const { objectives, mode } = body;
    if (!Array.isArray(objectives)) {
      sendJson(400, { error: 'Lista de objetivos inválida.' });
      return true;
    }
    const result = importObjectives(objectives, mode === 'replace' ? 'replace' : 'merge');
    await persistToDiskAsync();
    sendJson(200, { success: true, result });
    return true;
  }

  // 9. Reset: Full Database / All Audits Reset (STRICTLY Editor only)
  if (url === '/api/data/reset-all' && method === 'POST') {
    if (!session || session.role !== 'Editor') {
      sendJson(403, { error: 'Acesso negado. Apenas o Editor pode restaurar a base de dados completa.' });
      return true;
    }
    const body = await parseJsonBody(req);
    const mode = body?.mode === 'clear_all' ? 'clear_all' : 'reset_audits';
    const result = resetAllData(mode);
    await persistToDiskAsync();
    sendJson(200, { success: true, message: mode === 'clear_all' ? 'Base de dados esvaziada com sucesso.' : 'Dados de auditoria de todos os objetivos restaurados a zero.', result });
    return true;
  }

  // 10. Reset: Specific Audit Reset (STRICTLY Editor only)
  if (url === '/api/data/reset-audit' && method === 'POST') {
    if (!session || session.role !== 'Editor') {
      sendJson(403, { error: 'Acesso negado. Apenas o Editor pode restaurar auditorias de departamentos.' });
      return true;
    }
    const body = await parseJsonBody(req);
    const { department, period } = body;
    if (!department || !period) {
      sendJson(400, { error: 'Departamento e período são obrigatórios para restauração de auditoria.' });
      return true;
    }
    const result = resetAuditData(department, period);
    await persistToDiskAsync();
    sendJson(200, { success: true, message: `Auditoria de ${department} (${period}) restaurada a zero.`, result });
    return true;
  }

  // 10b. Backup: Download JSON Snapshot (Editor only)
  if (url === '/api/data/backup' && method === 'GET') {
    if (!session || session.role !== 'Editor') {
      sendJson(403, { error: 'Apenas o Editor pode descarregar cópias de segurança.' });
      return true;
    }
    const snapshot = getFullDataStoreSnapshot();
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="YME_Audit_Backup_${new Date().toISOString().slice(0, 10)}.json"`);
    res.end(JSON.stringify(snapshot, null, 2));
    return true;
  }

  // 10c. Backup: Restore from JSON Snapshot (Editor only)
  if (url === '/api/data/restore-backup' && method === 'POST') {
    if (!session || session.role !== 'Editor') {
      sendJson(403, { error: 'Apenas o Editor pode restaurar cópias de segurança.' });
      return true;
    }
    const body = await parseJsonBody(req);
    try {
      const result = await restoreDataStoreSnapshot(body);
      sendJson(200, { success: true, message: 'Cópia de segurança restaurada com sucesso.', result });
    } catch (err: any) {
      sendJson(400, { error: err?.message || 'Falha ao restaurar cópia de segurança.' });
    }
    return true;
  }

  // 11. Submissions: Batch Evidence Submission (Auditado)
  if (url === '/api/submissions/batch' && method === 'POST') {
    const body = await parseJsonBody(req);
    const { submissions } = body;

    if (!Array.isArray(submissions) || submissions.length === 0) {
      sendJson(400, { error: 'Lista de submissões inválida.' });
      return true;
    }

    if (!session || session.role !== 'Auditado') {
      sendJson(403, { error: 'Apenas o perfil de Auditado pode submeter evidências.' });
      return true;
    }

    // IDOR / Multi-tenant department isolation check
    if (session.department) {
      const allObjs = getObjectives();
      const hasUnauthorizedDept = submissions.some((s: any) => {
        const obj = allObjs.find((o) => o.id === s.objectiveId || (o.objetivoCode === s.objectiveId && o.primaryDepartment === s.department));
        return obj && obj.primaryDepartment !== session.department;
      });
      if (hasUnauthorizedDept) {
        sendJson(403, { error: 'Permissão negada. Não tem autorização para submeter evidências de outro departamento.' });
        return true;
      }
    }

    const hasLocked = submissions.some((s: any) => isPeriodLocked(s.period) || isPeriodSubmissionsLocked(s.period));
    if (hasLocked) {
      sendJson(403, { error: 'Submissão não permitida. O quadrimestre selecionado encontra-se bloqueado para novas submissões.' });
      return true;
    }

    const updatedObjectives = submitBatchEvidence(submissions, session.role);
    await persistToDiskAsync();
    sendJson(200, { success: true, objectives: updatedObjectives });
    return true;
  }

  // 11b. Audits: Lock/Unlock Submissions for Period (Auditor & Editor)
  if (url === '/api/audits/lock-submissions' && method === 'POST') {
    const body = await parseJsonBody(req);
    const { period, locked } = body;

    if (!session || (session.role !== 'Auditor' && session.role !== 'Editor')) {
      sendJson(403, { error: 'Apenas o Auditor ou Editor podem bloquear novas submissões.' });
      return true;
    }

    const updatedQuads = setPeriodSubmissionsLock(period, Boolean(locked));
    await persistToDiskAsync();
    sendJson(200, { success: true, quadrimestres: updatedQuads });
    return true;
  }

  // 12. Submissions: Single Evidence Submit (Auditado)
  if (url === '/api/submissions' && method === 'POST') {
    const body = await parseJsonBody(req);
    const { objectiveId, period, evidenceLink, notes, incrementAchieved } = body;

    if (isPeriodLocked(period) || isPeriodSubmissionsLocked(period)) {
      sendJson(403, { error: `Submissão não permitida. O ${period} encontra-se bloqueado para novas submissões.` });
      return true;
    }

    const targetObj = getObjectives().find((o) => o.id === objectiveId);
    if (!targetObj) {
      sendJson(404, { error: 'Objetivo não encontrado.' });
      return true;
    }

    if (!session || !checkPermission(session, 'submit_evidence', targetObj.primaryDepartment)) {
      sendJson(403, { error: 'Permissão negada para submeter evidências neste departamento.' });
      return true;
    }

    const updated = submitEvidence(
      objectiveId,
      period,
      evidenceLink,
      notes,
      incrementAchieved,
      session.role
    );
    await persistToDiskAsync();
    sendJson(200, { success: true, objective: updated });
    return true;
  }

  // 13. Submissions: Delete Submission (Auditado)
  if (url.startsWith('/api/submissions/') && method === 'DELETE') {
    const urlParts = url.split('/');
    const objId = urlParts[3];
    const period = (urlParts[4] as any) || 'Q3';

    if (isPeriodLocked(period) || isPeriodSubmissionsLocked(period)) {
      sendJson(403, { error: `Operação não permitida. O ${period} encontra-se bloqueado para alterações.` });
      return true;
    }

    const targetObj = getObjectives().find((o) => o.id === objId);
    if (!targetObj) {
      sendJson(404, { error: 'Objetivo não encontrado.' });
      return true;
    }

    if (!session || !checkPermission(session, 'submit_evidence', targetObj.primaryDepartment)) {
      sendJson(403, { error: 'Permissão negada para eliminar submissões deste departamento.' });
      return true;
    }

    const success = deleteSubmission(objId, period);
    await persistToDiskAsync();
    sendJson(200, { success });
    return true;
  }

  // 14. Audits: Evaluate Document (Auditor)
  if (url === '/api/audits/evaluate' && method === 'POST') {
    const body = await parseJsonBody(req);
    const { objectiveId, period, formattingEvaluation, contentEvaluation, isSampled, finalScore } = body;

    if (isPeriodLocked(period)) {
      sendJson(403, { error: `Avaliação não permitida. O ${period} encontra-se bloqueado.` });
      return true;
    }

    const targetObj = getObjectives().find((o) => o.id === objectiveId);
    if (!targetObj) {
      sendJson(404, { error: 'Objetivo não encontrado.' });
      return true;
    }

    if (!session || !checkPermission(session, 'audit_evaluate', targetObj.primaryDepartment)) {
      sendJson(403, { error: 'Permissão negada para avaliar auditorias deste departamento.' });
      return true;
    }

    const updated = evaluateAuditDocument(
      objectiveId,
      period,
      formattingEvaluation,
      contentEvaluation,
      isSampled,
      finalScore,
      session.role
    );
    await persistToDiskAsync();
    sendJson(200, { success: true, objective: updated });
    return true;
  }

  // 15. Audits: Update Activity Metric (Auditor)
  if (url === '/api/audits/activity-metric' && method === 'POST') {
    const body = await parseJsonBody(req);
    const { objectiveId, period, increment } = body;

    if (isPeriodLocked(period)) {
      sendJson(403, { error: `Avaliação não permitida. O ${period} encontra-se bloqueado.` });
      return true;
    }

    const targetObj = getObjectives().find((o) => o.id === objectiveId);
    if (!targetObj) {
      sendJson(404, { error: 'Objetivo não encontrado.' });
      return true;
    }

    if (!session || !checkPermission(session, 'audit_evaluate', targetObj.primaryDepartment)) {
      sendJson(403, { error: 'Permissão negada para avaliar atividades deste departamento.' });
      return true;
    }

    const numIncrement = Number(increment);
    if (isNaN(numIncrement) || numIncrement < 0) {
      sendJson(400, { error: 'Valor de incremento inválido. Deve ser um número não-negativo.' });
      return true;
    }

    const updated = updateActivityMetric(objectiveId, period, numIncrement, session.role);
    await persistToDiskAsync();
    sendJson(200, { success: true, objective: updated });
    return true;
  }

  // 16. Audits: Update Submission Type (Auditor Triagem)
  if (url === '/api/audits/submission-type' && method === 'POST') {
    const body = await parseJsonBody(req);
    const { objectiveId, period, submissionType } = body;

    if (isPeriodLocked(period)) {
      sendJson(403, { error: `Alteração não permitida. O ${period} encontra-se bloqueado.` });
      return true;
    }

    const targetObj = getObjectives().find((o) => o.id === objectiveId);
    if (!targetObj) {
      sendJson(404, { error: 'Objetivo não encontrado.' });
      return true;
    }

    if (!session || !checkPermission(session, 'audit_evaluate', targetObj.primaryDepartment)) {
      sendJson(403, { error: 'Permissão negada para alterar tipo de submissão deste departamento.' });
      return true;
    }

    const updated = updateSubmissionType(objectiveId, period, submissionType);
    await persistToDiskAsync();
    sendJson(200, { success: true, objective: updated });
    return true;
  }

  // 17. Audits: Unlock Submission Audit (Auditor via pencil button)
  if (url === '/api/audits/unlock' && method === 'POST') {
    const body = await parseJsonBody(req);
    const { objectiveId, period } = body;

    if (isPeriodLocked(period)) {
      sendJson(403, { error: `Desbloqueio não permitido. O ${period} encontra-se bloqueado.` });
      return true;
    }

    const targetObj = getObjectives().find((o) => o.id === objectiveId);
    if (!targetObj) {
      sendJson(404, { error: 'Objetivo não encontrado.' });
      return true;
    }

    if (!session || !checkPermission(session, 'audit_evaluate', targetObj.primaryDepartment)) {
      sendJson(403, { error: 'Permissão negada para desbloquear avaliação deste departamento.' });
      return true;
    }

    const updated = unlockSubmissionAudit(objectiveId, period);
    await persistToDiskAsync();
    sendJson(200, { success: true, objective: updated });
    return true;
  }

  // 18. Audits: Conclude Department Audit (Auditor)
  if (url === '/api/audits/conclude' && method === 'POST') {
    const body = await parseJsonBody(req);
    const { department, period } = body;

    if (isPeriodLocked(period)) {
      sendJson(403, { error: `Conclusão não permitida. O ${period} encontra-se bloqueado.` });
      return true;
    }

    if (!session || !checkPermission(session, 'audit_evaluate', department)) {
      sendJson(403, { error: 'Permissão negada para concluir auditorias deste departamento.' });
      return true;
    }

    const result = concludeDepartmentAudit(department, period, session.role);
    await persistToDiskAsync();
    sendJson(200, { success: true, result });
    return true;
  }

  // 19. Audits: Reopen Department Audit (Auditor via pencil button)
  if (url === '/api/audits/reopen' && method === 'POST') {
    const body = await parseJsonBody(req);
    const { department, period } = body;

    if (!session || !checkPermission(session, 'audit_evaluate', department)) {
      sendJson(403, { error: 'Permissão negada para reabrir auditorias deste departamento.' });
      return true;
    }

    const result = reopenDepartmentAudit(department, period);
    await persistToDiskAsync();
    sendJson(200, { success: true, result });
    return true;
  }

  // 20. Audits: Get All Audit Conclusions
  if (url === '/api/audits/conclusions' && method === 'GET') {
    const conclusions = getAuditConclusions();
    sendJson(200, { success: true, conclusions });
    return true;
  }

  // 20b. Audits: Get Interdepartmental Impact Scores (Gamification)
  if (url === '/api/audits/interdepartmental-impact' && method === 'GET') {
    const impacts = getInterdepartmentalImpacts();
    sendJson(200, { success: true, impacts });
    return true;
  }

  // 20c. Audits: Set Interdepartmental Impact Score (Gamification)
  if (url === '/api/audits/interdepartmental-impact' && method === 'POST') {
    if (!session || (session.role !== 'Auditor' && session.role !== 'Editor')) {
      sendJson(403, { error: 'Permissão negada. Apenas Auditor ou Editor podem definir a pontuação de impacto.' });
      return true;
    }

    const body = await parseJsonBody(req);
    const { department, period, impactScore } = body;

    if (!department || !period || impactScore === undefined) {
      sendJson(400, { error: 'department, period e impactScore são obrigatórios.' });
      return true;
    }

    const parsedScore = Number(impactScore);
    if (isNaN(parsedScore) || parsedScore < 0 || parsedScore > 100) {
      sendJson(400, { error: 'A pontuação de impacto deve ser um número entre 0 e 100.' });
      return true;
    }

    const result = setInterdepartmentalImpact(department, period, parsedScore);
    await persistToDiskAsync();
    sendJson(200, { success: true, result });
    return true;
  }

  // 21. AI Compliance
  if (url === '/api/ai/evaluate-formatting' && method === 'POST') {
    const body = await parseJsonBody(req);
    const { documentTitle, documentSnippet, department } = body;
    if (!documentTitle || !documentSnippet) {
      sendJson(400, { error: 'documentTitle and documentSnippet are required' });
      return true;
    }
    try {
      const evaluation = await evaluateDocumentCompliance(
        documentTitle,
        documentSnippet,
        department || 'Geral'
      );
      sendJson(200, { success: true, evaluation });
    } catch (err: any) {
      sendJson(500, { error: 'Falha ao processar avaliação com IA', details: err.message });
    }
    return true;
  }

  // 22. Reports: Generate Google Doc via Drive API Template Duplication
  if (url === '/api/reports/generate-google-doc' && method === 'POST') {
    if (!session || (session.role !== 'Auditor' && session.role !== 'Editor')) {
      sendJson(403, { error: 'Permissão negada. Apenas Auditor ou Editor podem gerar relatórios.' });
      return true;
    }

    const body = await parseJsonBody(req);
    const { department, period, moderator, secretary, head, supervisor, year } = body;

    const allObjectives = getObjectives();
    const result = await duplicateAndPopulateGoogleDoc(
      allObjectives,
      department,
      period,
      { moderator, secretary, head, supervisor, year: Number(year) || 2026 }
    );

    sendJson(200, result);
    return true;
  }

  // 23. Reports: Check Google Drive Configuration Status
  if (url === '/api/reports/google-drive-status' && method === 'GET') {
    const isConfigured = isGoogleDriveConfigured();
    sendJson(200, {
      isConfigured,
      templateId: process.env.GOOGLE_DOCS_TEMPLATE_ID || '1fD_47nLuQiDC6fVYO5YRef9H96GAW5AJXqZ4_oobXY0'
    });
    return true;
  }

  // 24. Reports: Stream Google Doc PDF
  if (url === '/api/reports/pdf-stream' && method === 'GET') {
    if (!session) {
      sendJson(401, { error: 'Autenticação necessária para aceder ao documento de auditoria.' });
      return true;
    }

    const parsedUrl = new URL(req.url, 'http://localhost');
    const docId = parsedUrl.searchParams.get('docId');
    const download = parsedUrl.searchParams.get('download') === 'true';

    if (!docId) {
      sendJson(400, { error: 'docId query parameter is required.' });
      return true;
    }

    const pdfBuffer = await fetchGoogleDocPdfBuffer(docId);
    if (!pdfBuffer) {
      sendJson(502, { error: 'Falha ao obter o PDF a partir da Google Drive.' });
      return true;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      download ? 'attachment; filename="Relatorio_Auditoria_YME.pdf"' : 'inline; filename="Relatorio_Auditoria_YME.pdf"'
    );
    res.setHeader('Content-Length', pdfBuffer.length);
    res.end(pdfBuffer);
    return true;
  }

  sendJson(404, { error: `Endpoint ${method} ${url} não encontrado.` });
  return true;
}
