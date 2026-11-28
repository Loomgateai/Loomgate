// behaviour tests for LoomgateTokenVault on a throwaway local chain: the rules, awkward tokens,
// and long random-action runs that must match the ETH vault step for step
import ganache from 'ganache';
import solc from 'solc';
import fs from 'fs';
import { createPublicClient, createWalletClient, http, parseUnits, defineChain, encodeFunctionData as enc, parseEventLogs } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { revertName } from './revert.mjs';
const load = f => JSON.parse(fs.readFileSync(new URL('../contracts/' + f, import.meta.url)));
const art = load('artifact-token.json'), ethArt = load('artifact.json');
const U = n => parseUnits(n, 6);

const helpers = `// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
/* behaves like a centrally issued stablecoin: 6 decimals, can be paused, can freeze an address */
contract Dollar {
  mapping(address => uint256) public balanceOf; mapping(address => bool) public frozen; bool public paused;
  event Transfer(address indexed from, address indexed to, uint256 value);
  function decimals() external pure returns (uint8) { return 6; }
  function symbol() external pure returns (string memory) { return "TUSD"; }
  function mint(address a, uint256 n) external { balanceOf[a] += n; emit Transfer(address(0), a, n); }
  function setPaused(bool v) external { paused = v; }
  function setFrozen(address a, bool v) external { frozen[a] = v; }
  function transfer(address to, uint256 n) external returns (bool) {
    require(!paused && !frozen[msg.sender] && !frozen[to]); balanceOf[msg.sender] -= n; balanceOf[to] += n; emit Transfer(msg.sender, to, n); return true; }
}
contract QuietToken { mapping(address => uint256) public balanceOf; function mint(address a, uint256 n) external { balanceOf[a] += n; }
  function transfer(address to, uint256 n) external { balanceOf[msg.sender] -= n; balanceOf[to] += n; } }
contract FalseToken { mapping(address => uint256) public balanceOf; function mint(address a, uint256 n) external { balanceOf[a] += n; }
  function transfer(address, uint256) external pure returns (bool) { return false; } }
contract OddToken { mapping(address => uint256) public balanceOf; function mint(address a, uint256 n) external { balanceOf[a] += n; }
  fallback() external { assembly { mstore(0, shl(248, 1)) return(0, 1) } } }
contract Blind { function transfer(address, uint256) external pure returns (bool) { return true; } }
/* calls the receiver during a transfer, as some token standards do */
contract HookToken { mapping(address => uint256) public balanceOf; function mint(address a, uint256 n) external { balanceOf[a] += n; }
  function transfer(address to, uint256 n) external returns (bool) { balanceOf[msg.sender] -= n; balanceOf[to] += n; if (to.code.length != 0) Attacker(to).onReceive(); return true; } }
contract Attacker {
  address public target; bytes public payload; uint256 public attempts; bytes public lastError; address public vault;
  function set(address t, bytes calldata p) external { target = t; payload = p; }
  function go(address t, bytes calldata data) external { (bool ok, bytes memory r) = t.call(data); if (!ok) { assembly { revert(add(r, 32), mload(r)) } } }
  function make(bytes memory code) external { address a; assembly { a := create(0, add(code, 32), mload(code)) } require(a != address(0)); vault = a; }
  function onReceive() external { if (payload.length != 0) { attempts++; (bool ok, bytes memory r) = target.call(payload); if (!ok) lastError = r; } }
}
`;
const out = JSON.parse(solc.compile(JSON.stringify({ language: 'Solidity', sources: { 'h.sol': { content: helpers } }, settings: { evmVersion: 'paris', optimizer: { enabled: true, runs: 200 }, outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } } })));
if ((out.errors || []).some(e => e.severity === 'error')) throw new Error(out.errors.map(e => e.formattedMessage).join('\n'));
const H = Object.fromEntries(Object.entries(out.contracts['h.sol']).map(([n, c]) => [n, { abi: c.abi, bytecode: '0x' + c.evm.bytecode.object }]));

