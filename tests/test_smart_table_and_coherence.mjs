import assert from 'node:assert';
import {
  buildSmartTableRowData,
  synthesizeAspectsToHighlight,
  synthesizeStrategies,
  synthesizeIntrospection,
  generateGoogleDocsReport
} from '../src/utils/googleDocsReportGenerator.ts';
import {
  computeDepartmentMetrics,
  isObjectiveWorkedInPeriod
} from '../src/utils/auditCalculations.ts';
import { evaluateObjectiveTimeline } from '../src/utils/auditEvaluationEngine.ts';

console.log('================================================================');
console.log('🧪 TESTES: TABELA SMART 6 COLUNAS & COERÊNCIA DASHBOARD VS RELATÓRIO');
console.log('================================================================\n');

let passCount = 0;
let failCount = 0;

function it(desc, fn) {
  try {
    fn();
    console.log(`✅ PASS: ${desc}`);
    passCount++;
  } catch (err) {
    console.error(`❌ FAIL: ${desc}`);
    console.error(err);
    failCount++;
  }
}

// -----------------------------------------------------------------------------
// CENÁRIO A: Atividade Concluída (4 previstos / 4 realizados)
// -----------------------------------------------------------------------------
it('Cenário A: Atividade concluída (4 previstos / 4 realizados -> Objetivo concluído)', () => {
  const obj = {
    id: 'A.2.1.1.3',
    title: 'Workshops de Capacitação',
    periodicidade: 'Quadrimestral',
    tipoAtividade: 'Atividade',
    resultadoChave: 4,
    primaryDepartment: 'Digital Development',
    sharedDepartments: [],
    q1Achieved: 4,
    q1Percentage: 100,
    submissions: {
      Q1: {
        id: 'sub_a1',
        objectiveId: 'A.2.1.1.3',
        period: 'Q1',
        department: 'Digital Development',
        evidenceLink: 'https://drive.google.com/test',
        submittedAt: '2026-03-01T10:00:00Z',
        submittedBy: 'Audited',
        submissionType: 'Atividade Simples',
        incrementAchieved: 4
      }
    }
  };

  const row = buildSmartTableRowData(obj, 'Q1');
  assert.strictEqual(row.numero, 'A.2.1.1.3');
  assert.strictEqual(row.objetivo, 'Workshops de Capacitação');
  assert.strictEqual(row.aspetos, 'Objetivo concluído');
  assert.strictEqual(row.estrategias, 'Nada a apontar');
  assert.strictEqual(row.introspecao, '-');
  assert.strictEqual(row.estado, '100%');
});

// -----------------------------------------------------------------------------
// CENÁRIO B: Atividade Parcial (2 previstos / 4 realizados) & Singular & Zero
// -----------------------------------------------------------------------------
it('Cenário B1: Atividade parcial (2 previstos / 4 realizados)', () => {
  const obj = {
    id: 'B.1.1.1.1',
    title: 'Sessões de Mentoria',
    periodicidade: 'Quadrimestral',
    tipoAtividade: 'Atividade',
    resultadoChave: 4,
    primaryDepartment: 'Digital Development',
    sharedDepartments: [],
    q1Achieved: 2,
    q1Percentage: 50,
    submissions: {
      Q1: {
        id: 'sub_b1',
        objectiveId: 'B.1.1.1.1',
        period: 'Q1',
        department: 'Digital Development',
        evidenceLink: 'https://drive.google.com/test',
        submittedAt: '2026-03-01T10:00:00Z',
        submittedBy: 'Audited',
        submissionType: 'Atividade Simples',
        incrementAchieved: 2
      }
    }
  };

  const row = buildSmartTableRowData(obj, 'Q1');
  assert.strictEqual(row.numero, 'B.1.1.1.1');
  assert.strictEqual(row.objetivo, 'Sessões de Mentoria');
  assert.strictEqual(row.aspetos, 'Execução parcial: registados 2 de 4 previstos (50%)');
  assert.strictEqual(row.estrategias, 'Nada a apontar');
  assert.strictEqual(row.introspecao, '-');
  assert.strictEqual(row.estado, '50%');
});

