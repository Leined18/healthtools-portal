// Build del portal para las apps instaladas (Tauri y Capacitor): sin service worker y con la URL del servidor
// fijada al compilar. Uso: HEALTHTOOLS_SERVER_URL=https://salud.example npm run build:native
// Sin variable, apunta al entorno local (http://localhost:8080, el gateway del docker compose).
import { spawnSync } from 'node:child_process';

const raw = process.env.HEALTHTOOLS_SERVER_URL || 'http://localhost:8080';
let url;
try {
  url = new URL(raw);
} catch {
  console.error(`HEALTHTOOLS_SERVER_URL no es una URL válida: ${raw}`);
  process.exit(1);
}
const local = ['localhost', '127.0.0.1', '10.0.2.2'].includes(url.hostname);
if (url.protocol !== 'https:' && !local) {
  console.error('HEALTHTOOLS_SERVER_URL debe ser https (solo el entorno local puede ir por http)');
  process.exit(1);
}

console.log(`Servidor de las apps instaladas: ${url.origin}`);
const result = spawnSync(
  'npx',
  [
    'ng',
    'build',
    '--configuration',
    'production,native',
    '--define',
    `HEALTHTOOLS_SERVER_URL='${url.origin}'`,
  ],
  { stdio: 'inherit', shell: process.platform === 'win32' },
);
process.exit(result.status ?? 1);
