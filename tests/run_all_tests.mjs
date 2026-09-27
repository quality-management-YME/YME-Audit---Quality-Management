import { execSync } from 'child_process';

const testFiles = [
  'tests/test_login_passwords_and_isolation.mjs',
  'tests/test_stateless_auth.mjs',
  'tests/test_concurrency_and_db.mjs',
  'tests/test_serverless_entry.mjs',
  'scripts/strix_audit.mjs',
  'tests/test_surgical_fixes_march.mjs',
  'tests/test_auditado_and_lock_flows.mjs',
  'tests/test_critical_fixes_suite.mjs',
  'tests/test_audit_rules_strict_suite.mjs',
  'tests/test_audit_engine.mjs',
  'tests/test_new_audit_rules.mjs',
  'tests/test_cumulative_suite.mjs',
  'tests/test_conclude_and_report.mjs',
  'tests/test_audit_direct_goals_evidence_flow.mjs',
  'tests/test_google_drive_and_dashboard.mjs',
  'tests/test_all_serverless_endpoints.mjs',
  'tests/test_smart_table_and_coherence.mjs',
  'tests/e2e_full_workflow_test.mjs'
];

console.log('====================================================');
console.log('🚀 EXECUTANDO TODAS AS SUITES DE TESTES DO SISTEMA');
console.log('====================================================\n');

let totalPassedSuites = 0;

for (const file of testFiles) {
  console.log(`\n▶️ Executando: ${file}...`);
  try {
    const output = execSync(`node ./node_modules/tsx/dist/cli.mjs ${file}`, {
      encoding: 'utf-8',
      stdio: 'inherit'
    });
    totalPassedSuites++;
  } catch (err) {
    console.error(`❌ Falha no teste: ${file}`);
    process.exit(1);
  }
}

console.log('\n====================================================');
console.log(`🎉 TODAS AS ${totalPassedSuites}/${testFiles.length} SUITES DE TESTES PASSARAM COM 100% DE SUCESSO!`);
console.log('====================================================\n');