it('Cenário B2: Atividade parcial singular (1 previsto / 4 realizados)', () => {
  const obj = {
    id: 'B.1.1.1.2',
    title: 'Sessões de Mentoria Singular',
    periodicidade: 'Quadrimestral',
    tipoAtividade: 'Atividade',
    resultadoChave: 4,
    primaryDepartment: 'Digital Development',
    sharedDepartments: [],
    q1Achieved: 1,
    q1Percentage: 25,
    submissions: {
      Q1: {
        id: 'sub_b2',
        objectiveId: 'B.1.1.1.2',
        period: 'Q1',
        department: 'Digital Development',
        evidenceLink: 'https://drive.google.com/test',
        submittedAt: '2026-03-01T10:00:00Z',
        submittedBy: 'Audited',
        submissionType: 'Atividade Simples',
        incrementAchieved: 1
      }
    }
  };

  const row = buildSmartTableRowData(obj, 'Q1');
  assert.strictEqual(row.aspetos, 'Execução parcial: registado 1 de 4 previstos (25%)');
});

it('Cenário B3: Atividade não executada (0 de 4 realizados)', () => {
  const obj = {
    id: 'B.1.1.1.3',
    title: 'Atividade Pendente',
    periodicidade: 'Quadrimestral',
    tipoAtividade: 'Atividade',
    resultadoChave: 4,
    primaryDepartment: 'Digital Development',
    sharedDepartments: [],
    q1Achieved: 0,
    q1Percentage: 0,
    submissions: {
      Q1: {
        id: 'sub_b3',
        objectiveId: 'B.1.1.1.3',
        period: 'Q1',
        department: 'Digital Development',
        evidenceLink: 'https://drive.google.com/test',
        submittedAt: '2026-03-01T10:00:00Z',
        submittedBy: 'Audited',
        submissionType: 'Atividade Simples',
        incrementAchieved: 0
      }
    }
  };

  const row = buildSmartTableRowData(obj, 'Q1');
  assert.strictEqual(row.aspetos, 'Não executado: registados 0 de 4 previstos (0%)');
  assert.strictEqual(row.estrategias, 'Nada a apontar');
  assert.strictEqual(row.introspecao, '-');
  assert.strictEqual(row.estado, '0%');
});

// -----------------------------------------------------------------------------
// CENÁRIO C: Documento Apenas Formatação
// -----------------------------------------------------------------------------
it('Cenário C: Documento apenas com formatação e comentários reais do auditor', () => {
  const obj = {
    id: 'C.1.1.1.1',
    title: 'Manual de Onboarding',
    periodicidade: 'Anual',
    tipoAtividade: 'Documento',
    resultadoChave: 1,
    primaryDepartment: 'Human Resources',
    sharedDepartments: [],
    submissions: {
      Q1: {
        id: 'sub_c1',
        objectiveId: 'C.1.1.1.1',
        period: 'Q1',
        department: 'Human Resources',
        evidenceLink: 'https://docs.google.com/document/d/12345',
        submittedAt: '2026-03-01T10:00:00Z',
        submittedBy: 'Audited',
        submissionType: 'Documento Elegível',
        finalDocumentScore: 71,
        formattingEvaluation: {
          score: 71,
          evaluatedAt: '2026-03-05T10:00:00Z',
          evaluator: 'Auditor QM',
          criteria: {
            capa: { rating: 'Cumpre' },
            estrutura: { rating: 'Parcial', partialPercentage: 71, comment: 'espaçamento mal mudar para 1.4' },
            tipografia: { rating: 'Cumpre' },
            espacamentos: { rating: 'Cumpre' }
          }
        }
      }
    }
  };

  const row = buildSmartTableRowData(obj, 'Q1');
  assert.strictEqual(row.numero, 'C.1.1.1.1');
  assert.strictEqual(row.objetivo, 'Manual de Onboarding');
  assert.strictEqual(row.aspetos, 'Nota Formatação: 71%\nEstrutura e Navegação (71%)');
  assert.strictEqual(row.estrategias, 'espaçamento mal mudar para 1.4');
  assert.strictEqual(row.introspecao, '-');
  assert.strictEqual(row.estado, '71%');
});

