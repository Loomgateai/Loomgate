/* ---------------------------------------------------------------- WHAT AN AGENT CAN PAY FOR
   A list page and one page for each kind of purchase (content.pay.js). The example on each
   page runs on the simulator engine, so it applies the same checks, in the same order, as the
   vault contract. Nothing is sent anywhere. */
const payBy = slug => C.pay.find(p => p.slug === slug);
const two = n => String(n).padStart(2, '0');
const PAY_NOTE = 'Examples only, not partners or integrations. Amounts are shown in ETH; a USDG vault follows the same checks. A receiver must be able to accept the currency on Robinhood Chain.';

function payHub() {
  const html = `
  ${pageHero('Spending', 'What an agent can pay for',
    ['Ten kinds of purchase and one set of rules. Choose one to see what an agent might buy, careful starting limits and how the vault would decide.'],
    `<p class="note enter" style="--d:300ms">${PAY_NOTE}</p>`)}
  <section class="wrap paylist"><div class="paygrid">${C.pay.map((p, i) => `
    <a class="paycard rv" style="--d:${(i % 2) * 90}ms" href="#/pay/${p.slug}">
      <span class="pay-ic">${ic(p.icon)}</span>
      <span class="paycard-t"><small>${two(i + 1)}</small><b>${p.name}</b><em>${p.summary}</em></span>
      <i aria-hidden="true">+</i>
    </a>`).join('')}</div></section>
  <section class="sec wrap">${label('The same for all of them')}
    <h2 class="rv sm">The category is yours. The checks are the contract’s.</h2>
    ${plist([
      ['Only listed addresses.', 'A receiver you have not approved is refused.'],
      ['Two ceilings.', 'A largest single payment and a largest total per day, set for each agent.'],
      ['A person for larger amounts.', 'Anything above your threshold waits for the owner’s signature.'],
      ['A way to stop.', 'Pause the vault or revoke an agent at any time.'],
      ['A fee each time.', 'The agent’s own account pays a network fee for every request, so very small payments can be poor value.']
    ])}
    <p class="note">The vault does not know what a payment is for. These categories only help you think about limits.</p></section>
  ${cta('Pick one and try it', 'Run the example on a category page, then build your own rules in the simulator.')}`;
  return { html, title: 'What an agent can pay for', desc: 'Ten kinds of purchase an AI agent could make inside a budget, with example rules.' };
}

function payDemoHtml(p) {
  return `<div class="pd rv" id="pay-demo" data-slug="${p.slug}">
    <div class="pd-reqs" role="group" aria-label="Requests the agent can make">${p.demo.requests.map(([title, payee, amount], i) => `
      <button type="button" data-pd="req" data-i="${i}" aria-pressed="${i === 0}"><i aria-hidden="true">${i + 1}</i><span><b>${title}</b><small>${micro(amount)} ETH to ${p.demo.payees[payee]}</small></span></button>`).join('')}
    </div>
    <div class="pd-card">
      <div class="pd-head"><span>Payment request</span><span data-f="badge" class="badge">Ready</span></div>
      <p class="pd-amount" data-f="amount"></p>
      <p class="pd-to" data-f="to"></p>
      <p class="pd-memo" data-f="memo"></p>
      <ol class="pd-checks">${PAY_ROWS.map(t => `<li><i aria-hidden="true"></i><span>${t}<b class="sr"></b></span><em></em></li>`).join('')}</ol>
      <div class="pd-meter"><div><span>Spent today</span><b data-f="spent"></b></div><div class="pd-bar" aria-hidden="true"><i></i></div><small data-f="queue"></small></div>
      <div class="pd-result"><p data-f="text" role="status"></p><div class="pd-decide" hidden><button type="button" class="btn small" data-pd="approve">Approve</button><button type="button" class="btn small ghost" data-pd="reject">Reject</button></div><button type="button" class="mini pd-next" data-pd="next" hidden>Show a waiting request</button></div>
    </div>
    <div class="pd-side">
      <div class="pd-sw"><button type="button" data-pd="ask" aria-pressed="false"><i aria-hidden="true"></i>Ask me every time</button><button type="button" data-pd="pause" aria-pressed="false"><i aria-hidden="true"></i>Pause the vault</button></div>
      <p class="pd-hint"><span data-f="hint">Choose a request to see the vault check it.</span> <button type="button" class="mini" data-pd="reset">Start again</button></p>
    </div>
  </div>`;
}

