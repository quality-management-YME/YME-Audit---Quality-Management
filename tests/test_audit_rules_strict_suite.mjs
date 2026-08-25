import assert from 'assert';
import { evaluateObjectiveTimeline } from '../src/utils/auditEvaluationEngine.ts';
import { initDataStore, getObjectives, resetAuditData, saveObjective } from '../src/server/dataStore.ts';

console.log('====================================================');
console.log('🧪 TESTES OBRIGATÓRIOS: LÓGICA ESTRITA DO SISTEMA DE AUDITORIAS');
console.log('====================================================\n');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`✅ PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`❌ FAIL: ${name}`);
    console.error(err);
    failed++;
  }
}

// ---------------------------------------------------------------------------
// TESTE 1: Anual + Documento + RK4 (Q1=1 -> 25%, Q2=2 -> 75%, Q3=1 -> 100%)
// ---------------------------------------------------------------------------
test('TESTE 1: Anual + Documento + RK4 (Q1=1 -> 25%, Q2=2 -> 75%, Q3=1 -> 100%)', () => {
  const timeline = evaluateObjectiveTimeline(
    {
      resultadoChave: 4,
      periodicidade: 'Anual',
      tipoAtividade: 'Documento'
    },
    {
      rawA1: 1,
      rawA2: 2,
      rawA3: 1
    }
  );

  assert.strictEqual(timeline.q1Percentage, 25, `Q1 deve ser 25%, obteve ${timeline.q1Percentage}`);
  assert.strictEqual(timeline.q2Percentage, 75, `Q2 deve ser 75%, obteve ${timeline.q2Percentage}`);
  assert.strictEqual(timeline.q3Percentage, 100, `Q3 deve ser 100%, obteve ${timeline.q3Percentage}`);
  assert.strictEqual(timeline.globalProgressPct, 100, `Global deve ser 100%, obteve ${timeline.globalProgressPct}`);
});

// ---------------------------------------------------------------------------
// TESTE 2: Anual + Documento (Estado anterior = 60%, Novo = 80% -> Resultado = 80%)
// ---------------------------------------------------------------------------
test('TESTE 2: Anual + Documento (Estado anterior = 60%, Novo = 80% -> Resultado = 80%)', () => {
  const timeline = evaluateObjectiveTimeline(
    {
      resultadoChave: 1,
      periodicidade: 'Anual',
      tipoAtividade: 'Documento',
      submissions: {
        Q2: { finalDocumentScore: 60, submissionType: 'Documento Elegível' },
        Q3: { finalDocumentScore: 80, submissionType: 'Documento Elegível' }
      }
    }
  );

  assert.strictEqual(timeline.q2Percentage, 60, `Q2 deve ser 60%, obteve ${timeline.q2Percentage}`);
  assert.strictEqual(timeline.q3Percentage, 80, `Q3 deve ser 80%, obteve ${timeline.q3Percentage}`);
  assert.strictEqual(timeline.globalProgressPct, 80, `Global deve ser 80%, obteve ${timeline.globalProgressPct}`);
});

// ---------------------------------------------------------------------------
// TESTE 3: Anual + Documento (Estado anterior = 60%, Novo = 45% -> Resultado = 60% [Não-Regressão])
// ---------------------------------------------------------------------------
test('TESTE 3: Anual + Documento (Estado anterior = 60%, Novo = 45% -> Resultado = 60% [Não-Regressão])', () => {
  const timeline = evaluateObjectiveTimeline(
    {
      resultadoChave: 1,
      periodicidade: 'Anual',
      tipoAtividade: 'Documento',
      submissions: {
        Q2: { finalDocumentScore: 60, submissionType: 'Documento Elegível' },
        Q3: { finalDocumentScore: 45, submissionType: 'Documento Elegível' }
      }
    }
  );

  assert.strictEqual(timeline.q2Percentage, 60, `Q2 deve ser 60%, obteve ${timeline.q2Percentage}`);
  assert.strictEqual(timeline.q3Percentage, 60, `Q3 deve manter 60% devido a não-regressão, obteve ${timeline.q3Percentage}`);
  assert.strictEqual(timeline.globalProgressPct, 60, `Global deve manter 60%, obteve ${timeline.globalProgressPct}`);
});

// ---------------------------------------------------------------------------
// TESTE 4: Anual + Atividade (Estado anterior = 60%, Incremento = 20% -> Resultado = 80%)
// ---------------------------------------------------------------------------
test('TESTE 4: Anual + Atividade (Estado anterior = 60%, Incremento = 20% -> Resultado = 80%)', () => {
  const timeline = evaluateObjectiveTimeline(
    {
      resultadoChave: 1,
      periodicidade: 'Anual',
      tipoAtividade: 'Atividade',
      submissions: {
        Q2: { incrementAchieved: 0.60, submissionType: 'Atividade Simples' },
        Q3: { incrementAchieved: 0.20, submissionType: 'Atividade Simples' }
      }
    },
    {
      rawS2: 0.60,
      rawA3: 0.20
    }
  );

  assert.strictEqual(timeline.q2Percentage, 60, `Q2 deve ser 60%, obteve ${timeline.q2Percentage}`);
  assert.strictEqual(timeline.q3Percentage, 80, `Q3 deve ser 60% + 20% = 80%, obteve ${timeline.q3Percentage}`);
  assert.strictEqual(timeline.globalProgressPct, 80, `Global deve ser 80%, obteve ${timeline.globalProgressPct}`);
});

// ---------------------------------------------------------------------------
// TESTE 5: Anual + Atividade (Estado anterior = 75%, Incremento = 50% -> Resultado = 125% [Superação])
// ---------------------------------------------------------------------------
test('TESTE 5: Anual + Atividade (Estado anterior = 75%, Incremento = 50% -> Resultado = 125% [Superação])', () => {
  const timeline = evaluateObjectiveTimeline(
    {
      resultadoChave: 4,
      periodicidade: 'Anual',
      tipoAtividade: 'Atividade',
      submissions: {
        Q2: { incrementAchieved: 3, submissionType: 'Atividade Simples' },
        Q3: { incrementAchieved: 2, submissionType: 'Atividade Simples' }
      }
    },
    {
      rawA2: 3, // 3 / 4 = 75%
      rawA3: 2  // + 2 / 4 = +50% -> 125%
    }
  );

  assert.strictEqual(timeline.q2Percentage, 75, `Q2 deve ser 75%, obteve ${timeline.q2Percentage}`);
  assert.strictEqual(timeline.q3Percentage, 125, `Q3 deve ser 125%, obteve ${timeline.q3Percentage}`);
  assert.strictEqual(timeline.globalProgressPct, 125, `Global deve ser 125%, obteve ${timeline.globalProgressPct}`);
});

// ---------------------------------------------------------------------------
// TESTE 6: Quadrimestral + RK1 (Q1=1 -> 33.33%, Q2=0 -> 33.33%, Q3=1 -> 66.67%)
// ---------------------------------------------------------------------------
test('TESTE 6: Quadrimestral + RK1 (Q1=1 -> 33.33%, Q2=0 -> 33.33%, Q3=1 -> 66.67%)', () => {
  // Scenario 6.A: After Q1
  const tQ1 = evaluateObjectiveTimeline(
    { resultadoChave: 1, periodicidade: 'Quadrimestral', tipoAtividade: 'Documento' },
    { rawA1: 1, rawA2: 0, rawA3: 0 }
  );
  assert.strictEqual(tQ1.q1Percentage, 100);
  assert.strictEqual(tQ1.q2Percentage, 0);
  assert.strictEqual(tQ1.q3Percentage, 0);
  assert.strictEqual(tQ1.finalPercentage, 33); // 1/3 = 33.33%

  // Scenario 6.B: After Q3
  const tQ3 = evaluateObjectiveTimeline(
    { resultadoChave: 1, periodicidade: 'Quadrimestral', tipoAtividade: 'Documento' },
    { rawA1: 1, rawA2: 0, rawA3: 1 }
  );
  assert.strictEqual(tQ3.q1Percentage, 100);
  assert.strictEqual(tQ3.q2Percentage, 0);
  assert.strictEqual(tQ3.q3Percentage, 100);
  assert.strictEqual(tQ3.finalPercentage, 67); // 2/3 = 66.67%
});

// ---------------------------------------------------------------------------
// TESTE 7: Semestral + RK2 (Q1=2 -> 50%, Q2=1 -> 75%)
// ---------------------------------------------------------------------------
test('TESTE 7: Semestral + RK2 (Q1=2 -> 50%, Q2=1 -> 75%)', () => {
  // After Q1
  const tQ1 = evaluateObjectiveTimeline(
    { resultadoChave: 2, periodicidade: 'Semestral', tipoAtividade: 'Documento' },
    { rawA1: 2, rawA2: 0 }
  );
  assert.strictEqual(tQ1.q1Percentage, 100);
  assert.strictEqual(tQ1.finalPercentage, 50); // 2 of 4 results = 50%

  // After Q2
  const tQ2 = evaluateObjectiveTimeline(
    { resultadoChave: 2, periodicidade: 'Semestral', tipoAtividade: 'Documento' },
    { rawA1: 2, rawA2: 1 }
  );
  assert.strictEqual(tQ2.q1Percentage, 100);
  assert.strictEqual(tQ2.q2Percentage, 50);
  assert.strictEqual(tQ2.finalPercentage, 75); // 3 of 4 results = 75%
});

// ---------------------------------------------------------------------------
// TESTE 8: Mensal + RK1 (Q1=3 -> 25%, Q2=3 -> 50%)
// ---------------------------------------------------------------------------
test('TESTE 8: Mensal + RK1 (Q1=3 -> 25%, Q2=3 -> 50%)', () => {
  // After Q1
  const tQ1 = evaluateObjectiveTimeline(
    { resultadoChave: 1, periodicidade: 'Mensal', tipoAtividade: 'Documento' },
    { rawA1: 3, rawA2: 0 }
  );
  assert.strictEqual(tQ1.q1Percentage, 100); // 3/3
  assert.strictEqual(tQ1.finalPercentage, 25); // 3/12 = 25%

  // After Q2
  const tQ2 = evaluateObjectiveTimeline(
    { resultadoChave: 1, periodicidade: 'Mensal', tipoAtividade: 'Documento' },
    { rawA1: 3, rawA2: 3 }
  );
  assert.strictEqual(tQ2.q1Percentage, 100);
  assert.strictEqual(tQ2.q2Percentage, 100);
  assert.strictEqual(tQ2.finalPercentage, 50); // 6/12 = 50%
});

// ---------------------------------------------------------------------------
// TESTE 9: Restauro Anual (Q1=1, Q2=2 -> Restaurar Q2 -> Volta a 25%)
// ---------------------------------------------------------------------------
test('TESTE 9: Restauro Anual (Q1=1, Q2=2 -> Restaurar Q2 -> Volta a 25%)', () => {
  initDataStore();
  const testObj = {
    id: 'TEST_ANUAL_RESTORE',
    title: 'Objetivo Teste Restauro Anual',
    resultadoChave: 4,
    periodicidade: 'Anual',
    tipoAtividade: 'Documento',
    primaryDepartment: 'Quality Management',
    responsavel: 'QualityR',
    q1Achieved: 1,
    q2Achieved: 2,
    q3Achieved: 0,
    finalAchieved: 0,
    submissions: {
      Q1: { incrementAchieved: 1, submissionType: 'Documento Elegível' },
      Q2: { incrementAchieved: 2, submissionType: 'Documento Elegível' }
    }
  };

  saveObjective(testObj);
  const beforeRestore = getObjectives().find(o => o.id === 'TEST_ANUAL_RESTORE');
  assert.strictEqual(beforeRestore.q2Percentage, 75);
  assert.strictEqual(beforeRestore.finalPercentage, 75);

  // Restore Q2
  resetAuditData('Quality Management', 'Q2');
  const afterRestore = getObjectives().find(o => o.id === 'TEST_ANUAL_RESTORE');
  assert.strictEqual(afterRestore.q1Percentage, 25);
  assert.strictEqual(afterRestore.q2Percentage, 25);
  assert.strictEqual(afterRestore.finalPercentage, 25, `Resultado final após restaurar Q2 deve voltar a 25%, obteve ${afterRestore.finalPercentage}%`);
});

// ---------------------------------------------------------------------------
// TESTE 10: Restauro Quadrimestral (Q1=1, Q2=1 -> Restaurar Q2 -> Volta a 33.33%)
// ---------------------------------------------------------------------------
test('TESTE 10: Restauro Quadrimestral (Q1=1, Q2=1 -> Restaurar Q2 -> Volta a 33.33%)', () => {
  initDataStore();
  const testObj = {
    id: 'TEST_QUAD_RESTORE',
    title: 'Objetivo Teste Restauro Quadrimestral',
    resultadoChave: 1,
    periodicidade: 'Quadrimestral',
    tipoAtividade: 'Documento',
    primaryDepartment: 'Quality Management',
    responsavel: 'QualityR',
    q1Achieved: 1,
    q2Achieved: 1,
    q3Achieved: 0,
    finalAchieved: 0,
    submissions: {
      Q1: { incrementAchieved: 1, submissionType: 'Documento Elegível' },
      Q2: { incrementAchieved: 1, submissionType: 'Documento Elegível' }
    }
  };

  saveObjective(testObj);
  const beforeRestore = getObjectives().find(o => o.id === 'TEST_QUAD_RESTORE');
  assert.strictEqual(beforeRestore.q1Percentage, 100);
  assert.strictEqual(beforeRestore.q2Percentage, 100);
  assert.strictEqual(beforeRestore.finalPercentage, 67);

  // Restore Q2
  resetAuditData('Quality Management', 'Q2');
  const afterRestore = getObjectives().find(o => o.id === 'TEST_QUAD_RESTORE');
  assert.strictEqual(afterRestore.q1Percentage, 100);
  assert.strictEqual(afterRestore.q2Percentage, 0);
  assert.strictEqual(afterRestore.finalPercentage, 33, `Resultado final após restaurar Q2 deve voltar a 33%, obteve ${afterRestore.finalPercentage}%`);
});

console.log('\n====================================================');
console.log(`📊 RESULTADO DOS 10 TESTES: ${passed} PASS, ${failed} FAIL`);
console.log('====================================================\n');

if (failed > 0) process.exit(1);
