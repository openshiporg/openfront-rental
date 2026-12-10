import assert from 'node:assert/strict';
import test from 'node:test';
import { reconcileReservationPaymentEvidence } from '../features/keystone/utils/paymentReconciliation';
import { tenderKind } from '../features/keystone/utils/tenderProvenance';

const card = (id: string, amountCents: number, data: Record<string, unknown> = { mode: 'card' }) => ({ id, status: 'succeeded', amountCents, refundedAmountCents: 0, currencyCode: 'USD', provider: 'pp_stripe_stripe', data }) as any;

test('every settled payment counts toward the stay, whatever provider recorded it', () => {
  const result = reconcileReservationPaymentEvidence({
    currencyCode: 'USD',
    payments: [card('p1', 50000), { ...card('p2', 20000, {}), status: 'partially_refunded', refundedAmountCents: 5000 }, { ...card('p3', 10000, {}), provider: 'pp_system_default' }],
    refunds: [{ id: 'r1', paymentId: 'p2', status: 'succeeded', amountCents: 5000, currencyCode: 'USD' }] as any,
  });
  assert.equal(result.grossCollectedCents, 80000);
  assert.equal(result.netPaidCents, 75000);
  assert.equal(result.hasRefunds, true);
});

test('a payment is a provider, manual, setup or unknown record', () => {
  assert.equal(tenderKind({ provider: 'pp_stripe_stripe', data: {} }), 'provider');
  assert.equal(tenderKind({ provider: 'pp_system_default', data: {} }), 'manual');
  assert.equal(tenderKind({ provider: 'pp_system_default', data: { kind: 'seeded_manual_capture' } }), 'sample');
  assert.equal(tenderKind({ provider: null, data: {} }), 'unknown');
});
