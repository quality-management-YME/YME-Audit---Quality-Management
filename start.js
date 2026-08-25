import { createServer } from 'vite';

async function start() {
  try {
    const server = await createServer({
      configFile: './vite.config.ts',
      server: {
        port: 3000,
        host: '0.0.0.0'
      }
    });

    await server.listen();
    console.log('\n==================================================');
    console.log('🚀 YME Audit & Quality Management System ATIVO!');
    console.log('👉 Acede no teu browser a: http://localhost:3000');
    console.log('==================================================\n');
    server.printUrls();
  } catch (err) {
    console.error('Erro ao iniciar o servidor:', err);
  }
}

start();
