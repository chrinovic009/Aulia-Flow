import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

// Local CLI commands use the developer database. Production receives its
// DATABASE_URL from the production deploy script or hosting environment.
if (process.env.NODE_ENV !== 'production') {
  config({ path: '.env.local' });
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  datasource: { url: process.env.DATABASE_URL ?? '' }
});
