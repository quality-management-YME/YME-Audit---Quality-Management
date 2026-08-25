import * as XLSX from 'xlsx';
import { SMARTObjective, DepartmentName, AuditPeriod } from '../types';
import { evaluateObjectiveTimeline } from './auditEvaluationEngine';

export function mapResponsavelToDepartment(responsavel: string): { primaryDepartment: DepartmentName; sharedDepartments: string[] } {
  const norm = (responsavel || '').trim();
  if (!norm) {
    return { primaryDepartment: 'Executive Board', sharedDepartments: [] };
  }

  // Split tokens by +, /, ,, or &
  const rawTokens = norm.split(/[+/,&]/).map(t => t.trim()).filter(Boolean);

  // Normalized token classifier
  const classifyToken = (token: string): { dept: DepartmentName; hasR: boolean } | null => {
    const clean = token.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
    if (!clean) return null;

    // Check if token explicitly ends with 'r' or contains explicit indicator
    const hasR = clean.endsWith('r') || token.includes('(R)') || token.includes('(r)') || /\b[rR]\b/.test(token);
    const base = clean.endsWith('r') ? clean.slice(0, -1) : clean;

    if (base === 'brand' || base === 'brandstrategy' || base === 'marketing' || base === 'comunicacao' || base === 'bs') {
      return { dept: 'Brand Strategy', hasR };
    }
    if (base === 'digital' || base === 'digitaldevelopment' || base === 'dev' || base === 'dd' || base === 'ti' || base === 'it') {
      return { dept: 'Digital Development', hasR };
    }
    if (base === 'legal' || base === 'finance' || base === 'legalfinance' || base === 'financas' || base === 'juridico' || base === 'lf') {
      return { dept: 'Legal & Finance', hasR };
    }
    if (base === 'hr' || base === 'humanresources' || base === 'rh' || base === 'recursoshumanos') {
      return { dept: 'Human Resources', hasR };
    }
    if (base === 'sales' || base === 'commercial' || base === 'salescommercial' || base === 'comercial' || base === 'vendas' || base === 'sc') {
      return { dept: 'Sales & Commercial', hasR };
    }
    if (base === 'quality' || base === 'qualitymanagement' || base === 'qm' || base === 'qualidade') {
      return { dept: 'Quality Management', hasR };
    }
    if (base === 'csr' || base === 'csrr' || base === 'rsc' || base === 'rscr' || base === 'responsabilidadesocial') {
      return { dept: 'RSC', hasR: hasR || clean.includes('rsc') || clean.includes('csr') };
    }
    if (base === 'partnerships' || base === 'parcerias' || base === 'part') {
      return { dept: 'Partnerships', hasR };
    }
    if (base === 'hive' || base === 'hiv') {
      return { dept: 'HIVE', hasR };
    }
    if (base === 'whyme' || base === 'whym') {
      return { dept: 'WhyME', hasR };
    }
    if (base === 'exbo' || base === 'executiveboard' || base === 'board' || base === 'direcao' || base === 'eb') {
      return { dept: 'Executive Board', hasR };
    }

    return null;
  };

  let primary: DepartmentName | null = null;
  const sharedSet = new Set<string>();

  // 1. First pass: Look for the token that explicitly has the 'R' suffix
  for (const token of rawTokens) {
    const classified = classifyToken(token);
    if (classified && classified.hasR) {
      primary = classified.dept;
      break;
    }
  }

  // 2. Second pass: If no explicit 'R' found, take the first valid department token as primary
  if (!primary) {
    for (const token of rawTokens) {
      const classified = classifyToken(token);
      if (classified) {
        primary = classified.dept;
        break;
      }
    }
  }

  // Default fallback
  if (!primary) {
    primary = 'Executive Board';
  }

  // 3. Collect other mentioned departments into sharedDepartments
  for (const token of rawTokens) {
    const classified = classifyToken(token);
    if (classified && classified.dept !== primary) {
      sharedSet.add(classified.dept);
    }
  }

  return { primaryDepartment: primary, sharedDepartments: Array.from(sharedSet) };
}

export function parseNumberVal(val: any): number {
  if (val === undefined || val === null || val === '') return 0;
  if (typeof val === 'number') return val;
  const str = String(val).replace(',', '.').replace('%', '').trim();
  const num = parseFloat(str);
  return isNaN(num) ? 0 : num;
}

