import { config } from 'dotenv';
config({ path: '.env.local' });
config();
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const roles = ['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT'] as const;
type Role = (typeof roles)[number];
async function main() {
  const email = process.env.APP_USER_EMAIL?.trim().toLowerCase();
  const role = process.env.APP_USER_ROLE?.trim() as Role | undefined;
  const url = process.env.DATABASE_URL;
  if (!email || !role || !roles.includes(role) || !url) throw new Error('Définir DATABASE_URL, APP_USER_EMAIL et un APP_USER_ROLE valide.');
  if (!/localhost|127\.0\.0\.1|::1/.test(new URL(url).hostname)) throw new Error('Cette commande est limitée à PostgreSQL local.');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    const user = await prisma.appUser.update({ where: { email }, data: { role, dgSlot: role === 'DG' ? 'DG' : null, active: true } });
    console.log(`Rôle ${user.role} attribué au compte ${user.email}.`);
  } finally { await prisma.$disconnect(); }
}
main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : 'Échec de l’attribution du rôle.'); process.exitCode = 1; });