function payDetail(slug) {
  const i = C.pay.findIndex(p => p.slug === slug);
  if (i < 0) return null;
  const p = C.pay[i], n = C.pay.length, prev = C.pay[(i + n - 1) % n], next = C.pay[(i + 1) % n], R = p.rules;
  const scene = p.scenario && C.cases.find(x => x.slug === p.scenario);
  const html = `
  <section class="wrap page-hero">
    <a class="crumb" href="#/pay">← What an agent can pay for</a>
    <div class="pay-id enter"><span class="pay-ic">${ic(p.icon)}</span><p class="eyebrow">${p.name} · ${two(i + 1)} of ${two(n)}</p></div>
    <h1 class="enter" style="--d:90ms">${p.title}</h1>
    <p class="lead enter" style="--d:180ms">${p.lead}</p>
    <div class="actions enter" style="--d:260ms"><button type="button" class="btn" data-jump="pay-try">Try an example</button><a class="more" href="#/app">Open the app <b>+</b></a></div>
    <p class="note enter" style="--d:320ms">${PAY_NOTE}</p>
  </section>
  <nav class="wrap paystrip" aria-label="Spending categories"><div class="ps-row">${C.pay.map(x => `<a href="#/pay/${x.slug}"${x === p ? ' class="on" aria-current="page"' : ''}>${ic(x.icon)}<span>${x.name}</span></a>`).join('')}</div></nav>
  <section class="wrap"><dl class="glance rv">${p.glance.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></section>
  <section class="sec wrap" id="pay-try">${label('Try it', ['Full simulator', '#/simulator'])}
    <h2 class="rv sm">See how the vault decides</h2>
    ${payDemoHtml(p)}
    <p class="note">A simulation with example figures. Nothing is sent to any network.</p></section>
  <section class="sec wrap">${label('What the agent might buy')}${cards(p.buys, 'three')}</section>
  <section class="sec wrap">${label('A careful way to start')}
    <h2 class="rv sm">Example rules</h2>
    <div class="stacked">${tableHtml([['Rule', 'Example', 'Why'],
      ['Largest single payment', `${micro(R.perPayment)} ETH`, R.why[0]],
      ['Largest total per day', `${micro(R.dailyLimit)} ETH`, R.why[1]],
      ['Ask me above', `${micro(R.approvalAbove)} ETH`, R.why[2]],
      ['Approved payees', R.payees, R.why[3]],
      ['Agent key expiry', R.expiry, R.why[4]]])}</div>
    <p class="note">Example figures, not advice. The day resets at 00:00 UTC.</p></section>
  <section class="sec wrap">${label('How a payment goes')}${stepList(p.flow.map(([h, x], k) => [two(k + 1), h, x]))}</section>
  <section class="sec wrap">${label('Before you approve a payee')}
    <h2 class="rv sm">Four things to check</h2>
    <ul class="paycheck">${p.check.map((t, k) => `<li class="rv" style="--d:${k * 70}ms"><i aria-hidden="true">✓</i><span>${t}</span></li>`).join('')}</ul></section>
  <section class="sec wrap">${label('Notes you can read later')}
    <h2 class="rv sm">Give every payment a reason</h2>
    <p class="copy rv" style="margin-top:16px">A note can hold up to 140 bytes. It is stored on the chain, so it is public and permanent. Leave out anything private.</p>
    <ul class="memos">${p.memos.map((t, k) => `<li class="rv mono" style="--d:${k * 70}ms">${t}</li>`).join('')}</ul></section>
  <section class="sec wrap">${label('Vault limits', ['Risk disclosure', '#/risks'])}
    <h2 class="rv sm">What the vault cannot check</h2>${plist(p.cannot)}</section>
  <section class="sec wrap">${label('Ask Claude', ['Setup steps', '#/agents'])}
    <h2 class="rv sm">A prompt to start with</h2>
    <p class="copy rv" style="margin-top:16px">Connect the agent first, and approve the receiver in your vault under the name used here. A prompt guides the agent. Only the vault’s rules limit it.</p>
    ${codeBlock(p.ask)}</section>
  <section class="sec wrap">${label('Read next', ['All guides', '#/guides'])}${guideList(p.guides)}
    ${scene ? `<div class="right"><a class="more" href="#/cases/${scene.slug}">Related scenario: ${scene.area} <b>+</b></a></div>` : ''}</section>
  <nav class="wrap pager" aria-label="Previous and next category">
    <a href="#/pay/${prev.slug}"><small>← Previous</small><b>${prev.name}</b></a>
    <a href="#/pay/${next.slug}"><small>Next →</small><b>${next.name}</b></a></nav>
  ${cta('Set these rules yourself', 'Try them in the simulator, then start with a very small amount.')}`;
  return { html, title: `${p.name} · What an agent can pay for`, desc: p.lead };
}

