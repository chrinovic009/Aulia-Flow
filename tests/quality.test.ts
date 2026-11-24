import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateQuality } from '../src/lib/quality';

describe('contrôle qualité', () => {
  it('non conforme dès qu’une mesure sort de ses limites', () => {
    assert.equal(evaluateQuality([{ name: 'pH', value: 9, min: 6.5, max: 8.5 }]), 'NON_CONFORMING');
  });
  it('conforme si toutes les mesures bornées sont respectées', () => {
    assert.equal(evaluateQuality([{ name: 'Teneur Cu', value: 2.4, min: 2 }, { name: 'Humidité', value: 8, max: 10 }]), 'CONFORMING');
  });
  it('garde le résultat déclaré sans limites', () => {
    assert.equal(evaluateQuality([{ name: 'Aspect', value: 1 }], 'NON_CONFORMING'), 'NON_CONFORMING');
    assert.equal(evaluateQuality([{ name: 'Aspect', value: 1 }]), 'PENDING');
  });
});
