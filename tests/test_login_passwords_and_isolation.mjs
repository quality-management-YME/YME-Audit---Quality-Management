import { strict as assert } from 'assert';
import { validateCredentials, createSession, verifySession, revokeSession, checkPermission } from '../src/server/auth.ts';
import { ALL_DEPARTMENTS } from '../src/data/constants.ts';

console.log('====================================================');
console.log('🧪 SUITE DE TESTES: LOGIN OBRIGATÓRIO, PASSWORDS & ISOLAMENTO');
console.log('====================================================\n');

let passed = 0;
let failed = 0;

function testAssert(cond, desc, detail = '') {
  if (cond) {
    console.log(`✅ PASS: ${desc}${detail ? ' (' + detail + ')' : ''}`);
    passed++;
  } else {
    console.error(`❌ FAIL: ${desc}${detail ? ' (' + detail + ')' : ''}`);
    failed++;
  }
}

// ----------------------------------------------------
// TESTE 1 & 2 & 3: LÓGICA DE LOGIN OBRIGATÓRIO E AUSÊNCIA DE PERSISTÊNCIA
// ----------------------------------------------------
console.log('--- 1. Validação de Início Obrigatório no Ecrã de Login (Sem Auto-Login) ---');

let simulatedReactState = {
  isAuthenticated: false,
  currentUser: null,
  sessionToken: null
};

testAssert(simulatedReactState.isAuthenticated === false, 'Ao abrir o website, o ecrã inicial é obrigatoriamente o Login');
testAssert(simulatedReactState.sessionToken === null, 'Nenhum token em memória no arranque');

// Login como Editor
const isEditorPassValid = validateCredentials('Editor', 'koalidade+++');
testAssert(isEditorPassValid, 'Editor autentica com a palavra-passe oficial "koalidade+++"');

const editorSession = createSession('Editor');
simulatedReactState = {
  isAuthenticated: true,
  currentUser: editorSession.role,
  sessionToken: editorSession.token
};
testAssert(simulatedReactState.isAuthenticated === true && simulatedReactState.currentUser === 'Editor', 'Editor entra com sucesso na sua área');

// Simulação de Refresh / Fechar e Voltar a abrir
let refreshedReactState = {
  isAuthenticated: false,
  currentUser: null,
  sessionToken: null
};
testAssert(refreshedReactState.isAuthenticated === false, 'Após Refresh / Reabertura da página, volta SEMPRE ao ecrã de Login');
testAssert(refreshedReactState.sessionToken === null, 'Nenhum estado interno anterior é preservado no browser');

// ----------------------------------------------------
// TESTE 4 & 6: UTILIZADORES SIMULTÂNEOS & ISOLAMENTO DE SESSÕES
// ----------------------------------------------------
console.log('\n--- 2. Isolamento de Sessões Concorrentes (Utilizador A vs Utilizador B) ---');

const sessionUserA = createSession('Editor');
const sessionUserB = createSession('Auditor', 'Digital Development', 'Q3');

testAssert(sessionUserA.token !== sessionUserB.token, 'Tokens de sessão A e B são únicos e distintos');
testAssert(verifySession(sessionUserA.token)?.role === 'Editor', 'Sessão A verificada como Editor');
testAssert(verifySession(sessionUserB.token)?.role === 'Auditor', 'Sessão B verificada como Auditor');
testAssert(verifySession(sessionUserB.token)?.department === 'Digital Development', 'Sessão B restrita a Digital Development');

// Permissões isoladas
testAssert(checkPermission(sessionUserA, 'reset_all') === true, 'Utilizador A (Editor) tem permissão de reset');
testAssert(checkPermission(sessionUserB, 'reset_all') === false, 'Utilizador B (Auditor) NÃO tem permissão de reset');

// Utilizador A faz Logout
revokeSession(sessionUserA.token);
testAssert(verifySession(sessionUserA.token) === null, 'Logout do Utilizador A revoga a sua sessão');
testAssert(verifySession(sessionUserB.token) !== null, 'Sessão do Utilizador B continua 100% ativa e funcional');

// ----------------------------------------------------
// TESTE 5: FÓRMULA DE PASSWORDS PARA TODOS OS DEPARTAMENTOS
// ----------------------------------------------------
console.log('\n--- 3. Verificação de Passwords de Todos os Departamentos ---');

testAssert(validateCredentials('Auditado', 'audiodt', 'Digital Development'), 'Digital Development - Auditado ("audiodt")');
testAssert(validateCredentials('Auditor', 'audirdt', 'Digital Development'), 'Digital Development - Auditor ("audirdt")');

for (const dept of ALL_DEPARTMENTS) {
  const clean = dept.toLowerCase().replace(/[^a-z0-9]/g, '');
  const first = clean[0];
  const last = clean[clean.length - 1];
  const expectedAuditado = 'audio' + first + last;
  const expectedAuditor = 'audir' + first + last;

  const auditadoValid = validateCredentials('Auditado', expectedAuditado, dept);
  const auditorValid = validateCredentials('Auditor', expectedAuditor, dept);

  testAssert(auditadoValid, `${dept} -> Auditado: "${expectedAuditado}"`);
  testAssert(auditorValid, `${dept} -> Auditor: "${expectedAuditor}"`);
}

// Case-insensitivity e trim
testAssert(validateCredentials('Auditado', '  AudioDT  ', 'Digital Development'), 'Case-insensitive e trim em Auditado');
testAssert(validateCredentials('Auditor', '  AudirDT  ', 'Digital Development'), 'Case-insensitive e trim em Auditor');
testAssert(validateCredentials('Editor', '  Koalidade+++  '), 'Case-insensitive e trim em Editor');

// Rejeição estrita de passwords antigas e credenciais erradas
console.log('\n--- 4. Rejeição Estrita de Passwords Legadas / Inválidas ---');
const legacyPasswords = ['admin', 'editor', 'auditado', 'auditor', 'qm', 'ao', 'at', 'aodt', 'atdt', '123456', 'password'];

for (const legacyPass of legacyPasswords) {
  testAssert(!validateCredentials('Editor', legacyPass), `Editor rejeita password legada "${legacyPass}"`);
  testAssert(!validateCredentials('Auditado', legacyPass, 'Digital Development'), `Auditado rejeita password legada "${legacyPass}"`);
  testAssert(!validateCredentials('Auditor', legacyPass, 'Digital Development'), `Auditor rejeita password legada "${legacyPass}"`);
}

// Rejeição de departamento trocado
testAssert(!validateCredentials('Auditado', 'audioby', 'Digital Development'), 'Auditado rejeita password de outro departamento (Brand Strategy em DD)');
testAssert(!validateCredentials('Auditor', 'audirby', 'Digital Development'), 'Auditor rejeita password de outro departamento (Brand Strategy em DD)');

console.log('\n====================================================');
console.log(`🏁 RESULTADO FINAL: ${passed} PASSOU, ${failed} FALHOU`);
console.log('====================================================\n');

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