/* ---- the example on a category page ---- */
const PAY_ROWS = ['Vault is not paused', 'Payee is on your list', 'Within the single-payment cap', 'Within today’s total', 'Small enough to pay without asking'];
const PAY_FAIL = { VaultPaused: 0, PayeeNotAllowed: 1, OverPaymentLimit: 2, OverDailyLimit: 3, TooManyWaiting: 4 };
const paySim = (p, askAll, paused) => createSim({
  balance: 5000000, perPayment: p.rules.perPayment, dailyLimit: p.rules.dailyLimit,
  approvalAbove: askAll ? 0 : p.rules.approvalAbove, paused, payees: { main: true, other: false }
});
function payStart() {
  const strip = $('.paystrip .ps-row');
  if (strip) { const on = $('a.on', strip); strip.scrollLeft = on.offsetLeft - strip.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2; }
  const host = $('#pay-demo'); if (!host) return;
  const p = payBy(host.dataset.slug), f = k => $(`[data-f="${k}"]`, host), rows = $$('.pd-checks li', host);
  const decide = $('.pd-decide', host), more = $('.pd-next', host);
  const st = { askAll: false, paused: false, auto: !reduced, touched: false, i: 0, sim: null, id: null, visible: false };
  let timers = [], autoTimer = 0;
  const later = (fn, ms) => { if (reduced || !ms) fn(); else timers.push(setTimeout(fn, ms)); };
  const still = () => { timers.forEach(clearTimeout); timers = []; };

  const fresh = () => { st.sim = paySim(p, st.askAll, st.paused); st.id = null; };
  const queued = () => st.sim.state.requests.filter(r => r.status === 'Pending');
  const meter = () => {
    const s = st.sim.state, waiting = queued().length;
    f('spent').textContent = `${micro(s.spent)} of ${micro(s.dailyLimit)} ETH`;
    $('.pd-bar i', host).style.transform = `scaleX(${clamp(s.spent / s.dailyLimit)})`;
    f('queue').textContent = waiting ? `${waiting} ${waiting === 1 ? 'request' : 'requests'} waiting for you` : 'Nothing is waiting';
  };
  const setBadge = (text, tone) => { const b = f('badge'); b.textContent = text; b.className = `badge ${tone || ''}`; };
  const setRow = (k, state, note) => {
    const li = rows[k];
    if (state) li.dataset.s = state; else delete li.dataset.s;
    $('em', li).textContent = note || '';
    $('.sr', li).textContent = state ? { pass: ' passed', fail: ' failed', wait: ' needs you', skip: ' not checked' }[state] : '';
  };
  const show = i => {
    const [, payee, amount, memo] = p.demo.requests[i];
    st.i = i;
    $$('[data-pd="req"]', host).forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.i) === i));
    f('amount').textContent = `${micro(amount)} ETH`;
    f('to').textContent = `to ${p.demo.payees[payee]}`;
    f('memo').textContent = `“${memo}”`;
    rows.forEach((_, k) => setRow(k));
    decide.hidden = more.hidden = true; f('text').textContent = ''; setBadge('Ready');
  };
  /* bring an older request that is still waiting back onto the card */
  const showWaiting = () => {
    const r = queued()[0]; if (!r) return;
    still(); show(p.demo.requests.findIndex(x => x[3] === r.memo));
    st.id = r.id; decide.hidden = false; setBadge('Waiting', 'waiting');
    rows.forEach((_, k) => setRow(k, k < 4 ? 'pass' : 'wait', k < 4 ? 'when asked' : 'needs you'));
    f('text').textContent = 'Still waiting. The vault checks the rules again when you approve.';
    meter();
  };
  const why = code => {
    const s = st.sim.state;
    return {
      VaultPaused: 'The vault is paused.', PayeeNotAllowed: 'That payee is not on your list.',
      OverPaymentLimit: `The largest single payment is ${micro(s.perPayment)} ETH.`,
      OverDailyLimit: `Only ${micro(st.sim.remaining())} ETH is left for today.`,
      TooManyWaiting: 'Ten requests are already waiting for you.'
    }[code] || simWhy(code);
  };

  /* send request i to the engine, then show what it did, one check at a time */
  function run(i) {
    still(); show(i);
    const [, payee, amount, memo] = p.demo.requests[i], s = st.sim.state, before = s.spent;
    meter();
    const out = st.sim.request(payee, amount, memo);
    st.id = out.status === 'Pending' ? out.id : null;
    const stop = out.error ? PAY_FAIL[out.error] : out.status === 'Pending' ? 4 : PAY_ROWS.length;
    const notes = [st.paused ? 'paused' : 'running', s.payees[payee] ? 'listed' : 'not listed', `cap ${micro(s.perPayment)}`,
      `${micro(before + amount)} of ${micro(s.dailyLimit)}`,
      st.askAll ? 'you approve all' : amount > s.approvalAbove ? `above ${micro(s.approvalAbove)}` : `up to ${micro(s.approvalAbove)}`];
    setBadge('Checking');
    const step = reduced ? 0 : 230;
    rows.forEach((_, k) => later(() => {
      const state = k < stop ? 'pass' : k > stop ? 'skip' : out.error ? 'fail' : 'wait';
      setRow(k, state, state === 'skip' ? 'not checked' : notes[k]);
    }, step * (k + 1)));
    later(() => {
      if (out.error) { setBadge('Blocked', 'rejected'); f('text').textContent = `${why(out.error)} Nothing was recorded and no ETH moved.`; }
      else if (out.status === 'Pending') {
        setBadge('Waiting', 'waiting'); decide.hidden = false;
        f('text').textContent = st.askAll ? 'No ETH has moved. You chose to approve every payment.' : 'No ETH has moved. This is above your threshold, so it needs your signature.';
      } else { setBadge('Paid', 'paid'); f('text').textContent = 'Paid at once. It passed every check.'; }
      more.hidden = out.status === 'Pending' || !queued().length;
      meter();
    }, step * (PAY_ROWS.length + 1));
  }
  function settle(approve) {
    if (st.id === null) return;
    still();
    const out = approve ? st.sim.approve(st.id) : st.sim.reject(st.id);
    if (out.error) {
      /* like the contract: a refused approval leaves the request waiting */
      setBadge('Not paid', 'rejected'); f('text').textContent = `${why(out.error)} No ETH moved. The request is still waiting: you can reject it.`;
      const k = PAY_FAIL[out.error]; if (k !== undefined) setRow(k, 'fail', 'at approval');
      return;
    }
    decide.hidden = true; st.id = null;
    if (approve) { setBadge('Paid', 'paid'); setRow(4, 'pass', 'you approved'); f('text').textContent = 'Paid after your approval.'; }
    else { setBadge('Rejected', 'rejected'); setRow(4, 'fail', 'you rejected'); f('text').textContent = 'You rejected it. No ETH moved.'; }
    more.hidden = !queued().length;
    meter();
  }

  /* until the visitor touches it, the example plays by itself while on screen */
  const stopAuto = () => {
    st.auto = false; clearTimeout(autoTimer);
    f('hint').textContent = 'Repeat a request to see the daily total fill.';
  };
  const play = i => {
    if (!st.auto || !st.visible) return;
    if (i === 0) fresh();
    run(i);
    autoTimer = setTimeout(() => play((i + 1) % p.demo.requests.length), 4200);
  };
  host.addEventListener('click', e => {
    const b = e.target.closest('[data-pd]'); if (!b) return;
    const kind = b.dataset.pd, first = !st.touched;
    st.touched = true; stopAuto();
    if (kind === 'req') {
      /* the visitor's first request starts a clean day: what played before it does not count */
      if (first) fresh();
      run(Number(b.dataset.i));
      const card = $('.pd-card', host), r = card.getBoundingClientRect();
      if (r.bottom > innerHeight && r.top > innerHeight * .45) card.scrollIntoView({ block: 'center', behavior: reduced ? 'instant' : 'smooth' });
    } else if (kind === 'ask' || kind === 'pause') {
      const key = kind === 'ask' ? 'askAll' : 'paused';
      st[key] = !st[key]; b.setAttribute('aria-pressed', st[key]);
      fresh(); run(st.i);
    } else if (kind === 'reset') {
      st.askAll = st.paused = false; $$('.pd-sw button', host).forEach(x => x.setAttribute('aria-pressed', false));
      still(); fresh(); show(0); meter();
      f('hint').textContent = 'Choose a request to see the vault check it.';
    } else if (kind === 'next') showWaiting();
    else settle(kind === 'approve');
  });

  fresh(); show(0); meter();
  let io = null;
  if (st.auto) {
    f('hint').textContent = 'Playing the examples. Tap anything to take over.';
    io = new IntersectionObserver(es => {
      const on = es[es.length - 1].isIntersecting;
      if (on === st.visible) return;
      st.visible = on; clearTimeout(autoTimer);
      if (on && st.auto) autoTimer = setTimeout(() => play(0), 500);
    }, { threshold: .3 });
    io.observe($('.pd-card', host));
  } else run(0);
  cleanups.push(() => { st.auto = false; clearTimeout(autoTimer); still(); if (io) io.disconnect(); });
}
