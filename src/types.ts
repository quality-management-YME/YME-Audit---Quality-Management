export type UserRole = 'Auditado' | 'Auditor' | 'Editor';

export type AuditPeriod = 'Q1' | 'Q2' | 'Q3' | 'Final';

export interface QuadrimestreControl {
  period: AuditPeriod;
  label: string;
  locked: boolean;
  submissionsLocked?: boolean;
}

export interface UserSession {
  token: string;
  role: UserRole;
  department?: DepartmentName;
  period?: AuditPeriod;
  authenticatedAt: string;
}

export type ActivityType = 'Documento' | 'Atividade';

export type DepartmentName =
  | 'Digital Development'
  | 'Brand Strategy'
  | 'Legal & Finance'
  | 'Human Resources'
  | 'Sales & Commercial'
  | 'Quality Management'
  | 'RSC'
  | 'Partnerships'
  | 'HIVE'
  | 'WhyME'
  | 'Executive Board';

export type SubmissionType = 'Documento Elegível' | 'Atividade Simples';

export type RatingOption = 'Cumpre' | 'Parcial' | 'Não Cumpre';

export interface FormattingSubItem {
  id: string;
  name: string;
  weightPct: number; // percentage in the category e.g. 5, 10
  validationRule: string;
}

export interface FormattingMainCriterion {
  id: string;
  name: string;
  weightPct: number; // e.g. 20, 30, 20, 20
  iconName?: string;
  items: FormattingSubItem[];
}

export interface ContentMainCriterion {
  id: string;
  name: string;
  weightPct: number; // e.g. 20, 20, 20, 20, 20
  iconName?: string;
  questions: string[];
}

export interface CriterionRatingEntry {
  rating: RatingOption;
  comment?: string;
  partialPercentage?: number; // 1 to 99 (% of the criterion weight)
  partialScore?: number; // Calculated points for this criterion
}

export interface FormattingEvaluation {
  criteria: Record<string, CriterionRatingEntry | { rating: RatingOption; comment?: string; partialPercentage?: number; partialScore?: number }>;
  score: number; // 0 to 100
  evaluatedAt: string;
  evaluator: string;
  isLocked?: boolean;
}

export interface ContentEvaluation {
  criteria: Record<string, CriterionRatingEntry | { rating: RatingOption; comment?: string; partialPercentage?: number; partialScore?: number }>;
  score: number; // 0 to 100
  evaluatedAt: string;
  evaluator: string;
  isLocked?: boolean;
}

export interface EvidenceSubmission {
  id: string;
  objectiveId: string;
  period: AuditPeriod;
  department: string;
  evidenceLink: string;
  notes?: string;
  submittedAt: string;
  submittedBy: string;
  submissionType?: SubmissionType; // Phase 1
  incrementAchieved?: number; // Phase 2 increment for activities/goals
  isLocked?: boolean; // Locked after saving evaluation
  
  // Phase 3 & 4
  formattingEvaluation?: FormattingEvaluation;
  isSampledForContent?: boolean; // 25% random sample flag
  contentEvaluation?: ContentEvaluation;
  
  finalDocumentScore?: number; // Calculated score %
  status?: 'Pendente' | 'Em Análise' | 'Aprovado' | 'Não Conforme';
  auditorComments?: string;
  parecerGlobal?: string;
}

export interface SMARTObjective {
  id: string; // e.g. "A.1.1.1.1." or Obj Code
  dimensaoCode?: string; // e.g. "A" or "# Dimensão Estratégica"
  dimensaoEstrategica: string; // e.g. "A. Gestão Financeira e Legal"
  pilarCode?: string; // e.g. "A.1" or "# Pilar"
  pilar: string; // e.g. "A.1. Enquadramento Legal"
  areaChaveCode?: string; // e.g. "A.1.1" or "# Área-Chave"
  areaChave: string; // e.g. "A.1.1. Legalidade em Projetos"
  areaRespCode?: string; // e.g. "A.1.1.1" or "# Área de Responsabilidade"
  areaResponsabilidade: string; // e.g. "A.1.1.1. Projetos Externos"
  objetivoCode?: string; // e.g. "A.1.1.1.1." or "# Objetivos"
  title: string;
  periodicidade: 'Anual' | 'Semestral' | 'Quadrimestral' | 'Mensal';
  tipoAtividade: ActivityType;
  resultadoChave: number; // e.g., 15, 1, 30, 80000
  
  // Historical Period Records & Auditorias
  q1Achieved: number;
  q1Percentage: number; // e.g. 20 (0.20)
  q1Status?: string | number; // Estado Auditoria #1 (Março)
  
  q2Achieved: number;
  q2Percentage: number;
  q2Status?: string | number; // Estado Auditoria #2 (Junho)
  
  q3Achieved: number;
  q3Percentage: number;
  q3Status?: string | number; // Estado Auditoria #3 (Outubro)
  
  finalAchieved: number;
  finalPercentage: number;
  finalStatus?: string | number; // Estado Auditoria Final (Dezembro)
  
  responsavel: string; // Raw responsavel field e.g. LegalR, DigitalR, BrandR...
  primaryDepartment: DepartmentName;
  sharedDepartments: string[]; // List of other departments involved
  
  // Current evidence submissions
  submissions: Partial<Record<AuditPeriod, EvidenceSubmission>>;
  
  // Status mapping
  status: 'Por Começar' | 'Em Execução' | 'Reta Final' | 'Atingido' | 'Expectativas Superadas';
  
  // Matrix attributes
  esforço?: number; // 1 to 10
  impacto?: number; // 1 to 10
  matrixCategory?: 'Prioritário' | 'Ver e Agir' | 'Complexo' | 'Descartar';
}

export interface DepartmentMetrics {
  department: DepartmentName;
  totalObjectives: number;
  totalBinaryAchieved: number;
  binaryPercentage: number;
  
  // Distribution
  porComecarCount: number;
  emExecucaoCount: number;
  retaFinalCount: number;
  atingidoCount: number;
  expectativasSuperadasCount: number;
  
  // Shared
  sharedTotal: number;
  sharedAchieved: number;
  sharedPercentage: number;
  
  // Non-binary progress
  nonBinaryProgress: number; // average %
  progressoInterno: number; // X axis %
  impactoInterdepartamental: number; // Y axis %
  quadrant: 'Campeão' | 'Aventureiro' | 'Iniciante' | 'Caminhante';
  
  // Formatting & Content Audit Averages
  avgFormatScore: number;
  avgContentScore: number;
  avgFinalDocScore: number;
}

export interface DepartmentAuditStatus {
  department: DepartmentName;
  period: AuditPeriod;
  isConcluded: boolean;
  concludedAt?: string;
  concludedBy?: string;
}

