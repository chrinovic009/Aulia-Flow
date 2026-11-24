import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildOrganizationProfile, formatMoney, MODULE_KEYS, normalizeModules, resolveVocabulary, SECTOR_KEYS, SECTORS } from '../src/lib/organization/catalog';
import { buildNavGroups, resolvePathAccess, homeForRole, isPathEnabled } from '../src/config/workspaces';

describe('secteurs et modules', () => {
  it('ajoute les modules requis', () => {
    assert.deepEqual(normalizeModules(['consignment']), ['inventory', 'sales', 'consignment']);
    assert.deepEqual(normalizeModules(['inconnu', 'finance']), ['finance']);
  });

  it('chaque secteur propose des modules valides et cohérents', () => {
    for (const key of SECTOR_KEYS) {
      const modules = normalizeModules(SECTORS[key].modules);
      assert.ok(modules.length > 0, key);
      assert.ok(modules.every((module) => (MODULE_KEYS as readonly string[]).includes(module)));
    }
  });

  it('adapte le vocabulaire au secteur et aux choix de l’entreprise', () => {
    assert.equal(resolveVocabulary('MINING', {}).lot, 'Lot de minerai');
    assert.equal(resolveVocabulary('MANUFACTURING', {}).line, 'Ligne');
    assert.equal(resolveVocabulary('MINING', { line: 'Puits' }).line, 'Puits');
    assert.equal(resolveVocabulary('TRADE', { line: '   ' }).line, 'Poste');
  });

  it('formate les montants dans la devise de l’entreprise', () => {
    assert.match(formatMoney(1500, 'CDF'), /^1\s?500 FC$/);
    assert.match(formatMoney(12.5, 'USD'), /^\$12,5$/);
  });
});

describe('espaces de travail', () => {
  const commerce = buildOrganizationProfile({ id: 'o', name: 'Boutique', sector: 'TRADE', size: 'MICRO', modules: SECTORS.TRADE.modules, baseCurrency: 'USD', vocabulary: {} });
  const mine = buildOrganizationProfile({ id: 'm', name: 'Mine', sector: 'MINING', size: 'LARGE', modules: SECTORS.MINING.modules, baseCurrency: 'USD', vocabulary: {} });

  it('masque les pages des modules inactifs', () => {
    const items = buildNavGroups('DG', commerce)[0].items.map((item) => item.url);
    assert.ok(!items.includes('/dashboard/production'));
    assert.ok(items.includes('/dashboard/commercial'));
    const access = resolvePathAccess('/dashboard/production');
    assert.ok(access && !isPathEnabled(access, commerce));
    assert.ok(access && isPathEnabled(access, mine));
  });

  it('résout les URL vers le bon rôle', () => {
    assert.deepEqual(resolvePathAccess('/dashboard/atelier/lots'), { kind: 'role', role: 'PRODUCTION', anyModule: [] });
    assert.deepEqual(resolvePathAccess('/dashboard/intelligence'), { kind: 'shared' });
    assert.deepEqual(resolvePathAccess('/dashboard/platform'), { kind: 'platform' });
    assert.equal(resolvePathAccess('/dashboard/inexistant'), null);
  });

  it('parle le langage du secteur', () => {
    const titles = buildNavGroups('PRODUCTION', mine)[0].items.map((item) => item.title);
    assert.ok(titles.includes('Saisie des lots de minerai'));
    assert.equal(buildNavGroups('PRODUCTION', mine)[0].label, 'Espace Exploitation');
  });

  it('envoie chaque rôle vers une page active', () => {
    assert.equal(homeForRole('DG', commerce), '/dashboard/overview');
    assert.equal(homeForRole('DEPOT', commerce), '/dashboard/depot-team/stock');
  });

  it('limite les comptes AULIA à la gestion des entreprises clientes', () => {
    const groups = buildNavGroups('AULIA', commerce);
    assert.deepEqual(groups.flatMap((group) => group.items.map((item) => item.url)), ['/dashboard/platform']);
    assert.equal(homeForRole('AULIA', commerce), '/dashboard/platform');
  });

  it('ajoute l’espace AULIA aux administrateurs de la plateforme seulement', () => {
    assert.ok(buildNavGroups('DG', commerce, { isPlatformAdmin: true }).some((group) => group.label === 'AULIA'));
    assert.ok(!buildNavGroups('DG', commerce).some((group) => group.label === 'AULIA'));
  });
});
