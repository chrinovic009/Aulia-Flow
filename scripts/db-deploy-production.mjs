import { spawnSync } from 'node:child_process';
import { config } from 'dotenv';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const productionEnvPath = resolve(projectRoot, '.env.production');

if (process.env.AULIA_ENVIRONMENT !== 'production' && existsSync(productionEnvPath)) {
  config({ path: productionEnvPath, override: true });
}

if (process.env.AULIA_ENVIRONMENT !== 'production') {
  console.error('Refus de déployer les migrations : AULIA_ENVIRONMENT doit valoir production.');
  process.exit(1);
}

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL doit cibler la base PostgreSQL de production.');
  process.exit(1);
}

if (process.env.DATABASE_URL.includes('REMPLACER')) {
  console.error('Remplacez la valeur exemple de DATABASE_URL dans la configuration de production.');
  process.exit(1);
}

if (!process.env.APP_INVITATION_PIN_SECRET || process.env.APP_INVITATION_PIN_SECRET.length < 32 || process.env.APP_INVITATION_PIN_SECRET.includes('REMPLACER')) {
  console.error('APP_INVITATION_PIN_SECRET doit être un secret de production aléatoire d’au moins 32 caractères.');
  process.exit(1);
}

try {
  const appUrl = new URL(process.env.NEXT_PUBLIC_APP_URL ?? '');
  if (appUrl.protocol !== 'https:' || appUrl.hostname === 'example.com' || appUrl.hostname.endsWith('.example.com')) {
    throw new Error('invalid production URL');
  }
} catch {
  console.error('NEXT_PUBLIC_APP_URL doit être l’adresse HTTPS réelle de production.');
  process.exit(1);
}

const prismaCli = resolve(projectRoot, 'node_modules/prisma/build/index.js');
const result = spawnSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
  cwd: projectRoot,
  env: { ...process.env, NODE_ENV: 'production' },
  stdio: 'inherit'
});

if (result.error) {
  console.error(`Échec du lancement de Prisma : ${result.error.message}`);
  process.exit(1);
}

process.exit(result.status ?? 1);