/**
 * Robust normalization of percentage values from Excel/CSV.
 * In Excel (.xlsx), percentage-formatted cells contain decimal values:
 * 1.0 -> 100%, 0.95 -> 95%, 0.97 -> 97%, 0.7 -> 70%, 0.8 -> 80%, 0.05 -> 5%.
 * In CSV/strings, values may be "100%", "95%", "70", "0.95", "0", "0%", etc.
 */
export function normalizeExcelPercentage(raw: any, meta: number = 1): number {
  if (raw === undefined || raw === null || raw === '') return 0;

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (
      trimmed === '' ||
      trimmed === '0' ||
      trimmed === '0%' ||
      trimmed === '-' ||
      trimmed === '0,0' ||
      trimmed === '0.0' ||
      trimmed.toLowerCase() === 'n/a' ||
      trimmed.toLowerCase() === 'na' ||
      trimmed.toLowerCase() === 'por começar' ||
      trimmed.toLowerCase() === 'por comecar' ||
      trimmed.toLowerCase() === 'pendente'
    ) {
      return 0;
    }

    // Explicit percentage string, e.g. "70%", "100%", "95.5%", "0.95%"
    if (trimmed.includes('%')) {
      const clean = parseFloat(trimmed.replace(',', '.').replace('%', '').trim());
      if (isNaN(clean) || clean <= 0) return 0;
      if (clean > 0 && clean <= 1) return Math.round(clean * 100);
      return Math.min(100, Math.max(0, Math.round(clean)));
    }

    const num = parseFloat(trimmed.replace(',', '.'));
    if (isNaN(num) || num <= 0) return 0;

    // Decimal fractions < 1.0 (e.g. "0.95" = 95%, "0.7" = 70%, "0.97" = 97%)
    if (num > 0 && num < 1) {
      return Math.round(num * 100);
    }

    // Exact 1 when meta is 1 -> 100%
    if (num === 1 && meta === 1) {
      return 100;
    }

    // Number already on 0-100 scale (e.g. "70", "80", "95", "100")
    if (num <= 100) {
      return Math.round(num);
    }

    // Raw count against meta
    if (meta > 0) {
      return Math.min(100, Math.round((num / meta) * 100));
    }
    return 100;
  }

  if (typeof raw === 'number') {
    if (raw <= 0 || isNaN(raw)) return 0;
    // In XLSX, numeric cells formatted as percentage store float decimals < 1.0 (e.g. 0.95 = 95%, 0.7 = 70%)
    if (raw > 0 && raw < 1) {
      return Math.round(raw * 100);
    }
    if (raw === 1 && meta === 1) {
      return 100;
    }
    if (raw <= 100) {
      return Math.round(raw);
    }
    if (meta > 0) {
      return Math.min(100, Math.round((raw / meta) * 100));
    }
    return 100;
  }

  return 0;
}

export interface ParsedRowResult {
  rawRow: any;
  objective?: SMARTObjective;
  error?: string;
  isDuplicate?: boolean;
}

