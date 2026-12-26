// Pure logic: turns API data into ranked advice. No network, no DOM.
const T = 'https://www.torn.com/';
const URLS = {
  gym: T + 'gym.php', crimes: T + 'page.php?sid=crimes', points: T + 'page.php?sid=points', drugs: T + 'item.php#drugs-items',
  boosters: T + 'item.php#boosters-items', medical: T + 'item.php#medical-items', items: T + 'item.php', edu: T + 'page.php?sid=education',
  bank: T + 'bank.php', vault: T + 'properties.php#/p=options&tab=vault', stocks: T + 'page.php?sid=stocks', oc: T + 'factions.php?step=your#/tab=crimes',
  factions: T + 'factions.php', chain: T + 'factions.php?step=your#/war/chain', jobs: T + 'companies.php', joblist: T + 'joblist.php', cityjobs: T + 'jobs.php', missions: T + 'page.php?sid=missions',
  awards: T + 'awards.php', travel: T + 'page.php?sid=travel', home: T + 'index.php', museum: T + 'museum.php', racing: T + 'page.php?sid=racing',
  events: T + 'events.php#/step=all', messages: T + 'messages.php', hospital: T + 'hospitalview.php', jail: T + 'jailview.php', city: T + 'city.php',
  market: T + 'page.php?sid=ItemMarket', bazaar: T + 'bazaar.php', pmarket: T + 'pmarket.php', properties: T + 'properties.php', estate: T + 'estateagents.php', wheel: T + 'page.php?sid=spinTheWheel',
  bounties: T + 'bounties.php', auction: T + 'amarket.php', trade: T + 'trade.php', church: T + 'church.php', dump: T + 'dump.php', forums: T + 'forums.php', hof: T + 'halloffame.php', calendar: T + 'calendar.php', newspaper: T + 'newspaper.php', pc: T + 'pc.php', bits: T + 'shops.php?step=bitsnbobs', armoury: T + 'factions.php?step=your#/tab=armoury', targets: 'https://oran.pw/baldrstargets/', ffs: 'https://ffscouter.com', travelStock: 'https://tornstats.com/travel',
};
Object.assign(URLS, { armouryMed: URLS.armoury + '&start=0&sub=medical', armouryDrugs: URLS.armoury + '&start=0&sub=drugs', cans: T + 'item.php#energy-d-items', rentals: T + 'properties.php?step=rentalmarket', recruit: T + 'forums.php?p=forums&f=24&b=0&a=0' });
const the = c => (/^(United Kingdom|UAE|Cayman Islands)$/.test(c) ? 'the ' : '') + c;
const itemUrl = id => URLS.market + '#/market/view=search&itemID=' + id;
const stockUrl = (id, tab) => URLS.stocks + '&stockID=' + id + '&tab=' + tab;
const STATS = ['strength', 'defense', 'speed', 'dexterity'];
// One-way standard flight minutes and fare, from the Torn wiki. Airstrip about 70%, business about 30%.
const FLIGHTS = {
  Mexico: [24, 6500], 'Cayman Islands': [33, 10000], Canada: [39, 9000], Hawaii: [127, 11000], 'United Kingdom': [151, 18000], Argentina: [158, 21000],
  Switzerland: [166, 27000], Japan: [213, 32000], China: [229, 35000], UAE: [257, 32000], 'South Africa': [282, 40000],
};
const METHODS = { Standard: 1, Airstrip: 0.7, 'Private jet (WLT)': 0.5, 'Business class': 0.3 };
const DEFAULTS = {
  goal: 'balanced', drugs: true, points: true, race: true, stacking: false, cashLimit: 1e7, capacity: 0, method: 'Auto',
  split: { strength: 25, defense: 25, speed: 25, dexterity: 25 }, open: 'web',
};

const num = n => Math.round(n || 0).toLocaleString('en-US');
const money = n => {
  n = n || 0; const a = Math.abs(n), s = n < 0 ? '-$' : '$';
  const f = (d, u) => s + (a / d).toFixed(a / d < 10 ? 2 : a / d < 100 ? 1 : 0).replace(/\.0+$|(\.\d*[1-9])0+$/, '$1') + u;
  return a >= 1e12 ? f(1e12, 't') : a >= 1e9 ? f(1e9, 'b') : a >= 1e6 ? f(1e6, 'm') : a >= 1e4 ? f(1e3, 'k') : s + num(a);
};
const span = ms => {
  let m = Math.max(0, Math.ceil(ms / 60000));
  if (m < 60) return m + 'm';
  let h = Math.floor(m / 60); m %= 60;
  if (h < 24) return h + 'h' + (m ? ' ' + m + 'm' : '');
  const d = Math.floor(h / 24); h %= 24;
  return d + 'd' + (h ? ' ' + h + 'h' : '');
};
const plural = (n, one, many) => num(n) + ' ' + (n === 1 ? one : many || one + 's');
const nextReset = now => { const d = new Date(now); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); };

// Bars tick while the page is open, so work out the value now from the last reading.
function bar(b, t, now) {
  if (!b) return null;
  let cur = b.current;
  if (cur < b.maximum && b.interval > 0) {
    const gone = (now - t) / 1000 - (b.tick_time || 0);
    if (gone >= 0) cur = Math.min(b.maximum, cur + b.increment * (1 + Math.floor(gone / b.interval)));
  }
  return { cur, max: b.maximum, fullAt: cur >= b.maximum ? now : t + b.full_time * 1000, inc: b.increment, every: b.interval };
}

