import type { FormattingMainCriterion, ContentMainCriterion, RatingOption } from '../types.ts';

/**
 * 4 Critérios Principais Oficiais de Formatação YME
 * Ponderação: Capa (20%), Estrutura (30%), Tipografia (20%), Espaçamentos (20%) -> Total 90% normalizado para 100%
 */
export const FORMATTING_MAIN_CRITERIA: FormattingMainCriterion[] = [
  {
    id: 'capa',
    name: 'Capa',
    weightPct: 20,
    iconName: 'FileText',
    items: [
      {
        id: 'capa_logo',
        name: 'Logótipo (5,00%)',
        weightPct: 5,
        validationRule: 'Deve ter o logótipo da YME no fim da capa.'
      },
      {
        id: 'capa_data',
        name: 'Data (5,00%)',
        weightPct: 5,
        validationRule: 'Deve conter a data da última atualização do documento.'
      },
      {
        id: 'capa_versao',
        name: 'Versão do Documento (5,00%)',
        weightPct: 5,
        validationRule: 'Tem a versão do documento na capa? (ex.: V1, V2).'
      },
      {
        id: 'capa_numeracao',
        name: 'Numeração (5,00%)',
        weightPct: 5,
        validationRule: 'Não deve existir número de página na capa.'
      }
    ]
  },
  {
    id: 'estrutura',
    name: 'Estrutura e Navegação',
    weightPct: 30,
    iconName: 'Compass',
    items: [
      {
        id: 'est_indice',
        name: 'Índice (10,00%)',
        weightPct: 10,
        validationRule: 'Deve estar bem formatado, ser automático, 100% atualizado e os links redirecionam corretamente para os respetivos títulos.'
      },
      {
        id: 'est_cabecalho',
        name: 'Cabeçalho (10,00%)',
        weightPct: 10,
        validationRule: 'Deve estar adaptado e fazer sentido para o documento em questão.'
      },
      {
        id: 'est_numeracao',
        name: 'Numeração de Páginas (10,00%)',
        weightPct: 10,
        validationRule: 'A numeração das páginas deve estar correta e a contagem bem feita.'
      }
    ]
  },
  {
    id: 'tipografia',
    name: 'Tipografia, Alinhamento e Cores',
    weightPct: 20,
    iconName: 'Type',
    items: [
      {
        id: 'tipo_cores',
        name: 'Cores Gerais (5,00%)',
        weightPct: 5,
        validationRule: 'As cores devem ser estritamente respeitadas (Azul: #151e33 e Rosa: #ff6ef6).'
      },
      {
        id: 'tipo_corpo',
        name: 'Corpo do Texto (5,00%)',
        weightPct: 5,
        validationRule: 'O tipo de letra deve ser Open Sans, 11pt, cor Preto, alinhamento Justificado.'
      },
      {
        id: 'tipo_titulos',
        name: 'Títulos (5,00%)',
        weightPct: 5,
        validationRule: 'O tipo de letra deve ser Open Sans, 48pt, alinhados à Esquerda ou ao Centro.'
      },
      {
        id: 'tipo_subtitulos',
        name: 'Subtítulos (5,00%)',
        weightPct: 5,
        validationRule: 'O tipo de letra deve ser Open Sans, 13pt, alinhados à Esquerda. Inclui uma barra vertical rosa do lado esquerdo do texto. (Nota da Numeração/Rodapé: Fonte Open Sans, 8,5pt, cor Azul #151e33. Números a negrito, restante texto normal).'
      }
    ]
  },
  {
    id: 'espacamentos',
    name: 'Espaçamentos e Quebras',
    weightPct: 20,
    iconName: 'Maximize2',
    items: [
      {
        id: 'esp_entrelinhas',
        name: 'Entrelinhas / Texto (10,00%)',
        weightPct: 10,
        validationRule: 'O corpo do texto deve ter espaçamento de 1,4 linhas.'
      },
      {
        id: 'esp_temas',
        name: 'Entre 2 Temas / Títulos (5,00%)',
        weightPct: 5,
        validationRule: 'Deve existir uma quebra de página (1 página inteira de espaçamento) para separar secções principais.'
      },
      {
        id: 'esp_antes',
        name: 'Antes de Subtítulos (2,50%)',
        weightPct: 2.5,
        validationRule: 'Deve existir 1 linha em branco de espaçamento entre os subtítulos (ou antes de começar um novo).'
      },
      {
        id: 'esp_depois',
        name: 'Depois de Subtítulos (2,50%)',
        weightPct: 2.5,
        validationRule: 'Deve existir 1 linha em branco entre o subtítulo e o início do seu respetivo texto.'
      }
    ]
  }
];

