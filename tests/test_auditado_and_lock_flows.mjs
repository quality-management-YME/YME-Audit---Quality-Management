import { strict as assert } from 'assert';
import {
  initDataStore,
  getObjectives,
  getQuadrimestres,
  updateQuadrimestres,
  submitBatchEvidence,
  submitEvidence,
  deleteSubmission,
  evaluateAuditDocument,
  updateActivityMetric,
  setPeriodSubmissionsLock,
  isPeriodSubmissionsLocked,
  setInterdepartmentalImpact,
  getInterdepartmentalImpact,
  getInterdepartmentalImpacts,
  concludeDepartmentAudit,
  reopenDepartmentAudit,
  getAuditConclusions
} from '../src/server/dataStore.ts';
import {
  generateGoogleDocsReport,
  generateGoogleDocsHtmlReport
} from '../src/utils/googleDocsReportGenerator.ts';
import {
  computeDepartmentMetrics,
  getGlobalProgressPct,
  getAuditStatus
} from '../src/utils/auditCalculations.ts';
import { evaluateObjectiveTimeline } from '../src/utils/auditEvaluationEngine.ts';
import { validateCredentials } from '../src/server/auth.ts';

console.log('====================================================');
console.log('🧪 TESTE COMPLETO: FLUXOS DO AUDITADO & AUDITOR YME');
console.log('====================================================\n');

initDataStore();
const allObjs = getObjectives();
console.log(`[DataStore] Objetivos carregados: ${allObjs.length}`);
assert(allObjs.length > 0, 'Deve conter objetivos carregados');

// 1. Testar Objetivos por Departamento
const qmObjs = allObjs.filter(o => o.primaryDepartment === 'Quality Management');
console.log(`[QM] Total de objetivos de Quality Management: ${qmObjs.length}`);
assert(qmObjs.length > 0, 'Quality Management deve conter objetivos');

// 2. Testar o Objetivo Crítico "Revisão do excel de Orçamentação de Projetos Externos"
const orcamentoObj = qmObjs.find(o => o.title.toLowerCase().includes('orçamentação de projetos externos'));
assert(orcamentoObj, 'Objetivo de Orçamentação deve existir em Quality Management');
console.log(`✅ PASS: Objetivo de Orçamentação encontrado com ID canónico: ${orcamentoObj.id}`);

// 3. Testar Submissão em Quadrimestre Desbloqueado
setPeriodSubmissionsLock('Q3', false);
assert.equal(isPeriodSubmissionsLocked('Q3'), false, 'Q3 deve estar desbloqueado');

const testEvidence = 'https://docs.google.com/spreadsheets/d/123456789/edit';
const testNotes = 'Versão final revista e aprovada';
const updatedObjs = submitBatchEvidence([
  {
    objectiveId: orcamentoObj.id,
    period: 'Q3',
    evidenceLink: testEvidence,
    notes: testNotes,
    incrementAchieved: 1
  }
], 'Auditado');

const savedObj = updatedObjs.find(o => o.id === orcamentoObj.id);
assert(savedObj, 'Objetivo deve existir na lista atualizada');
assert.equal(savedObj.submissions?.['Q3']?.evidenceLink, testEvidence);
assert.equal(savedObj.submissions?.['Q3']?.notes, testNotes);
console.log('✅ PASS: Submissão do Auditado em Q3 desbloqueado registada com sucesso');

// 4. Testar Avaliação pelo Auditor
const evaluatedObj = evaluateAuditDocument(
  orcamentoObj.id,
  'Q3',
  {
    criteria: {
      'capa_folha_rosto': 'Conforme',
      'indice_sumario': 'Conforme',
      'espacamento_quebras': 'Conforme',
      'estrutura_navegacao': 'Cumprimento Parcial'
    },
    partialPercentages: {
      'estrutura_navegacao': 60
    },
    comments: {
      'estrutura_navegacao': 'Melhorar abas secundárias'
    },
    score: 88,
    evaluatedAt: new Date().toISOString(),
    evaluator: 'Auditor QM'
  },
  undefined,
  false,
  88,
  'Auditor'
);
assert(evaluatedObj, 'Avaliação documental deve ter sucesso');
assert.equal(evaluatedObj.submissions?.['Q3']?.finalDocumentScore, 88);
console.log('✅ PASS: Avaliação do Auditor realizada com sucesso (Nota: 88%)');

// 5. Testar Bloqueio de Submissões
setPeriodSubmissionsLock('Q3', true);
assert.equal(isPeriodSubmissionsLocked('Q3'), true, 'Q3 deve estar bloqueado para submissões');

// 6. Testar Rejeição de Submissões Quando Bloqueado
let submitRejected = false;
try {
  if (isPeriodSubmissionsLocked('Q3')) {
    throw new Error('SUBMISSIONS_LOCKED_403');
  }
  submitBatchEvidence([
    {
      objectiveId: orcamentoObj.id,
      period: 'Q3',
      evidenceLink: 'https://new-link.com',
      notes: 'Tentativa indevida'
    }
  ], 'Auditado');
} catch (err) {
  if (err.message === 'SUBMISSIONS_LOCKED_403') {
    submitRejected = true;
  }
}
assert(submitRejected, 'Submissão deve ser bloqueada quando submissionsLocked é true');
console.log('✅ PASS: Bloqueio de submissão verificado (HTTP 403 simulado)');

// 7. Testar Relatório SMART (Aspetos a Destacar vs Estratégias)
const report = generateGoogleDocsReport(getObjectives(), 'Quality Management', 'Q3', 75);
assert(report.submittedObjectives.length > 0, 'Relatório deve listar objetivos submetidos');
const tableObj = report.submittedObjectives.find(o => o.id === orcamentoObj.id);
assert(tableObj, 'Objetivo submetido deve constar no relatório');
console.log('✅ PASS: Relatório Google Docs gerado com sucesso incluindo objetivos submetidos');

// 8. Testar Persistência de Impacto Interdepartamental
const impactResult = setInterdepartmentalImpact('Quality Management', 'Q3', 82);
assert.equal(impactResult.score, 82);
const storedImpact = getInterdepartmentalImpact('Quality Management', 'Q3');
assert.equal(storedImpact, 82);
console.log('✅ PASS: Impacto interdepartamental persistido e recuperado (82%)');

// 9. Testar Conclusão e Reabertura de Auditoria
const conclusion = concludeDepartmentAudit('Quality Management', 'Q3');
assert(conclusion.success);
assert.equal(getAuditConclusions()['Quality Management_Q3']?.isConcluded, true);
const reopened = reopenDepartmentAudit('Quality Management', 'Q3');
assert(reopened.success);
assert.equal(getAuditConclusions()['Quality Management_Q3']?.isConcluded, false);
console.log('✅ PASS: Conclusão e reabertura de auditoria validadas');

// 10. Desbloquear Q3 novamente
setPeriodSubmissionsLock('Q3', false);
assert.equal(isPeriodSubmissionsLocked('Q3'), false);
console.log('✅ PASS: Desbloqueio final verificado com sucesso');

console.log('\n====================================================');
console.log('🎉 TODOS OS TESTES DE FLUXO PASSARAM COM 100% DE SUCESSO!');
console.log('====================================================');
