import { duplicateAndPopulateGoogleDoc, isGoogleDriveConfigured } from '../src/server/googleDocsService.ts';
import { generateGoogleDocsReport, synthesizeAspectsToHighlight, synthesizeStrategies, synthesizeIntrospection } from '../src/utils/googleDocsReportGenerator.ts';
import { computeDepartmentMetrics } from '../src/utils/auditCalculations.ts';
import { evaluateObjectiveTimeline } from '../src/utils/auditEvaluationEngine';
import { getObjectives, initDataStore, setInterdepartmentalImpact, getInterdepartmentalImpact, getInterdepartmentalImpacts } from '../src/server/dataStore.ts';

let passCount = 0;
let failCount = 0;

function testAssert(condition, testName, details = '') {
  if (condition) {
    console.log(`✅ PASS: ${testName}`);
    passCount++;
  } else {
    console.error(`❌ FAIL: ${testName} ${details ? `(${details})` : ''}`);
    failCount++;
  }
}

console.log('================================================================');
console.log('🧪 TESTES: IMPACTO INTERDEPARTAMENTAL & POPULAÇÃO GOOGLE DOCS');
console.log('================================================================\n');

initDataStore();
const allObjectives = getObjectives();
testAssert(allObjectives.length > 0, 'Carregados objetivos da base de dados', `Total: ${allObjectives.length}`);

// --- 1. TESTES DE PERSISTÊNCIA DE IMPACTO INTERDEPARTAMENTAL (GAMIFICATION) ---
console.log('\n--- 1. PERSISTÊNCIA DE IMPACTO INTERDEPARTAMENTAL ---');

const dept = 'Digital Development';
const period = 'Q2';

// Set impact score
const setRes = setInterdepartmentalImpact(dept, period, 85);
testAssert(setRes.success === true, 'Gravação de impacto interdepartamental devolve success: true');
testAssert(setRes.score === 85, 'Nota de impacto gravada = 85%');

// Retrieve impact score
const retrievedImpact = getInterdepartmentalImpact(dept, period);
testAssert(retrievedImpact === 85, 'Leitura de impacto interdepartamental devolve 85%');

const allImpacts = getInterdepartmentalImpacts();
testAssert(allImpacts[`${dept}_${period}`] === 85, 'Impacto interdepartamental presente no mapa geral de persistência');

// --- 2. TESTES DE CÁLCULO E ESTATUTO DEPARTAMENTAL COM COORDENADAS X e Y ---
console.log('\n--- 2. CÁLCULO DE COORDENADAS E ESTATUTO DEPARTAMENTAL ---');

const metricsWithManualImpact = computeDepartmentMetrics(allObjectives, dept, period, 85);
testAssert(metricsWithManualImpact.impactoInterdepartamental === 85, 'Eixo Y reflete a nota de impacto manual (85%)', `${metricsWithManualImpact.impactoInterdepartamental}%`);
testAssert(metricsWithManualImpact.progressoInterno >= 0, 'Eixo X reflete o progresso interno', `${metricsWithManualImpact.progressoInterno}%`);

// Test quadrant logic
if (metricsWithManualImpact.progressoInterno >= 50 && metricsWithManualImpact.impactoInterdepartamental >= 50) {
  testAssert(metricsWithManualImpact.quadrant === 'Campeão', 'Quadrante calculado: Campeão (x >= 50, y >= 50)');
} else if (metricsWithManualImpact.progressoInterno < 50 && metricsWithManualImpact.impactoInterdepartamental >= 50) {
  testAssert(metricsWithManualImpact.quadrant === 'Aventureiro', 'Quadrante calculado: Aventureiro (x < 50, y >= 50)');
}

// --- 3. TESTES DO SERVIÇO GOOGLE DRIVE & POPULAÇÃO AUTOMÁTICA ---
console.log('\n--- 3. SERVIÇO GOOGLE DRIVE & POPULAÇÃO AUTOMÁTICA ---');

const genResult = await duplicateAndPopulateGoogleDoc(allObjectives, dept, period, {
  moderator: 'Tiago Costa',
  secretary: 'Inês Silva',
  head: 'Diretor DD',
  supervisor: 'Vice-Presidente',
  year: 2026
});

testAssert(typeof genResult.isConfigured === 'boolean', 'Status isConfigured devolvido');
testAssert(genResult.title.includes('Digital Development - Relatório Auditoria _ 2º Quadrimestre 2026'), 'Nomenclatura oficial do documento correta', genResult.title);

if (genResult.success) {
  testAssert(Boolean(genResult.docUrl && genResult.docUrl.includes('docs.google.com/document/d/')), 'Documento real gerado e link devolvido', genResult.docUrl);
} else {
  testAssert(Boolean(genResult.fallbackUrl && genResult.fallbackUrl.includes('1fD_47nLuQiDC6fVYO5YRef9H96GAW5AJXqZ4_oobXY0')), 'URL de duplicação do template oficial presente', genResult.fallbackUrl);
}

// Test Report Generator
const report = generateGoogleDocsReport(allObjectives, dept, period);
testAssert(report.department === dept, 'Departamento no relatório correto');
testAssert(report.periodLabel === '2º Quadrimestre 2026', 'Label do período correto');

console.log('\n====================================================');
console.log(`🏁 RESULTADO FINAL: ${passCount} PASSOU, ${failCount} FALHOU`);
console.log('====================================================\n');

if (failCount > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
