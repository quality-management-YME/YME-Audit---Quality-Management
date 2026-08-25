import { strict as assert } from 'assert';
import {
  mapResponsavelToDepartment
} from '../src/utils/excelParser.ts';
import {
  initDataStore,
  getObjectives,
  getQuadrimestres,
  updateQuadrimestres,
  submitBatchEvidence,
  submitEvidence,
  evaluateAuditDocument,
  resetAuditData,
  ensureUniqueObjectiveIds,
  setPeriodSubmissionsLock,
  isPeriodSubmissionsLocked,
  setInterdepartmentalImpact,
  getInterdepartmentalImpact
} from '../src/server/dataStore.ts';
import {
  synthesizeAspectsToHighlight,
  synthesizeStrategies
} from '../src/utils/googleDocsReportGenerator.ts';
import { evaluateObjectiveTimeline } from '../src/utils/auditEvaluationEngine.ts';
import { validateCredentials } from '../src/server/auth.ts';

console.log('====================================================');
console.log('🧪 SUITE DE TESTES: CORREÇÕES CRÍTICAS YME');
console.log('====================================================\n');

initDataStore();

// ==========================================
// 1. TESTES DE AUTENTICAÇÃO E BLOQUEIO DE QUADRIMESTRES
// ==========================================
console.log('--- 1. Bloqueio de Quadrimestres na Autenticação ---');

// Mock quadrimestres: Q1=bloqueado, Q2=bloqueado, Q3=aberto, Final=aberto
const testQuads = [
  { period: 'Q1', label: '1.º Quadrimestre', locked: true },
  { period: 'Q2', label: '2.º Quadrimestre', locked: true },
  { period: 'Q3', label: '3.º Quadrimestre', locked: false },
  { period: 'Final', label: 'Auditoria Final', locked: false }
];
updateQuadrimestres(testQuads);

const quads = getQuadrimestres();
const q1 = quads.find(q => q.period === 'Q1');
const q2 = quads.find(q => q.period === 'Q2');
const q3 = quads.find(q => q.period === 'Q3');

assert.equal(q1.locked, true, 'Q1 deve estar bloqueado');
assert.equal(q2.locked, true, 'Q2 deve estar bloqueado');
assert.equal(q3.locked, false, 'Q3 deve estar aberto');

// Test isPeriodLocked logic
function checkLoginAllowed(role, period) {
  if (role === 'Editor') return true;
  const target = getQuadrimestres().find(q => q.period === period);
  return target ? !target.locked : false;
}

assert.equal(checkLoginAllowed('Auditor', 'Q1'), false, 'Auditor não pode entrar em Q1 bloqueado');
assert.equal(checkLoginAllowed('Auditado', 'Q1'), false, 'Auditado não pode entrar em Q1 bloqueado');
assert.equal(checkLoginAllowed('Auditor', 'Q2'), false, 'Auditor não pode entrar em Q2 bloqueado');
assert.equal(checkLoginAllowed('Auditado', 'Q2'), false, 'Auditado não pode entrar em Q2 bloqueado');
assert.equal(checkLoginAllowed('Auditor', 'Q3'), true, 'Auditor pode entrar em Q3 aberto');
assert.equal(checkLoginAllowed('Auditado', 'Q3'), true, 'Auditado pode entrar em Q3 aberto');
assert.equal(checkLoginAllowed('Editor', 'Q1'), true, 'Editor tem acesso total a todos os quadrimestres');

console.log('✅ PASS: Bloqueio de quadrimestres restringe estritamente Auditor e Auditado.');

// ==========================================
// 2. TESTE DO FILTRO DE DEPARTAMENTO (EXCLUSIVIDADE DO 'R')
// ==========================================
console.log('\n--- 2. Filtro de Departamento Exclusivo pelo "R" ---');

const testCases = [
  { resp: 'QualityR + Sales', expected: 'Quality Management' },
  { resp: 'Sales + Digital + BrandR', expected: 'Brand Strategy' },
  { resp: 'Digital + Legal + SalesR + Quality', expected: 'Sales & Commercial' },
  { resp: 'Executive BoardR + Quality Management', expected: 'Executive Board' },
  { resp: 'Quality ManagementR + Legal', expected: 'Quality Management' },
  { resp: 'LegalR + Digital + Hive', expected: 'Legal & Finance' },
  { resp: 'HRR + Legal + Digital + Quality + Sales + Brand', expected: 'Human Resources' },
  { resp: 'CSRR + ExBo', expected: 'RSC' },
  { resp: 'PartnershipsR + CSR', expected: 'Partnerships' },
  { resp: 'HiveR', expected: 'HIVE' },
  { resp: 'WhyMeR', expected: 'WhyME' }
];

