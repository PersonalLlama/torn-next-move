const API = 'https://api.torn.com/v2/', $ = id => document.getElementById(id);
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PREVIEW = !!window.PREVIEW_ONLY;
const mem = {};
const store = {
  get(k, d) { try { const v = localStorage.getItem('tnm.' + k); return v == null ? (k in mem ? mem[k] : d) : JSON.parse(v); } catch (e) { return k in mem ? mem[k] : d; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem('tnm.' + k, JSON.stringify(v)); } catch (e) { /* storage full or blocked: keep it in memory */ } },
  del(k) { delete mem[k]; try { localStorage.removeItem('tnm.' + k); } catch (e) { /* nothing stored */ } },
};
const loadSettings = () => { const s = store.get('settings', {}); if (!s.v && s.method === 'Standard' && s.capacity === 10) { delete s.method; delete s.capacity; } /* the old defaults, now detected */ if (s.cashLimit === 250000) delete s.cashLimit; /* the old default */ return { ...DEFAULTS, ...s, split: { ...DEFAULTS.split, ...(s.split || {}) } }; };
let set = loadSettings(), key = PREVIEW ? null : store.get('key', null), demo = PREVIEW, D = null, err = '', busy = false, stopped = false, tab = 'now', timer = 0, toolCat = -1, run = 0;

// ---- API ----
class ApiError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
let sent = [], moreOpen = false, drawn = '';
async function call(path, params) {
  // Stay well under Torn's limit of 100 calls a minute, which all your tools share.
  const t = Date.now(); sent = sent.filter(x => t - x < 60000);
  if (sent.length >= 40) throw new ApiError(5, 'Too many requests in a minute');
  sent.push(t);
  const q = new URLSearchParams({ ...params, key, comment: 'NextMove' });
  let r;
  try { r = await fetch(API + path + '?' + q, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }); } catch (e) { throw new ApiError(-1, 'Couldn\u2019t reach Torn. Check your connection.'); }
  let j; try { j = await r.json(); } catch (e) { throw new ApiError(-2, 'Torn sent an unreadable answer. It may be down for maintenance.'); }
  if (j && j.error) throw new ApiError(j.error.code, j.error.error || 'Torn refused the request');
  return j;
}
const MAIN = ['profile', 'bars', 'cooldowns', 'refills', 'travel', 'money', 'education', 'organizedcrime', 'missions', 'merits', 'battlestats', 'gym', 'job', 'faction', 'notifications', 'icons', 'stocks', 'virus', 'workstats', 'networth'];
const allowed = info => { const list = info && info.selections && info.selections.user; return list && list.length ? MAIN.filter(s => list.includes(s)) : MAIN; };
const EXTRA = ['perks', 'property', 'skills', 'bazaar', 'properties', 'jobpoints', 'equipment'];
async function cached(name, maxAge, fn) {
  const c = store.get('c.' + name, null);
  if (c && Date.now() - c.t < maxAge) return c.v;
  try { const v = await fn(); store.set('c.' + name, { t: Date.now(), v }); return v; } catch (e) { if (c) return c.v; throw e; }
}
const HOUR = 36e5;
async function globals() {
  const g = {}, jobs = [
    cached('torn2', 24 * HOUR, async () => { const j = await call('torn', { selections: 'education,gyms,museum,merits' }); return { education: j.education, gyms: j.gyms, museum: j.museum, merits: (j.merits || []).map(m => ({ id: m.id, name: m.name })) }; }).then(v => Object.assign(g, v)),
    cached('stocks', HOUR / 4, async () => (await call('torn/stocks', {})).stocks.map(s => ({ id: s.id, name: s.name, acronym: s.acronym, market: { price: s.market.price }, bonus: s.bonus }))).then(v => g.stocks = v),
    cached('items', 12 * HOUR, async () => (await call('torn/items', {})).items.map(i => {
      const a = {}; for (const s of i.value.shops || []) if (s.country && s.country !== 'Torn' && s.buy_price) a[s.country] = s.buy_price;
      const o = { id: i.id, name: i.name, type: i.type, price: i.value.market_price }; if (Object.keys(a).length) o.abroad = a; return o;
    })).then(v => g.items = v),
    cached('bank', 3 * HOUR, async () => (await call('torn/bank', {})).bank.map(b => ({ days: b.days, rate: b.rate }))).then(v => g.bank = v),
    cached('homes', 24 * HOUR, async () => (await call('torn/properties', {})).properties.map(h => ({ id: h.id, name: h.name, modifications: h.modifications, staff: h.staff }))).then(v => g.homes = v),
    cached('point', HOUR, async () => { const p = (await call('market/pointsmarket', {})).pointsmarket; return p && p.length ? Math.min(...p.map(x => x.cost)) : null; }).then(v => g.point = v),
  ];
  const res = await Promise.allSettled(jobs);
  g.failed = res.filter(r => r.status === 'rejected').length;
  if (g.items) g.byName = Object.fromEntries(g.items.map(i => [i.name.toLowerCase(), i]));
  return g;
}
async function inventory() {
  return cached('inv', HOUR / 4, async () => {
    const inv = {};
    for (const cat of ['Flower', 'Plushie', 'Drug', 'Energy Drink', 'Booster']) {
      const j = await call('user/inventory', { cat, limit: 250 });
      for (const i of (j.inventory && j.inventory.items) || []) if (!i.faction_owned) inv[i.id] = (inv[i.id] || 0) + i.amount;
    }
    return inv;
  });
}
// Changes slowly, so it is read twice an hour at most.
async function extras(can) {
  const list = EXTRA.filter(can); if (!list.length) return {};
  return cached('extra2', HOUR / 2, async () => { const j = await call('user', { selections: list.join(',') }), o = {}; for (const k of ['perks', 'property', 'skills', 'jobpoints']) if (j[k]) o[k] = j[k]; if (j.properties) o.properties = j.properties.map(p => ({ name: p.property.name, happy: p.happy, value: p.market_price, status: p.status, mine: !!(p.owner && D.user.profile && p.owner.id === D.user.profile.id) })); if (j.equipment) o.equipment = j.equipment.map(e => e.name); if (j.bazaar) o.bazaar = { exists: j.bazaar.exists }; return o; });
}
// Log ids: 4915 stock ticker bought. A missing entry proves nothing, because very old logs may be absent.
const unlocks = () => cached('unlocks', 24 * HOUR, async () => ({ ticker: ((await call('user/log', { log: '4915', limit: 1 })).log || []).length > 0 }));
// 4200 shop buy, 7011 city find, 8370 and 8371 wheel spins.
async function doneToday() {
  const from = Math.floor(nextReset(Date.now()) / 1000) - 86400, day = new Date().toISOString().slice(0, 10);
  const c = await cached('daily', 3 * 60000, async () => { const l = (await call('user/log', { log: '4200,7011,8370,8371', from, limit: 100 })).log || [], has = (...id) => l.some(x => id.includes(x.details.id)); return { day, wheel: has(8370, 8371), city: l.filter(x => x.details.id === 7011).length, shops: l.filter(x => x.details.id === 4200).reduce((a, x) => a + (+(x.data && x.data.quantity) || 1), 0) }; });
  return c.day === day ? c : null;
}
async function todayLog() {
  const from = Math.floor(nextReset(Date.now()) / 1000) - 86400;
  return cached('log', 5 * 60000, async () => ((await call('user/log', { from, limit: 100 })).log || []).map(l => ({ t: l.timestamp, a: l.details.title, c: l.details.category })));
}
const FATAL = { 2: 'Torn doesn\u2019t recognise that key. Check it, or make a new one.', 10: 'Torn blocks API keys while you are in federal jail.', 13: 'Torn has switched this key off because the account was inactive. Log in to Torn, then try again.', 18: 'This key is paused. Turn it back on in Torn\u2019s settings.' };
const SOFT = { 5: 'Torn\u2019s limit of 100 calls a minute was reached. Trying again shortly.', 8: 'Torn has blocked this network for a short time. Try again later.', 9: 'Torn\u2019s API is switched off right now. Trying again shortly.', 16: 'This key can\u2019t read part of your account. Use a Limited or Full key.', 17: 'Torn had a problem answering. Trying again shortly.' };

