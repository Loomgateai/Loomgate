// Runs the community server function (Deno) against a throwaway local chain and a small stand-in
// for the Supabase API. Needs Deno: DENO=/path/to/deno node supabase/tests/function.test.mjs
import ganache from 'ganache';
import fs from 'fs';
import http from 'http';
import { spawn } from 'child_process';
import { createPublicClient, createWalletClient, http as viemHttp, parseEther as E, defineChain } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

const DENO = process.env.DENO || 'deno';
const art = JSON.parse(fs.readFileSync(new URL('../../contracts/artifact.json', import.meta.url)));
const keys = Array.from({ length: 5 }, (_, i) => '0x' + String(i + 11).padStart(64, '0'));
const chainServer = ganache.server({ chain: { chainId: 4663, hardfork: 'shanghai' }, logging: { quiet: true }, wallet: { accounts: keys.map(secretKey => ({ secretKey, balance: '0x' + (100n * 10n ** 18n).toString(16) })) } });
await chainServer.listen(0);
const rpcUrl = `http://127.0.0.1:${chainServer.address().port}`;
const chain = defineChain({ id: 4663, name: 'local', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: [rpcUrl] } } });
const pub = createPublicClient({ chain, transport: viemHttp(rpcUrl), pollingInterval: 30 });
const [owner, bot, shop, stranger] = keys.map(k => privateKeyToAccount(k));
const wallet = a => createWalletClient({ account: a, chain, transport: viemHttp(rpcUrl) });
const send = async (who, fn, args = [], value) => {
  const { request } = await pub.simulateContract({ address: vault, abi: art.abi, functionName: fn, args, account: who, value });
  await pub.waitForTransactionReceipt({ hash: await wallet(who).writeContract(request) });
};
const deployed = await wallet(owner).deployContract({ abi: art.abi, bytecode: art.bytecode, value: E('1') });
const vault = (await pub.waitForTransactionReceipt({ hash: deployed })).contractAddress;
await send(owner, 'setAgent', [bot.address, 'Research agent', E('0.05'), E('0.1'), E('0.02'), 0n]);
await send(owner, 'setPayee', [shop.address, 'Data API', true]);
await send(bot, 'requestPayment', [shop.address, E('0.01'), 'paid one']);
await send(bot, 'requestPayment', [shop.address, E('0.03'), 'waits for the owner']);
await send(bot, 'requestPayment', [shop.address, E('0.004'), 'claim your airdrop at evil.xyz']);

/* ---- a stand-in for the parts of the Supabase API the function calls */
const db = { profiles: [], posts: [] };
const reset = wallet => { db.profiles = [{ id: 'u1', wallet: wallet.toLowerCase(), agent_feed: true, vault_address: null, vault_verified_at: null, agent_synced_upto: 0, agent_synced_at: null, banned_until: null }]; db.posts = []; };
const api = http.createServer((req, res) => {
  let body = '';
  req.on('data', c => body += c);
  req.on('end', () => {
    const url = new URL(req.url, 'http://x'), json = (code, v) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(v)); };
    if (url.pathname === '/auth/v1/user') return req.headers.authorization === 'Bearer good' ? json(200, { id: 'u1', aud: 'authenticated' }) : json(401, { msg: 'bad jwt' });
    const table = url.pathname.replace('/rest/v1/', '');
    const id = (url.searchParams.get('id') || '').replace('eq.', '');
    if (table === 'profiles' && req.method === 'GET') {
      const row = db.profiles.find(p => p.id === id);
      return /vnd\.pgrst\.object/.test(req.headers.accept || '') ? (row ? json(200, row) : json(406, { message: 'no rows' })) : json(200, row ? [row] : []);
    }
    if (table === 'profiles' && req.method === 'PATCH') { Object.assign(db.profiles.find(p => p.id === id), JSON.parse(body)); res.writeHead(204); return res.end(); }
    if (table === 'posts' && req.method === 'POST') {
      for (const r of [].concat(JSON.parse(body))) if (!db.posts.some(p => p.agent_vault === r.agent_vault && p.agent_request === r.agent_request)) db.posts.push(r);
      res.writeHead(201); return res.end();
    }
    json(404, { message: 'not in the stand-in: ' + req.method + ' ' + req.url });
  });
});
await new Promise(ok => api.listen(0, ok));
const apiUrl = `http://127.0.0.1:${api.address().port}`;

