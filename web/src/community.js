/* ---------------------------------------------------------------- COMMUNITY
   A feed on loomgate.run: posts with images or a video, replies, likes, follows, direct messages,
   notifications, reports and moderation. People sign in with their wallet (Supabase "Sign in with Web3");
   signing costs nothing and moves no funds. Every rule (who may post, links, rate limits, blocks) is also
   enforced by the database, see supabase/migrations/0001_community.sql. Visitor text always goes in escaped. */
const SB_URL = () => { const u = String(CONFIG.supabaseUrl || '').trim().replace(/\/+$/, ''); return /^https:\/\/[a-z0-9.-]+$/i.test(u) ? u : ''; };
const SB_KEY = () => String(CONFIG.supabaseAnonKey || '').trim();
const cxReady = () => !!(SB_URL() && SB_KEY());
const SESSION_KEY = 'loomgate.community.session';
const MAX_POST = 500, MAX_DM = 2000, MAX_IMAGE = 5 * 1024 * 1024, MAX_VIDEO = 50 * 1024 * 1024;
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
const UID_PATH = /^[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,80}$/;
const POST_FIELDS = 'id,author,kind,body,media,parent_id,agent,like_count,reply_count,hidden,created_at,who:profiles!posts_author_fkey(id,wallet,display_name,avatar_path,vault_verified_at,is_team)';
const PROFILE_FIELDS = 'id,wallet,display_name,bio,avatar_path,vault_address,vault_verified_at,is_team,follower_count,following_count,created_at';
const CX = { view: 'feed', arg: '', tab: 'all', posts: [], done: false, liked: new Set(), me: null, settings: null, note: null, busy: '',
  profile: null, following: false, blocked: false, post: null, replies: [], convs: [], conv: null, msgs: [], notes: [], reports: [],
  unread: 0, unreadNotes: 0, attach: [], draft: '', reportFor: null, seq: 0 };

/* ---- session (kept in this browser, like any Supabase site) */
let session = null;
try { session = JSON.parse(store.get(SESSION_KEY) || 'null'); } catch (e) { session = null; }
const saveSession = s => {
  if (s && !s.expires_at && s.expires_in) s.expires_at = Math.floor(Date.now() / 1000) + Number(s.expires_in);
  session = s ? { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at, uid: s.user ? s.user.id : s.uid } : null;
  store.set(SESSION_KEY, session ? JSON.stringify(session) : null);
};
async function authCall(path, body, bearer) {
  const res = await fetch(`${SB_URL()}/auth/v1/${path}`, { method: 'POST', headers: Object.assign({ apikey: SB_KEY(), 'content-type': 'application/json' }, bearer ? { authorization: 'Bearer ' + bearer } : {}), body: JSON.stringify(body || {}) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw plainError(data.msg || data.error_description || data.message || 'Sign-in failed.');
  return data;
}
let refreshing = null;
async function accessToken() {
  if (!session) return null;
  if ((session.expires_at || 0) * 1000 - Date.now() > 60000) return session.access_token;
  if (!refreshing) refreshing = authCall('token?grant_type=refresh_token', { refresh_token: session.refresh_token })
    .then(s => { saveSession(s); return session.access_token; }, () => { saveSession(null); CX.me = null; return null; })
    .finally(() => { refreshing = null; });
  return refreshing;
}

/* ---- the Supabase REST, RPC, storage and function endpoints, with plain fetch */
async function sb(path, { method = 'GET', body, prefer, raw, headers = {} } = {}) {
  const t = await accessToken();
  const h = Object.assign({ apikey: SB_KEY(), authorization: 'Bearer ' + (t || SB_KEY()) }, headers);
  if (body !== undefined && !raw) h['content-type'] = 'application/json';
  if (prefer) h.prefer = prefer;
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), raw ? 180000 : 20000);
  let res;
  try { res = await fetch(SB_URL() + path, { method, headers: h, body: raw ? body : body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal }); }
  catch (e) { throw plainError('Could not reach the community server. Check your connection and try again.'); }
  finally { clearTimeout(timer); }
  const text = await res.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
  const said = (data && (data.message || data.error || data.msg)) || '';
  /* a 401 also means "not allowed" (code 42501); only an expired or refused token ends the session */
  if (res.status === 401 && session && (/^PGRST30/.test(data && data.code) || /jwt|token|sign in first/i.test(said))) { saveSession(null); CX.me = null; }
  if (!res.ok) throw plainError(said || `The server answered ${res.status}.`);
  return data;
}
const rest = (q, opts) => sb('/rest/v1/' + q, opts);
const rpcCall = (fn, args = {}) => sb('/rest/v1/rpc/' + fn, { method: 'POST', body: args });
/* the server function's name in Supabase (config.js supabaseFunction), 'community' unless set */
const fnName = () => /^[a-z0-9_-]{1,63}$/.test(String(CONFIG.supabaseFunction || '')) ? CONFIG.supabaseFunction : 'community';
const serverFn = body => sb('/functions/v1/' + fnName(), { method: 'POST', body });
const fileUrl = (bucket, path) => UID_PATH.test(String(path || '')) && /^(images|videos)$/.test(bucket) ? `${SB_URL()}/storage/v1/object/public/${bucket}/${path}` : '';
const inList = ids => `(${ids.map(x => encodeURIComponent(x)).join(',')})`;

