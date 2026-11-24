// Vérifie la migration multi-entreprise sur une base jetable (aulia_flow_verif),
// sans toucher à la base de travail : anciennes migrations, données
// représentatives, nouvelle migration, puis contrôles. La base est supprimée à la fin.
// Usage : npm run db:verify-migration  (DATABASE_URL de .env.local, droit CREATEDB requis)
import { readFileSync, readdirSync } from 'node:fs';
import { config } from 'dotenv';
import pg from 'pg';
config({ path: '.env.local' });
// Le mot de passe peut contenir « @ » non encodé : on découpe sur le dernier « @ ».
const m = process.env.DATABASE_URL.match(/^postgres(?:ql)?:\/\/([^:]+):(.*)@([^@:\/]+)(?::(\d+))?\/([^?]+)/);
const conn = (database) => ({ user: decodeURIComponent(m[1]), password: (() => { try { return decodeURIComponent(m[2]); } catch { return m[2]; } })(), host: m[3], port: Number(m[4] ?? 5432), database });
const admin = new pg.Client(conn('postgres'));
await admin.connect();
await admin.query('DROP DATABASE IF EXISTS aulia_flow_verif');
await admin.query('CREATE DATABASE aulia_flow_verif');
const db = new pg.Client(conn('aulia_flow_verif'));
await db.connect();
const dirs = readdirSync('prisma/migrations').filter((d) => /^\d/.test(d)).sort();
const last = dirs.pop();
for (const dir of dirs) await db.query(readFileSync(`prisma/migrations/${dir}/migration.sql`, 'utf8'));
console.log('Anciennes migrations appliquées :', dirs.length);
// Données représentatives de l'usine existante
await db.query(`INSERT INTO "AppUser" (id, username, email, "fullName", role, "dgSlot", active, "updatedAt") VALUES ('u1','dg','dg@x.cd','DG','DG','DG',true,now()), ('u2','mgr','m@x.cd','Manager','MANAGER',null,true,now())`);
await db.query(`INSERT INTO "Product" (id, name, format, unit, "minimumStock", active, "updatedAt") VALUES ('p1','Eau 20L','Bonbonne 20 L','bidon',10,true,now()), ('p2','Eau 1,5L','Bouteille 1,5 L','carton',5,true,now())`);
await db.query(`INSERT INTO "StockMovement" (id, kind, "productId", quantity, "createdById") VALUES ('s1','FINISHED_PRODUCT','p1',50,'u1')`);
await db.query(`INSERT INTO "WaterQualityTest" (id, ph, conductivity, bacteriology, "testedById") VALUES ('w1',7.2,310,'Conforme','u1'), ('w2',null,null,'Présence de coliformes, non conforme','u1')`);
await db.query(`INSERT INTO "CashClosure" (id, "businessDate", "paymentMode", "expectedAmount", "countedAmount", variance, "closedById") VALUES ('c1','2026-11-01','CASH',100,90,-10,'u1')`);
await db.query(readFileSync(`prisma/migrations/${last}/migration.sql`, 'utf8'));
console.log('Nouvelle migration appliquée :', last);
const q = async (sql) => (await db.query(sql)).rows;
const check = (ok, msg) => { console.log(ok ? 'OK  ' : 'ÉCHEC', msg); if (!ok) process.exitCode = 1; };
const org = await q(`SELECT id, name, modules FROM "Organization"`);
check(org.length === 1 && org[0].id === 'org_principale', 'entreprise principale créée');
check((await q(`SELECT count(*)::int n FROM "AppUser" WHERE "organizationId"='org_principale'`))[0].n === 2, 'comptes rattachés');
check((await q(`SELECT count(*)::int n FROM "StockMovement" WHERE "organizationId"='org_principale'`))[0].n === 1, 'mouvements rattachés');
check((await q(`SELECT "returnableContainer" r FROM "Product" WHERE id='p1'`))[0].r === true && (await q(`SELECT "returnableContainer" r FROM "Product" WHERE id='p2'`))[0].r === false, 'emballage consigné 20 L détecté');
const qc = await q(`SELECT id, result, parameters, note FROM "QualityCheck" ORDER BY id`);
check(qc.length === 2 && qc[0].result === 'CONFORMING' && qc[1].result === 'NON_CONFORMING' && qc[0].parameters.length === 2, 'contrôles qualité repris');
let failed = false;
try { await db.query(`INSERT INTO "Customer" (id, name, category, "updatedAt") VALUES ('x','Sans entreprise','A',now())`); } catch { failed = true; }
check(failed, 'création sans entreprise refusée (échec fermé)');
await db.query(`SET app.organization_id = 'org_principale'`);
await db.query(`INSERT INTO "Customer" (id, name, category, "updatedAt") VALUES ('y','Avec entreprise','A',now())`);
check(true, 'création avec entreprise de session acceptée');
await db.query(`INSERT INTO "Organization" (id, name, slug, modules, "updatedAt") VALUES ('o2','Mine B','mine-b','{inventory}',now())`);
await db.query(`INSERT INTO "Product" (id, "organizationId", name, format, unit, "updatedAt") VALUES ('p3','o2','Eau 20L','x','u',now())`);
check(true, 'même nom de produit autorisé dans une autre entreprise');
let dup = false;
try { await db.query(`INSERT INTO "AppUser" (id, "organizationId", username, email, "fullName", role, "updatedAt") VALUES ('u3','org_principale','dg2','dg2@x.cd','DG2','DG',now())`); } catch { dup = true; }
check(dup, 'un seul DG par entreprise');
await db.end();
await admin.query('DROP DATABASE IF EXISTS aulia_flow_verif WITH (FORCE)');
await admin.end();

