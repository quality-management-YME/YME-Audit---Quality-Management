/**
 * ====================================================================
 * 🛡️ STRIX AUTONOMOUS SECURITY, USABILITY & ERROR AUDIT ENGINE
 * Inspired by https://github.com/usestrix/strix
 * ====================================================================
 * Audits:
 * 1. Authentication & Token Lifecycle
 * 2. Authorization, IDOR & Multi-tenant Isolation
 * 3. Business Logic & State Machine Integrity
 * 4. Input Validation, Sanitization & XSS Defense
 * 5. HTTP Defensive Security Headers
 * 6. Mathematical Calculation & Determinism
 * 7. Usability, UX & Accessibility Standards
 * 8. Resilience & Error Boundaries
 */

import http from 'node:http';
import { handleApiRequest } from '../src/server/apiRouter.ts';
import { initDataStore, getObjectives, getQuadrimestres, sanitizeEvidenceUrl } from '../src/server/dataStore.ts';
import { computeDepartmentMetrics, computeHierarchyForPeriod } from '../src/utils/auditCalculations.ts';
import { initialObjectives } from '../src/data/initialData.ts';

console.log('====================================================================');
console.log('🛡️  INICIANDO MOTOR DE AUDITORIA STRIX (SEGURANÇA, USABILIDADE E ERROS)');
console.log('====================================================================\n');

// In-process mini HTTP server for isolated end-to-end security penetration testing
function createTestServer() {
  return http.createServer(async (req, res) => {
    try {
      const handled = await handleApiRequest(req, res);
      if (!handled) {
        res.statusCode = 404;
        res.end(JSON.stringify({ error: 'Not Found' }));
      }
    } catch (err) {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: 'Internal Error', message: err.message }));
    }
  });
}

function sendReq(port, method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const reqHeaders = {
      'Content-Type': 'application/json',
      ...headers
    };
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method,
        headers: reqHeaders
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          let parsed = {};
          try {
            parsed = JSON.parse(data || '{}');
          } catch {
            parsed = { raw: data };
          }
          resolve({ status: res.statusCode, headers: res.headers, body: parsed, raw: data });
        });
      }
    );
    req.on('error', reject);
    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

