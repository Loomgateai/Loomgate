// hostile contracts, token recovery and long random-action runs against the vault
import ganache from 'ganache';
import solc from 'solc';
import fs from 'fs';
import { createPublicClient, createWalletClient, http, parseEther as E, defineChain, encodeFunctionData as enc } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { revertName } from './revert.mjs';
const art = JSON.parse(fs.readFileSync(new URL('../contracts/artifact.json', import.meta.url)));
const helpers = `// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
contract Attacker {
  address public target; bytes public payload; bool public bubble; uint256 public attempts; bytes public lastError; address public vault;
  function set(address t, bytes calldata p, bool b) external { target = t; payload = p; bubble = b; }
  function go(address t, bytes calldata data) external { (bool ok, bytes memory r) = t.call(data); if (!ok) { assembly { revert(add(r, 32), mload(r)) } } }
  function make(bytes memory code) external payable { address a; assembly { a := create(callvalue(), add(code, 32), mload(code)) } require(a != address(0)); vault = a; }
  receive() external payable { if (payload.length != 0) { attempts++; (bool ok, bytes memory r) = target.call(payload); if (!ok) { lastError = r; if (bubble) revert(); } } }
}
contract Token { mapping(address => uint256) public balanceOf; function mint(address a, uint256 n) external { balanceOf[a] += n; }
  function transfer(address to, uint256 n) external returns (bool) { balanceOf[msg.sender] -= n; balanceOf[to] += n; return true; } }
contract QuietToken { mapping(address => uint256) public balanceOf; function mint(address a, uint256 n) external { balanceOf[a] += n; }
  function transfer(address to, uint256 n) external { balanceOf[msg.sender] -= n; balanceOf[to] += n; } }
contract FalseToken { function transfer(address, uint256) external pure returns (bool) { return false; } }
`;
const out = JSON.parse(solc.compile(JSON.stringify({ language: 'Solidity', sources: { 'h.sol': { content: helpers } }, settings: { evmVersion: 'paris', optimizer: { enabled: true, runs: 200 }, outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } } })));
if ((out.errors || []).some(e => e.severity === 'error')) throw new Error(out.errors.map(e => e.formattedMessage).join('\n'));
const H = Object.fromEntries(Object.entries(out.contracts['h.sol']).map(([n, c]) => [n, { abi: c.abi, bytecode: '0x' + c.evm.bytecode.object }]));