// -----------------------------------------------------------------------------
// CENÁRIO D: Documento Formatação + Conteúdo
// -----------------------------------------------------------------------------
it('Cenário D: Documento com formatação e conteúdo avaliados', () => {
  const obj = {
    id: 'D.1.1.1.1',
    title: 'Relatório Anual de Sustentabilidade',
    periodicidade: 'Anual',
    tipoAtividade: 'Documento',
    resultadoChave: 1,
    primaryDepartment: 'RSC',
    sharedDepartments: [],
    submissions: {
      Q1: {
        id: 'sub_d1',
        objectiveId: 'D.1.1.1.1',
        period: 'Q1',
        department: 'RSC',
        evidenceLink: 'https://docs.google.com/document/d/54321',
        submittedAt: '2026-03-01T10:00:00Z',
        submittedBy: 'Audited',
        submissionType: 'Documento Elegível',
        isSampledForContent: true,
        finalDocumentScore: 77,
        formattingEvaluation: {
          score: 71,
          evaluatedAt: '2026-03-05T10:00:00Z',
          evaluator: 'Auditor QM',
          criteria: {
            capa: { rating: 'Cumpre' },
            estrutura: { rating: 'Parcial', partialPercentage: 71, comment: 'Rever numeração das páginas' },
            tipografia: { rating: 'Cumpre' },
            espacamentos: { rating: 'Cumpre' }
          }
        },
        contentEvaluation: {
          score: 83,
          evaluatedAt: '2026-03-05T10:30:00Z',
          evaluator: 'Auditor QM',
          criteria: {
            proposito_clareza: { rating: 'Parcial', partialPercentage: 83, comment: 'Aprofundar contexto do projeto' },
            coerencia_consistencia: { rating: 'Cumpre' },
            rigor_atualizacao: { rating: 'Cumpre' },
            acabamento_qualidade: { rating: 'Cumpre' },
            usabilidade: { rating: 'Cumpre' }
          }
        }
      }
    }
  };

  const row = buildSmartTableRowData(obj, 'Q1');
  assert.strictEqual(row.numero, 'D.1.1.1.1');
  assert.strictEqual(row.objetivo, 'Relatório Anual de Sustentabilidade');
  assert.strictEqual(
    row.aspetos,
    'Nota Formatação: 71%\nEstrutura e Navegação (71%)\nNota Conteúdo: 83%\nPropósito e Clareza (83%)'
  );
  assert.strictEqual(
    row.estrategias,
    'Rever numeração das páginas\nAprofundar contexto do projeto'
  );
  assert.strictEqual(row.introspecao, '-');
  assert.strictEqual(row.estado, '77%');
});

// -----------------------------------------------------------------------------
// CENÁRIO E: Critérios 100% não aparecem na lista
// -----------------------------------------------------------------------------
it('Cenário E: Critérios com 100% não são listados nos Aspetos a destacar', () => {
  const obj = {
    id: 'E.1.1.1.1',
    title: 'Template Perfeito de Proposta Comercial',
    periodicidade: 'Anual',
    tipoAtividade: 'Documento',
    resultadoChave: 1,
    primaryDepartment: 'Sales & Commercial',
    sharedDepartments: [],
    submissions: {
      Q1: {
        id: 'sub_e1',
        objectiveId: 'E.1.1.1.1',
        period: 'Q1',
        department: 'Sales & Commercial',
        evidenceLink: 'https://docs.google.com/document/d/perfect',
        submittedAt: '2026-03-01T10:00:00Z',
        submittedBy: 'Audited',
        submissionType: 'Documento Elegível',
        finalDocumentScore: 100,
        formattingEvaluation: {
          score: 100,
          evaluatedAt: '2026-03-05T10:00:00Z',
          evaluator: 'Auditor QM',
          criteria: {
            capa: { rating: 'Cumpre' },
            estrutura: { rating: 'Cumpre' },
            tipografia: { rating: 'Cumpre' },
            espacamentos: { rating: 'Cumpre' }
          }
        }
      }
    }
  };

  const row = buildSmartTableRowData(obj, 'Q1');
  assert.strictEqual(row.aspetos, 'Nota Formatação: 100%');
  assert.strictEqual(row.estrategias, 'Nada a apontar');
  assert.strictEqual(row.introspecao, '-');
  assert.strictEqual(row.estado, '100%');
});

