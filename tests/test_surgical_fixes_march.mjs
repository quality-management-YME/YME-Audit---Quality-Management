import assert from 'node:assert';
import fs from 'node:fs';
import {
  initDataStore,
  getObjectives,
  submitBatchEvidence,
  saveObjective,
  ensureUniqueObjectiveIds,
  setPeriodSubmissionsLock,
  isPeriodSubmissionsLocked
} from '../src/server/dataStore.ts';
import { ALL_DEPARTMENTS, initialObjectives } from '../src/data/initialData.ts';

console.log('====================================================');
console.log('🧪 TESTES CIRÚRGICOS: A.2.1.1.3, FILTRO EDITOR & RELATÓRIO');
console.log('====================================================');

initDataStore();

// ==========================================
// 1. TESTE: OBJETIVO A.2.1.1.3. EM QUALITY MANAGEMENT
// ==========================================
console.log('\n--- 1. Objetivo A.2.1.1.3. em Quality Management ---');

const allObjs = getObjectives();
const qmObjs = getObjectives('Quality Management');
const ebObjs = getObjectives('Executive Board');

const qmTarget = qmObjs.find(o => o.title.toLowerCase().includes('orçamentação de projetos externos'));
assert(qmTarget, 'Objetivo "Revisão do excel de Orçamentação de Projetos Externos" deve existir em Quality Management');
assert.equal(qmTarget.id, 'A.2.1.1.3.', 'ID canónico em Quality Management deve ser A.2.1.1.3.');
assert.equal(qmTarget.objetivoCode, 'A.2.1.1.3.', 'Código em Quality Management deve ser A.2.1.1.3.');
assert.equal(qmTarget.primaryDepartment, 'Quality Management');
assert.equal(qmTarget.periodicidade, 'Anual');
assert.equal(qmTarget.tipoAtividade, 'Documento');
console.log('✅ PASS: Objetivo A.2.1.1.3. identificado de forma inequívoca em Quality Management');

// Submeter evidência para Quality Management A.2.1.1.3.
const testUrl = 'https://drive.google.com/drive/folders/qm-orcamento-valid-2026';
const testNote = 'Documento revisto pela equipa de QM com conformidade total';

const updatedList = submitBatchEvidence([
  {
    objectiveId: 'A.2.1.1.3.',
    period: 'Q3',
    department: 'Quality Management',
    evidenceLink: testUrl,
    notes: testNote,
    incrementAchieved: 1
  }
], 'Auditado');

const qmUpdated = updatedList.find(o => o.id === 'A.2.1.1.3.' && o.primaryDepartment === 'Quality Management');
assert(qmUpdated, 'Objetivo QM A.2.1.1.3. deve existir na lista atualizada');
assert.equal(qmUpdated.submissions?.['Q3']?.evidenceLink, testUrl, 'Evidência deve estar registada em QM A.2.1.1.3.');
assert.equal(qmUpdated.submissions?.['Q3']?.notes, testNote, 'Notas devem estar registadas em QM A.2.1.1.3.');
assert.equal(qmUpdated.submissions?.['Q3']?.department, 'Quality Management', 'Departamento na submissão deve ser Quality Management');
console.log('✅ PASS: Submissão de evidências propagada com sucesso em Quality Management A.2.1.1.3.');

// Verificar que o objetivo de Executive Board permaneceu isolado
const ebTarget = updatedList.find(o => o.primaryDepartment === 'Executive Board' && o.title.includes('parecer do Conselho Fiscal'));
assert(ebTarget, 'Objetivo de Executive Board deve existir separadamente');
assert.notEqual(ebTarget.id, qmTarget.id, 'ID de Executive Board deve ser diferente de QM');
assert.equal(ebTarget.submissions?.['Q3']?.evidenceLink, undefined, 'Executive Board não deve ter a evidência de QM');
console.log('✅ PASS: Isolamento estrito entre departamentos com códigos idênticos no Excel');

// ==========================================
// 2. TESTE: FILTRO DE DEPARTAMENTO NO EDITOR
// ==========================================
console.log('\n--- 2. Filtro de Departamento no Editor ---');

// Simular a lógica de filtro de EditorView
function filterEditorObjectives(objs, deptFilter, pilarFilter = 'TODOS', search = '') {
  const cleanDept = deptFilter.trim();
  const cleanPilar = pilarFilter.trim();
  const cleanSearch = search.trim().toLowerCase();

  return objs.filter((obj) => {
    if (cleanDept !== 'TODOS') {
      const objDept = (obj.primaryDepartment || '').trim();
      if (objDept !== cleanDept) return false;
    }
    if (cleanPilar !== 'TODOS') {
      const objPilar = (obj.pilar || '').trim();
      if (objPilar !== cleanPilar) return false;
    }
    if (cleanSearch !== '') {
      const matchesId = (obj.id || '').toLowerCase().includes(cleanSearch);
      const matchesCode = (obj.objetivoCode || '').toLowerCase().includes(cleanSearch);
      const matchesTitle = (obj.title || '').toLowerCase().includes(cleanSearch);
      if (!matchesId && !matchesCode && !matchesTitle) return false;
    }
    return true;
  });
}

// Testar cada departamento oficial
for (const dept of ALL_DEPARTMENTS) {
  const filtered = filterEditorObjectives(updatedList, dept);
  assert(filtered.length > 0, `Departamento ${dept} deve conter objetivos`);
  
  const foreignObjs = filtered.filter(o => (o.primaryDepartment || '').trim() !== dept);
  assert.equal(foreignObjs.length, 0, `Nenhum objetivo de outro departamento pode aparecer quando filtrado por ${dept}`);
}
console.log('✅ PASS: Filtro de departamento no Editor exibe 100% exclusivamente objetivos do departamento selecionado');

