import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateSummary, parseAmountCents, splitAmount } from './ledger.js';

test('parseAmountCents converts decimal currency exactly', () => {
  assert.equal(parseAmountCents('1.05'), 105);
  assert.equal(parseAmountCents('12'), 1200);
  assert.throws(() => parseAmountCents('1.005'));
  assert.throws(() => parseAmountCents('0'));
  assert.throws(() => parseAmountCents('1000000.01'));
  assert.throws(() => parseAmountCents([10]));
  assert.throws(() => parseAmountCents({ amount: 10 }));
});

test('splitAmount distributes remainder cents without losing money', () => {
  const shares = splitAmount(1000, ['a', 'b', 'c']);

  assert.deepEqual(shares, [
    { memberId: 'a', amountCents: 334 },
    { memberId: 'b', amountCents: 333 },
    { memberId: 'c', amountCents: 333 }
  ]);
  assert.equal(shares.reduce((total, share) => total + share.amountCents, 0), 1000);
});

test('calculateSummary nets expenses into a minimal settlement', () => {
  const members = [
    { id: 'a', name: 'Ari' },
    { id: 'b', name: 'Bea' },
    { id: 'c', name: 'Cal' }
  ];
  const expenses = [
    { amountCents: 3000, paidById: 'a', participantIds: ['a', 'b', 'c'] },
    { amountCents: 1200, paidById: 'b', participantIds: ['a', 'b'] }
  ];

  const { balances, settlements } = calculateSummary(members, expenses);

  assert.deepEqual(balances.map(({ name, netCents }) => ({ name, netCents })), [
    { name: 'Ari', netCents: 1400 },
    { name: 'Bea', netCents: -400 },
    { name: 'Cal', netCents: -1000 }
  ]);
  assert.deepEqual(settlements, [
    { fromId: 'b', fromName: 'Bea', toId: 'a', toName: 'Ari', amountCents: 400 },
    { fromId: 'c', fromName: 'Cal', toId: 'a', toName: 'Ari', amountCents: 1000 }
  ]);
});

test('splitAmount rejects invalid amounts and empty participant lists', () => {
  assert.throws(() => splitAmount(0, ['a']));
  assert.throws(() => splitAmount(100, []));
});
