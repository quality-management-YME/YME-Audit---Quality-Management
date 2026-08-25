import { describe, it } from 'node:test';
import assert from 'node:assert';
import { getCriterionPoints, calculateFormattingScore, calculateContentScore, calculateFinalDocumentScore } from '../src/data/formatRules.ts';
import { evaluateObjectiveTimeline } from '../src/utils/auditEvaluationEngine.ts';
import {
  initDataStore,
  getObjectives,
  evaluateAuditDocument,
  updateActivityMetric,
  updateSubmissionType,
  unlockSubmissionAudit,
  resetAuditData
} from '../src/server/dataStore.ts';

console.log('====================================================');
console.log('🧪 TESTES AUTOMATIZADOS: REGRAS FUNCIONAIS AVANÇADAS');
console.log('====================================================\n');

let passCount = 0;
let failCount = 0;

function testAssert(condition, message) {
  if (condition) {
    console.log(`✅ PASS: ${message}`);
    passCount++;
  } else {
    console.error(`❌ FAIL: ${message}`);
    failCount++;
  }
}

// --------------------------------------------------------------------------
// 1. AVALIAÇÃO PARCIAL (> 0% e < Peso Máximo, Sem Dízimas Flutuantes)
// --------------------------------------------------------------------------
console.log('--- 1. Avaliação Parcial em Documentos Elegíveis ---');

const crit20 = getCriterionPoints(20, { rating: 'Parcial', partialPercentage: 50 });
testAssert(crit20.points === 10 && crit20.points > 0 && crit20.points < 20, 'Critério 20% com 50% parcial = 10.00 pts (> 0 e < 20)');

const crit20_75 = getCriterionPoints(20, { rating: 'Parcial', partialPercentage: 75 });
testAssert(crit20_75.points === 15 && crit20_75.points > 0 && crit20_75.points < 20, 'Critério 20% com 75% parcial = 15.00 pts');

const crit30_30 = getCriterionPoints(30, { rating: 'Parcial', partialPercentage: 30 });
testAssert(crit30_30.points === 9 && crit30_30.points > 0 && crit30_30.points < 30, 'Critério 30% com 30% parcial = 9.00 pts');

// Bounds check
const critBoundLow = getCriterionPoints(20, { rating: 'Parcial', partialPercentage: 0 });
testAssert(critBoundLow.partialPercentage === 1 && critBoundLow.points === 0.20 && critBoundLow.points > 0, 'Parcial com 0% é clamped para 1% (> 0)');

const critBoundHigh = getCriterionPoints(20, { rating: 'Parcial', partialPercentage: 100 });
testAssert(critBoundHigh.partialPercentage === 99 && critBoundHigh.points === 19.80 && critBoundHigh.points < 20, 'Parcial com 100% é clamped para 99% (< 20)');

// --------------------------------------------------------------------------
// 2. REGRA DE PROGRESSÃO MAX() EXCLUSIVA PARA DOCUMENTOS ANUAIS
// --------------------------------------------------------------------------
console.log('\n--- 2. Regra MAX() Exclusiva para Documentos Anuais ---');

// Exemplo do utilizador: Q2 = 60%, Q3 auditoria = 55% -> Estado Q3 = 60%
const docAnualQ3Regressao = {
  id: 'DOC.ANUAL.1',
  periodicidade: 'Anual',
  tipoAtividade: 'Documento',
  resultadoChave: 1,
  q1Achieved: 0,
  q1Percentage: 0,
  q2Achieved: 0.60,
  q2Percentage: 60,
  q2Status: 0.60,
  q3Achieved: 0.55,
  q3Percentage: 55,
  q3Status: 0.55,
  submissions: {
    'Q2': {
      id: 'sub_q2',
      objectiveId: 'DOC.ANUAL.1',
      period: 'Q2',
      department: 'Quality Management',
      evidenceLink: 'http://test',
      submittedAt: new Date().toISOString(),
      submittedBy: 'Auditor',
      finalDocumentScore: 60
    },
    'Q3': {
      id: 'sub_q3',
      objectiveId: 'DOC.ANUAL.1',
      period: 'Q3',
      department: 'Quality Management',
      evidenceLink: 'http://test',
      submittedAt: new Date().toISOString(),
      submittedBy: 'Auditor',
      finalDocumentScore: 55
    }
  }
};

const timelineAnual1 = evaluateObjectiveTimeline(docAnualQ3Regressao);
testAssert(timelineAnual1.q3Achieved === 0.55, `Documento Anual: Auditoria #3 reflete nota real (0.55) (Got: ${timelineAnual1.q3Achieved})`);
testAssert(timelineAnual1.q3Status === 0.60, `Documento Anual: Estado Q3 aplica MAX(60%, 55%) = 60% (0.60) (Got: ${timelineAnual1.q3Status})`);
testAssert(timelineAnual1.finalStatus === 0.60, `Documento Anual: Estado Final mantém 60% (0.60) (Got: ${timelineAnual1.finalStatus})`);

// Exemplo 2 do utilizador: Q2 = 60%, Q3 auditoria = 80% -> Estado Q3 = 80%
const docAnualQ3Progresso = {
  ...docAnualQ3Regressao,
  submissions: {
    ...docAnualQ3Regressao.submissions,
    'Q3': {
      ...docAnualQ3Regressao.submissions['Q3'],
      finalDocumentScore: 80
    }
  }
};