function place(u, now) {
  const st = (u.profile && u.profile.status) || {}, tr = u.travel || {};
  let state = st.state || 'Okay', until = st.until ? st.until * 1000 : null;
  if ((state === 'Hospital' || state === 'Jail') && until && until <= now) state = 'Okay';
  if (tr.arrival_at && tr.arrival_at * 1000 > now) { state = 'Traveling'; until = tr.arrival_at * 1000; }
  else if (state === 'Traveling') state = tr.destination && tr.destination !== 'Torn' ? 'Abroad' : 'Okay';
  if (state === 'Okay' || state === 'Abroad') until = null;
  return { state, until, country: tr.destination, text: st.description || '' };
}

function gymPlan(u, g, set) {
  if (!u.battlestats || !u.gym || !g.gyms) return null;
  const open = new Set((u.gym.unlocked_gyms || []).filter(x => x.available !== false).map(x => x.id));
  open.add(u.gym.id);
  const total = STATS.reduce((a, s) => a + u.battlestats[s].value, 0) || 1, wantAll = STATS.reduce((a, s) => a + (+set.split[s] || 0), 0) || 1;
  const rows = STATS.map(s => {
    const have = u.battlestats[s].value / total, want = (+set.split[s] || 0) / wantAll;
    let best = null;
    for (const y of g.gyms) if (open.has(y.id) && y.modifiers[s] > 0 && (!best || y.modifiers[s] > best.modifiers[s])) best = y;
    return { stat: s, value: u.battlestats[s].value, have, want, gap: want ? have / want : 9, best };
  });
  const pick = rows.filter(r => r.best && r.want > 0).sort((a, b) => a.gap - b.gap)[0] || null;
  const next = g.gyms.filter(y => !open.has(y.id) && y.class !== 'Specialist' && !/jail|crims/i.test(y.name)).sort((a, b) => a.id - b.id)[0] || null;
  return { rows, pick, next, total, active: u.gym };
}

// What the account already has. null means the API didn't say.
function owned(D) {
  const u = D.user, un = D.unlocks || {}, pr = u.property, mods = pr ? pr.modifications || [] : null, st = u.skills;
  const wlt = stockPlan(u, D.g || {}).some(s => s.acr === 'WLT' && s.done);
  return {
    ticker: (u.stocks && u.stocks.length > 0) || un.ticker ? true : null,
    vault: (u.money && u.money.vault > 0) || (mods && mods.some(m => /vault/i.test(m))) ? true : mods ? false : null,
    airstrip: !!(mods && mods.includes('Airstrip') && (pr.staff || []).some(s => s.type === 'Pilot' && s.amount > 0)), wlt,
    bazaar: u.bazaar ? !!u.bazaar.exists : null,
    // Search for Cash comes first; otherwise the strongest crime that isn't finished at 100.
    crime: st ? st.filter(s => CRIMES[s.slug] !== undefined && s.level > 1 && s.level < 100).sort((a, b) => b.level - a.level)[0] || null : null,
  };
}
const CRIMES = { search_for_cash: '#/searchforcash', pickpocketing: '#/pickpocketing', burglary: '#/burglary', bootlegging: '', graffiti: '', shoplifting: '', card_skimming: '', hustling: '', disposal: '', cracking: '', forgery: '', scamming: '', arson: '' };
// Fills in flight type and capacity from the account unless the player set them.
function fit(D, set) {
  const u = D.user, o = owned(D), pk = u.perks;
  const method = set.method !== 'Auto' ? set.method : o.wlt ? 'Private jet (WLT)' : o.airstrip ? 'Airstrip' : 'Standard';
  let capacity = +set.capacity;
  if (!capacity) {
    capacity = method === 'Standard' ? 10 : 15;
    for (const k of ['enhancer', 'job', 'faction', 'book']) for (const p of (pk && pk[k]) || []) if (/travel/i.test(p) && /item|capacity/i.test(p) && !/flower|plushie|time|cost/i.test(p)) capacity += parseInt((/\d+/.exec(p) || [0])[0], 10);
    capacity = Math.min(100, capacity);
  }
  return { ...set, method, capacity };
}
function meritPlan(u, g, set) {
  if (!u.merits || !g.merits) return null;
  const lv = Object.fromEntries((u.merits.upgrades || []).map(m => [m.id, m.level])), ed = eduPlan(u, g), learn = !ed || ed.open.length || ed.cur;
  const fight = ['Brawn', 'Protection', 'Sharpness', 'Evasion'], order = [...(learn ? ['Education Length'] : []), ...(set.goal === 'money' ? ['Bank Interest'] : set.goal === 'stats' ? fight : []), 'Nerve Bar', 'Crime Progression', 'Bank Interest', ...fight, 'Life Points'];
  const list = order.map(n => g.merits.find(m => m.name.toLowerCase() === n.toLowerCase())).filter(Boolean).map(m => ({ name: m.name, level: lv[m.id] || 0, cost: (lv[m.id] || 0) + 1 })).filter(m => m.level < 10);
  return { known: g.merits.length > 0, next: list[0] || null, can: list.find(m => m.cost <= u.merits.available) || null };
}