/**
 * 5 Critérios Principais Oficiais de Conteúdo YME
 * Ponderação: 20% cada (Total 100%)
 */
export const CONTENT_MAIN_CRITERIA: ContentMainCriterion[] = [
  {
    id: 'proposito_clareza',
    name: 'Propósito e Clareza',
    weightPct: 20,
    iconName: 'Target',
    questions: [
      'O propósito do documento é claro logo no primeiro parágrafo ou secção?',
      'Todo o conteúdo apresentado está alinhado com o título e o objetivo declarado do documento?',
      'Todas as siglas, acrónimos ou termos técnicos estão explicados (pelo menos na sua primeira utilização)?',
      'A informação mais importante está destacada (ex.: negritos, listas) e é fácil de encontrar sem ter de ler o texto todo?'
    ]
  },
  {
    id: 'coerencia_consistencia',
    name: 'Coerência e Consistência',
    weightPct: 20,
    iconName: 'Layers',
    questions: [
      'A estrutura da informação faz sentido (ex.: do mais geral para o mais detalhado, ou passo-a-passo cronológico)?',
      'A leitura flui sem informação redundante ou repetições desnecessárias?',
      'A terminologia é uniforme ao longo de todo o documento (o mesmo conceito tem sempre o mesmo nome)?',
      'As diferentes secções cruzam bem entre si, sem apresentar regras ou instruções contraditórias?'
    ]
  },
  {
    id: 'rigor_atualizacao',
    name: 'Rigor e Atualização',
    weightPct: 20,
    iconName: 'CheckCheck',
    questions: [
      'Os processos ou regras descritos correspondem exatamente ao que se faz na prática (não está obsoleto)?',
      'Todos os links a direcionar para outros documentos ou páginas externas estão funcionais e apontam para a versão mais atual?',
      'As imagens, capturas de ecrã (printscreens) ou diagramas correspondem ao que se vê atualmente nas ferramentas e sistemas?'
    ]
  },
  {
    id: 'acabamento_qualidade',
    name: 'Acabamento e Qualidade Visual',
    weightPct: 20,
    iconName: 'Sparkles',
    questions: [
      'O documento está livre de erros ortográficos ou gramaticais que prejudiquem a credibilidade ou a leitura?',
      'Não existem secções vazias, texto placeholder (ex.: "inserir imagem aqui"), nem frases ou parágrafos que ficaram a meio?',
      'Se existirem tabelas ou gráficos, estes têm título, legenda e contexto suficiente para serem compreendidos?'
    ]
  },
  {
    id: 'usabilidade',
    name: 'Usabilidade',
    weightPct: 20,
    iconName: 'Users',
    questions: [
      'Um novo membro da equipa conseguiria usar este documento para executar uma tarefa ou entender um tema sem precisar de pedir ajuda a um colega?'
    ]
  }
];

/**
 * Converte a opção de rating em multiplicador numérico ou calcula pontos com percentagem parcial
 */
