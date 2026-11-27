/* ---------------------------------------------------------------- Robinhood Chain
   Network details as published in Robinhood Chain's own documentation. The app
   works with real ETH on mainnet. The vault contract has NOT had an independent
   audit, and the app says so before money goes in.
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
    explorer: 'https://robinhoodchain.blockscout.com' }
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

/* ---- wallet (EIP-1193, with EIP-6963 discovery as a fallback) */
let announced = null;
addEventListener('eip6963:announceProvider', e => { if (!announced && e.detail && e.detail.provider) announced = e.detail.provider; });
try { dispatchEvent(new Event('eip6963:requestProvider')); } catch (e) { /* older browser */ }
const wallet = () => window.ethereum || announced;
const ask = (method, params) => {
  const w = wallet();
  if (!w) return Promise.reject(new Error('NO_WALLET'));
  return w.request(params === undefined ? { method } : { method, params });
};

async function switchNetwork(net) {
  try { await ask('wallet_switchEthereumChain', [{ chainId: net.hex }]); }
  catch (e) {
    const code = e && (e.code ?? e.data?.originalError?.code);
    const unknown = code === 4902 || e?.data?.originalError?.code === 4902 || /unrecognized|not (been )?added|unknown chain|4902/i.test(e?.message || '');
    if (!unknown) throw e;
    await ask('wallet_addEthereumChain', [{ chainId: net.hex, chainName: net.name, nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: [net.publicRpc], blockExplorerUrls: [net.explorer] }]);
    const now = await ask('eth_chainId');
    if (Number(now) !== net.id) await ask('wallet_switchEthereumChain', [{ chainId: net.hex }]);
  }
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
  InsufficientBalance: 'The vault does not hold enough ETH.',
  NotPending: 'This request is no longer waiting.',
  TextTooLong: 'The name or note is too long.',
  BadLimits: 'Check the limits. The single-payment cap must be above zero, the daily cap at least as large, and any expiry in the future.',
  BadAddress: 'That address cannot be used here. An agent needs its own key, different from the owner.',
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
/* only used to read how much of a mistakenly sent token the vault holds */
const TOKEN_ABI = [{ type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'holder', type: 'address' }], outputs: [{ name: '', type: 'uint256' }] }];
async function tokenHeld(token, holder) {
  const code = String(await ask('eth_getCode', [token, 'latest']));
  if (code === '0x' || code === '0x0') throw plainError('That address is not a token contract on this network.');
  try {
    const data = await ask('eth_call', [{ to: token, data: VIEM.encodeFunctionData({ abi: TOKEN_ABI, functionName: 'balanceOf', args: [holder] }) }, 'latest']);
    return VIEM.decodeFunctionResult({ abi: TOKEN_ABI, functionName: 'balanceOf', data });
  } catch (e) { throw plainError('Could not read a token balance at that address.'); }
}
/* is the code at this address really this vault? (the owner address is the only part allowed to differ) */
async function isLoomgateVault(address) {
  const code = String(await ask('eth_getCode', [address, 'latest'])).toLowerCase();
  const want = VAULT.deployedBytecode.toLowerCase();
  if (code.length !== want.length) return false;
  const mask = hex => { const a = hex.split(''); VAULT.immutables.forEach(({ start, length }) => { for (let i = 2 + start * 2; i < 2 + (start + length) * 2; i++) a[i] = '0'; }); return a.join(''); };
  return mask(code) === mask(want);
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
/* every write: right network, dry run first so a refusal shows its reason, then the wallet signs */
async function transact({ from, to, data, value }, onSent) {
  const chain = Number(await ask('eth_chainId'));
  if (chain !== APP_NET.id) throw plainError(`Switch your wallet to ${APP_NET.name} first.`);
  const current = (await ask('eth_accounts'))[0];
  if (!current || current.toLowerCase() !== from.toLowerCase()) throw plainError('The account in your wallet changed. Check it and try again.');
  const tx = { from, ...(to ? { to } : {}), ...(data ? { data } : {}), ...(value ? { value: VIEM.numberToHex(value) } : {}) };
  if (to && data) await ask('eth_call', [tx, 'latest']);
  const hash = await ask('eth_sendTransaction', [tx]);
  if (onSent) onSent(hash);
  const receipt = await waitReceipt(hash);
  if (Number(receipt.status) !== 1) throw plainError('The network rejected the transaction. See it on the explorer for details.');
  return receipt;
}
