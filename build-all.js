import { build as viteBuild } from 'vite';
import { build as esbuildBuild } from 'esbuild';

async function buildAll() {
  console.log('1. Building frontend with Vite...');
  await viteBuild();
  console.log('✓ Frontend build completed.');

  console.log('2. Bundling Serverless Function with esbuild...');
  await esbuildBuild({
    entryPoints: ['./src/server/serverlessHandler.ts'],
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'esm',
    outfile: './api/index.js',
    external: ['pg', '@google/genai']
  });
  console.log('✓ Serverless Function bundle completed (api/index.js ready for Vercel).');
}

buildAll().catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
});
