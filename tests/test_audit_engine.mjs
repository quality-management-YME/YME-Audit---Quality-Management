import { evaluateObjectiveTimeline } from '../src/utils/auditEvaluationEngine.ts';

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

function assertApprox(val, expected, epsilon = 0.02, message) {
  const diff = Math.abs(val - expected);
  if (diff <= epsilon) {
    console.log(`✅ PASS: ${message} (Got: ${val}, Expected: ${expected})`);
    passed++;
  } else {
    console.error(`❌ FAIL: ${message} (Got: ${val}, Expected: ${expected})`);
    failed++;
  }
}

console.log('====================================================');
console.log('🧪 TESTES AUTOMATIZADOS DAS REGRAS EXATAS DO UTILIZADOR');
console.log('====================================================\n');

// ----------------------------------------------------
// 1. OBJETIVO ANUAL (Meta = 4)
// ----------------------------------------------------
console.log('--- 1. Objetivo ANUAL (Meta = 4) ---');
// Na Auditoria #1: A1 = 1
const an_q1 = evaluateObjectiveTimeline({
  resultadoChave: 4,
  periodicidade: 'Anual',
  tipoAtividade: 'Atividade',
  q1Achieved: 1,
  q2Achieved: 0,
  q3Achieved: 0,
  finalAchieved: 0
});
assertApprox(an_q1.q1Status, 0.25, 0.01, 'Anual Q1: Estado Q1 deve ser 25%');
assertApprox(an_q1.q2Status, 0.25, 0.01, 'Anual Q1: Estado Q2 mantém 25%');
assertApprox(an_q1.q3Status, 0.25, 0.01, 'Anual Q1: Estado Q3 mantém 25%');
assertApprox(an_q1.finalStatus, 0.25, 0.01, 'Anual Q1: Coluna 21 mantém 25%');

// Depois Auditoria #2: A2 = 2 (Acumulado = 1 + 2 = 3)
const an_q2 = evaluateObjectiveTimeline({
  resultadoChave: 4,
  periodicidade: 'Anual',
  tipoAtividade: 'Atividade',
  q1Achieved: 1,
  q2Achieved: 2,
  q3Achieved: 0,
  finalAchieved: 0
});
assertApprox(an_q2.q1Status, 0.25, 0.01, 'Anual Q2: Estado Q1 é 25%');
assertApprox(an_q2.q2Status, 0.75, 0.01, 'Anual Q2: Estado Q2 passa para 75%');
assertApprox(an_q2.q3Status, 0.75, 0.01, 'Anual Q2: Estado Q3 mantém 75%');
assertApprox(an_q2.finalStatus, 0.75, 0.01, 'Anual Q2: Coluna 21 mantém 75%');

// ----------------------------------------------------
// 2. OBJETIVO QUADRIMESTRAL (Meta = 1)
// ----------------------------------------------------
console.log('\n--- 2. Objetivo QUADRIMESTRAL (Meta = 1) ---');
// Na Auditoria #1: A1 = 1
const quad_q1 = evaluateObjectiveTimeline({
  resultadoChave: 1,
  periodicidade: 'Quadrimestral',
  tipoAtividade: 'Atividade',
  q1Achieved: 1,
  q2Achieved: 0,
  q3Achieved: 0,
  finalAchieved: 0
});
assertApprox(quad_q1.q1Status, 1.00, 0.01, 'Quad Q1: Estado Q1 = 100%');
assert(quad_q1.q2Status === 0, 'Quad Q1: Estado Q2 = 0%');
assert(quad_q1.q3Status === 0, 'Quad Q1: Estado Q3 = 0%');
assertApprox(quad_q1.finalStatus, 0.333, 0.01, 'Quad Q1: Coluna 21 = 33.3% (1 de 3 quadrimestres)');

// Na Auditoria #2: A2 = 0 (não trabalhado no Q2)
const quad_q2 = evaluateObjectiveTimeline({
  resultadoChave: 1,
  periodicidade: 'Quadrimestral',
  tipoAtividade: 'Atividade',
  q1Achieved: 1,
  q2Achieved: 0,
  q3Achieved: 0,
  finalAchieved: 0
});
assertApprox(quad_q2.q1Status, 1.00, 0.01, 'Quad Q2: Estado Q1 = 100%');
assert(quad_q2.q2Status === 0, 'Quad Q2: Estado Q2 = 0%');
assertApprox(quad_q2.finalStatus, 0.333, 0.01, 'Quad Q2: Coluna 21 mantém 33.3%');

// Na Auditoria #3: A3 = 1
const quad_q3 = evaluateObjectiveTimeline({
  resultadoChave: 1,
  periodicidade: 'Quadrimestral',
  tipoAtividade: 'Atividade',
  q1Achieved: 1,
  q2Achieved: 0,
  q3Achieved: 1,
  finalAchieved: 0
});
assertApprox(quad_q3.q1Status, 1.00, 0.01, 'Quad Q3: Estado Q1 = 100%');
assert(quad_q3.q2Status === 0, 'Quad Q3: Estado Q2 = 0%');
assertApprox(quad_q3.q3Status, 1.00, 0.01, 'Quad Q3: Estado Q3 = 100%');
assertApprox(quad_q3.finalStatus, 0.667, 0.01, 'Quad Q3: Coluna 21 passa para 66.7% (2 de 3 quadrimestres)');

