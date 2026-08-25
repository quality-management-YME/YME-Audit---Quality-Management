import React from 'react';
import { renderToString } from 'react-dom/server';
import { initialObjectives, INITIAL_QUADRIMESTRES } from '../src/data/initialData.ts';
import { AuditorView } from '../src/components/AuditorView.tsx';
import { AuditadoView } from '../src/components/AuditadoView.tsx';
import { ConsolidatedDashboard } from '../src/components/ConsolidatedDashboard.tsx';
import { GoogleDocModal } from '../src/components/GoogleDocModal.tsx';
import { Header } from '../src/components/Header.tsx';
import { LoginPortal } from '../src/components/LoginPortal.tsx';
import App from '../src/App.tsx';

console.log('==================================================');
console.log('🔍 INICIANDO RENDER TEST DAS VIEWS E COMPONENTES');
console.log('==================================================\n');

const dept = 'Quality Management';
const period = 'Q3';

// 1. Test LoginPortal
try {
  console.log('Testing <LoginPortal /> render...');
  const html = renderToString(
    <LoginPortal
      quadrimestres={INITIAL_QUADRIMESTRES}
      onLoginSuccess={() => {}}
    />
  );
  console.log('✅ PASS: <LoginPortal /> rendered, length:', html.length);
} catch (err) {
  console.error('❌ CRASH in <LoginPortal />:', err);
}

// 2. Test Header
try {
  console.log('\nTesting <Header /> render...');
  const html = renderToString(
    <Header
      role="Auditor"
      selectedDept={dept}
      selectedPeriod={period}
      activeTab="auditoria"
      quadrimestres={INITIAL_QUADRIMESTRES}
      onDeptChange={() => {}}
      onPeriodChange={() => {}}
      setActiveTab={() => {}}
      onLogout={() => {}}
    />
  );
  console.log('✅ PASS: <Header /> rendered, length:', html.length);
} catch (err) {
  console.error('❌ CRASH in <Header />:', err);
}

// 3. Test ConsolidatedDashboard
try {
  console.log('\nTesting <ConsolidatedDashboard /> render...');
  const html = renderToString(
    <ConsolidatedDashboard
      objectives={initialObjectives}
      selectedDept={dept}
      selectedPeriod={period}
    />
  );
  console.log('✅ PASS: <ConsolidatedDashboard /> rendered, length:', html.length);
} catch (err) {
  console.error('❌ CRASH in <ConsolidatedDashboard />:', err);
}

// 4. Test GoogleDocModal
try {
  console.log('\nTesting <GoogleDocModal /> render...');
  const html = renderToString(
    <GoogleDocModal
      isOpen={true}
      onClose={() => {}}
      objectives={initialObjectives}
      department={dept}
      period={period}
    />
  );
  console.log('✅ PASS: <GoogleDocModal /> rendered, length:', html.length);
} catch (err) {
  console.error('❌ CRASH in <GoogleDocModal />:', err);
}

// 5. Test AuditadoView
try {
  console.log('\nTesting <AuditadoView /> render (plano)...');
  const html = renderToString(
    <AuditadoView
      objectives={initialObjectives}
      selectedDept={dept}
      selectedPeriod={period}
      quadrimestres={INITIAL_QUADRIMESTRES}
      activeTab="plano"
      setActiveTab={() => {}}
      onSubmitEvidence={() => {}}
    />
  );
  console.log('✅ PASS: <AuditadoView plano /> rendered, length:', html.length);
} catch (err) {
  console.error('❌ CRASH in <AuditadoView plano />:', err);
}

// 6. Test AuditadoView locked
try {
  console.log('\nTesting <AuditadoView /> render (locked period)...');
  const lockedQuads = INITIAL_QUADRIMESTRES.map(q => q.period === 'Q3' ? { ...q, submissionsLocked: true } : q);
  const html = renderToString(
    <AuditadoView
      objectives={initialObjectives}
      selectedDept={dept}
      selectedPeriod="Q3"
      quadrimestres={lockedQuads}
      activeTab="submissao"
      setActiveTab={() => {}}
      onSubmitEvidence={() => {}}
    />
  );
  console.log('✅ PASS: <AuditadoView locked submissao /> rendered, length:', html.length);
} catch (err) {
  console.error('❌ CRASH in <AuditadoView locked />:', err);
}

// 7. Test AuditorView
try {
  console.log('\nTesting <AuditorView /> render (step 1)...');
  const html = renderToString(
    <AuditorView
      objectives={initialObjectives}
      selectedDept={dept}
      selectedPeriod={period}
      quadrimestres={INITIAL_QUADRIMESTRES}
      onUpdateSubmissionType={() => {}}
      onUpdateActivityMetric={() => {}}
      onSaveFormattingAudit={() => {}}
      onSaveContentAudit={() => {}}
      onSampleRandom25={() => {}}
      onConcludeAudit={() => {}}
    />
  );
  console.log('✅ PASS: <AuditorView /> rendered, length:', html.length);
} catch (err) {
  console.error('❌ CRASH in <AuditorView />:', err);
}

// 8. Test App component
try {
  console.log('\nTesting <App /> render...');
  const html = renderToString(<App />);
  console.log('✅ PASS: <App /> rendered, length:', html.length);
} catch (err) {
  console.error('❌ CRASH in <App />:', err);
}

console.log('\n==================================================');
console.log('🏁 FIM DO RENDER TEST');
console.log('==================================================');