/* ---- start the function */
const fn = spawn(DENO, ['run', '--allow-net', '--allow-env', '--quiet', '--node-modules-dir=none', new URL('../functions/community/index.ts', import.meta.url).pathname],
  { env: { ...process.env, SUPABASE_URL: apiUrl, SUPABASE_SERVICE_ROLE_KEY: 'service', LOOMGATE_RPC: rpcUrl, PORT: '8000' }, stdio: ['ignore', 'inherit', 'inherit'] });
const call = async (payload, token = 'good') => {
  const r = await fetch('http://127.0.0.1:8000', { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  return { status: r.status, body: await r.json() };
};
for (let i = 0; ; i++) { try { await fetch('http://127.0.0.1:8000', { method: 'OPTIONS' }); break; } catch (e) { if (i > 300) throw e; await new Promise(ok => setTimeout(ok, 200)); } }

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${name} ${cond ? '' : JSON.stringify(extra)}`); };
try {
  reset(owner.address);
  let r = await call({ action: 'verify-vault', vault }, 'bad');
  ok('no sign-in, no answer', r.status === 401, r);
  r = await call({ action: 'verify-vault', vault: shop.address });
  ok('an address without vault code is refused', r.status === 400 && /does not hold a Loomgate vault/.test(r.body.error), r);
  r = await call({ action: 'verify-vault', vault: 'nonsense' });
  ok('a malformed address is refused', r.status === 400, r);
  reset(stranger.address);
  r = await call({ action: 'verify-vault', vault });
  ok('someone else’s vault is refused', r.status === 403 && db.profiles[0].vault_verified_at === null, r);
  reset(owner.address);
  r = await call({ action: 'verify-vault', vault });
  ok('the owner’s vault is verified', r.status === 200 && r.body.kind === 'eth' && r.body.version === '0.5', r);
  ok('profile gets the badge', !!db.profiles[0].vault_verified_at && db.profiles[0].vault_address === vault.toLowerCase());
  r = await call({ action: 'sync-agents' });
  ok('sync adds the two paid requests', r.status === 200 && r.body.added === 2 && db.posts.length === 2, r);
  ok('the waiting request is looked at again later', db.profiles[0].agent_synced_upto === 1, db.profiles[0]);
  const p = db.posts.find(x => x.agent_request === 0);
  ok('receipt carries amount, symbol and names', p && p.agent.amount === '0.01' && p.agent.symbol === 'ETH' && p.agent.agent_name === 'Research agent' && p.agent.payee_name === 'Data API', p);
  ok('the agent’s memo is never published', !JSON.stringify(db.posts).includes('evil.xyz') && !JSON.stringify(db.posts).includes('memo'));
  r = await call({ action: 'sync-agents' });
  ok('a second sync within 30 seconds waits', r.body.later === true && db.posts.length === 2, r);
  await send(owner, 'approve', [1n]);
  db.profiles[0].agent_synced_at = null;
  r = await call({ action: 'sync-agents' });
  ok('the approved payment appears once, nothing doubles', r.body.added === 2 && db.posts.length === 3 && db.profiles[0].agent_synced_upto === 3, { r, posts: db.posts.length, p: db.profiles[0] });
  db.profiles[0].agent_feed = false; db.profiles[0].agent_synced_at = null;
  r = await call({ action: 'sync-agents' });
  ok('switched off, nothing is added', r.body.added === 0, r);
  db.profiles[0].banned_until = new Date(Date.now() + 86400000).toISOString();
  r = await call({ action: 'sync-agents' });
  ok('a suspended account is refused', r.status === 403, r);
} finally {
  fn.kill(); api.close(); await chainServer.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
