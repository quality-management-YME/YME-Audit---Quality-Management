import { evaluateObjectiveTimeline } from '../src/utils/auditEvaluationEngine.ts';
import { mapResponsavelToDepartment } from '../src/utils/excelParser.ts';
import { computeDepartmentMetrics } from '../src/utils/auditCalculations.ts';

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

console.log('====================================================');
console.log('🧪 TESTE END-TO-END DE FLUXOS E INTEGRAÇÃO YME');
console.log('====================================================\n');

// 1. Test Responsavel Mapping (e.g. Sales + Digital + BrandR -> Brand Strategy)
console.log('--- 1. Mapeamento Semântico de Responsável ---');
const m1 = mapResponsavelToDepartment('Sales + Digital + BrandR');
assert(m1.primaryDepartment === 'Brand Strategy', 'BrandR deve mapear para Brand Strategy');
assert(m1.sharedDepartments.includes('Sales & Commercial'), 'Deve incluir Sales & Commercial em partilhados');
assert(m1.sharedDepartments.includes('Digital Development'), 'Deve incluir Digital Development em partilhados');

const m2 = mapResponsavelToDepartment('LegalR');
assert(m2.primaryDepartment === 'Legal & Finance', 'LegalR deve mapear para Legal & Finance');

const m3 = mapResponsavelToDepartment('DigitalR');
assert(m3.primaryDepartment === 'Digital Development', 'DigitalR deve mapear para Digital Development');

// 2. Test Complex Timeline: Anual Multi-Unidade com 4 momentos
console.log('\n--- 2. Linha Temporal Anual Multi-Unidade ---');
const an1 = evaluateObjectiveTimeline({
  resultadoChave: 10,
  periodicidade: 'Anual',
  tipoAtividade: 'Atividade',
  q1Achieved: 2,
  q2Achieved: 3,
  q3Achieved: 3,
  finalAchieved: 2
});
assert(an1.q1Status === 0.20, 'Q1: 2/10 = 0.20');
assert(an1.q2Status === 0.50, 'Q2: (2+3)/10 = 0.50');
assert(an1.q3Status === 0.80, 'Q3: (2+3+3)/10 = 0.80');
assert(an1.finalStatus === 1.00, 'Final: (2+3+3+2)/10 = 1.00');
assert(an1.globalProgressPct === 100, 'Progresso Global = 100%');

// 3. Test Non-Regressive Anual when Final is 0
console.log('\n--- 3. Não-Regressão em Objetivo Anual com AF=0 ---');
const an2 = evaluateObjectiveTimeline({
  resultadoChave: 10,
  periodicidade: 'Anual',
  tipoAtividade: 'Atividade',
  q1Achieved: 2,
  q2Achieved: 3,
  q3Achieved: 3,
  finalAchieved: 0
});
assert(an2.q3Status === 0.80, 'Q3 é 0.80');
assert(an2.finalStatus === 0.80, 'Final mantém 0.80 quando AF=0');
assert(an2.globalProgressPct === 80, 'Progresso Global é 80%');

// 4. Test Documento Qualitativo com Avaliação ponderada
console.log('\n--- 4. Documento Qualitativo Ponderado ---');
const docObj = {
  id: 'DOC.TEST.1',
  resultadoChave: 1,
  periodicidade: 'Anual',
  tipoAtividade: 'Documento',
  q1Achieved: 0,
  q2Achieved: 0,
  q3Achieved: 0,
  finalAchieved: 0,
  submissions: {
    'Q3': {
      id: 'sub1',
      objectiveId: 'DOC.TEST.1',
      period: 'Q3',
      department: 'Digital Development',
      evidenceLink: 'https://doc',
      notes: 'Doc pronto',
      submittedAt: '2026-08-15',
      submittedBy: 'Auditado',
      incrementAchieved: 1,
      finalDocumentScore: 84 // Formatação 100% (60%) + Conteúdo 60% (40%) = 84%
    }
  }
};
const docRes = evaluateObjectiveTimeline(docObj);
assert(docRes.q3Achieved === 0.84, 'Auditoria Q3 reflete 0.84');
assert(docRes.q3Status === 0.84, 'Estado Q3 reflete 0.84');
assert(docRes.finalAchieved === 0, 'Auditoria Final é 0');
assert(docRes.finalStatus === 0.84, 'Estado Final preserva 0.84');

// 5. Test Department Metrics Aggregation
console.log('\n--- 5. Agregação de Métricas Departamentais ---');
const sampleObjectives = [
  {
    ...docObj,
    primaryDepartment: 'Digital Development',
    sharedDepartments: [],
    status: 'Reta Final'
  },
  {
    id: 'ACT.TEST.2',
    resultadoChave: 4,
    periodicidade: 'Quadrimestral',
    tipoAtividade: 'Atividade',
    q1Achieved: 1,
    q2Achieved: 1,
    q3Achieved: 1,
    finalAchieved: 0,
    primaryDepartment: 'Digital Development',
    sharedDepartments: [],
    status: 'Em Execução'
  }
];

const deptMetrics = computeDepartmentMetrics(sampleObjectives, 'Digital Development', 'Q3');
assert(deptMetrics.totalObjectives === 2, 'Total de objetivos = 2');
assert(deptMetrics.avgFinalDocScore === 84, 'Média documental final = 84%');
assert(deptMetrics.nonBinaryProgress > 0, 'Progresso médio não-binário > 0');

console.log('\n====================================================');
console.log(`📊 RESULTADO DOS TESTES E2E: ${passed} PASS, ${failed} FAIL`);
console.log('====================================================');

if (failed > 0) process.exit(1);
