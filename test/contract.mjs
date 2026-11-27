// behaviour tests for LoomgateVault on a throwaway local chain
import ganache from 'ganache';
import fs from 'fs';
import { createPublicClient, createWalletClient, http, parseEther as E, defineChain, getAddress, parseEventLogs } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { revertName } from './revert.mjs';
const art = JSON.parse(fs.readFileSync(new URL('../contracts/artifact.json', import.meta.url)));
const keys = Array.from({ length: 7 }, (_, i) => '0x' + String(i + 1).padStart(64, '0'));
const server = ganache.server({ chain: { chainId: 31337, hardfork: 'shanghai' }, logging: { quiet: true }, wallet: { accounts: keys.map(secretKey => ({ secretKey, balance: '0x' + (100n * 10n ** 18n).toString(16) })) } });
await server.listen(0);
const url = `http://127.0.0.1:${server.address().port}`;
const chain = defineChain({ id: 31337, name: 'local', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: [url] } } });
const pub = createPublicClient({ chain, transport: http(url), pollingInterval: 30 });
const acc = keys.map(k => privateKeyToAccount(k));
const [owner, bot, bot2, shop, cloud, stranger, other] = acc;
const wallet = a => createWalletClient({ account: a, chain, transport: http(url) });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${name} ${cond ? '' : extra}`); };
const deploy = await wallet(owner).deployContract({ abi: art.abi, bytecode: art.bytecode, value: E('1') });
const vault = (await pub.waitForTransactionReceipt({ hash: deploy })).contractAddress;
const read = (fn, args = []) => pub.readContract({ address: vault, abi: art.abi, functionName: fn, args });
const send = async (who, fn, args = [], value) => {
  const { request } = await pub.simulateContract({ address: vault, abi: art.abi, functionName: fn, args, account: who, value });
  const hash = await wallet(who).writeContract(request);
  const r = await pub.waitForTransactionReceipt({ hash });
  if (r.status !== 'success') throw new Error('reverted');
  return r;
};
const reverts = async (name, err, who, fn, args) => {
  try { await send(who, fn, args); ok(name, false, 'did not revert'); }
  catch (e) { const got = revertName(e, art.abi); ok(name, got === err, `wanted ${err} got ${got || e.shortMessage || e.message}`); }
};
const bal = a => pub.getBalance({ address: a.address || a });
const pay = (who, to, amount, memo = 'm') => send(who, 'requestPayment', [to.address, E(amount), memo]);
const warp = async s => { await server.provider.request({ method: 'evm_increaseTime', params: [s] }); await server.provider.request({ method: 'evm_mine', params: [] }); };

let o = await read('overview');
ok('owner is deployer', o[0] === owner.address); ok('funded at deploy', o[2] === E('1'));
ok('runtime code matches artifact apart from owner', await (async () => {
  const code = (await pub.getCode({ address: vault })).slice(2).split(''), want = art.deployedBytecode.slice(2).split('');
  for (const { start, length } of art.immutables) for (let i = start * 2; i < (start + length) * 2; i++) code[i] = want[i] = '0';
  return code.join('') === want.join('');
})());
await reverts('stranger cannot set agent', 'NotOwner', stranger, 'setAgent', [stranger.address, 'x', E('1'), E('1'), 0n, 0n]);
await reverts('stranger cannot set payee', 'NotOwner', stranger, 'setPayee', [stranger.address, 'x', true]);
await reverts('stranger cannot withdraw', 'NotOwner', stranger, 'withdraw', [1n]);
await reverts('stranger cannot pause', 'NotOwner', stranger, 'setPaused', [true]);
await reverts('unknown agent cannot pay', 'AgentInactive', stranger, 'requestPayment', [shop.address, E('0.01'), 'x']);
await reverts('owner key cannot be an agent', 'BadAddress', owner, 'setAgent', [owner.address, 'x', E('1'), E('1'), 0n, 0n]);
await reverts('daily below per-payment refused', 'BadLimits', owner, 'setAgent', [bot.address, 'x', E('2'), E('1'), 0n, 0n]);
await reverts('zero per-payment refused', 'BadLimits', owner, 'setAgent', [bot.address, 'x', 0n, E('1'), 0n, 0n]);
await reverts('long agent name refused', 'TextTooLong', owner, 'setAgent', [bot.address, 'x'.repeat(41), 1n, 1n, 0n, 0n]);
await reverts('past expiry refused', 'BadLimits', owner, 'setAgent', [bot.address, 'x', 1n, 1n, 0n, 5n]);

await send(owner, 'setAgent', [bot.address, 'Research agent', E('0.05'), E('0.1'), E('0.02'), 0n]);
await send(owner, 'setPayee', [shop.address, 'Data API', true]);
await reverts('unapproved payee blocked', 'PayeeNotAllowed', bot, 'requestPayment', [cloud.address, E('0.01'), 'x']);
await reverts('over per-payment blocked', 'OverPaymentLimit', bot, 'requestPayment', [shop.address, E('0.0500001'), 'x']);
await reverts('zero amount blocked', 'ZeroAmount', bot, 'requestPayment', [shop.address, 0n, 'x']);
await reverts('long memo blocked', 'TextTooLong', bot, 'requestPayment', [shop.address, 1n, 'x'.repeat(141)]);

let before = await bal(shop);
let r = await pay(bot, shop, '0.01', 'dataset');
ok('small payment pays at once', (await bal(shop)) - before === E('0.01'));
ok('PaymentMade event', parseEventLogs({ abi: art.abi, logs: r.logs }).some(l => l.eventName === 'PaymentMade' && l.args.memo === 'dataset'));
ok('stored as Paid', (await read('getRequest', [0n])).status === 1);
before = await bal(shop);
r = await pay(bot, shop, '0.02', 'exactly at threshold');
ok('amount equal to threshold pays at once', (await bal(shop)) - before === E('0.02'));
before = await bal(shop);
r = await pay(bot, shop, '0.04', 'big');
ok('above threshold waits, nothing moves', (await bal(shop)) === before);
ok('PaymentRequested event', parseEventLogs({ abi: art.abi, logs: r.logs }).some(l => l.eventName === 'PaymentRequested' && l.args.id === 2n));
ok('one waiting', (await read('overview'))[4] === 1n);
ok('remaining today counts paid only', (await read('getAgent', [bot.address]))[1] === E('0.07'));
await reverts('agent cannot approve itself', 'NotOwner', bot, 'approve', [2n]);
await send(owner, 'approve', [2n]);
ok('approval pays', (await bal(shop)) - before === E('0.04'));
ok('queue empty after approval', (await read('overview'))[4] === 0n);
await reverts('cannot approve twice', 'NotPending', owner, 'approve', [2n]);
await reverts('cannot approve a paid one', 'NotPending', owner, 'approve', [0n]);
await reverts('cannot approve unknown id', 'NotPending', owner, 'approve', [99n]);
await reverts('daily limit enforced', 'OverDailyLimit', bot, 'requestPayment', [shop.address, E('0.04'), 'x']);
await pay(bot, shop, '0.02');
await pay(bot, shop, '0.01');
ok('daily budget used exactly', (await read('getAgent', [bot.address]))[1] === 0n);
await reverts('nothing over the daily cap', 'OverDailyLimit', bot, 'requestPayment', [shop.address, 1n, 'x']);
await warp(86400);
ok('budget returns next UTC day', (await read('getAgent', [bot.address]))[1] === E('0.1'));
await pay(bot, shop, '0.02');
ok('pays again next day', (await read('getAgent', [bot.address]))[1] === E('0.08'));

// approval re-checks the rules in force at that moment
await pay(bot, shop, '0.045', 'A'); const idA = (await read('overview'))[3] - 1n;
await pay(bot, shop, '0.045', 'B'); const idB = idA + 1n;
await send(owner, 'approve', [idA]);
await reverts('approval respects daily limit', 'OverDailyLimit', owner, 'approve', [idB]);
await send(owner, 'reject', [idB]);
ok('rejected status', (await read('getRequest', [idB])).status === 2);
await reverts('cannot approve rejected', 'NotPending', owner, 'approve', [idB]);
await warp(86400);
await pay(bot, shop, '0.045', 'C'); const idC = (await read('overview'))[3] - 1n;
await send(owner, 'setPayee', [shop.address, 'Data API', false]);
await reverts('approval respects blocked payee', 'PayeeNotAllowed', owner, 'approve', [idC]);
await send(owner, 'setPayee', [shop.address, 'Data API', true]);
await send(owner, 'setPaused', [true]);
await reverts('pause blocks approval', 'VaultPaused', owner, 'approve', [idC]);
await reverts('pause blocks agent', 'VaultPaused', bot, 'requestPayment', [shop.address, 1n, 'x']);
await send(owner, 'setPaused', [false]);
await send(owner, 'setAgent', [bot.address, 'Research agent', E('0.03'), E('0.1'), E('0.02'), 0n]);
await reverts('approval respects lowered per-payment cap', 'OverPaymentLimit', owner, 'approve', [idC]);
await send(owner, 'setAgent', [bot.address, 'Research agent', E('0.05'), E('0.1'), E('0.02'), 0n]);
await send(owner, 'revokeAgent', [bot.address]);
await reverts('revoked agent cannot pay', 'AgentInactive', bot, 'requestPayment', [shop.address, 1n, 'x']);
await reverts('revoked request cannot be approved', 'AgentInactive', owner, 'approve', [idC]);
await reverts('cannot revoke twice', 'AgentInactive', owner, 'revokeAgent', [bot.address]);
await send(owner, 'setAgent', [bot.address, 'Research agent', E('0.05'), E('0.1'), E('0.02'), 0n]);
await reverts('old request stays dead after re-adding', 'AgentInactive', owner, 'approve', [idC]);
await send(owner, 'reject', [idC]);

// expiry
const now = (await pub.getBlock()).timestamp;
await send(owner, 'setAgent', [bot2.address, 'Compute agent', E('1'), E('5'), E('1'), now + 3600n]);
await send(owner, 'setPayee', [cloud.address, 'Compute', true]);
await pay(bot2, cloud, '0.1');
await warp(3700);
await reverts('expired agent blocked', 'AgentExpired', bot2, 'requestPayment', [cloud.address, 1n, 'x']);

// balance
await send(owner, 'setAgent', [bot2.address, 'Compute agent', E('50'), E('60'), E('50'), 0n]);
await reverts('cannot pay more than the vault holds', 'InsufficientBalance', bot2, 'requestPayment', [cloud.address, E('10'), 'x']);
await send(owner, 'setAgent', [bot2.address, 'Compute agent', E('50'), E('60'), 0n, 0n]);
await pay(bot2, cloud, '10', 'waits without funds'); const idD = (await read('overview'))[3] - 1n;
await reverts('approval needs funds', 'InsufficientBalance', owner, 'approve', [idD]);
await wallet(owner).sendTransaction({ to: vault, value: E('11') }).then(h => pub.waitForTransactionReceipt({ hash: h }));
await send(owner, 'approve', [idD]); ok('approve after deposit', (await read('getRequest', [idD])).status === 1);

// queue cap and swap-remove bookkeeping
for (let i = 0; i < 10; i++) await pay(bot2, cloud, '0.001', 'q' + i);
await reverts('queue capped per agent', 'TooManyWaiting', bot2, 'requestPayment', [cloud.address, E('0.001'), 'x']);
let [ids, data] = await read('getPending');
ok('ten waiting listed', ids.length === 10 && data.every(d => d.status === 0));
await send(owner, 'reject', [ids[0]]); await send(owner, 'reject', [ids[9]]); await send(owner, 'approve', [ids[4]]);
[ids, data] = await read('getPending');
ok('seven left after mixed removals', ids.length === 7 && new Set(ids.map(String)).size === 7 && data.every(d => d.status === 0), ids.join());
for (const id of [...ids]) await send(owner, 'reject', [id]);
ok('queue drains to zero', (await read('overview'))[4] === 0n);
await pay(bot2, cloud, '0.001', 'again');
ok('cap frees up again', (await read('overview'))[4] === 1n);

// views
const [list, agents, left] = await read('getAgents');
ok('two agents listed once each', list.length === 2 && agents[0].name === 'Research agent' && left.length === 2);
const [pl, payees] = await read('getPayees');
ok('two payees listed once each', pl.length === 2 && payees.every(p => p.allowed));
const total = (await read('overview'))[3];
ok('paging', (await read('getRequests', [total - 3n, 10n])).length === 3 && (await read('getRequests', [total, 10n])).length === 0);

// owner withdraws
const held = (await read('overview'))[2], was = await bal(owner);
const w = await send(owner, 'withdraw', [held]);
ok('owner withdraws everything', (await read('overview'))[2] === 0n && (await bal(owner)) === was + held - w.gasUsed * w.effectiveGasPrice);
await reverts('cannot overdraw', 'InsufficientBalance', owner, 'withdraw', [1n]);

console.log(`\n${pass} passed, ${fail} failed`);
await server.close();
process.exit(fail ? 1 : 0);
