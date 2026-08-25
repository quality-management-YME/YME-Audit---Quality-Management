import https from 'https';
import fs from 'fs';
import path from 'path';

function fetchJson(urlPath) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'api.github.com',
      path: urlPath,
      headers: { 'User-Agent': 'Antigravity-Agent' }
    };
    https.get(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

function fetchRaw(rawUrl) {
  return new Promise((resolve, reject) => {
    https.get(rawUrl, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return https.get(res.headers.location, (redirectRes) => {
          let data = '';
          redirectRes.on('data', chunk => data += chunk);
          redirectRes.on('end', () => resolve(data));
        }).on('error', reject);
      }
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

async function downloadFolder(repoPath, localDir) {
  fs.mkdirSync(localDir, { recursive: true });
  const contents = await fetchJson(`/repos/usestrix/strix/contents/${repoPath}`);
  if (!Array.isArray(contents)) {
    console.log('Not an array:', contents);
    return;
  }
  for (const item of contents) {
    const itemLocalPath = path.join(localDir, item.name);
    if (item.type === 'dir') {
      await downloadFolder(item.path, itemLocalPath);
    } else if (item.type === 'file' && (item.name.endsWith('.md') || item.name.endsWith('.json') || item.name.endsWith('.py'))) {
      console.log(`Downloading ${item.path}...`);
      const content = await fetchRaw(item.download_url);
      fs.writeFileSync(itemLocalPath, content, 'utf8');
    }
  }
}

async function main() {
  const targetDir = path.resolve('.agent/skills/strix');
  console.log(`Downloading Strix skills from GitHub to ${targetDir}...`);
  await downloadFolder('strix/skills', targetDir);

  // Also create root SKILL.md for Antigravity integration
  const rootSkillMd = `---
name: strix
description: Autonomous AI Penetration Testing and Security Audit Agent knowledge and rules for web applications, APIs, business logic, access control, and source code.
---

# Strix Security Audit & Penetration Testing System

This skill embeds the full security auditing, dynamic penetration testing, vulnerability assessment, and proof-of-concept verification rules from the official Strix framework.

## Key Audit Capabilities
- **Access Control & Authorization**: Testing IDOR/BOLA, privilege escalation, vertical/horizontal bypass, role tampering, and department isolation.
- **Business Logic Security**: Verifying state machine bypass, locked quadrimestre protection, direct API parameter manipulation, percentage/progress tampering, and submission tampering.
- **Input Validation & Injection**: XSS, SQL/NoSQL injection, Command injection, SSRF, open redirects.
- **API & Authentication**: Token safety, CORS, security headers, unauthenticated endpoint access, session management, sensitive data exposure.
`;
  fs.writeFileSync(path.join(targetDir, 'SKILL.md'), rootSkillMd, 'utf8');
  console.log('Strix skills successfully integrated into .agent/skills/strix/!');
}

main().catch(console.error);
