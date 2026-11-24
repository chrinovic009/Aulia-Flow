import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { scopeArgs, TenantScopeError } from '../src/lib/tenant-scope';

const ORG = 'org_a';

describe('cloisonnement par entreprise', () => {
  it('filtre les lectures sur l’entreprise', () => {
    assert.deepEqual(scopeArgs('Product', 'findMany', { where: { active: true } }, ORG), { where: { AND: [{ active: true }, { organizationId: ORG }] } });
    assert.deepEqual(scopeArgs('Product', 'count', undefined, ORG), { where: { organizationId: ORG } });
  });

  it('garde la clé unique au premier niveau et écrase une entreprise fournie', () => {
    const args = scopeArgs('Invoice', 'findUnique', { where: { id: 'x', organizationId: 'org_b' } }, ORG);
    assert.deepEqual(args, { where: { id: 'x', organizationId: ORG } });
  });

  it('estampille les créations, y compris en lot', () => {
    assert.deepEqual(scopeArgs('Customer', 'create', { data: { name: 'A', organizationId: 'org_b' } }, ORG), { data: { name: 'A', organizationId: ORG } });
    const many = scopeArgs('StockMovement', 'createMany', { data: [{ quantity: 1 }, { quantity: 2 }] }, ORG) as { data: { organizationId: string }[] };
    assert.ok(many.data.every((row) => row.organizationId === ORG));
  });

  it('refuse une relation explicite vers une autre entreprise', () => {
    assert.throws(() => scopeArgs('Customer', 'create', { data: { name: 'A', organization: { connect: { id: 'org_b' } } } }, ORG), TenantScopeError);
  });

  it('empêche une ligne de changer d’entreprise', () => {
    const args = scopeArgs('Product', 'update', { where: { id: 'p' }, data: { name: 'B', organizationId: 'org_b' } }, ORG) as { data: Record<string, unknown> };
    assert.equal('organizationId' in args.data, false);
  });

  it('filtre les modèles enfants par leur parent', () => {
    assert.deepEqual(scopeArgs('ShipmentItem', 'findMany', {}, ORG), { where: { shipment: { organizationId: ORG } } });
    assert.deepEqual(scopeArgs('Attendance', 'deleteMany', { where: { present: false } }, ORG), { where: { AND: [{ present: false }, { shift: { organizationId: ORG } }] } });
  });

  it('applique la devise de l’entreprise si aucune n’est précisée', () => {
    const args = scopeArgs('Payment', 'create', { data: { amount: '10' } }, ORG, { currency: 'USD' }) as { data: Record<string, unknown> };
    assert.equal(args.data.currency, 'USD');
    const kept = scopeArgs('Payment', 'create', { data: { amount: '10', currency: 'CDF' } }, ORG, { currency: 'USD' }) as { data: Record<string, unknown> };
    assert.equal(kept.data.currency, 'CDF');
  });

  it('échoue fermé pour un modèle non déclaré ou sans entreprise', () => {
    assert.throws(() => scopeArgs('Inconnu', 'findMany', {}, ORG), TenantScopeError);
    assert.throws(() => scopeArgs('Product', 'findMany', {}, ''), TenantScopeError);
  });

  it('ne touche pas au référentiel des entreprises', () => {
    const args = { where: { slug: 's' } };
    assert.equal(scopeArgs('Organization', 'findUnique', args, ORG), args);
  });
});
