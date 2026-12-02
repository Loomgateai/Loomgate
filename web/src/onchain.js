/* ---------------------------------------------------------------- Robinhood Chain
   Network details as published in Robinhood Chain's own documentation. The app
   works with real ETH and USDG on mainnet. The vault contracts have NOT had an
   independent audit, and the app says so before money goes in.
   No key ever passes through this page. The visitor's wallet signs everything. */
/* where the live status card reads from, tried in this order. The site's own endpoint (config.js) comes first if set,
   then Robinhood's. The last two are free public endpoints run by other companies, used only when the ones before them
   do not answer; liveBackups: false in config.js switches them off. Every answer must report the expected chain ID. */
const liveSources = (own, official, backups) => [...(own ? [['this site’s endpoint', own]] : []), ['Robinhood', official], ...(CONFIG.liveBackups === false ? [] : backups)];
const NETS = {
  mainnet: { key: 'mainnet', id: 4663, hex: '0x1237', name: 'Robinhood Chain',
    sources: liveSources(CONFIG.mainnetRpc, 'https://rpc.mainnet.chain.robinhood.com',
      [['PublicNode', 'https://robinhood-rpc.publicnode.com'], ['dRPC', 'https://robinhood.drpc.org']]),
    publicRpc: 'https://rpc.mainnet.chain.robinhood.com',
    explorer: 'https://robinhoodchain.blockscout.com',
    /* USDG (Global Dollar), the address given in Robinhood Chain's and Paxos's documentation */
    usdg: '0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168',
    /* $LOOM, the Loomgate token: the address listed on loomgate.run */
    loom: '0xD75AE454Af29F869f0dc96C94AC6886528C54C7F' }
};
const APP_NET = NETS.mainnet;                           // the one network the app writes to
const DOCS_URL = 'https://docs.robinhood.com/chain/';

/* small browser storage; private mode may refuse it, so keep a copy in memory too */
const kept = {};
const store = {
  get(k) { if (k in kept) return kept[k]; try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { kept[k] = v; try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) { /* private mode */ } }
};

/* plain JSON-RPC to a public endpoint, used for the live status only */
async function rpc(url, method, params = []) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 5000);
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: ctl.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const body = await res.json();
    if (body.error) throw new Error(body.error.message || 'RPC error');
    return body.result;
  } finally { clearTimeout(timer); }
}

/* ---- wallet: the browser’s own wallet (EIP-1193, with EIP-6963 discovery as a fallback), or a wallet app linked
   through WalletConnect when config.js holds a Reown Project ID */
let announced = null;
addEventListener('eip6963:announceProvider', e => { if (!announced && e.detail && e.detail.provider) announced = e.detail.provider; });
try { dispatchEvent(new Event('eip6963:requestProvider')); } catch (e) { /* older browser */ }
const injected = () => window.ethereum || announced;
let linked = null;                                      // a wallet app, once it approves the connection
const wallet = () => linked || injected();
const ask = (method, params) => {
  const w = wallet();
  if (!w) return Promise.reject(new Error('NO_WALLET'));
  return w.request(params === undefined ? { method } : { method, params });
};

/* ---- network changes */
const pause = ms => new Promise(ok => setTimeout(ok, ms));
/* a promise that gives up: rejects with the given words if nothing happens in time */
const within = (promise, ms, words) => new Promise((ok, fail) => {
  const timer = setTimeout(() => fail(plainError(words)), ms);
  promise.then(v => { clearTimeout(timer); ok(v); }, e => { clearTimeout(timer); fail(e); });
});
async function walletOn(net) {
  try { return Number(await within(ask('eth_chainId'), 3000, 'No answer.')) === net.id; } catch (e) { return false; }
}
/* Some wallet browsers never answer a network request, even after they have changed network.
   So watch the network itself too, and stop waiting after a while. True once the wallet is on the network. */