// Benefit value in dollars where it can be priced from the description, or null.
function benefitValue(desc, ctx) {
  let m = /\$\s?([\d,]+)/.exec(desc); if (m) return +m[1].replace(/,/g, '');
  m = /([\d,]+)\s+points?\b/i.exec(desc); if (m) return ctx.point ? +m[1].replace(/,/g, '') * ctx.point : null;
  m = /^\s*(\d+)\s*x\s+(.+?)\s*$/i.exec(desc); if (m) { const it = ctx.byName && ctx.byName[m[2].toLowerCase()]; return it ? m[1] * it.price : null; }
  return null;
}
function stockPlan(u, g) {
  if (!g.stocks) return [];
  const own = Object.fromEntries((u.stocks || []).map(s => [s.id, s]));
  return g.stocks.map(s => {
    const mine = own[s.id], inc = mine ? mine.bonus.increment : 0, b = s.bonus;
    const have = mine ? mine.shares : 0;
    // Each further block needs double the shares of the one before it.
    const needTotal = b.passive ? b.requirement : b.requirement * (2 ** (inc + 1) - 1);
    const step = b.passive ? b.requirement : b.requirement * 2 ** inc;
    const missing = Math.max(0, needTotal - have), val = b.passive ? null : benefitValue(b.description, g);
    const done = b.passive && have >= b.requirement;
    return { id: s.id, name: s.name, acr: s.acronym, desc: b.description, passive: b.passive, freq: b.frequency, inc, have, done, ready: !!(mine && mine.bonus.available),
      need: missing, cost: missing * s.market.price, block: step * s.market.price, val, roi: val && b.frequency ? val / b.frequency * 365 / (step * s.market.price) * 100 : null, worth: have * s.market.price, daysLeft: mine && !mine.bonus.available && inc ? mine.bonus.frequency - mine.bonus.progress : null };
  });
}
function travelPlan(g, set) {
  if (!g.items) return [];
  const f = METHODS[set.method] || 1, out = [];
  for (const [c, [mins, fare]] of Object.entries(FLIGHTS)) {
    const goods = g.items.filter(i => i.abroad && i.abroad[c] && /^(Flower|Plushie|Drug)$/.test(i.type)).map(i => ({ id: i.id, name: i.name, type: i.type, buy: i.abroad[c], sell: i.price, gain: i.price - i.abroad[c] })).filter(i => i.gain > 0).sort((a, b) => b.gain - a.gain);
    if (!goods.length) continue;
    const trip = mins * f * 2, cap = Math.max(1, +set.capacity || 10), profit = goods[0].gain * cap - (set.method === 'Standard' ? fare : 0);
    out.push({ country: c, trip, goods, cap, profit, hourly: profit / trip * 60, cash: goods[0].buy * cap });
  }
  return out.sort((a, b) => b.hourly - a.hourly);
}
function tripSteps(t) {
  const x = t.goods[0];
  return [[`Check that ${x.name} is in stock in ${the(t.country)}.`, URLS.travelStock, 'Overseas stock'], [`Bring about ${money(t.cash)} to buy ${t.cap}.`], [`Open the travel page, choose ${the(t.country)} and fly.`, URLS.travel, 'Travel'], [`When you land, buy ${t.cap} \u00d7 ${x.name}.${t.goods[1] ? ` If it is sold out, buy ${t.goods[1].name}.` : ''}`, URLS.home, 'Torn home'], ['Fly home and sell them.', itemUrl(x.id), x.name + ' prices']];
}
function stockSteps(s, ticker) {
  if (s.ready) return [[`Open ${s.acr} and collect: ${s.desc}.`, stockUrl(s.id, 'dividend'), s.acr]];
  return [...(!ticker ? [['Buy a Stock Ticker for 50 points, if you don\u2019t have one yet.', URLS.points, 'Points']] : []), [`Get ${money(s.cost)} ready.`], [`Open ${s.name} and buy ${num(s.need)} shares.`, stockUrl(s.id, 'owned'), s.acr], [s.passive ? 'Keep them. The benefit starts after 7 days.' : `Keep them, and collect every ${plural(s.freq, 'day')}.`]];
}
function museumPlan(g, inv) {
  if (!g.museum || !inv) return [];
  const names = Object.fromEntries((g.items || []).map(i => [i.id, i]));
  return g.museum.map(m => {
    const need = {}; m.items.forEach(i => need[i] = (need[i] || 0) + 1);
    const ids = Object.keys(need), sets = Math.min(...ids.map(i => Math.floor((inv[i] || 0) / need[i])));
    const miss = ids.filter(i => (inv[i] || 0) < need[i] * (sets + 1)).map(i => ({ id: i, name: names[i] ? names[i].name : 'Item ' + i, price: names[i] ? names[i].price : 0 }));
    return { name: m.name, points: m.points, size: ids.length, sets, owned: ids.length - miss.length, miss, relevant: ids.every(i => names[i] && /Flower|Plushie/.test(names[i].type)) };
  }).filter(m => m.relevant || m.sets > 0);
}
function eduPlan(u, g) {
  if (!u.education || !g.education) return null;
  const done = new Set(u.education.complete || []), all = [];
  for (const c of g.education) for (const x of c.courses) all.push({ ...x, group: c.name });
  const cur = u.education.current && all.find(x => x.id === u.education.current.id);
  const rank = x => /introduction to biochemistry/i.test(x.name) ? 0 : /intravenous/i.test(x.name) ? 1 : /sports science/i.test(x.group + x.name) ? 2 : /bachelor/i.test(x.name) ? 4 : 3;
  const open = all.filter(x => !done.has(x.id) && !(cur && cur.id === x.id) && ((x.prerequisites && x.prerequisites.courses) || []).every(p => done.has(p))).sort((a, b) => rank(a) - rank(b) || a.duration - b.duration);
  return { done: all.filter(x => done.has(x.id)).length, total: all.length, cur, until: u.education.current ? u.education.current.until * 1000 : null, open };
}