const keys = Array.from({ length: 9 }, (_, i) => '0x' + String(i + 1).padStart(64, '0'));
const server = ganache.server({ chain: { chainId: 31337, hardfork: 'shanghai', time: new Date('2027-01-01T06:00:00Z') }, miner: { timestampIncrement: 1 }, logging: { quiet: true }, wallet: { accounts: keys.map(secretKey => ({ secretKey, balance: '0x' + (1000n * 10n ** 18n).toString(16) })) } });
await server.listen(0);
const url = `http://127.0.0.1:${server.address().port}`;
const chain = defineChain({ id: 31337, name: 'local', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: [url] } } });
const pub = createPublicClient({ chain, transport: http(url), pollingInterval: 10, cacheTime: 0 });
const acc = keys.map(k => privateKeyToAccount(k));
const [owner, bot, bot2, shop, cloud, stranger, p3] = acc;
const wallet = a => createWalletClient({ account: a, chain, transport: http(url) });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${name} ${cond ? '' : extra}`); };
const mined = async hash => pub.waitForTransactionReceipt({ hash });
const deploy = async (abi, bytecode, args = [], who = owner) => (await mined(await wallet(who).deployContract({ abi, bytecode, args }))).contractAddress;
const send = async (to, abi, who, functionName, args = []) => {
  const { request } = await pub.simulateContract({ address: to, abi, functionName, args, account: who });
  const r = await mined(await wallet(who).writeContract(request));
  if (r.status !== 'success') throw new Error('reverted');
  return r;
};
const read = (to, abi, functionName, args = []) => pub.readContract({ address: to, abi, functionName, args });
const errorOf = async (p, abi = art.abi) => { try { await p; return null; } catch (e) { return revertName(e, abi) || e.shortMessage || e.message || 'failed'; } };
const warp = async s => { await server.provider.request({ method: 'evm_increaseTime', params: [s] }); await server.provider.request({ method: 'evm_mine', params: [] }); };

/* ---------------- the app reads and calls both vaults the same way */
/* arguments go by position, so only their types matter; results and errors are read by name */
const shape = x => JSON.stringify([x.type, x.name, x.stateMutability, (x.inputs || []).map(p => x.type === 'function' ? strip(p).slice(1) : strip(p)), (x.outputs || []).map(strip)]);
function strip(p) { return [p.name, p.type, (p.components || []).map(strip)]; }
for (const item of ethArt.abi.filter(x => x.type === 'function' || x.type === 'error' || (x.type === 'event' && x.name !== 'Deposited'))) {
  const twin = art.abi.find(x => x.type === item.type && x.name === item.name);
  ok(`same ${item.type} as the ETH vault: ${item.name}`, !!twin && shape(twin) === shape(item));
}

/* ---------------- creation */
const dollar = await deploy(H.Dollar.abi, H.Dollar.bytecode);
const T = (who, fn, args = []) => send(dollar, H.Dollar.abi, who, fn, args);
const held = a => read(dollar, H.Dollar.abi, 'balanceOf', [a.address || a]);
ok('a token that is not a contract is refused', !!(await errorOf(deploy(art.abi, art.bytecode, [stranger.address]))));
const vault = await deploy(art.abi, art.bytecode, [dollar]);
const V = (who, fn, args = []) => send(vault, art.abi, who, fn, args);
const view = (fn, args = []) => read(vault, art.abi, fn, args);
const reverts = async (name, err, who, fn, args) => { const got = await errorOf(V(who, fn, args)); ok(name, got === err, `wanted ${err} got ${got}`); };
ok('owner is deployer', (await view('owner')) === owner.address);
ok('token is the one chosen', (await view('token')).toLowerCase() === dollar.toLowerCase());
ok('runtime code matches artifact apart from owner and token', await (async () => {
  const code = (await pub.getCode({ address: vault })).slice(2).split(''), want = art.deployedBytecode.slice(2).split('');
  for (const { start, length } of art.immutables) for (let i = start * 2; i < (start + length) * 2; i++) code[i] = want[i] = '0';
  return code.join('') === want.join('');
})());
ok('differs from the ETH vault', art.deployedBytecode !== ethArt.deployedBytecode);
ok('ETH sent to the vault is refused', !!(await errorOf(wallet(owner).sendTransaction({ to: vault, value: 1n, gas: 100000n }).then(mined).then(r => { if (r.status !== 'success') throw new Error('reverted'); }))) && (await pub.getBalance({ address: vault })) === 0n);

/* ---------------- money in, rules */
await T(owner, 'mint', [owner.address, U('1000')]);
await T(owner, 'transfer', [vault, U('100')]);
ok('a plain token transfer funds the vault', (await view('overview'))[2] === U('100'));
await reverts('stranger cannot set agent', 'NotOwner', stranger, 'setAgent', [stranger.address, 'x', 1n, 1n, 0n, 0n]);
await reverts('stranger cannot set payee', 'NotOwner', stranger, 'setPayee', [stranger.address, 'x', true]);
await reverts('stranger cannot withdraw', 'NotOwner', stranger, 'withdraw', [1n]);
await reverts('stranger cannot pause', 'NotOwner', stranger, 'setPaused', [true]);
await reverts('stranger cannot rescue', 'NotOwner', stranger, 'rescueToken', [dollar, 1n]);
await reverts('unknown agent cannot pay', 'AgentInactive', stranger, 'requestPayment', [shop.address, 1n, 'x']);
await reverts('owner key cannot be an agent', 'BadAddress', owner, 'setAgent', [owner.address, 'x', 1n, 1n, 0n, 0n]);
await reverts('token cannot be an agent', 'BadAddress', owner, 'setAgent', [dollar, 'x', 1n, 1n, 0n, 0n]);
await reverts('token cannot be a payee', 'BadAddress', owner, 'setPayee', [dollar, 'x', true]);
await reverts('vault cannot be a payee', 'BadAddress', owner, 'setPayee', [vault, 'x', true]);
await reverts('daily below per-payment refused', 'BadLimits', owner, 'setAgent', [bot.address, 'x', 2n, 1n, 0n, 0n]);

await V(owner, 'setAgent', [bot.address, 'Research agent', U('5'), U('10'), U('2'), 0n]);
await V(owner, 'setPayee', [shop.address, 'Data API', true]);
await reverts('unapproved payee blocked', 'PayeeNotAllowed', bot, 'requestPayment', [cloud.address, U('1'), 'x']);
await reverts('over per-payment blocked', 'OverPaymentLimit', bot, 'requestPayment', [shop.address, U('5') + 1n, 'x']);
await reverts('zero amount blocked', 'ZeroAmount', bot, 'requestPayment', [shop.address, 0n, 'x']);
await reverts('long memo blocked', 'TextTooLong', bot, 'requestPayment', [shop.address, 1n, 'x'.repeat(141)]);
let r = await V(bot, 'requestPayment', [shop.address, U('1'), 'dataset']);
ok('small payment pays at once', (await held(shop)) === U('1') && (await held(vault)) === U('99'));
ok('PaymentMade event', parseEventLogs({ abi: art.abi, logs: r.logs.filter(l => l.address.toLowerCase() === vault.toLowerCase()) }).some(l => l.eventName === 'PaymentMade' && l.args.memo === 'dataset'));
await V(bot, 'requestPayment', [shop.address, U('2'), 'at threshold']);
ok('amount equal to threshold pays at once', (await held(shop)) === U('3'));
await V(bot, 'requestPayment', [shop.address, U('4'), 'big']);
ok('above threshold waits, nothing moves', (await held(shop)) === U('3') && (await view('overview'))[4] === 1n);
await reverts('agent cannot approve itself', 'NotOwner', bot, 'approve', [2n]);
await V(owner, 'approve', [2n]);
ok('approval pays', (await held(shop)) === U('7') && (await view('overview'))[4] === 0n);
await reverts('cannot approve twice', 'NotPending', owner, 'approve', [2n]);
await reverts('daily limit enforced', 'OverDailyLimit', bot, 'requestPayment', [shop.address, U('4'), 'x']);
await warp(86400);
ok('budget returns next UTC day', (await view('getAgent', [bot.address]))[1] === U('10'));

/* ---------------- the issuer's powers */
await T(owner, 'setPaused', [true]);
await reverts('paused token: payment refused', 'TransferFailed', bot, 'requestPayment', [shop.address, U('1'), 'x']);
ok('and nothing is counted', (await view('getAgent', [bot.address]))[1] === U('10') && (await view('overview'))[3] === 3n);
await reverts('paused token: withdrawal refused', 'TransferFailed', owner, 'withdraw', [1n]);
await V(bot, 'requestPayment', [shop.address, U('3'), 'queued while paused']);
await reverts('paused token: approval refused', 'TransferFailed', owner, 'approve', [3n]);
ok('request stays waiting', (await view('getRequest', [3n])).status === 0 && (await view('overview'))[4] === 1n);
await T(owner, 'setPaused', [false]);
await V(owner, 'approve', [3n]);
ok('approval works after the pause', (await held(shop)) === U('10'));
await T(owner, 'setFrozen', [shop.address, true]);
await reverts('frozen payee refused', 'TransferFailed', bot, 'requestPayment', [shop.address, U('1'), 'x']);
await T(owner, 'setFrozen', [shop.address, false]);
await T(owner, 'setFrozen', [vault, true]);
await reverts('frozen vault cannot withdraw', 'TransferFailed', owner, 'withdraw', [1n]);
await T(owner, 'setFrozen', [vault, false]);

/* ---------------- balance, withdrawal, tokens sent by mistake */
await V(owner, 'setAgent', [bot2.address, 'Compute', U('500'), U('600'), U('500'), 0n]);
await reverts('cannot pay more than the vault holds', 'InsufficientBalance', bot2, 'requestPayment', [shop.address, U('400'), 'x']);
await V(owner, 'setAgent', [bot2.address, 'Compute', U('500'), U('600'), 0n, 0n]);
await V(bot2, 'requestPayment', [shop.address, U('400'), 'waits without funds']);
await reverts('approval needs funds', 'InsufficientBalance', owner, 'approve', [4n]);
await reverts('cannot overdraw', 'InsufficientBalance', owner, 'withdraw', [(await held(vault)) + 1n]);
await reverts('zero withdrawal refused', 'ZeroAmount', owner, 'withdraw', [0n]);
const stray = await deploy(H.QuietToken.abi, H.QuietToken.bytecode);
await send(stray, H.QuietToken.abi, owner, 'mint', [vault, 77n]);
await V(owner, 'rescueToken', [stray, 77n]);
ok('another token can be returned', (await read(stray, H.QuietToken.abi, 'balanceOf', [owner.address])) === 77n);
await reverts('rescue of a non-contract refused', 'BadAddress', owner, 'rescueToken', [stranger.address, 1n]);
const before = await held(owner), all = await held(vault);
await V(owner, 'setPaused', [true]);
await V(owner, 'withdraw', [all]);
ok('owner withdraws everything, even while the vault is paused', (await held(vault)) === 0n && (await held(owner)) === before + all);

/* ---------------- awkward tokens */
for (const [kind, works, expected] of [['QuietToken', true], ['FalseToken', false, 'TransferFailed'], ['OddToken', false]]) {
  const t = await deploy(H[kind].abi, H[kind].bytecode), v = await deploy(art.abi, art.bytecode, [t]);
  await send(t, H[kind].abi, owner, 'mint', [v, 1000n]);
  await send(v, art.abi, owner, 'setAgent', [bot.address, 'a', 100n, 100n, 100n, 0n]);
  await send(v, art.abi, owner, 'setPayee', [shop.address, 'p', true]);
  const got = await errorOf(send(v, art.abi, bot, 'requestPayment', [shop.address, 10n, 'x']));
  const counted = (await read(v, art.abi, 'getAgent', [bot.address]))[0].spentToday;
  if (works) ok(`${kind}: returning nothing is accepted`, got === null && counted === 10n && (await read(t, H[kind].abi, 'balanceOf', [shop.address])) === 10n);
  else ok(`${kind}: payment is undone completely`, got !== null && (!expected || got === expected) && counted === 0n && (await read(v, art.abi, 'overview'))[3] === 0n, got);
}
{
  const t = await deploy(H.Blind.abi, H.Blind.bytecode), v = await deploy(art.abi, art.bytecode, [t]);
  ok('a contract without balanceOf cannot be read as a vault balance', (await errorOf(read(v, art.abi, 'overview'))) !== null);
}
/* ---------------- re-entry through a token that calls the receiver */
{
  const t = await deploy(H.HookToken.abi, H.HookToken.bytecode), v = await deploy(art.abi, art.bytecode, [t]);
  const bad = await deploy(H.Attacker.abi, H.Attacker.bytecode);
  await send(t, H.HookToken.abi, owner, 'mint', [v, 1000n]);
  await send(v, art.abi, owner, 'setAgent', [bad, 'bad', 100n, 500n, 100n, 0n]);
  await send(v, art.abi, owner, 'setPayee', [bad, 'bad', true]);
  const call = enc({ abi: art.abi, functionName: 'requestPayment', args: [bad, 100n, 'x'] });
  await send(bad, H.Attacker.abi, stranger, 'set', [v, call]);
  await send(bad, H.Attacker.abi, stranger, 'go', [v, call]);
  ok('re-entry was attempted', (await read(bad, H.Attacker.abi, 'attempts')) === 1n);
  ok('re-entry blocked by the lock', revertName({ data: await read(bad, H.Attacker.abi, 'lastError') }, art.abi) === 'Reentrancy');
  ok('paid exactly once', (await read(t, H.HookToken.abi, 'balanceOf', [bad])) === 100n && (await read(v, art.abi, 'overview'))[3] === 1n);
  const boss = await deploy(H.Attacker.abi, H.Attacker.bytecode);
  const init = art.bytecode + t.slice(2).toLowerCase().padStart(64, '0');
  await send(boss, H.Attacker.abi, owner, 'make', [init]);
  const owned = await read(boss, H.Attacker.abi, 'vault');
  await send(t, H.HookToken.abi, owner, 'mint', [owned, 1000n]);
  const w = enc({ abi: art.abi, functionName: 'withdraw', args: [250n] });
  await send(boss, H.Attacker.abi, owner, 'set', [owned, w]);
  await send(boss, H.Attacker.abi, owner, 'go', [owned, w]);
  ok('withdraw cannot be looped', revertName({ data: await read(boss, H.Attacker.abi, 'lastError') }, art.abi) === 'Reentrancy' && (await read(t, H.HookToken.abi, 'balanceOf', [owned])) === 750n);
}

/* ---------------- random actions: the token vault must behave exactly like the ETH vault */
{
  let seed = 20261128;
  const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
  const t = await deploy(H.Dollar.abi, H.Dollar.bytecode);
  const A = { abi: ethArt.abi, at: await deploy(ethArt.abi, ethArt.bytecode) }, B = { abi: art.abi, at: await deploy(art.abi, art.bytecode, [t]) };
  const agents = [bot, bot2], payees = [shop, cloud, p3];
  const payeeStart = await Promise.all(payees.map(async p => [await pub.getBalance({ address: p.address }), await read(t, H.Dollar.abi, 'balanceOf', [p.address])]));
  const both = async (who, fn, args) => {
    const [a, b] = [await errorOf(send(A.at, A.abi, who, fn, args), A.abi), await errorOf(send(B.at, B.abi, who, fn, args), B.abi)];
    return { a, b };
  };
  const state = async v => JSON.stringify([
    (await read(v.at, v.abi, 'overview')).slice(1),
    await Promise.all(agents.map(async g => { const [d, left] = await read(v.at, v.abi, 'getAgent', [g.address]); return [d.active, d.epoch, d.perPayment, d.dailyLimit, d.spentToday, left]; })),
    (await read(v.at, v.abi, 'getPending'))[0]], (k, x) => typeof x === 'bigint' ? x.toString() : x);
  let steps = 0, differences = 0, paid = 0, refused = new Set();
  for (; steps < 420; steps++) {
    const pick = rnd(100), g = agents[rnd(2)], p = payees[rnd(3)];
    let res = null, what = '';
    if (pick < 40) { what = 'requestPayment'; res = await both(g, what, [p.address, BigInt(rnd(70)), 'r']); }
    else if (pick < 55) { const n = (await read(A.at, A.abi, 'overview'))[3]; const [ids] = await read(A.at, A.abi, 'getPending'); what = pick < 49 ? 'approve' : 'reject';
      res = await both(owner, what, [ids.length && rnd(8) ? ids[rnd(ids.length)] : BigInt(rnd(Number(n) + 2))]); }
    else if (pick < 65) { const per = BigInt(rnd(60)); what = 'setAgent'; res = await both(owner, what, [g.address, 'g', per, per + BigInt(rnd(120) - 5 < 0 ? 0 : rnd(120)), BigInt(rnd(50)), 0n]); }
    else if (pick < 71) { what = 'setPayee'; res = await both(owner, what, [p.address, 'p', rnd(4) > 0]); }
    else if (pick < 74) { what = 'revokeAgent'; res = await both(owner, what, [g.address]); }
    else if (pick < 79) { what = 'setPaused'; res = await both(owner, what, [rnd(4) === 0]); }
    else if (pick < 86) { const n = BigInt(1 + rnd(200)); what = 'deposit';
      await mined(await wallet(owner).sendTransaction({ to: A.at, value: n })); await send(t, H.Dollar.abi, owner, 'mint', [B.at, n]); }
    else if (pick < 92) { what = 'withdraw'; res = await both(owner, what, [BigInt(rnd(150))]); }
    else { what = 'warp'; await warp(rnd(3) === 0 ? 86400 : 3600); }
    if (res) { if (res.a !== res.b) { differences++; console.log('     differs at step', steps, what, res); } if (res.a) refused.add(res.a); else if (what === 'requestPayment' || what === 'approve') paid++; }
    const [sa, sb] = [await state(A), await state(B)];
    if (sa !== sb) { differences++; console.log('     state differs at step', steps, what, sa, sb); break; }
    if (differences > 5) break;
  }
  const same = await Promise.all(payees.map(async (p, i) => (await pub.getBalance({ address: p.address })) - payeeStart[i][0] === (await read(t, H.Dollar.abi, 'balanceOf', [p.address])) - payeeStart[i][1]));
  ok(`${steps} random actions behave exactly like the ETH vault`, steps === 420 && differences === 0, `differences ${differences}`);
  ok('every payee received the same from both', same.every(Boolean));
  ok(`the run covered payments and refusals (${paid} accepted, ${refused.size} kinds of refusal)`, paid > 25 && refused.size >= 7, [...refused].join());
}

console.log(`\n${pass} passed, ${fail} failed`);
await server.close();
process.exit(fail ? 1 : 0);
