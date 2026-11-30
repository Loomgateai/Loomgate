// drives the bundled connector with the official MCP client, against throwaway local chains
import ganache from 'ganache';
import solc from 'solc';
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import { EventEmitter } from 'events';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { createPublicClient, createWalletClient, http as H, parseEther as E, parseUnits, defineChain } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
const art = JSON.parse(fs.readFileSync(new URL('../contracts/artifact.json', import.meta.url)));
EventEmitter.defaultMaxListeners = 30;   // the local test chain's own HTTP server adds one listener per connection
const built = name => fileURLToPath(new URL(`../web/static/agent/${name}`, import.meta.url));
const SERVER = built('loomgate-mcp.mjs'), KEYGEN = built('keygen.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lg-'));
execFileSync('node', [KEYGEN, path.join(tmp, 'agent.key')]);
const agentKey = fs.readFileSync(path.join(tmp, 'agent.key'), 'utf8').trim(), bot = privateKeyToAccount(agentKey);
const ownerKey = '0x' + '1'.padStart(64, '0'), owner = privateKeyToAccount(ownerKey), shop = privateKeyToAccount('0x' + '4'.padStart(64, '0'));
let pass = 0, fail = 0; const seen = [];
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${name} ${cond ? '' : extra}`); };
async function chainWith(chainId) {
  const server = ganache.server({ chain: { chainId, hardfork: 'shanghai' }, logging: { quiet: true }, wallet: { accounts: [{ secretKey: ownerKey, balance: '0x' + (100n * 10n ** 18n).toString(16) }] } });
  await server.listen(0);
  const url = `http://127.0.0.1:${server.address().port}`;
  const chain = defineChain({ id: chainId, name: 'local', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: [url] } } });
  const pub = createPublicClient({ chain, transport: H(url), pollingInterval: 30 }), wal = createWalletClient({ account: owner, chain, transport: H(url) });
  const done = hash => pub.waitForTransactionReceipt({ hash });
  const vault = (await done(await wal.deployContract({ abi: art.abi, bytecode: art.bytecode, value: E('1') }))).contractAddress;
  const send = async (fn, args) => done(await wal.writeContract({ address: vault, abi: art.abi, functionName: fn, args }));
  return { server, url, pub, wal, vault, send, done };
}
async function connect(env) {
  const transport = new StdioClientTransport({ command: 'node', args: [SERVER], env: { PATH: process.env.PATH, ...env }, stderr: 'pipe' });
  let err = ''; const client = new Client({ name: 'test', version: '1' });
  await client.connect(transport); transport.stderr?.on('data', d => { err += d; seen.push(String(d)); });
  const call = async (name, args = {}) => { const r = await client.callTool({ name, arguments: args }); const text = r.content.map(c => c.text).join(''); seen.push(text); let json = null; try { json = JSON.parse(text); } catch {} return { isError: !!r.isError, text, json }; };
  return { client, call, close: () => client.close() };
}

const A = await chainWith(4663);
const keyFile = path.join(tmp, 'agent.key');
const base = { LOOMGATE_NETWORK: 'mainnet', LOOMGATE_VAULT: A.vault, LOOMGATE_KEY_FILE: keyFile, LOOMGATE_RPC: A.url };
const c = await connect(base);
const tools = (await c.client.listTools()).tools;
ok('three tools', tools.map(t => t.name).sort().join() === 'loomgate_check_request,loomgate_get_rules,loomgate_request_payment');
ok('read-only hints', tools.filter(t => t.annotations?.readOnlyHint).length === 2);
ok('no tool changes rules', !tools.some(t => /set|revoke|approve|withdraw|pause/i.test(t.name)));
let r = await c.call('loomgate_get_rules');
ok('unknown agent is reported', r.json?.agent_status === 'not_added_to_vault' && r.json.can_request_payments === false, r.text);
ok('agent address matches key file', r.json?.agent_address === bot.address);
r = await c.call('loomgate_request_payment', { payee: shop.address, amount_eth: '0.001' });
ok('unlisted agent cannot pay', r.isError && /Not an approved payee/.test(r.text), r.text);