// -----------------------------------------------------------------------------
// CENÁRIO F: Objetivo Não Trabalhado no Quadrimestre
// -----------------------------------------------------------------------------
it('Cenário F: Objetivo anual não trabalhado em Q2 é excluído da tabela Q2', () => {
  const objWorkedQ1Only = {
    id: 'F.1.1.1.1',
    title: 'Plano Estratégico Anual',
    periodicidade: 'Anual',
    tipoAtividade: 'Documento',
    resultadoChave: 1,
    primaryDepartment: 'Executive Board',
    sharedDepartments: [],
    q1Achieved: 1,
    q1Percentage: 100,
    q2Achieved: 0,
    q2Percentage: 100,
    submissions: {
      Q1: {
        id: 'sub_f1',
        objectiveId: 'F.1.1.1.1',
        period: 'Q1',
        department: 'Executive Board',
        evidenceLink: 'https://docs.google.com/evidence-q1',
        submittedAt: '2026-03-01T10:00:00Z',
        submittedBy: 'Audited',
        finalDocumentScore: 100
      }
    }
  };

  assert.strictEqual(isObjectiveWorkedInPeriod(objWorkedQ1Only, 'Q1'), true);
  assert.strictEqual(isObjectiveWorkedInPeriod(objWorkedQ1Only, 'Q2'), false);

  // Even if raw Excel import has q2Achieved > 0, without a Q2 submission it must be false
  const objWithRawQ2AchievedNoSubmission = {
    ...objWorkedQ1Only,
    q2Achieved: 1,
    q2Percentage: 100,
    submissions: {
      Q1: objWorkedQ1Only.submissions.Q1
    }
  };
  assert.strictEqual(isObjectiveWorkedInPeriod(objWithRawQ2AchievedNoSubmission, 'Q2'), false);

  const reportQ2 = generateGoogleDocsReport([objWorkedQ1Only], 'Executive Board', 'Q2');
  assert.strictEqual(reportQ2.submittedObjectives.length, 0);
  assert.ok(reportQ2.rawHtmlContent.includes('Nenhum objetivo SMART foi trabalhado/submetido'));
});

// -----------------------------------------------------------------------------
// CENÁRIO G: Coerência Dashboard vs Relatório
// -----------------------------------------------------------------------------
it('Cenário G: Coerência rigorosa de métricas entre computeDepartmentMetrics e o Relatório', () => {
  const objectives = [
    {
      id: 'G.1.1.1.1',
      title: 'Auditoria de Processos Internos',
      periodicidade: 'Quadrimestral',
      tipoAtividade: 'Atividade',
      resultadoChave: 2,
      primaryDepartment: 'Quality Management',
      sharedDepartments: ['Digital Development'],
      q1Achieved: 2,
      q1Percentage: 100,
      submissions: {
        Q1: {
          id: 'sub_g1',
          objectiveId: 'G.1.1.1.1',
          period: 'Q1',
          department: 'Quality Management',
          evidenceLink: 'https://docs.google.com/q1',
          submittedAt: '2026-03-01T10:00:00Z',
          submittedBy: 'QM',
          submissionType: 'Atividade Simples',
          incrementAchieved: 2
        }
      }
    },
    {
      id: 'G.1.1.1.2',
      title: 'Manual de Procedimentos de Qualidade',
      periodicidade: 'Anual',
      tipoAtividade: 'Documento',
      resultadoChave: 1,
      primaryDepartment: 'Quality Management',
      sharedDepartments: [],
      submissions: {
        Q1: {
          id: 'sub_g2',
          objectiveId: 'G.1.1.1.2',
          period: 'Q1',
          department: 'Quality Management',
          evidenceLink: 'https://docs.google.com/q1-doc',
          submittedAt: '2026-03-01T10:00:00Z',
          submittedBy: 'QM',
          submissionType: 'Documento Elegível',
          finalDocumentScore: 80,
          formattingEvaluation: {
            score: 80,
            evaluatedAt: '2026-03-05T10:00:00Z',
            evaluator: 'Auditor',
            criteria: {
              capa: { rating: 'Cumpre' },
              estrutura: { rating: 'Parcial', partialPercentage: 80, comment: 'Ajustar paginação' }
            }
          }
        }
      }
    }
  ];

  const dashboardMetrics = computeDepartmentMetrics(objectives, 'Quality Management', 'Q1');
  const reportData = generateGoogleDocsReport(objectives, 'Quality Management', 'Q1');

  assert.strictEqual(dashboardMetrics.totalObjectives, 2);
  assert.strictEqual(dashboardMetrics.totalBinaryAchieved, 1);
  assert.strictEqual(dashboardMetrics.binaryPercentage, 50);
  assert.strictEqual(dashboardMetrics.progressoInterno, 90);
  assert.strictEqual(reportData.submittedObjectives.length, 2);

  assert.ok(reportData.rawHtmlContent.includes('G.1.1.1.1'));
  assert.ok(reportData.rawHtmlContent.includes('G.1.1.1.2'));
  assert.ok(reportData.rawHtmlContent.includes('Objetivo concluído'));
  assert.ok(reportData.rawHtmlContent.includes('Nota Formatação: 80%'));
});

console.log('\n====================================================');
console.log(`🏁 RESULTADO DOS TESTES: ${passCount} PASSOU, ${failCount} FALHOU`);
console.log('====================================================');

if (failCount > 0) {
  process.exit(1);
} else {
  console.log('🎉 TODOS OS CENÁRIOS OBRIGATÓRIOS PASSARAM COM SUCESSO!');
}
