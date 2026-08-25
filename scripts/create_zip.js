import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const rootDir = path.resolve(__dirname, '..');
const stagingDir = path.join(rootDir, '_staging_zip');
const zipFile = path.join(rootDir, 'YME-Audit-&-Quality-Management-Copia.zip');

console.log('Criando arquivo ZIP do projeto...');

// Clean up previous runs
if (fs.existsSync(stagingDir)) {
  fs.rmSync(stagingDir, { recursive: true, force: true });
}
if (fs.existsSync(zipFile)) {
  fs.unlinkSync(zipFile);
}

fs.mkdirSync(stagingDir, { recursive: true });

const itemsToCopy = [
  'src',
  'public',
  'tests',
  'api',
  'assets',
  'scripts',
  'index.html',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'vite.config.ts',
  'start.js',
  'server.ts',
  'data_store_persistence.json',
  'README.md',
  'PRODUCT.md',
  'DESIGN.md',
  '.env.example',
  '.gitignore',
  'metadata.json'
];

for (const item of itemsToCopy) {
  const srcPath = path.join(rootDir, item);
  const destPath = path.join(stagingDir, item);
  if (fs.existsSync(srcPath)) {
    const stat = fs.statSync(srcPath);
    if (stat.isDirectory()) {
      fs.cpSync(srcPath, destPath, { recursive: true });
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

console.log('Ficheiros copiados para staging. A comprimir em ZIP...');

// Execute PowerShell Compress-Archive
const psCommand = `powershell -NoProfile -Command "Compress-Archive -Path '${stagingDir}\\*' -DestinationPath '${zipFile}' -CompressionLevel Optimal -Force"`;
execSync(psCommand, { stdio: 'inherit' });

// Clean up staging
fs.rmSync(stagingDir, { recursive: true, force: true });

if (fs.existsSync(zipFile)) {
  const stats = fs.statSync(zipFile);
  const sizeMB = (stats.size / (1024 * 1024)).toFixed(2);
  console.log('====================================================');
  console.log('✅ ARQUIVO ZIP CRIADO COM SUCESSO!');
  console.log(`📦 Ficheiro: ${zipFile}`);
  console.log(`📊 Tamanho: ${sizeMB} MB`);
  console.log('====================================================');
} else {
  console.error('❌ Erro ao criar o arquivo ZIP.');
  process.exit(1);
}