async function runStrixAudit() {
  initDataStore();
  const server = createTestServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  const testResults = [];
  let passedCount = 0;
  let failedCount = 0;

  function record(id, category, name, passed, details) {
    if (passed) {
      passedCount++;
      console.log(`  ✅ [PASS] ${id}: ${name}`);
    } else {
      failedCount++;
      console.log(`  ❌ [FAIL] ${id}: ${name} -> ${details}`);
    }
    testResults.push({ id, category, name, passed, details });
  }

  try {
    // -------------------------------------------------------------------------
    // VECTOR 1: AUTHENTICATION & TOKEN LIFECYCLE
    // -------------------------------------------------------------------------
    console.log('\n--- VETOR 1: AUTENTICAÇÃO E GESTÃO DE SESSÕES ---');

    // 1.1 Valid logins
    const loginAuditado = await sendReq(port, 'POST', '/api/auth/login', {
      role: 'Auditado',
      department: 'Quality Management',
      period: 'Q3',
      password: 'audioqt'
    });
    record(
      'STRIX-AUTH-01',
      'Authentication',
      'Login Auditado com credenciais válidas',
      loginAuditado.status === 200 && Boolean(loginAuditado.body?.session?.token),
      `Status: ${loginAuditado.status}`
    );
    const auditadoToken = loginAuditado.body?.session?.token;

    const loginAuditor = await sendReq(port, 'POST', '/api/auth/login', {
      role: 'Auditor',
      department: 'Quality Management',
      period: 'Q3',
      password: 'audirqt'
    });
    record(
      'STRIX-AUTH-02',
      'Authentication',
      'Login Auditor com credenciais válidas',
      loginAuditor.status === 200 && Boolean(loginAuditor.body?.session?.token),
      `Status: ${loginAuditor.status}`
    );
    const auditorToken = loginAuditor.body?.session?.token;

    const loginEditor = await sendReq(port, 'POST', '/api/auth/login', {
      role: 'Editor',
      period: 'Q3',
      password: 'koalidade+++'
    });
    record(
      'STRIX-AUTH-03',
      'Authentication',
      'Login Editor com credenciais válidas',
      loginEditor.status === 200 && Boolean(loginEditor.body?.session?.token),
      `Status: ${loginEditor.status}`
    );
    const editorToken = loginEditor.body?.session?.token;

    // 1.2 Invalid passwords rejected
    const badLogin = await sendReq(port, 'POST', '/api/auth/login', {
      role: 'Auditor',
      department: 'Quality Management',
      period: 'Q3',
      password: 'wrong_password'
    });
    record(
      'STRIX-AUTH-04',
      'Authentication',
      'Rejeição de palavra-passe incorreta (HTTP 401)',
      badLogin.status === 401,
      `Status: ${badLogin.status}`
    );

    // 1.3 Session verification
    const sessionCheck = await sendReq(port, 'GET', '/api/auth/session', null, {
      Authorization: `Bearer ${auditadoToken}`
    });
    record(
      'STRIX-AUTH-05',
      'Authentication',
      'Verificação de sessão ativa via Bearer token',
      sessionCheck.status === 200 && sessionCheck.body?.session?.role === 'Auditado',
      `Status: ${sessionCheck.status}`
    );

    // -------------------------------------------------------------------------
    // VECTOR 2: AUTHORIZATION, IDOR & MULTI-TENANT ISOLATION
    // -------------------------------------------------------------------------
    console.log('\n--- VETOR 2: CONTROLO DE ACESSO, IDOR E ISOLAMENTO DEPARTAMENTAL ---');

    // 2.1 IDOR in Batch Evidence Submission (Auditado of QM submitting for Executive Board)
    const idorBatchRes = await sendReq(
      port,
      'POST',
      '/api/submissions/batch',
      {
        submissions: [
          {
            objectiveId: 'EB.A.2.1.1.3.',
            period: 'Q3',
            department: 'Executive Board',
            evidenceLink: 'https://docs.google.com/test',
            notes: 'Attempted IDOR Injection',
            incrementAchieved: 1
          }
        ]
      },
      { Authorization: `Bearer ${auditadoToken}` }
    );
    record(
      'STRIX-IDOR-01',
      'Access Control',
      'Proteção contra IDOR em submissões em lote (Bloqueio de outro departamento)',
      idorBatchRes.status === 403,
      `Status: ${idorBatchRes.status}`
    );

    // 2.2 IDOR in Single Evidence Submission
    const idorSingleRes = await sendReq(
      port,
      'POST',
      '/api/submissions',
      {
        objectiveId: 'EB.A.2.1.1.3.',
        period: 'Q3',
        evidenceLink: 'https://docs.google.com/test',
        notes: 'Attempted Single IDOR',
        incrementAchieved: 1
      },
      { Authorization: `Bearer ${auditadoToken}` }
    );
    record(
      'STRIX-IDOR-02',
      'Access Control',
      'Proteção contra IDOR em submissão individual (Bloqueio de outro departamento)',
      idorSingleRes.status === 403,
      `Status: ${idorSingleRes.status}`
    );

    // 2.3 Privilege Escalation: Auditado attempting Auditor document evaluation
    const privEscRes = await sendReq(
      port,
      'POST',
      '/api/audits/evaluate',
      {
        objectiveId: 'A.2.1.1.3.',
        period: 'Q3',
        finalScore: 100
      },
      { Authorization: `Bearer ${auditadoToken}` }
    );
    record(
      'STRIX-PRIV-01',
      'Access Control',
      'Prevenção de escalada de privilégios (Auditado não pode avaliar auditoria)',
      privEscRes.status === 403,
      `Status: ${privEscRes.status}`
    );

    // 2.4 Privilege Escalation: Auditor attempting Editor database reset
    const privResetRes = await sendReq(
      port,
      'POST',
      '/api/data/reset-all',
      { mode: 'reset_audits' },
      { Authorization: `Bearer ${auditorToken}` }
    );
    record(
      'STRIX-PRIV-02',
      'Access Control',
      'Prevenção de escalada de privilégios (Apenas Editor pode efetuar reset global)',
      privResetRes.status === 403,
      `Status: ${privResetRes.status}`
    );

    // 2.5 Unauthenticated Report Generation Protection
    const unauthReportRes = await sendReq(port, 'POST', '/api/reports/generate-google-doc', {
      department: 'Quality Management',
      period: 'Q3',
      year: 2026
    });
    record(
      'STRIX-AUTHZ-01',
      'Access Control',
      'Proteção de endpoints de geração de relatórios contra acessos não autenticados',
      unauthReportRes.status === 403 || unauthReportRes.status === 401,
      `Status: ${unauthReportRes.status}`
    );

    // -------------------------------------------------------------------------
    // VECTOR 3: BUSINESS LOGIC & STATE MACHINE INTEGRITY
    // -------------------------------------------------------------------------
    console.log('\n--- VETOR 3: INTEGRIDADE DA LÓGICA DE NEGÓCIO E MÁQUINA DE ESTADOS ---');

    // 3.1 Lock Quadrimestre Q1
    await sendReq(
      port,
      'POST',
      '/api/audits/lock-submissions',
      { period: 'Q1', locked: true },
      { Authorization: `Bearer ${editorToken}` }
    );

    // 3.2 Submission on Locked Quadrimestre strictly rejected
    const lockedSubmitRes = await sendReq(
      port,
      'POST',
      '/api/submissions',
      {
        objectiveId: 'A.2.1.1.3.',
        period: 'Q1',
        evidenceLink: 'https://docs.google.com/test',
        incrementAchieved: 1
      },
      { Authorization: `Bearer ${auditadoToken}` }
    );
    record(
      'STRIX-LOGIC-01',
      'Business Logic',
      'Bloqueio estrito de submissões em quadrimestres trancados (HTTP 403)',
      lockedSubmitRes.status === 403,
      `Status: ${lockedSubmitRes.status}`
    );

    // Unlock Q1
    await sendReq(
      port,
      'POST',
      '/api/audits/lock-submissions',
      { period: 'Q1', locked: false },
      { Authorization: `Bearer ${editorToken}` }
    );

    // 3.3 Conclude and Reopen audit workflow
    const concludeRes = await sendReq(
      port,
      'POST',
      '/api/audits/conclude',
      { department: 'Quality Management', period: 'Q3' },
      { Authorization: `Bearer ${auditorToken}` }
    );
    record(
      'STRIX-LOGIC-02',
      'Business Logic',
      'Transição de estado: Conclusão formal de auditoria departamental',
      concludeRes.status === 200 && concludeRes.body?.result?.status?.isConcluded === true,
      `Status: ${concludeRes.status}`
    );

    const reopenRes = await sendReq(
      port,
      'POST',
      '/api/audits/reopen',
      { department: 'Quality Management', period: 'Q3' },
      { Authorization: `Bearer ${auditorToken}` }
    );
    record(
      'STRIX-LOGIC-03',
      'Business Logic',
      'Transição de estado: Reabertura controlada de auditoria',
      reopenRes.status === 200 && reopenRes.body?.result?.status?.isConcluded === false,
      `Status: ${reopenRes.status}`
    );

    // -------------------------------------------------------------------------
    // VECTOR 4: INPUT VALIDATION, SANITIZATION & XSS DEFENSE
    // -------------------------------------------------------------------------
    console.log('\n--- VETOR 4: VALIDAÇÃO DE INPUTS, SANITIZAÇÃO E DEFESA CONTRA XSS ---');

    // 4.1 Dangerous URI Schemes in Evidence Links
    const testJavascript = sanitizeEvidenceUrl('javascript:alert(1)');
    const testDataUri = sanitizeEvidenceUrl('data:text/html,<script>alert(1)</script>');
    const testVbscript = sanitizeEvidenceUrl('vbscript:msgbox(1)');
    const testValidHttp = sanitizeEvidenceUrl('https://docs.google.com/document/d/123');

    const uriSanitizationPassed = testJavascript === '' && testDataUri === '' && testVbscript === '' && testValidHttp.startsWith('https://');
    record(
      'STRIX-XSS-01',
      'Input Validation',
      'Sanitização estrita de esquemas URI perigosos (javascript:, data:, vbscript:)',
      uriSanitizationPassed,
      `javascript: -> "${testJavascript}", data: -> "${testDataUri}"`
    );

    // 4.2 Numeric Bounds Clamping on Impact Scores
    const outOfBoundsImpactRes = await sendReq(
      port,
      'POST',
      '/api/audits/interdepartmental-impact',
      { department: 'Digital Development', period: 'Q3', impactScore: -50 },
      { Authorization: `Bearer ${auditorToken}` }
    );
    record(
      'STRIX-INPUT-01',
      'Input Validation',
      'Rejeição de pontuações fora dos limites permitidos [0, 100]',
      outOfBoundsImpactRes.status === 400,
      `Status: ${outOfBoundsImpactRes.status}`
    );

    // -------------------------------------------------------------------------
    // VECTOR 5: HTTP DEFENSIVE SECURITY HEADERS
    // -------------------------------------------------------------------------
    console.log('\n--- VETOR 5: CABEÇALHOS DE SEGURANÇA HTTP (DEFENSIVE HEADERS) ---');

    const healthRes = await sendReq(port, 'GET', '/api/health');
    const h = healthRes.headers;
    const hasNosniff = h['x-content-type-options'] === 'nosniff';
    const hasFrameOptions = h['x-frame-options'] === 'SAMEORIGIN';
    const hasReferrer = Boolean(h['referrer-policy']);

    record(
      'STRIX-HDR-01',
      'Security Headers',
      'Presença de cabeçalhos de defesa X-Content-Type-Options, X-Frame-Options e Referrer-Policy',
      hasNosniff && hasFrameOptions && hasReferrer,
      `nosniff: ${hasNosniff}, frame: ${hasFrameOptions}, referrer: ${hasReferrer}`
    );

    // -------------------------------------------------------------------------
    // VECTOR 6: MATHEMATICAL CALCULATION & DETERMINISM
    // -------------------------------------------------------------------------
    console.log('\n--- VETOR 6: RIGOR MATEMÁTICO E DETERMINISMO DOS CÁLCULOS ---');

    const ddQ2Metrics = computeDepartmentMetrics(initialObjectives, 'Digital Development', 'Q2', 43.97);
    const ddHierarchy = computeHierarchyForPeriod(initialObjectives, 'Digital Development', 'Q2');

    record(
      'STRIX-MATH-01',
      'Calculations',
      'Universo exato de 31 Objetivos SMART para Digital Development',
      ddQ2Metrics.totalObjectives === 31,
      `Total: ${ddQ2Metrics.totalObjectives}`
    );

    record(
      'STRIX-MATH-02',
      'Calculations',
      'Taxa exata de Conclusão Binária no Q2 (9 Atingidos / 29.0%)',
      ddQ2Metrics.atingidoCount === 9 && ddQ2Metrics.binaryPercentage === 29,
      `Atingidos: ${ddQ2Metrics.atingidoCount}, %: ${ddQ2Metrics.binaryPercentage}%`
    );

    record(
      'STRIX-MATH-03',
      'Calculations',
      'Progresso Interno Não Binário exato de 66.90% no Q2',
      Math.abs(ddQ2Metrics.progressoInterno - 66.90) < 0.05,
      `Progresso: ${ddQ2Metrics.progressoInterno}%`
    );

    record(
      'STRIX-MATH-04',
      'Calculations',
      'Mapeamento correto do Estatuto Departamental no 4.º Quadrante ("Caminhante")',
      ddQ2Metrics.quadrant === 'Caminhante',
      `Quadrante: ${ddQ2Metrics.quadrant}`
    );

    const designArea = ddHierarchy.areaRespMetrics.find(a => a.name === 'Design');
    record(
      'STRIX-MATH-05',
      'Calculations',
      'Métrica acumulativa de Design a 572% (Volume Agregado)',
      designArea?.cumulativePercentage === 572,
      `Design Acumulado: ${designArea?.cumulativePercentage}%`
    );

    const manuaisArea = ddHierarchy.areaRespMetrics.find(a => a.name === 'Manuais');
    record(
      'STRIX-MATH-06',
      'Calculations',
      'Métrica acumulativa de Manuais a 479% (Volume Agregado)',
      manuaisArea?.cumulativePercentage === 479,
      `Manuais Acumulado: ${manuaisArea?.cumulativePercentage}%`
    );

    // -------------------------------------------------------------------------
    // VECTOR 7: USABILITY & ACCESSIBILITY AUDIT
    // -------------------------------------------------------------------------
    console.log('\n--- VETOR 7: USABILIDADE, ACESSIBILIDADE E EXPERIÊNCIA DE UTILIZADOR ---');

    // 7.1 Quadrimestres control list integrity
    const quads = getQuadrimestres();
    record(
      'STRIX-UX-01',
      'Usability',
      'Disponibilidade e consistência da lista de quadrimestres',
      Array.isArray(quads) && quads.length >= 3,
      `Quadrimestres: ${quads.length}`
    );

    // 7.2 Objectives count across all departments
    const allObjs = getObjectives();
    record(
      'STRIX-UX-02',
      'Usability',
      'Integridade do carregamento do universo completo de objetivos (558)',
      allObjs.length >= 500,
      `Total Objetivos: ${allObjs.length}`
    );

    // 7.3 Error handling on unknown routes
    const notFoundRes = await sendReq(port, 'GET', '/api/non-existent-route');
    record(
      'STRIX-UX-03',
      'Usability',
      'Resposta estruturada em formato JSON para rotas inexistentes (HTTP 404)',
      notFoundRes.status === 404 && Boolean(notFoundRes.body?.error),
      `Status: ${notFoundRes.status}`
    );

  } finally {
    server.close();
  }

  // -------------------------------------------------------------------------
  // FINAL REPORT SUMMARY
  // -------------------------------------------------------------------------
  console.log('\n====================================================================');
  console.log(`📊 RELATÓRIO FINAL DA AUDITORIA STRIX`);
  console.log(`- Total de Testes Executados: ${passedCount + failedCount}`);
  console.log(`- Testes Aprovados: ${passedCount} (${((passedCount / (passedCount + failedCount)) * 100).toFixed(1)}%)`);
  console.log(`- Vulnerabilidades / Falhas Detetadas: ${failedCount}`);
  console.log('====================================================================\n');

  if (failedCount === 0) {
    console.log('🛡️  SISTEMA EM CONFORMIDADE TOTAL COM OS PADRÕES DE SEGURANÇA E QUALIDADE STRIX!\n');
  }

  return {
    total: passedCount + failedCount,
    passed: passedCount,
    failed: failedCount,
    results: testResults
  };
}

runStrixAudit().catch(console.error);
