# CLAUDE.md

Aulia Flow — intelligence organisationnelle d’AULIA, multi-entreprises et multi-secteurs (Next.js 16, PostgreSQL/Prisma, shadcn/ui).

## Key References

- **[AGENTS.md](./AGENTS.md)** — Full project overview, tech stack, structure, conventions, data fetching patterns, deployment
- **[docs/forms.md](./docs/forms.md)** — Form system: TanStack Form + Zod, composable fields, validation, multi-step, sheet/dialog forms
- **[docs/themes.md](./docs/themes.md)** — Theme system: OKLCH colors, adding themes, font config
- **[docs/multi-entreprise.md](./docs/multi-entreprise.md)** — Entreprises, cloisonnement, secteurs, modules, vocabulaire
- **[docs/intelligence.md](./docs/intelligence.md)** — Moteur d’alertes et de prévisions
- **[docs/anima.md](./docs/anima.md)** — ANIMA : lecture, recherche et actions confirmées par l’utilisateur, par rôle et module
- **[docs/nav-rbac.md](./docs/nav-rbac.md)** — Navigation RBAC and PostgreSQL session authorization
- **[docs/postgresql-prisma-rbac.md](./docs/postgresql-prisma-rbac.md)** — PostgreSQL, local authentication, roles, and migrations
- **[docs/socle-universel.md](./docs/socle-universel.md)** — Registres sur mesure, facturation de services, achats, secteurs, mode hors ligne
- **[docs/deployment.md](./docs/deployment.md)** — Deployment: Vercel, production environment variables, Docker

## Critical Conventions

- **Données cloisonnées par entreprise** — toujours utiliser le `db` renvoyé par `authorizeApi()` / `requireTenant()` / `requireAppRole()` ; `rootDb` est réservé à l’authentification et à la plateforme (voir docs/multi-entreprise.md)
- **Jamais de vocabulaire d’usine en dur** — libellés via `organization.vocabulary`, montants via `formatMoney(n, organization.currency)`, pages et API rattachées à un module
- **Tests** — `npm test` (node:test) ; la logique métier testable vit dans des modules purs (`src/lib/tenant-scope.ts`, `src/lib/intelligence/engine.ts`, `src/lib/organization/catalog.ts`)

- **React Query** for all data fetching — `void prefetchQuery()` on server + `useSuspenseQuery` on client (standard TanStack pattern), `useMutation` for forms, `HydrationBoundary` + `dehydrate` for hydration, `<Suspense fallback>` for streaming
- **API layer** per feature — `api/types.ts` → `api/service.ts` → `api/queries.ts`; queries use key factories (`entityKeys.all/list/detail`); components import from service and queries, never from mock APIs directly
- **nuqs** for URL search params — `searchParamsCache` on server, `useQueryStates` on client, use `getSortingStateParser` for sort (same parser as `useDataTable`)
- **Icons** — only import from `@/components/icons`, never from `@tabler/icons-react` directly
- **Forms** — `useAppForm` from `@/lib/form` (TanStack `createFormHook`) + `form.AppField` rendering the field components in `@/components/forms/fields` (`field.TextField`, `field.SelectField`, …); each component is the shadcn TanStack Form doc anatomy; raw `form.Field` for one-off custom fields; form-level Zod `onSubmit` validators
- **Page headers** — use `PageContainer` props (`pageTitle`, `pageDescription`, `pageHeaderAction`), never import `<Heading>` manually
- **Formatting** — single quotes, JSX single quotes, no trailing comma, 2-space indent