await A.send('setAgent', [bot.address, 'Research agent', E('0.05'), E('0.1'), E('0.02'), 0n]);
await A.send('setPayee', [shop.address, 'Data API', true]);
r = await c.call('loomgate_request_payment', { payee: 'Data API', amount_eth: '0.001' });
ok('no fee money is explained', r.isError && /does not have enough ETH for the network fee/.test(r.text), r.text);
await A.done(await A.wal.sendTransaction({ to: bot.address, value: E('0.5') }));
r = await c.call('loomgate_get_rules');
ok('rules read', r.json?.agent_status === 'active' && r.json.largest_single_payment === '0.05 ETH' && r.json.left_today === '0.1 ETH' && r.json.owner_approval_needed_above === '0.02 ETH' && r.json.approved_payees[0].name === 'Data API', r.text);

const before = await A.pub.getBalance({ address: shop.address });
r = await c.call('loomgate_request_payment', { payee: 'data api', amount_eth: '0.001', memo: 'dataset test' });
ok('small payment by name is paid', !r.isError && r.json?.result === 'paid' && r.json.request_id === 0 && /^0x[0-9a-f]{64}$/.test(r.json.transaction) && r.json.explorer.startsWith('https://robinhoodchain.blockscout.com/tx/'), r.text);
ok('payee received the money', await A.pub.getBalance({ address: shop.address }) - before === E('0.001'));
r = await c.call('loomgate_check_request', { id: 0 });
ok('check paid', r.json?.status === 'paid' && r.json.memo === 'dataset test', r.text);
r = await c.call('loomgate_request_payment', { payee: shop.address.toLowerCase(), amount_eth: '0.03' });
ok('large payment waits', !r.isError && r.json?.result === 'waiting_for_owner' && r.json.request_id === 1, r.text);
ok('waiting moved no funds', await A.pub.getBalance({ address: shop.address }) - before === E('0.001'));
r = await c.call('loomgate_get_rules'); ok('waiting counted', r.json?.my_requests_waiting === 1, r.text);
await A.send('approve', [1n]);
r = await c.call('loomgate_check_request', { id: 1 }); ok('approval seen', r.json?.status === 'paid', r.text);
for (const [name, args, want] of [
  ['over single limit', { payee: 'Data API', amount_eth: '0.06' }, /single payment/],
  ['unapproved address', { payee: owner.address, amount_eth: '0.001' }, /Not an approved payee/],
  ['unknown name', { payee: 'Nobody', amount_eth: '0.001' }, /Approved payees: Data API/],
  ['zero', { payee: 'Data API', amount_eth: '0' }, /above zero/],
  ['exponent', { payee: 'Data API', amount_eth: '1e-3' }, /plain decimal/],
  ['negative', { payee: 'Data API', amount_eth: '-1' }, /plain decimal/],
  ['huge', { payee: 'Data API', amount_eth: '999999999999' }, /single payment|limit/i],
  ['long memo bytes', { payee: 'Data API', amount_eth: '0.001', memo: 'é'.repeat(100) }, /too long/i],
  ['no amount', { payee: 'Data API' }, /give the amount as amount_eth/],
  ['dollar field on an ETH vault', { payee: 'Data API', amount_usdg: '1' }, /This vault pays in ETH/],
  ['both amount fields', { payee: 'Data API', amount_eth: '0.001', amount_usdg: '1' }, /This vault pays in ETH/]]) {
  r = await c.call('loomgate_request_payment', args); ok(`refused: ${name}`, r.isError && want.test(r.text), r.text);
}
await A.send('setAgent', [bot.address, 'Research agent', E('0.05'), E('0.05'), E('0.02'), 0n]);
r = await c.call('loomgate_request_payment', { payee: 'Data API', amount_eth: '0.02' });
ok('refused: daily limit', r.isError && /limit for today/.test(r.text), r.text);
await A.send('setAgent', [bot.address, 'Research agent', E('0.05'), E('0.5'), E('0.02'), 0n]);

// two calls at once are handled one after the other
const [p1, p2] = await Promise.all([c.call('loomgate_request_payment', { payee: 'Data API', amount_eth: '0.002' }), c.call('loomgate_request_payment', { payee: 'Data API', amount_eth: '0.003' })]);
ok('parallel calls both succeed with different ids', p1.json?.result === 'paid' && p2.json?.result === 'paid' && p1.json.request_id !== p2.json.request_id, p1.text + p2.text);

