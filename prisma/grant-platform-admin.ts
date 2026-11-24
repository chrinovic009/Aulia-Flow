import { config } from 'dotenv';
config({ path: '.env.local' });
config();
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

/**
 * Donne (ou retire avec --revoke) le rôle d'administrateur de la plateforme AULIA
 * à un compte existant : il pourra créer et suspendre des entreprises clientes.
 * Usage : npm run platform:grant -- adresse@exemple.com [--revoke]
 */
async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  const revoke = process.argv.includes('--revoke');
  const url = process.env.DATABASE_URL;
  if (!email || !url) throw new Error('Usage : npm run platform:grant -- adresse@exemple.com [--revoke] (DATABASE_URL requise).');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    const user = await prisma.appUser.update({ where: { email }, data: { isPlatformAdmin: !revoke } });
    console.log(revoke ? `Accès plateforme retiré à ${user.email}.` : `${user.email} est maintenant administrateur de la plateforme AULIA.`);
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Échec.');
  process.exitCode = 1;
});