/* ---- signing in with the wallet: an EIP-4361 message, checked by Supabase */
async function cxSignIn(useLink) {
  if (useLink || (!injected() && canLink())) await linkWallet();
  else if (!wallet()) throw plainError('No wallet was found in this browser. Open loomgate.run in your wallet app’s browser, or connect a wallet app.');
  const accounts = await ask('eth_requestAccounts');
  if (!accounts || !accounts[0]) throw plainError('No account was shared by the wallet.');
  const address = VIEM.getAddress(accounts[0]);
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
  const message = `${location.host} wants you to sign in with your Ethereum account:\n${address}\n\nSign in to ${CONFIG.brand} Community. This is free, sends no transaction and moves no funds.\n\nURI: ${location.origin}\nVersion: 1\nChain ID: ${APP_NET.id}\nNonce: ${nonce}\nIssued At: ${new Date().toISOString()}`;
  const hex = '0x' + Array.from(new TextEncoder().encode(message), b => b.toString(16).padStart(2, '0')).join('');
  const signature = await ask('personal_sign', [hex, address]);
  saveSession(await authCall('token?grant_type=web3', { chain: 'ethereum', message, signature }));
  CX.me = await rpcCall('ensure_profile');
}
async function cxSignOut() {
  const t = session && session.access_token;
  saveSession(null); CX.me = null; CX.liked = new Set(); CX.unread = 0; CX.unreadNotes = 0;
  if (t) authCall('logout', {}, t).catch(() => {});
}

/* ---- small view helpers */
const cxName = p => p ? (clean(p.display_name || '').trim() ? safe(p.display_name) : `<span class="mono">${shortAddr(p.wallet)}</span>`) : 'Unknown';
const cxAvatar = (p, big) => {
  const url = p && p.avatar_path ? fileUrl('images', p.avatar_path) : '';
  const letters = p ? esc((clean(p.display_name || '').trim() || p.wallet.slice(2)).slice(0, 2).toUpperCase()) : '?';
  const hue = p ? parseInt(p.wallet.slice(2, 6), 16) % 360 : 0;
  return `<span class="cx-av${big ? ' big' : ''}" style="--h:${hue}">${url ? `<img src="${esc(url)}" alt="" loading="lazy">` : letters}</span>`;
};
const cxBadges = p => !p ? '' : (p.is_team ? '<span class="badge cx-team">Team</span>' : '') + (p.vault_verified_at ? '<span class="badge paid">Vault owner</span>' : '');
const ago = iso => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'now'; if (s < 3600) return Math.floor(s / 60) + 'm'; if (s < 86400) return Math.floor(s / 3600) + 'h';
  if (s < 604800) return Math.floor(s / 86400) + 'd';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(iso));
};
/* text with web links made clickable; everything else escaped */
const richText = t => clean(String(t || '')).split(/(https?:\/\/[^\s<>"']+)/g).map((part, i) => {
  if (i % 2 === 0) return esc(part);
  const url = part.replace(/[.,!?)]+$/, ''), rest = part.slice(url.length);
  return `<a class="u" href="${esc(url)}" target="_blank" rel="nofollow noopener noreferrer ugc">${esc(url.replace(/^https?:\/\//, '').slice(0, 60))}</a>${esc(rest)}`;
}).join('');
const mediaHtml = items => {
  const list = (Array.isArray(items) ? items : []).map(m => ({ type: m.type, url: fileUrl(m.bucket, m.path) })).filter(m => m.url);
  if (!list.length) return '';
  return `<div class="cx-media n${list.length}">${list.map(m => m.type === 'video'
    ? `<video src="${esc(m.url)}" controls preload="metadata" playsinline></video>`
    : `<a href="${esc(m.url)}" target="_blank" rel="noopener"><img src="${esc(m.url)}" alt="Image" loading="lazy"></a>`).join('')}</div>`;
};
const isMine = p => !!(CX.me && p && p.author === CX.me.id);
const isAdmin = () => !!(CX.me && CX.me.is_admin);

function receiptHtml(a) {
  if (!a) return '';
  const who = clean(a.agent_name || '').trim() ? safe(a.agent_name) : `<span class="mono">${shortAddr(String(a.agent || ''))}</span>`;
  const to = clean(a.payee_name || '').trim() ? safe(a.payee_name) : `<span class="mono">${shortAddr(String(a.payee || ''))}</span>`;
  const vault = /^0x[0-9a-fA-F]{40}$/.test(a.vault || '') ? a.vault : '';
  return `<div class="cx-receipt"><div><b>${who}</b> paid ${to}<small>${esc(String(a.amount || ''))} ${esc(String(a.symbol || ''))} · within the vault’s rules · request #${Number(a.request) || 0}</small></div>
    <span class="badge paid">Paid</span>${vault ? `<a class="u cx-chain" href="${APP_NET.explorer}/address/${vault}" target="_blank" rel="noopener">On-chain record</a>` : ''}</div>`;
}
function postHtml(p, opts = {}) {
  const who = p.who, link = `#/community/p${p.id}`, liked = CX.liked.has(p.id);
  const menu = CX.reportFor === p.id
    ? `<div class="cx-report"><span>Report this post:</span>${[['scam', 'Scam or phishing'], ['spam', 'Spam'], ['abuse', 'Abuse or harassment'], ['other', 'Something else']].map(([k, n]) => `<button type="button" class="btn ghost small" data-cx="report-send" data-id="${p.id}" data-reason="${k}">${n}</button>`).join('')}<button type="button" class="btn ghost small" data-cx="report-cancel">Cancel</button></div>`
    : '';
  return `<article class="cx-post${p.hidden ? ' is-hidden' : ''}${opts.main ? ' main' : ''}">
    <a class="cx-side" href="#/community/${who ? who.wallet : ''}" aria-label="Profile">${cxAvatar(who)}</a>
    <div class="cx-body">
      <div class="cx-head"><a href="#/community/${who ? who.wallet : ''}" class="cx-who">${cxName(who)}</a>${p.kind === 'agent' ? '<span class="badge cx-agent">Agent status</span>' : cxBadges(who)}<a class="cx-time" href="${link}">${ago(p.created_at)}</a></div>
      ${p.hidden ? '<p class="cx-flag">Hidden from the feed after reports or by a moderator.</p>' : ''}
      ${p.kind === 'agent' ? receiptHtml(p.agent) : `${p.body ? `<p class="cx-text">${richText(p.body)}</p>` : ''}${mediaHtml(p.media)}`}
      <div class="cx-acts">
        ${p.kind === 'agent' ? '' : `<a href="${link}" class="cx-act">Reply <span>${p.reply_count || ''}</span></a>`}
        <button type="button" class="cx-act${liked ? ' on' : ''}" data-cx="like" data-id="${p.id}" aria-pressed="${liked}">${liked ? 'Liked' : 'Like'} <span>${p.like_count || ''}</span></button>
        <button type="button" class="cx-act" data-cx="share" data-id="${p.id}">Share</button>
        ${CX.me && !isMine(p) ? `<button type="button" class="cx-act" data-cx="report" data-id="${p.id}">Report</button>` : ''}
        ${isMine(p) || isAdmin() ? `<button type="button" class="cx-act" data-cx="delete" data-id="${p.id}">Delete</button>` : ''}
        ${isAdmin() ? `<button type="button" class="cx-act" data-cx="hide" data-id="${p.id}" data-hide="${p.hidden ? '0' : '1'}">${p.hidden ? 'Unhide' : 'Hide'}</button>` : ''}
      </div>${menu}
    </div></article>`;
}

