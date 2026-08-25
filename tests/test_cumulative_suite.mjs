import { evaluateObjectiveTimeline } from '../src/utils/auditEvaluationEngine.ts';
import { synthesizeAspectsToHighlight, synthesizeStrategies } from '../src/utils/googleDocsReportGenerator.ts';
import { computeDepartmentMetrics } from '../src/utils/auditCalculations.ts';
import assert from 'assert';

console.log('--- Test 1: Atividade Anual Cumulativa 60% + 50% = 110% ---');
const obj1 = {
  id: 'OBJ_ACT_001',
  title: 'Análise de Risco',
  primaryDepartment: 'Quality Management',
  tipoAtividade: 'Atividade',
  periodicidade: 'Anual',
  resultadoChave: 1,
  q1Achieved: 0.3,
  q2Achieved: 0.3,
  q3Achieved: 0.5,
  finalAchieved: 0
};
const t1 = evaluateObjectiveTimeline(obj1);
assert.strictEqual(t1.q2Percentage, 60);
assert.strictEqual(t1.q3Percentage, 110);
assert.strictEqual(t1.globalProgressPct, 110);
console.log('PASS: Atividade Anual 60% + 50% = 110%');

console.log('--- Test 2: Aspetos a destacar ---');
const obj2 = {
  id: 'OBJ_FLAWED',
  title: 'Documento com Falhas',
  primaryDepartment: 'Digital Development',
  tipoAtividade: 'Documento',
  periodicidade: 'Anual',
  resultadoChave: 1,
  submissions: {
    Q3: {
      id: 's_flaw',
      evidenceLink: 'https://...',
      notes: 'Nota do auditado privada',
      submissionType: 'Documento Elegível',
      formattingEvaluation: {
        score: 65,
        criteria: {
          estrutura: { rating: 'Não Cumpre' },
          capa: { rating: 'Parcial', partialPercentage: 50 }
        }
      }
    }
  }
};
const aspects = synthesizeAspectsToHighlight(obj2, 'Q3');
assert.ok(!aspects.includes('Nota do auditado'));
assert.ok(aspects.includes('Não cumpre Estrutura e Navegação'));
assert.ok(aspects.includes('Cumprimento parcial em Capa (50%)'));
console.log('PASS: Aspetos a destacar formatado sem notas do auditado:', aspects);

console.log('--- Test 3: Estratégias ---');
const obj3 = {
  id: 'OBJ_AUDITOR_NOTES',
  title: 'Com Notas do Auditor',
  primaryDepartment: 'Brand Strategy',
  tipoAtividade: 'Documento',
  periodicidade: 'Anual',
  resultadoChave: 1,
  submissions: {
    Q3: {
      id: 's_an',
      evidenceLink: 'https://...',
      submissionType: 'Documento Elegível',
      formattingEvaluation: {
        score: 75,
        criteria: {
          tipografia: { rating: 'Parcial', comment: 'Uniformizar tipografia para Open Sans 11pt' },
          espacamentos: { rating: 'Não Cumpre', comment: 'Corrigir margem superior para 2.5cm' }
        }
      }
    }
  }
};
const strats = synthesizeStrategies(obj3, 'Q3');
assert.ok(strats.includes('Uniformizar tipografia para Open Sans 11pt'));
assert.ok(strats.includes('Corrigir margem superior para 2.5cm'));
console.log('PASS: Estratégias com notas do auditor:', strats);

console.log('--- Test 4: Estratégias sem notas ---');
const obj4 = {
  id: 'OBJ_NO_NOTES',
  title: 'Sem Notas',
  primaryDepartment: 'Executive Board',
  tipoAtividade: 'Documento',
  periodicidade: 'Anual',
  resultadoChave: 1,
  submissions: {
    Q3: {
      id: 's_nn',
      evidenceLink: 'https://...',
      submissionType: 'Documento Elegível',
      formattingEvaluation: {
        score: 100,
        criteria: {
          capa: { rating: 'Cumpre' }
        }
      }
    }
  }
};
const strats4 = synthesizeStrategies(obj4, 'Q3');
assert.strictEqual(strats4, '-');
console.log('PASS: Estratégias sem notas retorna -');

console.log('ALL TESTS PASSED SUCCESSFULLY!');