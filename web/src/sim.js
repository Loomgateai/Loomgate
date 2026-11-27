/* ---------------------------------------------------------------- simulator rules
   The same checks as LoomgateVault, in the same order, on whole numbers
   (millionths of an ETH). Runs entirely in the page: nothing is sent anywhere.
   test_sim.mjs replays random actions on this and on the real contract. */
function createSim(rules = {}) {
  const s = Object.assign({
    balance: 500000, perPayment: 50000, dailyLimit: 100000, approvalAbove: 20000,
    spent: 0, day: 1, paused: false, active: true, epoch: 0,
    payees: { data: true, compute: true, software: true, unknown: false },
    requests: []
  }, rules);
  const MAX_WAITING = 10;
  const spentToday = () => s.spent;
  const check = (payee, amount) => {
    if (s.paused) return 'VaultPaused';
    if (!s.payees[payee]) return 'PayeeNotAllowed';
    if (amount === 0) return 'ZeroAmount';
    if (amount > s.perPayment) return 'OverPaymentLimit';
    if (spentToday() + amount > s.dailyLimit) return 'OverDailyLimit';
    return null;
  };
  const pay = r => { s.spent += r.amount; s.balance -= r.amount; r.status = 'Paid'; };
  return {
    state: s,
    request(payee, amount, memo = '') {
      if (!s.active) return { error: 'AgentInactive' };
      const no = check(payee, amount); if (no) return { error: no };
      const waits = amount > s.approvalAbove;
      if (!waits && s.balance < amount) return { error: 'InsufficientBalance' };
      if (waits && s.requests.filter(r => r.status === 'Pending').length >= MAX_WAITING) return { error: 'TooManyWaiting' };
      const r = { id: s.requests.length, payee, amount, memo, epoch: s.epoch, status: 'Pending' };
      s.requests.push(r);
      if (!waits) pay(r);
      return { id: r.id, status: r.status };
    },
    approve(id) {
      const r = s.requests[id];
      if (!r || r.status !== 'Pending') return { error: 'NotPending' };
      if (!s.active || s.epoch !== r.epoch) return { error: 'AgentInactive' };
      const no = check(r.payee, r.amount); if (no) return { error: no };
      if (s.balance < r.amount) return { error: 'InsufficientBalance' };
      pay(r);
      return { id, status: r.status };
    },
    reject(id) {
      const r = s.requests[id];
      if (!r || r.status !== 'Pending') return { error: 'NotPending' };
      r.status = 'Rejected';
      return { id, status: r.status };
    },
    setPaused(v) { s.paused = !!v; },
    revoke() { if (!s.active) return { error: 'AgentInactive' }; s.active = false; s.epoch += 1; return {}; },
    restore() { s.active = true; },
    setRules(perPayment, dailyLimit, approvalAbove) {
      if (!(perPayment > 0) || dailyLimit < perPayment) return { error: 'BadLimits' };
      Object.assign(s, { perPayment, dailyLimit, approvalAbove, active: true });
      return {};
    },
    setPayee(key, allowed) { s.payees[key] = !!allowed; },
    nextDay() { s.day += 1; s.spent = 0; },
    remaining() { return s.active ? Math.max(0, s.dailyLimit - s.spent) : 0; }
  };
}