async function networkRequest(method, params, net) {
  let answer = null;
  ask(method, params).then(() => { answer = {}; }, error => { answer = { error }; });
  const end = Date.now() + (linked ? 60000 : 20000);    // a linked wallet needs time to be opened
  let after = 0;
  for (;;) {
    await pause(500);
    if (await walletOn(net)) return true;
    if (answer && answer.error) throw answer.error;
    if (answer && ++after >= 6) return false;           // it answered; allow a few seconds for the change
    if (Date.now() > end) throw plainError('Your wallet did not answer. Change the network inside the wallet, then tap “Check again”.');
  }
}
const stillElsewhere = () => plainError('Your wallet is still on another network. Choose Robinhood Chain inside the wallet, then tap “Check again”.');
async function switchTo(net) {
  if (!(await networkRequest('wallet_switchEthereumChain', [{ chainId: net.hex }], net))) throw stillElsewhere();
}
async function addToWallet(net) {
  if (await walletOn(net)) return;
  const details = { chainId: net.hex, chainName: net.name, nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: [net.publicRpc], blockExplorerUrls: [net.explorer] };
  if (!(await networkRequest('wallet_addEthereumChain', [details], net))) await switchTo(net);
}
async function switchNetwork(net) {
  if (await walletOn(net)) return;
  try { await switchTo(net); }
  catch (e) {
    const code = e && (e.code ?? e.data?.originalError?.code);
    const unknown = code === 4902 || e?.data?.originalError?.code === 4902 || /unrecognized|not (been )?added|unknown chain|4902/i.test(e?.message || '');
    if (!unknown) throw e;
    await addToWallet(net);
  }
}

/* ---- linking a wallet app (WalletConnect, with Reown’s wallet window)
   The library is a separate file, loaded only when someone asks for it or when this browser already holds a link. */
const LINK_KEY = 'loomgate.link';
const projectId = () => String(CONFIG.walletConnectProjectId || '').trim();
const canLink = () => !!projectId() && !!window.SITE_CONFIG && /^https?:$/.test(location.protocol);
const walletChanged = () => dispatchEvent(new Event('loomgate:wallet'));
let library = null, linking = null;
function loadLibrary() {
  if (!library) library = new Promise((ok, fail) => {
    const tag = document.createElement('script'), no = () => { tag.remove(); library = null; fail(plainError('The wallet window could not be loaded. Check your connection and try again.')); };
    tag.src = 'vendor/wallet-window.js';
    tag.onload = () => (window.LoomgateWallet ? ok(window.LoomgateWallet) : no());
    tag.onerror = no;
    document.head.appendChild(tag);
  });
  return library;
}
function setLinked(provider) {
  linked = provider;
  store.set(LINK_KEY, provider ? 'yes' : null);
  walletChanged();
}
function linkService() {
  if (!linking) {
    const net = APP_NET;
    const start = loadLibrary().then(lib => lib.create({
      projectId: projectId(),
      chain: { id: net.id, name: net.name, rpc: net.publicRpc, explorer: net.explorer },
      metadata: { name: CONFIG.brand, description: 'Spending rules for AI agents on Robinhood Chain.', url: location.origin,
        icons: [new URL('favicon.svg', location.href).href], redirect: { universal: location.origin + location.pathname + '#/app' } }
    })).then(service => {
      service.provider.on('disconnect', () => { if (linked === service.provider) setLinked(null); });
      return service;
    });
    linking = within(start, 30000, 'The wallet service did not answer. Check your connection and try again.').catch(e => { linking = null; throw e; });
  }
  return linking;
}
async function linkWallet() {
  const service = await linkService(), provider = service.provider;
  if (linked) setLinked(null);
  if (provider.session) await provider.disconnect().catch(() => {});     // a fresh choice
  store.set(LINK_KEY, 'pending');                       // so a reload in the middle still finds the connection
  try { await service.connect(); }
  catch (e) { if (!provider.session) store.set(LINK_KEY, null); throw e; }
  setLinked(provider);
  /* if the wallet approved Robinhood Chain along with other networks, start there; this asks nothing of the wallet */
  const accounts = provider.session?.namespaces?.eip155?.accounts || [];
  if (accounts.some(a => a.startsWith(`eip155:${APP_NET.id}:`)) && !(await walletOn(APP_NET))) await switchTo(APP_NET).catch(() => {});
}
async function restoreLink() {
  if (linked || !canLink() || !store.get(LINK_KEY)) return;
  const { provider } = await linkService();
  if (linked) return;
  if (provider.session) setLinked(provider); else store.set(LINK_KEY, null);
}
async function unlinkWallet() {
  const provider = linked;
  if (!provider) return;
  setLinked(null);
  await provider.disconnect().catch(() => {});
}

