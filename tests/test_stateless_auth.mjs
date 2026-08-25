import assert from 'node:assert';
import { createSession, verifySession, validateCredentials, checkPermission } from '../src/server/auth.ts';

console.log('====================================================');
console.log('🧪 TEST SUITE: STATELESS HMAC SESSIONS & PERMISSIONS');
console.log('====================================================\n');

// 1. Create Session
const session = createSession('Auditado', 'Quality Management', 'Q3');
assert(session.token.startsWith('yme_'), 'Token must start with yme_ prefix');
assert(session.token.includes('.'), 'Token must be dot-separated HMAC format');
console.log('✅ PASS: Stateless token generated successfully:', session.token.slice(0, 30) + '...');

// 2. Stateless Verification
const verified = verifySession(session.token);
assert.equal(verified?.role, 'Auditado', 'Verified role must match');
assert.equal(verified?.department, 'Quality Management', 'Verified department must match');
assert.equal(verified?.period, 'Q3', 'Verified period must match');
console.log('✅ PASS: Token verified and payload decoded correctly.');

// 3. Bearer Header Verification
const verifiedBearer = verifySession(`Bearer ${session.token}`);
assert.equal(verifiedBearer?.role, 'Auditado', 'Bearer header verified');
console.log('✅ PASS: Bearer prefix handled seamlessly.');

// 4. Tamper Detection - Payload Alteration
const [headerAndPayload, signature] = session.token.split('.');
const payloadB64 = headerAndPayload.slice(4);
const payloadObj = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
payloadObj.role = 'Editor'; // Privilege escalation attempt!
const tamperedPayloadB64 = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
const tamperedToken = `yme_${tamperedPayloadB64}.${signature}`;

const tamperedResult = verifySession(tamperedToken);
assert.equal(tamperedResult, null, 'Tampered token must be rejected with null');
console.log('✅ PASS: Tampered token with forged role rejected by HMAC signature.');

// 5. Tamper Detection - Invalid Signature
const invalidSigToken = `${headerAndPayload}.invalidsignature123`;
assert.equal(verifySession(invalidSigToken), null, 'Invalid signature must be rejected');
console.log('✅ PASS: Invalid signature rejected.');

// 6. Permissions Isolation
assert.equal(checkPermission(session, 'submit_evidence', 'Quality Management'), true, 'Auditado can submit to QM');
assert.equal(checkPermission(session, 'submit_evidence', 'Executive Board'), false, 'Auditado cannot submit to EB');
assert.equal(checkPermission(session, 'audit_evaluate', 'Quality Management'), false, 'Auditado cannot evaluate audits');
assert.equal(checkPermission(session, 'reset_all'), false, 'Auditado cannot reset system');

const auditorSession = createSession('Auditor', 'Quality Management', 'Q3');
assert.equal(checkPermission(auditorSession, 'audit_evaluate', 'Quality Management'), true, 'Auditor can evaluate QM');
assert.equal(checkPermission(auditorSession, 'submit_evidence', 'Quality Management'), false, 'Auditor cannot submit evidence');

const editorSession = createSession('Editor');
assert.equal(checkPermission(editorSession, 'reset_all'), true, 'Editor has full administrative rights');
assert.equal(checkPermission(editorSession, 'edit_objective'), true, 'Editor can edit objectives');
console.log('✅ PASS: Role and department permissions strictly enforced.');

console.log('\n====================================================');
console.log('🎉 ALL STATELESS AUTH TESTS PASSED (100% SUCCESS)');
console.log('====================================================\n');
