import loginHandler from '../api/auth/login.ts';
import sessionHandler from '../api/auth/session.ts';
import resetAllHandler from '../api/data/reset-all.ts';
import resetAuditHandler from '../api/data/reset-audit.ts';
import batchSubmissionsHandler from '../api/submissions/batch.ts';
import evaluateHandler from '../api/audits/evaluate.ts';
import lockSubmissionsHandler from '../api/audits/lock-submissions.ts';
import concludeHandler from '../api/audits/conclude.ts';
import reopenHandler from '../api/audits/reopen.ts';
import generateGoogleDocHandler from '../api/reports/generate-google-doc.ts';
import objectivesHandler from '../api/objectives.ts';
import quadrimestresHandler from '../api/quadrimestres.ts';

function createMockReqRes(method, body, headers = {}) {
  const req = {
    method,
    body,
    headers: { ...headers }
  };
  const res = {
    statusCode: 200,
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    end(data) {
      if (typeof data === 'string') {
        try { this.body = JSON.parse(data); } catch { this.body = data; }
      } else {
        this.body = data;
      }
    }
  };
  return { req, res };
}

async function runTests() {
  console.log('====================================================');
  console.log('🧪 TESTE COMPLETO DE TODOS OS ENDPOINTS SERVERLESS');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`✅ PASS: ${message}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${message}`);
      failed++;
    }
  }

  // 1. Login as Editor
  console.log('--- 1. Autenticação (Editor, Auditado, Auditor) ---');
  let { req, res } = createMockReqRes('POST', { role: 'Editor', password: 'admin' });
  await loginHandler(req, res);
  assert(res.statusCode === 200 && res.body.success, 'Login Editor com sucesso');
  const editorToken = res.body.session.token;

  // 2. Login as Auditado (Quality Management)
  ({ req, res } = createMockReqRes('POST', {
    role: 'Auditado',
    department: 'Quality Management',
    period: 'Q3',
    password: 'ao'
  }));
  await loginHandler(req, res);
  assert(res.statusCode === 200 && res.body.success, 'Login Auditado com sucesso');
  const auditadoToken = res.body.session.token;

  // 3. Verify Session
  ({ req, res } = createMockReqRes('GET', null, { authorization: `Bearer ${auditadoToken}` }));
  await sessionHandler(req, res);
  assert(res.statusCode === 200 && res.body.success && res.body.session.role === 'Auditado', 'Sessão verificada com sucesso');

  // 4. Reset All Data (Editor)
  console.log('\n--- 2. Restauração de Dados no Editor ---');
  ({ req, res } = createMockReqRes('POST', { mode: 'reset_audits' }, { authorization: `Bearer ${editorToken}` }));
  await resetAllHandler(req, res);
  assert(res.statusCode === 200 && res.body.success, 'Editor reset-all executa com sucesso e devolve JSON válido');

  // 5. Reset Audit (Editor)
  ({ req, res } = createMockReqRes('POST', { department: 'Quality Management', period: 'Q3' }, { authorization: `Bearer ${editorToken}` }));
  await resetAuditHandler(req, res);
  assert(res.statusCode === 200 && res.body.success, 'Editor reset-audit executa com sucesso');

  // 6. Get Objectives
  console.log('\n--- 3. Carregamento de Objetivos ---');
  ({ req, res } = createMockReqRes('GET', null, { authorization: `Bearer ${auditadoToken}` }));
  await objectivesHandler(req, res);
  assert(res.statusCode === 200 && Array.isArray(res.body.objectives) && res.body.objectives.length > 0, `Carregados ${res.body.objectives?.length} objetivos`);
  const targetObj = res.body.objectives[0];

  // 7. Submit Batch Evidence (Auditado)
  console.log('\n--- 4. Submissão de Evidências (Auditado) ---');
  const batchPayload = {
    submissions: [
      {
        objectiveId: targetObj.id,
        period: 'Q3',
        department: 'Quality Management',
        evidenceLink: 'https://docs.google.com/test-evidence-link',
        notes: 'Evidência submetida com sucesso no teste end-to-end',
        incrementAchieved: 1
      }
    ]
  };
  ({ req, res } = createMockReqRes('POST', batchPayload, { authorization: `Bearer ${auditadoToken}` }));
  await batchSubmissionsHandler(req, res);
  assert(res.statusCode === 200 && res.body.success, 'Submissão de evidências em lote bem-sucedida');

  // 8. Auditor checks objectives and sees submitted evidence
  console.log('\n--- 5. Visualização e Avaliação (Auditor) ---');
  ({ req, res } = createMockReqRes('POST', {
    role: 'Auditor',
    department: 'Quality Management',
    period: 'Q3',
    password: 'qm'
  }));
  await loginHandler(req, res);
  const auditorToken = res.body.session.token;

  ({ req, res } = createMockReqRes('GET', null, { authorization: `Bearer ${auditorToken}` }));
  await objectivesHandler(req, res);
  const verifiedObj = res.body.objectives.find((o) => o.id === targetObj.id);
  assert(
    Boolean(verifiedObj?.submissions?.Q3?.evidenceLink === 'https://docs.google.com/test-evidence-link'),
    'Auditor consegue ver a evidência submetida pelo Auditado'
  );

  // 9. Auditor Evaluates Document/Activity
  ({ req, res } = createMockReqRes(
    'POST',
    {
      objectiveId: targetObj.id,
      period: 'Q3',
      scores: {
        'Estrutura e Navegação': 20,
        'Capa': 20,
        'Índice': 20,
        'Introdução e Enquadramento': 20,
        'Conteúdo e Desenvolvimento': 20
      },
      auditorNotes: 'Excelente evidência!',
      type: 'Documento'
    },
    { authorization: `Bearer ${auditorToken}` }
  ));
  await evaluateHandler(req, res);
  assert(res.statusCode === 200 && res.body.success, 'Auditor avalia objetivo com sucesso');

  // 10. Auditor Locks Submissions for Period
  console.log('\n--- 6. Bloqueio, Conclusão e Relatório ---');
  ({ req, res } = createMockReqRes('POST', { period: 'Q3', locked: true }, { authorization: `Bearer ${auditorToken}` }));
  await lockSubmissionsHandler(req, res);
  assert(res.statusCode === 200 && res.body.success, 'Auditor bloqueia novas submissões do quadrimestre');

  // 11. Auditor Concludes Audit
  ({ req, res } = createMockReqRes('POST', { department: 'Quality Management', period: 'Q3' }, { authorization: `Bearer ${auditorToken}` }));
  await concludeHandler(req, res);
  assert(res.statusCode === 200 && res.body.success, 'Auditor conclui auditoria com sucesso');

  // 12. Auditor Reopens Audit
  ({ req, res } = createMockReqRes('POST', { department: 'Quality Management', period: 'Q3' }, { authorization: `Bearer ${auditorToken}` }));
  await reopenHandler(req, res);
  assert(res.statusCode === 200 && res.body.success, 'Auditor reabre auditoria com sucesso');

  // 13. Generate Report Endpoint (Google Docs / HTML Fallback)
  ({ req, res } = createMockReqRes(
    'POST',
    {
      department: 'Quality Management',
      period: 'Q3',
      year: 2026
    },
    { authorization: `Bearer ${auditorToken}` }
  ));
  await generateGoogleDocHandler(req, res);
  assert(res.statusCode === 200 && (res.body.success || Boolean(res.body.fallbackUrl)), 'Geração de relatório devolve resposta JSON válida e estruturada');

  console.log('\n====================================================');
  console.log(`📊 RESULTADO FINAL: ${passed} PASSOU, ${failed} FALHOU`);
  console.log('====================================================');

  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