await A.send('setPayee', [owner.address, 'Data API', true]);
r = await c.call('loomgate_request_payment', { payee: 'Data API', amount_eth: '0.001' });
ok('ambiguous name refused', r.isError && /Several approved payees/.test(r.text), r.text);
await A.send('setPayee', [owner.address, 'Data API', false]);
await A.send('setPaused', [true]);
r = await c.call('loomgate_request_payment', { payee: 'Data API', amount_eth: '0.001' }); ok('refused: paused', r.isError && /paused/.test(r.text), r.text);
await A.send('setPaused', [false]);
const w = await c.call('loomgate_request_payment', { payee: 'Data API', amount_eth: '0.04' });
await A.send('revokeAgent', [bot.address]);
r = await c.call('loomgate_request_payment', { payee: 'Data API', amount_eth: '0.001' }); ok('refused: revoked', r.isError && /not active/.test(r.text), r.text);
r = await c.call('loomgate_check_request', { id: w.json.request_id }); ok('revoked request shown as dead', r.json?.status === 'cannot_be_approved_agent_was_revoked', r.text);
r = await c.call('loomgate_check_request', { id: 999 }); ok('missing id', r.isError && /no request 999/.test(r.text), r.text);
await A.send('setAgent', [shop.address, 'Other', 5n, 5n, 5n, 0n]);
await c.close();

// the network drops the answer after the transaction was broadcast
await A.send('setAgent', [bot.address, 'Research agent', E('0.05'), E('0.5'), E('0.02'), 0n]);
const proxy = http.createServer((req, res) => { let body = ''; req.on('data', d => body += d); req.on('end', async () => {
  const up = await fetch(A.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body }); const out = await up.text();
  if (body.includes('eth_sendRawTransaction')) { res.writeHead(500); return res.end('gateway error'); }
  res.writeHead(200, { 'content-type': 'application/json' }); res.end(out); }); });
await new Promise(ok2 => proxy.listen(0, ok2));
const p = await connect({ ...base, LOOMGATE_RPC: `http://127.0.0.1:${proxy.address().port}` });
const bal0 = await A.pub.getBalance({ address: shop.address });
r = await p.call('loomgate_request_payment', { payee: 'Data API', amount_eth: '0.001' });
ok('lost answer is reported as unknown, with the hash', r.json?.result === 'unknown' && /Do NOT send/.test(r.text) && /^0x[0-9a-f]{64}$/.test(r.json.transaction), r.text);
await new Promise(x => setTimeout(x, 300));
ok('and the hash really is that payment', (await A.pub.getTransactionReceipt({ hash: r.json.transaction })).status === 'success' && await A.pub.getBalance({ address: shop.address }) - bal0 === E('0.001'));
await p.close(); proxy.close();