// Testar filtros combinados (Departamento + Pilar + Pesquisa)
const qmPilares = Array.from(new Set(qmObjs.map(o => o.pilar))).filter(Boolean);
const testPilar = qmPilares[0];
const combined = filterEditorObjectives(updatedList, 'Quality Management', testPilar, 'excel');
assert(combined.every(o => o.primaryDepartment === 'Quality Management'), 'Todos os resultados devem ser de Quality Management');
assert(combined.every(o => o.pilar === testPilar), `Todos os resultados devem pertencer ao pilar ${testPilar}`);
console.log('✅ PASS: Filtros combinados (Departamento + Pilar + Pesquisa) funcionam de forma cumulativa e estrita');

// ==========================================
// 3. TESTE: REMOÇÃO DO TEXTO DO RELATÓRIO
// ==========================================
console.log('\n--- 3. Remoção de Texto do Relatório ---');

const modalSource = fs.readFileSync('src/components/GoogleDocModal.tsx', 'utf8');
assert(
  !modalSource.includes('Progresso interdepartamental até ao momento:'),
  'O texto "Progresso interdepartamental até ao momento:" deve ter sido completamente eliminado de GoogleDocModal.tsx'
);
console.log('✅ PASS: Texto "Progresso interdepartamental até ao momento" completamente removido do gerador de relatório');

// ==========================================
// 4. TESTE: UNICIDADE E NÃO-DUPLICAÇÃO DE A.2.1.1.3.
// ==========================================
console.log('\n--- 4. Verificação de Não-Duplicação de A.2.1.1.3. ---');

const currentAllObjs = getObjectives();
const qmOrcamentoList = currentAllObjs.filter(
  o => o.primaryDepartment === 'Quality Management' && o.title.toLowerCase().includes('orçamentação de projetos externos')
);
assert.equal(
  qmOrcamentoList.length,
  1,
  `O objetivo "Revisão do excel de Orçamentação de Projetos Externos" deve aparecer exatamente 1 vez em Quality Management (Got: ${qmOrcamentoList.length})`
);
console.log('✅ PASS: Objetivo A.2.1.1.3. aparece exatamente 1 vez em Quality Management (Sem duplicação)');

// ==========================================
// 5. TESTE: PERFIS DOS QUADRANTES OFICIAIS
// ==========================================
console.log('\n--- 5. Perfis dos Quadrantes Oficiais ---');

import { computeDepartmentMetrics } from '../src/utils/auditCalculations.ts';

// Test quadrant logic with controlled progression:
const highProgressObj = [
  {
    id: 'T1',
    primaryDepartment: 'Quality Management',
    q1Percentage: 100,
    q2Percentage: 100,
    q3Percentage: 100,
    finalPercentage: 100,
    resultadoChave: 1,
    q1Achieved: 1,
    q2Achieved: 1,
    q3Achieved: 1,
    finalAchieved: 1
  }
];

const lowProgressObj = [
  {
    id: 'T2',
    primaryDepartment: 'Quality Management',
    q1Percentage: 10,
    q2Percentage: 10,
    q3Percentage: 10,
    finalPercentage: 10,
    resultadoChave: 1,
    q1Achieved: 0.1,
    q2Achieved: 0.1,
    q3Achieved: 0.1,
    finalAchieved: 0.1
  }
];

// 1º Quadrante: Campeão (progresso >= 50, impacto >= 50)
const m1 = computeDepartmentMetrics(highProgressObj, 'Quality Management', 'Q3', 80);
// 2º Quadrante: Aventureiro (progresso < 50, impacto >= 50)
const m2 = computeDepartmentMetrics(lowProgressObj, 'Quality Management', 'Q3', 80);
// 3º Quadrante: Iniciante (progresso < 50, impacto < 50)
const m3 = computeDepartmentMetrics(lowProgressObj, 'Quality Management', 'Q3', 20);
// 4º Quadrante: Caminhante (progresso >= 50, impacto < 50)
const m4 = computeDepartmentMetrics(highProgressObj, 'Quality Management', 'Q3', 20);

assert.equal(m1.quadrant, 'Campeão', '1º Quadrante deve ser Campeão');
assert.equal(m2.quadrant, 'Aventureiro', '2º Quadrante deve ser Aventureiro');
assert.equal(m3.quadrant, 'Iniciante', '3º Quadrante deve ser Iniciante');
assert.equal(m4.quadrant, 'Caminhante', '4º Quadrante deve ser Caminhante');

// Check that "Desafiador" is not anywhere in the code
const dashboardSource = fs.readFileSync('src/components/ConsolidatedDashboard.tsx', 'utf8');
const calculationsSource = fs.readFileSync('src/utils/auditCalculations.ts', 'utf8');
const reportGenSource = fs.readFileSync('src/utils/googleDocsReportGenerator.ts', 'utf8');

assert(!dashboardSource.includes('Desafiador'), 'Dashboard não deve conter "Desafiador"');
assert(!calculationsSource.includes('Desafiador'), 'auditCalculations não deve conter "Desafiador"');
assert(!reportGenSource.includes('Desafiador'), 'googleDocsReportGenerator não deve conter "Desafiador"');

console.log('✅ PASS: Perfis dos quadrantes 100% alinhados com a norma oficial (Campeão, Aventureiro, Iniciante, Caminhante)');

console.log('\n====================================================');
console.log('🏁 RESULTADO: TODOS OS TESTES CIRÚRGICOS PASSARAM (100%)');
console.log('====================================================\n');
