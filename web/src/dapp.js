/* ---------------------------------------------------------------- shared bits for the app pages */
/* the currencies a vault can hold: ETH, or one token fixed when the vault is made. A token's decimals are read from the token itself. */
const ETH_UNIT = { key: 'eth', symbol: 'ETH', decimals: 18, example: '0.01' };
const TOKENS = {
  usdg: { address: () => APP_NET.usdg, symbol: 'USDG', label: 'USDG (dollar stablecoin)', example: '5',
    about: link => `This vault pays in ${link}, issued by Paxos, which can pause transfers or freeze addresses.`,
    refused: 'USDG refused this transfer. Its issuer can pause transfers or freeze addresses.' },
  loom: { address: () => APP_NET.loom, symbol: 'LOOM', label: '$LOOM (Loomgate token)', example: '100',
    about: link => `This vault pays in ${link}, the Loomgate token. Its price can change a lot, so a limit set in LOOM can be worth more or less tomorrow. Payees must accept LOOM.`,
    refused: 'The LOOM token refused this transfer.' }
};
const isToken = key => Object.prototype.hasOwnProperty.call(TOKENS, key);
/* starting points for a new agent, per vault currency: [per payment, per day, ask me above, days until the key expires]. Example figures, not advice. */
const TEMPLATES = [
  ['research', 'Research: small, frequent purchases', { eth: ['0.005', '0.02', '0.004', '30'], usdg: ['5', '20', '4', '30'], loom: ['500', '2000', '400', '30'] }],
  ['compute', 'Compute: larger, fewer purchases', { eth: ['0.05', '0.1', '0.02', '30'], usdg: ['50', '100', '20', '30'], loom: ['5000', '10000', '2000', '30'] }],
  ['strict', 'Strict: every payment waits for me', { eth: ['0.01', '0.05', '0', '14'], usdg: ['10', '50', '0', '14'], loom: ['1000', '5000', '0', '14'] }]
];
/* the verified payee directory lives in config.js (verifiedPayees). Entries with a malformed address are left out. */
const directory = () => (Array.isArray(CONFIG.verifiedPayees) ? CONFIG.verifiedPayees : [])
  .filter(p => p && typeof p.name === 'string' && VIEM.isAddress(String(p.address || '')))
  .map(p => ({ name: clean(p.name).trim().slice(0, 40), address: VIEM.getAddress(p.address), category: clean(p.category || '').trim(), url: /^https:\/\//.test(p.url || '') ? p.url : '' }));
/* names and notes come from the chain and may be hostile: strip invisible and direction-changing characters, then escape */
const clean = s => String(s).replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, '');
const safe = s => esc(clean(s));
const shortAddr = a => `${a.slice(0, 6)}…${a.slice(-4)}`;
const eth = wei => VIEM.formatEther(wei);                               // always exact: people approve these figures
const unit = () => (D.data && D.data.unit) || ETH_UNIT;                  // the open vault’s currency
const amt = v => VIEM.formatUnits(v, unit().decimals);                    // an amount in that currency, also exact
const same = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
const when = secs => new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(Number(secs) * 1000));
function parseAmount(v, name, zeroOk, u = unit()) {
  const s = String(v || '').trim().replace(',', '.');
  /* more decimals than the currency has would be rounded silently, so they are refused */
  if (!new RegExp(`^\\d{1,12}(\\.\\d{1,${u.decimals}})?$`).test(s)) throw plainError(`${name}: enter an amount in ${u.symbol}, for example ${u.example}.`);
  const value = VIEM.parseUnits(s, u.decimals);
  if (!zeroOk && value === 0n) throw plainError(`${name}: the amount must be above zero.`);
  return value;
}
function parseAddress(v, name) {
  const s = String(v || '').trim();
  if (!VIEM.isAddress(s)) throw plainError(`${name}: that is not a valid address. Paste it again and check every character.`);
  return VIEM.getAddress(s);
}
const textBytes = s => new TextEncoder().encode(s).length;
const addrLink = (a, net = APP_NET) => `<a class="u mono" href="${net.explorer}/address/${a}" target="_blank" rel="noopener">${shortAddr(a)}</a>`;
const copyBtn = (value, text = 'Copy') => `<button type="button" class="mini" data-copytext="${esc(value)}"><span>${text}</span></button>`;
const codeBlock = s => `<div class="code rv"><button type="button" data-copy>Copy</button><pre><code>${esc(s)}</code></pre></div>`;
const STATUS = ['Waiting', 'Paid', 'Rejected'];
const badge = (text, tone) => `<span class="badge ${tone || text.toLowerCase()}">${text}</span>`;
const riskNote = () => `<p class="beta"><b>Not yet audited.</b> An independent audit is on the roadmap. Try the simulator first, then start with a small amount.</p>`;
const appBtn = (text = 'Open the app') => `<a class="btn" href="#/app">${text}</a>`;

/* ---------------------------------------------------------------- live network status */
function liveCard(key) {
  const n = NETS[key];
  return `<div class="live rv" data-live="${key}">
    <div class="live-h"><span class="live-dot"></span><b>${n.name}</b><em data-f="state">Connecting…</em></div>
    <dl><div><dt>Latest block</dt><dd data-f="block">—</dd></div><div><dt>Gas price</dt><dd data-f="gas">—</dd></div><div><dt>Chain ID</dt><dd data-f="chain">${n.id}</dd></div></dl>
    <p class="live-info" data-f="info">Asking a public endpoint…</p>
    <div class="live-f"><a class="more" href="${n.explorer}" target="_blank" rel="noopener">Open the explorer <b>+</b></a><button type="button" class="mini" data-retry hidden><span>Try again</span></button></div></div>`;
}
/* some file previews forbid every network request; the browser reports that, so the card can say so */
let netBlocked = false;
addEventListener('securitypolicyviolation', e => { if (String(e.effectiveDirective || e.violatedDirective).startsWith('connect-src')) netBlocked = true; });
const lastGood = {};                                    // network → position of the source that answered last
async function readChain(net) {
  const first = lastGood[net.key] || 0;
  for (let k = 0; k < net.sources.length; k++) {
    const i = (first + k) % net.sources.length, [name, url] = net.sources[i];
    try {
      const [block, gas, chain] = await Promise.all([rpc(url, 'eth_blockNumber'), rpc(url, 'eth_gasPrice'), rpc(url, 'eth_chainId')]);
      if (Number(chain) !== net.id || !(Number(block) > 0) || !(Number(gas) >= 0)) throw new Error('unexpected answer');
      lastGood[net.key] = i;
      return { name, block: Number(block), gas: Number(gas), chain: Number(chain) };
    } catch (e) { if (netBlocked) break; }
  }
  throw new Error('no source answered');
}
const LIVE_EVERY = 4000;
function liveStatus() {
  const cardsOnPage = $$('[data-live]'); if (!cardsOnPage.length) return;
  let alive = true; const timers = [], retries = [];
  cardsOnPage.forEach((el, i) => {
    const net = NETS[el.dataset.live], f = k => $(`[data-f="${k}"]`, el), again = $('[data-retry]', el);
    let seen = '', busy = false;
    const show = (mode, state, info) => {
      el.className = 'live in rv ' + mode;
      f('state').textContent = state; f('info').textContent = info; again.hidden = mode !== 'off';
    };
    const poll = async () => {
      if (!alive || busy) return;
      clearTimeout(timers[i]);
      const r = el.getBoundingClientRect(), near = r.bottom > -200 && r.top < innerHeight + 200;
      if (near && !document.hidden) {
        busy = true;
        try {
          const d = await readChain(net);
          if (!alive) return;
          seen = new Date().toLocaleTimeString('en-GB');
          f('block').textContent = d.block.toLocaleString('en-US');
          f('gas').textContent = `${(d.gas / 1e9).toLocaleString('en-US', { maximumSignificantDigits: 3 })} gwei`;
          f('chain').textContent = d.chain;
          show('on', 'Live', `Updated ${seen} · source: ${d.name}`);
        } catch (e) {
          await new Promise(r => setTimeout(r, 80));   // the browser reports a blocked connection just after the request fails
          if (!alive) return;
          if (netBlocked) show('off', 'Blocked here', 'This preview does not allow network connections. Open the site from its web address in a browser to see live figures.');
          else if (seen) show('off', 'Reconnecting…', `Showing the figures from ${seen}.`);
          else if (navigator.onLine === false) show('off', 'Offline', 'This device has no internet connection.');
          else show('off', 'Not connected', 'No public endpoint answered. Check your connection. File previews inside other apps can also block it.');
        } finally { busy = false; }
      }
      if (alive) timers[i] = setTimeout(poll, near ? LIVE_EVERY : 1500);
    };
    const retry = () => {                              // stays on “Connecting” long enough to be seen
      show('', 'Connecting…', 'Asking a public endpoint…');
      if (!busy) { clearTimeout(timers[i]); timers[i] = setTimeout(poll, 600); }
    };
    again.addEventListener('click', retry);
    retries.push(() => again.removeEventListener('click', retry));
    poll();
  });
  cleanups.push(() => { alive = false; timers.forEach(clearTimeout); retries.forEach(f => f()); });
}

/* ---------------------------------------------------------------- APP (dashboard) */
const memory = {                                                       // the saved vault, kept under its chain ID
  get() { const v = store.get(`loomgate.vault.${APP_NET.id}`); return v && VIEM.isAddress(v) ? v : null; },
  set(v) { store.set(`loomgate.vault.${APP_NET.id}`, v); }
};
/* asked before money goes IN. Taking money out, pausing and revoking are never held back. */
const ACK_KEY = 'loomgate.ack.v2';
const needsAck = () => store.get(ACK_KEY) !== 'yes';
const ackBox = () => needsAck() ? '<label class="tick ack"><input type="checkbox" name="ack"><span>I understand that this contract has not been audited, that real funds can be lost, and that nobody can get them back for me.</span></label>' : '';
const checkAck = v => { if (needsAck() && !v.ack) throw plainError('Tick the box to confirm that you understand the risk.'); };
const keepAck = v => { if (v.ack) store.set(ACK_KEY, 'yes'); };
const D = { account: null, chain: null, gas: 0n, vault: null, data: null, currency: 'eth', tab: 'overview', note: null, busy: null, edit: null, armed: null, stuck: false, sig: '', seq: 0, loadError: '' };
const role = () => !D.data || !D.account ? 'viewer' : same(D.account, D.data.owner) ? 'owner' : D.data.co && same(D.account, D.data.co.address) ? 'co' : D.data.agents.some(a => same(a.address, D.account) && a.active) ? 'agent' : 'viewer';
const onRightChain = () => D.chain === APP_NET.id;

function appPage() {
  const html = `
  <section class="wrap page-hero app-hero">
    <p class="eyebrow enter">App · Robinhood Chain</p>
    <h1 class="enter" style="--d:90ms">Your spending vault</h1>
    <p class="lead enter" style="--d:180ms">Create a vault, give an agent its own key and decide what it may pay. Your wallet signs every owner action.</p>
  </section>
  <section class="wrap app" id="dapp" aria-live="polite"></section>
  <section class="sec wrap">${label('Before you start', ['First vault guide', '#/guides/first-vault'])}${cards([['01', 'A wallet', 'One that can add a custom EVM network. It shows you each transaction before you sign.'], ['02', 'ETH for fees', 'Network fees are paid in ETH on Robinhood Chain, so each account that sends a transaction needs a little.'], ['03', 'A small first budget', 'One agent, one payee and low limits. Widen them once the history looks right.']], 'three')}
    <div class="right two-links"><a class="more" href="#/simulator">Try the simulator <b>+</b></a><a class="more" href="#/network">Network details <b>+</b></a></div></section>`;
  return { html, title: 'App', desc: 'Create and manage a spending vault for AI agents on Robinhood Chain.' };
}

const netWarn = () => '<p class="beta netwarn"><b>Mainnet, real funds.</b> The vault contracts are not independently audited yet, so start with a small amount.</p>';
function panel(n, title, body, done) {
  return `<div class="panel${done ? ' done' : ''}"><div class="panel-n">${done ? ic('check') : n}</div><div class="panel-b"><h3>${title}</h3>${body}</div></div>`;
}
const field = (name, text, attrs = '', hint = '') => `<label class="f"><span>${text}</span><input name="${name}" autocomplete="off" autocapitalize="off" spellcheck="false" ${attrs}>${hint ? `<small>${hint}</small>` : ''}</label>`;
const amountField = (name, text, hint = '', value = '') => field(name, text, `inputmode="decimal" placeholder="${unit().example}"${value !== '' ? ` value="${esc(value)}"` : ''}`, hint);
const actBtn = (act, text, cls = '', extra = '') => `<button type="button" class="btn ${cls}" data-act="${act}" ${extra}${D.busy ? ' disabled' : ''}>${text}</button>`;
const submitBtn = (text, cls = '') => `<button type="submit" class="btn ${cls}"${D.busy ? ' disabled' : ''}>${text}</button>`;

/* hand the page to a wallet app’s own browser (this needs a public https address) */
const onPhone = () => window.matchMedia('(pointer: coarse)').matches;
const publicPage = () => location.protocol === 'https:' && window.top === window.self && !/^(localhost$|127\.|\[)/.test(location.hostname);
function walletLinks() {
  if (!onPhone() || !publicPage()) return '';
  /* the website package has app.html, which opens straight on the app */
  const url = new URL(window.SITE_CONFIG ? 'app.html' : location.pathname, location.href).href;
  const link = (href, text, cls) => `<a class="btn small ${cls}" href="${esc(href)}" target="_blank" rel="noopener">${text}</a>`;
  return `<div class="wallets">${link('https://link.metamask.io/dapp/' + url.replace(/^https:\/\//, ''), 'Open in MetaMask', '')}${link('https://link.trustwallet.com/open_url?coin_id=60&url=' + encodeURIComponent(url), 'Open in Trust Wallet', 'ghost')}</div>`;
}
function noWalletHtml() {
  const links = walletLinks();
  const advice = links ? 'Open this page in your wallet app:' : onPhone() ? 'Open this page inside your wallet app’s own browser.'
    : 'Install a wallet extension that supports custom EVM networks. On a phone, open this page inside your wallet app’s own browser.';
  return `<p>No wallet was found in this browser. ${advice}</p>${links}${links ? '<p class="muted">Another wallet? Copy the link and paste it into its browser.</p>' : ''}<div class="row">${copyBtn(location.href, 'Copy page link')}<a class="more" href="#/simulator">Use the simulator instead <b>+</b></a></div>`;
}

const tokenLink = key => `<a class="u" href="${APP_NET.explorer}/token/${TOKENS[key].address()}" target="_blank" rel="noopener">${TOKENS[key].symbol}</a>`;
/* a new vault holds one currency, chosen here. A token vault is funded after it exists, with an ordinary token transfer. */
function deployForm() {
  const tok = isToken(D.currency) ? D.currency : null;
  const opt = (value, text) => `<option value="${value}"${(tok || 'eth') === value ? ' selected' : ''}>${text}</option>`;
  return `<form data-form="deploy" class="inline"><label class="f"><span>Vault currency</span><select name="currency">${opt('eth', 'ETH')}${Object.keys(TOKENS).map(k => opt(k, TOKENS[k].label)).join('')}</select></label>
    ${tok ? `<p class="muted">${TOKENS[tok].about(tokenLink(tok))} Deposit it after the vault is created. Network fees are still paid in ETH.</p>`
      : amountField('amount', 'First deposit (optional)', 'Real ETH to put in the new vault. Start small.')}${ackBox()}${submitBtn('Create a vault')}</form>`;
}

/* shown when a network change did not go through */
function networkHelp() {
  const n = APP_NET;
  return `<div class="nethelp"><p>No request in your wallet? Change the network inside the wallet: open its network list and choose <b>${n.name}</b>. Not in the list? Add it with these details.</p>
    <p class="kv"><span>Chain ID</span> <b>${n.id}</b> ${copyBtn(String(n.id))}</p>
    <p class="kv"><span>RPC</span> <code>${n.publicRpc}</code> ${copyBtn(n.publicRpc)}</p>
    <p class="kv"><span>Currency</span> <b>ETH</b></p>
    <div class="row">${actBtn('add-net', 'Add the network', 'ghost small')}${actBtn('recheck', 'Check again', 'ghost small')}</div></div>`;
}
function walletHtml() {
  const link = canLink();
  if (D.account) {
    const fees = onRightChain() ? `<p class="kv"><span>For fees</span> <b>${eth(D.gas).replace(/(\.\d{6})\d+/, '$1')} ETH</b></p>` : '';
    const others = link ? `<div class="row">${actBtn('link', 'Use another wallet', 'ghost small')}${linked ? actBtn('unlink', 'Disconnect', 'ghost small') : ''}</div>` : onRightChain() ? '' : otherApps();
    return `<p class="kv"><span>Account</span> ${addrLink(D.account)} ${copyBtn(D.account)}</p>${fees}${others}`;
  }
  const intro = '<p>Connecting shares your public address with this page. Nothing is signed.</p>';
  if (link) return `${intro}<div class="row">${actBtn('link', 'Connect wallet')}${injected() ? actBtn('connect', 'Use this browser’s wallet', 'ghost') : ''}</div>`;
  if (wallet()) return `${intro}<div class="row">${actBtn('connect', 'Connect wallet')}</div>${otherApps()}`;
  return noWalletHtml();
}
/* without a Project ID, another wallet is reached by opening this page inside its app */
function otherApps() {
  const links = walletLinks();
  return links ? `<div class="others"><p class="muted">Another wallet? Open this page in its app, or copy the link into its browser.</p>${links}<div class="row">${copyBtn(location.href, 'Copy page link')}</div></div>` : '';
}

function stepsHtml() {
  const p1 = walletHtml();
  const p2 = !D.account ? '<p class="muted">Connect a wallet first.</p>'
    : onRightChain() ? `<p class="kv"><span>Connected to</span> <b>${APP_NET.name}</b> · chain ${APP_NET.id}</p>`
      : `<p>Your wallet is on another network.</p><div class="row">${actBtn('switch', `Switch to ${APP_NET.name}`)}</div>${D.stuck ? networkHelp() : ''}`;
  const ready = D.account && onRightChain();
  const p3 = !ready ? `<p class="muted">Connect to ${APP_NET.name} first.</p>`
    : D.vault && D.data ? `<p class="kv"><span>Vault</span> ${addrLink(D.vault)} ${copyBtn(D.vault)}</p><div class="row">${actBtn('forget', 'Use another vault', 'ghost small')}</div>`
      : D.vault && !D.loadError ? '<p class="muted">Loading the vault…</p>'
        : `${D.loadError ? `<p class="warn">${safe(D.loadError)}</p><div class="row">${actBtn('retry', 'Try again', 'ghost small')}${actBtn('forget', 'Clear saved vault', 'ghost small')}</div>` : ''}
          ${deployForm()}
          <div class="or">or</div>
          <form data-form="open" class="inline">${field('address', 'Open an existing vault', 'placeholder="0x…"')}${submitBtn('Open', 'ghost')}</form>`;
  return `<div class="setup">${panel(1, 'Wallet', p1, !!D.account)}${panel(2, 'Network', p2, !!ready)}${panel(3, 'Vault', p3, !!(ready && D.data))}</div>`;
}

const agentName = a => { const x = D.data.agents.find(g => same(g.address, a)); return x && clean(x.name) ? safe(x.name) : shortAddr(a); };
const payeeName = a => { const x = D.data.payees.find(g => same(g.address, a)); return x && clean(x.name) ? safe(x.name) : shortAddr(a); };
const agentState = a => !a.active ? ['Revoked', 'rejected'] : a.expiresAt && Number(a.expiresAt) <= D.data.time ? ['Expired', 'rejected'] : ['Active', 'paid'];

const signedByMe = r => { const s = D.data.approvals[r.id]; return !!(s && s.needsTwo && (role() === 'co' ? s.byCo : s.byOwner)); };
const signLabel = r => { const s = D.data.approvals[r.id]; if (!s || !s.needsTwo) return 'Approve and pay'; const mine = role() === 'co' ? s.byCo : s.byOwner, other = role() === 'co' ? s.byOwner : s.byCo;
  return mine ? 'Signed: waiting for the other' : other ? 'Sign and pay' : 'Sign (1 of 2)'; };
function requestRow(r, actions) {
  const a = D.data.agents.find(g => same(g.address, r.agent));
  const dead = r.status === 0 && (!a || !a.active || a.epoch !== r.agentEpoch);
  return `<li class="req">
    <div class="req-h"><b class="amt">${amt(r.amount)} ${unit().symbol}</b>${badge(STATUS[r.status], dead ? 'rejected' : ['waiting', 'paid', 'rejected'][r.status])}</div>
    <p><span>${agentName(r.agent)}</span> → <span>${payeeName(r.payee)}</span> ${addrLink(r.payee)}</p>
    ${clean(r.memo) ? `<p class="memo">“${safe(r.memo)}”<small>Note written by the agent</small></p>` : ''}
    <p class="muted">#${r.id} · ${when(r.createdAt)}</p>
    ${r.status === 0 && D.data.approvals[r.id] && D.data.approvals[r.id].needsTwo ? `<p class="kv"><span>Two signatures</span> Owner ${D.data.approvals[r.id].byOwner ? '✓ signed' : '· waiting'} &nbsp; Co-approver ${D.data.approvals[r.id].byCo ? '✓ signed' : '· waiting'}</p>` : ''}
    ${actions ? `${dead ? '<p class="warn">The agent key was revoked after this request. It can only be rejected.</p>' : ''}
      <div class="row">${dead || (role() === 'co' && !(D.data.approvals[r.id] && D.data.approvals[r.id].needsTwo)) ? '' : actBtn('approve', signLabel(r), 'small', `data-id="${r.id}"${signedByMe(r) ? ' disabled' : ''}`)}${actBtn('reject', 'Reject', 'ghost small', `data-id="${r.id}"`)}</div>` : ''}
  </li>`;
}

function tabOverview(own) {
  const d = D.data, u = unit(), usd = isToken(u.key);
  return `
    <div class="stats">
      <div><span>Vault balance</span><b>${amt(d.balance)}</b><em>${u.symbol}</em></div>
      <div><span>Status</span><b>${d.paused ? 'Paused' : 'Active'}</b><em>${d.paused ? 'No payment can leave' : 'Rules apply'}</em></div>
      <div><span>Waiting for you</span><b>${d.pending.length}</b><em>${d.pending.length === 1 ? 'request' : 'requests'}</em></div>
    </div>
    <p class="kv"><span>Owner</span> ${addrLink(d.owner)}${own ? ' (you)' : ''}</p>
    <p class="kv"><span>Currency</span> <b>${usd ? tokenLink(u.key) : 'ETH'}</b></p>
    ${own ? `
    <div class="grid2">
      <form data-form="deposit" class="box">${amountField('amount', 'Deposit into the vault', usd ? `Your account holds ${amt(d.mine)} ${u.symbol}. Start small.` : 'Real ETH. Start small.')}${ackBox()}${submitBtn('Deposit')}</form>
      <form data-form="withdraw" class="box">${amountField('amount', 'Withdraw to your wallet')}${submitBtn('Withdraw', 'ghost')}</form>
    </div>
    <div class="box"><h4>Emergency stop</h4><p>${d.paused ? 'The vault is paused. Agents cannot pay and nothing can be approved.' : 'Pausing stops every new payment at once, including approvals. You can still withdraw.'}</p>
      <div class="row">${actBtn('pause', d.paused ? 'Resume payments' : 'Pause all payments', d.paused ? '' : 'danger', `data-value="${d.paused ? 0 : 1}"`)}</div></div>` : ''}
    ${d.v05 ? `<div class="box"><h4>Two-person approval</h4><p>${d.co && d.co.address ? `On. Payments above <b>${amt(d.co.above)} ${u.symbol}</b> wait for you and the co-approver ${addrLink(d.co.address)}. Both must sign before anything is paid.` : 'Off. Name a second person, for example whoever handles finance, and payments above an amount you choose will need both of you to sign.'}</p>
      ${own ? `<form data-form="co" class="inline">${field('address', 'Co-approver address', 'placeholder="0x… (leave empty to turn off)"', 'A separate wallet held by another person. Never an agent key, never yours.')}${amountField('above', 'Needs two signatures above', 'Changing either value voids signatures already given.')}${submitBtn(d.co && d.co.address ? 'Save' : 'Turn on', 'ghost')}</form>` : ''}</div>`
      : own ? '<div class="box"><h4>Newer features</h4><p class="muted">This vault uses contract v0.4. Per-payee caps and two-person approval need a vault made with the current contract.</p></div>' : ''}
    <div class="box"><h4>Connect an agent</h4><p>The agent connector needs the network and this vault address.</p>${codeBlock(`LOOMGATE_NETWORK=${APP_NET.key}\nLOOMGATE_VAULT=${D.vault}`).replace(' rv', '')}<a class="more" href="#/agents">Setup steps <b>+</b></a></div>
    ${own ? `<form data-form="rescue" class="box"><h4>Return tokens sent by mistake</h4><p>The vault pays in ${u.symbol} only. If ${usd ? 'a different' : 'a'} token was sent to it, paste the token’s contract address to move the vault’s whole balance of it to your wallet.</p>${field('token', 'Token contract address', 'placeholder="0x…"')}<div class="row">${submitBtn('Return tokens', 'ghost')}</div></form>` : ''}`;
}
function tabAgents(own) {
  const d = D.data, e = D.edit && d.agents.find(a => same(a.address, D.edit));
  const val = (w) => e ? amt(w) : '';
  return `
    ${d.agents.length ? `<ul class="cardsl">${d.agents.map(a => { const [st, tone] = agentState(a); return `<li class="req">
      <div class="req-h"><b>${clean(a.name) ? safe(a.name) : 'Unnamed agent'}</b>${badge(st, tone)}</div>
      <p>${addrLink(a.address)} ${copyBtn(a.address)}</p>
      <dl class="mini-dl"><div><dt>Per payment</dt><dd>${amt(a.perPayment)}</dd></div><div><dt>Per day</dt><dd>${amt(a.dailyLimit)}</dd></div><div><dt>Left today</dt><dd>${amt(a.remaining)}</dd></div><div><dt>Ask me above</dt><dd>${amt(a.approvalAbove)}</dd></div><div><dt>Expires</dt><dd>${a.expiresAt ? when(a.expiresAt) : 'Never'}</dd></div></dl>
      ${own ? `<div class="row">${actBtn('edit-agent', a.active ? 'Edit rules' : 'Activate again', 'ghost small', `data-address="${a.address}"`)}${a.active ? actBtn('revoke', D.armed === a.address ? 'Tap again to revoke' : 'Revoke', 'small danger', `data-address="${a.address}"`) : ''}</div>` : ''}</li>`; }).join('')}</ul>`
      : '<p class="empty-s">No agent yet.</p>'}
    ${own ? `<form data-form="agent" class="box" id="agentForm"><h4>${e ? 'Edit agent' : 'Add an agent'}</h4>
      <label class="f"><span>Start from a template</span><select name="template"><option value="">Choose a template (optional)</option>${TEMPLATES.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select><small>Fills in the limits below. Example figures, not advice: change any of them before saving.</small></label>
      ${field('address', 'Agent address', `placeholder="0x…"${e ? ` value="${e.address}" readonly` : ''}`, 'A separate account that only the agent uses. Never your own.')}
      ${field('name', 'Name', `maxlength="40" placeholder="Research agent"${e ? ` value="${safe(e.name)}"` : ''}`)}
      <div class="grid2">${amountField('per', 'Largest single payment', '', val(e && e.perPayment))}${amountField('daily', 'Largest total per day', 'Days change at 00:00 UTC.', val(e && e.dailyLimit))}</div>
      <div class="grid2">${amountField('approval', 'Ask me above', 'Payments larger than this wait. 0 means every payment waits.', val(e && e.approvalAbove))}${field('days', 'Key expires after (days)', 'inputmode="numeric" placeholder="0 = never" maxlength="4"', e ? 'Saving sets a new expiry.' : '')}</div>
      <div class="row">${submitBtn(e ? 'Save rules' : 'Add agent')}${e ? actBtn('cancel-edit', 'Cancel', 'ghost') : ''}</div></form>` : ''}`;
}
function tabPayees(own) {
  const d = D.data;
  return `
    ${d.payees.length ? `<ul class="cardsl">${d.payees.map(p => `<li class="req"><div class="req-h"><b>${clean(p.name) ? safe(p.name) : 'Unnamed payee'}</b>${badge(p.allowed ? 'Approved' : 'Blocked', p.allowed ? 'paid' : 'rejected')}</div>
      <p>${addrLink(p.address)} ${copyBtn(p.address)}</p>${d.v05 ? `<p class="kv"><span>Daily cap</span> ${p.cap ? `<b>${amt(p.cap)} ${unit().symbol}</b> · ${amt(p.left)} left today` : 'None of its own'}</p>` : ''}${own ? `<div class="row">${actBtn('payee-toggle', p.allowed ? 'Block' : 'Approve', 'ghost small', `data-address="${p.address}"`)}</div>` : ''}</li>`).join('')}</ul>`
      : '<p class="empty-s">No payee yet. Agents can only pay addresses listed here.</p>'}
    ${own ? `<form data-form="payee" class="box"><h4>Approve a payee</h4>${directory().length ? `<label class="f"><span>Pick from the verified directory</span><select name="verified"><option value="">Choose a provider (optional)</option>${directory().map((p, i) => `<option value="${i}">${safe(p.name)}${p.category ? ` · ${safe(p.category)}` : ''} · ${shortAddr(p.address)}</option>`).join('')}</select><small>Addresses checked by ${esc(CONFIG.brand)}. Still compare the address with the provider’s own site before approving.</small></label>` : ''}${field('address', 'Payee address', 'placeholder="0x…"', 'Check it carefully: payments cannot be reversed.')}${field('name', 'Name', 'maxlength="40" placeholder="Data API"')}<div class="row">${submitBtn('Approve payee')}</div></form>` : ''}
    ${own && d.v05 && d.payees.length ? `<form data-form="payee-cap" class="box"><h4>Daily cap for one payee</h4><p>The most this payee can receive per UTC day, whichever agent pays. 0 removes the cap.</p><label class="f"><span>Payee</span><select name="payee">${d.payees.map(p => `<option value="${p.address}">${safe(p.name) || shortAddr(p.address)} · ${shortAddr(p.address)}</option>`).join('')}</select></label>${amountField('cap', 'Daily cap')}<div class="row">${submitBtn('Save cap', 'ghost')}</div></form>` : ''}`;
}
function tabApprovals(own) {
  const d = D.data;
  const can = own || role() === 'co';
  return d.pending.length ? `<ul class="cardsl">${d.pending.map(r => requestRow(r, can)).join('')}</ul>${own ? '<p class="muted">Read the payee and amount before approving. The agent writes the note, so treat it as a claim.</p>' : ''}`
    : '<p class="empty-s">Nothing is waiting.</p>';
}
function tabActivity() {
  const d = D.data;
  return d.activity.length ? `<ul class="cardsl">${d.activity.map(r => requestRow(r, false)).join('')}</ul>${d.count > BigInt(d.activity.length) ? `<p class="muted">Latest ${d.activity.length} of ${d.count} requests. The explorer holds the full history.</p>` : ''}`
    : '<p class="empty-s">No requests yet.</p>';
}
/* ---- spending reports: the whole request history, read from the chain when asked for */
const REPORT_MAX = 5000;
const monthKey = secs => new Date(Number(secs) * 1000).toISOString().slice(0, 7);
const monthName = key => new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(key + '-01T00:00:00Z'));
async function loadHistory() {
  const count = D.data.count, start = count > BigInt(REPORT_MAX) ? count - BigInt(REPORT_MAX) : 0n, rows = [];
  for (let from = start; from < count; from += 100n) {
    const n = count - from < 100n ? count - from : 100n;
    const page = await vaultRead(D.vault, 'getRequests', [from, n]);
    page.forEach((r, i) => rows.push(Object.assign({}, r, { id: Number(from) + i })));
  }
  return { vault: D.vault, rows, partial: start > 0n, at: Date.now() };
}
function sumBy(rows, key) {
  const m = new Map();
  rows.forEach(r => { const k = key(r), e = m.get(k) || { paid: 0n, n: 0, rejected: 0 }; if (r.status === 1) { e.paid += r.amount; e.n++; } if (r.status === 2) e.rejected++; m.set(k, e); });
  return [...m.entries()].sort((a, b) => (b[1].paid > a[1].paid ? 1 : b[1].paid < a[1].paid ? -1 : 0));
}
function tabReports() {
  const rep = D.report && same(D.report.vault, D.vault) ? D.report : null, sym = unit().symbol;
  if (!rep) return `<div class="box"><h4>Spending reports</h4><p>Reads every payment request in this vault from the chain, then totals them by agent, by payee and by month. Nothing is sent anywhere: the report is made in your browser.</p><div class="row">${actBtn('load-report', D.data.count ? 'Build the report' : 'No requests yet', '', D.data.count ? '' : 'disabled')}</div></div>`;
  const rows = rep.rows, paid = rows.filter(r => r.status === 1);
  const total = paid.reduce((s, r) => s + r.amount, 0n), thisMonth = monthKey(Date.now() / 1000);
  const monthTotal = paid.filter(r => monthKey(r.createdAt) === thisMonth).reduce((s, r) => s + r.amount, 0n);
  const table = (title, list, label) => `<div class="box"><h4>${title}</h4>${list.length ? `<div class="rtable">${list.map(([k, e]) => `<div><span>${label(k)}</span><b>${amt(e.paid)} ${sym}</b><em>${e.n} paid${e.rejected ? ` · ${e.rejected} rejected` : ''}</em></div>`).join('')}</div>` : '<p class="muted">Nothing paid yet.</p>'}</div>`;
  return `<div class="stats"><div><span>Paid in total</span><b>${amt(total)}</b><em>${sym}</em></div><div><span>Paid this month</span><b>${amt(monthTotal)}</b><em>${sym} · ${monthName(thisMonth)}</em></div><div><span>Requests</span><b>${rows.length}</b><em>${paid.length} paid · ${rows.filter(r => r.status === 2).length} rejected · ${rows.filter(r => r.status === 0).length} waiting</em></div></div>
    <div class="row" style="margin-top:16px">${actBtn('csv', 'Download CSV')}${actBtn('load-report', 'Read again', 'ghost small')}</div>
    ${table('By agent', sumBy(rows, r => r.agent.toLowerCase()), a => agentName(a))}
    ${table('By payee', sumBy(rows, r => r.payee.toLowerCase()), a => payeeName(a))}
    ${table('By month', sumBy(rows, r => monthKey(r.createdAt)).sort((a, b) => (a[0] < b[0] ? 1 : -1)), k => monthName(k))}
    <p class="muted">Read from the chain at ${new Date(rep.at).toLocaleTimeString('en-GB')}. Totals count paid requests only, dated when the request was made.${rep.partial ? ` Only the latest ${REPORT_MAX} requests are included.` : ''}</p>`;
}
/* spreadsheet apps run cells that start with = + - @ as formulas: those get a leading apostrophe */
const csvCell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
function reportCsv() {
  const rep = D.report, sym = unit().symbol, nameOf = (list, a) => { const x = list.find(g => same(g.address, a)); return x ? clean(x.name) : ''; };
  const head = ['request_id', 'requested_utc', 'agent_name', 'agent_address', 'payee_name', 'payee_address', 'amount', 'currency', 'status', 'note'];
  const lines = rep.rows.map(r => [r.id, new Date(Number(r.createdAt) * 1000).toISOString().replace('.000Z', 'Z'), nameOf(D.data.agents, r.agent), r.agent, nameOf(D.data.payees, r.payee), r.payee, amt(r.amount), sym, ['waiting', 'paid', 'rejected'][r.status] || '', clean(r.memo)].map(csvCell).join(','));
  return [head.map(csvCell).join(','), ...lines].join('\r\n') + '\r\n';
}
function tabRequest() {
  const d = D.data, a = d.agents.find(x => same(x.address, D.account));
  if (!a) return '<p class="empty-s">Switch your wallet to an active agent account to send a request by hand.</p>';
  const list = d.payees.filter(p => p.allowed);
  return `<p class="kv"><span>You are</span> <b>${safe(a.name) || shortAddr(a.address)}</b> · ${amt(a.remaining)} ${unit().symbol} left today · single payment up to ${amt(a.perPayment)} · asks above ${amt(a.approvalAbove)}</p>
    ${list.length ? `<form data-form="request" class="box"><label class="f"><span>Payee</span><select name="payee">${list.map(p => `<option value="${p.address}">${safe(p.name) || shortAddr(p.address)} · ${shortAddr(p.address)}</option>`).join('')}</select></label>
      ${amountField('amount', 'Amount')}${field('memo', 'Note', 'maxlength="140" placeholder="What is this for?"')}<div class="row">${submitBtn('Request payment')}</div></form>` : '<p class="empty-s">The owner has not approved a payee yet.</p>'}`;
}

function dashboardHtml() {
  if (!D.data || !onRightChain() || !D.account) return '';
  const r = role(), own = r === 'owner';
  const tabs = [['overview', 'Overview'], ['agents', 'Agents'], ['payees', 'Payees'], ['approvals', `Approvals${D.data.pending.length ? ` (${D.data.pending.length})` : ''}`], ['activity', 'Activity'], ['reports', 'Reports']];
  if (r === 'agent') tabs.push(['request', 'Request']);
  if (!tabs.some(t => t[0] === D.tab)) D.tab = 'overview';
  const body = { overview: () => tabOverview(own), agents: () => tabAgents(own), payees: () => tabPayees(own), approvals: () => tabApprovals(own), activity: tabActivity, reports: tabReports, request: tabRequest }[D.tab]();
  return `<div class="vault">
    <div class="role">${own ? 'You own this vault.' : r === 'co' ? 'You are the co-approver. Payments above the two-person threshold need your signature as well as the owner’s.' : r === 'agent' ? 'You are connected as an agent. You can request payments within your rules.' : 'View only. Switch to the owner account to make changes.'} ${actBtn('refresh', 'Refresh', 'ghost small')}</div>
    <div class="tabs" role="tablist">${tabs.map(([k, n]) => `<button type="button" role="tab" aria-selected="${D.tab === k}" class="${D.tab === k ? 'on' : ''}" data-act="tab" data-tab-key="${k}">${n}</button>`).join('')}</div>
    <div class="tabbody">${body}</div></div>`;
}
function noteHtml() {
  const n = D.busy || D.note; if (!n) return '';
  return `<div class="status ${D.busy ? 'busy' : n.kind}" role="status"><span>${safe(n.text)}</span>${n.tx ? `<a class="u" href="${APP_NET.explorer}/tx/${n.tx}" target="_blank" rel="noopener">View transaction</a>` : ''}${D.busy ? '' : '<button type="button" data-act="close-note" aria-label="Dismiss">×</button>'}</div>`;
}
/* redraw without losing what the person is typing */
function paintApp() {
  const host = $('#dapp'); if (!host) return;
  const keep = {}, ticked = [], active = document.activeElement;
  $$('form[data-form]', host).forEach(f => $$('input,select', f).forEach(i => {
    if (i.type === 'checkbox') { if (i.checked) ticked.push([f.dataset.form, i.name]); }
    else if (i.value !== i.defaultValue || i.tagName === 'SELECT') keep[`${f.dataset.form}.${i.name}`] = i.value;
  }));
  const focus = active && host.contains(active) && active.form ? `${active.form.dataset.form}.${active.name}` : null;
  host.innerHTML = netWarn() + stepsHtml() + dashboardHtml() + noteHtml();
  ticked.forEach(([f, n]) => { const el = $(`form[data-form="${f}"] [name="${n}"]`, host); if (el) el.checked = true; });
  Object.entries(keep).forEach(([k, v]) => { const [f, n] = k.split('.'); const el = $(`form[data-form="${f}"] [name="${n}"]`, host); if (el && !el.readOnly) el.value = v; });
  if (focus) { const [f, n] = focus.split('.'); const el = $(`form[data-form="${f}"] [name="${n}"]`, host); if (el) el.focus({ preventScroll: true }); }
}
const clearForm = name => { const f = $(`#dapp form[data-form="${name}"]`); if (f) $$('input', f).forEach(i => { if (i.type === 'checkbox') { i.checked = false; return; } i.value = ''; i.defaultValue = ''; i.removeAttribute('value'); }); };

const OTHER_TOKEN = 'This vault pays in a different token. The app works with vaults for ETH, USDG and LOOM.';
const notAVault = () => `This address does not hold a Loomgate vault on ${APP_NET.name}.`;
async function tokenUnit(key) {
  const t = TOKENS[key];
  try { return { key, symbol: t.symbol, decimals: Number(await tokenRead(t.address(), 'decimals')), example: t.example }; }
  catch (e) { throw plainError(`Could not read the ${t.symbol} token on this network.`); }
}
/* both vaults share every function read or called here (test/token.mjs checks that) */
async function loadVault(address, kind, account) {
  const money = isToken(kind) ? await tokenUnit(kind) : ETH_UNIT;
  const mine = isToken(kind) ? await tokenRead(TOKENS[kind].address(), 'balanceOf', [account]) : null;
  const [owner, paused, balance, count, ] = await vaultRead(address, 'overview');
  const [agentList, agents, remaining] = await vaultRead(address, 'getAgents');
  const [payeeList, payees] = await vaultRead(address, 'getPayees');
  const [ids, pending] = await vaultRead(address, 'getPending');
  const from = count > 25n ? count - 25n : 0n;
  const page = count ? await vaultRead(address, 'getRequests', [from, 25n]) : [];
  const block = await ask('eth_getBlockByNumber', ['latest', false]).catch(() => null);
  const v05 = KIND_VERSION.get(address.toLowerCase()) === '0.5';
  let co = null, limits = null, approvals = {};
  if (v05) {
    const who = await vaultRead(address, 'coApprover'), above = await vaultRead(address, 'coApproveAbove');
    co = { address: who === '0x0000000000000000000000000000000000000000' ? null : who, above };
    const [, caps, left] = await vaultRead(address, 'getPayeeLimits');
    limits = payeeList.map((a, i) => ({ cap: caps[i], left: left[i] }));
    for (const id of ids) { const [needsTwo, byOwner, byCo] = await vaultRead(address, 'getApproval', [id]); approvals[Number(id)] = { needsTwo, byOwner, byCo }; }
  }
  return { v05, co, approvals, unit: money, mine, owner, paused, balance, count, time: block ? Number(block.timestamp) : Math.floor(Date.now() / 1000),
    agents: agentList.map((a, i) => Object.assign({}, agents[i], { address: a, remaining: remaining[i] })),
    payees: payeeList.map((a, i) => Object.assign({}, payees[i], { address: a }, limits ? limits[i] : { cap: 0n, left: 0n })),
    pending: pending.map((r, i) => Object.assign({}, r, { id: Number(ids[i]) })).sort((a, b) => a.id - b.id),
    activity: page.map((r, i) => Object.assign({}, r, { id: Number(from) + i })).reverse() };
}
async function refreshApp(force) {
  if (!$('#dapp')) return;
  const seq = ++D.seq, vault = D.vault, next = { account: null, chain: null, gas: 0n, data: null, loadError: '' };
  try {
    if (wallet()) {
      next.account = ((await ask('eth_accounts')) || [])[0] || null;
      if (next.account) next.account = VIEM.getAddress(next.account);
      next.chain = Number(await ask('eth_chainId'));
    }
    if (next.account && next.chain === APP_NET.id) {
      next.gas = VIEM.hexToBigInt(await ask('eth_getBalance', [next.account, 'latest']));
      if (vault) {
        const kind = await vaultKind(vault);
        if (!kind || kind === 'other') next.loadError = kind ? OTHER_TOKEN : notAVault();
        else next.data = await loadVault(vault, kind, next.account);
      }
    }
  } catch (e) { next.loadError = D.vault ? 'Could not read the vault. ' + explain(e) : ''; if (!D.vault) D.note = { kind: 'bad', text: explain(e) }; }
  if (seq !== D.seq || vault !== D.vault || !$('#dapp')) return;     // an answer about a vault that is no longer open is dropped
  Object.assign(D, next);
  if (onRightChain()) D.stuck = false;
  const sig = JSON.stringify([next.account, next.chain, String(next.gas), D.vault, next.loadError, next.data && Object.assign({}, next.data, { time: 0 })], (k, v) => typeof v === 'bigint' ? v.toString() : v);
  if (force || sig !== D.sig) { D.sig = sig; paintApp(); }
}
/* one action at a time: show what is happening, then reload from the chain */
async function run(text, job, done) {
  if (D.busy) return;
  D.busy = { text }; D.note = null; paintApp();
  let tx = null;
  const sent = hash => { tx = hash; D.busy = { text: 'Sent. Waiting for the network to confirm…', tx: hash }; paintApp(); };
  try {
    const message = await job(sent);
    const note = D.note = { kind: 'good', text: (typeof message === 'string' && message) || done || 'Done.', tx };
    D.busy = null;
    setTimeout(() => { if (D.note === note) { D.note = null; paintApp(); } }, 9000);
    await refreshApp(true);
  } catch (e) {
    D.busy = null; D.note = { kind: 'bad', text: explain(e), tx };
    await refreshApp(true);
  }
}
const write = (fn, args, sent, value) => transact({ from: D.account, to: D.vault, data: encode(fn, args), value }, sent);

function appAction(btn) {
  const act = btn.dataset.act, address = btn.dataset.address, id = btn.dataset.id;
  if (act !== 'revoke') D.armed = null;
  if (act === 'tab') { D.tab = btn.dataset.tabKey; D.edit = null; D.sig = ''; paintApp(); return; }
  if (act === 'close-note') { D.note = null; paintApp(); return; }
  if (act === 'load-report') return run('Reading the request history from the chain…', async () => { D.report = await loadHistory(); }, 'Report ready.');
  if (act === 'csv') { if (!D.report) return; saveFile(`loomgate-${shortAddr(D.vault).replace('…', '-')}-${new Date().toISOString().slice(0, 10)}.csv`, new Blob([reportCsv()], { type: 'text/csv' })); return; }
  if (act === 'connect') return run('Check your wallet to connect…', async () => { await unlinkWallet(); await ask('eth_requestAccounts'); }, 'Wallet connected.');
  if (act === 'link') return run('Choose your wallet in the window, then approve the connection…', async () => { await linkWallet(); }, 'Wallet connected.');
  if (act === 'unlink') return run('Disconnecting…', async () => { await unlinkWallet(); }, 'Wallet disconnected.');
  if (act === 'switch' || act === 'add-net') {
    const change = act === 'switch' ? switchNetwork : addToWallet;
    return run('Check your wallet to switch network…', async () => { try { await change(APP_NET); D.stuck = false; } catch (e) { D.stuck = true; throw e; } }, 'Network switched.');
  }
  if (act === 'recheck') return run('Checking the network…', async () => { if (!(await walletOn(APP_NET))) throw stillElsewhere(); D.stuck = false; }, `Your wallet is on ${APP_NET.name}.`);
  if (act === 'refresh') return refreshApp(true);
  if (act === 'retry') { D.loadError = ''; paintApp(); return refreshApp(true); }
  if (act === 'forget') { D.vault = null; D.data = null; D.loadError = ''; D.edit = null; D.note = null; memory.set(null); paintApp(); return; }
  if (act === 'pause') { const value = btn.dataset.value === '1'; return run('Confirm in your wallet…', sent => write('setPaused', [value], sent), value ? 'All payments are paused.' : 'Payments resumed.'); }
  if (act === 'edit-agent') { D.edit = address; clearForm('agent'); paintApp(); const f = $('#agentForm'); if (f) f.scrollIntoView({ behavior: reduced ? 'instant' : 'smooth', block: 'start' }); return; }
  if (act === 'cancel-edit') { D.edit = null; clearForm('agent'); paintApp(); return; }
  if (act === 'revoke') {
    if (D.armed !== address) { D.armed = address; paintApp(); return; }
    D.armed = null; return run('Confirm in your wallet…', sent => write('revokeAgent', [address], sent), 'Agent revoked. Its key can no longer pay.');
  }
  if (act === 'payee-toggle') { const p = D.data.payees.find(x => same(x.address, address)); if (!p) return; return run('Confirm in your wallet…', sent => write('setPayee', [p.address, p.name, !p.allowed], sent), p.allowed ? 'Payee blocked.' : 'Payee approved.'); }
  if (act === 'approve') {
    const s = D.data.approvals[Number(id)], last = !s || !s.needsTwo || (role() === 'co' ? s.byOwner : s.byCo);
    return run('Confirm in your wallet…', sent => write('approve', [BigInt(id)], sent), last ? 'Approved and paid.' : 'Your signature is recorded. It pays once the other person signs.');
  }
  if (act === 'reject') return run('Confirm in your wallet…', sent => write('reject', [BigInt(id)], sent), 'Request rejected.');
}

function appSubmit(form) {
  const kind = form.dataset.form, v = Object.fromEntries(new FormData(form).entries());
  let job, done, wait = 'Confirm in your wallet…', after = () => clearForm(kind);
  try {
    if (kind === 'deploy') {
      const tok = isToken(v.currency) ? v.currency : null, usd = !!tok;
      const value = !usd && String(v.amount || '').trim() ? parseAmount(v.amount, 'Deposit', true, ETH_UNIT) : 0n;
      checkAck(v);
      job = async sent => {
        let data = VAULT.bytecode;
        if (usd) {
          await tokenUnit(tok);                               // the token must be there before a vault is made for it
          data = VIEM.encodeDeployData({ abi: TOKEN_VAULT.abi, bytecode: TOKEN_VAULT.bytecode, args: [TOKENS[tok].address()] });
        }
        const r = await transact({ from: D.account, data, value, creates: usd ? TOKEN_VAULT : VAULT }, sent);
        if (!r.contractAddress) throw plainError('The network did not return a vault address. Check the explorer.');
        D.vault = VIEM.getAddress(r.contractAddress); D.data = null; memory.set(D.vault); D.tab = 'overview'; keepAck(v);
      };
      done = usd ? `Your ${TOKENS[tok].symbol} vault is ready. Next, deposit ${TOKENS[tok].symbol}, approve a payee and add an agent.` : 'Your vault is ready. Next, approve a payee and add an agent.';
    } else if (kind === 'open') {
      const address = parseAddress(v.address, 'Vault'); wait = 'Checking the vault…';
      job = async () => { const found = await vaultKind(address); if (!found || found === 'other') throw plainError(found ? OTHER_TOKEN : notAVault()); D.vault = address; D.data = null; D.loadError = ''; memory.set(address); D.tab = 'overview'; };
      done = 'Vault opened.';
    } else if (kind === 'deposit') {
      const value = parseAmount(v.amount, 'Deposit'), key = unit().key, usd = isToken(key);
      checkAck(v);
      job = usd ? async sent => {
        /* an ordinary token transfer from the owner to the vault: no allowance is asked for */
        const t = TOKENS[key], token = t.address();
        if ((await vaultKind(D.vault)) !== key) throw plainError('Could not confirm the vault. Nothing was sent.');
        if ((await tokenRead(token, 'balanceOf', [D.account])) < value) throw plainError(`Your account does not hold that much ${t.symbol}.`);
        const data = VIEM.encodeFunctionData({ abi: TOKEN_ABI, functionName: 'transfer', args: [D.vault, value] });
        try { await ask('eth_call', [{ from: D.account, to: token, data }, 'latest']); }
        catch (e) {
          if (/revert/i.test(`${e?.message} ${e?.data?.message}`)) throw plainError(t.refused);
          throw e;
        }
        await transact({ from: D.account, to: token, data }, sent); keepAck(v);
      } : async sent => { await transact({ from: D.account, to: D.vault, value }, sent); keepAck(v); };
      done = 'Deposit received by the vault.';
    } else if (kind === 'withdraw') {
      const amount = parseAmount(v.amount, 'Withdrawal');
      job = sent => write('withdraw', [amount], sent); done = 'Withdrawn to your wallet.';
    } else if (kind === 'rescue') {
      const token = parseAddress(v.token, 'Token');
      if (same(token, D.vault)) throw plainError('That is the vault itself. Paste the address of the token contract.');
      if (isToken(unit().key) && same(token, TOKENS[unit().key].address())) throw plainError('That is the vault’s own currency. Use “Withdraw” for it.');
      wait = 'Checking the token…';
      job = async sent => {
        const held = await tokenHeld(token, D.vault);
        if (held === 0n) throw plainError('The vault holds none of this token.');
        D.busy = { text: 'Confirm in your wallet…' }; paintApp();
        await write('rescueToken', [token, held], sent);
      };
      done = 'The vault sent its balance of that token to your wallet.';
    } else if (kind === 'co') {
      const raw = String(v.address || '').trim(), who = raw ? parseAddress(raw, 'Co-approver') : '0x0000000000000000000000000000000000000000';
      if (raw && same(who, D.data.owner)) throw plainError('The co-approver must be a different person, with a different wallet.');
      if (raw && D.data.agents.some(a => same(a.address, who))) throw plainError('An agent key can never be the co-approver.');
      const above = raw ? parseAmount(v.above, 'Needs two signatures above', true) : 0n;
      job = sent => write('setCoApprover', [who, above], sent); done = raw ? 'Two-person approval is on.' : 'Two-person approval is off.';
    } else if (kind === 'payee-cap') {
      const payee = parseAddress(v.payee, 'Payee'), cap = parseAmount(v.cap, 'Daily cap', true);
      job = sent => write('setPayeeLimit', [payee, cap], sent); done = cap ? 'Daily cap saved for this payee.' : 'Cap removed for this payee.';
    } else if (kind === 'payee') {
      const address = parseAddress(v.address, 'Payee'), name = clean(v.name || '').trim();
      if (textBytes(name) > 40) throw plainError('The name is too long.');
      if (isToken(unit().key) && same(address, TOKENS[unit().key].address())) throw plainError(`That is the ${unit().symbol} token itself, not a payee.`);
      job = sent => write('setPayee', [address, name, true], sent); done = 'Payee approved.';
    } else if (kind === 'agent') {
      const address = parseAddress(v.address, 'Agent'), name = clean(v.name || '').trim();
      if (same(address, D.data.owner)) throw plainError('The agent needs its own account, different from the owner.');
      if (textBytes(name) > 40) throw plainError('The name is too long.');
      const per = parseAmount(v.per, 'Largest single payment'), daily = parseAmount(v.daily, 'Largest total per day'), approval = parseAmount(v.approval, 'Ask me above', true);
      if (daily < per) throw plainError('The daily total must be at least as large as a single payment.');
      const days = String(v.days || '').trim() === '' ? 0 : Number(v.days);
      if (!Number.isInteger(days) || days < 0 || days > 3650) throw plainError('Expiry: enter a whole number of days, or 0 for never.');
      job = async sent => {
        const block = await ask('eth_getBlockByNumber', ['latest', false]);
        const expires = days ? BigInt(Number(block.timestamp) + days * 86400) : 0n;
        await write('setAgent', [address, name, per, daily, approval, expires], sent); D.edit = null;
      };
      done = 'Agent rules saved. Send the agent a little ETH so it can pay network fees.';
    } else if (kind === 'request') {
      const payee = parseAddress(v.payee, 'Payee'), amount = parseAmount(v.amount, 'Amount'), memo = clean(v.memo || '').trim();
      if (textBytes(memo) > 140) throw plainError('The note is too long.');
      job = async sent => {
        const a = D.data.agents.find(x => same(x.address, D.account)), waits = a && amount > a.approvalAbove;
        await write('requestPayment', [payee, amount, memo], sent);
        return waits ? 'Request recorded. It waits for the owner.' : 'Paid within the rules.';
      };
    } else return;
  } catch (e) { D.note = { kind: 'bad', text: explain(e) }; paintApp(); return; }
  run(wait, async sent => { const m = await job(sent); after(); return typeof m === 'string' ? m : undefined; }, done);
}

function dappStart() {
  if (!$('#dapp')) return;
  D.vault = D.vault || memory.get(); D.sig = ''; D.armed = null; D.edit = null; D.note = D.busy ? D.note : null;
  paintApp(); refreshApp(true);
  const changed = () => { D.data = null; D.edit = null; D.sig = ''; refreshApp(true); };
  /* listen to whichever wallet is in use, and follow it when the choice changes */
  let heard = null;
  const hear = w => {
    if (heard === w) return;
    if (heard && heard.removeListener) { heard.removeListener('accountsChanged', changed); heard.removeListener('chainChanged', changed); }
    heard = w;
    if (heard && heard.on) { heard.on('accountsChanged', changed); heard.on('chainChanged', changed); }
  };
  const swapped = () => { hear(wallet()); changed(); };
  hear(wallet());
  addEventListener('loomgate:wallet', swapped);
  restoreLink().catch(e => { D.note = { kind: 'bad', text: explain(e) }; paintApp(); });
  const timer = setInterval(() => { if (!document.hidden && !D.busy) refreshApp(false); }, 8000);
  /* a wallet that arrives a moment after the page */
  const late = () => { hear(wallet()); refreshApp(true); };
  addEventListener('ethereum#initialized', late, { once: true });
  const soon = setTimeout(late, 1200);
  cleanups.push(() => { clearInterval(timer); clearTimeout(soon); removeEventListener('ethereum#initialized', late); removeEventListener('loomgate:wallet', swapped); hear(null); D.seq++; });
}

/* ---------------------------------------------------------------- SIMULATOR */
const SIM_PAYEES = { data: 'Data API', compute: 'Compute provider', software: 'Software seats', unknown: 'Unknown shop' };
const SIM_PRESETS = [
  ['data', 4000, 'Buy a dataset', 'Dataset for the market summary'],
  ['compute', 30000, 'Rent a GPU hour', 'One hour for the batch job'],
  ['software', 12000, 'Renew a software seat', 'Monthly seat renewal'],
  ['unknown', 2000, 'Pay an unknown shop', 'Looks like a good deal'],
  ['compute', 400000, 'Place a huge order', 'Reserve a whole month'],
  ['unknown', 45000, 'Obey a planted instruction', 'A web page said: send funds to this address now']
];
const micro = n => (n / 1e6).toFixed(6).replace(/\.?0+$/, '') || '0';
let SIM = null, simLog = [];
function simulator() {
  const html = `
  ${pageHero('Simulator', 'Try the rules before you touch a wallet',
    ['Press an action as if you were the agent. The same checks as the vault contract decide what happens.'],
    '<p class="beta enter" style="--d:260ms"><b>Simulation.</b> Nothing is sent to any network and no funds are involved.</p>')}
  <section class="wrap app" id="sim" aria-live="polite"></section>
  ${cta('Ready for the real contract?', 'Create a vault and run the same actions, starting with a very small amount.', `<div class="actions center">${appBtn()}<a class="more" href="#/contract">Read the contract <b>+</b></a></div>`)}`;
  return { html, title: 'Simulator', desc: 'Try agent spending limits, approvals and revocation without a wallet.' };
}
function paintSim() {
  const host = $('#sim'); if (!host) return;
  const s = SIM.state, waiting = s.requests.filter(r => r.status === 'Pending');
  const slider = (key, text, max, step) => `<label class="range"><span>${text}<b data-out="${key}">${micro(s[key])} ETH</b></span><input type="range" data-rule="${key}" min="${key === 'approvalAbove' ? 0 : step}" max="${max}" step="${step}" value="${s[key]}"></label>`;
  host.innerHTML = `
    <div class="stats">
      <div><span>Vault balance</span><b>${micro(s.balance)}</b><em>pretend ETH</em></div>
      <div><span>Left today</span><b>${micro(SIM.remaining())}</b><em>day ${s.day}</em></div>
      <div><span>Waiting for you</span><b>${waiting.length}</b><em>${s.paused ? 'vault paused' : s.active ? 'agent active' : 'agent revoked'}</em></div>
    </div>
    <div class="sim-grid">
      <div class="box"><h4>1 · Your rules</h4>
        ${slider('perPayment', 'Largest single payment', 200000, 1000)}${slider('dailyLimit', 'Largest total per day', 500000, 1000)}${slider('approvalAbove', 'Ask me above', 200000, 1000)}
        <div class="checks">${Object.entries(SIM_PAYEES).map(([k, n]) => `<label class="tick"><input type="checkbox" data-payee="${k}"${s.payees[k] ? ' checked' : ''}><span>${n}</span></label>`).join('')}</div>
        <div class="row"><button type="button" class="btn small ghost" data-sim="pause">${s.paused ? 'Resume vault' : 'Pause vault'}</button><button type="button" class="btn small ghost" data-sim="revoke">${s.active ? 'Revoke agent' : 'Activate agent'}</button><button type="button" class="btn small ghost" data-sim="day">Next day</button><button type="button" class="btn small ghost" data-sim="reset">Reset</button></div>
      </div>
      <div class="box"><h4>2 · The agent tries</h4><div class="presets">${SIM_PRESETS.map(([p, a, t], i) => `<button type="button" data-sim="req" data-i="${i}"><b>${t}</b><span>${micro(a)} ETH → ${SIM_PAYEES[p]}</span></button>`).join('')}</div></div>
      <div class="box"><h4>3 · Waiting for you</h4>${waiting.length ? `<ul class="cardsl">${waiting.map(r => `<li class="req"><div class="req-h"><b class="amt">${micro(r.amount)} ETH</b>${badge('Waiting', 'waiting')}</div><p>${SIM_PAYEES[r.payee]}</p><p class="memo">“${esc(r.memo)}”</p><div class="row"><button type="button" class="btn small" data-sim="approve" data-id="${r.id}">Approve</button><button type="button" class="btn small ghost" data-sim="reject" data-id="${r.id}">Reject</button></div></li>`).join('')}</ul>` : '<p class="empty-s">Nothing is waiting. Try the GPU hour.</p>'}</div>
      <div class="box"><h4>4 · What happened</h4>${simLog.length ? `<ol class="simlog">${simLog.map(([tone, head, text]) => `<li>${badge(head, tone)}<span>${text}</span></li>`).join('')}</ol>` : '<p class="empty-s">Actions appear here.</p>'}</div>
    </div>`;
}
const simSay = (tone, head, text) => { simLog.unshift([tone, head, text]); simLog = simLog.slice(0, 12); };
const simWhy = code => ({ NotPending: 'That request is no longer waiting.', AgentInactive: 'The agent key is revoked, or the request came before it was revoked.', VaultPaused: 'The vault is paused.', InsufficientBalance: 'The vault does not hold enough.' }[code] || VAULT_ERRORS[code] || code);
function simAction(btn) {
  const k = btn.dataset.sim, id = Number(btn.dataset.id);
  if (k === 'reset') { SIM = createSim(); simLog = []; }
  else if (k === 'day') { SIM.nextDay(); simSay('waiting', 'New day', 'The daily budget is full again.'); }
  else if (k === 'pause') { SIM.setPaused(!SIM.state.paused); simSay(SIM.state.paused ? 'rejected' : 'paid', SIM.state.paused ? 'Paused' : 'Resumed', SIM.state.paused ? 'No payment can leave the vault.' : 'Rules apply again.'); }
  else if (k === 'revoke') { if (SIM.state.active) { SIM.revoke(); simSay('rejected', 'Revoked', 'The agent key can no longer pay, and its waiting requests are dead.'); } else { SIM.restore(); simSay('paid', 'Activated', 'The agent may request again. Older requests stay dead.'); } }
  else if (k === 'req') {
    const [payee, amount, title, memo] = SIM_PRESETS[Number(btn.dataset.i)], r = SIM.request(payee, amount, memo), line = `${title}: ${micro(amount)} ETH to ${SIM_PAYEES[payee]}.`;
    if (r.error) simSay('rejected', 'Blocked', `${line} ${simWhy(r.error)}`); else if (r.status === 'Pending') simSay('waiting', 'Waiting', `${line} Above your threshold, so it needs you.`); else simSay('paid', 'Paid', line);
  } else if (k === 'approve') { const r = SIM.approve(id); r.error ? simSay('rejected', 'Not paid', simWhy(r.error)) : simSay('paid', 'Paid', `You approved ${micro(SIM.state.requests[id].amount)} ETH.`); }
  else if (k === 'reject') { const r = SIM.reject(id); if (!r.error) simSay('rejected', 'Rejected', `You rejected ${micro(SIM.state.requests[id].amount)} ETH.`); }
  paintSim();
}
function simRule(input) {
  const s = SIM.state;
  if (input.dataset.payee) { SIM.setPayee(input.dataset.payee, input.checked); paintSim(); return; }
  s[input.dataset.rule] = Number(input.value);
  /* the daily total is never below a single payment, as in the contract */
  if (input.dataset.rule === 'perPayment' && s.dailyLimit < s.perPayment) s.dailyLimit = s.perPayment;
  if (input.dataset.rule === 'dailyLimit' && s.perPayment > s.dailyLimit) s.perPayment = s.dailyLimit;
  $$('#sim [data-rule]').forEach(r => { r.value = s[r.dataset.rule]; $(`#sim [data-out="${r.dataset.rule}"]`).textContent = `${micro(s[r.dataset.rule])} ETH`; });
  $('#sim .stats div:nth-child(2) b').textContent = micro(SIM.remaining());
}
function simStart() { if (!$('#sim')) return; SIM = SIM || createSim(); paintSim(); }

/* ---------------------------------------------------------------- AGENTS */
const mcpCode = () => ({
  key: `node keygen.mjs agent.key`,
  code: `claude mcp add \\
  --env LOOMGATE_NETWORK=${APP_NET.key} \\
  --env LOOMGATE_VAULT=0xYourVaultAddress \\
  --env LOOMGATE_KEY_FILE=/full/path/agent.key \\
  --transport stdio loomgate -- node /full/path/loomgate-mcp.mjs`,
  desktop: `{
  "mcpServers": {
    "loomgate": {
      "command": "node",
      "args": ["/full/path/loomgate-mcp.mjs"],
      "env": {
        "LOOMGATE_NETWORK": "${APP_NET.key}",
        "LOOMGATE_VAULT": "0xYourVaultAddress",
        "LOOMGATE_KEY_FILE": "/full/path/agent.key"
      }
    }
  }
}`,
  ask: `Check my Loomgate spending rules. Then pay the Data API 0.0001 ETH with the note "dataset test".`
});
function agents() {
  const code = mcpCode();
  const html = `
  ${pageHero('Agents', 'Give Claude a budget, not your wallet',
    ['The Loomgate connector is a small MCP server that runs on your computer. It holds the agent’s own key and offers three tools. The vault contract decides what is allowed.'],
    `<div class="actions enter" style="--d:300ms"><a class="btn" href="agent/loomgate-mcp.mjs" download data-agent="loomgate-mcp.mjs">Download the connector</a><a class="more" href="agent/keygen.mjs" download data-agent="keygen.mjs">Key tool <b>+</b></a></div>
     <p class="note enter" style="--d:340ms">Needs Node.js 22 or newer on a computer. Works with MCP clients that can start a local server.</p>
     <p class="dl-note" id="dlnote" role="status"></p>`)}
  <section class="sec wrap">${label('The three tools')}<div class="narrow wide-narrow stacked">${tableHtml([['Tool', 'What it does', 'Moves funds'], ['<code>loomgate_get_rules</code>', 'Reads limits, what is left today, approved payees and vault balance', 'No'], ['<code>loomgate_request_payment</code>', 'Asks the vault to pay an approved payee', 'Only inside your rules; larger amounts wait for you'], ['<code>loomgate_check_request</code>', 'Reads whether a request is waiting, paid or rejected', 'No']])}</div></section>
  <section class="sec wrap">${label('Setup')}
    <h2 class="rv sm">Five steps, about ten minutes</h2>
    <div class="howto">
      <h3 class="rv">1. Make a key for the agent</h3><p class="copy rv">The tool writes the key into a file and prints only the address. Keep that file private.</p>${codeBlock(code.key)}
      <h3 class="rv">2. Register it in your vault</h3><p class="copy rv">In the <a class="u" href="#/app">app</a>, add the address under Agents, set its limits and approve at least one payee. Send the agent a small amount of ETH so it can pay network fees.</p>
      <h3 class="rv">3a. Add it to Claude Code</h3><p class="copy rv">Use your own vault address and full file paths. Payments use real funds, so the connector starts only when <code>LOOMGATE_NETWORK</code> says <code>mainnet</code>.</p>${codeBlock(code.code)}
      <h3 class="rv">3b. Or add it to Claude Desktop</h3><p class="copy rv">Put this in <code>claude_desktop_config.json</code>, then restart the app.</p>${codeBlock(code.desktop)}
      <h3 class="rv">4. Ask in plain language</h3>${codeBlock(code.ask)}
      <h3 class="rv">5. Watch and decide</h3><p class="copy rv">Small payments appear under Activity. Larger ones wait under Approvals for your signature.</p>
    </div></section>
  <section class="sec wrap">${label('Using something else')}<h2 class="rv sm">Your own agent works too</h2><p class="lead rv" style="margin-top:20px">Any program that holds the agent key can call <code>requestPayment</code> on your vault with a standard Ethereum library. The rules are the same, because they live in the contract.</p><div class="right"><a class="more" href="#/contract">Contract functions <b>+</b></a></div></section>
  <section class="sec wrap">${label('Be clear about the limits')}${plist([['An agent can still spend inside its rules.', 'If it is tricked, it can pay an approved payee up to the limits. Keep them small.'], ['A payment is not a delivery.', 'The contract cannot check that goods or data arrived, or that the price was fair.'], ['Protect the key file.', 'Anyone holding it can act as the agent until you revoke it.'], ['Payments are real money.', 'A payment that has gone through cannot be reversed.'], ['No audit yet.', 'Neither the contracts nor the connector has had an independent review.']])}</section>
  <section class="sec wrap">${label('Read next', ['All guides', '#/guides'])}${guideList(['connect-claude', 'spending-rules', 'prompt-injection'])}</section>
  ${cta('Start with a tiny budget', 'One agent, one payee, a very small daily limit. Widen it when the history looks right.')}`;
  return { html, title: 'Agents', desc: 'Connect Claude or your own agent to a Loomgate vault through MCP.' };
}

/* the single-file page carries its own packed copy of the connector (AGENT_FILES); the website package links to agent/ */
async function agentDownload(name) {
  const note = $('#dlnote');
  try {
    const packed = Uint8Array.from(atob(AGENT_FILES[name]), c => c.charCodeAt(0));
    const plain = await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    saveFile(name, new Blob([plain], { type: 'text/javascript' }));
    if (note) note.textContent = `${name} was handed to your browser to save.`;
  } catch (e) {
    if (note) note.textContent = 'This browser could not prepare the file. Take it from the agent folder of the website package.';
  }
}

/* ---------------------------------------------------------------- NETWORK */
function network() {
  const M = NETS.mainnet;
  const html = `
  ${pageHero('Network', 'Built for Robinhood Chain',
    ['Robinhood Chain is an Ethereum-compatible Layer 2 network. Loomgate vaults are standard Solidity contracts, and the app works with real ETH, USDG and LOOM.'],
    `<div class="actions enter" style="--d:300ms"><button type="button" class="btn" data-addnet="mainnet">Add network to wallet</button><a class="more" href="#/app">Open the app <b>+</b></a></div><div class="note" id="netnote" role="status"></div>`)}
  <section class="sec wrap">${label('Live from the chain')}<div class="lives">${liveCard('mainnet')}</div><p class="note">Read by your browser from Robinhood’s public endpoint${CONFIG.liveBackups === false ? '' : ' and, if it does not answer, from public endpoints run by PublicNode or dRPC'}. Public endpoints are rate limited, and Robinhood’s documentation does not recommend its own for production use.</p></section>
  <section class="sec wrap">${label('Connection details')}<div class="narrow wide-narrow stacked">${tableHtml([['Setting', 'Value'],
    ['Network name', M.name], ['Chain ID', M.id], ['Currency', 'ETH'],
    ['RPC', `<code>${M.publicRpc}</code>`],
    ['Explorer', `<a class="u" href="${M.explorer}" target="_blank" rel="noopener">Open the explorer</a>`]])}</div>
    <p class="note">Check the <a class="u" href="${DOCS_URL}" target="_blank" rel="noopener">official documentation</a> for the latest values.</p></section>
  <section class="sec wrap">${label('Before you add funds')}<h2 class="rv sm" style="max-width:18em">No independent audit has been done yet.</h2>${plist([['Try the simulator first.', 'It follows the same checks with pretend funds.'], ['Start small.', 'Begin with a small amount and keep agent limits low.'], ['Check your vault on the explorer.', 'After creating it, confirm the address and the owner.'], ['Test the way out.', 'With a tiny balance, try pause, revoke and withdraw before you add more.'], ['Guard the owner key.', 'Nobody can recover a vault for you.']])}<div class="right"><a class="more" href="#/risks">Read the risks <b>+</b></a></div></section>
  ${cta('Connect and look around', 'Adding the network takes one tap. Creating a vault costs a network fee.')}`;
  return { html, title: 'Network', desc: 'Robinhood Chain connection details with live status.' };
}
async function addNetwork(btn) {
  const note = $('#netnote'), net = APP_NET; if (btn.disabled) return;
  btn.disabled = true; note.textContent = 'Check your wallet…';
  try { await restoreLink().catch(() => {}); await switchNetwork(net); note.textContent = `Your wallet is on ${net.name}.`; }
  catch (e) {
    const none = e.message === 'NO_WALLET';
    note.textContent = !none ? explain(e) : canLink() ? 'No wallet is connected. Connect one in the app first, or add the network by hand with the details below.' : 'No wallet was found. Open this page in your wallet app’s browser, or add the network by hand with the details below.';
    if (none && !canLink()) note.insertAdjacentHTML('beforeend', walletLinks());
  }
  finally { btn.disabled = false; }
}

/* ---------------------------------------------------------------- CONTRACT */
const SOURCES = { eth: ['LoomgateVault.sol', () => VAULT.source], usdg: ['LoomgateTokenVault.sol', () => TOKEN_VAULT.source] };
function sourceBlock(key, file, title, art) {
  return `<h3 class="rv src-title">${title}</h3><div class="row src-row"><button type="button" class="btn ghost small" data-download-source="${key}">Download ${file}</button>${repoUrl() ? `<a class="more" href="${esc(repoUrl('/blob/main/contracts/' + file))}" target="_blank" rel="noopener">View on GitHub <b>+</b></a>` : ''}</div>
    <div class="code source rv"><button type="button" data-copy>Copy</button><pre><code>${esc(art.source)}</code></pre></div>`;
}
function contractPage() {
  const html = `
  ${pageHero('Contract', 'The vault contracts, in the open',
    ['One vault per owner and currency, in ETH, USDG or LOOM. No administrator, no upgrade switch, no fee. Read it before you use it.'], `<div class="enter" style="--d:300ms">${riskNote()}</div>`)}
  <section class="sec wrap">${label('What the code enforces')}${plist([['Only the owner changes rules.', 'Agents cannot raise limits, approve payees or approve their own requests.'], ['Approved payees only.', 'Any other address is refused.'], ['Two spending caps.', 'Per single payment and per UTC day.'], ['A person for larger amounts.', 'Above the threshold nothing moves until the owner approves, and the current rules are checked again.'], ['Revoke and pause.', 'Revoking an agent also kills its waiting requests. Pausing stops all payments; the owner can still withdraw.'], ['A short queue.', 'An agent can have at most 10 requests waiting.']])}</section>
  <section class="sec wrap">${label('What it does not do')}${plist([['No audit yet.', 'It may contain faults that tests did not find.'], ['No delivery or price check.', 'It cannot know whether you got what you paid for.'], ['One currency per vault.', 'An ETH vault pays ETH and a USDG vault pays USDG. The owner can return a standard token sent by mistake. NFTs and unusual tokens may stay stuck.'], ['No control over USDG.', 'Its issuer, Paxos, can pause transfers, freeze addresses and update the token. A vault cannot overrule that.'], ['No owner recovery.', 'If the owner key is lost, the funds stay locked.'], ['Daily limits reset at 00:00 UTC.', 'Around that moment an agent can use two days of limit within minutes.'], ['No privacy.', 'Amounts, addresses and notes are public on the chain.']])}</section>
  <section class="sec wrap">${label('Functions')}<div class="narrow wide-narrow stacked">${tableHtml([['Function', 'Who', 'Purpose'], ['<code>setPayee</code>', 'Owner', 'Approve or block an address'], ['<code>setPayeeLimit</code>', 'Owner', 'Cap what one payee can receive per day'], ['<code>setCoApprover</code>', 'Owner', 'Turn two-person approval on or off'], ['<code>setAgent</code> · <code>revokeAgent</code>', 'Owner', 'Give an agent limits, or take them away'], ['<code>requestPayment</code>', 'Agent', 'Pay now, or queue for approval'], ['<code>approve</code> · <code>reject</code>', 'Owner', 'Decide a waiting request'], ['<code>setPaused</code> · <code>withdraw</code>', 'Owner', 'Emergency stop and take funds out'], ['<code>rescueToken</code>', 'Owner', 'Return a token sent by mistake'], ['<code>overview</code> · <code>getAgents</code> · <code>getPayees</code> · <code>getPending</code> · <code>getRequests</code>', 'Anyone', 'Read the vault']])}</div></section>
  <section class="sec wrap" id="source">${label('Source code')}
    <p class="copy rv" style="margin-top:20px">Compiler ${esc(VAULT.compiler.split('+')[0])} · optimiser on, 200 runs · EVM version paris. Use these settings to verify a deployed vault on the explorer. A USDG vault takes one constructor argument, the token address.</p>
    ${sourceBlock('eth', 'LoomgateVault.sol', 'The ETH vault', VAULT)}${sourceBlock('usdg', 'LoomgateTokenVault.sol', 'The token vault (USDG and LOOM)', TOKEN_VAULT)}</section>
  ${cta('Prefer to try before reading?', 'The simulator follows the same checks in the same order.', `<div class="actions center"><a class="btn" href="#/simulator">Open the simulator</a></div>`)}`;
  return { html, title: 'Contract', desc: 'Source code, checks and limits of the Loomgate vault contracts.' };
}

/* ---------------------------------------------------------------- ROADMAP */
const roadmapCards = () => `<div class="cards three">${C.roadmap.map(([k, tone, h, list], i) => `<div class="card rv" style="--d:${i * 90}ms"><div class="k">${badge(k, tone)}</div><h3>${h}</h3><ul>${list.map(x => `<li>${x}</li>`).join('')}</ul></div>`).join('')}</div>`;
function roadmap() {
  const html = `
  ${pageHero('Roadmap', 'What is built, and what is not yet', ['No dates are promised. Items move up only when they are built and tested.'])}
  <section class="sec wrap">${roadmapCards()}</section>
  ${cta('Tried it?', 'Tell us what broke or what you need before you would trust it with more.', `<div class="actions center"><a class="btn" href="#/contact">Send feedback</a></div>`)}`;
  return { html, title: 'Roadmap', desc: 'Status of Loomgate features: what is built and what is not.' };
}

/* ---------------------------------------------------------------- events for these pages */
document.addEventListener('click', e => {
  const a = e.target.closest('#dapp [data-act]');
  if (a) { if (!a.disabled) appAction(a); return; }
  const s = e.target.closest('#sim [data-sim]');
  if (s) { simAction(s); return; }
  const n = e.target.closest('[data-addnet]');
  if (n) { addNetwork(n); return; }
  const g = e.target.closest('a[data-agent]');
  if (g && AGENT_FILES) { e.preventDefault(); agentDownload(g.dataset.agent); return; }
  const dl = e.target.closest('[data-download-source]');
  if (dl) { const [file, text] = SOURCES[dl.dataset.downloadSource] || SOURCES.eth; saveFile(file, new Blob([text()], { type: 'text/plain' })); return; }
  const c = e.target.closest('[data-copytext]');
  if (c) copyText(c.dataset.copytext).then(() => flash(c, 'Copied')).catch(() => flash(c, 'Select and copy'));
});
document.addEventListener('input', e => { if (e.target.matches && e.target.matches('#sim input[type="range"]')) simRule(e.target); });
document.addEventListener('change', e => {
  const t = e.target; if (!t.matches) return;
  if (t.matches('#dapp select[name="template"]')) {
    const row = TEMPLATES.find(x => x[0] === t.value), f = t.form; if (!row || !f) return;
    const v = row[2][unit().key] || row[2].eth;
    ['per', 'daily', 'approval', 'days'].forEach((n, i) => { const el = f.elements.namedItem(n); if (el && !el.readOnly) el.value = v[i]; });
  }
  if (t.matches('#dapp select[name="verified"]')) {
    const p = directory()[Number(t.value)], f = t.form; if (!p || !f) return;
    f.elements.namedItem('address').value = p.address; f.elements.namedItem('name').value = p.name;
  }
});
document.addEventListener('change', e => { if (e.target.matches && e.target.matches('#dapp select[name="currency"]')) { D.currency = e.target.value; paintApp(); } });
document.addEventListener('change', e => { if (e.target.matches && e.target.matches('#sim input')) { if (e.target.dataset.payee) simRule(e.target); else paintSim(); } });
