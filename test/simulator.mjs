// replays the same random actions on the website simulator and on the contract: every outcome must match
import ganache from 'ganache'; import fs from 'fs';
import { createPublicClient, createWalletClient, http, defineChain, parseEther } from 'viem'; import { privateKeyToAccount } from 'viem/accounts';
import { revertName } from './revert.mjs';
const art = JSON.parse(fs.readFileSync(new URL('../contracts/artifact.json', import.meta.url)));
const createSim = new Function(fs.readFileSync(new URL('../web/src/sim.js', import.meta.url), 'utf8') + '; return createSim;')();
const keys = [1, 2, 3, 4, 5, 6].map(i => '0x' + String(i).padStart(64, '0'));
const server = ganache.server({ chain: { chainId: 31337, hardfork: 'shanghai' }, logging: { quiet: true }, wallet: { accounts: keys.map(secretKey => ({ secretKey, balance: '0x' + (10n ** 21n).toString(16) })) } });
await server.listen(0); const url = `http://127.0.0.1:${server.address().port}`;
const chain = defineChain({ id: 31337, name: 'l', nativeCurrency: { name: 'E', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: [url] } } });
const pub = createPublicClient({ chain, transport: http(url), pollingInterval: 20 });
const [owner, bot, ...shops] = keys.map(privateKeyToAccount);
const micro = n => BigInt(n) * 10n ** 12n;
const names = ['data', 'compute', 'software', 'unknown'];
let seed = 20261127; const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
let steps = 0, mismatches = 0; const seen = {};
for (let round = 0; round < 4; round++) {
  const h = await createWalletClient({ account: owner, chain, transport: http(url) }).deployContract({ abi: art.abi, bytecode: art.bytecode, value: micro(150000) });
  const vault = (await pub.waitForTransactionReceipt({ hash: h })).contractAddress;
  const send = async (who, fn, args) => {
    try {
      const { request } = await pub.simulateContract({ address: vault, abi: art.abi, functionName: fn, args, account: who });
      const r = await pub.waitForTransactionReceipt({ hash: await createWalletClient({ account: who, chain, transport: http(url) }).writeContract(request) });
      return r.status === 'success' ? null : 'Reverted';
    } catch (e) { return revertName(e, art.abi) || e.shortMessage; }
  };
  const sim = createSim({ balance: 150000 });
  const rules = () => send(owner, 'setAgent', [bot.address, 'a', micro(sim.state.perPayment), micro(sim.state.dailyLimit), micro(sim.state.approvalAbove), 0n]);
  await rules();
  for (let i = 0; i < 4; i++) await send(owner, 'setPayee', [shops[i].address, names[i], sim.state.payees[names[i]]]);
  for (let step = 0; step < 90; step++) {
    const k = rnd(20); let a = null, b = null, what;
    if (k < 9) { const p = names[rnd(10) < 7 ? rnd(3) : 3], amt = [0, 1, 4000, 19999, 20000, 20001, 45000, 50000, 50001, 90000][rnd(10)]; what = `request ${p} ${amt}`; a = sim.request(p, amt).error || null; b = await send(bot, 'requestPayment', [shops[names.indexOf(p)].address, micro(amt), '']); }
    else if (k < 12) { const open = sim.state.requests.filter(r => r.status === 'Pending'); const id = open.length && rnd(6) ? open[rnd(open.length)].id : rnd(sim.state.requests.length + 2); what = `approve ${id}`; a = sim.approve(id).error || null; b = await send(owner, 'approve', [BigInt(id)]); }
    else if (k === 12) { const id = rnd(sim.state.requests.length + 1); what = `reject ${id}`; a = sim.reject(id).error || null; b = await send(owner, 'reject', [BigInt(id)]); }
    else if (k === 13) { const v = rnd(3) === 0; what = `pause ${v}`; sim.setPaused(v); b = await send(owner, 'setPaused', [v]); }
    else if (k === 14) { if (rnd(2)) { what = 'revoke'; a = sim.revoke().error || null; b = await send(owner, 'revokeAgent', [bot.address]); } else { what = 'restore'; sim.restore(); b = await rules(); } }
    else if (k === 15) { const per = [0, 20000, 50000, 90000][rnd(4)], day = [10000, 60000, 100000, 300000][rnd(4)], th = [0, 20000, 100000][rnd(3)]; what = `rules ${per} ${day} ${th}`; a = sim.setRules(per, day, th).error || null; b = await send(owner, 'setAgent', [bot.address, 'a', micro(per), micro(day), micro(th), 0n]); }
    else if (k === 16) { const p = names[rnd(4)], v = rnd(3) > 0; what = `payee ${p} ${v}`; sim.setPayee(p, v); b = await send(owner, 'setPayee', [shops[names.indexOf(p)].address, p, v]); }
    else if (k === 17) { what = 'next day'; sim.nextDay(); await server.provider.request({ method: 'evm_increaseTime', params: [86400] }); await server.provider.request({ method: 'evm_mine', params: [] }); }
    else { what = 'check'; }
    const [, paused, balance, count, waiting] = await pub.readContract({ address: vault, abi: art.abi, functionName: 'overview' });
    const [, left] = await pub.readContract({ address: vault, abi: art.abi, functionName: 'getAgent', args: [bot.address] });
    const same = a === b && paused === sim.state.paused && balance === micro(sim.state.balance) && Number(count) === sim.state.requests.length &&
      Number(waiting) === sim.state.requests.filter(r => r.status === 'Pending').length && left === micro(sim.remaining());
    steps++; seen[a || 'ok'] = (seen[a || 'ok'] || 0) + 1;
    if (!same) { mismatches++; console.log('MISMATCH', round, step, what, 'sim', a, 'chain', b, balance, sim.state.balance, left, sim.remaining()); if (mismatches > 5) break; }
  }
}
console.log(`${steps} actions replayed, ${mismatches} mismatches`); console.log(seen);
await server.close(); process.exit(mismatches ? 1 : 0);