export async function parseExcelOrCsvFile(file: File): Promise<{
  rows: ParsedRowResult[];
  totalFound: number;
  validCount: number;
  errorCount: number;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });

        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        // Convert worksheet to JSON (array of arrays or array of objects)
        const jsonRows: any[] = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

        if (jsonRows.length === 0) {
          return resolve({ rows: [], totalFound: 0, validCount: 0, errorCount: 1 });
        }

        // Detect header row index
        let headerRowIdx = -1;
        for (let i = 0; i < Math.min(10, jsonRows.length); i++) {
          const rowStr = JSON.stringify(jsonRows[i]).toLowerCase();
          if (rowStr.includes('objetivo') || rowStr.includes('pilar') || rowStr.includes('responsável') || rowStr.includes('responsavel')) {
            headerRowIdx = i;
            break;
          }
        }

        if (headerRowIdx === -1) headerRowIdx = 0;

        const headers: string[] = jsonRows[headerRowIdx].map((h: any) => String(h || '').trim());
        const dataRows = jsonRows.slice(headerRowIdx + 1);

        const parsedResults: ParsedRowResult[] = [];
        let validCount = 0;
        let errorCount = 0;

        // Normalization helper for strings
        const normStr = (s: string) =>
          s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

        dataRows.forEach((rowArray: any[], idx: number) => {
          if (!rowArray || rowArray.length === 0 || rowArray.every(cell => cell === undefined || cell === null || cell === '')) {
            return; // skip empty rows
          }

          const rowObj: Record<string, any> = {};
          headers.forEach((h, i) => {
            if (h) rowObj[h] = rowArray[i];
          });

          const getCell = (cIdx: number): string => {
            if (rowArray[cIdx] !== undefined && rowArray[cIdx] !== null) {
              return String(rowArray[cIdx]).trim();
            }
            return '';
          };

          // Safe, 2-phase header finder (Exact match first, then strict substring with length >= 3)
          const getVal = (keywords: string[]): string => {
            const keys = Object.keys(rowObj);

            // Phase 1: Exact Match
            for (const kw of keywords) {
              const normKw = normStr(kw);
              const exactKey = keys.find(k => normStr(k) === normKw);
              if (exactKey && rowObj[exactKey] !== undefined && rowObj[exactKey] !== null && String(rowObj[exactKey]).trim() !== '') {
                return String(rowObj[exactKey]).trim();
              }
            }

            // Phase 2: Substring Match (minimum keyword length 3)
            for (const kw of keywords) {
              if (kw.length < 3) continue;
              const normKw = normStr(kw);
              const subKey = keys.find(k => normStr(k).includes(normKw));
              if (subKey && rowObj[subKey] !== undefined && rowObj[subKey] !== null && String(rowObj[subKey]).trim() !== '') {
                return String(rowObj[subKey]).trim();
              }
            }

            return '';
          };

          const isStandard22Col = rowArray.length >= 18;

          const dimensaoCode = getVal(['# dimensao estrategica', 'dimensao estrategica #', '# dimensao']) || (isStandard22Col ? getCell(0) : '');
          const dimensao = getVal(['dimensao estrategica', 'dimensao']) || (isStandard22Col ? getCell(1) : '') || 'A. Gestão Financeira e Legal';

          const pilarCode = getVal(['# pilar', 'pilar #']) || (isStandard22Col ? getCell(2) : '');
          const pilar = getVal(['pilar']) || (isStandard22Col ? getCell(3) : '') || 'A.1. Enquadramento Legal';

          const areaChaveCode = getVal(['# area-chave', '# area chave', 'area-chave #', 'area chave #']) || (isStandard22Col ? getCell(4) : '');
          const areaChave = getVal(['area-chave', 'area chave', 'chave']) || (isStandard22Col ? getCell(5) : '') || 'A.1.1. Geral';

          const areaRespCode = getVal(['# area de responsabilidade', 'area de responsabilidade #']) || (isStandard22Col ? getCell(6) : '');
          const areaResp = getVal(['area de responsabilidade', 'responsabilidade']) || (isStandard22Col ? getCell(7) : '') || 'A.1.1.1. Geral';

          const objetivoCode = getVal(['# objetivos', '# objetivo', 'objetivos #', 'objetivo #', 'codigo', 'id', 'ref']) || (isStandard22Col ? getCell(8) : '');
          const title = getVal(['objetivos', 'objetivo', 'descricao', 'nome']) || (isStandard22Col ? getCell(9) : '') || `Objetivo ${idx + 1}`;

          const id = objetivoCode || areaRespCode || getVal(['codigo', 'id', 'ref']) || (isStandard22Col ? getCell(8) : '') || `OBJ.${idx + 1}`;

          const periodicidadeRaw = getVal(['periodicidade', 'frequencia']) || (isStandard22Col ? getCell(10) : '') || 'Anual';
          const tipoAtividadeRaw = getVal(['tipo de atividade', 'tipo atividade', 'tipo']) || (isStandard22Col ? getCell(11) : '') || 'Documento';
          const resultadoChaveRaw = getVal(['resultado chave', 'resultado-chave', 'meta']) || (isStandard22Col ? getCell(12) : '1');
          const meta = parseNumberVal(resultadoChaveRaw) || 1;

          // Standard periodicidade
          let periodicidade: 'Anual' | 'Semestral' | 'Quadrimestral' | 'Mensal' = 'Anual';
          if (periodicidadeRaw.toLowerCase().includes('semestral')) periodicidade = 'Semestral';
          else if (periodicidadeRaw.toLowerCase().includes('quadrimestral')) periodicidade = 'Quadrimestral';
          else if (periodicidadeRaw.toLowerCase().includes('mensal')) periodicidade = 'Mensal';

          // Standard tipo de atividade
          const tipoAtividade = tipoAtividadeRaw.toLowerCase().includes('atividade') ? 'Atividade' : 'Documento';

          // Q1 Progress / Achievement (Cell 13: Auditoria #1, Cell 14: Estado Q1)
          const q1RawA = getVal(['auditoria #1', 'auditoria 1', 'marco', 'março']) || (isStandard22Col ? getCell(13) : '');
          const q1RawS = getVal(['estado 1ª', 'estado 1a', 'estado q1', 'estado #1', 'estado 1', 'progresso q1', 'q1 %']) || (isStandard22Col ? getCell(14) : '');

          // Q2 Progress (Cell 15: Auditoria #2, Cell 16: Estado Q2)
          const q2RawA = getVal(['auditoria #2', 'auditoria 2', 'junho']) || (isStandard22Col ? getCell(15) : '');
          const q2RawS = getVal(['estado 2ª', 'estado 2a', 'estado q2', 'estado #2', 'estado 2', 'progresso q2', 'q2 %']) || (isStandard22Col ? getCell(16) : '');

          // Q3 Progress (Cell 17: Auditoria #3, Cell 18: Estado Q3)
          const q3RawA = getVal(['auditoria #3', 'auditoria 3', 'outubro']) || (isStandard22Col ? getCell(17) : '');
          const q3RawS = getVal(['estado 3ª', 'estado 3a', 'estado q3', 'estado #3', 'estado 3', 'progresso q3', 'q3 %']) || (isStandard22Col ? getCell(18) : '');

          // Final Progress (Cell 19: Auditoria Final, Cell 20: Estado Final)
          const finalRawA = getVal(['auditoria final', 'dezembro']) || (isStandard22Col ? getCell(19) : '');
          const finalRawS = getVal(['estado final', 'estado auditoria final', 'progresso final']) || (isStandard22Col ? getCell(20) : '');

          const responsavelStr = getVal(['responsavel', 'responsável', 'departamento', 'owner']) || (isStandard22Col ? getCell(21) : '') || 'Executive Board';

          if (!title || (title === `Objetivo ${idx + 1}` && !id)) {
            parsedResults.push({
              rawRow: rowObj,
              error: `Linha ${idx + headerRowIdx + 2}: Título de objetivo ou identificador não encontrado.`
            });
            errorCount++;
            return;
          }

          const { primaryDepartment, sharedDepartments } = mapResponsavelToDepartment(responsavelStr);

          // Evaluate the full chronological timeline using the central engine
          const timeline = evaluateObjectiveTimeline(
            {
              resultadoChave: meta,
              periodicidade,
              tipoAtividade
            },
            {
              rawA1: parseNumberVal(q1RawA),
              rawS1: q1RawS,
              rawA2: parseNumberVal(q2RawA),
              rawS2: q2RawS,
              rawA3: parseNumberVal(q3RawA),
              rawS3: q3RawS,
              rawAF: parseNumberVal(finalRawA),
              rawSF: finalRawS
            }
          );

          let initialStatus: SMARTObjective['status'] = 'Por Começar';
          if (timeline.globalProgressPct >= 100) {
            initialStatus = 'Atingido';
          } else if (timeline.globalProgressPct >= 70) {
            initialStatus = 'Reta Final';
          } else if (timeline.globalProgressPct > 0) {
            initialStatus = 'Em Execução';
          }

          const newObj: SMARTObjective = {
            id: id || `OBJ_${Date.now()}_${idx}`,
            dimensaoCode,
            dimensaoEstrategica: dimensao,
            pilarCode,
            pilar,
            areaChaveCode,
            areaChave,
            areaRespCode,
            areaResponsabilidade: areaResp,
            objetivoCode: id,
            title,
            periodicidade,
            tipoAtividade,
            resultadoChave: meta,

            q1Achieved: timeline.q1Achieved,
            q1Percentage: timeline.q1Percentage,
            q1Status: timeline.q1Status,

            q2Achieved: timeline.q2Achieved,
            q2Percentage: timeline.q2Percentage,
            q2Status: timeline.q2Status,

            q3Achieved: timeline.q3Achieved,
            q3Percentage: timeline.q3Percentage,
            q3Status: timeline.q3Status,

            finalAchieved: timeline.finalAchieved,
            finalPercentage: timeline.finalPercentage,
            finalStatus: timeline.finalStatus,

            responsavel: responsavelStr,
            primaryDepartment,
            sharedDepartments,
            submissions: {},
            status: initialStatus,
            esforço: 5,
            impacto: 5,
            matrixCategory: 'Prioritário'
          };

          parsedResults.push({
            rawRow: rowObj,
            objective: newObj
          });
          validCount++;
        });

        resolve({
          rows: parsedResults,
          totalFound: parsedResults.length,
          validCount,
          errorCount
        });
      } catch (err: any) {
        reject(err);
      }
    };

    reader.onerror = (error) => reject(error);
    reader.readAsArrayBuffer(file);
  });
}
