import {
  initDataStore,
  getObjectives,
  concludeDepartmentAudit,
  reopenDepartmentAudit
} from '../src/server/dataStore.ts';
import {
  generateGoogleDocsReport,
  synthesizeAspectsToHighlight,
  synthesizeStrategies
} from '../src/utils/googleDocsReportGenerator.ts';

console.log('================================================================');
console.log('🧪 TESTES: CONCLUSÃO & BLOQUEIO, RELATÓRIO GOOGLE DOCS & EXCEL');
console.log('================================================================\n');

initDataStore();
const objectives = getObjectives();
console.log(`✅ PASS: Carregados ${objectives.length} objetivos da base de dados`);

let passCount = 0;
let failCount = 0;

function testAssert(condition, desc) {
  if (condition) {
    console.log(`✅ PASS: ${desc}`);
    passCount++;
  } else {
    console.error(`❌ FAIL: ${desc}`);
    failCount++;
  }
}

// ---------------------------------------------------------
// 1. TEST CONCLUDE & REOPEN AUDIT
// ---------------------------------------------------------
console.log('\n--- 1. CONCLUSÃO E REABERTURA DE AUDITORIA ---');

const concludeRes = concludeDepartmentAudit('Digital Development', 'Q2', 'Auditor QM');
testAssert(concludeRes.success === true, 'Concluir auditoria devolve success: true');
testAssert(concludeRes.status?.isConcluded === true, 'Concluir auditoria marca isConcluded: true');

const reopenRes = reopenDepartmentAudit('Digital Development', 'Q2', 'Auditor QM');
testAssert(reopenRes.success === true, 'Reabrir auditoria devolve success: true');
testAssert(reopenRes.status?.isConcluded === false, 'Reabrir auditoria marca isConcluded: false');

// ---------------------------------------------------------
// 2. TEST GOOGLE DOCS REPORT GENERATOR
// ---------------------------------------------------------
console.log('\n--- 2. GERADOR DE RELATÓRIO GOOGLE DOCS ---');

const mockObjs = [
  {
    id: 'DD.1.1',
    title: 'Manual de Identidade Visual e UI Kit',
    primaryDepartment: 'Digital Development',
    sharedDepartments: [],
    periodicidade: 'Anual',
    tipoAtividade: 'Documento',
    resultadoChave: 1,
    submissions: {
      Q2: {
        id: 'sub_1',
        objectiveId: 'DD.1.1',
        period: 'Q2',
        department: 'Digital Development',
        evidenceLink: 'https://drive.google.com/test_doc',
        submissionType: 'Documento Elegível',
        formattingEvaluation: {
          score: 80,
          criteria: {
            estrutura: { rating: 'Não Cumpre', comment: 'Índice sem numeração automática' },
            capa: { rating: 'Cumpre', comment: '' }
          }
        },
        contentEvaluation: {
          score: 90,
          criteria: {}
        },
        finalDocumentScore: 84
      }
    }
  },
  {
    id: 'DD.1.2',
    title: 'Plano Estratégico Não Submetido',
    primaryDepartment: 'Digital Development',
    sharedDepartments: [],
    periodicidade: 'Anual',
    tipoAtividade: 'Documento',
    resultadoChave: 1,
    submissions: {}
  }
];

const reportData = generateGoogleDocsReport(mockObjs, 'Digital Development', 'Q2');

testAssert(reportData.department === 'Digital Development', 'Departamento correto no relatório');
testAssert(reportData.period === 'Q2', 'Período Q2 correto');
testAssert(reportData.periodLabel === '2º Quadrimestre 2026', 'Label 2º Quadrimestre 2026 correto');

// SMART table must ONLY contain submitted objectives
testAssert(reportData.submittedObjectives.length === 1, 'Tabela SMART filtra apenas objetivos submetidos com evidências (1 de 2)');
testAssert(reportData.submittedObjectives[0].id === 'DD.1.1', 'Objetivo submetido DD.1.1 presente');

// Test aspects synthesis
const aspects = synthesizeAspectsToHighlight(mockObjs[0], 'Q2');
testAssert(aspects.includes('Não cumpre Estrutura e Navegação'), 'Aspetos a destacar sumariza critérios Não Cumpre');

// Test strategies synthesis
const strats = synthesizeStrategies(mockObjs[0], 'Q2');
testAssert(strats.includes('Índice sem numeração automática'), 'Estratégias inclui comentários do auditor');

// Test HTML structure
testAssert(reportData.rawHtmlContent.includes('RELATÓRIO DE ACOMPANHAMENTO DEPARTAMENTAL'), 'Capa presente no relatório HTML com título oficial');
testAssert(reportData.rawHtmlContent.includes('Índice'), 'Índice presente no relatório HTML');
testAssert(reportData.rawHtmlContent.includes('| Introdução'), 'Capítulo 1: Introdução presente');
testAssert(reportData.rawHtmlContent.includes('| Parâmetros Gerais'), 'Capítulo 2: Parâmetros Gerais presente');
testAssert(reportData.rawHtmlContent.includes('| Avaliação Objetivos SMART'), 'Capítulo 3: Avaliação SMART presente');
testAssert(reportData.rawHtmlContent.includes('| Progresso Interno'), 'Capítulo 4: Progresso Interno presente');
testAssert(reportData.rawHtmlContent.includes('| Análise Geral'), 'Capítulo 5: Análise Geral presente');
testAssert(reportData.rawHtmlContent.includes('| Estatuto Departamental'), 'Capítulo 6: Estatuto Departamental presente');
testAssert(reportData.rawHtmlContent.includes('| Evolução'), 'Capítulo 7: Evolução presente');
testAssert(reportData.rawHtmlContent.includes('| Matriz Esforço x Impacto'), 'Capítulo 8: Matriz Esforço x Impacto presente');
testAssert(reportData.rawHtmlContent.includes('| Conclusões e Recomendações'), 'Capítulo 9: Conclusões e Recomendações presente');

console.log(`\n====================================================`);
console.log(`🏁 RESULTADO FINAL: ${passCount} PASSOU, ${failCount} FALHOU`);
console.log(`====================================================\n`);

if (failCount > 0) process.exit(1);