/* ---- composer (posts, replies and messages share it) */
const canPost = () => !!(CX.me && (!CX.settings || CX.settings.post_policy === 'everyone' || CX.me.vault_verified_at || CX.me.is_team));
function attachHtml() {
  return CX.attach.length ? `<div class="cx-attach">${CX.attach.map((a, i) => `<div class="cx-thumb">${a.type === 'video' ? `<video src="${esc(a.preview)}" muted playsinline></video>` : `<img src="${esc(a.preview)}" alt="">`}<button type="button" data-cx="unattach" data-i="${i}" aria-label="Remove">×</button></div>`).join('')}</div>` : '';
}
function composerHtml(kind, extra = '') {
  const max = kind === 'dm' ? MAX_DM : MAX_POST;
  const place = kind === 'reply' ? 'Write your reply' : kind === 'dm' ? 'Write a message' : 'What are your agents up to?';
  return `<form class="cx-compose" data-cxform="${kind}" ${extra}>
    <textarea name="body" rows="${kind === 'dm' ? 2 : 3}" maxlength="${max}" placeholder="${place}" aria-label="${place}">${esc(CX.draft)}</textarea>
    ${attachHtml()}
    <div class="cx-bar"><label class="btn ghost small cx-file">Photo or video<input type="file" name="files" accept="image/jpeg,image/png,image/webp,image/gif,${VIDEO_TYPES.join(',')}" multiple hidden></label>
    <span class="cx-count" data-left>${max - CX.draft.length}</span><button type="submit" class="btn small"${CX.busy ? ' disabled' : ''}>${kind === 'dm' ? 'Send' : kind === 'reply' ? 'Reply' : 'Post'}</button></div>
    <p class="cx-hint">Images up to 5 MB (location data removed), one video up to 50 MB. New accounts cannot post links for 24 hours.</p></form>`;
}
async function addFiles(files) {
  for (const file of files) {
    const video = VIDEO_TYPES.includes(file.type);
    if (!video && !/^image\//.test(file.type)) throw plainError('Only images (JPEG, PNG, WebP, GIF) and videos (MP4, WebM, MOV) can be attached.');
    if (video && file.size > MAX_VIDEO) throw plainError('That video is larger than 50 MB.');
    if (video ? CX.attach.length : CX.attach.some(a => a.type === 'video')) throw plainError('Attach one video on its own, or up to four images.');
    if (CX.attach.length >= 4) throw plainError('Up to four images per post.');
    CX.attach.push({ file, type: video ? 'video' : 'image', preview: URL.createObjectURL(file) });
  }
}
/* images are drawn again before upload: smaller files, and the photo's location data is left behind */
async function shrinkImage(file) {
  if (file.type === 'image/gif') { if (file.size > MAX_IMAGE) throw plainError('That GIF is larger than 5 MB.'); return [file, 'gif', 'image/gif']; }
  let bmp;
  try { bmp = await createImageBitmap(file); } catch (e) { throw plainError('This image format cannot be read here. Try a JPEG or PNG.'); }
  const scale = Math.min(1, 2048 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise(ok => c.toBlob(ok, 'image/webp', 0.86));
  const out = blob && blob.type === 'image/webp' ? blob : await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.86));
  if (!out) throw plainError('The image could not be prepared.');
  if (out.size > MAX_IMAGE) throw plainError('That image is still larger than 5 MB after resizing.');
  return [out, out.type === 'image/webp' ? 'webp' : 'jpg', out.type];
}
async function uploadAll(list = CX.attach) {
  const out = [];
  for (const a of list) {
    const [blob, ext, mime] = a.type === 'video' ? [a.file, { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' }[a.file.type], a.file.type] : await shrinkImage(a.file);
    const bucket = a.type === 'video' ? 'videos' : 'images';
    const path = `${CX.me.id}/${Date.now().toString(36)}-${Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(16).padStart(2, '0')).join('')}.${ext}`;
    await sb(`/storage/v1/object/${bucket}/${path}`, { method: 'POST', body: blob, raw: true, headers: { 'content-type': mime, 'cache-control': '31536000' } });
    out.push({ bucket, path, type: a.type });
  }
  return out;
}
const clearComposer = () => { CX.attach.forEach(a => URL.revokeObjectURL(a.preview)); CX.attach = []; CX.draft = ''; };

/* ---- loading */
async function withLikes(posts) {
  if (CX.me && posts.length) {
    const rows = await rest(`likes?select=post_id&user_id=eq.${CX.me.id}&post_id=in.${inList(posts.map(p => p.id))}`);
    rows.forEach(r => CX.liked.add(r.post_id));
  }
  return posts;
}
async function loadFeed(more) {
  const before = more && CX.posts.length ? `&id=lt.${CX.posts[CX.posts.length - 1].id}` : '';
  let filter = 'parent_id=is.null';
  if (CX.tab === 'agents') filter += '&kind=eq.agent';
  if (CX.tab === 'people') filter += '&kind=eq.user';
  if (CX.tab === 'following') {
    if (!CX.me) { CX.posts = []; CX.done = true; return; }
    const f = await rest(`follows?select=followee&follower=eq.${CX.me.id}`);
    const ids = f.map(x => x.followee).concat(CX.me.id);
    filter += `&author=in.${inList(ids)}`;
  }
  const rows = await withLikes(await rest(`posts?select=${POST_FIELDS}&${filter}${before}&order=id.desc&limit=20`));
  CX.posts = more ? CX.posts.concat(rows) : rows; CX.done = rows.length < 20;
}
async function loadThread(id) {
  const [p] = await rest(`posts?select=${POST_FIELDS}&id=eq.${Number(id)}`);
  CX.post = p || null;
  CX.replies = p ? await rest(`posts?select=${POST_FIELDS}&parent_id=eq.${p.id}&order=id.asc&limit=200`) : [];
  if (p) await withLikes([p].concat(CX.replies));
}
async function loadProfile(addr) {
  const [p] = await rest(`profiles?select=${PROFILE_FIELDS}&wallet=eq.${addr}`);
  CX.profile = p || null; CX.posts = []; CX.following = false; CX.blocked = false;
  if (!p) return;
  CX.posts = await withLikes(await rest(`posts?select=${POST_FIELDS}&author=eq.${p.id}&order=id.desc&limit=30`));
  if (CX.me && CX.me.id !== p.id) {
    CX.following = (await rest(`follows?select=followee&follower=eq.${CX.me.id}&followee=eq.${p.id}`)).length > 0;
    CX.blocked = (await rest(`blocks?select=blocked&blocked=eq.${p.id}`)).length > 0;
  }
}
const otherOf = c => CX.me && c.pa && c.pa.id === CX.me.id ? c.pb : c.pa;
const unreadIn = c => { const mine = CX.me && c.a === CX.me.id ? c.a_read_at : c.b_read_at; return new Date(c.last_at) > new Date(mine); };
async function loadConversations() {
  CX.convs = await rest(`conversations?select=*,pa:profiles!conversations_a_fkey(id,wallet,display_name,avatar_path,vault_verified_at,is_team),pb:profiles!conversations_b_fkey(id,wallet,display_name,avatar_path,vault_verified_at,is_team)&order=last_at.desc&limit=100`);
  CX.unread = CX.convs.filter(unreadIn).length;
}
async function loadConversation(id) {
  if (!CX.convs.length) await loadConversations();
  CX.conv = CX.convs.find(c => c.id === Number(id)) || null;
  if (!CX.conv) { CX.msgs = []; return; }
  CX.msgs = (await rest(`messages?select=*&conversation_id=eq.${CX.conv.id}&order=id.desc&limit=100`)).reverse();
  if (unreadIn(CX.conv)) { await rpcCall('mark_read', { conv: CX.conv.id }); await loadConversations(); CX.conv = CX.convs.find(c => c.id === Number(id)) || CX.conv; }
}
async function loadNotes() {
  CX.notes = await rest(`notifications?select=*,who:profiles!notifications_actor_fkey(id,wallet,display_name,avatar_path,vault_verified_at,is_team)&order=id.desc&limit=60`);
  if (CX.notes.some(n => !n.read)) await rest(`notifications?user_id=eq.${CX.me.id}&read=eq.false`, { method: 'PATCH', body: { read: true } });
  CX.unreadNotes = 0;
}
async function loadReports() {
  CX.reports = await rest(`reports?select=*,post:posts!reports_post_id_fkey(${POST_FIELDS}),by:profiles!reports_reporter_fkey(wallet,display_name),target:profiles!reports_profile_id_fkey(id,wallet,display_name)&resolved=eq.false&order=id.desc&limit=100`);
}
async function loadCounts() {
  if (!CX.me) return;
  const [n] = await Promise.all([rest(`notifications?select=id&read=eq.false&limit=50`), loadConversations()]);
  CX.unreadNotes = n.length;
}

/* ---- pages */
function communityPage(arg) {
  const html = `
  <section class="wrap page-hero">
    <p class="eyebrow enter">Community · Beta</p>
    <h1 class="enter" style="--d:90ms">${CONFIG.brand} Community</h1>
    <p class="lead enter" style="--d:180ms">Updates, images and videos from people who run agents on Robinhood Chain, and receipts from the agents themselves. Sign in with your wallet. It costs nothing and moves no funds.</p>
  </section>
  <section class="wrap cx" id="community" data-arg="${esc(arg || '')}" aria-live="polite"></section>`;
  return { html, title: 'Community', desc: 'Posts, images, videos and agent receipts from the Loomgate community.' };
}
function cxNav() {
  const v = CX.view, me = CX.me;
  const item = (key, href, text, n) => `<a class="cx-nav-i${v === key ? ' on' : ''}" href="${href}">${text}${n ? ` <b>${n}</b>` : ''}</a>`;
  return `<nav class="cx-nav" aria-label="Community">${item('feed', '#/community', 'Feed')}${me ? item('notifications', '#/community/notifications', 'Notifications', CX.unreadNotes) + item('messages', '#/community/messages', 'Messages', CX.unread) + item('profile', `#/community/${me.wallet}`, 'Profile') : ''}${isAdmin() ? item('admin', '#/community/admin', 'Moderation') : ''}</nav>`;
}
function signInHtml() {
  const link = canLink();
  return `<div class="cx-card cx-signin"><h3>Join the conversation</h3><p>Sign in by signing a short message with your wallet. No email, no password, no transaction.</p>
    <div class="row">${injected() ? `<button type="button" class="btn small" data-cx="signin">Sign in with this browser’s wallet</button>` : ''}${link ? `<button type="button" class="btn ${injected() ? 'ghost ' : ''}small" data-cx="signin-link">Sign in with a wallet app</button>` : ''}</div>
    ${!injected() && !link ? '<p class="cx-hint">No wallet found. Open loomgate.run in your wallet app’s browser.</p>' : ''}</div>`;
}
function asideHtml() {
  const me = CX.me;
  const mine = me ? `<div class="cx-card cx-me"><a href="#/community/${me.wallet}" class="cx-me-h">${cxAvatar(me)}<span>${cxName(me)}${cxBadges(me)}</span></a>
    ${me.vault_verified_at || me.is_team ? '' : `<p>${CX.settings && CX.settings.post_policy === 'vault_owners' ? 'Posting is open to verified vault owners.' : 'Verify your vault to get the Vault owner badge.'} <a class="u" href="#/community/${me.wallet}">Verify your vault</a></p>`}
    <div class="row"><button type="button" class="btn ghost small" data-cx="signout">Sign out</button></div></div>` : signInHtml();
  return `<aside class="cx-aside">${mine}
    <div class="cx-card cx-safe"><h3>Stay safe</h3><ul><li>${CONFIG.brand} will <b>never</b> message you first or ask for your seed phrase.</li><li>Official accounts carry the <span class="badge cx-team">Team</span> badge.</li><li>Signing in never asks you to send a transaction.</li><li>Report anything that looks like a scam.</li></ul></div></aside>`;
}
function feedHtml() {
  const tabs = [['all', 'For you'], ['following', 'Following'], ['people', 'People'], ['agents', 'Agents']];
  const compose = !CX.me ? '' : canPost() ? composerHtml('post')
    : `<div class="cx-card"><p>Posting is open to verified vault owners. <a class="u" href="#/community/${CX.me.wallet}">Verify your vault</a> to post. You can already like, follow, reply where allowed and send messages.</p></div>`;
  return `${CX.me ? '' : `<div class="cx-top-signin">${signInHtml().replace('cx-signin', '')}</div>`}${compose}<div class="tabs cx-tabs" role="tablist">${tabs.map(([k, n]) => `<button type="button" role="tab" class="${CX.tab === k ? 'on' : ''}" aria-selected="${CX.tab === k}" data-cx="tab" data-tab="${k}">${n}</button>`).join('')}</div>
    <div class="cx-list">${CX.posts.length ? CX.posts.map(p => postHtml(p)).join('') : `<p class="empty">${CX.tab === 'following' && !CX.me ? 'Sign in to see posts from people you follow.' : 'Nothing here yet.'}</p>`}</div>
    ${CX.posts.length && !CX.done ? '<div class="row cx-more"><button type="button" class="btn ghost small" data-cx="more">Load more</button></div>' : ''}`;
}
function threadHtml() {
  if (!CX.post) return '<p class="empty">This post is not available.</p>';
  return `<a class="crumb" href="#/community">← Feed</a>${postHtml(CX.post, { main: true })}
    ${CX.me && CX.post.kind === 'user' ? (canPost() ? composerHtml('reply') : '<p class="cx-hint">Verify your vault to reply.</p>') : ''}
    <div class="cx-list replies">${CX.replies.map(p => postHtml(p)).join('') || '<p class="empty">No replies yet.</p>'}</div>`;
}
function profileHtml() {
  const p = CX.profile;
  if (!p) return '<p class="empty">No profile for this address yet.</p>';
  const me = CX.me && CX.me.id === p.id;
  const acts = !CX.me || me ? '' : `<div class="row">
    <button type="button" class="btn small${CX.following ? ' ghost' : ''}" data-cx="follow" data-id="${p.id}">${CX.following ? 'Following' : 'Follow'}</button>
    <button type="button" class="btn ghost small" data-cx="message" data-id="${p.id}">Message</button>
    <button type="button" class="btn ghost small" data-cx="block" data-id="${p.id}">${CX.blocked ? 'Unblock' : 'Block'}</button>
    <button type="button" class="btn ghost small" data-cx="report-profile" data-id="${p.id}">Report</button>
    ${isAdmin() ? `<button type="button" class="btn ghost small" data-cx="ban" data-id="${p.id}">Suspend 7 days</button>` : ''}</div>`;
  const vault = p.vault_address ? `<p class="cx-hint">Vault ${addrLink(p.vault_address)}</p>` : '';
  return `<div class="cx-profile">${cxAvatar(p, true)}<div><h2>${cxName(p)}</h2><p class="cx-wallet"><span class="mono">${esc(p.wallet)}</span> ${copyBtn(p.wallet)}</p>${cxBadges(p)}
    ${p.bio ? `<p class="cx-bio">${richText(p.bio)}</p>` : ''}${vault}
    <p class="cx-stats"><b>${p.follower_count}</b> followers · <b>${p.following_count}</b> following · joined ${new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(new Date(p.created_at))}</p>${acts}</div></div>
    ${me ? settingsHtml(p) : ''}
    <div class="label cx-label"><span>Posts</span></div>
    <div class="cx-list">${CX.posts.map(x => postHtml(x)).join('') || '<p class="empty">No posts yet.</p>'}</div>`;
}
function settingsHtml(p) {
  const dm = CX.me.dm_policy || 'vault_owners';
  return `<div class="cx-settings">
    <form class="cx-card" data-cxform="profile"><h3>Edit profile</h3>
      ${field('display_name', 'Name', `maxlength="40" value="${esc(CX.me.display_name || '')}"`)}
      <label class="f"><span>Bio</span><textarea name="bio" maxlength="160" rows="2">${esc(CX.me.bio || '')}</textarea></label>
      <label class="f"><span>Profile picture</span><input type="file" name="avatar" accept="image/jpeg,image/png,image/webp"></label>
      <label class="f"><span>Who can message you</span><select name="dm_policy">${[['vault_owners', 'Verified vault owners and people I follow'], ['everyone', 'Everyone'], ['nobody', 'Only people I follow']].map(([k, n]) => `<option value="${k}"${dm === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="tick"><input type="checkbox" name="agent_feed"${CX.me.agent_feed ? ' checked' : ''}${p.vault_verified_at ? '' : ' disabled'}><span>Share my agents’ paid requests in the feed as receipts (amount, agent and payee names; never the agent’s note).${p.vault_verified_at ? '' : ' Verify your vault first.'}</span></label>
      <div class="row"><button type="submit" class="btn small"${CX.busy ? ' disabled' : ''}>Save</button></div></form>
    <form class="cx-card" data-cxform="verify"><h3>${p.vault_verified_at ? 'Vault verified' : 'Verify your vault'}</h3>
      <p>${p.vault_verified_at ? 'Your profile shows the Vault owner badge. Verify again to switch to another vault you own.' : 'Enter the address of a Loomgate vault your signed-in wallet owns. The server reads Robinhood Chain to confirm it. Nothing is signed or sent.'}</p>
      ${field('vault', 'Vault address', `placeholder="0x…" value="${esc(p.vault_address || D.vault || '')}"`)}
      <div class="row"><button type="submit" class="btn small"${CX.busy ? ' disabled' : ''}>Verify</button></div></form></div>`;
}
function messagesHtml() {
  if (!CX.me) return signInHtml();
  if (CX.view === 'conversation') {
    const c = CX.conv; if (!c) return '<p class="empty">Conversation not found.</p>';
    const o = otherOf(c);
    return `<a class="crumb" href="#/community/messages">← Messages</a>
      <div class="cx-chat-h">${cxAvatar(o)}<a href="#/community/${o.wallet}">${cxName(o)}</a>${cxBadges(o)}</div>
      <p class="beta">Never share your seed phrase or private key. ${CONFIG.brand} will never ask for it, in messages or anywhere else.</p>
      <div class="cx-chat" id="cxChat">${CX.msgs.map(m => `<div class="cx-msg${m.sender === CX.me.id ? ' me' : ''}"><div class="cx-bubble">${m.body ? `<p>${richText(m.body)}</p>` : ''}${mediaHtml(m.media)}</div><small>${ago(m.created_at)}${m.sender === CX.me.id ? '' : ` · <button type="button" class="cx-link" data-cx="report-msg" data-id="${m.id}">Report</button>`}</small></div>`).join('') || '<p class="empty">Say hello.</p>'}</div>
      ${composerHtml('dm')}`;
  }
  return `<h2 class="cx-h">Messages</h2><div class="cx-convs">${CX.convs.map(c => { const o = otherOf(c); return `<a class="cx-conv${unreadIn(c) ? ' unread' : ''}" href="#/community/dm-${c.id}">${cxAvatar(o)}<span>${cxName(o)}${cxBadges(o)}</span><small>${ago(c.last_at)}</small></a>`; }).join('') || '<p class="empty">No conversations yet. Open someone’s profile and tap Message.</p>'}</div>`;
}
function notesHtml() {
  if (!CX.me) return signInHtml();
  const words = { like: 'liked your post', reply: 'replied to your post', follow: 'followed you', message: 'sent you a message' };
  return `<h2 class="cx-h">Notifications</h2><div class="cx-convs">${CX.notes.map(n => `<a class="cx-conv" href="${n.post_id ? `#/community/p${n.post_id}` : `#/community/${n.who ? n.who.wallet : ''}`}">${cxAvatar(n.who)}<span>${cxName(n.who)} ${words[n.kind] || ''}</span><small>${ago(n.created_at)}</small></a>`).join('') || '<p class="empty">Nothing yet.</p>'}</div>`;
}
function adminHtml() {
  if (!isAdmin()) return '<p class="empty">Moderators only.</p>';
  return `<h2 class="cx-h">Moderation</h2><p class="cx-hint">Open reports, newest first. Hiding a post removes it from every feed; suspending an account hides its posts and stops it posting.</p>
    ${CX.reports.map(r => `<div class="cx-card cx-rep"><p><b>${esc(r.reason || 'report')}</b> · by ${r.by ? cxName(r.by) : 'unknown'} · ${ago(r.created_at)}</p>
      ${r.post ? postHtml(r.post) : r.target ? `<p>Account: <a class="u" href="#/community/${r.target.wallet}">${cxName(r.target)}</a></p>` : '<p>A direct message (open the conversation from the reporter’s side to read it).</p>'}
      <div class="row">${r.post ? `<button type="button" class="btn small" data-cx="hide" data-id="${r.post.id}" data-hide="1">Hide post</button>` : ''}${r.post || r.target ? `<button type="button" class="btn ghost small" data-cx="ban" data-id="${r.post ? r.post.author : r.target.id}">Suspend author 7 days</button>` : ''}<button type="button" class="btn ghost small" data-cx="resolve" data-id="${r.id}">Dismiss</button></div></div>`).join('') || '<p class="empty">No open reports.</p>'}`;
}
function cxPaint() {
  const host = $('#community'); if (!host) return;
  if (!cxReady()) {
    host.innerHTML = `<div class="cx-soon"><p class="beta"><b>Coming soon.</b> The community feed is being set up. Follow <a class="u" href="${esc(xProfile())}" target="_blank" rel="noopener">${CONFIG.brand} on X</a> for the launch.</p>${asideHtml().replace(signInHtml(), '')}</div>`;
    return;
  }
  const main = { feed: feedHtml, post: threadHtml, profile: profileHtml, messages: messagesHtml, conversation: messagesHtml, notifications: notesHtml, admin: adminHtml }[CX.view] || feedHtml;
  const note = CX.busy || CX.note;
  host.innerHTML = `<div class="cx-grid">${cxNav()}<div class="cx-main">${main()}</div>${asideHtml()}</div>
    ${note ? `<div class="status ${CX.busy ? 'busy' : CX.note.kind}" role="status"><span>${safe(CX.busy || CX.note.text)}</span>${CX.busy ? '' : '<button type="button" data-cx="close-note" aria-label="Dismiss">×</button>'}</div>` : ''}`;
  const chat = $('#cxChat'); if (chat) chat.scrollTop = chat.scrollHeight;
}

/* one action at a time, with a plain message at the end */
async function cxRun(text, job, done) {
  if (CX.busy) return;
  CX.busy = text; CX.note = null; cxPaint();
  try {
    const msg = await job();
    CX.busy = ''; if (done || msg) { const note = CX.note = { kind: 'good', text: msg || done }; setTimeout(() => { if (CX.note === note) { CX.note = null; cxPaint(); } }, 5000); }
  } catch (e) { CX.busy = ''; CX.note = { kind: 'bad', text: explain(e) }; }
  cxPaint();
}
async function cxLoad() {
  const seq = ++CX.seq, arg = CX.arg;
  try {
    if (!CX.settings) CX.settings = (await rest('app_settings?select=post_policy&id=eq.1'))[0] || null;
    if (session && !CX.me) CX.me = await rpcCall('ensure_profile').catch(() => null);
    if (CX.me) loadCounts().then(() => { if (seq === CX.seq) cxPaint(); }).catch(() => {});
    if (CX.view === 'feed') await loadFeed();
    else if (CX.view === 'post') await loadThread(arg.slice(1));
    else if (CX.view === 'profile') await loadProfile(arg.toLowerCase());
    else if (CX.view === 'messages' && CX.me) await loadConversations();
    else if (CX.view === 'conversation' && CX.me) await loadConversation(arg.slice(3));
    else if (CX.view === 'notifications' && CX.me) await loadNotes();
    else if (CX.view === 'admin' && isAdmin()) await loadReports();
    /* receipts from the person's own agents, if they switched them on (the server limits how often) */
    if (CX.me && CX.me.agent_feed && CX.me.vault_verified_at && CX.view === 'feed') serverFn({ action: 'sync-agents' }).then(r => { if (r && r.added && seq === CX.seq) { loadFeed().then(cxPaint); } }).catch(() => {});
  } catch (e) { CX.note = { kind: 'bad', text: explain(e) }; }
  if (seq === CX.seq) cxPaint();
}
function communityStart() {
  const host = $('#community'); if (!host) return;
  const arg = host.dataset.arg || '';
  CX.arg = arg; CX.note = null; CX.reportFor = null; CX.posts = [];
  CX.view = !arg ? 'feed' : /^p\d+$/.test(arg) ? 'post' : /^0x[0-9a-fA-F]{40}$/.test(arg) ? 'profile' : /^dm-\d+$/.test(arg) ? 'conversation'
    : { messages: 'messages', notifications: 'notifications', admin: 'admin' }[arg] || 'feed';
  if (!['conversation', 'post'].includes(CX.view)) clearComposer();
  cxPaint();
  if (!cxReady()) return;
  cxLoad();
  const timer = setInterval(() => {
    if (document.hidden || CX.busy || !CX.me) return;
    if (CX.view === 'conversation' && CX.conv) loadConversation(CX.conv.id).then(() => { const t = $('#community textarea'); if (!t || !t.value) cxPaint(); }).catch(() => {});
    else loadCounts().then(() => { const nav = $('#community .cx-nav'); if (nav) nav.outerHTML = cxNav(); }).catch(() => {});
  }, CX.view === 'conversation' ? 5000 : 30000);
  cleanups.push(() => { clearInterval(timer); CX.seq++; });
}

/* ---- actions */
function cxAction(btn) {
  const act = btn.dataset.cx, id = btn.dataset.id;
  const post = () => CX.posts.concat(CX.replies, CX.post ? [CX.post] : [], CX.reports.map(r => r.post).filter(Boolean)).find(p => String(p.id) === String(id));
  if (act === 'close-note') { CX.note = null; cxPaint(); return; }
  if (act === 'signin' || act === 'signin-link') return cxRun('Check your wallet and sign the message…', async () => { await cxSignIn(act === 'signin-link'); await cxLoad(); }, 'Signed in.');
  if (act === 'signout') return cxRun('Signing out…', async () => { await cxSignOut(); await cxLoad(); }, 'Signed out.');
  if (act === 'tab') { CX.tab = btn.dataset.tab; CX.posts = []; cxPaint(); return cxLoad(); }
  if (act === 'more') return cxRun('Loading…', () => loadFeed(true));
  if (act === 'unattach') { const [a] = CX.attach.splice(Number(btn.dataset.i), 1); if (a) URL.revokeObjectURL(a.preview); cxPaint(); return; }
  if (act === 'share') { const url = `${location.origin}${location.pathname}#/community/p${id}`; (navigator.share ? navigator.share({ url }).catch(() => {}) : copyText(url).then(() => flash(btn, 'Link copied'))); return; }
  if (!CX.me) { CX.note = { kind: 'bad', text: 'Sign in with your wallet first.' }; cxPaint(); return; }
  if (act === 'like') {
    const p = post(); if (!p) return;
    const on = CX.liked.has(p.id);
    on ? CX.liked.delete(p.id) : CX.liked.add(p.id); p.like_count = Math.max(0, (p.like_count || 0) + (on ? -1 : 1)); cxPaint();
    (on ? rest(`likes?post_id=eq.${p.id}&user_id=eq.${CX.me.id}`, { method: 'DELETE' }) : rest('likes', { method: 'POST', body: { post_id: p.id } }))
      .catch(e => { on ? CX.liked.add(p.id) : CX.liked.delete(p.id); p.like_count += on ? 1 : -1; CX.note = { kind: 'bad', text: explain(e) }; cxPaint(); });
    return;
  }
  if (act === 'report') { CX.reportFor = Number(id); cxPaint(); return; }
  if (act === 'report-cancel') { CX.reportFor = null; cxPaint(); return; }
  if (act === 'report-send') return cxRun('Sending report…', async () => { await rest('reports', { method: 'POST', body: { post_id: Number(id), reason: btn.dataset.reason } }); CX.reportFor = null; }, 'Thank you. A moderator will look at it.');
  if (act === 'report-msg') return cxRun('Sending report…', () => rest('reports', { method: 'POST', body: { message_id: Number(id), reason: 'message' } }), 'Thank you. A moderator will look at it.');
  if (act === 'report-profile') return cxRun('Sending report…', () => rest('reports', { method: 'POST', body: { profile_id: id, reason: 'account' } }), 'Thank you. A moderator will look at it.');
  if (act === 'delete') {
    if (!confirm('Delete this post? This cannot be undone.')) return;
    return cxRun('Deleting…', async () => {
      await rest(`posts?id=eq.${Number(id)}`, { method: 'DELETE' });
      CX.posts = CX.posts.filter(p => String(p.id) !== id); CX.replies = CX.replies.filter(p => String(p.id) !== id);
      if (CX.post && String(CX.post.id) === id) location.hash = '#/community';
    }, 'Post deleted.');
  }
  if (act === 'hide') return cxRun('Updating…', async () => { await rpcCall('admin_hide_post', { post: Number(id), hide: btn.dataset.hide === '1' }); await cxLoad(); }, 'Done.');
  if (act === 'resolve') return cxRun('Updating…', async () => { await rpcCall('admin_resolve_report', { report: Number(id) }); await loadReports(); }, 'Report dismissed.');
  if (act === 'ban') { if (!confirm('Suspend this account for 7 days and hide its posts?')) return; return cxRun('Suspending…', async () => { await rpcCall('admin_ban', { who: id, days: 7 }); await cxLoad(); }, 'Account suspended for 7 days.'); }
  if (act === 'follow') return cxRun(CX.following ? 'Unfollowing…' : 'Following…', async () => {
    if (CX.following) await rest(`follows?follower=eq.${CX.me.id}&followee=eq.${id}`, { method: 'DELETE' }); else await rest('follows', { method: 'POST', body: { followee: id } });
    await loadProfile(CX.profile.wallet);
  });
  if (act === 'block') {
    if (!CX.blocked && !confirm('Block this account? They will not be able to message you or reply to you.')) return;
    return cxRun('Updating…', async () => { if (CX.blocked) await rest(`blocks?blocked=eq.${id}`, { method: 'DELETE' }); else await rest('blocks', { method: 'POST', body: { blocked: id } }); await loadProfile(CX.profile.wallet); }, CX.blocked ? 'Unblocked.' : 'Blocked.');
  }
  if (act === 'message') return cxRun('Opening the conversation…', async () => { const conv = await rpcCall('start_conversation', { other: id }); CX.convs = []; location.hash = `#/community/dm-${conv}`; });
}
async function cxSubmit(form) {
  const kind = form.dataset.cxform, f = new FormData(form);
  if (kind === 'post' || kind === 'reply' || kind === 'dm') {
    const body = String(f.get('body') || '').trim();
    if (!body && !CX.attach.length) return;
    return cxRun(CX.attach.length ? 'Uploading…' : kind === 'dm' ? 'Sending…' : 'Posting…', async () => {
      const media = await uploadAll();
      if (kind === 'dm') { await rest('messages', { method: 'POST', body: { conversation_id: CX.conv.id, body, media } }); clearComposer(); await loadConversation(CX.conv.id); return; }
      await rest('posts', { method: 'POST', body: { body, media, parent_id: kind === 'reply' ? CX.post.id : null } });
      clearComposer();
      if (kind === 'reply') await loadThread(CX.post.id); else await loadFeed();
    }, kind === 'dm' ? '' : kind === 'reply' ? 'Reply posted.' : 'Posted.');
  }
  if (kind === 'profile') return cxRun('Saving…', async () => {
    const patch = { display_name: String(f.get('display_name') || '').trim().slice(0, 40), bio: String(f.get('bio') || '').trim().slice(0, 160), dm_policy: f.get('dm_policy'), agent_feed: !!f.get('agent_feed') && !!CX.me.vault_verified_at };
    const file = f.get('avatar');
    if (file && file.size) { const [m] = await uploadAll([{ file, type: 'image' }]); patch.avatar_path = m.path; }
    await rest(`profiles?id=eq.${CX.me.id}`, { method: 'PATCH', body: patch });
    CX.me = await rpcCall('ensure_profile'); await loadProfile(CX.me.wallet);
  }, 'Profile saved.');
  if (kind === 'verify') return cxRun('Reading your vault on Robinhood Chain…', async () => {
    const vault = String(f.get('vault') || '').trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(vault)) throw plainError('Enter a vault address: 0x followed by 40 characters.');
    await serverFn({ action: 'verify-vault', vault });
    CX.me = await rpcCall('ensure_profile'); await loadProfile(CX.me.wallet);
  }, 'Vault verified. Your profile now shows the Vault owner badge.');
}

document.addEventListener('click', e => {
  const b = e.target.closest('#community [data-cx]');
  if (b && !b.disabled) cxAction(b);
});
document.addEventListener('submit', e => { const f = e.target.closest('#community form[data-cxform]'); if (f) cxSubmit(f); });
document.addEventListener('input', e => {
  const t = e.target; if (!t.matches || !t.matches('#community .cx-compose textarea')) return;
  CX.draft = t.value; const left = $('[data-left]', t.form); if (left) left.textContent = Number(t.maxLength) - t.value.length;
});
document.addEventListener('change', e => {
  const t = e.target; if (!t.matches || !t.matches('#community .cx-compose input[type="file"]')) return;
  const files = Array.from(t.files || []); t.value = '';
  addFiles(files).catch(err => { CX.note = { kind: 'bad', text: explain(err) }; }).finally(cxPaint);
});
