import type { DepartmentName, QuadrimestreControl } from '../types.ts';

export const ALL_DEPARTMENTS: DepartmentName[] = [
  'Digital Development',
  'Brand Strategy',
  'Legal & Finance',
  'Human Resources',
  'Sales & Commercial',
  'Quality Management',
  'RSC',
  'Partnerships',
  'HIVE',
  'WhyME',
  'Executive Board'
];

export const INITIAL_QUADRIMESTRES: QuadrimestreControl[] = [
  {
    period: 'Q1',
    label: '1.º Quadrimestre',
    locked: true
  },
  {
    period: 'Q2',
    label: '2.º Quadrimestre',
    locked: true
  },
  {
    period: 'Q3',
    label: '3.º Quadrimestre',
    locked: false,
    submissionsLocked: false
  },
  {
    period: 'Final',
    label: 'Auditoria Final',
    locked: false
  }
];
