(() => {
'use strict';

/* ---------------------------------------------------------------- util */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const smoother = t => t * t * t * (t * (t * 6 - 15) + 10);
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const slugify = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const md = s => s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a class="u" href="$2">$1</a>');

/* ---------------------------------------------------------------- content */
const C = CONTENT.en;
/* config values are plain strings (an older {en: '...'} object also works) */
const asText = v => (v && typeof v === 'object' ? v.en : v);

/* fill the {b} {p} ... placeholders: T for HTML, TP for plain text (tab title) */
const TP = s => s.replaceAll('{b}', CONFIG.brand).replaceAll('{p}', CONFIG.product).replaceAll('{l}', CONFIG.brand.toLowerCase()).replaceAll('{y}', CONFIG.year);
/* with a form endpoint or an email address the contact page is a normal form; without either it writes a post on X */
const X_URL = 'https://x.com/LoomgateAI';
const xProfile = () => CONFIG.xUrl || X_URL;
const xHandle = () => { const m = /^https:\/\/(?:www\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/?$/.exec(xProfile()); return m ? m[1] : ''; };
const formReady = () => !!(CONFIG.formEndpoint || CONFIG.contactEmail);
const contactHtml = () => CONFIG.contactEmail
  ? `<a class="u" href="mailto:${esc(CONFIG.contactEmail)}">${esc(CONFIG.contactEmail)}</a>`
  : `<a class="u" href="#/contact">the contact ${CONFIG.formEndpoint ? 'form' : 'page'}</a>`;
const T = s => s
  .replaceAll('{b}', esc(CONFIG.brand))
  .replaceAll('{p}', esc(CONFIG.product))
  .replaceAll('{l}', esc(CONFIG.brand.toLowerCase()))
  .replaceAll('{y}', esc(CONFIG.year))
  .replaceAll('{company}', esc(CONFIG.companyName || CONFIG.brand))
  .replaceAll('{addressline}', CONFIG.companyAddress ? `Address: ${esc(CONFIG.companyAddress)}. ` : '')
  .replaceAll('{jurisdiction}', esc(asText(CONFIG.jurisdiction) || 'the Republic of Indonesia'))
  .replaceAll('{contact}', contactHtml());

const UPDATED = '2026-11-27';
const fmtDate = (iso, withDay = true) => {
  const [y, m, d] = String(iso).split('-').map(Number);
  const opt = withDay ? { day: 'numeric', month: 'long', year: 'numeric' } : { month: 'long', year: 'numeric' };
  return new Intl.DateTimeFormat('en-GB', opt).format(new Date(y, m - 1, d || 1));
};

/* ---------------------------------------------------------------- icons (generic, original) */
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  bubble: '<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 10.5h8"/>',
  pen: '<path d="M5 19l1-4L16.5 4.5a2.1 2.1 0 013 3L9 18z"/><path d="M14.5 6.5l3 3"/>',
  plane: '<path d="M3.5 11.5L20 4l-5 16-3.5-6.5z"/><path d="M11.5 13.5L20 4"/>',
  folder: '<path d="M3.5 7a2 2 0 012-2H10l2 2.5h6.5a2 2 0 012 2V17a2 2 0 01-2 2h-13a2 2 0 01-2-2z"/>',
  people: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.6-3.4 2.7-5 5.5-5s4.9 1.6 5.5 5"/><path d="M15.5 6.2a3 3 0 010 5M17 14.5c2 .6 3.2 2.1 3.6 4.5"/>',
  chat: '<path d="M4 4.5h11v8H9l-3.5 3v-3H4z"/><path d="M18 9.5h2v8h-1.5v2.7l-3.2-2.7H11v-2"/>',
  docs: '<path d="M8 3.5h7l4 4V16H8z"/><path d="M15 3.5v4h4"/><path d="M5 7.5v13h10"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="3.25"/><path d="M4 17.2h6.5M13.5 17.2H20M16.7 14v6.5"/>',
  sheet: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M4 15h16M10 4v16"/>',
  cloud: '<path d="M7 18a4.5 4.5 0 01-.4-9A6 6 0 0118 10a4 4 0 01-.5 8z"/>',
  board: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8.5 8v8M12.5 8v5M16.5 8v3"/>',
  note: '<rect x="5" y="3.5" width="14" height="17" rx="1.5"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
  code: '<path d="M8.5 7l-5 5 5 5M15.5 7l5 5-5 5M13.5 5l-3 14"/>',
  plus: '<path d="M12 4.5v15M4.5 12h15"/>',
  doc: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M9 12h6M9 15.5h6"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-4 3.5-6 7-6s6.2 2 7 6"/>',
  team: '<circle cx="12" cy="7" r="2.8"/><circle cx="5.5" cy="11" r="2"/><circle cx="18.5" cy="11" r="2"/><path d="M7.5 19c.5-3.2 2.2-5 4.5-5s4 1.8 4.5 5"/>',
  receipt: '<path d="M6 3.5h12v17l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z"/><path d="M9 8h6M9 11.5h6M9 15h3.5"/>',
  card: '<rect x="3.5" y="6" width="17" height="12.5" rx="2"/><path d="M3.5 10h17M7 15h4"/>',
  calc: '<rect x="6" y="3.5" width="12" height="17" rx="1.5"/><path d="M9 7.5h6M9 12h.01M12 12h.01M15 12h.01M9 15h.01M12 15h.01M15 15v2.5M9 17.5h3"/>',
  wallet: '<path d="M4 9.5v-2a2 2 0 012-2h11V8"/><rect x="4" y="8" width="16" height="11" rx="2"/><path d="M15.5 13.5h.5"/>',
  building: '<path d="M5 20.5V5l8-1.5v17M13 9h6v11.5M3.5 20.5h17M8 8h2M8 11.5h2M8 15h2M15.5 13h1M15.5 16h1"/>',
  blocks: '<rect x="4" y="12.5" width="7.5" height="7.5"/><rect x="12.5" y="12.5" width="7.5" height="7.5"/><rect x="8.25" y="4" width="7.5" height="7.5"/>',
  database: '<ellipse cx="12" cy="6" rx="7" ry="2.6"/><path d="M5 6v12c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6V6M5 12c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6"/>',
  sign: '<path d="M4 20.5h16M5 16.5c2-6 4-8 5-6.5s-2 6 0 6 2.5-3.5 3.5-3 0 2.5 1.5 2.5 2-1 4-1.5M4 4.5h9"/>',
  funnel: '<path d="M4 5h16l-6 7v6.5l-4-2V12z"/>',
  badge: '<rect x="5" y="6" width="14" height="14.5" rx="2"/><path d="M9.5 6V3.5h5V6"/><circle cx="12" cy="11.5" r="2"/><path d="M8.5 17c.6-1.7 1.8-2.5 3.5-2.5s2.9.8 3.5 2.5"/>',
  userplus: '<circle cx="10" cy="8" r="3.5"/><path d="M4 20c.7-4 3-6 6-6s5.3 2 6 6M18 8v6M15 11h6"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7l8 6 8-6"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="15" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  video: '<rect x="3.5" y="6.5" width="12" height="11" rx="2"/><path d="M15.5 10.5l5-3v9l-5-3"/>',
  mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v2.5M8.5 20.5h7"/>',
  book: '<path d="M12 6c-2-1.7-5-2-8-1v14c3-1 6-.7 8 1 2-1.7 5-2 8-1V5c-3-1-6-.7-8 1zM12 6v14"/>',
  checks: '<path d="M4 7l2 2 3-3.5M4 16l2 2 3-3.5M12.5 7.5H20M12.5 16.5H20"/>',
  branch: '<circle cx="7" cy="6" r="2.2"/><circle cx="7" cy="18" r="2.2"/><circle cx="17" cy="8" r="2.2"/><path d="M7 8.2v7.6M17 10.2c0 3.5-4 4-9 4.5"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.2h.01"/>',
  server: '<rect x="4" y="4.5" width="16" height="6.5" rx="1.5"/><rect x="4" y="13" width="16" height="6.5" rx="1.5"/><path d="M7.5 7.75h.01M7.5 16.25h.01"/>',
  headset: '<path d="M5 14v-2a7 7 0 0114 0v2"/><rect x="3.5" y="13.5" width="4" height="6" rx="1.5"/><rect x="16.5" y="13.5" width="4" height="6" rx="1.5"/><path d="M18.5 19.5c0 1-1.5 1.5-4 1.5"/>',
  chart: '<path d="M4 4v16h16M8 16v-4M12 16V8M16 16v-6"/>',
  megaphone: '<path d="M4 10v4h3l9 4.5v-13L7 10zM7 14l1.5 5.5H11L10 15M19 10a3 3 0 010 4"/>',
  share: '<circle cx="6" cy="12" r="2.5"/><circle cx="17" cy="6" r="2.5"/><circle cx="17" cy="18" r="2.5"/><path d="M8.2 10.8l6.6-3.6M8.2 13.2l6.6 3.6"/>',
  lock: '<rect x="5.5" y="10.5" width="13" height="10" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5V6M12 18v2.5M3.5 12H6M18 12h2.5M6 6l1.8 1.8M16.2 16.2L18 18M18 6l-1.8 1.8M7.8 16.2L6 18"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>'
};
const ic = n => svg(ICON[n] || ICON.grid);

/* ---------------------------------------------------------------- logo slots
   Boxes show our own black icon. When the site owner adds an official logo file
   for that name, the logo takes its place (see logos/README.txt). */
const logoSrc = name => {
  const slug = slugify(name), ext = /\.(svg|png|webp)$/i;
  const file = (CONFIG.logos || []).map(String).find(f => f.replace(ext, '') === slug);
  if (file) return `logos/${ext.test(file) ? file : `${file}.svg`}`;
  return has(LOGO_DATA, slug) ? LOGO_DATA[slug] : null;
};
const mark = (icon, name) => {
  const src = logoSrc(name);
  return `<span class="mark${src ? ' has-logo' : ''}">${ic(icon)}${src ? `<img src="${esc(src)}" alt="" height="30">` : ''}</span>`;
};
const cardName = (icon, name, colour) => {
  const src = logoSrc(name);
  return `<span class="g-name${src ? ' has-logo' : ''}" style="--c:${colour}">${ic(icon)}${src ? `<img src="${esc(src)}" alt="" width="11" height="11">` : ''}${name}</span>`;
};
/* a logo file that is missing or broken gives way to the built-in icon again */
document.addEventListener('error', e => {
  const el = e.target, box = el && el.closest && el.closest('.has-logo');
  if (box) { box.classList.remove('has-logo'); el.remove(); }
}, true);
const LOGO = '<svg viewBox="0 0 26 26" aria-hidden="true"><rect x="0" y="2" width="18" height="6" rx="3" fill="currentColor"/><rect x="8" y="10" width="18" height="6" rx="3" fill="currentColor"/><rect x="0" y="18" width="18" height="6" rx="3" fill="currentColor"/></svg>';

/* ---------------------------------------------------------------- data helpers */
/* short guide names */
const SHORT = {
  'spending-rules': 'Spending rules', 'connect-claude': 'Connect Claude', 'first-vault': 'First vault',
  'prompt-injection': 'Prompt injection', 'agent-keys': 'Agent keys', 'session-keys': 'Session keys', 'mcp-basics': 'MCP basics'
};
const short = slug => SHORT[slug] || slug;
const bySlug = s => ARTICLES.find(a => a.slug === s);
const kindName = a => (a.cat === 'brief' ? 'Briefing' : 'Guide');
const minutes = a => `${a.read} min read`;
const LEGAL_ORDER = ['privacy', 'terms', 'risks', 'subprocessors', 'cookies'];

/* ---------------------------------------------------------------- partials */
const label = (txt, link) => `<div class="label rv"><span>${txt}</span>${link ? `<a class="more" href="${link[1]}">${link[0]} <b>+</b></a>` : ''}</div>`;
const accordion = list => `<div class="acc">${list.map(([q, a], i) => `
  <div class="qa rv" style="--d:${Math.min(i, 6) * 60}ms">
    <button type="button" aria-expanded="false"><i aria-hidden="true">+</i><span>${q}</span></button>
    <div class="ans"><div><p>${md(a)}</p></div></div>
  </div>`).join('')}</div>`;
const guideList = (slugs, compact) => `<div class="guides${compact ? ' compact' : ''}">${slugs.map(bySlug).filter(Boolean).map((a, i) => `
  <a class="guide rv" style="--d:${Math.min(i, 6) * 50}ms" href="#/guides/${a.slug}">
    ${compact ? `<h3>${a.en.title}</h3>` : `<div class="k">${kindName(a)}</div><h3>${a.en.title}</h3><p>${a.en.desc}</p>`}
  </a>`).join('')}</div>`;
const contactBtn = (text, topic = 'question') => `<button class="btn" data-contact="${topic}" type="button">${text}</button>`;
const startActions = () => `<div class="actions center"><a class="btn" href="#/app">Open the app</a><a class="more" href="#/simulator">Try the simulator <b>+</b></a></div>`;
const cta = (title, text, actions) => `
  <section class="wrap cta">
    <h2 class="rv">${title}</h2>
    <p class="rv" style="--d:90ms">${text}</p>
    <div class="rv" style="--d:180ms">${actions || startActions()}</div>
  </section>`;
const pageHero = (eyebrow, title, leads = [], extra = '') => `
  <section class="wrap page-hero">
    <p class="eyebrow enter">${eyebrow}</p>
    <h1 class="enter" style="--d:90ms">${title}</h1>
    ${leads.map((t, i) => `<p class="lead enter" style="--d:${180 + i * 70}ms">${t}</p>`).join('')}
    ${extra}
  </section>`;
const plist = items => `<ul class="plist">${items.map(([a, b], i) => `<li class="rv" style="--d:${Math.min(i, 6) * 70}ms"><span><b>${a}</b> ${b}</span></li>`).join('')}</ul>`;
const stepList = items => `<ol class="steps">${items.map(([n, h, x]) => `<li class="step rv"><div class="n">${n}</div><h3>${h}</h3><p class="copy">${x}</p></li>`).join('')}</ol>`;
const cards = (items, cls = '') => `<div class="cards ${cls}">${items.map(([k, h, x], i) => `<div class="card rv" style="--d:${i * 90}ms"><div class="k">${k}</div>${h ? `<h3>${h}</h3>` : ''}${x ? `<p>${x}</p>` : ''}</div>`).join('')}</div>`;
const tableHtml = rows => {
  const [head, ...body] = rows;
  return `<div class="tablewrap rv" tabindex="0"><table${head.length > 2 ? ' class="wide"' : ''}><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${body.map(r => `<tr>${r.map((c, i) => `<td data-th="${esc(String(head[i] || '').replace(/<[^>]*>/g, ''))}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
};

/* ---------------------------------------------------------------- HOME */
function glassCards() {
  const [a, b, c] = C.cards;
  const head = (t, sub) => `<div class="g-top"><div><b>${t}</b>${sub ? `<div class="g-sub">${sub}</div>` : ''}</div><span class="g-more">•••</span></div>`;
  const cols = l => `<div class="g-th">${l.map(x => `<span>${x}</span>`).join('')}</div>`;
  const g1 = head(a.head) + `<div class="g-search">${ic('search')}<span class="g-ph">${a.search}</span><span class="g-typed"></span><i class="g-caret"></i></div>` + cols(a.cols) +
    `<div class="g-rows"><i class="g-hl"></i>` +
    a.rows.map((r, i) => `<div class="g-tr"><span class="g-name">${ic('user')}${r[0]}</span><span>${r[1]}</span><span class="dot" style="--d:${i * .6}s"><b>${r[2]}</b></span></div>`).join('') +
    `<i class="g-save"></i></div><div class="g-foot"><span class="g-ft">${a.foot}</span></div>`;
  const tools = [['pen', 'Claude', '#c9704c'], ['plane', 'MCP client', '#4a6fd0'], ['code', 'Your agent', '#222']];
  const g2 = head(b.head, b.sub) + `<div class="g-cap">${b.cap}</div><div class="g-rows"><i class="g-hl sweep"></i>` +
    tools.map(([i, n, col], k) => `<div class="g-row2">${cardName(i, n, col)}<span class="dot" style="--d:${k * .7}s"><b>${b.state}</b></span></div>`).join('') +
    `</div><div class="g-cap">${b.cap2}</div><div class="g-line">${b.line.split(' · ').map(x => `<i class="g-chip">${x}</i>`).join('')}</div><div class="g-foot">${ic('check')}${b.foot}</div>`;
  const rowIcon = ['search', 'server', 'user'];
  const g3 = head(c.head, c.sub) + cols(c.cols) + `<div class="g-rows tall"><i class="g-hl"></i>` +
    c.rows.map((r, i) => `<div class="g-tr two"><span class="g-name">${ic(rowIcon[i])}${r[0]}</span><span class="g-act"><em>${r[1]}</em><small>${r[2]}</small></span>${i === 2
      ? `<span class="dot lock" data-s="lock"><i class="g-switch"></i><span class="g-lock">${ic('lock')}</span><b>${r[3]}</b></span>`
      : `<span class="dot" style="--d:${i * .6}s"><b>${r[3]}</b></span>`}</div>`).join('') +
    `</div><div class="g-foot icons"><span>${ic('gear')}${c.foot[0]}</span><span class="g-hist">${ic('doc')}${c.foot[1]}</span></div>`;
  return [a, b, c].map((card, i) => `
    <article class="feature rv">
      <div class="glass-stage" aria-hidden="true"><div class="glass">${[g1, g2, g3][i]}</div></div>
      <div class="rule"></div>
      <h3>${card.t}</h3><p class="copy">${card.x}</p>
    </article>`).join('');
}

/* ---------------------------------------------------------------- $LOOM token */
const tokenUrl = () => `${NETS.mainnet.explorer}/token/${CONFIG.tokenAddress}`;
function tokenCard() {
  if (!CONFIG.tokenAddress) return '';
  const a = esc(CONFIG.tokenAddress), sym = esc(CONFIG.tokenSymbol || 'LOOM');
  return `<section class="wrap" id="token" aria-label="$${sym} token"><div class="token rv">
    <div><span class="pill"><i></i>Live now</span><h2>$${sym} is live.</h2><p class="t-lead">The {b} token on Robinhood Chain. Copy the contract address from here and check it on the explorer before you trade.</p></div>
    <div style="display:grid;gap:14px;min-width:0">
      <div class="ca"><span class="k">Contract address (CA)</span><code>${a}</code><button type="button" class="mini" data-copytext="${a}"><span>Copy CA</span></button><a class="mini ghost" href="${tokenUrl()}" target="_blank" rel="noopener">Explorer</a></div>
      <dl><div><dt>Name</dt><dd>LoomGate</dd></div><div><dt>Symbol</dt><dd>${sym}</dd></div><div><dt>Network</dt><dd>Robinhood Chain</dd></div><div><dt>Chain ID</dt><dd>4663</dd></div><div><dt>Decimals</dt><dd>18</dd></div><div><dt>Total supply</dt><dd data-supply>1,000,000,000</dd></div></dl>
    </div>
    <div class="t-use"><h3>What $${sym} is for</h3><ul>
      <li><b>Pay with $${sym}.</b> Create a vault that holds $${sym} and let your agents pay in it, with the same caps, approved payees and human approval as every other vault. <a class="u" href="#/app">Open the app</a></li>
      <li><b>A voice in the roadmap.</b> Holders vote on which features we build first. <em>Coming next</em></li>
      <li><b>Early access.</b> Try new features before they open to everyone. <em>Coming next</em></li>
    </ul></div>
    <p class="t-note">Only trust this address. Anyone can make a token with the same name. You never need $${sym} to use {b}: vaults in ETH or USDG stay free and open to everyone. $${sym} is not an investment product and carries no promise of profit. Not financial advice. Crypto assets are volatile and can lose all value.</p>
  </div></section>`;
}
/* total supply is read from the chain: the contract can burn, so the figure can go down */
function tokenSupply() {
  const el = $('[data-supply]'); if (!el) return;
  let alive = true; cleanups.push(() => { alive = false; });
  (async () => {
    for (const [, url] of NETS.mainnet.sources) {
      try {
        const v = VIEM.hexToBigInt(await rpc(url, 'eth_call', [{ to: CONFIG.tokenAddress, data: '0x18160ddd' }, 'latest']));
        if (!alive) return;
        el.textContent = (v / 10n ** 18n).toLocaleString('en-US'); el.title = 'Read from the chain just now';
        return;
      } catch (e) { if (netBlocked) return; }
    }
  })();
}
function home() {
  const H = C.hero, F = C.flow;
  const html = `
  <section class="hero wrap">
    <div style="width:100%">
      <p class="eyebrow enter">${H.eyebrow}</p>
      <h1>
        <span class="sr">${H.line1} ${H.swap[0]} ${H.line3}</span>
        <span aria-hidden="true"><span class="ln enter" style="--d:90ms">${H.line1}</span><span class="ln twline enter" style="--d:180ms"><span id="tw">${H.swap[0]}</span><span class="caret"></span></span><span class="ln enter" style="--d:270ms">${H.line3}</span></span>
      </h1>
      <div class="row">
        <p class="lead enter" style="--d:430ms">${H.lead}</p>
        <div class="enter" style="--d:540ms">
          <div class="actions">
            <a class="btn" href="#/app">Open the app</a>
            <a class="more" href="#/simulator">Try the simulator <b>+</b></a>
          </div>
          <p class="fineprint">${H.fine}${repoUrl() ? ` · <a class="u" href="${esc(repoUrl())}" target="_blank" rel="noopener">Source on GitHub</a>` : ''}</p>
        </div>
      </div>
    </div>
  </section>

  <section class="flow" aria-label="${F.before.k} / ${F.after.k}">
    <div class="flow-pin">
      <div class="wrap flow-grid">
        <div>
          <div class="caps">
            <div class="cap on" data-cap="before"><div class="eyebrow">${F.before.k}</div><p class="serif">${F.before.t}</p></div>
            <div class="cap" data-cap="after"><div class="eyebrow">${F.after.k}</div><p class="serif">${F.after.t}</p></div>
          </div>
          <div class="meter"><i></i></div>
        </div>
        <div class="dg-col"><div class="dg" id="dg"></div><div class="cue" aria-hidden="true"><i></i></div></div>
      </div>
    </div>
  </section>

  <section class="wrap keyfacts" aria-label="Key facts"><div class="kf">
    <div class="rv"><b>No {b} fee</b><span>The vault contract takes nothing. You pay network fees only.</span></div>
    <div class="rv" style="--d:80ms"><b>One owner</b><span>Only your wallet can change the rules or withdraw.</span></div>
    <div class="rv" style="--d:160ms"><b>Open source code</b><span><a class="u" href="#/contract">Read the one MIT-licensed contract</a> before you use it.</span></div>
    <div class="rv" style="--d:240ms"><b>Robinhood Chain</b><span>An Ethereum-compatible Layer 2. Chain ID 4663.</span></div>
  </div></section>
  ${tokenCard()}

  <section class="sec wrap">
    ${label('What it is')}
    <h2 class="rv" style="max-width:15em">Give your agent a budget, not your wallet</h2>
    <div class="features">${glassCards()}</div>
    <p class="note">Interface illustrations with sample data</p>
  </section>

  <section class="sec wrap" id="how">
    ${label('How it works')}
    <h2 class="rv sm" style="max-width:15em">From an empty vault to an agent that can buy</h2>
    <div class="jr">
      <div class="jr-stage"><div class="jr-art" id="jr"></div></div>
      <ol class="jr-steps">${C.steps.map(([k, h, x], i) => {
        const cut = k.indexOf(' '), tone = JR_TONES[i];
        return `
        <li class="jr-step${i ? '' : ' on'}"${tone ? ` style="--tone:${JR_TONE[tone].dot}"` : ''}>
          <div class="n">${k.slice(0, cut)}</div>
          <h3>${tone ? '<i aria-hidden="true"></i>' : ''}${k.slice(cut + 1)}</h3>
          <p class="sub">${h}</p>
          <p class="copy">${x}</p>
        </li>`;
      }).join('')}</ol>
    </div>
  </section>

  <section class="sec wrap" id="security">
    ${label('Security', ['Risk disclosure', '#/risks'])}
    <div class="split">
      <div>
        <h2 class="rv">The agent asks. The contract decides.</h2>
        ${plist(C.security)}
      </div>
      <div class="log rv" data-log>
        <div class="log-h"><span class="serif">{l} vault</span><span>Activity · Today</span></div>
        <div class="log-th"><span>Time</span><span>Who</span></div>
        ${C.log.map((r, i) => `<div class="log-r${i === 0 ? ' last' : ''}"><time>${r[0]}</time><div><b>${r[1]}</b> <em>· ${r[2]}</em></div><p>${r[3]} <em>· ${r[4]}</em></p></div>`).join('')}
        <div class="log-f">Interface concept · Sample data</div>
      </div>
    </div>
  </section>

  <section class="sec wrap">
    ${label('Network', ['Network details', '#/network'])}
    <div class="split">
      <div><h2 class="rv sm">Built for Robinhood Chain</h2>
        <p class="lead rv" style="margin-top:20px;--d:80ms">An Ethereum-compatible Layer 2, with ETH for network fees. These figures are read live by your browser.</p></div>
      ${liveCard('mainnet')}
    </div>
  </section>

  <section class="sec wrap">
    <h2 class="rv sm" style="margin-top:0">What an agent might pay for</h2>
    <p class="copy rv fine" style="margin-top:16px;--d:80ms">Examples only, not partners. A payee must be able to receive ETH or USDG on Robinhood Chain.</p>
    <div class="tiles">${C.pay.map((x, k) => `<a class="tile rv" style="--d:${(k % 5) * 90}ms" href="#/pay/${x.slug}">${mark(x.icon, x.name)}<span>${x.name}</span><i aria-hidden="true">+</i></a>`).join('')}</div>
    <p class="note">Tap a box to see rules, checks and a live example</p>
    <div class="right two-links"><a class="more" href="#/pay">All ten categories <b>+</b></a><a class="more" href="#/cases">See the scenarios <b>+</b></a></div>
  </section>

  <section class="sec wrap">
    ${label('Agents', ['Setup steps', '#/agents'])}
    <div class="split">
      <div><h2 class="rv sm">Connect Claude in one command</h2>
        <p class="lead rv" style="margin-top:20px;--d:80ms">A small MCP server on your computer holds the agent key and offers three tools: read the rules, request a payment, check a request.</p></div>
      ${codeBlock(mcpCode().code)}
    </div>
  </section>

  <section class="sec wrap">
    ${label('Status', ['Full roadmap', '#/roadmap'])}
    <h2 class="rv sm">What is built, and what is not yet</h2>
    ${roadmapCards()}
  </section>

  <section class="sec wrap">
    ${label('Questions', ['All questions', '#/faq'])}
    <div class="split"><div class="stick faq-side"><h2 class="rv">Good things to ask first</h2></div>${accordion(C.faq)}</div>
  </section>

  <section class="sec wrap">
    ${label('Docs', ['All guides', '#/guides'])}
    <div class="split">
      <div class="stick"><h2 class="rv">Read before you connect an agent</h2></div>
      ${guideList(HOME_GUIDES)}
    </div>
  </section>

  ${cta('Give an agent its first budget', 'Start with one agent, one payee and a very small limit.')}`;
  return { html };
}

/* ---------------------------------------------------------------- GUIDES & ARTICLES */
function guides() {
  const count = c => ARTICLES.filter(a => c === 'all' || a.cat === c).length;
  const tabs = [['all', 'All'], ['guide', 'Guides'], ['brief', 'Briefings']];
  const html = `
  ${pageHero('Guides and briefings', 'Notes from putting AI to work',
    ['Short, practical reading on spending rules, agent keys, your first vault and safety.'],
    `<div class="tabs enter" style="--d:280ms">${tabs.map(([k, n], i) => `<button type="button" data-tab="${k}" aria-pressed="${!i}" class="${i ? '' : 'on'}">${n} (${count(k)})</button>`).join('')}</div>
    <input class="search enter" style="--d:320ms" id="gq" type="search" placeholder="Search the guides" aria-label="Search the guides" autocomplete="off">`)}
  <section class="wrap" style="padding-top:12px"><div class="guides" id="glist">${ARTICLES.map(a => `
    <a class="guide rv" data-cat="${a.cat}" data-text="${esc(`${a.en.title} ${a.en.desc}`.toLowerCase())}" href="#/guides/${a.slug}"><div class="k">${kindName(a)} · ${minutes(a)}</div><h3>${a.en.title}</h3><p>${a.en.desc}</p></a>`).join('')}</div>
    <p class="empty" id="gnone" hidden>Nothing matches that search.</p></section>
  ${cta('Rather try it?', 'The simulator needs no wallet and shows the same checks as the contract.')}`;
  return { html, title: 'Guides', desc: 'Guides on spending rules for AI agents on Robinhood Chain.' };
}

const block = ([type, d]) => {
  switch (type) {
    case 'p': return `<p>${d}</p>`;
    case 'ul': return `<ul class="dash-list">${d.map(x => `<li>${x}</li>`).join('')}</ul>`;
    case 'check': return `<ul class="check">${d.map(x => `<li class="rv">${x}</li>`).join('')}</ul>`;
    case 'table': return tableHtml(d);
    case 'aside': return `<aside class="aside rv"><span>${d[0]}</span><p>${d[1]}</p></aside>`;
    case 'code': return `<div class="code rv"><button type="button" data-copy>Copy</button><pre><code>${esc(d)}</code></pre></div>`;
    case 'note': return `<p class="note-i">${d}</p>`;
    case 'subprocessors': return subTable();
    default: return '';
  }
};
function subTable() {
  const list = (Array.isArray(CONFIG.subprocessors) ? CONFIG.subprocessors : []).slice();
  /* Community runs on Supabase as soon as it is configured, so it is listed whenever it is */
  if (CONFIG.supabaseUrl && !list.some(x => /supabase/i.test(asText(x.name) || ''))) list.push({ name: 'Supabase', purpose: 'Community: accounts, posts, files and messages', location: 'The region chosen for the project, and the United States' });
  if (!list.length) return `<div class="warn">No providers are listed yet. This page will name each company that hosts this website or delivers messages sent to us.</div>`;
  const val = v => esc(asText(v) || '-');
  return tableHtml([['Provider', 'Purpose', 'Location'], ...list.map(x => [val(x.name), val(x.purpose), val(x.location)])]);
}
const toc = (heads) => `<nav class="toc rv" aria-label="On this page"><h4>On this page</h4><ol>${heads.map(([id, h]) => `<li><button type="button" data-jump="${id}">${h}</button></li>`).join('')}</ol></nav>`;
const shareBtn = () => `<button class="share" type="button" data-share>${ic('share')}<span>Share</span></button>`;

function article(slug) {
  const a = bySlug(slug);
  if (!a) return null;
  const d = a.en;
  const pillar = a.pillar && bySlug(a.pillar);
  const scenario = C.cases.find(x => x.slug === a.case);
  const scenarioBlock = scenario ? `<a class="scenario rv" href="#/cases/${scenario.slug}"><span>Illustrative scenario · ${scenario.area}</span><b>${scenario.title}</b><p>${scenario.summary}</p><em>Read the scenario +</em></a>` : '';
  const related = [a.pillar, ...ARTICLES.filter(x => x.pillar === a.slug || (a.pillar && x.pillar === a.pillar)).map(x => x.slug), ...ARTICLES.map(x => x.slug)]
    .filter((s, i, arr) => s && s !== a.slug && arr.indexOf(s) === i).slice(0, 3);
  const heads = d.sections.map((s, i) => [`s${i}`, s.h]).concat([['faq', 'Frequently asked questions']]);
  const html = `
  <div class="progress" id="prog"></div>
  <article class="wrap article">
    <a class="crumb" href="#/guides">← Back to guides</a>
    <div class="byline">Last updated ${fmtDate(UPDATED, false)} · {b} team · ${minutes(a)}</div>
    <h1 class="enter">${d.title}</h1>
    ${shareBtn()}
    ${pillar ? `<p class="partof"><span>Part of the guide</span> <a class="u" href="#/guides/${pillar.slug}">${pillar.en.title}</a></p>` : ''}
    <div class="callout rv">${d.callout.map(x => `<p>${x}</p>`).join('')}</div>
    ${toc(heads)}
    ${d.sections.map((s, i) => `<h2 class="rv" id="s${i}">${s.h}</h2>${s.b.map(block).join('')}${i === 3 ? scenarioBlock : ''}`).join('')}
    <h2 class="rv" id="faq">Frequently asked questions</h2>
    ${d.faq.map(([q, ans]) => `<div class="faq-x rv"><h3>${q}</h3><p>${ans}</p></div>`).join('')}
    <div class="useful rv"><p>Found this useful? Send it to someone who needs it.</p>${shareBtn()}</div>
  </article>
  <section class="wrap cta">
    <p class="eyebrow rv">{p}</p>
    <h2 class="rv">Put it into practice</h2>
    <p class="rv" style="--d:90ms">Try the rules in the simulator, then create a vault and start small.</p>
    <div class="rv" style="--d:180ms">${startActions()}</div>
  </section>
  <section class="sec wrap" style="padding-top:0;padding-bottom:70px">${label('Read next', ['All guides', '#/guides'])}${guideList(related, true)}</section>`;
  return { html, title: d.title, desc: d.desc };
}

/* ---------------------------------------------------------------- SCENARIOS */
const sampleNote = () => 'Illustrative scenarios, not customer results. Each assumes payees that accept ETH on Robinhood Chain.';
function cases() {
  const html = `
  ${pageHero('Use cases', 'What a budgeted agent could do', [sampleNote()])}
  <section class="wrap sec"><div class="caselist">${C.cases.map((x, i) => `
    <a class="caseitem rv" href="#/cases/${x.slug}">
      <div class="k">Scenario ${String(i + 1).padStart(2, '0')} · ${x.sector}</div>
      <h2>${x.area}</h2><h3>${x.title}</h3><p class="copy">${x.summary}</p>
      <span class="more">Read the scenario <b>+</b></span></a>`).join('')}</div></section>
  ${cta('Try one of these', 'Set up the rules in the simulator first, then use a very small budget.')}`;
  return { html, title: 'Use cases', desc: sampleNote() };
}
function caseDetail(slug) {
  const i = C.cases.findIndex(x => x.slug === slug);
  if (i < 0) return null;
  const x = C.cases[i], next = C.cases[(i + 1) % C.cases.length];
  const html = `
  <section class="wrap page-hero">
    <a class="crumb" href="#/cases">← Use cases</a>
    <p class="eyebrow enter" style="margin-top:16px">Illustrative scenario · ${x.sector} · ${x.area}</p>
    <h1 class="enter" style="--d:90ms">${x.title}</h1>
    <p class="lead enter" style="--d:180ms">${x.summary}</p>
  </section>
  <section class="sec wrap">${label('The situation')}<p class="lead rv" style="margin-top:24px">${x.situation}</p></section>
  <section class="sec wrap">${label('The approach')}${stepList(x.approach.map((t, k) => [String(k + 1).padStart(2, '0'), '', t])).replaceAll('<h3></h3>', '')}</section>
  <section class="sec wrap">${label('What changes')}<ul class="plist">${x.changes.map(t => `<li class="rv"><span>${t}</span></li>`).join('')}</ul></section>
  <section class="sec wrap">${label('How to measure it')}<div class="narrow">${tableHtml([['Measure', 'How'], ...x.measure])}</div>
    <p class="note">This scenario is illustrative. No results are claimed.</p></section>
  <section class="sec wrap">${label('Related guides', ['All guides', '#/guides'])}${guideList(x.guides)}
    <div class="right"><a class="more" href="#/cases/${next.slug}">Next scenario: ${next.area} <b>+</b></a></div></section>
  ${cta('Does this sound familiar?', 'Try these rules in the simulator before you add funds.')}`;
  return { html, title: `${x.area} · Scenario`, desc: x.summary };
}

/* ---------------------------------------------------------------- FAQ & ABOUT */
function faqPage() {
  const groups = [['{p}', C.faq], ...C.faqMore];
  const html = `
  ${pageHero('FAQ', 'Questions, answered plainly', ['Pick a topic or scroll through everything.'],
    `<div class="tabs enter" style="--d:260ms">${groups.map(([t], i) => `<button type="button" data-jump="g${i}">${t}</button>`).join('')}</div>`)}
  ${groups.map(([t, list], i) => `<section class="sec wrap" id="g${i}">${label(t)}${accordion(list)}</section>`).join('')}
  ${cta('Something else?', formReady() ? 'Send us your question and we will reply.' : 'Ask us on X.', `<div class="actions center">${contactBtn('Get in touch')}</div>`)}`;
  return { html, title: 'FAQ', desc: 'Answers about the vault, security, agents and using real funds.' };
}

function about() {
  const html = `
  ${pageHero('About', 'Limits that do not depend on the agent behaving',
    ['{b} is built on a simple idea: if software can spend money, the limit should be enforced somewhere the software cannot talk its way around.'])}
  <section class="sec wrap">${label('Why we exist')}
    <h2 class="rv" style="max-width:17em">An agent with a whole wallet is one bad instruction away from an empty one.</h2>
    <p class="lead rv" style="margin-top:22px">Assistants are starting to buy things for people. We work on the layer between the two: a vault with clear rules, a person for the bigger decisions and a record anyone can check.</p></section>
  <section class="sec wrap">${label('What we care about')}${cards([['01', 'Owner control', 'You deploy the vault and only your wallet changes it.'], ['02', 'Small budgets', 'Start with the least an agent needs and widen with evidence.'], ['03', 'Readable code', 'One contract, published with the site, without an upgrade switch.'], ['04', 'People decide', 'Larger payments wait for a human yes.'], ['05', 'Open standards', 'MCP for assistants and ordinary Ethereum calls for everything else.'], ['06', 'Plain language', 'Limits and risks should make sense before you sign.']], 'three')}</section>
  <section class="sec wrap">${label('What we will not do')}${plist([['Hold your funds or keys.', 'The vault is yours.'], ['Call unfinished work finished.', 'The roadmap says what is not built.'], ['Claim a review that has not happened.', 'The contract is unaudited and we say so.']])}</section>
  <section class="sec wrap">${label('Contact')}
    <dl class="facts rv">
      ${CONFIG.companyName ? `<div><dt>Company</dt><dd>${esc(CONFIG.companyName)}</dd></div>` : ''}
      ${CONFIG.companyAddress ? `<div><dt>Address</dt><dd>${esc(CONFIG.companyAddress)}</dd></div>` : ''}
      <div><dt>Write to us</dt><dd>{contact}</dd></div>
      ${xHandle() ? `<div><dt>X</dt><dd><a class="u" href="${esc(xProfile())}" target="_blank" rel="noopener">@${xHandle()}</a></dd></div>` : ''}
    </dl></section>
  ${cta('Look before you trust', 'Read the contract, try the simulator, then decide.', `<div class="actions center"><a class="btn" href="#/contract">Read the contract</a><a class="more" href="#/simulator">Try the simulator <b>+</b></a></div>`)}`;
  return { html, title: 'About', desc: 'What we believe and what we will not claim.' };
}

/* ---------------------------------------------------------------- CONTACT FORM */
const TOPICS = () => [['question', 'Question'], ['integration', 'Integration'], ['security', 'Security report'], ['other', 'Something else']];
const CONTACT_LEAD = 'Questions, integration ideas and security reports are welcome. Never send a private key or recovery phrase.';
const contactAside = () => `<aside class="after enter" style="--d:320ms">
      <h3>Before you write</h3>
      ${stepList([['01', 'Check the guides', 'Setup and safety questions are often answered there.'], ['02', 'Security reports', 'Describe the steps privately. Do not test against other people’s vaults.'], ['03', 'Keep secrets out', 'We never need a key or recovery phrase.']])}
      ${CONFIG.contactEmail ? `<p class="copy">Prefer email? {contact}</p>` : ''}
    </aside>`;
const X_MAX = 240;
function contactX() {
  const field = (name, text, input) => `<div class="field" data-field="${name}"><label for="f-${name}">${text}</label>${input}<p class="err" id="e-${name}" hidden></p></div>`;
  const handle = xHandle();
  const html = `
  ${pageHero('Contact', 'Get in touch', [CONTACT_LEAD])}
  <section class="wrap demo-grid">
    <form class="form enter" style="--d:240ms" id="contactForm" data-mode="x" novalidate>
      <h2 class="form-h">Message us on X</h2>
      <p class="form-sub">Write here, then post it from your own X account.</p>
      ${field('topic', 'Topic', `<select id="f-topic" name="topic">${TOPICS().map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select>`)}
      <div id="x-message">${field('message', 'Message *', `<textarea id="f-message" name="message" rows="5" maxlength="${X_MAX}"></textarea>`)}<p class="count" id="x-count">0 / ${X_MAX}</p></div>
      <p class="x-note" id="x-note"></p>
      <button class="btn" type="submit">Continue on X</button>
      <a class="more" href="${esc(xProfile())}" target="_blank" rel="noopener">Open ${handle ? '@' + handle : 'our X page'} <b>+</b></a>
      <div class="result" id="result" role="status" aria-live="polite"></div>
    </form>
    ${contactAside()}
  </section>`;
  return { html, title: 'Contact', desc: 'Send a question, an integration idea or a security report.' };
}
/* a security report is never put into a public post */
function paintContact() {
  const f = $('#contactForm[data-mode="x"]'); if (!f) return;
  const secure = f.elements.namedItem('topic').value === 'security';
  $('#x-message').hidden = secure;
  $('#x-note').textContent = secure
    ? 'Do not post the details. This prepares a short public post that asks for a private channel. Share your report only once you have one.'
    : 'Posts on X are public. Leave out personal details.';
  $('button[type="submit"]', f).textContent = secure ? 'Ask for a private channel' : 'Continue on X';
  $('#x-count').textContent = `${f.elements.namedItem('message').value.length} / ${X_MAX}`;
}
function submitX(v) {
  const secure = v.topic === 'security', message = String(v.message || '').trim();
  if (!secure) {
    setError('message', message ? '' : 'Please write your message.');
    if (!message) { $('#f-message').focus(); return; }
  }
  const handle = xHandle(), topic = (TOPICS().find(t => t[0] === v.topic) || TOPICS()[0])[1];
  const text = `${handle ? `@${handle} ` : ''}${secure ? 'I have a security report. Please contact me so I can send the details privately.' : `${topic}: ${message}`}`;
  const url = 'https://x.com/intent/tweet?text=' + encodeURIComponent(text);
  window.open(url, '_blank', 'noopener');
  showResult('info', 'X should open with your post ready. It is sent only when you press Post there. If nothing opened, use the button below or copy the text.', text, ['Open X', url]);
}
function contact() {
  if (!formReady()) return contactX();
  const field = (name, text, input) => `<div class="field" data-field="${name}"><label for="f-${name}">${text}</label>${input}<p class="err" id="e-${name}" hidden></p></div>`;
  const opt = list => list.map(([v, n]) => `<option value="${v}">${n}</option>`).join('');
  const html = `
  ${pageHero('Contact', 'Get in touch', [CONTACT_LEAD])}
  <section class="wrap demo-grid">
    <form class="form enter" style="--d:240ms" id="contactForm" novalidate>
      ${field('name', 'Your name *', '<input id="f-name" name="name" autocomplete="name" maxlength="100" required>')}
      ${field('email', 'Email *', '<input id="f-email" name="email" type="email" autocomplete="email" maxlength="150" required>')}
      <div class="two">
        ${field('company', 'Project or company', '<input id="f-company" name="company" autocomplete="organization" maxlength="120">')}
        ${field('topic', 'Topic', `<select id="f-topic" name="topic">${opt(TOPICS())}</select>`)}
      </div>
      ${field('message', 'Message', '<textarea id="f-message" name="message" rows="5" maxlength="2000"></textarea>')}
      <div class="hp" aria-hidden="true"><label>Leave empty<input name="fax_check" tabindex="-1" autocomplete="off"></label></div>
      <div class="field" data-field="consent"><label class="tick"><input type="checkbox" name="consent" id="f-consent" value="yes"><span>I agree that {company} may use these details to reply to me, as described in the <a class="u" href="#/privacy">privacy policy</a>. *</span></label><p class="err" id="e-consent" hidden></p></div>
      <button class="btn" type="submit">Send message</button>
      <div class="result" id="result" role="status" aria-live="polite"></div>
    </form>
    ${contactAside()}
  </section>`;
  return { html, title: 'Contact', desc: 'Send a question, an integration idea or a security report.' };
}

/* ---------------------------------------------------------------- LEGAL & 404 */
function legal(key) {
  const doc = LEGAL[key], d = doc.en;
  const draft = !CONFIG.companyName || !formReady();
  const html = `
  <article class="wrap article legal">
    <p class="eyebrow">Legal</p>
    <h1 class="enter">${d.title}</h1>
    <div class="byline">Last updated ${fmtDate(doc.updated)}</div>
    ${draft ? `<div class="warn">Draft version: the operator’s company details have not been published yet.</div>` : ''}
    <div class="callout rv">${d.callout.map(x => `<p>${x}</p>`).join('')}</div>
    ${toc(d.sections.map((s, i) => [`s${i}`, s.h]))}
    ${d.sections.map((s, i) => `<h2 class="rv" id="s${i}">${i + 1}. ${s.h}</h2>${s.b.map(block).join('')}`).join('')}
    <nav class="legalnav rv" aria-label="Other legal documents"><h4>Other legal documents</h4>${LEGAL_ORDER.filter(k => k !== key && has(LEGAL, k)).map(k => `<a class="u" href="#/${k}">${LEGAL[k].en.title}</a>`).join('')}</nav>
  </article>`;
  return { html, title: d.title, desc: d.desc };
}
function notFound() {
  const html = `<section class="wrap hero"><div><p class="eyebrow">404</p><h1>This page is not here.</h1><p class="lead" style="margin-top:20px">The link may be old or mistyped.</p><div class="actions"><a class="btn" href="#top">Back home</a><a class="more" href="#/guides">Browse guides <b>+</b></a></div></div></section>`;
  return { html, title: 'Not found' };
}

/* ---------------------------------------------------------------- header, menu, footer */
const NAV = () => [['How it works', '#how'], ['Simulator', '#/simulator'], ['Agents', '#/agents'], ['Community', '#/community'], ['Docs', '#/guides']];
const NAV_MORE = () => [['Network', '#/network'], ['Spending', '#/pay'], ['Contract', '#/contract'], ['Roadmap', '#/roadmap'], ['Use cases', '#/cases']];
/* the repository, once its address is set in config.js; "path" points to a file inside it */
const repoUrl = (path = '') => CONFIG.githubUrl ? CONFIG.githubUrl.replace(/\/+$/, '') + path : '';
const repoIcon = () => repoUrl() ? `<a class="hgh" href="${esc(repoUrl())}" target="_blank" rel="noopener" aria-label="{b} on GitHub" title="Source code on GitHub">${BRAND_ICONS.github}</a>` : '';
/* social icons in the footer; until a GitHub address is set, that icon opens the contract source on this site */
function socialLinks() {
  const out = (url, name, icon) => `<a href="${esc(url)}" target="_blank" rel="noopener" aria-label="{b} on ${name}">${icon}</a>`;
  return `<div class="social">${out(xProfile(), 'X', BRAND_ICONS.x)}${CONFIG.githubUrl
    ? out(CONFIG.githubUrl, 'GitHub', BRAND_ICONS.github)
    : `<a href="#/contract" data-source aria-label="Read the contract source code" title="Read the contract source code">${BRAND_ICONS.github}</a>`}</div>`;
}
function chrome() {
  const brand = `<a class="logo" href="#top" aria-label="{b} home">${LOGO}<span>{l}</span></a>`;
  const open = '<a class="btn" href="#/app">Open app</a>';
  $('#header').innerHTML = T(`<div class="wrap">${brand}
    <div class="head-end"><nav class="nav" aria-label="Main">${NAV().map(([n, h]) => `<a class="l" href="${h}">${n}</a>`).join('')}${repoIcon()}${open}</nav>
    ${repoIcon()}<button class="burger" type="button" aria-label="Menu" aria-expanded="false" aria-controls="menu"><i></i><i></i></button></div></div>`);
  const items = NAV().concat(NAV_MORE(), repoUrl() ? [['GitHub', repoUrl()]] : []);
  $('#menu').innerHTML = T(items.map(([n, h], i) => `<a class="m" style="--i:${i}" href="${esc(h)}"${h.startsWith('#') ? '' : ' target="_blank" rel="noopener"'}>${n}</a>`).join('') + open);
  const col = (t, l) => `<div><h4>${t}</h4>${l.map(([n, h]) => `<a href="${h}"${h.startsWith('#') ? '' : ' target="_blank" rel="noopener"'}>${n}</a>`).join('')}</div>`;
  $('#footer').innerHTML = T(`<div class="wrap"><div class="top">
      <div>${brand}<p class="meta">© {y} {b}<br>Spending rules for AI agents<br>Built for Robinhood Chain${CONFIG.contactEmail ? `<br><a class="u" href="mailto:${esc(CONFIG.contactEmail)}">${esc(CONFIG.contactEmail)}</a>` : ''}</p>${CONFIG.tokenAddress ? `<p class="ca-line">$${esc(CONFIG.tokenSymbol || 'LOOM')} CA: <code>${esc(CONFIG.tokenAddress)}</code> <button type="button" class="mini" data-copytext="${esc(CONFIG.tokenAddress)}"><span>Copy</span></button></p>` : ''}${socialLinks()}</div>
      <div class="fcols">
        ${col('Product', [['App', '#/app'], ['Community', '#/community'], ['Simulator', '#/simulator'], ['Agents', '#/agents'], ['Network', '#/network'], ['Contract', '#/contract']])}
        ${col('Explore', [['What agents pay for', '#/pay'], ['Use cases', '#/cases'], ['Roadmap', '#/roadmap'], ['FAQ', '#/faq'], ['About', '#/about'], ['Contact', '#/contact']])}
        ${col('Docs', [...FOOT_GUIDES.map(s => [short(s), `#/guides/${s}`]), ['All guides', '#/guides'], ['Robinhood Chain docs', DOCS_URL]])}
        ${col('Legal', [['Privacy', '#/privacy'], ['Terms of use', '#/terms'], ['Risk disclosure', '#/risks'], ['Sub-processors', '#/subprocessors'], ['Cookies', '#/cookies']])}
      </div></div></div>`);
}
function closeMenu() { document.body.classList.remove('menu-open'); const b = $('.burger'); if (b) b.setAttribute('aria-expanded', 'false'); }

/* ---------------------------------------------------------------- effects */
let cleanups = [], scrollers = [], ticking = false;
const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; $('#header').classList.toggle('scrolled', scrollY > 8); scrollers.forEach(f => f()); }); } };

function reveals() {
  const timers = [];
  const logIn = el => $$('.log-r', el).forEach((r, i) => timers.push(setTimeout(() => r.classList.add('in'), 350 + i * 420)));
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const el = e.target; io.unobserve(el); el.classList.add('in');
    if (el.hasAttribute('data-log')) logIn(el);
  }), { rootMargin: '0px 0px -7% 0px', threshold: 0.01 });
  $$('#app .rv').forEach(el => io.observe(el));
  cleanups.push(() => { io.disconnect(); timers.forEach(clearTimeout); });
  /* elements already scrolled past (anchor jump / fast scroll) show at once */
  scrollers.push(() => $$('#app .rv:not(.in)').forEach(el => { if (el.getBoundingClientRect().bottom < 0) { el.classList.add('in'); $$('.log-r', el).forEach(r => r.classList.add('in')); } }));
}

function typewriter() {
  const el = $('#tw'); if (!el) return;
  const words = C.hero.swap.map(TP), caret = el.nextElementSibling;
  if (reduced) { el.textContent = words[1]; return; }
  let w = 0, n = words[0].length, del = true, id;
  const step = () => {
    caret.classList.add('busy');
    let wait;
    if (del) { n--; wait = 65; if (n <= 0) { del = false; w = (w + 1) % words.length; wait = 280; } }
    else { n++; wait = 95 + Math.random() * 50; if (n >= words[w].length) { del = true; wait = w === 1 ? 4200 : 2200; caret.classList.remove('busy'); } }
    el.textContent = words[w].slice(0, Math.max(0, n));
    id = setTimeout(step, wait);
  };
  id = setTimeout(step, 2400);
  cleanups.push(() => clearTimeout(id));
}

/* ---- diagram: tangle -> one layer, driven by scroll ---- */
function diagram() {
  const host = $('#dg'); if (!host) return;
  const section = host.closest('.flow');
  const W = 320, H = 430, Y0 = 54, Y1 = 375, BT = 162, BB = 267, N = 84;
  const TX = [79, 159, 239], BX = [70, 129.5, 189, 248.5], PX = [124, 160, 196], QX = [118, 146, 174, 202];
  const tools = [['pen', 'Claude'], ['plane', 'MCP client'], ['code', 'Your agent']];
  const systems = [['database', 'Data APIs'], ['server', 'Compute'], ['receipt', 'Software'], ['building', 'Suppliers']];
  const wob = [-17, 9, -6, 15, 12, -14, 18, -9, -11, 16, -15, 7];
  const lines = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) {
    const k = i * 4 + j, sx = TX[i] + (j - 1.5) * 7, ex = BX[j] + (i - 1) * 8;
    const a = [], b = [];
    for (let s = 0; s < N; s++) {
      const u = s / (N - 1), y = lerp(Y0, Y1, u);
      a.push([lerp(sx, ex, smooth(u)) + wob[k] * Math.sin(Math.PI * u) + wob[(k + 5) % 12] * .35 * Math.sin(Math.PI * 2 * u), y]);
      let x;
      if (y <= BT) x = lerp(TX[i], PX[i], smoother((y - Y0) / (BT - Y0)));
      else if (y >= BB) x = lerp(QX[j], BX[j], smoother((y - BB) / (Y1 - BB)));
      else x = lerp(PX[i], QX[j], (y - BT) / (BB - BT));
      b.push([x, y]);
    }
    lines.push({ a, b });
  }
  const node = (x, y, w, [icon, name]) => {
    const src = logoSrc(name);
    return `<g class="node${src ? ' has-logo' : ''}"><rect class="frame" x="${x - w / 2}" y="${y}" width="${w}" height="40" fill="#f7f6f4" stroke="#dad7d3" stroke-width=".8"/>
    <svg class="gicon" x="${x - 8}" y="${y + 7}" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#161615" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[icon]}</svg>
    ${src ? `<image href="${esc(src)}" x="${x - 8}" y="${y + 7}" width="16" height="16" preserveAspectRatio="xMidYMid meet"/>` : ''}
    <text class="nname" x="${x}" y="${y + 33}" text-anchor="middle">${name}</text></g>`;
  };
  const ports = [...TX.map(x => [x, Y0]), ...PX.map(x => [x, BT]), ...QX.map(x => [x, BB]), ...BX.map(x => [x, Y1])];
  host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${T(C.flow.aria)}">
    <g class="dashes">${lines.map(() => '<path class="dash"/>').join('')}</g>
    <g class="solids">${lines.map(() => '<path class="solid" pathLength="1"/>').join('')}</g>
    <g class="box"><rect class="boxbg" x="45" y="${BT}" width="229" height="${BB - BT}" fill="#111110"/>
      <text class="boxname" x="159.5" y="${BT + 23}" text-anchor="middle">${T('{l} vault')}</text>
      <line class="boxline" x1="58" x2="261" y1="${BT + 35}" y2="${BT + 35}" stroke="#6e6c69" stroke-width=".6"/>
      ${C.flow.items.map((t, i) => `<text class="boxitem" x="159.5" y="${BT + 55 + i * 15}" text-anchor="middle">+ ${t}</text>`).join('')}
    </g>
    ${tools.map((t, i) => node(TX[i], 14, 66, t)).join('')}${systems.map((t, i) => node(BX[i], Y1, 52, t)).join('')}
    <g class="ports" fill="#111110">${ports.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2"/>`).join('')}</g>
    <g class="movers" fill="#111110">${Array.from({ length: 7 }, () => '<circle r="1.9"/>').join('')}</g>
  </svg>`;
  const dashes = $$('.dash', host), solids = $$('.solid', host), dashG = $('.dashes', host);
  const box = $('.box', host), bline = $('.boxline', host), items = $$('.boxitem', host);
  const rects = $$('.node .frame', host), portG = $('.ports', host), moverG = $('.movers', host), movers = $$('circle', moverG);
  const caps = $$('.cap', section), meter = $('.meter i', section), cue = $('.cue', section);

  let target = 0, cur = 0, drawn = -1, visible = false, raf = 0, morph = 0;
  const measure = () => {
    const r = section.getBoundingClientRect(), head = $('#header').offsetHeight, pin = $('.flow-pin', section).offsetHeight;
    /* start just before it sticks so the lines begin drawing as it enters */
    const lead = pin * .12;
    target = clamp((head + lead - r.top) / (r.height - pin + lead));
  };
  const pathD = pts => 'M' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
  const render = p => {
    const draw = clamp((p - .10) / .22), bx = smooth(clamp((p - .22) / .17));
    morph = smooth(clamp((p - .40) / .32));
    const det = clamp((p - .70) / .18);
    lines.forEach((l, k) => {
      const d = pathD(l.a.map((pt, s) => [lerp(pt[0], l.b[s][0], morph), pt[1]]));
      dashes[k].setAttribute('d', d); solids[k].setAttribute('d', d);
      const local = clamp(draw * 1.55 - ((k * 5) % 12) / 22);
      solids[k].style.strokeDashoffset = 1 - local;
      solids[k].style.opacity = local > .001 ? 1 : 0;
    });
    dashG.style.opacity = 1 - clamp(draw * 1.1) * .45 - morph * .55;
    const sy = lerp(.86, 1, bx), sx = lerp(.95, 1, bx);
    box.style.opacity = bx;
    box.setAttribute('transform', `translate(159.5 214.5) scale(${sx} ${sy}) translate(-159.5 -214.5)`);
    bline.style.opacity = clamp(det * 2 - .2);
    items.forEach((t, i) => { const o = clamp(det * 2.4 - .6 - i * .38); t.style.opacity = o; t.setAttribute('transform', `translate(0 ${(1 - o) * 5})`); });
    const shade = Math.round(lerp(218, 22, morph));
    rects.forEach(r => r.setAttribute('stroke', `rgb(${shade},${shade - 1},${shade - 3})`));
    portG.style.opacity = clamp((morph - .8) * 5);
    moverG.style.opacity = clamp((morph - .92) * 13);
    const after = p > .46;
    caps.forEach(c => c.classList.toggle('on', (c.dataset.cap === 'after') === after));
    meter.style.transform = `scaleX(${p})`;
    cue.classList.toggle('off', p > .075);
  };
  /* dots travel along the final paths */
  const routes = [[0, 'top', 0], [1, 'top', .45], [2, 'top', .7], [0, 'bot', .2], [1, 'bot', .62], [2, 'bot', .05], [3, 'bot', .83]];
  const at = (pts, y) => { const f = clamp((y - Y0) / (Y1 - Y0)) * (N - 1), i = Math.floor(f), g = f - i, a = pts[i], b = pts[Math.min(N - 1, i + 1)]; return [lerp(a[0], b[0], g), y]; };
  const loop = t => {
    raf = 0;
    if (!visible) return;
    cur += (target - cur) * (reduced ? 1 : .13);
    if (Math.abs(target - cur) < .0004) cur = target;
    if (Math.abs(cur - drawn) > .0002) { render(cur); drawn = cur; }
    if (morph > .92 && !reduced) routes.forEach(([n, side, off], k) => {
      const u = ((t / 2600) + off) % 1;
      const line = side === 'top' ? lines[n * 4] : lines[n];
      const y = side === 'top' ? lerp(Y0, BT, u) : lerp(BB, Y1, u);
      const p = at(line.b, y);
      movers[k].setAttribute('cx', p[0]); movers[k].setAttribute('cy', p[1]);
    });
    raf = requestAnimationFrame(loop);
  };
  const io = new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; if (visible && !raf) { measure(); raf = requestAnimationFrame(loop); } });
  io.observe(section);
  scrollers.push(measure);
  measure(); cur = target; render(cur); drawn = cur;
  cleanups.push(() => { visible = false; cancelAnimationFrame(raf); io.disconnect(); });
}

/* "How it works": five isometric blocks that follow the step being read.
   A woven thread (the loom) runs beside them and ties each step to the gateway. */
const JR_TONES = [null, null, null, 'sage', 'clay'];
const JR_TONE = {
  sage: { dot: '#6f9a79', top: ['#f2f7f2', '#a9c6ae'], side: ['#a3c0a8', '#6a9373'], glow: '#7fae89', edge: '#5f8a69' },
  clay: { dot: '#cd7c4c', top: ['#fdf3ea', '#f0bb94'], side: ['#eab08a', '#c8764a'], glow: '#e29062', edge: '#b86b42' }
};
const JR_ICONS = [
  '<path d="M9 3.5v5M15 3.5v5M6.5 8.5h11V11a5.5 5.5 0 01-11 0zM12 16.5v4"/>',
  '<path d="M4.5 7h9M17 7h2.5M4.5 17h2.5M10.5 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="8.5" cy="17" r="2.2"/>',
  '<path d="M3.5 4.5H6l2 11h10l2-8H7"/><circle cx="9.5" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
  '<path d="M4.5 12.5l5 5L19.5 7"/>',
  '<path d="M4 20h16M7 20v-6M12 20V5M17 20v-9"/>'
];

function journey() {
  const host = $('#jr'); if (!host) return;
  const root = host.closest('.jr'), stage = $('.jr-stage', root), steps = $$('.jr-step', root);
  const names = C.steps.map(s => s[0].slice(s[0].indexOf(' ') + 1));
  const N = names.length, CS = Math.cos(Math.PI / 6), SN = .5;
  const SIDE = 38, RAD = 9, X0 = 86, Y0 = 92, DX = 47, DY = 27, STEM = 34, RAIL = 40;
  const pos = names.map((_, i) => [X0 + DX * i, Y0 + DY * i]);
  const f = v => v.toFixed(2);

  /* outline of one rounded square seen isometrically, starting at its back-right corner */
  const outline = [[1, -1, 270], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]].flatMap(([su, sv, a0]) => Array.from({ length: 9 }, (_, k) => {
    const a = (a0 + k * 11.25) * Math.PI / 180;
    const u = su * (SIDE / 2 - RAD) + RAD * Math.cos(a), v = sv * (SIDE / 2 - RAD) + RAD * Math.sin(a);
    return [(u - v) * CS, (u + v) * SN];
  }));
  const poly = (list, x, y) => list.map(([px, py]) => `${f(x + px)} ${f(y + py)}`).join('L');
  const topD = `M${poly(outline, 0, 0)}Z`;
  const front = outline.slice(4, 23), back = front.slice().reverse();
  const sideD = (x, y, h) => `M${poly(front, x, y - h)}L${poly(back, x, y)}Z`;

  /* floor grid */
  let grid = '';
  for (let c = -260; c <= 420; c += 25) grid += `M-40 ${f(c - 40 * .577)}L400 ${f(c + 400 * .577)}M-40 ${f(c + 40 * .577)}L400 ${f(c - 400 * .577)}`;

  /* two threads woven around a rail that runs in front of the blocks */
  const rail = (t, wave) => {
    const off = RAIL + wave * Math.sin(Math.PI * 2 * t) * 4.2;
    return [pos[0][0] + t * DX - off * CS, pos[0][1] + t * DY + off * SN];
  };
  const T0 = -.35, T1 = N - 1 + .35;
  const strand = wave => 'M' + Array.from({ length: 121 }, (_, k) => rail(lerp(T0, T1, k / 120), wave).map(f).join(' ')).join('L');

  const grads = Object.entries(JR_TONE).map(([k, c]) => `
    <linearGradient id="jr-t-${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.top[0]}"/><stop offset="1" stop-color="${c.top[1]}"/></linearGradient>
    <linearGradient id="jr-s-${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.side[0]}"/><stop offset="1" stop-color="${c.side[1]}"/></linearGradient>
    <radialGradient id="jr-g-${k}"><stop offset="0" stop-color="${c.glow}" stop-opacity=".75"/><stop offset=".55" stop-color="${c.glow}" stop-opacity=".28"/><stop offset="1" stop-color="${c.glow}" stop-opacity="0"/></radialGradient>`).join('');
  /* icons lie flat on the top face but stay upright to read */
  const icon = (i, color) => `<g transform="matrix(.92 0 0 .54 ${f(-12 * .92)} ${f(-12 * .54)})" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${JR_ICONS[i % JR_ICONS.length]}</g>`;
  const tile = i => {
    const tone = JR_TONES[i], c = tone && JR_TONE[tone];
    return `<g class="jr-tile">
      <g class="jr-plain">
        <path class="side" fill="#e4e0db" stroke="#1b1b1a" stroke-width=".9" stroke-linejoin="round"/>
        <g class="lift"><path d="${topD}" fill="#fcfbfa" stroke="#1b1b1a" stroke-width=".9"/>${icon(i, '#2b2a28')}</g>
      </g>
      ${c ? `<g class="jr-tint" opacity="0">
        <path class="side" fill="url(#jr-s-${tone})" stroke="${c.edge}" stroke-opacity=".5" stroke-width=".8" stroke-linejoin="round"/>
        <g class="lift"><path d="${topD}" fill="url(#jr-t-${tone})" stroke="#fff" stroke-width="1.3"/>${icon(i, '#33251d')}</g>
      </g>` : ''}
      <circle class="led" r="1.5"/>
    </g>`;
  };

  host.innerHTML = `<svg viewBox="0 0 360 250" role="img" aria-label="${esc(T(C.journeyAria))}">
    <defs>${grads}
      <radialGradient id="jr-fade" gradientUnits="userSpaceOnUse" cx="180" cy="135" r="205"><stop offset=".25" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>
      <mask id="jr-mask" maskUnits="userSpaceOnUse" x="-40" y="-20" width="440" height="300"><rect x="-40" y="-20" width="440" height="300" fill="url(#jr-fade)"/></mask>
    </defs>
    <path d="${grid}" fill="none" stroke="#d9d5d0" stroke-width=".55" mask="url(#jr-mask)"/>
    <g>${pos.map(([x, y], i) => JR_TONES[i] ? `<ellipse class="jr-glow" data-i="${i}" cx="${x}" cy="${y + 7}" rx="62" ry="34" fill="url(#jr-g-${JR_TONES[i]})" opacity="0"/>` : '').join('')}</g>
    <g fill="none" stroke-linecap="round">
      <path d="${strand(1)}" stroke="#c9c5bf" stroke-width=".7" stroke-dasharray="1.5 3"/>
      <path class="jr-thread" d="${strand(1)}" pathLength="1" stroke="#6f8f77" stroke-width="1"/>
      <path class="jr-thread" d="${strand(-1)}" pathLength="1" stroke="#1b1b1a" stroke-width=".7" stroke-opacity=".55"/>
      ${pos.map((_, i) => { const a = rail(i, 0), b = [pos[i][0] - 21.5 * CS, pos[i][1] + 21.5 * SN]; return `<g class="jr-spur" opacity="0"><line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke="#1b1b1a" stroke-width=".7"/><circle cx="${f(a[0])}" cy="${f(a[1])}" r="2.1" fill="#1b1b1a"/></g>`; }).join('')}
    </g>
    <g class="jr-beads" fill="#55805f"><circle r="2.3"/><circle r="1.7"/></g>
    <g>${pos.map((_, i) => tile(i)).join('')}</g>
    <g>${names.map((n, i) => `<g class="jr-pin" opacity="0">
      <line stroke="#1b1b1a" stroke-width=".8"/><circle class="foot" r="1.5" fill="#1b1b1a"/>
      <g class="tag"><rect y="-20" height="20" rx="5.5" fill="#f8f7f5" stroke="#1b1b1a" stroke-width=".9"/>
        ${JR_TONES[i] ? `<circle class="tdot" cy="-10" r="2.5" fill="${JR_TONE[JR_TONES[i]].dot}"/>` : ''}
        <text y="-6.4" text-anchor="middle">${esc(n)}</text></g></g>`).join('')}</g>
  </svg>`;

  const tiles = $$('.jr-tile', host).map(g => ({
    g, sides: $$('.side', g), lifts: $$('.lift', g), plain: $('.jr-plain', g), tint: $('.jr-tint', g), led: $('.led', g)
  }));
  const pins = $$('.jr-pin', host).map(g => ({ g, line: $('line', g), foot: $('.foot', g), tag: $('.tag', g) }));
  const glows = $$('.jr-glow', host), threads = $$('.jr-thread', host), spurs = $$('.jr-spur', host);
  const beadG = $('.jr-beads', host), beads = $$('circle', beadG);

  /* size every label to its text (again once the web font is ready) */
  const fit = () => pins.forEach(({ tag }) => {
    const text = $('text', tag), dot = $('.tdot', tag), len = text.getComputedTextLength(); if (!len) return;
    const w = len + 15 + (dot ? 10 : 0);
    $('rect', tag).setAttribute('x', f(-w / 2)); $('rect', tag).setAttribute('width', f(w));
    text.setAttribute('x', dot ? 5 : 0);
    if (dot) dot.setAttribute('cx', f(-w / 2 + 9.5));
  });
  fit();
  if (document.fonts) document.fonts.ready.then(fit);

  let active = 0, visible = false, raf = 0, last = 0, born = null;
  const cur = { h: Array(N).fill(5), show: Array(N).fill(0), focus: Array(N).fill(0), tint: Array(N).fill(0), rise: Array(N).fill(reduced ? 1 : 0), prog: 0 };
  const goal = i => ({
    h: i === active ? 17 : (JR_TONES[i] && i < active ? 12 : 5),
    show: i <= active && cur.rise[i] > .7 ? 1 : 0,
    focus: i === active ? 1 : 0,
    tint: JR_TONES[i] && i <= active ? 1 : 0
  });
  const paint = t => {
    tiles.forEach((el, i) => {
      const [x, y] = pos[i], h = cur.h[i], rise = cur.rise[i], tint = cur.tint[i];
      el.g.setAttribute('opacity', f(rise));
      el.g.setAttribute('transform', `translate(0 ${f((1 - rise) * 16)})`);
      el.sides.forEach(s => s.setAttribute('d', sideD(x, y, h)));
      el.lifts.forEach(l => l.setAttribute('transform', `translate(${x} ${f(y - h)})`));
      if (el.tint) { el.tint.setAttribute('opacity', f(tint)); el.plain.setAttribute('opacity', f(1 - tint * .96)); }
      el.led.setAttribute('cx', f(x + 19.5)); el.led.setAttribute('cy', f(y - h));
      el.led.setAttribute('fill', i <= active ? (tint > .5 ? '#fff' : '#5f9a6d') : '#cbc7c2');
    });
    pins.forEach((p, i) => {
      const [x, y] = pos[i], show = cur.show[i], foot = y - cur.h[i] - 10, end = foot - STEM * (.35 + .65 * show);
      p.g.setAttribute('opacity', f(show * (.46 + .54 * cur.focus[i])));
      p.line.setAttribute('x1', x); p.line.setAttribute('x2', x); p.line.setAttribute('y1', f(foot)); p.line.setAttribute('y2', f(end));
      p.foot.setAttribute('cx', x); p.foot.setAttribute('cy', f(foot));
      p.tag.setAttribute('transform', `translate(${x} ${f(end)})`);
    });
    const pulse = reduced ? 1 : .86 + .14 * Math.sin(t / 620);
    glows.forEach(g => g.setAttribute('opacity', f(cur.tint[+g.dataset.i] * pulse)));
    const reach = clamp((cur.prog - T0) / (T1 - T0)) * cur.rise[0];
    threads.forEach(p => { p.style.strokeDasharray = '1 1'; p.style.strokeDashoffset = (1 - reach).toFixed(4); p.style.opacity = reach > .002 ? 1 : 0; });
    spurs.forEach((s, i) => s.setAttribute('opacity', f(cur.show[i])));
    beadG.setAttribute('opacity', reduced ? 0 : f(cur.rise[0]));
    if (!reduced) beads.forEach((b, k) => {
      const u = (t / 1900 + k * .5) % 1, at = rail(lerp(T0, cur.prog, u), k ? -1 : 1);
      b.setAttribute('cx', f(at[0])); b.setAttribute('cy', f(at[1])); b.setAttribute('opacity', f(Math.min(1, Math.sin(Math.PI * u) * 2.2)));
    });
  };
  /* the thread stops just past the block being read */
  const reachGoal = () => active + .22;
  const snap = () => {
    for (let i = 0; i < N; i++) { const g = goal(i); cur.h[i] = g.h; cur.show[i] = g.show; cur.focus[i] = g.focus; cur.tint[i] = g.tint; }
    cur.prog = reachGoal(); paint(0);
  };
  const loop = t => {
    raf = 0;
    if (!visible) return;
    const dt = last ? Math.min(64, t - last) : 16, k = 1 - Math.exp(-dt / 125); last = t;
    if (born === null) born = t;
    for (let i = 0; i < N; i++) {
      cur.rise[i] = smooth(clamp((t - born - i * 95) / 520));
      const g = goal(i);
      cur.h[i] = lerp(cur.h[i], g.h, k); cur.show[i] = lerp(cur.show[i], g.show, k);
      cur.focus[i] = lerp(cur.focus[i], g.focus, k); cur.tint[i] = lerp(cur.tint[i], g.tint, k * .7);
    }
    cur.prog = lerp(cur.prog, reachGoal(), k * .8);
    paint(t);
    raf = requestAnimationFrame(loop);
  };

  /* must match the side-by-side media queries in the stylesheet */
  const wide = window.matchMedia('(min-width:960px), (min-width:640px) and (max-height:560px)');
  const measure = () => {
    let next = 0;
    if (wide.matches) {
      let best = Infinity;
      steps.forEach((el, i) => { const r = el.getBoundingClientRect(), d = Math.abs((r.top + r.bottom) / 2 - innerHeight * .52); if (d < best) { best = d; next = i; } });
    } else {
      const under = stage.getBoundingClientRect().bottom, line = under + Math.max(60, (innerHeight - under) * .42);
      steps.forEach((el, i) => { if (el.getBoundingClientRect().top <= line) next = i; });
    }
    if (next === active) return;
    active = next;
    steps.forEach((el, i) => el.classList.toggle('on', i === active));
    if (reduced) snap();
  };
  measure();
  let io = null;
  if (reduced) snap();
  else {
    io = new IntersectionObserver(es => {
      visible = es[es.length - 1].isIntersecting;
      if (visible && !raf) { measure(); last = 0; raf = requestAnimationFrame(loop); }
    }, { rootMargin: '0px 0px -12% 0px' });
    io.observe(stage);
    paint(0);
  }
  scrollers.push(measure);
  cleanups.push(() => { visible = false; cancelAnimationFrame(raf); if (io) io.disconnect(); });
}

function tilt() {
  const stages = $$('.glass-stage'); if (!stages.length || reduced) return;
  const run = () => stages.forEach(s => {
    const r = s.getBoundingClientRect();
    if (r.bottom < -50 || r.top > innerHeight + 50) return;
    const c = clamp((r.top + r.height / 2) / innerHeight, -.1, 1.1), g = $('.glass', s);
    g.style.setProperty('--ry', (9 + c * 9).toFixed(2) + 'deg');
    g.style.setProperty('--rx', ((c - .5) * 5 + 1).toFixed(2) + 'deg');
    g.style.setProperty('--ty', ((c - .5) * 10).toFixed(1) + 'px');
  });
  scrollers.push(run); run();
}

/* ---------------------------------------------------------------- living cards
   The three glass cards act out their own text in a loop. Time is the only input,
   so each frame can be drawn for any moment. Without motion (reduced-motion setting)
   they keep the finished state written in the markup. */
function liveCards() {
  const glass = $$('.glass'); if (glass.length !== 3 || reduced) return;
  const [A, B, D] = C.cards;
  const k = (t, a, b) => smooth(clamp((t - a) / (b - a)));          // 0 → 1 between two moments
  const bump = (t, a, len = .45) => Math.sin(Math.PI * clamp((t - a) / len));
  const memo = new WeakMap();
  const put = (el, key, v, write) => {                              // touch the page only on change
    let m = memo.get(el); if (!m) memo.set(el, m = {});
    if (m[key] !== v) { m[key] = v; write(v); }
  };
  const css = (el, prop, v) => put(el, prop, String(v), x => el.style.setProperty(prop, x));
  const text = (el, v) => put(el, 'text', TP(v), x => { el.textContent = x; });
  const state = (dot, mode, label) => { put(dot, 'mode', mode, x => { dot.dataset.s = x; }); text($('b', dot), label); };
  const pop = (el, t, at, by = .22) => css(el, 'transform', `scale(${(1 + by * bump(t, at)).toFixed(3)})`);
  const slideIn = (row, t, i, dim = 1) => {
    const on = k(t, .1 + i * .18, .65 + i * .18);
    css(row, 'opacity', (on * dim).toFixed(3));
    css(row, 'transform', `translateX(${((on - 1) * 18).toFixed(1)}px)`);
  };

  /* 1. search a playbook, someone edits it, everyone gets the new version */
  const playbooks = g => {
    const rows = $$('.g-tr', g), hl = $('.g-hl', g), save = $('.g-save', g), typed = $('.g-typed', g),
      hint = $('.g-ph', g), caret = $('.g-caret', g), foot = $('.g-ft', g), dot = $('.dot', rows[1]);
    return t => {
      const focus = k(t, 2.3, 2.7) - k(t, 5.1, 5.6);
      rows.forEach((r, i) => slideIn(r, t, i, i === 1 ? 1 : 1 - .6 * focus));
      css(hl, 'opacity', k(t, .6, 1).toFixed(3));
      css(hl, 'transform', `translateY(${(26 * (k(t, 2.2, 2.7) - k(t, 7, 7.6))).toFixed(1)}px)`);
      const q = A.live.query, typing = t > 1.1 && t < 7.2;
      const n = t < 6.6 ? Math.round(q.length * clamp((t - 1.35) / .9)) : Math.round(q.length * (1 - clamp((t - 6.6) / .45)));
      text(typed, q.slice(0, n));
      css(hint, 'display', typing || n ? 'none' : 'inline');
      css(caret, 'opacity', typing && ((t > 1.35 && t < 2.3) || Math.floor(t * 2.4) % 2 === 0) ? 1 : 0);
      const editing = t >= 3.1 && t < 4.8, fresh = t >= 4.8 && t < 6.6;
      state(dot, editing ? 'warn' : 'ok', editing ? A.live.editing : fresh ? A.live.fresh : A.rows[1][2]);
      pop(dot, t, 4.8);
      css(save, 'transform', `scaleX(${clamp((t - 3.1) / 1.7).toFixed(3)})`);
      css(save, 'opacity', (k(t, 3.05, 3.2) - k(t, 4.95, 5.35)).toFixed(3));
      pop($('.dot', rows[0]), t, 5.35, .3); pop($('.dot', rows[2]), t, 5.65, .3);
      text(foot, editing ? A.live.saving : fresh ? A.live.saved : A.foot);
      css(foot, 'opacity', (1 - .85 * (bump(t, 3, .3) + bump(t, 4.7, .3) + bump(t, 6.5, .3))).toFixed(3));
    };
  };

  /* 2. assistants link one after another, then share the same layer */
  const gateway = g => {
    const rows = $$('.g-row2', g), chips = $$('.g-chip', g), hl = $('.g-hl', g), foot = $('.g-foot', g);
    return t => {
      rows.forEach((r, i) => {
        const at = .9 + i, dot = $('.dot', r), again = t >= 7.4 + i * .15;
        const mode = again || t < at ? 'wait' : t < at + .75 ? 'busy' : 'ok';
        slideIn(r, t, i);
        state(dot, mode, mode === 'ok' ? B.state : mode === 'busy' ? B.live.linking : B.live.waiting);
        pop(dot, t, at + .75);
        css(r, '--flash', bump(t, at + .72, .8).toFixed(3));
        pop($('.g-name > img', r) || $('.g-name > svg', r), t, at + .75, .3);
      });
      chips.forEach((c, j) => {
        css(c, '--lit', (k(t, 3.9 + j * .35, 4.2 + j * .35) - k(t, 7.45, 7.85)).toFixed(3));
        pop(c, t, 3.9 + j * .35, .14);
      });
      const ready = k(t, 5, 5.4) - k(t, 7.45, 7.85);
      css(foot, 'opacity', (.35 + .65 * ready).toFixed(3));
      css(foot, '--tick', ready.toFixed(3));
      css(hl, 'opacity', bump(t, 5.45, 1.5).toFixed(3));            // one sweep: all in step
      css(hl, 'transform', `translateY(${(46 * k(t, 5.55, 6.8)).toFixed(1)}px)`);
    };
  };

  /* 3. work is logged, then one switch closes a former member's access */
  const access = g => {
    const rows = $$('.g-tr', g), hl = $('.g-hl', g), last = rows[2], dot = $('.dot', last), sw = $('.g-switch', last),
      lock = $('.g-lock', last), act = $('.g-act em', last), hist = $('.g-hist', g);
    return t => {
      rows.forEach((r, i) => slideIn(r, t, i));
      css(hl, 'opacity', k(t, .7, 1.1).toFixed(3));
      css(hl, 'transform', `translateY(${(31 * (k(t, 2.1, 2.5) + k(t, 3.5, 3.9) - 2 * k(t, 7.8, 8.4))).toFixed(1)}px)`);
      [[0, 1.15, 2], [1, 2.45, 3.3]].forEach(([i, a, b]) => {
        const d = $('.dot', rows[i]), busy = t >= a && t < b;
        state(d, busy ? (i ? 'warn' : 'busy') : 'ok', busy ? D.live.busy[i] : D.rows[i][3]);
        pop(d, t, b);
      });
      const closed = t >= 4.75 && t < 7.55;
      css(sw, '--off', (k(t, 4.35, 4.75) - k(t, 7.35, 7.75)).toFixed(3));
      state(dot, closed ? 'lock' : 'open', closed ? D.rows[2][3] : D.live.active);
      text(act, closed ? D.rows[2][1] : D.live.open);
      css(act, 'opacity', (1 - .9 * (bump(t, 4.6, .3) + bump(t, 7.4, .3))).toFixed(3));
      pop(lock, t, 4.75, .6);
      css($('.g-name', last), 'opacity', (1 - .45 * (k(t, 4.75, 5.2) - k(t, 7.5, 7.9))).toFixed(3));
      pop(hist, t, 5.2, .1);
      css(hist, '--glow', bump(t, 5.1, 1.3).toFixed(3));
    };
  };

  const scenes = [[playbooks, 8.4, 1], [gateway, 8.2, .8], [access, 8.6, 1]]
    .map(([make, length, restart], i) => ({ stage: glass[i].parentElement, draw: make(glass[i]), length, restart, since: null }));
  scenes.forEach(s => s.draw(0));
  let frame = 0;
  const tick = () => {
    const now = performance.now(); let running = false;
    scenes.forEach(s => {
      if (s.since === null) return;
      running = true;
      let t = Math.max(0, now - s.since) / 1000;
      if (t >= s.length) t = s.restart + (t - s.length) % (s.length - s.restart);
      s.draw(t);
    });
    frame = running ? requestAnimationFrame(tick) : 0;
  };
  /* a card starts from the beginning when it comes into view and rests when it leaves */
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    const s = scenes.find(x => x.stage === e.target);
    if (e.isIntersecting && e.intersectionRatio >= .34) {
      if (s.since === null) s.since = performance.now();
      if (!frame) frame = requestAnimationFrame(tick);
    } else if (!e.isIntersecting) { s.since = null; s.draw(0); }
  }), { threshold: [0, .35] });
  scenes.forEach(s => io.observe(s.stage));
  cleanups.push(() => { io.disconnect(); cancelAnimationFrame(frame); frame = 0; });
}

function progressBar() {
  const bar = $('#prog'), art = $('.article'); if (!bar) return;
  const run = () => { const r = art.getBoundingClientRect(); bar.style.transform = `scaleX(${clamp(-r.top / Math.max(1, r.height - innerHeight))})`; };
  scrollers.push(run); run();
}

function pageControls() {
  const gq = $('#gq');
  if (gq) {
    const apply = () => {
      const tab = $('[data-tab].on').dataset.tab, v = gq.value.trim().toLowerCase(); let n = 0;
      $$('#glist .guide').forEach(g => { const ok = (tab === 'all' || g.dataset.cat === tab) && g.dataset.text.includes(v); g.hidden = !ok; g.classList.add('in'); if (ok) n++; });
      $('#gnone').hidden = n > 0;
    };
    gq.addEventListener('input', apply);
    $$('[data-tab]').forEach(b => b.addEventListener('click', () => {
      $$('[data-tab]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      apply();
    }));
  }
}

/*__MODULES__*/

/* ---------------------------------------------------------------- router */
const PAGES = { app: appPage, simulator, agents, network, contract: contractPage, roadmap, faq: faqPage, about, contact, demo: contact };
const DETAIL = { guides: [guides, article], cases: [cases, caseDetail], pay: [payHub, payDetail], community: [() => communityPage(''), communityPage] };
let currentKey = null, pendingJump = '';
/* values carried into the form (kept in memory, never in the URL) */
let prefill = null;

function parseHash() {
  const h = location.hash;
  if (h.startsWith('#/')) {
    const path = h.slice(2).split('?')[0];
    return { key: path.replace(/\/+$/, '') || 'home', anchor: '' };
  }
  return { key: 'home', anchor: h.slice(1) };
}

function render(key) {
  cleanups.forEach(f => f()); cleanups = []; scrollers = [];
  const [a, b, extra] = key.split('/');
  let page = null;
  if (extra === undefined) {
    if (a === 'home' && b === undefined) page = home();
    else if (has(DETAIL, a)) page = b === undefined ? DETAIL[a][0]() : DETAIL[a][1](b);
    else if (b === undefined && has(PAGES, a)) page = PAGES[a]();
    else if (b === undefined && has(LEGAL, a)) page = legal(a);
  }
  page = page || notFound();
  $('#app').innerHTML = T(page.html);
  document.title = page.title ? `${TP(page.title)} · ${CONFIG.brand}` : TP(C.meta.title);
  $('meta[name="description"]').setAttribute('content', TP(page.desc || C.meta.desc));
  $$('.nav a.l').forEach(l => l.classList.toggle('on', l.getAttribute('href') === '#/' + a));
  currentKey = key;
  if (key === 'contact') { fillForm(); paintContact(); }
}
function startEffects() { tokenSupply(); reveals(); typewriter(); diagram(); journey(); tilt(); liveCards(); progressBar(); pageControls(); liveStatus(); dappStart(); simStart(); payStart(); communityStart(); }

function route() {
  const { key, anchor } = parseHash();
  closeMenu();
  if (key !== currentKey) {
    render(key);
    window.scrollTo({ top: 0, behavior: 'instant' });
    startEffects();
    const target = pendingJump || (anchor !== 'top' && anchor);
    pendingJump = '';
    if (target) requestAnimationFrame(() => jump(target, 'instant'));
  } else if (anchor) jump(anchor);
  else window.scrollTo({ top: 0 });
  onScroll();
}
function jump(id, behavior = reduced ? 'instant' : 'smooth') {
  if (id === 'top') { window.scrollTo({ top: 0, behavior }); return; }
  const el = document.getElementById(id); if (!el) return;
  /* home sections: skip part of the top padding; article headings: leave room under the header */
  const offset = id === 'how' || id === 'security' ? -Math.min(60, innerHeight * .08) : /^g\d/.test(id) ? -40 : 34;
  const y = el.getBoundingClientRect().top + scrollY - $('#header').offsetHeight - offset;
  window.scrollTo({ top: y, behavior });
}

/* ---------------------------------------------------------------- form */
function openContact(topic) {
  closeMenu();
  prefill = { topic: topic || 'question' };
  if (currentKey === 'contact') { fillForm(); paintContact(); jump('contactForm'); ($('#f-name') || $('#f-topic')).focus({ preventScroll: true }); }
  else location.hash = '#/contact';
}
function readForm() {
  const f = $('#contactForm'); if (!f) return null;
  const v = Object.fromEntries(new FormData(f).entries());
  delete v.fax_check;
  return v;
}
function fillForm() {
  const f = $('#contactForm'); if (!f || !prefill) return;
  Object.entries(prefill).forEach(([k, v]) => {
    const el = f.elements.namedItem(k); if (!el || !v) return;
    if (el.type === 'checkbox') el.checked = true; else el.value = v;
  });
  prefill = null;
}
const validEmail = s => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
function setError(name, text) {
  const e = $('#e-' + name), input = $('#f-' + name);
  e.textContent = text || ''; e.hidden = !text;
  if (text) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', 'e-' + name); }
  else { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); }
}
function validate(v) {
  const errs = {
    name: v.name.trim() ? '' : 'Please enter your name.',
    email: validEmail(v.email.trim()) ? '' : 'Please enter a valid email address.',
    consent: v.consent ? '' : 'Please tick the box so we may reply.'
  };
  Object.entries(errs).forEach(([k, t]) => setError(k, t));
  const first = Object.keys(errs).find(k => errs[k]);
  if (first) $('#f-' + first).focus();
  return !first;
}
function compose(v) {
  const topic = (TOPICS().find(t => t[0] === v.topic) || TOPICS()[0])[1];
  return [`Name: ${v.name}`, `Email: ${v.email}`, `Project or company: ${v.company || '-'}`, `Topic: ${topic}`, '', v.message || ''].join('\n').trim();
}
/* show the send result; visitor text goes in through .value so it stays inert */
function showResult(kind, text, message, link) {
  const box = $('#result'); if (!box) return;
  box.className = 'result ' + kind;
  box.innerHTML = `<p>${text}</p>${link ? `<a class="btn ghost" href="${esc(link[1])}" target="_blank" rel="noopener">${link[0]}</a>` : ''}${message ? `<textarea readonly rows="8" aria-label="Your message"></textarea><button type="button" class="btn ghost" data-copy>Copy message</button>` : ''}`;
  if (message) $('textarea', box).value = message;
  box.scrollIntoView({ block: 'nearest', behavior: reduced ? 'instant' : 'smooth' });
}
async function submitContact(form) {
  const v = Object.assign({ consent: '', message: '', company: '' }, Object.fromEntries(new FormData(form).entries()));
  $('#result').innerHTML = ''; $('#result').className = 'result';
  if (form.dataset.mode === 'x') { submitX(v); return; }
  if (!validate(v)) return;
  const message = compose(v);
  if (v.fax_check) { showResult('bad', 'The message was not sent. Please clear any auto-filled fields and try again.', message); return; }
  if (CONFIG.formEndpoint) {
    const btn = $('button[type="submit"]', form), text = btn.textContent;
    btn.disabled = true; btn.textContent = 'Sending…';
    const data = new FormData(form); data.delete('fax_check');
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 15000);
    try {
      const res = await fetch(CONFIG.formEndpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' }, signal: ctl.signal });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      form.reset();
      showResult('good', 'Your message was sent. We will reply by email.');
    } catch (e) {
      showResult('bad', 'We could not confirm that your message was sent. Check your connection and try again, or copy your message below.' + (CONFIG.contactEmail ? ' ' + contactHtml() : ''), message);
    } finally { clearTimeout(timer); btn.disabled = false; btn.textContent = text; }
    return;
  }
  if (CONFIG.contactEmail) {
    location.href = `mailto:${CONFIG.contactEmail}?subject=${encodeURIComponent(CONFIG.product + ' · ' + (TOPICS().find(t => t[0] === v.topic) || TOPICS()[0])[1])}&body=${encodeURIComponent(message)}`;
    showResult('info', 'Your email app should open with a draft. It is sent only when you press send there. If nothing opened, copy the message and email it to ' + esc(CONFIG.contactEmail) + '.', message);
    return;
  }
}

/* ---------------------------------------------------------------- files */
function saveFile(name, blob) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/* ---------------------------------------------------------------- copy & share */
function copyText(text) {
  const fallback = () => new Promise((ok, no) => {
    const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
    document.body.appendChild(t); t.select();
    let done = false; try { done = document.execCommand('copy'); } catch (e) { done = false; }
    t.remove(); done ? ok() : no();
  });
  return navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(text).catch(fallback) : fallback();
}
function flash(el, text) {
  const target = $('span', el) || el;
  if (el.dataset.busy) return;
  const old = target.textContent; el.dataset.busy = '1'; target.textContent = text;
  setTimeout(() => { target.textContent = old; delete el.dataset.busy; }, 1800);
}

/* ---------------------------------------------------------------- global events */
document.addEventListener('click', e => {
  const t = e.target;
  const d = t.closest('[data-contact]');
  if (d) { openContact(d.dataset.contact); return; }
  if (t.closest('[data-source]')) {
    e.preventDefault();
    if (currentKey === 'contract') jump('source'); else { pendingJump = 'source'; location.hash = '#/contract'; }
    return;
  }
  const burger = t.closest('.burger');
  if (burger) { const open = document.body.classList.toggle('menu-open'); burger.setAttribute('aria-expanded', open); return; }
  if (t.closest('.scrim') || t.closest('.menu a[target]')) { closeMenu(); return; }
  const q = t.closest('.qa > button');
  if (q) { const open = q.parentElement.classList.toggle('open'); q.setAttribute('aria-expanded', open); return; }
  const j = t.closest('[data-jump]');
  if (j) { jump(j.dataset.jump); return; }
  const s = t.closest('[data-share]');
  if (s) {
    if (navigator.share) navigator.share({ title: document.title, url: location.href }).catch(() => {});
    else copyText(location.href).then(() => flash(s, 'Link copied')).catch(() => flash(s, 'Copy the address bar'));
    return;
  }
  const c = t.closest('[data-copy]');
  if (c) {
    const src = $('code', c.parentElement) || $('textarea', c.parentElement);
    copyText(src.value !== undefined ? src.value : src.textContent).then(() => flash(c, 'Copied')).catch(() => flash(c, 'Select and copy'));
    return;
  }
  /* a link to the current hash should still respond */
  const a = t.closest('a[href^="#"]');
  if (a && a.getAttribute('href') === location.hash) { e.preventDefault(); route(); }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'contactForm') submitContact(e.target);
  else if (e.target.dataset.form) appSubmit(e.target);
});
document.addEventListener('input', e => { const t = e.target; if (t.getAttribute && t.getAttribute('aria-invalid')) t.removeAttribute('aria-invalid'); if (t.id === 'f-message') paintContact(); });
document.addEventListener('change', e => { if (e.target.id === 'f-topic') paintContact(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('menu-open')) { closeMenu(); $('.burger').focus(); } });
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', () => { if (innerWidth >= 960) closeMenu(); onScroll(); });
addEventListener('hashchange', route);

chrome();
route();
})();