async function refresh(first) {
  if (demo) { D = demoData(Date.now()); finishGlobals(); err = ''; render(); return true; }
  if (!key || busy || (stopped && !first)) return false;
  busy = true; const me = ++run; paintTop();
  try {
    const info = await cached('info', 24 * HOUR, async () => (await call('key/info', {})).info);
    const user = await call('user', { selections: allowed(info).join(',') }), t = Date.now();
    if (me !== run) return false;
    if (user.organizedCrime && user.organizedCrime.error) user.organizedCrime = null;
    D = { t, user: { ...((D && D.extra) || {}), ...user }, extra: D && D.extra, unlocks: D && D.unlocks, pstats: D && D.pstats, daily: D && D.daily, g: (D && D.g) || {}, inv: D && D.inv, log: D && D.log, key: info.access || {} };
    err = ''; stopped = false; snapshot(); render();
    const g = await globals(); if (me !== run) return false; D.g = g; render();
    const access = info.access || {}, can = s => !info.selections || !info.selections.user || info.selections.user.includes(s);
    try { const v = await extras(can); if (me !== run) return false; D.extra = v; D.user = { ...D.user, ...v }; render(); } catch (e) { /* advice falls back to general steps */ }
    if (can('personalstats')) try { const v = await cached('pstats', HOUR, async () => (await call('user/personalstats', { cat: 'popular' })).personalstats); if (me !== run) return false; D.pstats = v; } catch (e) { /* only used in the summary */ }
    if (can('inventory')) try { const v = await inventory(); if (me !== run) return false; D.inv = v; } catch (e) { /* advice still works without it */ }
    if (access.level >= 4 || /full/i.test(access.type || '')) for (const [k, fn] of [['unlocks', unlocks], ['daily', doneToday], ['log', todayLog]]) try { const v = await fn(); if (me !== run) return false; D[k] = v; } catch (e) { /* optional */ }
    render(); return true;
  } catch (e) {
    if (me !== run) return false;
    err = FATAL[e.code] || SOFT[e.code] || e.message || 'Something went wrong.';
    // Torn asks tools to stop using keys that are refused.
    if (FATAL[e.code]) stopped = true;
    render(); return false;
  } finally { if (me === run) { busy = false; paintTop(); } }
}
function finishGlobals() { D.g.byName = Object.fromEntries((D.g.items || []).map(i => [i.name.toLowerCase(), i])); }
function schedule() { clearInterval(timer); timer = setInterval(() => { if (!document.hidden && key && !demo && D && Date.now() - D.t > 60000) refresh(); else if (!document.hidden && !document.querySelector('dialog[open]')) tick(); }, 15000); }
function snapshot() {
  const u = D.user, d = new Date().toISOString().slice(0, 10), h = store.get('history', []), row = { d, level: u.profile && u.profile.level };
  if (u.battlestats) for (const s of STATS) row[s] = u.battlestats[s].value;
  if (u.networth) row.net = u.networth.total;
  const i = h.findIndex(x => x.d === d); if (i >= 0) h[i] = row; else h.push(row);
  store.set('history', h.slice(-400));
}

// ---- Rendering ----
const go = url => esc(set.open === 'pda' && /^https:\/\/www\.torn\.com/.test(url) ? url.replace('https://', 'tornpda://') : url);
const link = (url, text, cls) => `<a class="${cls || ''}" href="${go(url)}" ${set.open === 'pda' && /torn\.com/.test(url) ? '' : 'target="_blank"'} rel="noopener noreferrer">${text}</a>`;
const clock = at => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const hidden = () => { const h = store.get('snooze', {}), n = Date.now(); for (const k in h) if (h[k] <= n) delete h[k]; return h; };
const stepList = steps => `<ol class="howto">${steps.map(x => `<li><span>${esc(x[0])}</span>${x[1] ? link(x[1], esc(x[2])) : ''}</li>`).join('')}</ol>`;
const how = (steps, label) => `<details class="more how"><summary>${label || 'Show steps'}</summary>${stepList(steps)}</details>`;
const snooze = a => `<div class="snz"><button data-snooze="${a.id}" data-for="hour">Hide for 1 hour</button><button data-snooze="${a.id}" data-for="day">Hide today</button></div>`;

