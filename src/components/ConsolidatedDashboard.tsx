import React, { useState, useEffect, useMemo } from 'react';
import { SMARTObjective, DepartmentName, AuditPeriod } from '../types';
import {
  computeDepartmentMetrics,
  getPeriodCompliancePct,
  getGlobalProgressPct,
  getAuditStatus,
  getPeriodExpectedTarget
} from '../utils/auditCalculations';
import { evaluateObjectiveTimeline } from '../utils/auditEvaluationEngine';
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  ZAxis,
  ReferenceLine
} from 'recharts';
import {
  Award,
  FileText,
  TrendingUp,
  Calendar,
  Layers,
  BarChart3,
  PieChart as PieIcon,
  Compass,
  Share2,
  CheckCircle2,
  ArrowUpRight,
  ShieldAlert
} from 'lucide-react';

interface ConsolidatedDashboardProps {
  objectives: SMARTObjective[];
  selectedDept: DepartmentName;
  selectedPeriod: AuditPeriod;
}

// Custom High-End Recharts Tooltip
const CustomChartTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-[#0f172a]/95 backdrop-blur-md border border-slate-700/60 p-3 rounded-xl shadow-2xl text-xs space-y-1.5 min-w-[160px]">
        {label && <p className="font-bold text-slate-200 border-b border-slate-700/50 pb-1">{label}</p>}
        {payload.map((entry: any, index: number) => (
          <div key={`tooltip-item-${index}`} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-slate-300">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color || entry.fill }} />
              {entry.name}:
            </span>
            <span className="font-mono font-bold text-white">
              {entry.value !== undefined ? `${entry.value}${entry.unit || (typeof entry.value === 'number' && entry.name.includes('%') ? '' : '')}` : ''}
            </span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

export const ConsolidatedDashboard: React.FC<ConsolidatedDashboardProps> = ({
  objectives,
  selectedDept,
  selectedPeriod
}) => {
  const [activeDimensionTab, setActiveDimensionTab] = useState<'resp' | 'chave' | 'pilar'>('resp');
  const [impactScores, setImpactScores] = useState<Record<string, number>>({});

  const impactKey = `${selectedDept}_${selectedPeriod}`;

  // Fetch persisted impact scores
  const fetchImpactScores = async () => {
    try {
      const res = await fetch('/api/audits/interdepartmental-impact');
      const data = await res.json();
      if (data && data.impacts) {
        setImpactScores(data.impacts);
      }
    } catch (err) {
      console.warn('Could not fetch interdepartmental impact scores:', err);
    }
  };

  useEffect(() => {
    fetchImpactScores();
  }, []);

  const currentManualImpact = impactScores[impactKey];
  
  const metrics = useMemo(() => {
    return computeDepartmentMetrics(objectives, selectedDept, selectedPeriod, currentManualImpact);
  }, [objectives, selectedDept, selectedPeriod, currentManualImpact]);

  // Objectives strictly owned by this department
  const deptObjs = useMemo(() => {
    return objectives.filter((o) => o.primaryDepartment === selectedDept);
  }, [objectives, selectedDept]);

  // 1. SMART Objectives (Binary vs Non-Binary)
  const smartBinaryData = useMemo(() => [
    { name: 'Atingidos (100%)', value: metrics.totalBinaryAchieved, color: '#ff6ef6' },
    { name: 'Não Atingidos (0%)', value: metrics.totalObjectives - metrics.totalBinaryAchieved, color: '#0f172a' }
  ], [metrics.totalBinaryAchieved, metrics.totalObjectives]);

  // 2. Objectives by Status (5 levels)
  const statusChartData = useMemo(() => {
    const status5Levels = {
      porComecar: 0,
      emExecucao: 0,
      retaFinal: 0,
      atingido: 0,
      expectativasSuperadas: 0
    };

    deptObjs.forEach((o) => {
      const timeline = evaluateObjectiveTimeline(o);
      const score = selectedPeriod === 'Q1' ? timeline.q1Percentage : selectedPeriod === 'Q2' ? timeline.q2Percentage : selectedPeriod === 'Q3' ? timeline.q3Percentage : timeline.finalPercentage;
      if (score > 100) status5Levels.expectativasSuperadas++;
      else if (score === 100) status5Levels.atingido++;
      else if (score >= 70) status5Levels.retaFinal++;
      else if (score > 0) status5Levels.emExecucao++;
      else status5Levels.porComecar++;
    });

    return [
      { name: 'Por Começar (0%)', count: status5Levels.porComecar, color: '#94a3b8' },
      { name: 'Em Execução (1-69%)', count: status5Levels.emExecucao, color: '#3b82f6' },
      { name: 'Reta Final (70-99%)', count: status5Levels.retaFinal, color: '#f59e0b' },
      { name: 'Atingido (100%)', count: status5Levels.atingido, color: '#ff6ef6' },
      { name: 'Superadas (>100%)', count: status5Levels.expectativasSuperadas, color: '#10b981' }
    ];
  }, [deptObjs, selectedPeriod]);

  // 3. Shared Objectives Progress Data
  const sharedObjs = useMemo(() => {
    return objectives.filter(
      (o) => o.primaryDepartment === selectedDept && o.sharedDepartments && o.sharedDepartments.length > 0
    );
  }, [objectives, selectedDept]);

  const sharedComparisonData = useMemo(() => {
    let sharedBinaryAchieved = 0;
    let sharedNonBinarySum = 0;
    sharedObjs.forEach((o) => {
      const timeline = evaluateObjectiveTimeline(o);
      const score = selectedPeriod === 'Q1' ? timeline.q1Percentage : selectedPeriod === 'Q2' ? timeline.q2Percentage : selectedPeriod === 'Q3' ? timeline.q3Percentage : timeline.finalPercentage;
      sharedNonBinarySum += Math.min(100, score);
      if (score >= 100) sharedBinaryAchieved++;
    });
    const sharedBinaryPct = sharedObjs.length > 0 ? Math.round((sharedBinaryAchieved / sharedObjs.length) * 100) : 0;
    const sharedNonBinaryAvg = sharedObjs.length > 0 ? Math.round(sharedNonBinarySum / sharedObjs.length) : 0;

    return [
      { name: 'Objetivos Partilhados', AvaliacaoBinaria: sharedBinaryPct, AvaliacaoNaoBinaria: sharedNonBinaryAvg }
    ];
  }, [sharedObjs, selectedPeriod]);

  // 4. Aggregations by Áreas de Responsabilidade
  const areaRespMap: Record<string, { binarySum: number; nonBinary100Sum: number; acumulativoSum: number; ultrapassadoSum: number; count: number }> = {};
  deptObjs.forEach((o) => {
    const area = o.areaResponsabilidade || 'Geral';
    if (!areaRespMap[area]) areaRespMap[area] = { binarySum: 0, nonBinary100Sum: 0, acumulativoSum: 0, ultrapassadoSum: 0, count: 0 };
    areaRespMap[area].count++;
    const timeline = evaluateObjectiveTimeline(o);
    const score = selectedPeriod === 'Q1' ? timeline.q1Percentage : selectedPeriod === 'Q2' ? timeline.q2Percentage : selectedPeriod === 'Q3' ? timeline.q3Percentage : timeline.finalPercentage;

    if (score >= 100) areaRespMap[area].binarySum += 100;
    areaRespMap[area].nonBinary100Sum += Math.min(100, score);
    areaRespMap[area].acumulativoSum += Math.min(100, score);
    if (score > 100) areaRespMap[area].ultrapassadoSum += (score - 100);
  });

  const areaResp100Data = Object.entries(areaRespMap).map(([area, val]) => ({
    name: area.length > 20 ? area.slice(0, 18) + '...' : area,
    fullName: area,
    AvaliacaoBinaria: Math.round(val.binarySum / val.count),
    AvaliacaoNaoBinaria: Math.round(val.nonBinary100Sum / val.count)
  }));

  const areaRespAcumData = Object.entries(areaRespMap).map(([area, val]) => ({
    name: area.length > 20 ? area.slice(0, 18) + '...' : area,
    fullName: area,
    ProgressoAcumulado: Math.round(val.acumulativoSum / val.count),
    ProgressoUltrapassado: Math.round(val.ultrapassadoSum / val.count)
  }));

  // 5. Aggregations by Áreas-Chave
  const areaChaveMap: Record<string, { binarySum: number; nonBinary100Sum: number; acumulativoSum: number; count: number }> = {};
  deptObjs.forEach((o) => {
    const chave = o.areaChave || 'Geral';
    if (!areaChaveMap[chave]) areaChaveMap[chave] = { binarySum: 0, nonBinary100Sum: 0, acumulativoSum: 0, count: 0 };
    areaChaveMap[chave].count++;
    const timeline = evaluateObjectiveTimeline(o);
    const score = selectedPeriod === 'Q1' ? timeline.q1Percentage : selectedPeriod === 'Q2' ? timeline.q2Percentage : selectedPeriod === 'Q3' ? timeline.q3Percentage : timeline.finalPercentage;

    if (score >= 100) areaChaveMap[chave].binarySum += 100;
    areaChaveMap[chave].nonBinary100Sum += Math.min(100, score);
    areaChaveMap[chave].acumulativoSum += score;
  });

  const areaChaveChartData = Object.entries(areaChaveMap).map(([chave, val]) => ({
    name: chave.length > 20 ? chave.slice(0, 18) + '...' : chave,
    fullName: chave,
    AvaliacaoBinaria: Math.round(val.binarySum / val.count),
    AvaliacaoNaoBinaria: Math.round(val.nonBinary100Sum / val.count)
  }));

  // 6. Aggregations by Pilares
  const pilarMap: Record<string, { binarySum: number; nonBinary100Sum: number; count: number }> = {};
  deptObjs.forEach((o) => {
    const p = o.pilar || 'Geral';
    if (!pilarMap[p]) pilarMap[p] = { binarySum: 0, nonBinary100Sum: 0, count: 0 };
    pilarMap[p].count++;
    const timeline = evaluateObjectiveTimeline(o);
    const score = selectedPeriod === 'Q1' ? timeline.q1Percentage : selectedPeriod === 'Q2' ? timeline.q2Percentage : selectedPeriod === 'Q3' ? timeline.q3Percentage : timeline.finalPercentage;

    if (score >= 100) pilarMap[p].binarySum += 100;
    pilarMap[p].nonBinary100Sum += Math.min(100, score);
  });

  const pilarChartData = Object.entries(pilarMap).map(([pilar, val]) => ({
    name: pilar.length > 25 ? pilar.slice(0, 22) + '...' : pilar,
    fullName: pilar,
    AvaliacaoBinaria: Math.round(val.binarySum / val.count),
    AvaliacaoNaoBinaria: Math.round(val.nonBinary100Sum / val.count)
  }));

  // 7. Estatuto Departamental Matrix Point: x = Progresso Interno, y = Impacto Interdepartamental
  const scatterPointData = [
    {
      x: metrics.progressoInterno,
      y: metrics.impactoInterdepartamental,
      name: selectedDept,
      quadrant: metrics.quadrant
    }
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 font-sans">
      
      {/* Executive Header Banner */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#0f172a] via-[#151e33] to-[#1e293b] text-white rounded-3xl p-6 sm:p-8 shadow-xl border border-slate-800/80">
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#ff6ef6]/5 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-[#ff6ef6] text-[#0f172a] text-xs font-black px-3.5 py-1 rounded-full uppercase tracking-wider shadow-sm">
                {selectedDept}
              </span>
              <span className="text-xs text-slate-300 font-bold bg-slate-800/90 px-3 py-1 rounded-full border border-slate-700/80 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#ff6ef6]" />
                Período: <strong className="text-white">{selectedPeriod}</strong>
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white uppercase font-display">
              Dashboard Operacional do Auditor
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-3xl leading-relaxed">
              Painel analítico consolidado em conformidade direta com a metodologia oficial do <strong className="text-white">Relatório de Auditoria YME</strong>.
            </p>
          </div>

          <div className="flex items-center gap-3 bg-slate-900/60 p-3.5 rounded-2xl border border-slate-700/60 backdrop-blur-sm self-start md:self-auto">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#ff6ef6] to-[#d946ef] flex items-center justify-center text-[#0f172a] font-black shadow-md">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">Estatuto Atual</span>
              <span className="text-base font-black text-white">{metrics.quadrant}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Hero KPIs Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        
        {/* Card 1 */}
        <div className="group relative bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-lg transition-all duration-300 flex flex-col justify-between overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-slate-400 to-slate-600 group-hover:h-1.5 transition-all" />
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Total Objetivos SMART</span>
            <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl sm:text-4xl font-black font-mono text-[#0f172a] tracking-tight">{metrics.totalObjectives}</span>
              <span className="text-xs font-semibold text-slate-400">metas</span>
            </div>
            <span className="text-[11px] text-slate-400 block font-medium mt-1">Plano de Atividades Oficial</span>
          </div>
        </div>

        {/* Card 2 */}
        <div className="group relative bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-lg transition-all duration-300 flex flex-col justify-between overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#ff6ef6] to-[#d946ef] group-hover:h-1.5 transition-all" />
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Progresso Interno (Eixo X)</span>
            <div className="w-9 h-9 rounded-xl bg-pink-50 flex items-center justify-center text-[#ff6ef6]">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl sm:text-4xl font-black font-mono text-[#ff6ef6] tracking-tight">{metrics.progressoInterno}%</span>
            </div>
            <span className="text-[11px] text-slate-400 block font-medium mt-1">Avaliação Não Binária Ponderada</span>
          </div>
        </div>

        {/* Card 3 */}
        <div className="group relative bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-lg transition-all duration-300 flex flex-col justify-between overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-400 to-amber-600 group-hover:h-1.5 transition-all" />
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">Estatuto Departamental</span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 flex items-center justify-center text-amber-500">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <span className="text-2xl sm:text-3xl font-black text-amber-600 block tracking-tight">{metrics.quadrant}</span>
            <span className="text-[11px] text-slate-400 block font-medium mt-1 font-mono">
              (x: {metrics.progressoInterno}%, y: {metrics.impactoInterdepartamental}%)
            </span>
          </div>
        </div>

      </div>

      {/* ========================================== */}
      {/* SECTION 1: SMART OBJECTIVES & STATUS DISTRIB */}
      {/* ========================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* Chart 1: Objetivos SMART Atingidos vs Não Atingidos */}
        <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs hover:shadow-md transition-all space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-sm font-black text-[#0f172a] uppercase tracking-wider flex items-center gap-2">
                <PieIcon className="w-4 h-4 text-[#ff6ef6]" />
                Objetivos SMART: Atingidos vs. Não Atingidos
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Avaliação Binária (100% vs 0%) no {selectedPeriod}
              </p>
            </div>
            <span className="text-xs font-mono font-black text-[#ff6ef6] bg-[#0f172a] px-3 py-1 rounded-full shadow-xs">
              {metrics.binaryPercentage}% Atingidos
            </span>
          </div>

          <div className="h-68">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={smartBinaryData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={90}
                  paddingAngle={5}
                  dataKey="value"
                  label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                >
                  {smartBinaryData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip content={<CustomChartTooltip />} />
                <Legend verticalAlign="bottom" height={36} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Objetivos por Estado de Conclusão (5 Níveis) */}
        <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs hover:shadow-md transition-all space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-sm font-black text-[#0f172a] uppercase tracking-wider flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-blue-600" />
                Objetivos por Estado de Conclusão
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Distribuição pelos 5 estados do relatório oficial YME
              </p>
            </div>
          </div>

          <div className="h-68">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusChartData} layout="vertical" margin={{ left: 10, right: 30, top: 10, bottom: 10 }}>
                <XAxis type="number" allowDecimals={false} stroke="#94a3b8" />
                <YAxis dataKey="name" type="category" width={140} tick={{ fontSize: 10, fontWeight: 700, fill: '#334155' }} />
                <Tooltip content={<CustomChartTooltip />} />
                <Bar dataKey="count" name="Quantidade" fill="#3b82f6" radius={[0, 8, 8, 0]}>
                  {statusChartData.map((entry, index) => (
                    <Cell key={`cell-status-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

      </div>

      {/* ========================================== */}
      {/* SECTION 2: OBJETIVOS PARTILHADOS & ESTATUTO MATRIZ */}
      {/* ========================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* Chart 3: Objetivos Partilhados */}
        <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs hover:shadow-md transition-all space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-sm font-black text-[#0f172a] uppercase tracking-wider flex items-center gap-2">
                <Share2 className="w-4 h-4 text-purple-600" />
                Objetivos Partilhados Interdepartamentais
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {sharedObjs.length} objetivos em colaboração interdepartamental
              </p>
            </div>
            <span className="text-xs font-bold text-slate-700 bg-slate-100 px-3 py-1 rounded-full border border-slate-200">
              {metrics.sharedAchieved} de {metrics.sharedTotal} concluídos
            </span>
          </div>

          <div className="h-68">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sharedComparisonData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                <XAxis dataKey="name" tick={{ fontSize: 11, fontWeight: 700, fill: '#334155' }} />
                <YAxis domain={[0, 100]} stroke="#94a3b8" />
                <Tooltip content={<CustomChartTooltip />} />
                <Legend verticalAlign="bottom" />
                <Bar dataKey="AvaliacaoBinaria" fill="#0f172a" name="Avaliação Binária (%)" radius={[6, 6, 0, 0]} />
                <Bar dataKey="AvaliacaoNaoBinaria" fill="#ff6ef6" name="Avaliação Não Binária (%)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 4: Estatuto Departamental Matrix (2D Scatter Plot) */}
        <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs hover:shadow-md transition-all space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-sm font-black text-[#0f172a] uppercase tracking-wider flex items-center gap-2">
                <Compass className="w-4 h-4 text-amber-500" />
                Matriz de Estatuto Departamental
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Eixo X: Progresso Interno ({metrics.progressoInterno}%) &bull; Eixo Y: Gamification ({metrics.impactoInterdepartamental}%)
              </p>
            </div>
            <span className="text-xs font-black uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300 px-3 py-1 rounded-full">
              {metrics.quadrant}
            </span>
          </div>

          <div className="h-68">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                <XAxis type="number" dataKey="x" name="Progresso Interno" domain={[0, 100]} unit="%" label={{ value: 'Progresso Interno (x)', position: 'insideBottom', offset: -10, fontSize: 10, fill: '#64748b' }} stroke="#94a3b8" />
                <YAxis type="number" dataKey="y" name="Impacto Interdepartamental" domain={[0, 100]} unit="%" label={{ value: 'Impacto Gamification (y)', angle: -90, position: 'insideLeft', fontSize: 10, fill: '#64748b' }} stroke="#94a3b8" />
                <ZAxis range={[240, 240]} />
                <ReferenceLine x={50} stroke="#cbd5e1" strokeDasharray="3 3" />
                <ReferenceLine y={50} stroke="#cbd5e1" strokeDasharray="3 3" />
                <Tooltip content={<CustomChartTooltip />} cursor={{ strokeDasharray: '3 3' }} />
                <Scatter name={selectedDept} data={scatterPointData} fill="#ff6ef6" shape="circle" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>

          {/* Enquadramento Oficial YME */}
          <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/80 text-xs text-slate-700 leading-relaxed">
            <strong className="text-[#0f172a] font-bold block mb-1">
              Perfil {metrics.quadrant}:
            </strong>
            {metrics.quadrant === 'Campeão' && (
              <span>Está de parabéns, conseguiram fortalecer a vossa presença para além do departamento sem comprometer o desenvolvimento dos objetivos departamentais. Devem ambicionar continuar deste modo!</span>
            )}
            {metrics.quadrant === 'Aventureiro' && (
              <span>Tem sido muito assíduo nos momentos que a YME proporciona, devendo continuar com esse empenho, mas não se deve esquecer de apostar de igual forma nos objetivos departamentais!</span>
            )}
            {metrics.quadrant === 'Iniciante' && (
              <span>Deve apostar em fortalecer laços com todos os membros da YME, tendo sempre em mente o trabalho departamental, desde o planeamento à execução.</span>
            )}
            {metrics.quadrant === 'Caminhante' && (
              <span>O balanço do trabalho departamental é positivo, devendo ser aplicado o mesmo empenho na estimulação das relações interpessoais com os restantes departamentos e assiduidade nos momentos interdepartamentais.</span>
            )}
          </div>
        </div>

      </div>

      {/* ========================================== */}
      {/* SECTION 3: ÁREAS DE RESPONSABILIDADE, CHAVE & PILARES */}
      {/* ========================================== */}
      <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs space-y-6">
        
        {/* Sub-Tabs for Dimensions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-4 gap-4">
          <div>
            <h3 className="text-base font-black text-[#0f172a] uppercase tracking-wider flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#ff6ef6]" />
              Análise Estrutural por Dimensões Organizacionais
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Comparativo detalhado: Avaliação a 100% (Binária vs Não Binária) e Avaliação Acumulativa
            </p>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-2xl border border-slate-200/80 self-start sm:self-auto">
            <button
              onClick={() => setActiveDimensionTab('resp')}
              className={`px-3.5 py-1.5 text-xs font-black uppercase tracking-wider rounded-xl transition-all cursor-pointer ${
                activeDimensionTab === 'resp'
                  ? 'bg-[#0f172a] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white/60'
              }`}
            >
              Áreas de Resp.
            </button>

            <button
              onClick={() => setActiveDimensionTab('chave')}
              className={`px-3.5 py-1.5 text-xs font-black uppercase tracking-wider rounded-xl transition-all cursor-pointer ${
                activeDimensionTab === 'chave'
                  ? 'bg-[#0f172a] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white/60'
              }`}
            >
              Áreas-Chave
            </button>

            <button
              onClick={() => setActiveDimensionTab('pilar')}
              className={`px-3.5 py-1.5 text-xs font-black uppercase tracking-wider rounded-xl transition-all cursor-pointer ${
                activeDimensionTab === 'pilar'
                  ? 'bg-[#0f172a] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white/60'
              }`}
            >
              Pilares
            </button>
          </div>
        </div>

        {/* Tab 1: Áreas de Responsabilidade */}
        {activeDimensionTab === 'resp' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Áreas de Responsabilidade — Avaliação a 100% (Binária vs Não Binária)
              </h4>
              <div className="h-88">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={areaResp100Data} margin={{ top: 10, right: 20, left: 0, bottom: 65 }}>
                    <XAxis
                      dataKey="name"
                      angle={-25}
                      textAnchor="end"
                      interval={0}
                      height={65}
                      tick={{ fontSize: 10, fill: '#334155', fontWeight: 600 }}
                    />
                    <YAxis domain={[0, 100]} stroke="#94a3b8" />
                    <Tooltip content={<CustomChartTooltip />} />
                    <Legend verticalAlign="top" wrapperStyle={{ paddingBottom: '10px' }} />
                    <Bar dataKey="AvaliacaoBinaria" fill="#0f172a" name="Binária (%)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="AvaliacaoNaoBinaria" fill="#ff6ef6" name="Não Binária (%)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Áreas de Responsabilidade — Avaliação Não Binária e Acumulativa
              </h4>
              <div className="h-88">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={areaRespAcumData} margin={{ top: 10, right: 20, left: 0, bottom: 65 }}>
                    <XAxis
                      dataKey="name"
                      angle={-25}
                      textAnchor="end"
                      interval={0}
                      height={65}
                      tick={{ fontSize: 10, fill: '#334155', fontWeight: 600 }}
                    />
                    <YAxis stroke="#94a3b8" />
                    <Tooltip content={<CustomChartTooltip />} />
                    <Legend verticalAlign="top" wrapperStyle={{ paddingBottom: '10px' }} />
                    <Bar dataKey="ProgressoAcumulado" stackId="a" fill="#3b82f6" name="Acumulado (até 100%)" />
                    <Bar dataKey="ProgressoUltrapassado" stackId="a" fill="#10b981" name="Ultrapassado (>100%)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Áreas-Chave */}
        {activeDimensionTab === 'chave' && (
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Áreas-Chave — Comparativo de Desempenho
            </h4>
            <div className="h-96">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={areaChaveChartData} margin={{ top: 10, right: 20, left: 0, bottom: 65 }}>
                  <XAxis
                    dataKey="name"
                    angle={-25}
                    textAnchor="end"
                    interval={0}
                    height={65}
                    tick={{ fontSize: 10, fill: '#334155', fontWeight: 600 }}
                  />
                  <YAxis domain={[0, 100]} stroke="#94a3b8" />
                  <Tooltip content={<CustomChartTooltip />} />
                  <Legend verticalAlign="top" wrapperStyle={{ paddingBottom: '10px' }} />
                  <Bar dataKey="AvaliacaoBinaria" fill="#0f172a" name="Avaliação Binária (%)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="AvaliacaoNaoBinaria" fill="#ff6ef6" name="Avaliação Não Binária (%)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Tab 3: Pilares */}
        {activeDimensionTab === 'pilar' && (
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Pilares Estratégicos — Avaliação a 100%
            </h4>
            <div className="h-96">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={pilarChartData} margin={{ top: 10, right: 20, left: 0, bottom: 65 }}>
                  <XAxis
                    dataKey="name"
                    angle={-25}
                    textAnchor="end"
                    interval={0}
                    height={65}
                    tick={{ fontSize: 10, fill: '#334155', fontWeight: 600 }}
                  />
                  <YAxis domain={[0, 100]} stroke="#94a3b8" />
                  <Tooltip content={<CustomChartTooltip />} />
                  <Legend verticalAlign="top" wrapperStyle={{ paddingBottom: '10px' }} />
                  <Bar dataKey="AvaliacaoBinaria" fill="#0f172a" name="Avaliação Binária (%)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="AvaliacaoNaoBinaria" fill="#ff6ef6" name="Avaliação Não Binária (%)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

      </div>

      {/* Detailed Objective Synchronized Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-[#0f172a] uppercase tracking-wider">
              Tabela Consolidada de Objetivos — Sincronização em Tempo Real
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Única Fonte de Verdade: Dados derivados diretamente do Plano de Atividades de {selectedDept}.
            </p>
          </div>
          <span className="text-[11px] font-black text-white bg-[#0f172a] px-3 py-1 rounded-full uppercase tracking-wider self-start sm:self-auto shadow-xs">
            Período: {selectedPeriod}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-[#0f172a] text-white font-bold uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-3.5 px-4">ID / Objetivo SMART</th>
                <th className="py-3.5 px-4">Periodicidade & Meta</th>
                <th className="py-3.5 px-4 text-center bg-slate-900 text-[#ff6ef6]">Cumprimento {selectedPeriod}</th>
                <th className="py-3.5 px-4 text-center bg-slate-800 text-blue-300">Progresso Global YTD</th>
                <th className="py-3.5 px-4 text-center">Histórico (Q1 | Q2 | Q3)</th>
                <th className="py-3.5 px-4 text-center">Estado Auditoria</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {deptObjs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-12 text-center text-slate-400 font-bold uppercase tracking-wider">
                    Nenhum objetivo SMART registado para {selectedDept}.
                  </td>
                </tr>
              ) : (
                deptObjs.map((obj, idx) => {
                  const periodCompliance = getPeriodCompliancePct(obj, selectedPeriod);
                  const globalProgress = getGlobalProgressPct(obj, selectedPeriod);
                  const status = getAuditStatus(obj, selectedPeriod);
                  const expectedPeriodTarget = getPeriodExpectedTarget(obj, selectedPeriod);

                  return (
                    <tr key={obj.id} className={`hover:bg-slate-50/80 transition-colors ${idx % 2 === 1 ? 'bg-slate-50/30' : ''}`}>
                      <td className="py-3.5 px-4 font-semibold text-slate-900">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono font-black text-[#ff6ef6] bg-[#0f172a] px-2.5 py-0.5 rounded-md shadow-xs">
                            {obj.id}
                          </span>
                          <span className="font-bold">{obj.title}</span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-medium text-slate-600 text-[11px]">
                        <span className="font-bold text-slate-900 block">{obj.periodicidade}</span>
                        <span className="text-slate-500">Meta: {obj.resultadoChave} (Previsto {selectedPeriod}: {expectedPeriodTarget})</span>
                      </td>

                      <td className="py-3.5 px-4 text-center font-mono font-black text-sm bg-pink-50/40 text-[#0f172a]">
                        <span className="bg-[#ff6ef6] text-[#0f172a] font-black px-2.5 py-1 rounded-md text-xs shadow-xs inline-block">
                          {periodCompliance}%
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-center font-mono font-black text-sm bg-blue-50/40 text-blue-900">
                        <span className="bg-blue-600 text-white font-black px-2.5 py-1 rounded-md text-xs shadow-xs inline-block">
                          {globalProgress}%
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-center font-mono text-[11px]">
                        <div className="flex justify-center gap-1.5">
                          <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-bold border border-slate-200" title="Q1 Result">
                            Q1: {getPeriodCompliancePct(obj, 'Q1')}%
                          </span>
                          <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-bold border border-slate-200" title="Q2 Result">
                            Q2: {getPeriodCompliancePct(obj, 'Q2')}%
                          </span>
                          <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-bold border border-slate-200" title="Q3 Result">
                            Q3: {getPeriodCompliancePct(obj, 'Q3')}%
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        <span className={`text-[10px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full ${
                          status === 'Concluído'
                            ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                            : status === 'Em Auditoria'
                            ? 'bg-blue-100 text-blue-900 border border-blue-300'
                            : 'bg-amber-100 text-amber-900 border border-amber-300'
                        }`}>
                          {status}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
};