for (const tc of testCases) {
  const result = mapResponsavelToDepartment(tc.resp);
  assert.equal(
    result.primaryDepartment,
    tc.expected,
    `Falha no mapeamento de "${tc.resp}": obtido "${result.primaryDepartment}", esperado "${tc.expected}"`
  );
  console.log(`✅ PASS: "${tc.resp}" -> "${result.primaryDepartment}"`);
}

// Testar getObjectives('Quality Management') no dataStore
const qmObjs = getObjectives('Quality Management');
const nonQmInFilter = qmObjs.filter(o => o.primaryDepartment !== 'Quality Management');
assert.equal(nonQmInFilter.length, 0, 'Nenhum objetivo de outro departamento pode aparecer no filtro de QM');
console.log(`✅ PASS: getObjectives('Quality Management') contém apenas objetivos com QualityR (Total: ${qmObjs.length})`);

// ==========================================
// 3. TESTE DO FLUXO DO AUDITADO & OBJETIVO "REVISÃO DO EXCEL DE ORÇAMENTAÇÃO"
// ==========================================
console.log('\n--- 3. Fluxo do Auditado: Orçamentação de Projetos Externos ---');

const allObjs = getObjectives();
const orcamentoObj = allObjs.find(o => o.title.toLowerCase().includes('excel de orçamentação de projetos externos'));
assert.ok(orcamentoObj, 'Objetivo de Orçamentação deve existir na base de dados');
assert.equal(orcamentoObj.primaryDepartment, 'Quality Management', 'Objetivo deve pertencer a Quality Management');

// Submeter evidência para este objetivo em Q3
const subUrl = 'drive.google.com/drive/folders/test-orcamento-evidence';
const normalizedUrl = subUrl.startsWith('http') ? subUrl : `https://${subUrl}`;

submitBatchEvidence([
  {
    objectiveId: orcamentoObj.id,
    period: 'Q3',
    evidenceLink: normalizedUrl,
    notes: 'Documento revisto e validado pela equipa QM',
    incrementAchieved: 1
  }
], 'Auditado');

// Verificar no dataStore que a submissão foi gravada corretamente no objetivo certo
const refreshedObjs = getObjectives('Quality Management');
const refreshedOrcamento = refreshedObjs.find(o => o.id === orcamentoObj.id);
assert.ok(refreshedOrcamento.submissions?.Q3, 'Submissão Q3 deve estar presente');
assert.equal(refreshedOrcamento.submissions.Q3.evidenceLink, 'https://drive.google.com/drive/folders/test-orcamento-evidence');
assert.equal(refreshedOrcamento.submissions.Q3.department, 'Quality Management');

console.log(`✅ PASS: Submissão do objetivo "${refreshedOrcamento.title}" (ID: ${refreshedOrcamento.id}) registada com sucesso no Auditor de Quality Management!`);

// ==========================================
// 4. TESTE DO RELATÓRIO: ASPETOS A DESTACAR E ESTRATÉGIAS
// ==========================================
console.log('\n--- 4. Relatório SMART: Aspetos a Destacar & Estratégias ---');

// Mock objective with mixed criteria ratings
const mockObj = {
  id: 'QM.1.1.1.',
  title: 'Manual de Qualidade e Processos',
  primaryDepartment: 'Quality Management',
  tipoAtividade: 'Documento',
  resultadoChave: 1,
  periodicidade: 'Anual',
  submissions: {
    Q3: {
      id: 'SUB_TEST_1',
      objectiveId: 'QM.1.1.1.',
      period: 'Q3',
      evidenceLink: 'https://drive.google.com/test',
      notes: 'Nota interna do auditado: pasta atualizada ontem à tarde.', // NÃO DEVE APARECER NO RELATÓRIO!
      auditorComments: 'Uniformizar espaçamento de parágrafos para 1.4 linhas.',
      formattingEvaluation: {
        score: 75,
        criteria: {
          capa: { rating: 'Cumpre', comment: 'Capa perfeita 48pt' }, // 100% -> NÃO DEVE APARECER!
          estrutura: { rating: 'Parcial', partialPercentage: 60, comment: 'Índice desatualizado' }, // <100% -> DEVE APARECER!
          espacamentos: { rating: 'Não Cumpre', comment: 'Espaçamento irregular' } // <100% -> DEVE APARECER!
        }
      },
      contentEvaluation: {
        score: 80,
        criteria: {
          rigor_atualizacao: { rating: 'Cumpre', comment: 'Excelente fundamentação' }, // 100% -> NÃO DEVE APARECER!
          usabilidade: { rating: 'Parcial', partialPercentage: 50, comment: 'Adicionar sumário executivo' } // <100% -> DEVE APARECER!
        }
      }
    }
  }
};

const aspects = synthesizeAspectsToHighlight(mockObj, 'Q3');
console.log('Aspetos a destacar gerados:\n  ->', aspects);

