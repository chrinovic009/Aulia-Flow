import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeLines, documentNumber, lineAmount, receptionStatus } from '../src/lib/billing/lines';
import { canEditRegister, canViewRegister, readFields, uniqueRegisterSlug } from '../src/lib/registers/access';
import { entryTitle, fieldListSchema, formatFieldValue, slugifyKey, toCsv, validateEntry, type FieldDefinition } from '../src/lib/registers/fields';
import { REGISTER_TEMPLATES, starterTemplates, templatesForSector } from '../src/lib/registers/templates';
import { classifyReplay, isQueueable, replayableFor, type QueuedRequest } from '../src/lib/offline/queue';
import { buildOrganizationProfile, normalizeModules, SECTOR_KEYS, SECTORS } from '../src/lib/organization/catalog';
import { buildNavGroups, resolvePathAccess, isPathEnabled } from '../src/config/workspaces';

const patientFields: FieldDefinition[] = [
  { key: 'nom', label: 'Nom', type: 'text', required: true },
  { key: 'naissance', label: 'Naissance', type: 'date' },
  { key: 'sexe', label: 'Sexe', type: 'select', options: ['Féminin', 'Masculin'] },
  { key: 'poids', label: 'Poids', type: 'number', unit: 'kg' },
  { key: 'assure', label: 'Assuré', type: 'boolean' },
  { key: 'acompte', label: 'Acompte', type: 'money' }
];

describe('registres sur mesure', () => {
  it('valide une fiche selon ses champs', () => {
    const ok = validateEntry(patientFields, { nom: ' Kabila ', naissance: '1990-04-12', sexe: 'Féminin', poids: '62.5', assure: 'on', acompte: '', inconnu: 'x' });
    assert.ok(ok.success);
    if (ok.success) assert.deepEqual(ok.data, { nom: 'Kabila', naissance: '1990-04-12', sexe: 'Féminin', poids: 62.5, assure: true });
  });

  it('signale les champs obligatoires et les valeurs invalides', () => {
    const ko = validateEntry(patientFields, { naissance: '12/04/1990', sexe: 'Autre', poids: 'lourd' });
    assert.ok(!ko.success);
    if (!ko.success) assert.deepEqual(Object.keys(ko.errors).sort(), ['naissance', 'nom', 'poids', 'sexe']);
  });

  it('refuse une définition incohérente', () => {
    assert.ok(!fieldListSchema.safeParse([]).success);
    assert.ok(!fieldListSchema.safeParse([{ key: 'a', label: 'A', type: 'select' }]).success);
    assert.ok(!fieldListSchema.safeParse([{ key: 'a', label: 'A', type: 'text' }, { key: 'a', label: 'B', type: 'text' }]).success);
    assert.deepEqual(readFields('abîmé'), []);
  });

  it('fabrique des identifiants et des titres lisibles', () => {
    assert.equal(slugifyKey('Date de naissance'), 'date_de_naissance');
    assert.equal(uniqueRegisterSlug('Élèves', ['eleves']), 'eleves-2');
    assert.equal(uniqueRegisterSlug('Types', []), 'types-2');
    assert.equal(entryTitle(patientFields, { nom: 'Kabila', naissance: '1990-04-12' }), 'Kabila — 1990-04-12');
    assert.equal(formatFieldValue(patientFields[3], 62.5), '62,5 kg');
    assert.equal(formatFieldValue(patientFields[4], false), 'Non');
  });

  it('exporte en CSV compatible Excel', () => {
    const csv = toCsv(patientFields.slice(0, 2), [{ data: { nom: 'Mbuyi; "Jo"', naissance: '2001-01-02' }, createdAt: '2026-11-24T10:00:00Z' }]);
    assert.equal(csv, '﻿Nom;Naissance;Créée le\r\n"Mbuyi; ""Jo""";2001-01-02;2026-11-24');
  });

  it('applique les droits par poste, le DG voit tout', () => {
    const register = { viewRoles: ['FINANCE'], editRoles: ['MARKETING'], active: true };
    assert.ok(canViewRegister('DG', { ...register, active: false }));
    assert.ok(canViewRegister('FINANCE', register) && !canEditRegister('FINANCE', register));
    assert.ok(canViewRegister('MARKETING', register) && canEditRegister('MARKETING', register));
    assert.ok(!canViewRegister('DEPOT', register));
    assert.ok(!canViewRegister('FINANCE', { ...register, active: false }));
  });

  it('propose des modèles valides pour chaque secteur', () => {
    for (const template of REGISTER_TEMPLATES) assert.ok(fieldListSchema.safeParse(template.fields).success, template.key);
    for (const sector of SECTOR_KEYS) assert.ok(templatesForSector(sector).length > 0, sector);
    assert.deepEqual(starterTemplates('HEALTH').map((t) => t.key), ['patients', 'consultations']);
    assert.ok(starterTemplates('EDUCATION').some((t) => t.key === 'eleves'));
  });
});

