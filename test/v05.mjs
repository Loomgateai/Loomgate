// per-payee daily caps and two-person approval (vault contracts v0.5), on a throwaway local chain
import ganache from 'ganache';
import fs from 'fs';
import solc from 'solc';
import { createPublicClient, createWalletClient, http, parseEther as E, defineChain } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { revertName } from './revert.mjs';
const art = JSON.parse(fs.readFileSync(new URL('../contracts/artifact.json', import.meta.url)));
const tokenArt = JSON.parse(fs.readFileSync(new URL('../contracts/artifact-token.json', import.meta.url)));
const keys = Array.from({ length: 8 }, (_, i) => '0x' + String(i + 11).padStart(64, '0'));
const server = ganache.server({ chain: { chainId: 31337, hardfork: 'shanghai' }, logging: { quiet: true }, wallet: { accounts: keys.map(secretKey => ({ secretKey, balance: '0x' + (100n * 10n ** 18n).toString(16) })) } });
await server.listen(0);
const url = `http://127.0.0.1:${server.address().port}`;
const chain = defineChain({ id: 31337, name: 'local', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: [url] } } });
const pub = createPublicClient({ chain, transport: http(url), pollingInterval: 30 });
const [owner, bot, co, co2, shop, shop2, stranger, bot2] = keys.map(k => privateKeyToAccount(k));
const wallet = a => createWalletClient({ account: a, chain, transport: http(url) });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${name} ${cond ? '' : extra}`); };
const ZERO = '0x0000000000000000000000000000000000000000';
const warp = async s => { await server.provider.request({ method: 'evm_increaseTime', params: [s] }); await server.provider.request({ method: 'evm_mine', params: [] }); };

function vaultOf(address, abi) {
  const read = (fn, args = []) => pub.readContract({ address, abi, functionName: fn, args });
  const send = async (who, fn, args = [], value) => {
    const { request, result } = await pub.simulateContract({ address, abi, functionName: fn, args, account: who, value });
    const r = await pub.waitForTransactionReceipt({ hash: await wallet(who).writeContract(request) });
    if (r.status !== 'success') throw new Error('reverted');
    return result;
  };
  const reverts = async (name, err, who, fn, args) => {
    try { await send(who, fn, args); ok(name, false, 'did not revert'); }
    catch (e) { const got = revertName(e, abi); ok(name, got === err, `wanted ${err} got ${got || e.shortMessage || e.message}`); }
  };
  return { read, send, reverts };
}

/* ------------------------------------------------------------------ ETH vault */
const hash = await wallet(owner).deployContract({ abi: art.abi, bytecode: art.bytecode, value: E('10') });
const V = (await pub.waitForTransactionReceipt({ hash })).contractAddress;
const { read, send, reverts } = vaultOf(V, art.abi);
const bal = a => pub.getBalance({ address: a.address || a });
const pay = (to, amount, who = bot) => send(who, 'requestPayment', [to.address, E(amount), 'm']);
const pending = async () => (await read('getPending'))[0].map(Number);
ok('version is 3', (await read('VERSION')) === 3n);
await send(owner, 'setAgent', [bot.address, 'Buyer', E('1'), E('5'), E('0.5'), 0n]);
await send(owner, 'setPayee', [shop.address, 'Shop', true]);
await send(owner, 'setPayee', [shop2.address, 'Shop 2', true]);

// --- per-payee caps
await reverts('stranger cannot set a payee cap', 'NotOwner', stranger, 'setPayeeLimit', [shop.address, E('1')]);
await reverts('no cap for an unknown payee', 'PayeeNotAllowed', owner, 'setPayeeLimit', [stranger.address, E('1')]);
await send(owner, 'setPayeeLimit', [shop.address, E('0.05')]);
let lim = await read('getPayeeLimits');
ok('cap is listed', lim[1][0] === E('0.05') && lim[2][0] === E('0.05') && lim[1][1] === 0n, JSON.stringify(lim, (k, v) => typeof v === 'bigint' ? v.toString() : v));
let b0 = await bal(shop); await pay(shop, '0.03');
ok('payment inside the cap is paid', (await bal(shop)) - b0 === E('0.03'));
await reverts('payment over the payee cap is refused', 'OverPayeeLimit', bot, 'requestPayment', [shop.address, E('0.03'), 'm']);
b0 = await bal(shop2); await pay(shop2, '0.03');
ok('another payee is not affected', (await bal(shop2)) - b0 === E('0.03'));
lim = await read('getPayeeLimits');
ok('left today goes down', lim[2][0] === E('0.02'));
await send(owner, 'setAgent', [bot2.address, 'Second', E('1'), E('5'), E('0.5'), 0n]);
await reverts('the cap counts every agent', 'OverPayeeLimit', bot2, 'requestPayment', [shop.address, E('0.03'), 'm']);
await warp(86400);
b0 = await bal(shop); await pay(shop, '0.04');
ok('the cap resets the next UTC day', (await bal(shop)) - b0 === E('0.04'));
await send(owner, 'setPayeeLimit', [shop.address, 0n]);
b0 = await bal(shop); await pay(shop, '0.2');
ok('removing the cap lifts it', (await bal(shop)) - b0 === E('0.2'));
await send(owner, 'setPayeeLimit', [shop.address, E('0.1')]);
await reverts('a waiting request cannot be queued past the cap', 'OverPayeeLimit', bot, 'requestPayment', [shop.address, E('0.6'), 'm']);
await send(owner, 'setPayeeLimit', [shop.address, E('1')]);
await pay(shop, '0.6');                                   // above the agent's 0.5 threshold: waits
await send(owner, 'setPayeeLimit', [shop.address, E('0.1')]);   // the owner lowers the cap while it waits
const capped = (await pending()).at(-1);
await reverts('approval cannot pass the payee cap', 'OverPayeeLimit', owner, 'approve', [BigInt(capped)]);
await send(owner, 'reject', [BigInt(capped)]);
await send(owner, 'setPayeeLimit', [shop.address, 0n]);

// --- two-person approval
await reverts('stranger cannot set a co-approver', 'NotOwner', stranger, 'setCoApprover', [co.address, E('0.1')]);
await reverts('the owner cannot be the co-approver', 'BadAddress', owner, 'setCoApprover', [owner.address, E('0.1')]);
await reverts('an agent cannot be the co-approver', 'BadAddress', owner, 'setCoApprover', [bot.address, E('0.1')]);
await send(owner, 'setCoApprover', [co.address, E('0.1')]);
ok('co-approver is stored', (await read('coApprover')) === co.address && (await read('coApproveAbove')) === E('0.1'));
await reverts('the co-approver can never become an agent', 'BadAddress', owner, 'setAgent', [co.address, 'x', E('1'), E('1'), 0n, 0n]);
b0 = await bal(shop); await pay(shop, '0.05');
ok('below the two-person threshold small payments still go through', (await bal(shop)) - b0 === E('0.05'));
b0 = await bal(shop); await pay(shop, '0.2');
ok('above it, a payment waits even under the agent threshold', (await bal(shop)) === b0 && (await pending()).length === 1);
const two = (await pending())[0];
let ap = await read('getApproval', [BigInt(two)]);
ok('it needs two signatures', ap[0] === true && ap[1] === false && ap[2] === false);
await reverts('a stranger cannot sign', 'NotOwner', stranger, 'approve', [BigInt(two)]);
await reverts('a stranger cannot reject', 'NotOwner', stranger, 'reject', [BigInt(two)]);
await send(owner, 'approve', [BigInt(two)]);
ap = await read('getApproval', [BigInt(two)]);
ok('one signature pays nothing', (await bal(shop)) === b0 && ap[1] === true && (await pending()).includes(two));
await send(owner, 'approve', [BigInt(two)]);
ok('the same person signing twice pays nothing', (await bal(shop)) === b0 && (await pending()).includes(two));
await send(co, 'approve', [BigInt(two)]);
ok('the second signature pays, once', (await bal(shop)) - b0 === E('0.2') && !(await pending()).includes(two));
await reverts('a paid request cannot be signed again', 'NotPending', co, 'approve', [BigInt(two)]);

b0 = await bal(shop); await pay(shop, '0.3'); const rev = (await pending()).at(-1);
await send(co, 'approve', [BigInt(rev)]); await send(owner, 'approve', [BigInt(rev)]);
ok('either order works', (await bal(shop)) - b0 === E('0.3'));

b0 = await bal(shop); await pay(shop, '0.25'); const swap = (await pending()).at(-1);
await send(owner, 'approve', [BigInt(swap)]);
await send(owner, 'setCoApprover', [co2.address, E('0.1')]);
ap = await read('getApproval', [BigInt(swap)]);
ok('changing the co-approver voids signatures given', ap[0] === true && ap[1] === false);
await reverts('the old co-approver can no longer sign', 'NotOwner', co, 'approve', [BigInt(swap)]);
await send(co2, 'approve', [BigInt(swap)]);
ok('the new co-approver alone is not enough', (await bal(shop)) === b0);
await send(owner, 'approve', [BigInt(swap)]);
ok('owner and new co-approver pay it', (await bal(shop)) - b0 === E('0.25'));

await send(owner, 'setAgent', [bot.address, 'Buyer', E('1'), E('5'), E('0.01'), 0n]);   // now 0.05 waits for the owner only
await pay(shop, '0.05'); const low = (await pending()).at(-1);
ap = await read('getApproval', [BigInt(low)]);
ok('below the two-person threshold one signature is needed', ap[0] === false);
await reverts('below the threshold the co-approver cannot approve alone', 'NotApprover', co2, 'approve', [BigInt(low)]);
b0 = await bal(shop); await send(owner, 'approve', [BigInt(low)]);
ok('the owner approves it alone', (await bal(shop)) - b0 === E('0.05'));

await pay(shop, '0.4'); const rj = (await pending()).at(-1);
await send(co2, 'reject', [BigInt(rj)]);
ok('the co-approver can reject', !(await pending()).includes(rj) && (await read('getRequest', [BigInt(rj)])).status === 2);

await pay(shop, '0.4'); const dead = (await pending()).at(-1);
await send(owner, 'approve', [BigInt(dead)]);
await send(owner, 'revokeAgent', [bot.address]);
await reverts('a revoked agent stays unpaid after both sign', 'AgentInactive', co2, 'approve', [BigInt(dead)]);
await send(owner, 'reject', [BigInt(dead)]);
await send(owner, 'setAgent', [bot.address, 'Buyer', E('1'), E('5'), E('0.01'), 0n]);

await pay(shop, '0.4'); const pz = (await pending()).at(-1);
await send(owner, 'approve', [BigInt(pz)]); await send(owner, 'setPaused', [true]);
await reverts('pause stops the second signature from paying', 'VaultPaused', co2, 'approve', [BigInt(pz)]);
await send(owner, 'setPaused', [false]);
await send(owner, 'setCoApprover', [ZERO, 0n]);
b0 = await bal(shop); await send(owner, 'approve', [BigInt(pz)]);
ok('turned off, the owner approves alone again', (await bal(shop)) - b0 === E('0.4'));
await reverts('with no co-approver, nobody else can approve', 'NotOwner', co2, 'approve', [BigInt(0)]);

/* ------------------------------------------------------------------ token vault */
const src = `// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
contract T { mapping(address => uint256) public balanceOf;
  function decimals() external pure returns (uint8) { return 6; }
  function mint(address a, uint256 n) external { balanceOf[a] += n; }
  function transfer(address to, uint256 n) external returns (bool) { balanceOf[msg.sender] -= n; balanceOf[to] += n; return true; } }`;
const t = JSON.parse(solc.compile(JSON.stringify({ language: 'Solidity', sources: { 't.sol': { content: src } }, settings: { evmVersion: 'paris', outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } } }))).contracts['t.sol'].T;
const tokAddr = (await pub.waitForTransactionReceipt({ hash: await wallet(owner).deployContract({ abi: t.abi, bytecode: '0x' + t.evm.bytecode.object }) })).contractAddress;
const TV = (await pub.waitForTransactionReceipt({ hash: await wallet(owner).deployContract({ abi: tokenArt.abi, bytecode: tokenArt.bytecode, args: [tokAddr] }) })).contractAddress;
const tv = vaultOf(TV, tokenArt.abi), U = n => BigInt(Math.round(n * 1e6));
const held = a => pub.readContract({ address: tokAddr, abi: t.abi, functionName: 'balanceOf', args: [a.address || a] });
await wallet(owner).writeContract({ address: tokAddr, abi: t.abi, functionName: 'mint', args: [TV, U(1000)] });
await tv.send(owner, 'setAgent', [bot.address, 'Buyer', U(100), U(500), U(50), 0n]);
await tv.send(owner, 'setPayee', [shop.address, 'Shop', true]);
await tv.send(owner, 'setPayeeLimit', [shop.address, U(30)]);
await tv.send(bot, 'requestPayment', [shop.address, U(20), 'm']);
await tv.reverts('token vault: payee cap holds', 'OverPayeeLimit', bot, 'requestPayment', [shop.address, U(20), 'm']);
await tv.send(owner, 'setPayeeLimit', [shop.address, 0n]);
await tv.reverts('token vault: the token cannot be the co-approver', 'BadAddress', owner, 'setCoApprover', [tokAddr, U(10)]);
await tv.send(owner, 'setCoApprover', [co.address, U(10)]);
await tv.send(bot, 'requestPayment', [shop.address, U(40), 'm']);
const tid = (await tv.read('getPending'))[0].at(-1);
const h0 = await held(shop);
await tv.send(owner, 'approve', [tid]);
ok('token vault: one signature pays nothing', (await held(shop)) === h0);
await tv.send(co, 'approve', [tid]);
ok('token vault: two signatures pay once', (await held(shop)) - h0 === U(40));

await server.close();
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