function viewNow(now) {
  const r = advise(D, set, now), snz = hidden(), list = r.now.filter(a => !snz[a.id]), later = r.later.filter(a => !snz[a.id]), top = list[0], hid = r.now.concat(r.later).filter(a => snz[a.id]).length;
  const P = r.place, away = P.state === 'Traveling' ? `Flying to ${P.country}, landing in ${span(P.until - now)}` : '';
  const hero = top ? `<section class="hero"><p class="dir">${away ? esc(away) : 'Do this next'}</p><h1>${esc(top.title)}</h1><p>${esc(top.why)}</p>${stepList(top.steps)}${snooze(top)}</section>`
    : `<section class="hero calm"><p class="dir">${esc(away || 'All clear')}</p><h1>${away ? 'Nothing to do until you land' : 'Nothing needs you right now'}</h1><p>${(x => x ? `Next up: ${esc(x.what.toLowerCase())} in ${span(x.at - now)}.` : '')(upcoming(D, set, now)[0])}</p></section>`;
  const row = a => `<li><details><summary><b>${esc(a.title)}</b></summary><p>${esc(a.why)}</p>${stepList(a.steps)}${snooze(a)}</details>${link(a.url, 'Go', 'go')}</li>`.replace('class="go"', `class="go" aria-label="Go to ${esc(a.btn)}"`);
  const BL = [['energy', 'Energy', URLS.gym], ['nerve', 'Nerve', URLS.crimes], ['happy', 'Happy', URLS.properties], ['life', 'Life', URLS.medical]];
  const bars = BL.map(([k, n, l]) => { const b = r.bars[k]; return b ? `<a class="bar ${k}" href="${go(l)}" target="_blank" rel="noopener noreferrer"><span>${n}</span><b>${num(b.cur)}<i> / ${num(b.max)}</i></b><em><u style="width:${Math.min(100, b.cur / b.max * 100)}%"></u></em><small>${b.cur >= b.max ? 'Full' : 'Full in ' + span(b.fullAt - now)}</small></a>` : ''; }).join('');
  const cds = [['drug', 'Drug', URLS.drugs], ['booster', 'Booster', URLS.boosters], ['medical', 'Medical', URLS.medical]].filter(x => r.cd[x[0]] != null).map(([k, n, l]) => link(l, `<span>${n}</span><b>${r.cd[k] ? span(r.cd[k]) : 'Clear'}</b>`, r.cd[k] ? '' : 'ok')).join('');
  const up = upcoming(D, set, now).slice(0, 9).map(x => `<li><time>${x.at - now > 72e6 ? new Date(x.at).toLocaleDateString([], { weekday: 'short', day: 'numeric' }) : clock(x.at)}</time>${link(x.url, esc(x.what))}<span>${span(x.at - now)}</span></li>`).join('');
  return `<div class="two now"><div>${hero}${list.length > 1 ? `<section><h2>Then</h2><ol class="then">${list.slice(1, 7).map(row).join('')}</ol>${list.length > 7 ? `<details class="more" id="more" ${moreOpen ? 'open' : ''}><summary>${plural(list.length - 7, 'smaller thing')}</summary><ol class="then">${list.slice(7).map(row).join('')}</ol></details>` : ''}</section>` : ''}${later.length ? `<section><h2>${P.state === 'Traveling' || P.state === 'Abroad' ? 'When you are back in Torn' : 'When you are out'}</h2><ol class="then dim">${later.map(row).join('')}</ol></section>` : ''}${hid ? `<p class="hid"><button data-act="unhide">Show ${plural(hid, 'hidden item')}</button></p>` : ''}</div>
  <div><section class="status"><div class="bars">${bars}</div>${cds ? `<div class="cds">${cds}</div>` : ''}</section>${checklist(r, now)}<section><h2>Coming up</h2><ol class="up">${up}</ol></section></div></div>`;
}
const BASE_TASKS = [
  { id: 'wheel', level: 7, t: 'Spin the wheel', url: URLS.wheel, steps: [['Open the wheels.', URLS.wheel, 'Wheels'], ['Pick the wheel you can afford and spin it.'], ['Tick this off here.']] },
  { id: 'city', t: 'Pick up items on the city map', url: URLS.city, steps: [['Open the city map.', URLS.city, 'City map'], ['Zoom in and tap any item lying on the ground.'], ['Tick this off here.']] },
  { id: 'shops', t: 'Buy city shop items to resell', url: URLS.bits, steps: [['Open a shop, such as Bits \u2019n\u2019 Bobs.', URLS.bits, 'Bits \u2019n\u2019 Bobs'], ['Compare an item\u2019s shop price with its market price.', URLS.market, 'Item market'], ['Buy those that sell for more, up to the daily limit of 100.'], ['Sell them on the item market.', URLS.market, 'Item market'], ['Or list them in your bazaar.', URLS.bazaar, 'Bazaar']] }];
