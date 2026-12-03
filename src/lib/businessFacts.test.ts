import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as canonicalFacts from './businessFacts';
import * as serverFacts from '../../api/_businessFacts';

/*
  GT-306: the sync guarantee for the shared business facts. The
  serverless bundle under api/ cannot import from src/, so
  api/_businessFacts.ts mirrors src/lib/businessFacts.ts. This test
  fails loudly if the two ever drift, and pins the published values
  themselves so an accidental edit to a price is a red suite, not a
  silent copy change. The test lives on the src side so the api/
  directory gains no extra file (the plan caps serverless functions
  per deployment).
*/

describe('GT-306: business facts mirror stays in sync', () => {
  it('exports identical values on both sides', () => {
    assert.equal(serverFacts.PILOT_PRICE_PHP, canonicalFacts.PILOT_PRICE_PHP);
    assert.equal(serverFacts.PILOT_DEPOSIT_PHP, canonicalFacts.PILOT_DEPOSIT_PHP);
    assert.equal(serverFacts.PILOT_BALANCE_PHP, canonicalFacts.PILOT_BALANCE_PHP);
    assert.equal(serverFacts.REGULAR_PRICE_PHP, canonicalFacts.REGULAR_PRICE_PHP);
    assert.equal(serverFacts.SUPPORT_EMAIL, canonicalFacts.SUPPORT_EMAIL);
    assert.equal(
      serverFacts.REFUND_OR_CANCELLATION_POLICY_PUBLISHED,
      canonicalFacts.REFUND_OR_CANCELLATION_POLICY_PUBLISHED,
    );
    assert.deepEqual(
      [...serverFacts.BOOKING_FIELD_LABELS],
      [...canonicalFacts.BOOKING_FIELD_LABELS],
    );
    for (const amount of [0, 2750, 5500, 12000]) {
      assert.equal(serverFacts.formatPeso(amount), canonicalFacts.formatPeso(amount));
      assert.equal(
        serverFacts.formatPesoNumber(amount),
        canonicalFacts.formatPesoNumber(amount),
      );
    }
  });

  it('pins the published values of record', () => {
    assert.equal(canonicalFacts.PILOT_PRICE_PHP, 5500);
    assert.equal(canonicalFacts.PILOT_DEPOSIT_PHP, 2750);
    assert.equal(canonicalFacts.PILOT_BALANCE_PHP, 2750);
    assert.equal(
      canonicalFacts.PILOT_DEPOSIT_PHP + canonicalFacts.PILOT_BALANCE_PHP,
      canonicalFacts.PILOT_PRICE_PHP,
    );
    assert.equal(canonicalFacts.REGULAR_PRICE_PHP, 12000);
    assert.equal(canonicalFacts.SUPPORT_EMAIL, 'epimetheus.support@gmail.com');
    assert.equal(canonicalFacts.REFUND_OR_CANCELLATION_POLICY_PUBLISHED, false);
    assert.deepEqual([...canonicalFacts.BOOKING_FIELD_LABELS], [
      'full name',
      'mobile number',
      'party size',
      'preferred schedule',
    ]);
    assert.equal(canonicalFacts.formatPeso(5500), '₱5,500');
    assert.equal(canonicalFacts.formatPesoNumber(12000), '12,000');
  });
});