describe('facturation et achats', () => {
  it('calcule sans erreur d’arrondi', () => {
    assert.equal(lineAmount(3, 0.1), 0.3);
    assert.equal(lineAmount(1.5, 19.99), 29.99);
    assert.equal(computeLines([{ quantity: 3, unitPrice: 0.1 }, { quantity: 2, unitPrice: 0.2 }]).total, 0.7);
  });

  it('numérote les documents', () => {
    assert.equal(documentNumber('FAC', new Date('2026-11-24T08:00:00Z'), 'abcdef12-0000'), 'FAC-20261124-ABCDEF');
  });

  it('déduit le statut de réception', () => {
    assert.equal(receptionStatus([{ quantity: 10, receivedQty: 0 }]), 'ORDERED');
    assert.equal(receptionStatus([{ quantity: 10, receivedQty: 4 }, { quantity: 2, receivedQty: 0 }]), 'PARTIALLY_RECEIVED');
    assert.equal(receptionStatus([{ quantity: 10, receivedQty: 10 }, { quantity: 0.5, receivedQty: 0.5 }]), 'RECEIVED');
  });
});

describe('mode hors ligne', () => {
  it('rejoue, réessaie ou met de côté selon la réponse', () => {
    assert.equal(classifyReplay(201), 'done');
    assert.equal(classifyReplay('network'), 'retry');
    assert.equal(classifyReplay(503), 'retry');
    assert.equal(classifyReplay(401), 'retry');
    assert.equal(classifyReplay(409), 'rejected');
    assert.equal(classifyReplay(400), 'rejected');
  });

  it('ne met en file que les écritures de l’application', () => {
    assert.ok(isQueueable('/api/entries/sale', 'POST'));
    assert.ok(!isQueueable('/api/auth/sign-in', 'POST'));
    assert.ok(!isQueueable('/api/registers', 'GET'));
    assert.ok(!isQueueable('https://ailleurs.example/api/x', 'POST'));
  });

  it('ne rejoue que les saisies de l’utilisateur connecté, dans l’ordre', () => {
    const item = (id: string, userId: string, createdAt: number): QueuedRequest => ({ id, userId, createdAt, url: '/api/x', method: 'POST', body: {}, label: id, attempts: 0 });
    const queue = [item('b', 'u1', 2), item('c', 'u2', 1), item('a', 'u1', 1)];
    assert.deepEqual(replayableFor(queue, 'u1').map((q) => q.id), ['a', 'b']);
  });
});

describe('toute entreprise', () => {
  it('chaque secteur dispose des registres et d’un espace complet', () => {
    for (const sector of SECTOR_KEYS) {
      const profile = buildOrganizationProfile({ id: sector, name: sector, sector, size: 'SMALL', modules: SECTORS[sector].modules, baseCurrency: 'USD', vocabulary: {} });
      assert.ok(profile.modules.includes('registers'), sector);
      assert.ok(buildNavGroups('DG', profile)[0].items.length > 0, sector);
    }
  });

  it('une école facture sans stock, une clinique achète sans produire', () => {
    const school = buildOrganizationProfile({ id: 'e', name: 'École', sector: 'EDUCATION', size: 'SMALL', modules: SECTORS.EDUCATION.modules, baseCurrency: 'CDF', vocabulary: {} });
    assert.ok(!school.modules.includes('production'));
    const invoices = resolvePathAccess('/dashboard/finance-team/invoices');
    assert.ok(invoices && isPathEnabled(invoices, school));
    const registers = buildNavGroups('DG', school, { registers: [{ slug: 'eleves', name: 'Élèves', icon: 'user' }] });
    assert.ok(registers.some((group) => group.items.some((item) => item.url === '/dashboard/registers/eleves')));
    assert.deepEqual(normalizeModules(['purchasing']), ['purchasing']);
  });
});
