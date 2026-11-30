export function parseAmountCents(value) {
  if ((typeof value !== 'string' && typeof value !== 'number')
    || (typeof value === 'number' && !Number.isFinite(value))) {
    throw new Error('Enter an amount with no more than two decimal places.');
  }
  const amount = typeof value === 'string' ? value.trim() : String(value);
  if (!/^\d+(?:\.\d{1,2})?$/.test(amount)) {
    throw new Error('Enter an amount with no more than two decimal places.');
  }

  const [whole, fraction = ''] = amount.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents < 1 || cents > 100_000_000) {
    throw new Error('Amount must be between $0.01 and $1,000,000.');
  }
  return cents;
}

export function splitAmount(amountCents, participantIds) {
  if (!Number.isInteger(amountCents) || amountCents < 1 || participantIds.length === 0) {
    throw new Error('A positive amount and at least one participant are required.');
  }

  const baseShare = Math.floor(amountCents / participantIds.length);
  const remainder = amountCents % participantIds.length;

  return participantIds.map((memberId, index) => ({
    memberId,
    amountCents: baseShare + (index < remainder ? 1 : 0)
  }));
}

export function calculateSummary(members, expenses) {
  const memberById = new Map(members.map((member) => [member.id, member]));
  const netById = new Map(members.map((member) => [member.id, 0]));

  for (const expense of expenses) {
    if (!netById.has(expense.paidById)) continue;
    netById.set(expense.paidById, netById.get(expense.paidById) + expense.amountCents);

    for (const share of splitAmount(expense.amountCents, expense.participantIds)) {
      if (netById.has(share.memberId)) {
        netById.set(share.memberId, netById.get(share.memberId) - share.amountCents);
      }
    }
  }

  const balances = members.map((member) => ({
    memberId: member.id,
    name: member.name,
    netCents: netById.get(member.id)
  }));
  const debtors = balances.filter((balance) => balance.netCents < 0)
    .map((balance) => ({ ...balance, remaining: -balance.netCents }));
  const creditors = balances.filter((balance) => balance.netCents > 0)
    .map((balance) => ({ ...balance, remaining: balance.netCents }));
  const settlements = [];

  let debtorIndex = 0;
  let creditorIndex = 0;
  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const amountCents = Math.min(debtors[debtorIndex].remaining, creditors[creditorIndex].remaining);
    settlements.push({
      fromId: debtors[debtorIndex].memberId,
      fromName: debtors[debtorIndex].name,
      toId: creditors[creditorIndex].memberId,
      toName: creditors[creditorIndex].name,
      amountCents
    });
    debtors[debtorIndex].remaining -= amountCents;
    creditors[creditorIndex].remaining -= amountCents;
    if (debtors[debtorIndex].remaining === 0) debtorIndex += 1;
    if (creditors[creditorIndex].remaining === 0) creditorIndex += 1;
  }

  return { balances, settlements };
}
