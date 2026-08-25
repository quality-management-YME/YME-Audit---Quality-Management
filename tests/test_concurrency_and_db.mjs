import assert from 'node:assert';
import {
  initDataStore,
  getObjectives,
  submitEvidence,
  evaluateAuditDocument,
  updateActivityMetric,
  setInterdepartmentalImpact,
  getInterdepartmentalImpact
} from '../src/server/dataStore.ts';

console.log('====================================================');
console.log('🧪 TEST SUITE: CONCURRENCY, PERSISTENCE & DATA INTEGRITY');
console.log('====================================================\n');

initDataStore();
const allObjs = getObjectives();
assert(allObjs.length >= 500, `Expected at least 500 objectives, got ${allObjs.length}`);
console.log(`✅ PASS: Database initialized with ${allObjs.length} objectives.`);

// Find sample objectives
const qmObj = allObjs.find((o) => o.primaryDepartment === 'Quality Management');
const ddObj = allObjs.find((o) => o.primaryDepartment === 'Digital Development');
const lfObj = allObjs.find((o) => o.primaryDepartment === 'Legal & Finance');
assert(qmObj, 'QM objective must exist');
assert(ddObj, 'DD objective must exist');
assert(lfObj, 'LF objective must exist');

console.log('\n--- 1. Concurrent Submissions & Evaluations Simulation ---');

// Run 10 parallel asynchronous actions simulating Auditor and Auditado operating simultaneously
const promises = [
  // 1. Auditado submits evidence to QM
  Promise.resolve().then(() =>
    submitEvidence(qmObj.id, 'Q3', 'https://docs.google.com/qm-ev-1', 'Concurrent note 1', 1, 'Auditado_QM')
  ),
  // 2. Auditado submits evidence to DD
  Promise.resolve().then(() =>
    submitEvidence(ddObj.id, 'Q3', 'https://docs.google.com/dd-ev-1', 'Concurrent note 2', 1, 'Auditado_DD')
  ),
  // 3. Auditor updates activity metric for LF
  Promise.resolve().then(() =>
    updateActivityMetric(lfObj.id, 'Q3', 3, 'Auditor')
  ),
  // 4. Auditor evaluates formatting and content for QM
  Promise.resolve().then(() =>
    evaluateAuditDocument(
      qmObj.id,
      'Q3',
      {
        capa: { score: 10, maxScore: 10, status: 'Cumpre', notes: '' },
        indice: { score: 10, maxScore: 10, status: 'Cumpre', notes: '' },
        tipografia: { score: 20, maxScore: 20, status: 'Cumpre', notes: '' },
        elementosVisuais: { score: 10, maxScore: 10, status: 'Cumpre', notes: '' },
        estruturaNavegacao: { score: 20, maxScore: 20, status: 'Cumpre', notes: '' },
        linguagemEstilo: { score: 10, maxScore: 10, status: 'Cumpre', notes: '' },
        totalScore: 80,
        conformidades: [],
        naoConformidades: [],
        resumo: 'Excelente'
      },
      undefined,
      false,
      80,
      'Auditor'
    )
  ),
  // 5. Auditor sets interdepartmental impact for DD
  Promise.resolve().then(() =>
    setInterdepartmentalImpact('Digital Development', 'Q3', 88)
  ),
  // 6. Auditor sets interdepartmental impact for QM
  Promise.resolve().then(() =>
    setInterdepartmentalImpact('Quality Management', 'Q3', 92)
  )
];

await Promise.all(promises);
console.log('✅ PASS: All 6 concurrent asynchronous operations completed without errors.');

// Verify Data Integrity after concurrent executions
const freshObjs = getObjectives();
const updatedQm = freshObjs.find((o) => o.id === qmObj.id);
const updatedDd = freshObjs.find((o) => o.id === ddObj.id);
const updatedLf = freshObjs.find((o) => o.id === lfObj.id);

assert.equal(updatedQm?.submissions?.['Q3']?.evidenceLink, 'https://docs.google.com/qm-ev-1', 'QM evidence preserved');
assert.equal(updatedQm?.submissions?.['Q3']?.finalDocumentScore, 80, 'QM audit score preserved');
assert.equal(updatedDd?.submissions?.['Q3']?.evidenceLink, 'https://docs.google.com/dd-ev-1', 'DD evidence preserved');
assert.equal(updatedLf?.submissions?.['Q3']?.incrementAchieved, 3, 'LF metric preserved');

assert.equal(getInterdepartmentalImpact('Digital Development', 'Q3'), 88, 'DD impact preserved');
assert.equal(getInterdepartmentalImpact('Quality Management', 'Q3'), 92, 'QM impact preserved');

console.log('✅ PASS: State consistency and multi-record integrity confirmed (zero lost updates).');

console.log('\n====================================================');
console.log('🎉 CONCURRENCY & INTEGRITY TESTS PASSED (100% SUCCESS)');
console.log('====================================================\n');