export function getCriterionPoints(
  weightPct: number,
  entry?: { rating: RatingOption; comment?: string; partialPercentage?: number; partialScore?: number } | RatingOption
): { points: number; isValid: boolean; partialPercentage: number } {
  if (!entry) return { points: 0, isValid: false, partialPercentage: 0 };
  
  const rating: RatingOption | undefined = typeof entry === 'object' && entry !== null 
    ? (entry as any).rating 
    : (entry as RatingOption);

  if (!rating) return { points: 0, isValid: false, partialPercentage: 0 };

  if (rating === 'Cumpre') {
    return { points: weightPct, isValid: true, partialPercentage: 100 };
  }
  
  if (rating === 'Não Cumpre') {
    return { points: 0, isValid: true, partialPercentage: 0 };
  }

  if (rating === 'Parcial' || (rating as string) === 'Cumpre Parcialmente') {
    let rawPct = typeof entry === 'object' && entry !== null && typeof (entry as any).partialPercentage === 'number'
      ? (entry as any).partialPercentage
      : 50;
    
    // Strict boundaries: must be integer in (0, 100), i.e. [1, 99]
    const clampedPct = Math.max(1, Math.min(99, Math.round(rawPct)));
    // Calculate points strictly within (0, weightPct) rounded cleanly to 2 decimals
    const points = Math.round((weightPct * (clampedPct / 100)) * 100) / 100;
    return { points, isValid: true, partialPercentage: clampedPct };
  }

  return { points: 0, isValid: false, partialPercentage: 0 };
}

/**
 * Converte a opção de rating em multiplicador numérico simples
 */
export function getRatingMultiplier(rating?: RatingOption | string): number {
  if (!rating) return 0;
  if (rating === 'Cumpre') return 1.0;
  if (rating === 'Parcial' || rating === 'Cumpre Parcialmente') return 0.5;
  if (rating === 'Não Cumpre') return 0.0;
  return 0;
}

/**
 * Calcula a nota de Formatação a partir das avaliações dos 4 critérios principais
 * Retorna { score, complete }
 */
export function calculateFormattingScore(ratings: Record<string, { rating: RatingOption; comment?: string; partialPercentage?: number; partialScore?: number } | RatingOption | undefined>): {
  score: number;
  complete: boolean;
} {
  let totalWeightedScore = 0;
  let totalWeight = 0;
  let complete = true;

  for (const crit of FORMATTING_MAIN_CRITERIA) {
    const rawEntry = ratings[crit.id];
    if (!rawEntry) {
      complete = false;
      totalWeight += crit.weightPct;
      continue;
    }

    const { points, isValid } = getCriterionPoints(crit.weightPct, rawEntry);
    if (!isValid) {
      complete = false;
    } else {
      totalWeightedScore += points;
    }
    totalWeight += crit.weightPct;
  }

  const score = totalWeight > 0 ? Math.round((totalWeightedScore / totalWeight) * 100) : 0;
  return { score, complete };
}

/**
 * Calcula a nota de Conteúdo a partir das avaliações dos 5 critérios principais
 * Retorna { score, complete }
 */
export function calculateContentScore(ratings: Record<string, { rating: RatingOption; comment?: string; partialPercentage?: number; partialScore?: number } | RatingOption | undefined>): {
  score: number;
  complete: boolean;
} {
  let totalWeightedScore = 0;
  let totalWeight = 0;
  let complete = true;

  for (const crit of CONTENT_MAIN_CRITERIA) {
    const rawEntry = ratings[crit.id];
    if (!rawEntry) {
      complete = false;
      totalWeight += crit.weightPct;
      continue;
    }

    const { points, isValid } = getCriterionPoints(crit.weightPct, rawEntry);
    if (!isValid) {
      complete = false;
    } else {
      totalWeightedScore += points;
    }
    totalWeight += crit.weightPct;
  }

  const score = totalWeight > 0 ? Math.round((totalWeightedScore / totalWeight) * 100) : 0;
  return { score, complete };
}

/**
 * Calcula a nota final do documento:
 * - Se foi amostrado para conteúdo: 60% Formatação + 40% Conteúdo
 * - Se não foi amostrado: 100% Formatação
 */
export function calculateFinalDocumentScore(
  formatScore: number,
  contentScore?: number,
  isSampled?: boolean
): number {
  if (isSampled && typeof contentScore === 'number') {
    return Math.round(formatScore * 0.6 + contentScore * 0.4);
  }
  return Math.round(formatScore);
}
