import * as XLSX from 'xlsx';
import { SMARTObjective, AuditPeriod, DepartmentName } from '../types';
import { evaluateObjectiveTimeline } from './auditEvaluationEngine';

/**
 * Generates and triggers download of a genuine .xlsx Excel file
 * containing exclusively the 5 official columns relevant to the selected period:
 * 1. # Objetivo
 * 2. Nome do Objetivo
 * 3. Auditoria #[X]
 * 4. Estado Q[X]
 * 5. Estado Final
 */
export function exportPeriodObjectivesToExcel(
  objectives: SMARTObjective[],
  department: DepartmentName,
  period: AuditPeriod
): void {
  // Filter department objectives (owned by or shared with)
  const deptObjs = objectives.filter(
    (o) => o.primaryDepartment === department || (o.sharedDepartments && o.sharedDepartments.includes(department))
  );

  // Determine period column headers
  let auditColName = 'Auditoria #3';
  let estadoColName = 'Estado Q3';

  if (period === 'Q1') {
    auditColName = 'Auditoria #1';
    estadoColName = 'Estado Q1';
  } else if (period === 'Q2') {
    auditColName = 'Auditoria #2';
    estadoColName = 'Estado Q2';
  } else if (period === 'Q3') {
    auditColName = 'Auditoria #3';
    estadoColName = 'Estado Q3';
  } else if (period === 'Final') {
    auditColName = 'Auditoria Final';
    estadoColName = 'Estado Final (Período)';
  }

  const rows = deptObjs.map((obj) => {
    const timeline = evaluateObjectiveTimeline(obj);

    let auditVal: number = 0;
    let estadoVal: number = 0;

    if (period === 'Q1') {
      auditVal = timeline.q1Achieved;
      estadoVal = timeline.q1Status;
    } else if (period === 'Q2') {
      auditVal = timeline.q2Achieved;
      estadoVal = timeline.q2Status;
    } else if (period === 'Q3') {
      auditVal = timeline.q3Achieved;
      estadoVal = timeline.q3Status;
    } else if (period === 'Final') {
      auditVal = timeline.finalAchieved;
      estadoVal = timeline.finalStatus;
    }

    // Format row with the 5 exact columns
    return {
      '# Objetivo': obj.id,
      'Nome do Objetivo': obj.title,
      [auditColName]: auditVal,
      [estadoColName]: estadoVal,
      'Estado Final': timeline.finalStatus
    };
  });

  // Build Sheet and Workbook
  const worksheet = XLSX.utils.json_to_sheet(rows);

  // Set column widths for clean presentation
  worksheet['!cols'] = [
    { wch: 15 }, // # Objetivo
    { wch: 45 }, // Nome do Objetivo
    { wch: 16 }, // Auditoria #X
    { wch: 16 }, // Estado QX
    { wch: 16 }  // Estado Final
  ];

  const workbook = XLSX.utils.book_new();
  const safeSheetName = `${department.slice(0, 15)}_${period}`;
  XLSX.utils.book_append_sheet(workbook, worksheet, safeSheetName);

  // Generate binary Excel file buffer and trigger download
  const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([excelBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });

  const fileName = `Plano_Atividades_YME_${department.replace(/\s+/g, '_')}_${period}.xlsx`;
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.URL.revokeObjectURL(url);
}