function advise(D, set, now) {
  set = fit(D, set); const own = owned(D);
  const u = D.user, g = D.g || {}, inv = D.inv, out = [], P = place(u, now);
  const lvl = u.profile ? u.profile.level : 0, early = lvl && lvl < 15;
  const B = u.bars || {}, E = bar(B.energy, D.t, now), N = bar(B.nerve, D.t, now), H = bar(B.happy, D.t, now), L = bar(B.life, D.t, now);
  const cd = k => u.cooldowns ? Math.max(0, D.t + u.cooldowns[k] * 1000 - now) : null;
  const reset = nextReset(now) - now, late = reset < 3 * 36e5, boost = (goal, n) => set.goal === goal ? n : 0;
  // Each step is [what to do, link, link label]. The first link is also the quick "Go" link.
  // where: 'torn' needs you free in the city; 'any' works wherever you are.
  const add = (id, score, title, why, steps, where = 'torn') => { const f = steps.find(s => s[1]); out.push({ id, score, title, why, steps, url: f[1], btn: f[2], where }); };
  const M = u.money, cash = M ? M.wallet : 0, pts = M ? M.points : 0;
  const count = re => inv && g.items ? g.items.reduce((a, i) => a + (re.test(i.name) ? inv[i.id] || 0 : 0), 0) : null;
  const item = re => (g.items || []).find(i => re.test(i.name));

  if (P.state === 'Hospital') add('hospital', 97, 'Get out of hospital', `You are out in ${P.until ? span(P.until - now) : 'a while'}${cd('medical') ? `. Your medical cooldown is ${span(cd('medical'))}` : ''}.`, [
    ['Open your medical items.', URLS.medical, 'Medical items'], ['Use one. Stronger items take more time off.'], ['Repeat until you are out, or wait if your medical cooldown is full.'], ...(u.faction ? [['None left? Look in your faction\u2019s armoury.', URLS.armouryMed, 'Medical armoury']] : [])], 'any');
  if (P.state === 'Jail') add('jail', 97, 'Get out of jail', `You are out in ${P.until ? span(P.until - now) : 'a while'}.`, [
    ['Open the jail and find your name.', URLS.jail, 'Jail'], ['Ask a friend or your faction to bust you or pay your bail.', URLS.messages, 'Messages'], ['Or wait. You are released when the timer ends.']], 'any');
  const inCayman = P.state === 'Abroad' && P.country === 'Cayman Islands', bankIt = M && cash > set.cashLimit;
  if (P.state === 'Abroad') {
    const c = P.country && travelPlan(g, set).find(x => x.country === P.country), n = c && c.goods.slice(0, 2).map(x => `${x.name} (${money(x.gain)} profit each)`).join(' or ');
    add('abroad', 96, `Stock up in ${the(P.country)}, then fly home`, n ? `Best margins here: ${n}.` : 'Fill your travel slots before you leave.', [
      ['Open Torn. It shows the country you are in.', URLS.home, 'Torn home'], [n ? `Buy ${n}, if in stock, until your slots are full.` : 'Buy items until your slots are full.'], ['Choose to travel back to Torn.', URLS.home, 'Torn home'], ['After you land, sell what you brought.', URLS.market, 'Item market']], 'any');
  }

  const gp = gymPlan(u, g, set);
  if (E && !set.stacking) {
    const r = E.cur / E.max, left = E.fullAt - now, boosted = H && H.cur > H.max && E.cur >= 25;
    let s = r >= 1 ? 94 : r >= 0.75 || left < 36e5 ? 78 : r >= 0.35 ? 46 : 0;
    const fight = early || set.goal === 'level', hits = Math.floor(E.cur / 25);
    if (s && fight && hits) add('energy-attack', s + 1, `Spend ${num(E.cur)} energy on attacks`, `${r >= 1 ? 'Your bar is full, so you are losing regeneration. ' : ''}You have enough for ${plural(hits, 'attack')}, at 25 energy each.`, [
      ['Open the levelling list and pick a high-level target with lower stats than yours.', URLS.targets, 'Target list'], ['Open their profile from the list and check that their status is Okay.'], ['Attack. If you win, choose to leave them, which gives the most experience.'], [`Repeat up to ${plural(hits, 'time')}.`], ['Losing fights? Train instead.', URLS.gym, 'Gym']]);
    if (boosted) s = 99;
    if (s && (!fight || boosted)) {
      const pk = gp && gp.pick, cost = pk ? pk.best.energy_cost : 0, reps = cost ? Math.floor(E.cur / cost) : 0, quarter = 9e5 - now % 9e5;
      const why = [boosted ? `Happy is above its maximum and drops back in ${span(quarter)}, so train now.` : r >= 1 ? 'Your bar is full, so you are losing regeneration.' : `Full in ${span(left)}.`];
      if (pk) why.push(`${cap(pk.stat)} is furthest behind your target split.`);
      add('energy-gym', s + boost('stats', 3), pk ? `Train ${pk.stat} at ${pk.best.name}` : `Spend ${num(E.cur)} energy in the gym`, why.join(' '), [
        ['Open the gym.', URLS.gym, 'Gym'], ...(pk && pk.best.id !== gp.active.id ? [[`Switch from ${gp.active.name} to ${pk.best.name}.`]] : []), [pk ? `Find ${pk.stat}${reps ? ` and enter ${num(reps)} ${reps === 1 ? 'train' : 'trains'}` : ''}.` : 'Pick a stat and enter how many trains you want.'], ['Train until your energy is gone.']]);
    }
  }
  if (N) {
    const r = N.cur / N.max, s = r >= 1 ? 92 : r >= 0.7 || N.fullAt - now < 36e5 ? 74 : r >= 0.4 ? 42 : 0;
    if (s) add('nerve', s, `Spend ${num(N.cur)} nerve on crimes`, `${r >= 1 ? 'Your bar is full, so you are losing regeneration.' : `Full in ${span(N.fullAt - now)}.`} Steady crimes raise your maximum nerve over time.`, [
      own.crime ? [`Open ${own.crime.name}. It is your strongest crime below 100, at skill ${num(Math.floor(own.crime.level))}.`, URLS.crimes + CRIMES[own.crime.slug], own.crime.name] : early || u.skills ? ['Open Search for Cash, a common first crime.', URLS.crimes + '#/searchforcash', 'Search for Cash'] : ['Open crimes and pick the one you are building up.', URLS.crimes, 'Crimes'],
      [own.crime && own.crime.slug === 'search_for_cash' || (!own.crime && (early || u.skills)) ? 'Pick the greenest area.' : 'Choose the safest option that still pays, because failing costs progress.'], ['Repeat until your nerve is nearly gone.']]);
  }
  if (u.refills && set.points) {
    const can = pts >= 30, need = can ? `Costs 30 of your ${num(pts)} points.` : `Costs 30 points and you have ${num(pts)}.`, when = `The daily refill resets in ${span(reset)}.`;
    const buy = can ? [] : [[`Buy at least ${num(30 - pts)} points.`, URLS.pmarket, 'Points market']];
    if (!u.refills.energy && E && !set.stacking) {
      if (E.cur <= E.max * 0.2) add('refill-e', can ? (late ? 90 : 72) : 34, 'Refill your energy', `${need} ${when}`, [...buy, ['Open the points page and choose the energy refill.', URLS.points, 'Points'], early ? ['Spend the new energy on attacks.', URLS.targets, 'Target list'] : ['Spend the new energy in the gym.', URLS.gym, 'Gym']]);
      else if (late && can) add('refill-e', 70, 'Empty your energy, then refill it', `A refill only tops you up to your maximum. ${when}`, [early ? ['Spend your energy on attacks first.', URLS.targets, 'Target list'] : ['Spend your energy in the gym first.', URLS.gym, 'Gym'], ['Open the points page and choose the energy refill.', URLS.points, 'Points'], ['Spend the new energy too.']]);
    }
    if (!u.refills.nerve && N && N.max >= 30 && N.cur <= N.max * 0.2 && can) add('refill-n', late ? 68 : 44, 'Refill your nerve', `${need} ${when}`, [['Open the points page and choose the nerve refill.', URLS.points, 'Points'], ['Spend the new nerve on crimes.', URLS.crimes, 'Crimes']]);
  }
  if (cd('drug') === 0 && set.drugs && !early && E && E.cur + 250 <= 1000) {
    const x = count(/^xanax$/i), xi = item(/^xanax$/i), mk = xi ? itemUrl(xi.id) : URLS.market;
    const src = u.faction ? ['Look for Xanax in your faction\u2019s armoury.', URLS.armouryDrugs, 'Drug armoury'] : null;
    add('drug', (x ? 71 : 52) + boost('stats', 6), 'Take a Xanax', `Your drug cooldown is clear. Xanax gives 250 energy and a 6 to 8 hour cooldown. It can overdose, which empties your bars.${x ? ` You have ${num(x)}.` : x === 0 ? ' You have none.' : ''}`, [
      ...(x ? [] : [...(src ? [src] : []), [src ? 'None there? Buy one.' : 'Buy one.', mk, 'Xanax on the market']]), ['Open your drugs and take one Xanax.', URLS.drugs, 'Your drugs'], ['Spend the energy in the gym.', URLS.gym, 'Gym']]);
  }
  if (cd('booster') === 0) {
    const c = count(/^can of /i), bx = count(/feathery hotel coupon/i);
    if (c || bx) add('booster', 40 + boost('stats', 6), 'Use an energy booster', `Your booster cooldown is clear and you have ${plural((c || 0) + (bx || 0), 'energy item')}.`, [c ? ['Open your energy drinks and use one.', URLS.cans, 'Energy drinks'] : ['Spend your energy first, because the coupon only refills your bar.', URLS.gym, 'Gym'], ...(c ? [] : [['Open your boosters and use the Feathery Hotel Coupon.', URLS.boosters, 'Boosters']]), ['Spend the energy in the gym.', URLS.gym, 'Gym']]);
  }
  const ed = eduPlan(u, g);
  if (u.education && (!u.education.current || u.education.current.until * 1000 <= now) && !(ed && !ed.open.length)) {
    const x = ed && ed.open[0];
    add('education', 91, x ? `Start ${x.name}` : 'Start a course', `No course is running, and courses give permanent bonuses.${x ? ` This one takes ${span(x.duration * 1000)}${x.prerequisites.cost ? ' and costs ' + money(x.prerequisites.cost) : ''}.` : ''}`, [
      ['Open education.', URLS.edu, 'Education'], [x ? `Open the ${x.group} category and pick ${x.name}.` : 'Pick a category, then a course that is unlocked.'], ['Start the course. It runs while you are away.']]);
  }
  const ticker = own.ticker ? [] : [['Buy a Stock Ticker for 50 points, if you don\u2019t have one yet.', URLS.points, 'Points']];
  if (bankIt) {
    const trip = FLIGHTS['Cayman Islands'][0] * 2 * (METHODS[set.method] || 1);
    if (inCayman) add('cash', 98, `Deposit ${money(cash)} in the Cayman bank`, 'Do this before you fly home. It earns 0.5% a month on the lowest balance you hold that month, so leave it in for whole months when you can.', [['Open Torn. It shows the Cayman Islands while you are there.', URLS.home, 'Torn home'], ['Open the bank there and deposit your cash.'], ['Then travel back to Torn.', URLS.home, 'Torn home']], 'any');
    else if (early) add('cash', 88, `Move ${money(cash)} off your hands`, 'Money in your wallet can be mugged. The Cayman bank needs travel, which opens at level 15.', [['Open the city bank.', URLS.bank, 'Bank'], ['Invest what you won\u2019t need until the term ends.'], ...ticker, ['Put the rest in stocks, which you can sell at any time in Torn.', URLS.stocks, 'Stocks']]);
    else add('cash', 88, `Bank ${money(cash)} in the Cayman Islands`, `Money in your wallet can be mugged. The Cayman bank pays 0.5% a month on the lowest balance you hold that month. The flight there and back takes about ${span(trip * 6e4)}.`, [
      ['Open the travel page and choose the Cayman Islands.', URLS.travel, 'Travel'], [`Fly there${set.method === 'Standard' ? '. A standard ticket costs $10,000' : ''}.`], ['When you land, open the bank there and deposit your cash.', URLS.home, 'Torn home'], ['Buy items to resell, then fly home.'], [`Can\u2019t fly now? Park the money in stocks. Selling costs a 0.1% fee and prices can fall.${own.ticker ? '' : ' You need a Stock Ticker (50 points).'}`, URLS.stocks, 'Stocks']]);
  }
  if (M && (!M.city_bank || !M.city_bank.amount || M.city_bank.until * 1000 <= now)) {
    const matured = M.city_bank && M.city_bank.amount && M.city_bank.until * 1000 <= now, liquid = cash + (M.vault || 0);
    if (matured) add('bank', 86, 'Collect your bank investment', `${money(M.city_bank.amount + (M.city_bank.profit || 0))} has matured.`, [['Open the bank and collect your money.', URLS.bank, 'Bank'], ['Choose a new term and invest again, so that it keeps earning.']]);
    else if (liquid >= 1e6) add('bank', 58 + boost('money', 14), 'Start a bank investment', `You have ${money(liquid)} in cash${M.vault ? ' and vault' : ''}, and nothing invested. Longer terms pay a better rate, but the money is locked in.`, [
      ...(M.vault > cash ? [['Take the money out of your vault.', URLS.vault, 'Vault']] : []), ['Open the bank.', URLS.bank, 'Bank'], ['Choose how long you can go without the money.'], ['Enter the amount and invest.']]);
  }
  const sp = stockPlan(u, g), ready = sp.filter(s => s.ready);
  if (ready.length) add('dividend', 84, `Collect ${plural(ready.length, 'stock benefit')}`, 'The next one doesn\u2019t start counting until you collect.', [...ready.map(s => [`Open ${s.name} (${s.acr}) and collect: ${s.desc}.`, stockUrl(s.id, 'dividend'), s.acr]), ['Got an item? Use it or sell it.', URLS.items, 'Your items']]);
  if ('faction' in u) {
    if (!u.faction) add('faction', 64, 'Join a faction', 'A faction gives you organized crimes, shared supplies and permanent bonuses.', [['Look for factions that are recruiting.', URLS.recruit, 'Recruitment forum'], ['Check that they take your level and are active every day.'], ['Open the faction\u2019s page and apply.'], ['Watch for their answer.', URLS.events, 'Events']], 'any');
    else if ('organizedCrime' in u) {
      const oc = u.organizedCrime;
      // Recruits can't join one yet.
      if (!oc && u.faction.position !== 'Recruit') add('oc', 82, 'Join an organized crime', 'You are not in one. They pay out while you do other things.', [['Open your faction\u2019s crimes and look at those recruiting.', URLS.oc, 'Faction crimes'], ['Pick the open role with the best success chance for you.'], ['Join it, and check whether the role needs an item.'], ['Need an item? Look in the armoury first.', URLS.armoury, 'Armoury']]);
      else if (oc && oc.slots) {
        const me = oc.slots.find(s => s.user && u.profile && s.user.id === u.profile.id), it = me && me.item_requirement;
        if (it && !it.is_available) { const nm = (g.items || []).find(i => i.id === it.id), n = nm ? nm.name : 'the item'; add('oc-item', 85, `Get ${n} for your organized crime`, `Your role as ${me.position} in ${oc.name} needs it${oc.ready_at && oc.ready_at * 1000 > now ? `, and the crime is ready in ${span(oc.ready_at * 1000 - now)}` : ''}.`, [['Look in your faction\u2019s armoury, or ask a leader for one.', URLS.armoury, 'Armoury'], [`Not there? Buy ${n}.`, nm ? itemUrl(nm.id) : URLS.market, nm ? nm.name : 'Item market'], ['Open the crime and check that your role shows the item.', URLS.oc, 'Faction crimes']]); }
      }
    }
  }
  if ('job' in u && !u.job) add('job', 80, 'Get a job', 'City jobs and companies pay daily and raise your work stats.', [['Open city jobs.', URLS.cityjobs, 'City jobs'], ['Pick one whose work stats you meet, and start.'], lvl && lvl < 3 ? ['Companies open to you at level 3.'] : ['Or look for a company with a high star rating.', URLS.joblist, 'Company list']]);
  if (u.missions) {
    const cs = (u.missions.givers || []).flatMap(x => (x.contracts || []).map(c => ({ ...c, by: x.name }))), acc = cs.filter(c => c.status === 'Accepted'), av = cs.filter(c => c.status === 'Available');
    if (acc.length) {
      const soon = acc.filter(c => c.expires_at).sort((a, b) => a.expires_at - b.expires_at)[0], left = soon ? soon.expires_at * 1000 - now : Infinity, one = soon || acc[0];
      add('missions', left < 864e5 ? 76 : 48, `Finish ${plural(acc.length, 'mission')}`, soon ? `"${soon.title}" expires in ${span(left)}.` : 'You have accepted contracts open.', [[`Open missions and choose "${one.title}"${one.by ? ` from ${one.by}` : ''}.`, URLS.missions, 'Missions'], ['Read the task and do it.'], ['Go back and complete the mission to get your reward.', URLS.missions, 'Missions']]);
    } else if (av.length) add('missions', 50, `Accept ${plural(av.length, 'new mission')}`, 'Missions pay cash and credits for exclusive rewards.', [['Open missions.', URLS.missions, 'Missions'], [`Read "${av[0].title}" and accept it if you can do it in time.`], ['Do the task, then go back to complete it.']]);
  }
  const mp = meritPlan(u, g, set), mt = mp && mp.can;
  if (u.merits && u.merits.available > 0 && (!mp || mt)) add('merits', 66, mt ? `Upgrade ${mt.name}` : `Spend ${plural(u.merits.available, 'merit')}`, `You have ${plural(u.merits.available, 'unspent merit')}.${mt ? ` ${mt.name} is at ${mt.level} of 10, and the next level costs ${mt.cost}.` : ''}`, [['Open awards and go to the merits section.', URLS.awards, 'Awards'], [mt ? `Upgrade ${mt.name} to level ${mt.level + 1}.` : 'Pick an upgrade. Each level costs one more merit than the last.']], 'any');
  const ms = museumPlan(g, inv).filter(m => m.sets > 0);
  if (ms.length) { const p = ms.reduce((a, m) => a + m.sets * m.points, 0); add('museum', 47 + boost('money', 14), `Trade ${plural(ms.reduce((a, m) => a + m.sets, 0), 'museum set')}`, `Worth ${num(p)} points${g.point ? ', about ' + money(p * g.point) : ''}.`, [['Open the museum.', URLS.museum, 'Museum'], [`Trade in: ${ms.map(m => `${m.name} \u00d7 ${m.sets}`).join(', ')}.`], ['Keep the points for refills, or sell them.', URLS.pmarket, 'Points market']]); }
  if (lvl >= 15 && P.state === 'Okay') {
    const t = travelPlan(g, set)[0], busy = (E && E.cur / E.max > 0.35) || (N && N.cur / N.max > 0.4);
    add('travel', (busy ? 30 : 45) + boost('money', 22), t ? `Fly to ${the(t.country)}` : 'Take a trip', t ? `Up to about ${money(t.profit)} with ${t.cap} \u00d7 ${t.goods[0].name}, ${span(t.trip * 6e4)} there and back.` : 'Flowers and plushies sell for more at home.', [
      ...(busy ? [['Use your energy first.', early ? URLS.targets : URLS.gym, early ? 'Target list' : 'Gym'], ['Use your nerve too.', URLS.crimes, 'Crimes']] : []), ...(t ? tripSteps(t) : [['Check what is in stock abroad.', URLS.travelStock, 'Overseas stock'], ['Open the travel page and fly.', URLS.travel, 'Travel'], ['Fill your slots, fly home and sell.', URLS.market, 'Item market']])]);
  }
  if (B.chain && B.chain.current >= 10 && B.chain.timeout > 0 && D.t + B.chain.timeout * 1000 > now) add('chain', 73, `Your faction is on a ${num(B.chain.current)} chain`, `It breaks in ${span(D.t + B.chain.timeout * 1000 - now)} without a hit.`, [['Open the chain and check whether leaders want hits now.', URLS.chain, 'Chain'], ['Find a target you can beat.', URLS.ffs, 'FFScouter'], ['Attack. Each hit costs 25 energy.']]);
  if (L && L.cur < L.max * 0.5 && P.state === 'Okay') add('life', 41, 'Heal up', `You are at ${num(L.cur)} of ${num(L.max)} life, which makes you an easy target.`, [['Open your medical items.', URLS.medical, 'Medical items'], ['Use one, and repeat until your life is close to full.']]);
  if (set.race && u.icons && !u.icons.some(i => i.id === 17)) add('race', 26, 'Join a race', 'Racing runs in the background and builds your racing skill.', [['Open the raceway.', URLS.racing, 'Raceway'], ['Join the official race and pick the car that suits the track.'], ['Carry on playing. The race runs by itself.']]);
  if (u.notifications) {
    const n = u.notifications;
    if (n.messages) add('messages', 33, `Read ${plural(n.messages, 'message')}`, 'Unread mail is waiting.', [['Open your messages.', URLS.messages, 'Messages'], ['Read and answer. Never send anyone your password or API key.']], 'any');
    if (n.events >= 5) add('events', 20, `Check ${plural(n.events, 'event')}`, 'New events since you last looked.', [['Open your events.', URLS.events, 'Events'], ['Look for attacks, payouts and faction news.']], 'any');
  }
  out.sort((a, b) => b.score - a.score);
  const free = P.state === 'Okay';
  return { place: P, now: out.filter(a => free || a.where === 'any'), later: free ? [] : out.filter(a => a.where === 'torn'), bars: { energy: E, nerve: N, happy: H, life: L }, cd: { drug: cd('drug'), booster: cd('booster'), medical: cd('medical') }, reset };
}
function cap(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }

function upcoming(D, set, now) {
  const u = D.user, r = advise(D, set, now), P = r.place, out = [];
  const add = (at, what, url) => { if (at && at > now) out.push({ at, what, url }); };
  if (P.until) add(P.until, P.state === 'Traveling' ? `Land in ${the(P.country)}` : P.state === 'Jail' ? 'Out of jail' : 'Out of hospital', URLS.home);
  if (r.bars.energy) add(r.bars.energy.fullAt, 'Energy full', URLS.gym);
  if (r.bars.nerve) add(r.bars.nerve.fullAt, 'Nerve full', URLS.crimes);
  for (const [k, n, l] of [['drug', 'Drug cooldown ends', URLS.drugs], ['booster', 'Booster cooldown ends', URLS.boosters], ['medical', 'Medical cooldown ends', URLS.medical]]) if (r.cd[k]) add(now + r.cd[k], n, l);
  if (u.education && u.education.current) add(u.education.current.until * 1000, 'Course finishes', URLS.edu);
  if (u.money && u.money.city_bank) add(u.money.city_bank.until * 1000, 'Bank investment matures', URLS.bank);
  if (u.organizedCrime && u.organizedCrime.ready_at) add(u.organizedCrime.ready_at * 1000, `${u.organizedCrime.name} is ready`, URLS.oc);
  if (u.virus) add(u.virus.until * 1000, 'Virus is coded', URLS.pc);
  add(nextReset(now), 'New Torn day: refills reset', URLS.points);
  return out.sort((a, b) => a.at - b.at);
}
function milestones(D, set) {
  set = fit(D, set);
  const u = D.user, g = D.g || {}, out = [], lvl = u.profile ? u.profile.level : 0, tot = u.battlestats ? STATS.reduce((a, s) => a + u.battlestats[s].value, 0) : 0;
  const gp = gymPlan(u, g, set), ed = eduPlan(u, g), add = (done, t, d, steps) => out.push({ done: !!done, t, d, steps });
  const pick = gp && gp.pick, train = [['Open the gym.', URLS.gym, 'Gym'], ...(pick ? [[`Use ${pick.best.name} and train ${pick.stat}.`]] : [['Train your lowest stat.']]), ['Come back each time your energy fills.']];
  if (u.education) add(u.education.current || u.education.complete.length, 'Keep a course running', 'Biochemistry and Intravenous Therapy are a common start, then Sports Science for gym gains.', [['Open education.', URLS.edu, 'Education'], [ed && ed.open[0] ? `Start ${ed.open[0].name}.` : 'Start any unlocked course.']]);
  if ('job' in u) add(u.job, 'Hold a job', 'Work stats open better companies later.', [['Open city jobs.', URLS.cityjobs, 'City jobs'], ['Start one whose work stats you meet.']]);
  if (u.battlestats) add(tot >= 1000, 'Reach 1,000 total battle stats', 'About 250 in each, enough to start winning fights.', train);
  if ('faction' in u) add(u.faction, 'Join an active faction', 'Look for organized crimes, supplies and help with levelling.', [['Browse recruiting factions.', URLS.recruit, 'Recruitment forum'], ['Open one that takes your level, and apply.']]);
  add(lvl >= 15, 'Reach level 15', 'Opens travel, a steady source of money. Many guides avoid drugs until then.', [['Pick a high-level target with low stats.', URLS.targets, 'Target list'], ['Attack, and leave them if you win.'], ['Repeat with all of your energy each day.']]);
  if (u.money) add(u.money.city_bank && u.money.city_bank.amount, 'Put money in the bank', 'Fixed return with no risk of being mugged.', [['Open the bank.', URLS.bank, 'Bank'], ['Choose a term, enter an amount and invest.']]);
  if (u.stocks) { const b = stockPlan(u, g).filter(s => !s.done).sort((a, c) => a.cost - c.cost)[0]; add(u.stocks.some(s => s.bonus.increment > 0), 'Own your first benefit block', 'Pays out on a schedule for as long as you hold it.', b ? [[`The cheapest block right now is ${b.name}: ${b.desc}.`], ...stockSteps(b, owned(D).ticker)] : [['Open stocks.', URLS.stocks, 'Stocks'], ['Buy enough shares of one stock to reach its benefit.']]); }
  if (u.battlestats) add(tot >= 1e5, 'Reach 100,000 total battle stats', 'Better gyms matter most here.', train);
  if (gp && gp.next) add(false, `Unlock ${gp.next.name}`, 'Gyms unlock as you train.', [['Open the gym and keep training until it unlocks.', URLS.gym, 'Gym'], [`Buy the membership for ${money(gp.next.cost)}.`, URLS.gym, 'Gym'], ['Switch to it.']]);
  if (u.profile && u.profile.property) add(/private island/i.test(u.profile.property.name), 'Live on a Private Island', 'More happy means better gym gains. Renting is cheaper to start.', [['Compare islands to rent.', URLS.rentals, 'Rental market'], ['Look for high happy, and check the daily cost and length.'], ['Rent it, then move in.', URLS.properties, 'Your properties']]);
  if (u.battlestats) add(tot >= 1e7, 'Reach 10 million total battle stats', 'Specialist gyms and happy jumps come into play.', train);
  return out;
}
if (typeof module !== 'undefined') module.exports = { owned, fit, meritPlan, tripSteps, stockSteps, URLS, advise, upcoming, milestones, bar, stockPlan, travelPlan, museumPlan, eduPlan, gymPlan, benefitValue, DEFAULTS, money, span, nextReset };