function checklist(r, now) {
  const day = new Date(now).toISOString().slice(0, 10), u = D.user, saved = store.get('ticks', {}), ticks = saved.day === day ? saved.done : {}, auto = [];
  if (u.refills) { if (set.points) auto.push([u.refills.energy, 'Energy refill', URLS.points, [['Spend your energy first.', URLS.gym, 'Gym'], ['Open the points page and refill energy for 30 points.', URLS.points, 'Points']]], [u.refills.nerve, 'Nerve refill', URLS.points, [['Spend your nerve first.', URLS.crimes, 'Crimes'], ['Open the points page and refill nerve for 30 points.', URLS.points, 'Points']]]); }
  if (r.cd.drug != null && set.drugs && u.profile && u.profile.level >= 15) auto.push([r.cd.drug > 0, 'Drug cooldown running', URLS.drugs, [['Open your drugs and take one Xanax.', URLS.drugs, 'Your drugs'], ['Spend the energy in the gym.', URLS.gym, 'Gym']]]);
  if (u.education) auto.push([u.education.current && u.education.current.until * 1000 > now, 'Course running', URLS.edu, [['Open education.', URLS.edu, 'Education'], ['Pick an unlocked course and start it.']]]);
  if ('organizedCrime' in u && u.faction) auto.push([u.organizedCrime, 'In an organized crime', URLS.oc, [['Open your faction\u2019s crimes.', URLS.oc, 'Faction crimes'], ['Join the open role with your best success chance.']]]);
  const own = store.get('tasks', []), tasks = BASE_TASKS.filter(t => !(t.level && u.profile && u.profile.level < t.level)).concat(own), dy = D.daily && D.daily.day === day ? D.daily : null;
  if (dy) { if (dy.wheel) ticks.wheel = 2; if (dy.city) ticks.city = 2; if (dy.shops >= 100) ticks.shops = 2; }
  const label = t => t.id === 'shops' && dy && dy.shops && dy.shops < 100 ? `${t.t} (${dy.shops} of 100)` : t.t;
  const n = auto.filter(a => a[0]).length + tasks.filter(t => ticks[t.id]).length;
  return `<section><h2>Today <small>${n} of ${auto.length + tasks.length} done, resets in ${span(r.reset)}</small></h2><ul class="checks">${auto.map(a => `<li class="${a[0] ? 'done' : ''}"><i aria-label="${a[0] ? 'Done' : 'Not done'}">${a[0] ? '\u2713' : ''}</i>${a[0] ? link(a[2], esc(a[1])) : how(a[3], esc(a[1]))}</li>`).join('')}${tasks.map(t => `<li class="${ticks[t.id] ? 'done' : ''}"><input type="checkbox" id="tick-${esc(t.id)}" data-tick="${esc(t.id)}" ${ticks[t.id] ? 'checked' : ''} ${ticks[t.id] === 2 ? 'disabled' : ''} aria-label="${esc(t.t)}">${t.steps && !ticks[t.id] ? how(t.steps.filter(x => !(x[1] === URLS.bazaar && u.bazaar && !u.bazaar.exists)), esc(label(t))) : t.url ? link(t.url, esc(t.t)) : `<label for="tick-${esc(t.id)}">${esc(t.t)}</label>`}${t.own ? `<button class="x" data-deltask="${esc(t.id)}" aria-label="Remove ${esc(t.t)}">Remove</button>` : ''}</li>`).join('')}</ul><form id="taskform"><input id="newtask" maxlength="80" placeholder="Add your own daily task" aria-label="New daily task"><button class="btn small">Add</button></form></section>`;
}
function viewProgress(now) {
  const u = D.user, g = D.g, gp = gymPlan(u, g, set), ed = eduPlan(u, g), ms = milestones(D, set), hist = demo ? [] : store.get('history', []), out = [];
  const week = hist.filter(h => (Date.parse(new Date(now).toISOString().slice(0, 10)) - Date.parse(h.d)) / 864e5 >= 7).pop() || hist[0], today = hist[hist.length - 1], days = week && today ? Math.round((Date.parse(today.d) - Date.parse(week.d)) / 864e5) : 0;
  const delta = (k, f) => days ? `<small>${today[k] - week[k] >= 0 ? '+' : ''}${f(today[k] - week[k])} in ${plural(days, 'day')}</small>` : '';
  const tot = u.battlestats ? STATS.reduce((a, s) => a + u.battlestats[s].value, 0) : null;
  if (days && tot != null) { today.tot = STATS.reduce((a, s) => a + (today[s] || 0), 0); week.tot = STATS.reduce((a, s) => a + (week[s] || 0), 0); }
  out.push(`<section class="figs">${[u.profile && ['Level', num(u.profile.level), delta('level', num)], tot != null && ['Battle stats', num(tot), delta('tot', num)], u.networth && ['Networth', money(u.networth.total), delta('net', money)], u.merits && ['Merits to spend', num(u.merits.available), '']].filter(Boolean).map(f => `<div><span>${f[0]}</span><b>${f[1]}</b>${f[2]}</div>`).join('')}</section>`);
  if (!demo && !days) out.push('<p class="note">Changes over time appear here from tomorrow. This page saves one reading a day on this device.</p>');
  const nextUp = ms.filter(m => !m.done), past = ms.filter(m => m.done);
  out.push(`<div class="two"><div><section><h2>Your path</h2><ol class="path">${nextUp.map(m => `<li class="${m.done ? 'done' : m === nextUp[0] ? 'cur' : ''}"><i>${m.done ? '\u2713' : ''}</i><div><b>${esc(m.t)}</b>${m.done ? '' : `<p>${esc(m.d)}</p>${m === nextUp[0] ? stepList(m.steps) : how(m.steps)}`}</div></li>`).join('')}</ol>${past.length ? `<details class="more"><summary>${plural(past.length, 'step')} already done</summary><ol class="path">${past.map(m => `<li class="done"><i>\u2713</i><div><b>${esc(m.t)}</b></div></li>`).join('')}</ol></details>` : ''}</section></div><div>`);
  if (gp) out.push(`<section><h2>Gym</h2>${gp.pick ? `<p>Train <b>${gp.pick.stat}</b> next, at ${esc(gp.pick.best.name)}. Your target split is in Settings.</p>` : ''}<div class="split">${gp.rows.map(r => `<div class="${gp.pick && r.stat === gp.pick.stat ? 'pick' : ''}"><span>${cap(r.stat)}</span><b>${num(r.value)}</b><em><u style="width:${Math.min(100, r.have * 200)}%"></u><s style="left:${Math.min(100, r.want * 200)}%"></s></em><small>${Math.round(r.have * 100)}% now, ${Math.round(r.want * 100)}% target${r.best ? '. Best gym: ' + esc(r.best.name) : ''}</small></div>`).join('')}</div>${gp.next ? `<p>Next gym to unlock: <b>${esc(gp.next.name)}</b>, ${money(gp.next.cost)}.</p>` : ''}${stepList([['Open the gym.', URLS.gym, 'Gym'], ...(gp.pick ? [[`Use ${gp.pick.best.name} and train ${gp.pick.stat}.`]] : []), ['Come back here to see which stat is next.']])}</section>`);
  if (ed) out.push(`<section><h2>Education</h2><p>${ed.done} of ${ed.total} courses done.${ed.cur ? ` ${esc(ed.cur.name)} finishes in ${span(ed.until - now)}.` : ''}</p>${ed.open.length ? `<h3>Good next courses</h3><ul class="lines">${ed.open.slice(0, 5).map(x => `<li><b>${esc(x.name)}</b><span>${span(x.duration * 1000)}</span><p>${esc((x.rewards && x.rewards.effect) || x.group)}</p></li>`).join('')}</ul>` : ''}${stepList([['Open education.', URLS.edu, 'Education'], [ed.cur ? 'When your course finishes, start one from the list above.' : 'Start a course from the list above.']])}</section>`);
  if (u.workstats) out.push(`<section><h2>Work</h2><p>${u.job ? esc(`${u.job.position}, ${u.job.name}`) : 'No job yet.'}</p><p>Manual labor ${num(u.workstats.manual_labor)}, intelligence ${num(u.workstats.intelligence)}, endurance ${num(u.workstats.endurance)}.</p>${link(URLS.jobs, 'Open your job', 'btn small')}</section>`);
  const hm = homeInfo(u, g);
  if (hm) out.push(`<section><h2>Your home</h2><p><b>${esc(hm.name)}</b>${hm.mine === false ? ', which is not in your name' : ''}. Happy ${num(hm.happy)}${hm.upkeep != null ? `, upkeep ${money(hm.upkeep)} a day` : ''}.</p><p>Has: ${esc(hm.has.join(', ') || 'no upgrades')}.</p>${hm.known ? `<p>${hm.missing.length ? `Missing: ${esc(hm.missing.join(', '))}.` : 'It has every upgrade.'}</p>` : ''}${hm.staff.length ? `<p>Staff: ${hm.staff.map(x => esc(`${x.type} \u00d7 ${x.amount}`)).join(', ')}.</p>` : ''}${link(URLS.properties, 'Your properties', 'btn small')}</section>`);
  out.push(`<section><h2>Share your account with Claude</h2><p>This copies your stats, money, stocks, items, home, perks and current suggestions as text. Your API key, name, player ID, messages and events are left out. Paste it into your project chat to get advice that fits your account.</p><button class="btn small" data-act="copy">Copy account summary</button><details class="more"><summary>See what gets copied</summary><textarea id="summary" readonly rows="14" aria-label="Account summary">${esc(accountSummary(D, set, now))}</textarea></details></section>`);
  if (D.log) { const by = {}; D.log.forEach(l => by[l.c] = (by[l.c] || 0) + 1); out.push(`<section><h2>Today\u2019s activity</h2><p>${Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => `${esc(x[0])} ${x[1]}`).join(', ') || 'Nothing logged yet today.'}</p><ol class="up">${D.log.slice(0, 12).map(l => `<li><time>${clock(l.t * 1000)}</time><span class="grow">${esc(l.a)}</span></li>`).join('')}</ol></section>`); }
  return out.join('') + '</div></div>';
}
const pct = r => r == null ? 'Benefit' : r ? r.toFixed(1) + '%' : '0%';
function viewAdvisor(p, u, fs) {
  if (!u.money) return '';
  if (!p) return `<section><h2>Make your money work</h2><p>Waiting for bank rates and share prices.</p></section>`;
  const day = p.year / 365, notes = [];
  if (p.left > fs.cashLimit) notes.push(`<p>${money(p.left)} has no better place right now. Keep it in the Cayman bank, which pays ${+(p.caymanRate / 12).toFixed(3)}% a month.</p>${stepList([['Fly to the Cayman Islands.', URLS.travel, 'Travel'], ['Deposit it in the bank there.', URLS.home, 'Torn home']])}`);
  const h = p.hold;
  if (h) {
    const m = h.at ? new Date(h.at) : null, nx = m ? Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1) : 0, near = m && h.cay && nx - h.at < 10 * 864e5;
    notes.unshift(`<p><b>${money(h.amount)} is set aside for ${esc(h.name)}${m ? ` on ${m.toLocaleDateString([], { month: 'short', day: 'numeric', timeZone: 'UTC' })}` : ''}.</b> ${h.short ? `You are ${money(h.short)} short.` : h.cay ? 'It can keep earning in the Cayman bank until then.' : 'You have enough.'}${near ? ` Paying on the 1st of the next month instead would keep that month\u2019s interest, about ${money(h.cay * p.caymanRate / 1200)}.` : ''}</p>`);
  } else notes.push('<p>Saving for something big? Set the money aside in Settings, and this plan leaves it alone.</p><button class="btn small ghost" data-act="settings">Set money aside</button>');
  if (p.bankUntil) notes.push(`<p>Your city bank investment ends in ${span(p.bankUntil - Date.now())}. The bank takes one investment at a time, so the plan updates then.</p>`);
  if (p.target) notes.push(`<p><b>Save for ${esc(p.target.s.name)}.</b> You need ${money(p.target.short)} more for the next block. It would earn about ${pct(p.target.rate)} a year.</p>`);
  if (p.wait) notes.push(`<p><b>Later:</b> after ${esc(p.wait.s.name)} pays out in ${plural(p.wait.days, 'day')}, selling its newest block could earn you about ${money(p.wait.gain / 365)} more a day elsewhere.</p>`);
  return `<section class="advisor"><h2>Make your money work</h2><p>Earning about <b>${money(day)} a day</b> now, or ${pct(p.rate)} a year on ${money(p.total)}.</p>
  ${p.moves.length && p.gain > 0 ? `<h3>Do this for about ${money(p.gain / 365)} more a day</h3>${stepList(p.steps)}` : '<h3>Nothing better to move right now</h3>'}${notes.join('')}</section>
  <section><h2>Where your money is</h2><ul class="lines">${p.places.map(x => `<li><b>${link(x.url, esc(x.name))}</b><span>${money(x.amount)}</span><p>${x.rate == null ? '' : pct(x.rate) + ' a year. '}${esc(x.note)}.</p></li>`).join('')}</ul></section>
  <section><h2>Best returns for you</h2><p>Bank rates include your merits. Stock rates use today\u2019s share and item prices, and share prices can fall.</p><ul class="lines">${p.options.slice(0, 10).map(o => `<li><b>${link(o.url, esc(o.name))}</b><span>${pct(o.rate)}</span>${o.cost ? `<p>${money(o.cost)} needed</p>` : ''}</li>`).join('')}</ul></section>`;
}
function viewBlocks(b) {
  if (!b) return '';
  const from = [b.home > 0 && `${money(b.home)} at home`, b.cayman > 0 && `${money(b.cayman)} in the Cayman bank`].filter(Boolean).join(' and ');
  const line = (x, note) => `<li><b>${link(stockUrl(x.s.id, 'owned'), esc(x.s.name))}</b><span>$${num(x.cost)}</span><p>${num(x.need)} shares${note}</p></li>`;
  const best = b.blocks ? `<p>You have <b>$${num(b.budget)}</b> to spend${from ? `: ${from}` : ''}. Money you set aside is not counted.</p>
  <h3>Best set to buy: ${plural(b.blocks, 'block')} for $${num(b.total)}</h3><ul class="lines">${b.buy.map(x => line(x, `, ${plural(x.blocks, 'block')}, ${pct(x.rate)} a year. Pays ${esc(x.s.desc)} every ${plural(x.s.freq, 'day')}.`)).join('')}<li><b>Left over</b><span>$${num(b.left)}</span></li></ul>${stepList(b.steps)}${b.bankFree ? '<p>Your city bank is free too. If the money plan picks the bank, it pays more than these blocks.</p>' : ''}`
    : `<p>You have $${num(b.budget)} to spend. No block that beats the Cayman bank costs that little yet.</p>`;
  const any = b.any.length ? `<details class="more"><summary>Any one of ${plural(b.any.length, 'stock')} fits your budget</summary><p>You can afford the next block of each of these, but maybe not all of them together.</p><ul class="lines">${b.any.map(x => line(x, `. ${x.rate ? `${pct(x.rate)} a year. ` : ''}${esc(x.s.desc)}.`)).join('')}</ul></details>` : '';
  return `<section class="blocks"><h2>Stock blocks you can afford</h2>${best}${any}<p>Share prices can be up to 15 minutes old.</p></section>`;
}
function viewMoney() {
  const fs = fit(D, set), have = owned(D), u = D.user, g = D.g, t = travelPlan(g, fs), sp = stockPlan(u, g), mu = museumPlan(g, D.inv), out = [];
  const lvl = u.profile ? u.profile.level : 0;
  const trips = `<section><h2>Best trips</h2><p>${lvl && lvl < 15 ? 'Travel opens at level 15. ' : ''}Profit with ${plural(fs.capacity, 'item')}, ${esc(fs.method.toLowerCase())} flights, at today\u2019s market value. Torn\u2019s API has no overseas stock levels, so check stock first.</p><div class="acts">${link(URLS.travelStock, 'Check stock', 'btn small')}${link(URLS.travel, 'Open travel', 'btn small ghost')}</div>${t.length ? `<ol class="trips">${t.map(x => `<li><b>${esc(x.country)}</b><b class="r">${money(x.hourly)}/h</b><p>${x.goods.slice(0, 3).map(i => `${esc(i.name)} +${money(i.gain)}`).join(', ')}</p><small>${span(x.trip * 6e4)} return, ${money(x.profit)} a trip, bring ${money(x.cash)}</small>${how(tripSteps(x))}</li>`).join('')}</ol>` : '<p>Waiting for item prices.</p>'}</section>`;
  // Abroad, the shopping list comes first.
  const bp = blockPlan(D, fs, Date.now()), parts = [viewAdvisor(moneyPlan(D, fs, Date.now()), u, fs), viewBlocks(bp)];
  if (bp && bp.away) parts.reverse();
  out.push(`<div class="two"><div>${parts.join('')}</div><div>${trips}`);
  const priced = sp.filter(s => s.roi).sort((a, b) => b.roi - a.roi), rest = sp.filter(s => !s.roi && !s.done);
  if (sp.length) out.push(`<section><h2>Stock benefits</h2><p>Yearly return on the next block, from today\u2019s share price and item values. Benefits that have no market value are listed underneath.</p><ol class="trips">${priced.slice(0, 12).map(s => `<li><b>${esc(s.acr)}${s.inc ? `, ${plural(s.inc, 'block')} owned` : ''}</b><b class="r">${s.roi.toFixed(1)}%</b><p>${esc(s.desc)} every ${plural(s.freq, 'day')}</p><small>${s.ready ? 'Ready to collect now' : `${money(s.cost)} to reach the next block`}</small>${how(stockSteps(s, have.ticker))}</li>`).join('')}</ol>${rest.length ? `<details class="more"><summary>${plural(rest.length, 'other benefit')}</summary><ul class="lines">${rest.map(s => `<li><b>${esc(s.acr)}</b><span>${money(s.cost)}</span><p>${esc(s.desc)}</p>${how(stockSteps(s, have.ticker))}</li>`).join('')}</ul></details>` : ''}${link(URLS.stocks, 'Open stocks', 'btn small')}</section>`);
  if (mu.length) out.push(`<section><h2>Museum sets</h2>${mu.map(m => `<p><b>${esc(m.name)}</b>: ${m.sets ? `${plural(m.sets, 'complete set')}, worth ${num(m.sets * m.points)} points.` : `${m.owned} of ${m.size} types.`} ${m.miss.length ? `${m.sets ? 'For another, get' : 'Missing'} ${m.miss.slice(0, 6).map(x => link(URLS.market + '#/market/view=search&itemID=' + x.id, esc(x.name))).join(', ')}${m.miss.length > 6 ? ` and ${m.miss.length - 6} more` : ''}.` : ''}</p>`).join('')}${stepList([['Buy the missing items named above, or bring them back from trips.', URLS.market, 'Item market'], ['Open the museum and trade in each complete set.', URLS.museum, 'Museum'], ['Use the points, or sell them.', URLS.pmarket, 'Points market']])}</section>`);
  return out.join('') + '</div></div>';
}
const LINKS = [
  ['Every day', [['Gym', URLS.gym], ['Crimes', URLS.crimes], ['Items', URLS.items], ['Points', URLS.points], ['Missions', URLS.missions], ['Travel', URLS.travel], ['Events', URLS.events], ['Messages', URLS.messages]]],
  ['Growth', [['Education', URLS.edu], ['Job', URLS.jobs], ['Merits and awards', URLS.awards], ['Properties', URLS.properties], ['Raceway', URLS.racing], ['Hall of fame', URLS.hof], ['Calendar', URLS.calendar], ['Church', URLS.church]]],
  ['Money', [['Item market', URLS.market], ['Bazaar', URLS.bazaar], ['Auction house', URLS.auction], ['Points market', URLS.pmarket], ['Stocks', URLS.stocks], ['Bank', URLS.bank], ['Vault', URLS.vault], ['Trades', URLS.trade], ['Museum', URLS.museum], ['Company list', URLS.joblist]]],
  ['Faction and fights', [['Your faction', URLS.factions + '?step=your'], ['Organized crimes', URLS.oc], ['Armoury', URLS.armoury], ['Chain', URLS.chain], ['Bounties', URLS.bounties], ['Hospital', URLS.hospital], ['Jail', URLS.jail], ['Leveling targets', URLS.targets]]],
  ['City', [['City map', URLS.city], ['Bits \u2019n\u2019 Bobs', URLS.bits], ['Dump', URLS.dump], ['Wheels', URLS.wheel], ['Estate agents', URLS.estate], ['Newspaper', URLS.newspaper], ['Computer', URLS.pc], ['Forums', URLS.forums]]],
];
const LOCKS = { [URLS.travel]: 15, [URLS.wheel]: 7, [URLS.auction]: 5, [URLS.joblist]: 3, [URLS.dump]: 2 };
const locked = url => { const l = D.user.profile && D.user.profile.level, n = LOCKS[url]; return l && n > l ? `<small>Level ${n}</small>` : ''; };
const viewLinks = () => `<div class="groups">${LINKS.map(([h, l]) => `<section><h2>${h}</h2><div class="grid">${l.map(x => link(x[1], esc(x[0]) + locked(x[1]))).join('')}</div></section>`).join('')}</div>`;
function toolList() {
  const q = ($('toolq') ? $('toolq').value : '').trim().toLowerCase(), m = TOOLS.filter(t => (toolCat < 0 || t[4] === toolCat) && (!q || t.slice(0, 3).join(' ').toLowerCase().includes(q)));
  return m.length ? TOOL_CATS.map((c, i) => { const l = m.filter(t => t[4] === i); return l.length ? `<section><h2>${c}</h2><ul class="tools">${l.map(t => `<li>${link(t[3], esc(t[0]))}<small>${esc(t[1])}</small><p>${esc(t[2])}</p></li>`).join('')}</ul></section>` : ''; }).join('') : '<p>No tool matches. Try a shorter word, or search Torn Index.</p>';
}
const viewTools = () => `<section class="toolhead"><h1>${TOOLS.length} Torn tools</h1><p>Made by other players. Nothing here is checked by Torn, so read a script\u2019s thread before you install it, and give each service its own key with the lowest access it accepts. That way you can delete one without breaking the rest.</p><input id="toolq" type="search" placeholder="Search tools" aria-label="Search tools"><div class="chips"><button data-cat="-1" aria-pressed="${toolCat < 0}">All</button>${TOOL_CATS.map((c, i) => `<button data-cat="${i}" aria-pressed="${toolCat === i}">${c}</button>`).join('')}</div></section><div id="toollist">${toolList()}</div>`;

