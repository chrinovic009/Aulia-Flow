import { config } from 'dotenv';
config({ path: '.env.local' });
config();
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/lib/auth/app-access';

/**
 * Crée un compte de l'équipe AULIA (comme le compte développeur d'Aulia Care).
 * Ce compte ouvre les entreprises clientes et crée leur DG ; chaque DG crée
 * ensuite les comptes de son entreprise. Il n'existe pas d'inscription en ligne.
 *
 * Usage : npm run platform:create-account
 * (les informations sont demandées dans le terminal ; le mot de passe n'est jamais affiché ni stocké en clair)
 */
const PLATFORM_SLUG = 'aulia';

async function ask(terminal: ReturnType<typeof createInterface>, question: string, hidden = false) {
  if (!hidden) return (await terminal.question(question)).trim();
  // Masque la saisie du mot de passe.
  const write = (output as unknown as { write: (chunk: string) => boolean }).write.bind(output);
  const muted = terminal as unknown as { _writeToOutput?: (text: string) => void };
  muted._writeToOutput = (text: string) => {
    if (text.includes(question)) write(text);
    else write('*');
  };
  const answer = await terminal.question(question);
  muted._writeToOutput = undefined;
  write('\n');
  return answer;
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL doit être définie (fichier .env.local).');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  const terminal = createInterface({ input, output });
  try {
    console.log('Création d’un compte AULIA (plateforme Aulia Flow)\n');
    const fullName = await ask(terminal, 'Nom complet : ');
    const username = (await ask(terminal, 'Identifiant de connexion : ')).toLowerCase();
    const email = (await ask(terminal, 'Adresse e-mail : ')).toLowerCase();
    const password = await ask(terminal, 'Mot de passe (12 caractères minimum) : ', true);
    const confirmation = await ask(terminal, 'Confirmer le mot de passe : ', true);
    if (fullName.length < 2) throw new Error('Nom complet trop court.');
    if (!/^[a-z0-9._-]{3,40}$/.test(username)) throw new Error('Identifiant invalide : 3 à 40 caractères (lettres, chiffres, point, tiret).');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Adresse e-mail invalide.');
    if (password.length < 12) throw new Error('Le mot de passe doit contenir au moins 12 caractères.');
    if (password !== confirmation) throw new Error('Les deux mots de passe sont différents.');
    if (await prisma.appUser.findFirst({ where: { OR: [{ username }, { email }] }, select: { id: true } }))
      throw new Error('Cet identifiant ou cette adresse e-mail est déjà utilisé.');

    const passwordHash = await hashPassword(password);
    const user = await prisma.$transaction(async (tx) => {
      const platform =
        (await tx.organization.findUnique({ where: { slug: PLATFORM_SLUG } })) ??
        (await tx.organization.create({
          data: { name: 'AULIA', slug: PLATFORM_SLUG, sector: 'SERVICES', modules: [], isPlatform: true }
        }));
      if (!platform.isPlatform) throw new Error(`L’identifiant « ${PLATFORM_SLUG} » est déjà pris par une entreprise cliente.`);
      const created = await tx.appUser.create({
        data: {
          organizationId: platform.id,
          username,
          email,
          fullName,
          role: 'AULIA',
          isPlatformAdmin: true,
          active: true,
          passwordHash
        }
      });
      await tx.auditLog.create({
        data: { organizationId: platform.id, actorId: created.id, action: 'PLATFORM_ACCOUNT_CREATED', entity: 'AppUser', entityId: created.id, afterData: { username, email } }
      });
      return created;
    });
    console.log(`\nCompte AULIA créé : ${user.username}. Connectez-vous sur /auth/sign-in pour ouvrir les entreprises clientes.`);
  } finally {
    terminal.close();
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Échec de la création du compte.');
  process.exitCode = 1;
});
