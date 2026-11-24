-- Comptes AULIA : la plateforme n'est plus initialisée depuis l'interface
-- (« première installation ») mais par un compte AULIA créé en ligne de commande
-- (npm run platform:create-account), qui ouvre ensuite les entreprises clientes.

-- AlterEnum
ALTER TYPE "AppRole" ADD VALUE IF NOT EXISTS 'AULIA' BEFORE 'DG';

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN "isPlatform" BOOLEAN NOT NULL DEFAULT false;