/* ---- errors in plain words */
const VAULT_ERRORS = {
  NotOwner: 'Only the vault owner can do this. Switch to the owner account in your wallet.',
  VaultPaused: 'The vault is paused. Resume it first.',
  AgentInactive: 'This agent key is not active, or the request was made before the key was revoked.',
  AgentExpired: 'This agent key has expired.',
  PayeeNotAllowed: 'That payee is not approved.',
  ZeroAmount: 'Enter an amount above zero.',
  OverPaymentLimit: 'The amount is above this agent’s limit for a single payment.',
  OverDailyLimit: 'This would pass the agent’s limit for today.',
  OverPayeeLimit: 'This would pass the daily limit set for this payee.',
  NotApprover: 'Below the two-person threshold only the owner approves. Switch to the owner account.',
  InsufficientBalance: 'The vault does not hold enough for this payment.',
  NotPending: 'This request is no longer waiting.',
  TextTooLong: 'The name or note is too long.',
  BadLimits: 'Check the limits. The single-payment cap must be above zero, the daily cap at least as large, and any expiry in the future.',
  BadAddress: 'That address cannot be used here. An agent needs its own key, different from the owner, and a payee cannot be the vault or its token.',
  TooManyWaiting: 'This agent already has 10 requests waiting. Approve or reject some first.',
  TransferFailed: 'The transfer was refused by the receiving address or the token.',
  Reentrancy: 'Blocked for safety.'
};
function revertName(error) {
  for (let e = error, i = 0; e && i < 10; e = e.cause || e.error || e.data?.originalError, i++) {
    for (const d of [e.data, e.data?.data, e.data?.originalError?.data]) {
      if (typeof d === 'string' && /^0x[0-9a-fA-F]{8}/.test(d)) {
        try { return VIEM.decodeErrorResult({ abi: VAULT.abi, data: d }).errorName; } catch (x) { /* not one of ours */ }
      }
    }
  }
  return null;
}
function explain(e) {
  if (e && e.message === 'NO_WALLET') return 'No wallet was found in this browser.';
  if (e && e.plain) return e.message;
  if (e && e.message === 'WINDOW_CLOSED') return 'The wallet window was closed before a wallet connected.';
  if (/origin not allowed|unauthorized: |invalid (project ?id|key)|project not found/i.test(e?.message || '')) return 'The wallet service refused this site. Check the Project ID in config.js and the allowed domain in the Reown dashboard.';
  if (/proposal expired|pairing expired/i.test(e?.message || '')) return 'The connection request expired. Tap “Connect wallet” to try again.';
  const code = e?.code ?? e?.data?.originalError?.code;
  if (code === 4001 || /user (rejected|denied)/i.test(e?.message || '')) return 'You cancelled the request in your wallet.';
  if (code === -32002) return 'Your wallet already has a request open. Check the wallet app.';
  const name = revertName(e);
  if (name && VAULT_ERRORS[name]) return VAULT_ERRORS[name];
  if (/insufficient funds/i.test(`${e?.message} ${e?.data?.message}`)) return 'Your account does not have enough ETH for the amount and the network fee.';
  return 'The request failed: ' + String(e?.data?.message || e?.message || 'unknown error').slice(0, 180);
}
const plainError = text => Object.assign(new Error(text), { plain: true });

/* ---- vault reads and writes */
const encode = (fn, args = []) => VIEM.encodeFunctionData({ abi: VAULT.abi, functionName: fn, args });
async function vaultRead(address, fn, args = []) {
  const data = await ask('eth_call', [{ to: address, data: encode(fn, args) }, 'latest']);
  return VIEM.decodeFunctionResult({ abi: VAULT.abi, functionName: fn, data });
}
/* the few token functions the app uses: reading a balance and the number of decimals, and the owner's own deposit */
const TOKEN_ABI = [
  { type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'holder', type: 'address' }], outputs: [{ name: '', type: 'uint256' }] },
  { type: 'function', name: 'decimals', stateMutability: 'view', inputs: [], outputs: [{ name: '', type: 'uint8' }] },
  { type: 'function', name: 'transfer', stateMutability: 'nonpayable', inputs: [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [{ name: '', type: 'bool' }] }
];
async function tokenRead(token, fn, args = []) {
  const data = await ask('eth_call', [{ to: token, data: VIEM.encodeFunctionData({ abi: TOKEN_ABI, functionName: fn, args }) }, 'latest']);
  return VIEM.decodeFunctionResult({ abi: TOKEN_ABI, functionName: fn, data });
}
async function tokenHeld(token, holder) {
  const code = String(await ask('eth_getCode', [token, 'latest']));
  if (code === '0x' || code === '0x0') throw plainError('That address is not a token contract on this network.');
  try { return await tokenRead(token, 'balanceOf', [holder]); }
  catch (e) { throw plainError('Could not read a token balance at that address.'); }
}
/* Which Loomgate vault is at this address: 'eth', 'usdg', 'loom', 'other' (a token vault for some other token) or null.
   The code must be exactly one of the two contracts; only the owner and the token may differ. */