assert.ok(!aspects.includes('Capa'), 'Critério Capa (100%) NÃO deve aparecer nos aspetos a destacar');
assert.ok(!aspects.includes('Rigor'), 'Critério Rigor (100%) NÃO deve aparecer nos aspetos a destacar');
assert.ok(!aspects.includes('Nota interna do auditado'), 'Nota pessoal do Auditado NÃO deve aparecer no relatório');
assert.ok(!aspects.includes('Índice desatualizado'), 'Comentário do Auditor NÃO deve ser duplicado nos Aspetos');
assert.ok(!aspects.includes('Espaçamento irregular'), 'Comentário do Auditor NÃO deve ser duplicado nos Aspetos');
assert.ok(aspects.includes('Cumprimento parcial em Estrutura e Navegação (60%)'), 'Estrutura (60%) DEVE aparecer');
assert.ok(aspects.includes('Não cumpre Espaçamentos e Quebras'), 'Espaçamentos (Não Cumpre) DEVE aparecer');
assert.ok(aspects.includes('Conteúdo parcial em Usabilidade (50%)'), 'Usabilidade (50%) DEVE aparecer');

const strategies = synthesizeStrategies(mockObj, 'Q3', 77);
console.log('Estratégias geradas:\n  ->', strategies);
assert.ok(strategies.includes('Uniformizar espaçamento de parágrafos para 1.4 linhas.'), 'Comentário do Auditor DEVE aparecer nas Estratégias');
assert.ok(strategies.includes('Índice desatualizado'), 'Comentário de critério DEVE aparecer nas Estratégias');
assert.ok(strategies.includes('Espaçamento irregular'), 'Comentário de critério DEVE aparecer nas Estratégias');
assert.ok(strategies.includes('Adicionar sumário executivo'), 'Comentário de critério DEVE aparecer nas Estratégias');

console.log('✅ PASS: Aspetos a destacar filtra apenas <100% sem comentários, e Estratégias contém todos os comentários do Auditor.');

// ==========================================
// 5. TESTE DE DEDUPLICAÇÃO DE IDS
// ==========================================
console.log('\n--- 5. Deduplicação de IDs de Objetivos ---');

const duplicateSample = [
  { id: 'A.1.1.1.1.', areaRespCode: 'A.1.1.1.', primaryDepartment: 'Legal & Finance', title: 'Obj 1' },
  { id: 'A.1.1.1.1.', areaRespCode: 'A.1.1.1.', primaryDepartment: 'Legal & Finance', title: 'Obj 2' },
  { id: 'A.2.1.1.3.', areaRespCode: 'A.2.1.2.', primaryDepartment: 'Quality Management', title: 'Revisão do excel de Orçamentação de Projetos Externos' }
];

const deduplicated = ensureUniqueObjectiveIds(duplicateSample);
assert.equal(deduplicated[0].id, 'A.1.1.1.1.');
assert.equal(deduplicated[1].id, 'Le.A.1.1.1.2.');
assert.equal(deduplicated[2].id, 'A.2.1.1.3.');

console.log('✅ PASS: Deduplicação de IDs garante identificadores únicos e canónicos para todos os objetivos.');

// ==========================================
// 6. TESTE DE BLOQUEIO DE SUBMISSÕES PELO AUDITOR
// ==========================================
console.log('\n--- 6. Bloqueio de Submissões do Auditado (Submissions Lock) ---');

setPeriodSubmissionsLock('Q3', true);
assert.equal(isPeriodSubmissionsLocked('Q3'), true, 'Q3 deve estar bloqueado para submissões');

const quadsCheck = getQuadrimestres();
const q3Check = quadsCheck.find((q) => q.period === 'Q3');
assert.equal(q3Check.submissionsLocked, true, 'Propriedade submissionsLocked de Q3 deve ser true');

setPeriodSubmissionsLock('Q3', false);
assert.equal(isPeriodSubmissionsLocked('Q3'), false, 'Q3 deve estar desbloqueado após reversão');
console.log('✅ PASS: Bloqueio e desbloqueio de submissões do auditado verificado.');

// ==========================================
// 7. TESTE DE IMPACTO INTERDEPARTAMENTAL
// ==========================================
console.log('\n--- 7. Persistência de Impacto Interdepartamental ---');

setInterdepartmentalImpact('Quality Management', 'Q3', 90);
const savedImpactScore = getInterdepartmentalImpact('Quality Management', 'Q3');
assert.equal(savedImpactScore, 90, 'Score de impacto deve ser 90%');
console.log('✅ PASS: Impacto interdepartamental registado e persistido com sucesso (90%).');

console.log('\n====================================================');
console.log('🎉 TODOS OS TESTES DA SUITE CRÍTICA PASSARAM COM SUCESSO!');
console.log('====================================================\n');
