import http from 'node:http';
import { handleApiRequest } from '../src/server/apiRouter.ts';
import { initDataStore, getObjectives, resetAllData } from '../src/server/dataStore.ts';

function createServer() {
  return http.createServer(async (req, res) => {
    try {
      const handled = await handleApiRequest(req, res);
      if (!handled) {
        res.statusCode = 404;
        res.end(JSON.stringify({ error: 'Not found' }));
      }
    } catch (err) {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: err.message }));
    }
  });
}

function sendReq(port, method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const reqHeaders = { 'Content-Type': 'application/json', ...headers };
    const req = http.request({ hostname: '127.0.0.1', port, path, method, headers: reqHeaders }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        let parsed = {};
        try { parsed = JSON.parse(data || '{}'); } catch { parsed = { raw: data }; }
        resolve({ status: res.statusCode, body: parsed });
      });
    });
    req.on('error', reject);
    if (body) req.write(typeof body === 'string' ? body : JSON.stringify(body));
    req.end();
  });
}

async function runTest() {
  console.log('====================================================================');
  console.log('🧪 TESTE E2E: FLUXO DE EVIDÊNCIAS & COMENTÁRIOS NA AUDITORIA DE METAS DIRETAS');
  console.log('====================================================================\n');

  initDataStore();
  const server = createServer();
  await new Promise((res) => server.listen(0, '127.0.0.1', res));
  const port = server.address().port;

  try {
    // 1. Login Auditado
    const loginAuditadoRes = await sendReq(port, 'POST', '/api/auth/login', {
      role: 'Auditado',
      department: 'Digital Development',
      period: 'Q3',
      password: 'audiodt'
    });
    const auditadoToken = loginAuditadoRes.body?.session?.token;
    console.log('1. Login Auditado:', loginAuditadoRes.status === 200 ? '✅ OK' : '❌ Falhou');

    // 2. Login Auditor
    const loginAuditorRes = await sendReq(port, 'POST', '/api/auth/login', {
      role: 'Auditor',
      department: 'Digital Development',
      period: 'Q3',
      password: 'audirdt'
    });
    const auditorToken = loginAuditorRes.body?.session?.token;
    console.log('2. Login Auditor:', loginAuditorRes.status === 200 ? '✅ OK' : '❌ Falhou');

    // Find a Direct Goal Activity for Digital Development
    const allObjs = getObjectives('Digital Development');
    const directGoalObj = allObjs.find((o) => o.tipoAtividade === 'Atividade') || allObjs[0];
    const docObj = allObjs.find((o) => o.tipoAtividade === 'Documento') || allObjs[1];

    console.log(`\n🎯 Objetivo de Meta Direta Selecionado: [${directGoalObj.id}] "${directGoalObj.title}"`);
    console.log(`📄 Objetivo de Documento Selecionado: [${docObj.id}] "${docObj.title}"`);

    // 3. Auditado submete evidência COM comentário para a Meta Direta
    const evidenceLinkDirect = 'https://docs.google.com/spreadsheets/d/test-meta-direta-evidence';
    const notesDirect = 'Comprovativo de conclusão da meta direta Q3 — Executado com sucesso.';
    
    const submitDirectRes = await sendReq(
      port,
      'POST',
      '/api/submissions',
      {
        objectiveId: directGoalObj.id,
        period: 'Q3',
        evidenceLink: evidenceLinkDirect,
        notes: notesDirect,
        incrementAchieved: 1
      },
      { Authorization: `Bearer ${auditadoToken}` }
    );
    console.log('3. Submissão de Meta Direta com comentário pelo Auditado:', submitDirectRes.status === 200 ? '✅ OK' : '❌ Falhou');

    // 4. Auditado submete evidência SEM comentário para outro item
    const docEvidenceLink = 'https://docs.google.com/document/d/test-doc-evidence';
    const submitDocRes = await sendReq(
      port,
      'POST',
      '/api/submissions',
      {
        objectiveId: docObj.id,
        period: 'Q3',
        evidenceLink: docEvidenceLink,
        notes: '', // Sem comentário
        incrementAchieved: 1
      },
      { Authorization: `Bearer ${auditadoToken}` }
    );
    console.log('4. Submissão de Documento sem comentário pelo Auditado:', submitDocRes.status === 200 ? '✅ OK' : '❌ Falhou');

    // 5. Auditor recupera objetivos
    const getAuditorObjsRes = await sendReq(port, 'GET', '/api/objectives?department=Digital%20Development', null, {
      Authorization: `Bearer ${auditorToken}`
    });
    const retrievedObjs = getAuditorObjsRes.body?.objectives || [];
    console.log('5. Auditor consulta objetivos da API:', getAuditorObjsRes.status === 200 ? `✅ ${retrievedObjs.length} recebidos` : '❌ Falhou');

    // 6. Validar dados da Meta Direta
    const retrievedDirect = retrievedObjs.find((o) => o.id === directGoalObj.id);
    const directSub = retrievedDirect?.submissions?.['Q3'];

    const linkMatches = directSub?.evidenceLink === evidenceLinkDirect;
    const notesMatches = directSub?.notes === notesDirect;
    console.log(`\n📋 Verificação Meta Direta [${directGoalObj.id}]:`);
    console.log(`  - Link guardado e devolvido: ${linkMatches ? '✅' : '❌'} (${directSub?.evidenceLink})`);
    console.log(`  - Comentário guardado e devolvido: ${notesMatches ? '✅' : '❌'} ("${directSub?.notes}")`);

    // 7. Validar dados do Documento
    const retrievedDoc = retrievedObjs.find((o) => o.id === docObj.id);
    const docSub = retrievedDoc?.submissions?.['Q3'];
    const docLinkMatches = docSub?.evidenceLink === docEvidenceLink;
    const docNotesEmpty = docSub?.notes === '';
    console.log(`\n📋 Verificação Documento [${docObj.id}]:`);
    console.log(`  - Link guardado e devolvido: ${docLinkMatches ? '✅' : '❌'} (${docSub?.evidenceLink})`);
    console.log(`  - Comentário vazio tratado: ${docNotesEmpty ? '✅' : '❌'} ("${docSub?.notes}")`);

    if (linkMatches && notesMatches && docLinkMatches && docNotesEmpty) {
      console.log('\n====================================================================');
      console.log('🎉 TODOS OS TESTES DE FLUXO DE DADOS E APRESENTAÇÃO PASSARAM A 100%!');
      console.log('====================================================================\n');
    } else {
      console.error('\n❌ Algumas validações falharam.');
      process.exit(1);
    }
  } finally {
    server.close();
  }
}

runTest().catch((err) => {
  console.error(err);
  process.exit(1);
});
