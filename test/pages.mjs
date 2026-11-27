// every example on the category pages, replayed on the website engine and on the real contract
import ganache from 'ganache'; import fs from 'fs';
import { createPublicClient, createWalletClient, http, defineChain } from 'viem'; import { privateKeyToAccount } from 'viem/accounts';
import { revertName } from './revert.mjs';
const art = JSON.parse(fs.readFileSync(new URL('../contracts/artifact.json', import.meta.url)));
const createSim = new Function(fs.readFileSync(new URL('../web/src/sim.js', import.meta.url), 'utf8') + '; return createSim;')();
const CONTENT = { en: {} }; new Function('CONTENT', fs.readFileSync(new URL('../web/src/content.pay.js', import.meta.url), 'utf8'))(CONTENT);
const pages = CONTENT.en.pay;
const keys = [1, 2, 3, 4].map(i => '0x' + String(i).padStart(64, '0'));
const server = ganache.server({ chain: { chainId: 31337, hardfork: 'shanghai' }, logging: { quiet: true }, wallet: { accounts: keys.map(secretKey => ({ secretKey, balance: '0x' + (10n ** 21n).toString(16) })) } });
await server.listen(0); const url = `http://127.0.0.1:${server.address().port}`;
const chain = defineChain({ id: 31337, name: 'l', nativeCurrency: { name: 'E', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: [url] } } });
const pub = createPublicClient({ chain, transport: http(url), pollingInterval: 20 });
const [owner, bot, main, other] = keys.map(privateKeyToAccount);
const wallet = account => createWalletClient({ account, chain, transport: http(url) });
const micro = n => BigInt(n) * 10n ** 12n;
let passed = 0, failed = 0;
const check = (ok, what) => { if (ok) passed++; else { failed++; console.log('FAIL', what); } };
const bytes = s => new TextEncoder().encode(s).length;

for (const p of pages) {
  const reqs = p.demo.requests;
  check(reqs.length === 3, `${p.slug}: three requests`);
  check(Object.values(p.demo.payees).every(n => bytes(n) <= 40), `${p.slug}: payee names fit the contract`);
  check([...p.memos, ...reqs.map(r => r[3])].every(m => bytes(m) <= 140), `${p.slug}: notes fit the contract`);
  check(p.ask.includes(`"${p.demo.payees.main}"`), `${p.slug}: prompt names the demo payee`);

  const scenario = async (name, { askAll = false, paused = false }, steps) => {
    const R = p.rules, ask = askAll ? 0 : R.approvalAbove;
    const h = await wallet(owner).deployContract({ abi: art.abi, bytecode: art.bytecode, value: micro(5000000) });
    const vault = (await pub.waitForTransactionReceipt({ hash: h })).contractAddress;
    const send = async (who, fn, args) => {
      try {
        const { request } = await pub.simulateContract({ address: vault, abi: art.abi, functionName: fn, args, account: who });
        const r = await pub.waitForTransactionReceipt({ hash: await wallet(who).writeContract(request) });
        return r.status === 'success' ? null : 'Reverted';
      } catch (e) { return revertName(e, art.abi) || e.shortMessage; }
    };
    await send(owner, 'setAgent', [bot.address, 'agent', micro(R.perPayment), micro(R.dailyLimit), micro(ask), 0n]);
    await send(owner, 'setPayee', [main.address, p.demo.payees.main, true]);
    if (paused) await send(owner, 'setPaused', [true]);
    const sim = createSim({ balance: 5000000, perPayment: R.perPayment, dailyLimit: R.dailyLimit, approvalAbove: ask, paused, payees: { main: true, other: false } });
    const out = [];
    for (const [kind, i] of steps) {
      let a, b;
      if (kind === 'req') {
        const [, payee, amount, memo] = reqs[i], r = sim.request(payee, amount, memo);
        a = r.error || r.status;
        b = await send(bot, 'requestPayment', [(payee === 'main' ? main : other).address, micro(amount), memo]);
        if (!b) b = ['Pending', 'Paid'][(await pub.readContract({ address: vault, abi: art.abi, functionName: 'getRequest', args: [BigInt(r.id ?? 0)] })).status];
      } else {
        const r = kind === 'approve' ? sim.approve(i) : sim.reject(i);
        a = r.error || r.status;
        b = await send(owner, kind, [BigInt(i)]);
        if (!b) b = ['Pending', 'Paid', 'Rejected'][(await pub.readContract({ address: vault, abi: art.abi, functionName: 'getRequest', args: [BigInt(i)] })).status];
      }
      out.push(a);
      check(a === b, `${p.slug} ${name} ${kind} ${i}: engine ${a}, contract ${b}`);
    }
    const [, , balance] = await pub.readContract({ address: vault, abi: art.abi, functionName: 'overview' });
    check(balance === micro(sim.state.balance), `${p.slug} ${name}: balances match`);
    return out;
  };

  const main3 = await scenario('main', {}, [['req', 0], ['req', 1], ['approve', 0 + 1], ['req', 2]]);
  const blocked = reqs[2][1] === 'other' ? 'PayeeNotAllowed' : 'OverPaymentLimit';
  check(JSON.stringify(main3) === JSON.stringify(['Paid', 'Pending', 'Paid', blocked]), `${p.slug}: pass, wait, approve, block (${main3})`);
  const stop = await scenario('paused', { paused: true }, [['req', 0]]);
  check(stop[0] === 'VaultPaused', `${p.slug}: paused blocks`);
  const every = await scenario('ask every time', { askAll: true }, [['req', 0], ['reject', 0]]);
  check(every.join() === 'Pending,Rejected', `${p.slug}: ask every time, reject`);
  const fill = Math.floor(p.rules.dailyLimit / reqs[0][2]);
  const full = await scenario('fill the day', {}, Array.from({ length: fill + 1 }, () => ['req', 0]));
  check(full.at(-1) === 'OverDailyLimit' && full.slice(0, -1).every(x => x === 'Paid'), `${p.slug}: repeats stop at the daily total`);
  const many = await scenario('many waiting', {}, Array.from({ length: 11 }, () => ['req', 1]));
  check(many.at(-1) === 'TooManyWaiting', `${p.slug}: eleventh waiting request refused`);
  const late = await scenario('approve past the day', {}, [['req', 1], ['req', 1], ['approve', 0], ['approve', 1]]);
  check(late[3] === (2 * reqs[1][2] > p.rules.dailyLimit ? 'OverDailyLimit' : 'Paid'), `${p.slug}: approval respects the daily total`);
}
console.log(`${pages.length} pages: ${passed} checks passed, ${failed} failed`);
await server.close(); process.exit(failed ? 1 : 0);
