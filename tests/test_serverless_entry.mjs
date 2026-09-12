import assert from 'node:assert';
import handler from '../api/index.js';
import { createSession } from '../src/server/auth.ts';

console.log('====================================================');
console.log('🧪 TEST SUITE: VERCEL SERVERLESS FUNCTION SIMULATION');
console.log('====================================================\n');

function createMockReqRes(method, url, body = null, headers = {}) {
  const req = {
    method,
    url,
    headers: {
      'content-type': 'application/json',
      ...headers
    },
    on: (event, callback) => {
      if (event === 'data' && body) {
        callback(typeof body === 'string' ? body : JSON.stringify(body));
      }
      if (event === 'end') {
        callback();
      }
    }
  };

  let statusCode = 200;
  const resHeaders = {};
  let resData = '';
  let finished = false;

  const res = {
    get statusCode() {
      return statusCode;
    },
    set statusCode(code) {
      statusCode = code;
    },
    setHeader: (name, val) => {
      resHeaders[name.toLowerCase()] = val;
    },
    getHeader: (name) => resHeaders[name.toLowerCase()],
    get headers() {
      return resHeaders;
    },
    get writableEnded() {
      return finished;
    },
    end: (chunk) => {
      if (chunk) resData += chunk;
      finished = true;
    }
  };

  return {
    req,
    res,
    getJSON: () => {
      try {
        return JSON.parse(resData || '{}');
      } catch {
        return resData;
      }
    }
  };
}

// 1. Test Serverless Cold-Start & Health Check
console.log('--- 1. Testing GET /api/health via Vercel Handler ---');
const { req: healthReq, res: healthRes, getJSON: getHealthJson } = createMockReqRes('GET', '/api/health');
await handler(healthReq, healthRes);
assert.equal(healthRes.statusCode, 200, 'Health check must return 200');
const healthData = getHealthJson();
assert.equal(healthData.status, 'ok', 'Health status must be ok');
assert(healthRes.headers['x-frame-options'], 'Security header X-Frame-Options must be set');
assert(healthRes.headers['x-content-type-options'], 'Security header X-Content-Type-Options must be set');
console.log('✅ PASS: /api/health executed with security headers on serverless handler.');

// 2. Test Login on Serverless Handler
console.log('\n--- 2. Testing POST /api/auth/login via Vercel Handler ---');
const { req: loginReq, res: loginRes, getJSON: getLoginJson } = createMockReqRes('POST', '/api/auth/login', {
  role: 'Auditor',
  department: 'Quality Management',
  period: 'Q3',
  password: 'audirqt'
});
await handler(loginReq, loginRes);
assert.equal(loginRes.statusCode, 200, 'Login must succeed');
const loginData = getLoginJson();
assert(loginData.session?.token, 'Login session token must be present');
const auditorToken = loginData.session.token;
console.log('✅ PASS: Authentication succeeded on serverless handler, token issued.');

// 3. Test Authenticated Objectives Retrieval
console.log('\n--- 3. Testing GET /api/objectives via Vercel Handler ---');
const { req: objsReq, res: objsRes, getJSON: getObjsJson } = createMockReqRes(
  'GET',
  '/api/objectives',
  null,
  { authorization: `Bearer ${auditorToken}` }
);
await handler(objsReq, objsRes);
assert.equal(objsRes.statusCode, 200, 'Objectives endpoint must return 200');
const objsData = getObjsJson();
assert(Array.isArray(objsData.objectives), 'Objectives array must be returned');
assert(objsData.objectives.length > 0, 'Objectives array must not be empty');
console.log(`✅ PASS: Retrieved ${objsData.objectives.length} objectives with valid session.`);

// 4. Test Quadrimestres Retrieval
console.log('\n--- 4. Testing GET /api/quadrimestres via Vercel Handler ---');
const { req: quadsReq, res: quadsRes, getJSON: getQuadsJson } = createMockReqRes(
  'GET',
  '/api/quadrimestres',
  null,
  { authorization: `Bearer ${auditorToken}` }
);
await handler(quadsReq, quadsRes);
assert.equal(quadsRes.statusCode, 200, 'Quadrimestres must return 200');
const quadsData = getQuadsJson();
assert(Array.isArray(quadsData.quadrimestres), 'Quadrimestres array returned');
assert(quadsData.quadrimestres.length >= 3, `Expected at least 3 quadrimestres, got ${quadsData.quadrimestres.length}`);
console.log(`✅ PASS: ${quadsData.quadrimestres.length} period controls retrieved successfully.`);

console.log('\n====================================================');
console.log('🎉 VERCEL SERVERLESS ENTRY SIMULATION PASSED (100%)');
console.log('====================================================\n');
