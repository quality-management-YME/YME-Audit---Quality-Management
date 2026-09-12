import masterHandler from '../api/index.js';

function createMockReqRes(method, url, body, headers = {}) {
  const req = {
    method,
    url,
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
  console.log('🧪 TESTE COMPLETO: VERCEL REWRITES & DIRECT ROUTES');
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

  // 1. Login with Vercel Rewrite URL (/api/index.ts?__path=auth/login)
  console.log('--- 1. Autenticação via Vercel Rewrite Engine ---');
  let { req, res } = createMockReqRes(
    'POST',
    '/api/index.ts?__path=auth/login',
    { role: 'Editor', password: 'koalidade+++' },
    { 'x-matched-path': '/api/index.ts' }
  );
  await masterHandler(req, res);
  assert(res.statusCode === 200 && res.body.success, 'Login Editor com Vercel Rewrite Query (__path=auth/login) bem-sucedido');
  const editorToken = res.body.session.token;

  // 2. Login as Auditado via Direct Route
  ({ req, res } = createMockReqRes('POST', '/api/auth/login', {
    role: 'Auditado',
    department: 'Quality Management',
    period: 'Q3',
    password: 'audioqt'
  }));
  await masterHandler(req, res);
  assert(res.statusCode === 200 && res.body.success, 'Login Auditado direto bem-sucedido');
  const auditadoToken = res.body.session.token;

  // 3. Verify Session via Vercel Rewrite
  ({ req, res } = createMockReqRes(
    'GET',
    '/api/index.ts?__path=auth/session',
    null,
    { authorization: `Bearer ${auditadoToken}`, 'x-matched-path': '/api/index.ts' }
  ));
  await masterHandler(req, res);
  assert(res.statusCode === 200 && res.body.success && res.body.session.role === 'Auditado', 'Sessão verificada via Vercel rewrite');

  // 4. Reset All Data (Editor)
  console.log('\n--- 2. Restauração de Dados no Editor ---');
  ({ req, res } = createMockReqRes('POST', '/api/index.ts?__path=data/reset-all', { mode: 'reset_audits' }, { authorization: `Bearer ${editorToken}` }));
  await masterHandler(req, res);
  assert(res.statusCode === 200 && res.body.success, 'Editor reset-all via Vercel rewrite devolve JSON válido');

  // 5. Reset Audit (Editor)
  ({ req, res } = createMockReqRes('POST', '/api/index.ts?__path=data/reset-audit', { department: 'Quality Management', period: 'Q3' }, { authorization: `Bearer ${editorToken}` }));
  await masterHandler(req, res);
  assert(res.statusCode === 200 && res.body.success, 'Editor reset-audit via Vercel rewrite executa com sucesso');

  // 6. Get Objectives
  console.log('\n--- 3. Carregamento de Objetivos ---');
  ({ req, res } = createMockReqRes('GET', '/api/index.ts?__path=objectives', null, { authorization: `Bearer ${auditadoToken}` }));
  await masterHandler(req, res);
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
  ({ req, res } = createMockReqRes('POST', '/api/index.ts?__path=submissions/batch', batchPayload, { authorization: `Bearer ${auditadoToken}` }));
  await masterHandler(req, res);
  assert(res.statusCode === 200 && res.body.success, 'Submissão de evidências em lote via Vercel rewrite bem-sucedida');

  // 8. Auditor checks objectives and sees submitted evidence
  console.log('\n--- 5. Visualização e Avaliação (Auditor) ---');
  ({ req, res } = createMockReqRes('POST', '/api/auth/login', {
    role: 'Auditor',
    department: 'Quality Management',
    period: 'Q3',
    password: 'audirqt'
  }));
  await masterHandler(req, res);
  const auditorToken = res.body.session.token;

  ({ req, res } = createMockReqRes('GET', '/api/index.ts?__path=objectives', null, { authorization: `Bearer ${auditorToken}` }));
  await masterHandler(req, res);
  const verifiedObj = res.body.objectives.find((o) => o.id === targetObj.id);
  assert(
    Boolean(verifiedObj?.submissions?.Q3?.evidenceLink === 'https://docs.google.com/test-evidence-link'),
    'Auditor consegue ver a evidência submetida pelo Auditado'
  );

  // 9. Auditor Evaluates Document/Activity
  ({ req, res } = createMockReqRes(
    'POST',
    '/api/index.ts?__path=audits/evaluate',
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
  await masterHandler(req, res);
  assert(res.statusCode === 200 && res.body.success, 'Auditor avalia objetivo com sucesso via Vercel rewrite');

  // 10. Auditor Locks Submissions for Period
  console.log('\n--- 6. Bloqueio, Conclusão e Relatório ---');
  ({ req, res } = createMockReqRes('POST', '/api/index.ts?__path=audits/lock-submissions', { period: 'Q3', locked: true }, { authorization: `Bearer ${auditorToken}` }));
  await masterHandler(req, res);
  assert(res.statusCode === 200 && res.body.success, 'Auditor bloqueia novas submissões do quadrimestre');

  // 11. Auditor Concludes Audit
  ({ req, res } = createMockReqRes('POST', '/api/index.ts?__path=audits/conclude', { department: 'Quality Management', period: 'Q3' }, { authorization: `Bearer ${auditorToken}` }));
  await masterHandler(req, res);
  assert(res.statusCode === 200 && res.body.success, 'Auditor conclui auditoria com sucesso');

  // 12. Auditor Reopens Audit
  ({ req, res } = createMockReqRes('POST', '/api/index.ts?__path=audits/reopen', { department: 'Quality Management', period: 'Q3' }, { authorization: `Bearer ${auditorToken}` }));
  await masterHandler(req, res);
  assert(res.statusCode === 200 && res.body.success, 'Auditor reabre auditoria com sucesso');

  // 13. Generate Report Endpoint (Google Docs / HTML Fallback)
  ({ req, res } = createMockReqRes(
    'POST',
    '/api/index.ts?__path=reports/generate-google-doc',
    {
      department: 'Quality Management',
      period: 'Q3',
      year: 2026
    },
    { authorization: `Bearer ${auditorToken}` }
  ));
  await masterHandler(req, res);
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