const keyUrl = (type) => `https://www.torn.com/preferences.php#tab=api?step=addNewKey&title=NextMove&type=${type}`;
const TERMS = `<div class="scroll"><table class="stack"><thead><tr><th>Question</th><th>Answer</th></tr></thead><tbody><tr><td>Data storage</td><td>Only in this browser, until you remove the key</td></tr><tr><td>Data sharing</td><td>Nobody</td></tr><tr><td>Purpose of use</td><td>Personal account advice</td></tr><tr><td>Key storage and sharing</td><td>Kept in this browser, sent only to api.torn.com</td></tr><tr><td>Key access level</td><td>Limited or Full. Full adds today\u2019s activity log</td></tr></tbody></table></div>`;
function viewSetup() {
  return `<div class="setup"><section class="hero"><p class="dir">Torn helper</p><h1>See what to do next in Torn</h1><p>Connect your account once. This page reads it, ranks what is worth doing, and links you straight to the right Torn page. You make every move yourself.</p></section>
  <section><h2>Connect your account</h2><ol class="steps"><li>${link(keyUrl(4), 'Create a Full Access key in Torn')}, or ${link(keyUrl(3), 'a Limited key')} if you don\u2019t need the activity log.</li><li>Copy the 16 characters and paste them here.</li></ol><form id="keyform"><label for="keyin">Torn API key</label><input id="keyin" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40"><button class="btn">Connect</button></form><p id="keyerr" class="err" role="alert">${esc(err)}</p><p>Enter your key here only. Never paste it into a chat, and never give anyone your Torn password.</p><button class="btn ghost" data-act="demo">Try it with a sample account</button></section>
  <section><h2>How your key is used</h2>${TERMS}<p>API keys are read-only. No tool can train, attack or spend with one.</p></section></div>`;
}
async function copySummary(b) {
  const t = accountSummary(D, set, Date.now());
  try { await navigator.clipboard.writeText(t); b.textContent = 'Copied. Now paste it into the chat'; }
  catch (e) { const a = $('summary'); a.closest('details').open = true; a.value = t; a.focus(); a.select(); b.textContent = 'Couldn\u2019t copy. Copy the text below'; }
}
function openSettings() {
  const o = (v, list) => list.map(x => `<option value="${esc(x[0])}" ${String(v) === String(x[0]) ? 'selected' : ''}>${esc(x[1])}</option>`).join(''), ck = (id, t) => `<label class="ck"><input type="checkbox" id="set-${id}" ${set[id] ? 'checked' : ''}>${t}</label>`;
  $('dlg').innerHTML = `<form method="dialog" id="setform"><h2>Settings</h2>
  <label for="set-goal">What matters most to you</label><select id="set-goal">${o(set.goal, [['balanced', 'A bit of everything'], ['level', 'Levelling up'], ['stats', 'Battle stats'], ['money', 'Money']])}</select>
  <label for="set-open">Open Torn links in</label><select id="set-open">${o(set.open, [['web', 'Browser'], ['pda', 'Torn PDA app']])}</select>
  <fieldset><legend>Suggest</legend>${ck('drugs', 'Xanax when the drug cooldown is clear')}${ck('points', 'Daily refills with points')}${ck('race', 'Racing')}${ck('stacking', 'I\u2019m saving energy for a happy jump (hides energy advice)')}</fieldset>
  <label for="set-cashLimit">Warn when my wallet goes over ($)</label><input id="set-cashLimit" type="number" inputmode="numeric" min="0" step="1000" value="${esc(set.cashLimit)}">
  <label for="set-keep">Cash to leave out of the money plan ($)</label><input id="set-keep" type="number" inputmode="numeric" min="0" step="1000" value="${esc(set.keep)}">
  <fieldset><legend>Saving for a purchase</legend><label for="set-buyName">What is it?</label><input id="set-buyName" type="text" maxlength="40" placeholder="Private Island" value="${esc(set.buyName)}"><label for="set-buyAmount">Price (you can type 50m or 1.2b)</label><input id="set-buyAmount" type="text" maxlength="20" value="${set.buyAmount ? esc(num(set.buyAmount)) : ''}"><label for="set-buyDate">When will you pay?</label><input id="set-buyDate" type="date" value="${esc(set.buyDate)}"><p>Clear the price when you have bought it.</p></fieldset>
  <fieldset><legend>Travel</legend><label for="set-method">Flight type</label><select id="set-method">${o(set.method, ['Auto', ...Object.keys(METHODS)].map(m => [m, m === 'Auto' ? 'Detect from my account' : m]))}</select><label for="set-capacity">Items I can carry (leave empty to detect)</label><input id="set-capacity" type="number" inputmode="numeric" min="1" max="100" value="${esc(set.capacity || '')}"></fieldset>
  <fieldset><legend>Target stat split (%)</legend><div class="four">${STATS.map(s => `<label for="split-${s}">${cap(s)}<input id="split-${s}" type="number" inputmode="numeric" min="0" max="100" value="${esc(set.split[s])}"></label>`).join('')}</div><div class="snz"><button type="button" data-split="25,25,25,25">Balanced</button><button type="button" data-split="20,30,20,30">Defense and dexterity</button><button type="button" data-split="30,20,30,20">Strength and speed</button></div></fieldset>
  <div class="acts"><button class="btn" value="save">Save</button><button class="btn ghost" value="cancel" formnovalidate>Cancel</button></div>
  ${key ? `<hr><p>Connected with a ${esc((D && D.key && D.key.type) || 'Torn')} key ending ${esc(key.slice(-3))}.</p><button type="button" class="btn ghost" data-act="forget">Remove key and saved data</button>` : ''}
  <hr><h3>How your key is used</h3>${TERMS}<p>This is a fan-made page. It isn\u2019t made or endorsed by Torn.</p></form>`;
  $('dlg').showModal();
}
function saveSettings() {
  const n = id => Number($(id).value);
  set = { v: 2, goal: $('set-goal').value, open: $('set-open').value, method: $('set-method').value, cashLimit: Math.max(0, n('set-cashLimit')), keep: Math.max(0, n('set-keep')), buyName: $('set-buyName').value.trim(), buyAmount: parseMoney($('set-buyAmount').value), buyDate: $('set-buyDate').value, capacity: Math.min(100, Math.max(0, Math.round(n('set-capacity')) || 0)), split: Object.fromEntries(STATS.map(s => [s, Math.max(0, n('split-' + s))])) };
  for (const k of ['drugs', 'points', 'race', 'stacking']) set[k] = $('set-' + k).checked;
  if (!STATS.some(s => set.split[s])) set.split = { ...DEFAULTS.split };
  store.set('settings', set); render();
}
function paintTop() {
  const u = D && D.user, p = u && u.profile;
  $('who').innerHTML = p ? `<b>${esc(p.name)}</b><span>Level ${num(p.level)}${D.t && !demo ? `, updated ${clock(D.t)}` : ''}</span>` : '<b>Next Move</b><span>Torn helper</span>';
  $('refresh').hidden = !key || demo; $('refresh').disabled = busy; $('refresh').textContent = busy ? 'Updating' : 'Refresh'; $('gear').hidden = !D;
}
function render() {
  paintTop();
  const show = D || demo, main = $('main'), now = Date.now();
  $('nav').hidden = !show;
  document.querySelectorAll('#nav button').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
  $('banner').innerHTML = PREVIEW ? '<p>Preview with a made-up account. Your live version connects to Torn.</p>' : demo ? `<p>This is a made-up account. <button data-act="exitdemo">Connect yours</button></p>` : show && err ? `<p class="bad">${esc(err)} ${stopped ? '<button data-act="forget">Enter a new key</button>' : ''}</p>` : show && D.g && D.g.failed ? '<p>Some Torn data didn\u2019t load, so a few suggestions may be missing.</p>' : '';
  if (!show) { main.innerHTML = key && !err ? '<p class="wait">Reading your account\u2026</p>' : viewSetup(); return; }
  if (!D) return;
  const typed = $('newtask') ? $('newtask').value : '', q = $('toolq') ? $('toolq').value : '', f = document.activeElement && document.activeElement.id, open = drawn === tab ? [...main.querySelectorAll('details[open] > summary')].map(b => b.textContent + b.closest('li, section').textContent.slice(0, 24)) : []; drawn = tab;
  main.innerHTML = { now: viewNow, progress: viewProgress, money: viewMoney, links: viewLinks, tools: viewTools }[tab](now);
  if ($('newtask')) $('newtask').value = typed;
  if ($('toolq') && q) { $('toolq').value = q; $('toollist').innerHTML = toolList(); }
  if (open.length) main.querySelectorAll('details > summary').forEach(b => { if (open.includes(b.textContent + b.closest('li, section').textContent.slice(0, 24))) b.parentNode.open = true; });
  if (/^(newtask|toolq)$/.test(f || '') && $(f)) $(f).focus();
}
function tick() { if (D && tab === 'now') render(); }
function forget() { run++; busy = false; ['key', 'c.info', 'c.inv', 'c.log', 'c.extra2', 'c.pstats', 'c.unlocks', 'c.daily', 'history', 'ticks', 'snooze', 'tasks'].forEach(store.del); key = null; D = null; err = ''; stopped = false; demo = false; if ($('dlg').open) $('dlg').close(); render(); scrollTo(0, 0); }

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.tab) { tab = d.tab; render(); scrollTo(0, 0); }
  else if (d.snooze) { const h = hidden(); h[d.snooze] = d.for === 'day' ? nextReset(Date.now()) : Date.now() + HOUR; store.set('snooze', h); render(); }
  else if (d.cat) { toolCat = +d.cat; document.querySelectorAll('[data-cat]').forEach(x => x.setAttribute('aria-pressed', x === b)); $('toollist').innerHTML = toolList(); }
  else if (d.split) d.split.split(',').forEach((v, i) => $('split-' + STATS[i]).value = v);
  else if (d.deltask) { store.set('tasks', store.get('tasks', []).filter(t => t.id !== d.deltask)); render(); }
  else if (d.act === 'settings') openSettings();
  else if (d.act === 'copy') copySummary(b);
  else if (d.act === 'unhide') { store.set('snooze', {}); render(); }
  else if (d.act === 'demo') { demo = true; err = ''; tab = 'now'; refresh(); scrollTo(0, 0); }
  else if (d.act === 'exitdemo') { demo = false; D = null; render(); scrollTo(0, 0); }
  else if (d.act === 'forget') { if (b.closest('dialog') && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to remove everything'; } else forget(); }
  else if (b.id === 'refresh') refresh();
  else if (b.id === 'gear') openSettings();
});
document.addEventListener('change', e => { const id = e.target.dataset && e.target.dataset.tick; if (!id) return; const day = new Date().toISOString().slice(0, 10), s = store.get('ticks', {}), done = s.day === day ? s.done : {}; if (e.target.checked) done[id] = 1; else delete done[id]; store.set('ticks', { day, done }); render(); });
document.addEventListener('toggle', e => { if (e.target.id === 'more') moreOpen = e.target.open; }, true);
document.addEventListener('input', e => { if (e.target.id === 'toolq') $('toollist').innerHTML = toolList(); });
document.addEventListener('submit', async e => {
  if (e.target.id === 'setform') { if (e.submitter && e.submitter.value === 'save') saveSettings(); return; }
  e.preventDefault();
  if (e.target.id === 'taskform') { const t = $('newtask').value.trim(); if (t) { store.set('tasks', store.get('tasks', []).concat({ id: 'own' + Date.now(), t, own: 1 })); $('newtask').value = ''; render(); } }
  if (e.target.id === 'keyform') {
    const k = $('keyin').value.trim();
    if (!/^[A-Za-z0-9]{16}$/.test(k)) { $('keyerr').textContent = 'A Torn key is 16 letters and numbers. Check that you copied all of it.'; return; }
    ['c.info', 'c.inv', 'c.log', 'c.extra2', 'c.pstats', 'c.unlocks', 'c.daily'].forEach(store.del); key = k; err = ''; render();
    if (await refresh(true)) store.set('key', k); else if (!D) { key = null; render(); }
  }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && key && !demo && D && Date.now() - D.t > 30000) refresh(); });
$('dlg').addEventListener('click', e => { if (e.target === $('dlg')) $('dlg').close(); });
render(); if (key || demo) refresh(true); schedule();
if (!PREVIEW && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