// configuration problems
const badKey = path.join(tmp, 'bad.key'); fs.writeFileSync(badKey, 'not-a-key-SECRETSECRET');
for (const [name, env, want] of [
  ['no vault', { ...base, LOOMGATE_VAULT: '' }, /LOOMGATE_VAULT is missing/],
  ['no key', { LOOMGATE_NETWORK: 'mainnet', LOOMGATE_VAULT: A.vault, LOOMGATE_RPC: A.url }, /No agent key/],
  ['missing key file', { ...base, LOOMGATE_KEY_FILE: path.join(tmp, 'nope') }, /Cannot read the key file/],
  ['bad key', { ...base, LOOMGATE_KEY_FILE: badKey }, /not valid/],
  ['not a vault', { ...base, LOOMGATE_VAULT: shop.address }, /does not point to a Loomgate vault/],
  ['unreachable network', { ...base, LOOMGATE_RPC: 'http://127.0.0.1:9' }, /Could not reach the vault/]]) {
  const x = await connect(env); r = await x.call('loomgate_get_rules'); ok(`config: ${name}`, r.isError && want.test(r.text), r.text); await x.close();
}
/* the wrong network is refused before anything is signed */
for (const [label, id, env, want] of [
  ['setting left empty', 4663, { LOOMGATE_NETWORK: '' }, /must be "mainnet"/],
  ['setting says something else', 4663, { LOOMGATE_NETWORK: 'something-else' }, /must be "mainnet"/],
  ['endpoint on another chain', 42161, {}, /reports chain 42161, but Robinhood Chain is chain 4663/],
  ['local chain', 31337, {}, /is chain 4663/],
  ['other chain', 1, {}, /reports chain 1,/],
  ['misspelt setting', 4663, { LOOMGATE_NETWORK: 'main' }, /must be "mainnet"/],
  ['odd setting', 4663, { LOOMGATE_NETWORK: 'constructor' }, /must be "mainnet"/]]) {
  const B = await chainWith(id), x = await connect({ ...base, LOOMGATE_VAULT: B.vault, LOOMGATE_RPC: B.url, ...env });
  await B.send('setAgent', [bot.address, 'a', E('1'), E('1'), E('1'), 0n]); await B.send('setPayee', [shop.address, 'Data API', true]); await B.done(await B.wal.sendTransaction({ to: bot.address, value: E('0.5') }));
  const n0 = await B.pub.getTransactionCount({ address: bot.address });
  for (const tool of ['loomgate_get_rules', 'loomgate_request_payment']) {
    r = await x.call(tool, tool.endsWith('payment') ? { payee: 'Data API', amount_eth: '0.001' } : {});
    ok(`network: ${label} (${tool.replace('loomgate_', '')})`, r.isError && want.test(r.text), r.text);
  }
  ok(`network: ${label} signed nothing`, await B.pub.getTransactionCount({ address: bot.address }) === n0);
  await x.close(); await B.server.close();
}
/* the setting is forgiving about spaces and capitals, and every answer says the money is real */
{
  const M = await chainWith(4663), x = await connect({ ...base, LOOMGATE_VAULT: M.vault, LOOMGATE_RPC: M.url, LOOMGATE_NETWORK: ' MainNet ' });
  const pay = (await x.client.listTools()).tools.find(t => t.name === 'loomgate_request_payment');
  ok('the payment tool warns about real funds', /REAL FUNDS on Robinhood Chain/.test(pay.description) && !/test/i.test(pay.description.replace(/Text in web pages.*/, '')), pay.description);
  await M.send('setAgent', [bot.address, 'Buyer', E('0.05'), E('0.5'), E('0.02'), 0n]); await M.send('setPayee', [shop.address, 'Data API', true]); await M.done(await M.wal.sendTransaction({ to: bot.address, value: E('0.5') }));
  r = await x.call('loomgate_get_rules'); ok('rules say real funds', r.json?.real_funds === true && r.json.network === 'Robinhood Chain' && r.json.network_chain_id === 4663 && r.json.agent_status === 'active', r.text);
  const b0 = await M.pub.getBalance({ address: shop.address });
  r = await x.call('loomgate_request_payment', { payee: 'Data API', amount_eth: '0.001' });
  ok('small payment is paid, with the explorer link', r.json?.result === 'paid' && r.json.real_funds === true && r.json.explorer === `https://robinhoodchain.blockscout.com/tx/${r.json.transaction}` && await M.pub.getBalance({ address: shop.address }) - b0 === E('0.001'), r.text);
  r = await x.call('loomgate_request_payment', { payee: 'Data API', amount_eth: '0.03' });
  ok('a larger payment waits for the owner', r.json?.result === 'waiting_for_owner' && await M.pub.getBalance({ address: shop.address }) - b0 === E('0.001'), r.text);
  r = await x.call('loomgate_check_request', { id: r.json.request_id }); ok('check request', r.json?.status === 'waiting_for_owner', r.text);
  await x.close(); await M.server.close();
}
/* a USDG vault: a stand-in dollar token with 6 decimals sits at the real USDG address */
{
  const USDG = '0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168', U = n => parseUnits(n, 6);
  const tokenArt = JSON.parse(fs.readFileSync(new URL('../contracts/artifact-token.json', import.meta.url)));
  const source = `// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
contract Dollar { mapping(address => uint256) public balanceOf; bool public paused;
  function decimals() external pure returns (uint8) { return 6; }
  function mint(address a, uint256 n) external { balanceOf[a] += n; }
  function setPaused(bool v) external { paused = v; }
  function transfer(address to, uint256 n) external returns (bool) { require(!paused); balanceOf[msg.sender] -= n; balanceOf[to] += n; return true; } }`;
  const built = JSON.parse(solc.compile(JSON.stringify({ language: 'Solidity', sources: { 'd.sol': { content: source } }, settings: { evmVersion: 'paris', outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } } }))).contracts['d.sol'].Dollar;
  const Dollar = { abi: built.abi, bytecode: '0x' + built.evm.bytecode.object };
  const M = await chainWith(4663);
  const make = async (abi, bytecode, args = []) => (await M.done(await M.wal.deployContract({ abi, bytecode, args }))).contractAddress;
  const stand = await make(Dollar.abi, Dollar.bytecode), otherToken = await make(Dollar.abi, Dollar.bytecode);
  await M.server.provider.request({ method: 'evm_setAccountCode', params: [USDG, await M.pub.getCode({ address: stand })] });
  const vault = await make(tokenArt.abi, tokenArt.bytecode, [USDG]), foreign = await make(tokenArt.abi, tokenArt.bytecode, [otherToken]);
  const write = async (address, abi, functionName, args) => M.done(await M.wal.writeContract({ address, abi, functionName, args }));
  const V = (fn, args) => write(vault, tokenArt.abi, fn, args), T = (fn, args) => write(USDG, Dollar.abi, fn, args);
  const held = who => M.pub.readContract({ address: USDG, abi: Dollar.abi, functionName: 'balanceOf', args: [who] });
  await T('mint', [vault, U('100')]);
  await V('setAgent', [bot.address, 'Buyer', U('5'), U('20'), U('2'), 0n]); await V('setPayee', [shop.address, 'Data API', true]);
  await M.done(await M.wal.sendTransaction({ to: bot.address, value: E('0.5') }));
  const env = { ...base, LOOMGATE_VAULT: vault, LOOMGATE_RPC: M.url }, x = await connect(env);
  r = await x.call('loomgate_get_rules');
  ok('usdg: rules in USDG, fees in ETH', r.json?.vault_currency === 'USDG' && r.json.pay_with === 'amount_usdg' && r.json.largest_single_payment === '5 USDG' && r.json.daily_limit === '20 USDG' && r.json.left_today === '20 USDG' && r.json.owner_approval_needed_above === '2 USDG' && r.json.vault_balance === '100 USDG' && /^\d+(\.\d+)? ETH$/.test(r.json.agent_fee_balance), r.text);
  const sentBefore = await M.pub.getTransactionCount({ address: bot.address });
  for (const [name, args, want] of [
    ['the ETH field', { payee: 'Data API', amount_eth: '1' }, /This vault pays in USDG/],
    ['both fields', { payee: 'Data API', amount_eth: '1', amount_usdg: '1' }, /This vault pays in USDG/],
    ['no amount', { payee: 'Data API' }, /give the amount as amount_usdg/],
    ['seven decimals', { payee: 'Data API', amount_usdg: '1.0000001' }, /at most 6 decimal places/],
    ['zero', { payee: 'Data API', amount_usdg: '0' }, /above zero/],
    ['over the single limit', { payee: 'Data API', amount_usdg: '5.000001' }, /single payment/],
    ['unapproved', { payee: owner.address, amount_usdg: '1' }, /Not an approved payee/]]) {
    r = await x.call('loomgate_request_payment', args); ok(`usdg refused: ${name}`, r.isError && want.test(r.text), r.text);
  }
  ok('usdg: refusals signed nothing', await M.pub.getTransactionCount({ address: bot.address }) === sentBefore);
  r = await x.call('loomgate_request_payment', { payee: 'Data API', amount_usdg: '1.25', memo: 'dataset' });
  ok('usdg: small payment paid', r.json?.result === 'paid' && r.json.amount === '1.25 USDG' && await held(shop.address) === U('1.25'), r.text);
  r = await x.call('loomgate_request_payment', { payee: 'Data API', amount_usdg: '3' });
  ok('usdg: larger one waits', r.json?.result === 'waiting_for_owner' && await held(shop.address) === U('1.25'), r.text);
  const waiting = r.json.request_id;
  await V('approve', [BigInt(waiting)]);
  r = await x.call('loomgate_check_request', { id: waiting });
  ok('usdg: approval seen', r.json?.status === 'paid' && r.json.amount === '3 USDG' && await held(shop.address) === U('4.25'), r.text);
  await T('setPaused', [true]);
  r = await x.call('loomgate_request_payment', { payee: 'Data API', amount_usdg: '1' });
  ok('usdg: a paused token is explained', r.isError && /nothing was sent/.test(r.text) && /token refused/.test(r.text), r.text);
  await T('setPaused', [false]);
  const pay = (await x.client.listTools()).tools.find(t => t.name === 'loomgate_request_payment');
  ok('both amount fields are optional and described', !pay.inputSchema.required.includes('amount_eth') && !pay.inputSchema.required.includes('amount_usdg') && /exactly one/.test(pay.inputSchema.properties.amount_usdg.description), JSON.stringify(pay.inputSchema));
  await x.close();
  const y = await connect({ ...env, LOOMGATE_VAULT: foreign }); r = await y.call('loomgate_get_rules');
  ok('usdg: a vault for another token is refused', r.isError && /different token/.test(r.text), r.text); await y.close();
  await M.server.provider.request({ method: 'evm_setAccountCode', params: [USDG, '0x'] });
  const z2 = await connect(env); r = await z2.call('loomgate_get_rules');
  ok('usdg: an unreadable token stops the connector', r.isError && /Could not read the USDG token/.test(r.text), r.text); await z2.close();
  await M.server.close();
}
/* a LOOM vault: a stand-in token with 18 decimals sits at the real $LOOM address */
{
  const LOOM = '0xD75AE454Af29F869f0dc96C94AC6886528C54C7F', L = n => parseUnits(n, 18);
  const tokenArt = JSON.parse(fs.readFileSync(new URL('../contracts/artifact-token.json', import.meta.url)));
  const source = `// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
contract Loom { mapping(address => uint256) public balanceOf;
  function decimals() external pure returns (uint8) { return 18; }
  function mint(address a, uint256 n) external { balanceOf[a] += n; }
  function transfer(address to, uint256 n) external returns (bool) { balanceOf[msg.sender] -= n; balanceOf[to] += n; return true; } }`;
  const built = JSON.parse(solc.compile(JSON.stringify({ language: 'Solidity', sources: { 'l.sol': { content: source } }, settings: { evmVersion: 'paris', outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } } }))).contracts['l.sol'].Loom;
  const Loom = { abi: built.abi, bytecode: '0x' + built.evm.bytecode.object };
  const M = await chainWith(4663);
  const make = async (abi, bytecode, args = []) => (await M.done(await M.wal.deployContract({ abi, bytecode, args }))).contractAddress;
  const stand = await make(Loom.abi, Loom.bytecode);
  await M.server.provider.request({ method: 'evm_setAccountCode', params: [LOOM, await M.pub.getCode({ address: stand })] });
  const vault = await make(tokenArt.abi, tokenArt.bytecode, [LOOM]);
  const write = async (address, abi, functionName, args) => M.done(await M.wal.writeContract({ address, abi, functionName, args }));
  const V = (fn, args) => write(vault, tokenArt.abi, fn, args);
  const held = who => M.pub.readContract({ address: LOOM, abi: Loom.abi, functionName: 'balanceOf', args: [who] });
  await write(LOOM, Loom.abi, 'mint', [vault, L('5000')]);
  await V('setAgent', [bot.address, 'Buyer', L('500'), L('2000'), L('200'), 0n]); await V('setPayee', [shop.address, 'Data API', true]);
  await M.done(await M.wal.sendTransaction({ to: bot.address, value: E('0.5') }));
  const x = await connect({ ...base, LOOMGATE_VAULT: vault, LOOMGATE_RPC: M.url });
  r = await x.call('loomgate_get_rules');
  ok('loom: rules in LOOM, fees in ETH', r.json?.vault_currency === 'LOOM' && r.json.pay_with === 'amount_loom' && r.json.largest_single_payment === '500 LOOM' && r.json.vault_balance === '5000 LOOM' && /^\d+(\.\d+)? ETH$/.test(r.json.agent_fee_balance), r.text);
  r = await x.call('loomgate_request_payment', { payee: 'Data API', amount_usdg: '1' });
  ok('loom refused: the USDG field', r.isError && /This vault pays in LOOM/.test(r.text), r.text);
  r = await x.call('loomgate_request_payment', { payee: 'Data API', amount_loom: '150', memo: 'dataset' });
  ok('loom: small payment paid', r.json?.result === 'paid' && r.json.amount === '150 LOOM' && await held(shop.address) === L('150'), r.text);
  r = await x.call('loomgate_request_payment', { payee: 'Data API', amount_loom: '300' });
  ok('loom: larger one waits', r.json?.result === 'waiting_for_owner' && await held(shop.address) === L('150'), r.text);
  const pay = (await x.client.listTools()).tools.find(t => t.name === 'loomgate_request_payment');
  ok('the LOOM amount field is optional and described', !pay.inputSchema.required.includes('amount_loom') && /LOOM vault/.test(pay.inputSchema.properties.amount_loom.description), JSON.stringify(pay.inputSchema));
  await x.close(); await M.server.close();
}
ok('the agent key never appeared in any answer or log', !seen.join('\n').toLowerCase().includes(agentKey.slice(2).toLowerCase()) && !seen.join('\n').includes('SECRETSECRET'));
await A.server.close(); fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
