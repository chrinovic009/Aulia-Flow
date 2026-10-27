import { config } from 'dotenv';
config({ path: '.env.local' });
config();
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/lib/auth/app-access';

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error('Usage: npm run auth:set-password -- adresse@exemple.com');
  const url = process.env.DATABASE_URL;
  if (!url || !/localhost|127\.0\.0\.1|::1/.test(new URL(url).hostname)) throw new Error('DATABASE_URL doit pointer vers PostgreSQL local.');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  const user = await prisma.appUser.findUnique({ where: { email } });
  if (!user) throw new Error('Aucun compte existant ne correspond à cette adresse.');
  const terminal = createInterface({ input, output });
  try {
    const password = await terminal.question('Nouveau mot de passe (12 caractères minimum): ');
    if (password.length < 12) throw new Error('Le mot de passe doit contenir au moins 12 caractères.');
    await prisma.appUser.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password), active: true } });
    console.log(`Mot de passe local défini pour ${email}.`);
  } finally {
    terminal.close();
    await prisma.$disconnect();
  }
}
main().catch((error) => { console.error(error instanceof Error ? error.message : 'Échec.'); process.exitCode = 1; });