// ----------------------------------------------------
// 3. OBJETIVO SEMESTRAL (Meta = 2)
// ----------------------------------------------------
console.log('\n--- 3. Objetivo SEMESTRAL (Meta = 2) ---');
// Na Auditoria #1: A1 = 2
const sem_q1 = evaluateObjectiveTimeline({
  resultadoChave: 2,
  periodicidade: 'Semestral',
  tipoAtividade: 'Atividade',
  q1Achieved: 2,
  q2Achieved: 0,
  q3Achieved: 0,
  finalAchieved: 0
});
assertApprox(sem_q1.q1Status, 1.00, 0.01, 'Sem Q1: Estado Q1 = 100%');
assert(sem_q1.q2Status === 0, 'Sem Q1: Estado Q2 = 0%');
assertApprox(sem_q1.finalStatus, 0.50, 0.01, 'Sem Q1: Coluna 21 = 50% (2 de 4 resultados)');

// Na Auditoria #2: A2 = 1
const sem_q2 = evaluateObjectiveTimeline({
  resultadoChave: 2,
  periodicidade: 'Semestral',
  tipoAtividade: 'Atividade',
  q1Achieved: 2,
  q2Achieved: 1,
  q3Achieved: 0,
  finalAchieved: 0
});
assertApprox(sem_q2.q1Status, 1.00, 0.01, 'Sem Q2: Estado Q1 = 100%');
assertApprox(sem_q2.q2Status, 0.50, 0.01, 'Sem Q2: Estado Q2 = 50%');
assertApprox(sem_q2.finalStatus, 0.75, 0.01, 'Sem Q2: Coluna 21 passa para 75% (3 de 4 resultados)');

// ----------------------------------------------------
// 4. OBJETIVO MENSAL (Meta = 1)
// ----------------------------------------------------
console.log('\n--- 4. Objetivo MENSAL (Meta = 1) ---');
// Na Auditoria #1: A1 = 3
const men_q1 = evaluateObjectiveTimeline({
  resultadoChave: 1,
  periodicidade: 'Mensal',
  tipoAtividade: 'Atividade',
  q1Achieved: 3,
  q2Achieved: 0,
  q3Achieved: 0,
  finalAchieved: 0
});
assertApprox(men_q1.q1Status, 1.00, 0.01, 'Mensal Q1: Estado Q1 = 100% (3 meses)');
assert(men_q1.q2Status === 0, 'Mensal Q1: Estado Q2 = 0%');
assertApprox(men_q1.finalStatus, 0.25, 0.01, 'Mensal Q1: Coluna 21 = 25% (3 de 12 meses)');

// Na Auditoria #2: A2 = 3
const men_q2 = evaluateObjectiveTimeline({
  resultadoChave: 1,
  periodicidade: 'Mensal',
  tipoAtividade: 'Atividade',
  q1Achieved: 3,
  q2Achieved: 3,
  q3Achieved: 0,
  finalAchieved: 0
});
assertApprox(men_q2.q1Status, 1.00, 0.01, 'Mensal Q2: Estado Q1 = 100%');
assertApprox(men_q2.q2Status, 1.00, 0.01, 'Mensal Q2: Estado Q2 = 100%');
assertApprox(men_q2.finalStatus, 0.50, 0.01, 'Mensal Q2: Coluna 21 passa para 50% (6 de 12 meses)');

// ----------------------------------------------------
// 5. RESTAURO: RECÁLCULO APÓS APAGAR AUDITORIA
// ----------------------------------------------------
console.log('\n--- 5. Restauro & Recálculo de Continuidade ---');
// Anual Meta=4: Antes tinha A1=1, A2=2. Ao apagar Q2 -> A2=0
const an_restored = evaluateObjectiveTimeline({
  resultadoChave: 4,
  periodicidade: 'Anual',
  tipoAtividade: 'Atividade',
  q1Achieved: 1,
  q2Achieved: 0, // Apagado
  q3Achieved: 0,
  finalAchieved: 0
});
assertApprox(an_restored.q1Status, 0.25, 0.01, 'Restauro Anual: Estado Q1 = 25%');
assertApprox(an_restored.q2Status, 0.25, 0.01, 'Restauro Anual: Estado Q2 = 25%');
assertApprox(an_restored.q3Status, 0.25, 0.01, 'Restauro Anual: Estado Q3 = 25%');
assertApprox(an_restored.finalStatus, 0.25, 0.01, 'Restauro Anual: Coluna 21 = 25%');

// Quadrimestral Meta=1: Antes tinha A1=1, A2=1 (66.7%). Ao apagar Q2 -> A2=0
const quad_restored = evaluateObjectiveTimeline({
  resultadoChave: 1,
  periodicidade: 'Quadrimestral',
  tipoAtividade: 'Atividade',
  q1Achieved: 1,
  q2Achieved: 0, // Apagado
  q3Achieved: 0,
  finalAchieved: 0
});
assertApprox(quad_restored.q1Status, 1.00, 0.01, 'Restauro Quad: Estado Q1 = 100%');
assert(quad_restored.q2Status === 0, 'Restauro Quad: Estado Q2 = 0%');
assertApprox(quad_restored.finalStatus, 0.333, 0.01, 'Restauro Quad: Coluna 21 = 33.3%');

console.log('\n====================================================');
console.log(`📊 RESULTADO DOS TESTES: ${passed} PASS, ${failed} FAIL`);
console.log('====================================================');

if (failed > 0) process.exit(1);
