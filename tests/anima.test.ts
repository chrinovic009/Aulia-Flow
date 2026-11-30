import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MODULE_KEYS, normalizeModules } from '../src/lib/organization/catalog';
import { animaEnabled, cleanHistory, redact, safeInternalPath, toolsFor, Vault } from '../src/lib/anima/scope';
import { ACTION_PATH, ACTIONS, ACTION_NAMES, actionsFor, coerce } from '../src/lib/anima/actions';

const ALL = normalizeModules([...MODULE_KEYS]);
const ROLES = ['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT'];

test('ANIMA : seulement les rôles métier, et seulement si le DG active le module', () => {
  assert.equal(animaEnabled('DG', ALL), true);
  assert.equal(animaEnabled('AULIA', ALL), false);
  assert.equal(animaEnabled('DG', ALL.filter((k) => k !== 'anima')), false);
  assert.deepEqual(toolsFor('AULIA', ALL), []);
  assert.deepEqual(actionsFor('AULIA', ALL), []);
});

test('ANIMA : chaque rôle ne lit que ce que son espace montre', () => {
  assert.ok(toolsFor('DG', ALL).includes('tresorerie_periode'));
  assert.ok(toolsFor('FINANCE', ALL).includes('tresorerie_periode'));
  for (const role of ['DEPOT', 'PRODUCTION', 'MARKETING', 'LOGISTICS', 'MANAGER']) assert.ok(!toolsFor(role, ALL).includes('tresorerie_periode'), role);
  assert.ok(!toolsFor('DEPOT', ALL).includes('creances_clients'));
  assert.ok(!toolsFor('FINANCE', ALL).includes('operations_periode'));
  assert.ok(toolsFor('DEPOT', ALL).includes('etat_stocks'));
  for (const role of ROLES) {
    for (const tool of ['alertes', 'pages_utiles', 'rechercher', 'proposer_action', 'ouvrir_page'] as const) assert.ok(toolsFor(role, ALL).includes(tool), `${role} ${tool}`);
  }
});

test('ANIMA : un module désactivé retire ses outils et ses actions', () => {
  const commerce = normalizeModules(['sales', 'finance', 'anima']);
  assert.ok(!toolsFor('DG', commerce).includes('operations_periode'));
  assert.ok(!toolsFor('DG', commerce).includes('etat_stocks'));
  assert.ok(toolsFor('DG', commerce).includes('ventes_periode'));
  assert.ok(!actionsFor('PRODUCTION', commerce).includes('saisir_lot'));
  assert.ok(!actionsFor('DG', normalizeModules(['anima'])).includes('ajouter_fiche'));
});

test('ANIMA : actions limitées aux formulaires du rôle', () => {
  assert.ok(actionsFor('FINANCE', ALL).includes('enregistrer_depense'));
  assert.ok(!actionsFor('DEPOT', ALL).includes('enregistrer_depense'));
  assert.ok(!actionsFor('MARKETING', ALL).includes('archiver_produit'));
  assert.ok(actionsFor('MANAGER', ALL).includes('archiver_produit'));
  assert.ok(actionsFor('PRODUCTION', ALL).includes('saisir_lot'));
  assert.ok(!actionsFor('DG', ALL).includes('saisir_lot'));
  assert.ok(actionsFor('DEPOT', ALL).includes('inventaire'));
  // aucune action sur les comptes, les accès ni les paramètres de l'entreprise
  for (const name of ACTION_NAMES) assert.ok(!/admin|organization|invitation|users/.test(ACTIONS[name].path), name);
  // chaque route d'action est dans la liste blanche du navigateur
  for (const name of ACTION_NAMES) assert.ok(ACTION_PATH.test(ACTIONS[name].path.replace('{id}', 'abc123')), name);
  assert.ok(!ACTION_PATH.test('/api/admin/invitations'));
  assert.ok(!ACTION_PATH.test('/api/organization'));
});

test('ANIMA : conversion des valeurs vers les formats des formulaires', () => {
  assert.equal(coerce('money', '1 500,5'), '1500.5');
  assert.equal(coerce('int', '12'), 12);
  assert.equal(coerce('int', '1.5'), null);
  assert.equal(coerce('date', '2026-12-01'), '2026-12-01');
  assert.equal(coerce('datetime', '2026-12-01 10:30'), '2026-12-01T08:30:00.000Z');
  assert.equal(coerce('enum', 'm-pesa', { MPESA: 'M-Pesa' }), 'MPESA');
  assert.equal(coerce('enum', 'bitcoin', { MPESA: 'M-Pesa' }), null);
  assert.deepEqual(coerce('quality', [{ nom: 'pH', valeur: 7.1, min: 6.5, max: 8.5 }]), [{ name: 'pH', value: 7.1, unit: undefined, min: 6.5, max: 8.5 }]);
  assert.equal(coerce('text', '  '), undefined);
});

test('ANIMA : coordonnées masquées pour le moteur, restaurées dans les actions', () => {
  assert.equal(redact('écrire à jean.k@client.cd ou +243 812 345 678'), 'écrire à [e-mail] ou [numéro]');
  assert.equal(redact('dépense de 1 500 000 FC le 2026-12-01'), 'dépense de 1 500 000 FC le 2026-12-01');
  const v = new Vault();
  const hidden = v.hide('Client Mbuyi, 0812345678, mbuyi@x.cd');
  assert.equal(hidden, 'Client Mbuyi, [numéro 1], [e-mail 1]');
  assert.deepEqual(v.restore({ phone: '[numéro 1]', email: '[e-mail 1]' }), { phone: '0812345678', email: 'mbuyi@x.cd' });
  assert.equal(safeInternalPath('/dashboard/depot-team/stock'), '/dashboard/depot-team/stock');
  assert.equal(safeInternalPath('https://exemple.com'), null);
  assert.equal(safeInternalPath('//exemple.com/dashboard'), null);
  assert.equal(safeInternalPath('/api/users'), null);
  const h = cleanHistory([{ role: 'system', content: 'x' }, { role: 'user', content: ' a ' }, ...Array.from({ length: 20 }, () => ({ role: 'assistant', content: 'b' }))]);
  assert.equal(h.length, 10);
});
