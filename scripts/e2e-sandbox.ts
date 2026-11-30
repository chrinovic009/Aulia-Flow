import { config } from 'dotenv';
config({ path: '.env.local' });
config();
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { Client } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/lib/auth/password';

/**
 * Bac à sable de test de bout en bout : crée une base JETABLE « aulia_flow_e2e »
 * (à côté de votre base, jamais à sa place), y applique toutes les migrations,
 * crée un compte AULIA de test, puis démarre l'application sur ce bac à sable.
 *
 * Usage : npm run e2e:sandbox   (Ctrl + C pour arrêter ; relancer repart de zéro)
 * Les identifiants de test sont écrits dans .e2e-sandbox.json (ignoré par git).
 */
const E2E_DB = 'aulia_flow_e2e';
const PORT = process.env.E2E_PORT ?? '3100';

async function main() {
  const source = process.env.DATABASE_URL;
  if (!source) throw new Error('DATABASE_URL doit être définie (fichier .env.local).');
  const url = new URL(source);
  if (url.pathname.replace('/', '') === E2E_DB) throw new Error('DATABASE_URL pointe déjà sur la base de test.');
  const admin = new URL(source);
  admin.pathname = '/postgres';
  admin.search = '';
  const e2e = new URL(source);
  e2e.pathname = `/${E2E_DB}`;

  console.log(`1/4 Base jetable « ${E2E_DB} » (votre base « ${url.pathname.slice(1)} » n'est pas touchée)…`);
  const client = new Client({ connectionString: admin.toString() });
  await client.connect();
  await client.query(`DROP DATABASE IF EXISTS ${E2E_DB} WITH (FORCE)`);
  await client.query(`CREATE DATABASE ${E2E_DB}`);
  await client.end();

  console.log('2/4 Migrations…');
  const migrate = spawnSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], { stdio: 'inherit', env: { ...process.env, DATABASE_URL: e2e.toString() } });
  if (migrate.status !== 0) throw new Error('Les migrations ont échoué sur la base de test.');

  console.log('3/4 Compte AULIA de test…');
  const password = `E2e-${randomBytes(9).toString('base64url')}`;
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: e2e.toString() }) });
  const platform = await prisma.organization.create({ data: { name: 'AULIA', slug: 'aulia', sector: 'SERVICES', modules: [], isPlatform: true } });
  await prisma.appUser.create({
    data: { organizationId: platform.id, username: 'aulia.e2e', email: 'e2e@aulia.test', fullName: 'Testeur AULIA', role: 'AULIA', isPlatformAdmin: true, active: true, passwordHash: await hashPassword(password) }
  });
  await prisma.$disconnect();
  writeFileSync('.e2e-sandbox.json', JSON.stringify({ url: `http://localhost:${PORT}`, username: 'aulia.e2e', password, database: E2E_DB }, null, 2));
  console.log(`   Identifiant : aulia.e2e   (mot de passe dans .e2e-sandbox.json)`);

  console.log(`4/4 Application de test sur http://localhost:${PORT} …`);
  const nextBin = 'node_modules/next/dist/bin/next';
  const dev = spawn(process.execPath, [nextBin, 'dev', '--webpack', '-p', PORT], { stdio: 'inherit', env: { ...process.env, DATABASE_URL: e2e.toString() } });
  dev.on('exit', (code) => process.exit(code ?? 0));
}

main().catch((error) => {
  console.error(`\nÉchec : ${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