const KIND_VERSION = new Map();            // vault address → contract version, filled by vaultKind
async function vaultKind(address) {
  const code = String(await ask('eth_getCode', [address, 'latest'])).toLowerCase();
  const is = art => {
    const want = art.deployedBytecode.toLowerCase();
    if (code.length !== want.length) return false;
    const mask = hex => { const a = hex.split(''); art.immutables.forEach(({ start, length }) => { for (let i = 2 + start * 2; i < 2 + (start + length) * 2; i++) a[i] = '0'; }); return a.join(''); };
    return mask(code) === mask(want);
  };
  const old = LEGACY_VAULTS.find(is);
  KIND_VERSION.set(address.toLowerCase(), old ? old.version : '0.5');
  if (is(VAULT) || (old && old.kind === 'eth')) return 'eth';
  if (!is(TOKEN_VAULT) && !(old && old.kind === 'token')) { KIND_VERSION.delete(address.toLowerCase()); return null; }
  const data = await ask('eth_call', [{ to: address, data: VIEM.encodeFunctionData({ abi: TOKEN_VAULT.abi, functionName: 'token' }) }, 'latest']);
  const token = VIEM.decodeFunctionResult({ abi: TOKEN_VAULT.abi, functionName: 'token', data });
  return Object.keys(TOKENS).find(k => TOKENS[k].address().toLowerCase() === token.toLowerCase()) || 'other';
}
async function waitReceipt(hash, onTick) {
  for (let i = 0; i < 120; i++) {
    const r = await ask('eth_getTransactionReceipt', [hash]).catch(() => null);
    if (r) return r;
    if (onTick) onTick(i);
    await new Promise(ok => setTimeout(ok, i < 10 ? 700 : 2000));
  }
  throw plainError('Still waiting for the network. Check the transaction on the explorer before trying again.');
}
/* ---- gas: the site works out the limit itself. Some wallets guess far too low (1,200,000 for a new vault, which needs
   more than twice that), and a transaction that runs out of gas fails and still costs its fee. */
async function gasNeeded(tx, creates) {
  let need = BigInt(await ask('eth_estimateGas', [tx]));
  /* a new contract can never cost less than this: the creation itself plus 200 gas for every byte of code it stores */
  if (!tx.to) { const least = 53000n + 200n * BigInt((creates.deployedBytecode.length - 2) / 2); if (need < least) need = least + least / 8n; }
  return need;
}
const gasText = n => Number(n).toLocaleString('en-US');
/* why a mined transaction failed, as far as the network can tell */
async function whyFailed(hash, receipt, need, limit) {
  const sent = await ask('eth_getTransactionByHash', [hash]).catch(() => null);
  const had = sent && sent.gas ? BigInt(sent.gas) : null;
  if (had !== null && had < need && BigInt(receipt.gasUsed) >= had)
    return `It ran out of gas: your wallet sent it with a gas limit of ${gasText(had)}, and it needs about ${gasText(need)}. Set the gas limit to ${gasText(limit)} in your wallet. If it has no such setting, connect it another way or use a different wallet.`;
  return 'The network rejected the transaction. See it on the explorer for details.';
}
/* every write: right network, dry run first so a refusal shows its reason, then the wallet signs */
async function transact({ from, to, data, value, creates = VAULT }, onSent) {
  const chain = Number(await ask('eth_chainId'));
  if (chain !== APP_NET.id) throw plainError(`Switch your wallet to ${APP_NET.name} first.`);
  const current = (await ask('eth_accounts'))[0];
  if (!current || current.toLowerCase() !== from.toLowerCase()) throw plainError('The account in your wallet changed. Check it and try again.');
  const tx = { from, ...(to ? { to } : {}), ...(data ? { data } : {}), ...(value ? { value: VIEM.numberToHex(value) } : {}) };
  if (to && data) await ask('eth_call', [tx, 'latest']);
  const need = await gasNeeded(tx, creates), limit = need + need / 4n;        // a quarter in reserve; unused gas is not charged
  const request = { ...tx, gas: VIEM.numberToHex(limit) };
  if (linked) request.gasLimit = request.gas;                         // some wallet apps read the limit under this name
  const hash = await ask('eth_sendTransaction', [request]);
  if (onSent) onSent(hash);
  const receipt = await waitReceipt(hash);
  if (Number(receipt.status) !== 1) throw plainError(await whyFailed(hash, receipt, need, limit));
  return receipt;
}