const timelineAnual2 = evaluateObjectiveTimeline(docAnualQ3Progresso);
testAssert(timelineAnual2.q3Status === 0.80, `Documento Anual: Estado Q3 com subida aplica MAX(60%, 80%) = 80% (0.80) (Got: ${timelineAnual2.q3Status})`);
testAssert(timelineAnual2.finalStatus === 0.80, `Documento Anual: Estado Final atualiza para 80% (0.80) (Got: ${timelineAnual2.finalStatus})`);

// --------------------------------------------------------------------------
// 3. NÃO-APLICAÇÃO DO MAX() A ATIVIDADES OU OUTRAS PERIODICIDADES
// --------------------------------------------------------------------------
console.log('\n--- 3. Verificação de Isolamento (Sem MAX indevido em Quadrimestral/Atividades) ---');

const docQuadrimestral = {
  id: 'DOC.QUAD.1',
  periodicidade: 'Quadrimestral',
  tipoAtividade: 'Documento',
  resultadoChave: 1,
  q1Achieved: 1.0,
  q1Percentage: 100,
  q1Status: 1.0,
  q2Achieved: 0,
  q2Percentage: 0,
  q2Status: 0,
  q3Achieved: 0.50,
  q3Percentage: 50,
  q3Status: 0.50,
  submissions: {
    'Q1': {
      id: 'sub_q1',
      objectiveId: 'DOC.QUAD.1',
      period: 'Q1',
      department: 'Quality Management',
      evidenceLink: 'http://test',
      submittedAt: new Date().toISOString(),
      submittedBy: 'Auditor',
      finalDocumentScore: 100
    },
    'Q3': {
      id: 'sub_q3',
      objectiveId: 'DOC.QUAD.1',
      period: 'Q3',
      department: 'Quality Management',
      evidenceLink: 'http://test',
      submittedAt: new Date().toISOString(),
      submittedBy: 'Auditor',
      finalDocumentScore: 50
    }
  }
};

const timelineQuad = evaluateObjectiveTimeline(docQuadrimestral);
testAssert(timelineQuad.q3Status === 0.50, `Documento Quadrimestral: Estado Q3 reflete 50% do período (não aplica MAX de Q1) (Got: ${timelineQuad.q3Status})`);

// --------------------------------------------------------------------------
// 4. TRANSIÇÃO DE TIPO E BLOQUEIO/DESBLOQUEIO NO DATASTORE
// --------------------------------------------------------------------------
console.log('\n--- 4. Sincronização na Mudança de Tipo & Bloqueio por Cadeado ---');

initDataStore();

// Step A: Evaluate as Document
const firstObj = getObjectives()[0];
const testObjId = firstObj ? firstObj.id : 'A.1.1.1.1.';

const evaluatedDoc = evaluateAuditDocument(
  testObjId,
  'Q3',
  {
    criteria: {
      'capa': { rating: 'Cumpre' },
      'estrutura': { rating: 'Parcial', partialPercentage: 50 },
      'tipografia': { rating: 'Cumpre' },
      'espacamentos': { rating: 'Cumpre' }
    },
    score: 85,
    evaluatedAt: new Date().toISOString(),
    evaluator: 'Auditor QM'
  },
  undefined,
  false,
  85
);

testAssert(evaluatedDoc?.tipoAtividade === 'Documento', 'Item registado como Documento');
testAssert(evaluatedDoc?.submissions?.['Q3']?.isLocked === true, 'Documento fica com isLocked = true após guardar');
testAssert(evaluatedDoc?.submissions?.['Q3']?.finalDocumentScore === 85, 'Nota documental é 85%');

// Step B: Switch type to Activity
const switchedToActivity = updateSubmissionType(testObjId, 'Q3', 'Atividade Simples');
testAssert(switchedToActivity?.tipoAtividade === 'Atividade', 'Item atualizado para Atividade');
testAssert(switchedToActivity?.submissions?.['Q3']?.finalDocumentScore === undefined, 'Avaliação documental anterior é eliminada');
testAssert(switchedToActivity?.submissions?.['Q3']?.isLocked === false, 'Novo tipo fica editável (isLocked = false)');

// Step C: Update Activity Metric & Lock
const evaluatedActivity = updateActivityMetric(testObjId, 'Q3', 5, 'Auditor QM');
testAssert(evaluatedActivity?.submissions?.['Q3']?.incrementAchieved === 5, 'Incremento de atividade registado = 5');
testAssert(evaluatedActivity?.submissions?.['Q3']?.isLocked === true, 'Atividade fica com isLocked = true após guardar');
testAssert(evaluatedActivity?.q3Achieved === 5, 'q3Achieved atualizado para 5');

// Step D: Unlock via Pencil
const unlocked = unlockSubmissionAudit(testObjId, 'Q3');
testAssert(unlocked?.submissions?.['Q3']?.isLocked === false, 'Desbloqueio com lápis coloca isLocked = false');

// Reset test data
resetAuditData(firstObj ? firstObj.primaryDepartment : 'Legal & Finance', 'Q3');

console.log('\n====================================================');
console.log(`📊 RESULTADO DOS TESTES: ${passCount} PASS, ${failCount} FAIL`);
console.log('====================================================');

if (failCount > 0) process.exit(1);
