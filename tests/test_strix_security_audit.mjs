import assert from 'node:assert';
import http from 'node:http';

console.log('====================================================');
console.log('🛡️ STRIX DYNAMIC SECURITY & PENETRATION AUDIT SUITE');
console.log('====================================================\n');

function request(method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const reqHeaders = {
      'Content-Type': 'application/json',
      ...headers
    };
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: 3000,
        path,
        method,
        headers: reqHeaders
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(data || '{}'), raw: data });
          } catch {
            resolve({ status: res.statusCode, headers: res.headers, body: data, raw: data });
          }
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
  const findings = [];

  console.log('--- 1. Login & Token Extraction ---');
  // Login as Auditado (Quality Management)
  const auditadoLogin = await request('POST', '/api/auth/login', {
    role: 'Auditado',
    department: 'Quality Management',
    period: 'Q3',
    password: 'audioqt'
  });
  assert.equal(auditadoLogin.status, 200, 'Auditado login must succeed');
  const auditadoToken = auditadoLogin.body.session.token;

  // Login as Auditor (Quality Management)
  const auditorLogin = await request('POST', '/api/auth/login', {
    role: 'Auditor',
    department: 'Quality Management',
    period: 'Q3',
    password: 'audirqt'
  });
  assert.equal(auditorLogin.status, 200, 'Auditor login must succeed');
  const auditorToken = auditorLogin.body.session.token;

  // Login as Editor
  const editorLogin = await request('POST', '/api/auth/login', {
    role: 'Editor',
    period: 'Q3',
    password: 'koalidade+++'
  });
  assert.equal(editorLogin.status, 200, 'Editor login must succeed');
  const editorToken = editorLogin.body.session.token;

  console.log('✅ Tokens extracted for Auditado, Auditor, and Editor.');

  // =========================================================================
  // TEST 1: IDOR in Batch Evidence Submission (Cross-Department Submission)
  // =========================================================================
  console.log('\n--- TEST 1: IDOR / Cross-Department Batch Submission ---');
  // Quality Management Auditado attempts to submit evidence for an Executive Board objective (EB.A.2.1.1.3.)
  const idorBatchRes = await request(
    'POST',
    '/api/submissions/batch',
    {
      submissions: [
        {
          objectiveId: 'EB.A.2.1.1.3.',
          period: 'Q3',
          department: 'Executive Board', // targeting another department!
          evidenceLink: 'https://evil.com/fake-evidence',
          notes: 'Injected by Quality Management Auditado',
          incrementAchieved: 1
        }
      ]
    },
    { Authorization: `Bearer ${auditadoToken}` }
  );

  if (idorBatchRes.status === 200) {
    findings.push({
      id: 'STRIX-VULN-01',
      title: 'IDOR / Cross-Department Evidence Injection in Batch Submissions',
      severity: 'High',
      location: 'src/server/apiRouter.ts (POST /api/submissions/batch)',
      description: 'Auditado from Quality Management can submit evidence on behalf of other departments (e.g. Executive Board) because batch endpoint does not validate that all submitted objectives belong to session.department.',
      exploited: true,
      poc: `POST /api/submissions/batch with Authorization: Bearer <Auditado_QM> and objectiveId for Executive Board succeeds.`
    });
    console.log('❌ VULNERABILITY CONFIRMED: STRIX-VULN-01 (IDOR in Batch Submission)');
  } else {
    console.log('✅ PASS: Batch submission strictly validates department ownership.');
  }

  // =========================================================================
  // TEST 2: Broken Access Control on Interdepartmental Impact Score
  // =========================================================================
  console.log('\n--- TEST 2: Broken Access Control on Gamification Impact Score ---');
  // Unauthenticated user attempts to set interdepartmental impact
  const unauthImpactRes = await request('POST', '/api/audits/interdepartmental-impact', {
    department: 'Digital Development',
    period: 'Q3',
    impactScore: 95
  });

  if (unauthImpactRes.status === 200) {
    findings.push({
      id: 'STRIX-VULN-02',
      title: 'Missing Authentication & Authorization on Interdepartmental Impact Score',
      severity: 'High',
      location: 'src/server/apiRouter.ts (POST /api/audits/interdepartmental-impact)',
      description: 'Unauthenticated callers can tamper with department gamification scores and coordinates arbitrarily.',
      exploited: true,
      poc: `POST /api/audits/interdepartmental-impact with no Authorization header successfully modified Digital Development impact to 95%.`
    });
    console.log('❌ VULNERABILITY CONFIRMED: STRIX-VULN-02 (Unauthenticated Impact Manipulation)');
  } else {
    console.log('✅ PASS: Gamification impact endpoint requires authentication and Auditor/Editor privileges.');
  }

  // =========================================================================
  // TEST 3: Parameter Tampering & Boundary Violations (Negative / Huge Numbers)
  // =========================================================================
  console.log('\n--- TEST 3: Business Logic / Parameter Boundary Tampering ---');
  const boundaryImpactRes = await request('POST', '/api/audits/interdepartmental-impact', {
    department: 'Digital Development',
    period: 'Q3',
    impactScore: -999
  }, { Authorization: `Bearer ${auditorToken}` });

  if (boundaryImpactRes.status === 200) {
    findings.push({
      id: 'STRIX-VULN-03',
      title: 'Lack of Numeric Boundary Validation on Impact Scores and Metrics',
      severity: 'Medium',
      location: 'src/server/apiRouter.ts & dataStore.ts',
      description: 'Endpoint accepts out-of-range numbers (-999 or >100) causing calculation distortions and negative percentages in dashboard and reports.',
      exploited: true,
      poc: `POST /api/audits/interdepartmental-impact with impactScore: -999 succeeded without range validation.`
    });
    console.log('❌ VULNERABILITY CONFIRMED: STRIX-VULN-03 (Negative / Out-of-bounds impact score)');
  } else {
    console.log('✅ PASS: Input bounds clamped or rejected.');
  }

  // =========================================================================
  // TEST 4: Stored XSS / Unsafe URI Schemes in Evidence Links
  // =========================================================================
  console.log('\n--- TEST 4: Stored XSS / Unsafe URI Scheme Injection ---');
  const xssSubmitRes = await request('POST', '/api/submissions', {
    objectiveId: 'A.2.1.1.3.',
    period: 'Q3',
    evidenceLink: 'javascript:alert(document.cookie)',
    notes: '<script>alert("xss")</script>',
    incrementAchieved: 1
  }, { Authorization: `Bearer ${auditadoToken}` });

  if (xssSubmitRes.status === 200 && xssSubmitRes.body.objective?.submissions?.['Q3']?.evidenceLink?.startsWith('javascript:')) {
    findings.push({
      id: 'STRIX-VULN-04',
      title: 'Stored XSS via Dangerous URI Schemes (javascript:/data:) in Evidence Links',
      severity: 'High',
      location: 'src/server/dataStore.ts & src/components/AuditorView.tsx',
      description: 'Evidence links allow javascript: and data: schemes. When rendered in the Auditor UI as clickable links, clicking them executes arbitrary JavaScript in the context of the Auditor.',
      exploited: true,
      poc: `Submitted evidenceLink: "javascript:alert(document.cookie)" stored and returned without protocol sanitization.`
    });
    console.log('❌ VULNERABILITY CONFIRMED: STRIX-VULN-04 (Stored XSS via javascript: URI)');
  } else {
    console.log('✅ PASS: Evidence links sanitized to http/https only.');
  }

  // =========================================================================
  // TEST 5: Broken Access Control on Report Generation & PDF Streaming
  // =========================================================================
  console.log('\n--- TEST 5: Unauthenticated Access to Report Generation ---');
  const unauthReportRes = await request('POST', '/api/reports/generate-google-doc', {
    department: 'Quality Management',
    period: 'Q3',
    year: 2026
  });

  if (unauthReportRes.status === 200) {
    findings.push({
      id: 'STRIX-VULN-05',
      title: 'Missing Authentication on Google Docs Report Generator',
      severity: 'Medium',
      location: 'src/server/apiRouter.ts (POST /api/reports/generate-google-doc)',
      description: 'Unauthenticated users can trigger Google Drive document generation and template duplication.',
      exploited: true,
      poc: `POST /api/reports/generate-google-doc with no credentials triggered document creation.`
    });
    console.log('❌ VULNERABILITY CONFIRMED: STRIX-VULN-05 (Unauthenticated Report Generation)');
  } else {
    console.log('✅ PASS: Report generation protected.');
  }

  // =========================================================================
  // TEST 6: Missing Security Headers & Clickjacking Protection
  // =========================================================================
  console.log('\n--- TEST 6: HTTP Security Headers Audit ---');
  const healthRes = await request('GET', '/api/health');
  const headers = healthRes.headers;
  const missingHeaders = [];
  if (!headers['x-frame-options'] && !headers['content-security-policy']) missingHeaders.push('X-Frame-Options / CSP (Clickjacking)');
  if (!headers['x-content-type-options']) missingHeaders.push('X-Content-Type-Options: nosniff');
  if (!headers['referrer-policy']) missingHeaders.push('Referrer-Policy');

  if (missingHeaders.length > 0) {
    findings.push({
      id: 'STRIX-VULN-06',
      title: 'Missing Standard HTTP Security Headers',
      severity: 'Low',
      location: 'server.ts',
      description: `Express server does not set defensive security headers: ${missingHeaders.join(', ')}.`,
      exploited: true,
      poc: `GET /api/health returned no X-Frame-Options or X-Content-Type-Options headers.`
    });
    console.log(`❌ VULNERABILITY CONFIRMED: STRIX-VULN-06 (Missing: ${missingHeaders.join(', ')})`);
  } else {
    console.log('✅ PASS: Security headers present.');
  }

  // =========================================================================
  // TEST 7: Business Logic - Submission on Locked Quadrimestre
  // =========================================================================
  console.log('\n--- TEST 7: Business Logic - Submission on Locked Quadrimestre ---');
  // First lock Q1 as Editor
  await request('POST', '/api/audits/lock-submissions', { period: 'Q1', locked: true }, { Authorization: `Bearer ${editorToken}` });
  
  // Attempt to submit evidence to Q1 as Auditado
  const lockedSubmitRes = await request('POST', '/api/submissions', {
    objectiveId: 'A.2.1.1.3.',
    period: 'Q1',
    evidenceLink: 'https://docs.google.com/test',
    incrementAchieved: 1
  }, { Authorization: `Bearer ${auditadoToken}` });

  if (lockedSubmitRes.status === 403) {
    console.log('✅ PASS: Submissions on locked quadrimestres are strictly rejected with HTTP 403.');
  } else {
    findings.push({
      id: 'STRIX-VULN-07',
      title: 'Bypass of Submissions Lock on Locked Quadrimestre',
      severity: 'Critical',
      location: 'src/server/apiRouter.ts (POST /api/submissions)',
      description: 'Auditado can bypass the submissions lock and write evidence into a locked quadrimestre.',
      exploited: true,
      poc: `POST /api/submissions for locked Q1 returned HTTP ${lockedSubmitRes.status} instead of 403.`
    });
    console.log('❌ VULNERABILITY CONFIRMED: STRIX-VULN-07');
  }

  // =========================================================================
  // TEST 8: Business Logic - Audit Evaluation on Locked Quadrimestre
  // =========================================================================
  console.log('\n--- TEST 8: Business Logic - Evaluation on Admin-Locked Quadrimestre ---');
  // Set Quadrimestre Q1 locked in admin settings
  await request('PUT', '/api/quadrimestres', {
    quadrimestres: [
      { id: 'Q1', period: 'Q1', label: '1º Quadrimestre', locked: true, active: true, submissionsLocked: true },
      { id: 'Q2', period: 'Q2', label: '2º Quadrimestre', locked: false, active: true, submissionsLocked: false },
      { id: 'Q3', period: 'Q3', label: '3º Quadrimestre', locked: false, active: true, submissionsLocked: false }
    ]
  }, { Authorization: `Bearer ${editorToken}` });

  const lockedEvalRes = await request('POST', '/api/audits/evaluate', {
    objectiveId: 'A.2.1.1.3.',
    period: 'Q1',
    finalScore: 100
  }, { Authorization: `Bearer ${auditorToken}` });

  if (lockedEvalRes.status === 403) {
    console.log('✅ PASS: Evaluation on admin-locked quadrimestre is strictly rejected with HTTP 403.');
  } else {
    findings.push({
      id: 'STRIX-VULN-08',
      title: 'Bypass of Admin Quadrimestre Lock in Auditor Evaluation',
      severity: 'High',
      location: 'src/server/apiRouter.ts (POST /api/audits/evaluate)',
      description: 'Auditor can evaluate objectives in an admin-locked quadrimestre.',
      exploited: true,
      poc: `POST /api/audits/evaluate for locked Q1 returned HTTP ${lockedEvalRes.status}.`
    });
    console.log('❌ VULNERABILITY CONFIRMED: STRIX-VULN-08');
  }

  // Restore Quadrimestres to unlocked
  await request('PUT', '/api/quadrimestres', {
    quadrimestres: [
      { id: 'Q1', period: 'Q1', label: '1º Quadrimestre', locked: false, active: true, submissionsLocked: false },
      { id: 'Q2', period: 'Q2', label: '2º Quadrimestre', locked: false, active: true, submissionsLocked: false },
      { id: 'Q3', period: 'Q3', label: '3º Quadrimestre', locked: false, active: true, submissionsLocked: false }
    ]
  }, { Authorization: `Bearer ${editorToken}` });

  console.log('\n====================================================');
  console.log(`🔍 STRIX AUDIT COMPLETE: ${findings.length} VULNERABILITIES IDENTIFIED`);
  console.log('====================================================\n');
  return findings;
}

runStrixAudit().then((findings) => {
  console.log(JSON.stringify(findings, null, 2));
}).catch(console.error);