const keys = Array.from({ length: 9 }, (_, i) => '0x' + String(i + 1).padStart(64, '0'));
const server = ganache.server({ chain: { chainId: 31337, hardfork: 'shanghai' }, logging: { quiet: true }, wallet: { accounts: keys.map(secretKey => ({ secretKey, balance: '0x' + (1000n * 10n ** 18n).toString(16) })) } });
await server.listen(0);
const url = `http://127.0.0.1:${server.address().port}`;
const chain = defineChain({ id: 31337, name: 'local', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: [url] } } });
const pub = createPublicClient({ chain, transport: http(url), pollingInterval: 10 });
const acc = keys.map(k => privateKeyToAccount(k));
const [owner, a1, a2, a3, p1, p2, p3, stranger] = acc;
const wallet = a => createWalletClient({ account: a, chain, transport: http(url) });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${name} ${cond ? '' : extra}`); };
const deploy = async (abi, bytecode, value, who = owner) => (await pub.waitForTransactionReceipt({ hash: await wallet(who).deployContract({ abi, bytecode, value }) })).contractAddress;
const send = async (to, abi, who, functionName, args = []) => {
  const { request } = await pub.simulateContract({ address: to, abi, functionName, args, account: who });
  const r = await pub.waitForTransactionReceipt({ hash: await wallet(who).writeContract(request) });
  if (r.status !== 'success') throw new Error('reverted');
  return r;
};
const read = (to, abi, functionName, args = []) => pub.readContract({ address: to, abi, functionName, args });
const errorOf = async p => { try { await p; return null; } catch (e) { return revertName(e, art.abi) || e.shortMessage || e.message; } };
const bal = a => pub.getBalance({ address: a.address || a });

/* ---------------- hostile payee that is also an agent */
{
  const vault = await deploy(art.abi, art.bytecode, E('1'));
  const bad = await deploy(H.Attacker.abi, H.Attacker.bytecode);
  const V = (who, fn, args) => send(vault, art.abi, who, fn, args);
  await V(owner, 'setAgent', [bad, 'bad', E('0.1'), E('0.5'), E('0.1'), 0n]);
  await V(owner, 'setPayee', [bad, 'bad', true]);
  const call = enc({ abi: art.abi, functionName: 'requestPayment', args: [bad, E('0.1'), 'x'] });
  await send(bad, H.Attacker.abi, stranger, 'set', [vault, call, false]);
  await send(bad, H.Attacker.abi, stranger, 'go', [vault, call]);
  ok('re-entry was attempted', (await read(bad, H.Attacker.abi, 'attempts')) === 1n);
  ok('re-entry blocked by the lock', revertName({ data: await read(bad, H.Attacker.abi, 'lastError') }, art.abi) === 'Reentrancy');
  ok('paid exactly once', (await bal(bad)) === E('0.1') && (await bal(vault)) === E('0.9'));
  ok('counted exactly once', (await read(vault, art.abi, 'getAgent', [bad]))[1] === E('0.4') && (await read(vault, art.abi, 'overview'))[3] === 1n);
  await send(bad, H.Attacker.abi, stranger, 'set', [vault, call, true]);
  ok('a payee that throws leaves no trace', (await errorOf(send(bad, H.Attacker.abi, stranger, 'go', [vault, call]))) === 'TransferFailed' && (await bal(vault)) === E('0.9') && (await read(vault, art.abi, 'overview'))[3] === 1n);
  // waiting request paid to a hostile payee: approval cannot be looped either
  await V(owner, 'setAgent', [a1.address, 'a', E('0.2'), E('0.5'), 0n, 0n]);
  await V(a1, 'requestPayment', [bad, E('0.2'), 'w']);
  await send(bad, H.Attacker.abi, stranger, 'set', [vault, enc({ abi: art.abi, functionName: 'approve', args: [1n] }), false]);
  await V(owner, 'approve', [1n]);
  ok('approval pays once', (await bal(bad)) === E('0.3') && (await bal(vault)) === E('0.7'));
}
/* ---------------- hostile owner contract cannot loop withdraw (only its own money, but the lock must hold) */
{
  const boss = await deploy(H.Attacker.abi, H.Attacker.bytecode);
  await send(boss, H.Attacker.abi, owner, 'make', [art.bytecode]);
  const vault = await read(boss, H.Attacker.abi, 'vault');
  await wallet(owner).sendTransaction({ to: vault, value: E('1') }).then(hash => pub.waitForTransactionReceipt({ hash }));
  const w = enc({ abi: art.abi, functionName: 'withdraw', args: [E('0.25')] });
  await send(boss, H.Attacker.abi, owner, 'set', [vault, w, false]);
  await send(boss, H.Attacker.abi, owner, 'go', [vault, w]);
  ok('withdraw cannot be re-entered', (await bal(vault)) === E('0.75') && revertName({ data: await read(boss, H.Attacker.abi, 'lastError') }, art.abi) === 'Reentrancy');
}
/* ---------------- tokens sent by mistake */
{
  const vault = await deploy(art.abi, art.bytecode, E('1'));
  for (const kind of ['Token', 'QuietToken']) {
    const t = await deploy(H[kind].abi, H[kind].bytecode);
    await send(t, H[kind].abi, owner, 'mint', [vault, 500n]);
    ok(`${kind}: stranger cannot take it`, (await errorOf(send(vault, art.abi, stranger, 'rescueToken', [t, 500n]))) === 'NotOwner');
    await send(vault, art.abi, owner, 'setAgent', [a1.address, 'a', 1n, 1n, 1n, 0n]);
    ok(`${kind}: agent cannot take it`, (await errorOf(send(vault, art.abi, a1, 'rescueToken', [t, 500n]))) === 'NotOwner');
    await send(vault, art.abi, owner, 'rescueToken', [t, 500n]);
    ok(`${kind}: returned to the owner`, (await read(t, H[kind].abi, 'balanceOf', [owner.address])) === 500n && (await read(t, H[kind].abi, 'balanceOf', [vault])) === 0n);
    ok(`${kind}: more than held is refused`, (await errorOf(send(vault, art.abi, owner, 'rescueToken', [t, 1n]))) !== null);
  }
  const f = await deploy(H.FalseToken.abi, H.FalseToken.bytecode);
  ok('token that answers false is reported', (await errorOf(send(vault, art.abi, owner, 'rescueToken', [f, 1n]))) === 'TransferFailed');
  ok('an ordinary address is not a token', (await errorOf(send(vault, art.abi, owner, 'rescueToken', [stranger.address, 1n]))) === 'BadAddress');
  ok('the vault itself is not a token', (await errorOf(send(vault, art.abi, owner, 'rescueToken', [vault, 1n]))) !== null);
  ok('ETH untouched by recovery', (await bal(vault)) === E('1'));
}
/* ---------------- random actions against an independent model */
{
  let seed = Number(process.env.SEED || 20261127);
  const rnd = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const pick = list => list[rnd(list.length)];
  const unit = 10n ** 15n; // 0.001 ETH
  const vault = await deploy(art.abi, art.bytecode, E('0.2'));
  const agents = [a1, a2, a3], payees = [p1, p2, p3];
  const M = { bal: E('0.2'), paused: false, agent: new Map(), payee: new Map(), req: [], paidTo: new Map() };
  const start = new Map(); for (const p of payees) start.set(p.address, await bal(p));
  const now = async () => (await pub.getBlock()).timestamp;
  const dayOf = t => t / 86400n;
  const check = (a, payee, amount, t) => {
    if (M.paused) return 'VaultPaused';
    if (a.expiry !== 0n && t >= a.expiry) return 'AgentExpired';
    if (!M.payee.get(payee)) return 'PayeeNotAllowed';
    if (amount === 0n) return 'ZeroAmount';
    if (amount > a.per) return 'OverPaymentLimit';
    if ((a.day === dayOf(t) ? a.spent : 0n) + amount > a.daily) return 'OverDailyLimit';
    return null;
  };
  const pay = (a, q, t) => { if (a.day !== dayOf(t)) { a.day = dayOf(t); a.spent = 0n; } a.spent += q.amount; q.status = 1; M.bal -= q.amount; M.paidTo.set(q.payee, (M.paidTo.get(q.payee) || 0n) + q.amount); };
  const waiting = who => M.req.filter(q => q.status === 0 && q.agent === who).length;
  const N = Number(process.env.N || 3000);
  let wrong = 0, done = 0; const seen = {};
  const bump = k => seen[k] = (seen[k] || 0) + 1;
  for (let i = 0; i < N && wrong < 5; i++) {
    const t = await now();
    const busy = i > N * 0.6;   // second part: lots of requests on a thin balance, to reach the queue cap and empty-vault cases
    const kind = busy ? pick(['pay', 'pay', 'pay', 'pay', 'pay', 'pay', 'pay', 'pay', 'pay', 'pay', 'pay', 'pay', 'pay', 'pay', 'approve', 'reject', 'agent', 'payee', 'withdraw', 'deposit'])
      : pick(['pay', 'pay', 'pay', 'pay', 'pay', 'pay', 'approve', 'approve', 'reject', 'agent', 'agent', 'revoke', 'payee', 'payee', 'pause', 'deposit', 'withdraw', 'stranger', 'warp']);
    if (busy && M.paused) { await send(vault, art.abi, owner, 'setPaused', [false]); M.paused = false; }
    let who = owner, fn, args, expect = null, apply = () => {}, value;
    if (kind === 'warp') { await server.provider.request({ method: 'evm_increaseTime', params: [rnd(40000)] }); await server.provider.request({ method: 'evm_mine', params: [] }); bump('warp'); continue; }
    if (kind === 'deposit') { value = BigInt(1 + rnd(60)) * unit; await pub.waitForTransactionReceipt({ hash: await wallet(stranger).sendTransaction({ to: vault, value }) }); M.bal += value; bump('deposit'); done++; }
    else {
      if (kind === 'pay') {
        who = pick(agents); const payee = pick(payees).address, a = M.agent.get(who.address), amount = BigInt(rnd(14)) * (rnd(4) ? unit : unit * 3n);
        fn = 'requestPayment'; args = [payee, amount, 'n' + i];
        expect = !a || !a.active ? 'AgentInactive' : check(a, payee, amount, t);
        if (!expect) {
          const waits = amount > a.above;
          if (!waits && M.bal < amount) expect = 'InsufficientBalance';
          else if (waits && waiting(who.address) >= 10) expect = 'TooManyWaiting';
          else apply = ts => { const q = { agent: who.address, payee, amount, epoch: a.epoch, status: 0 }; M.req.push(q); if (!waits) pay(a, q, ts); };
        }
      } else if (kind === 'approve' || kind === 'reject') {
        const open = M.req.map((q, id) => [q, id]).filter(([q]) => q.status === 0);
        const id = open.length && rnd(8) ? pick(open)[1] : rnd(M.req.length + 2);
        fn = kind; args = [BigInt(id)]; const q = M.req[id];
        if (!q || q.status !== 0) expect = 'NotPending';
        else if (kind === 'reject') apply = () => q.status = 2;
        else { const a = M.agent.get(q.agent); expect = !a.active || a.epoch !== q.epoch ? 'AgentInactive' : check(a, q.payee, q.amount, t) || (M.bal < q.amount ? 'InsufficientBalance' : null); if (!expect) apply = ts => pay(a, q, ts); }
      } else if (kind === 'agent') {
        const g = pick(agents).address, per = BigInt(busy ? 40 + rnd(20) : rnd(25)) * unit, daily = BigInt(busy ? 2000 + rnd(500) : rnd(80)) * unit, above = BigInt(busy ? rnd(3) : rnd(15)) * unit, expiry = busy || rnd(4) ? 0n : t + BigInt(rnd(3) ? 3000 + rnd(200000) : -rnd(500));
        fn = 'setAgent'; args = [g, 'a', per, daily, above, expiry];
        expect = per === 0n || daily < per || (expiry !== 0n && expiry <= t) ? 'BadLimits' : null;
        if (!expect) apply = () => { const old = M.agent.get(g) || { epoch: 0, day: 0n, spent: 0n }; M.agent.set(g, { ...old, active: true, per, daily, above, expiry }); const next = M.agent.get(g); for (const q of M.req) if (q.agent === g) q.ref = next; };
      } else if (kind === 'revoke') { const g = pick(agents).address, a = M.agent.get(g); fn = 'revokeAgent'; args = [g]; if (!a || !a.active) expect = 'AgentInactive'; else apply = () => { a.active = false; a.epoch++; }; }
      else if (kind === 'payee') { const p = pick(payees).address, yes = busy || rnd(3) > 0; fn = 'setPayee'; args = [p, 'p', yes]; apply = () => M.payee.set(p, yes); }
      else if (kind === 'pause') { const v = rnd(4) === 0; fn = 'setPaused'; args = [v]; apply = () => M.paused = v; }
      else if (kind === 'withdraw') { const n = busy && M.bal > 3n * unit ? M.bal - BigInt(rnd(3)) * unit : BigInt(rnd(30)) * unit; fn = 'withdraw'; args = [n]; if (n === 0n) expect = 'ZeroAmount'; else if (n > M.bal) expect = 'InsufficientBalance'; else apply = () => M.bal -= n; }
      else { who = pick([stranger, ...agents, ...payees]); [fn, args] = pick([['withdraw', [1n]], ['setPaused', [false]], ['setAgent', [who.address, 'me', unit, unit, unit, 0n]], ['setPayee', [who.address, 'me', true]], ['revokeAgent', [a1.address]], ['approve', [0n]], ['reject', [0n]], ['rescueToken', [vault, 1n]]]); expect = 'NotOwner'; }
      const got = await errorOf(pub.simulateContract({ address: vault, abi: art.abi, functionName: fn, args, account: who }));
      if (got !== expect) { wrong++; console.log('mismatch', i, kind, fn, 'model', expect, 'chain', got); continue; }
      if (expect) { bump(expect); continue; }
      const r = await send(vault, art.abi, who, fn, args);
      apply((await pub.getBlock({ blockNumber: r.blockNumber })).timestamp); bump(fn); done++;
    }
    // invariants after every change
    const ov = await read(vault, art.abi, 'overview');
    const open = M.req.filter(q => q.status === 0).length;
    if (ov[2] !== M.bal || ov[1] !== M.paused || ov[3] !== BigInt(M.req.length) || ov[4] !== BigInt(open)) { wrong++; console.log('state differs', i, kind, ov, M.bal, M.paused, M.req.length, open); }
    for (const p of payees) if ((await bal(p)) - start.get(p.address) !== (M.paidTo.get(p.address) || 0n) && !agents.includes(p)) { wrong++; console.log('payee balance differs', i); }
    if (fn === 'requestPayment' || fn === 'approve') for (const [g, a] of M.agent) { const [d] = await read(vault, art.abi, 'getAgent', [g]); if (d.day !== 0 && BigInt(d.day) === dayOf(await now()) && d.spentToday !== a.spent) { wrong++; console.log('daily total differs', i, d.spentToday, a.spent); } }
  }
  ok(`${N} random actions agree with the model and keep every invariant`, wrong === 0);
  console.log('     changes:', done, JSON.stringify(seen));
  const covered = ['requestPayment', 'approve', 'reject', 'revokeAgent', 'withdraw', 'AgentInactive', 'AgentExpired', 'PayeeNotAllowed', 'OverPaymentLimit', 'OverDailyLimit', 'InsufficientBalance', 'TooManyWaiting', 'VaultPaused', 'NotOwner', 'NotPending', 'BadLimits', 'ZeroAmount'].filter(k => !seen[k]);
  ok('every rule and refusal was exercised', covered.length === 0, covered);
}
console.log(`\n${pass} passed, ${fail} failed`);
await server.close();
process.exit(fail ? 1 : 0);
