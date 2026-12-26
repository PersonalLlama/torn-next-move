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
const STATS = ['strength', 'defense', 'speed', 'dexterity'];
// One-way standard flight minutes and fare, from the Torn wiki. Airstrip about 70%, business about 30%.
const FLIGHTS = {
  Mexico: [24, 6500], 'Cayman Islands': [33, 10000], Canada: [39, 9000], Hawaii: [127, 11000], 'United Kingdom': [151, 18000], Argentina: [158, 21000],
  Switzerland: [166, 27000], Japan: [213, 32000], China: [229, 35000], UAE: [257, 32000], 'South Africa': [282, 40000],
};
const METHODS = { Standard: 1, Airstrip: 0.7, 'Private jet (WLT)': 0.5, 'Business class': 0.3 };
const DEFAULTS = {
  goal: 'balanced', drugs: true, points: true, race: true, stacking: false, cashLimit: 1e7, capacity: 10, method: 'Standard',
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
      cost: missing * s.market.price, block: step * s.market.price, val, roi: val && b.frequency ? val / b.frequency * 365 / (step * s.market.price) * 100 : null, worth: have * s.market.price, daysLeft: mine && !mine.bonus.available && inc ? mine.bonus.frequency - mine.bonus.progress : null };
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
  const u = D.user, g = D.g || {}, inv = D.inv, out = [], P = place(u, now);
  const lvl = u.profile ? u.profile.level : 0, early = lvl && lvl < 15;
  const B = u.bars || {}, E = bar(B.energy, D.t, now), N = bar(B.nerve, D.t, now), H = bar(B.happy, D.t, now), L = bar(B.life, D.t, now);
  const cd = k => u.cooldowns ? Math.max(0, D.t + u.cooldowns[k] * 1000 - now) : null;
  const reset = nextReset(now) - now, late = reset < 3 * 36e5, boost = (goal, n) => set.goal === goal ? n : 0;
  // where: 'torn' needs you free in the city; 'any' works wherever you are.
  const add = (id, score, title, why, btn, url, where = 'torn', alt) => out.push({ id, score, title, why, btn, url, where, alt });
  const M = u.money, cash = M ? M.wallet : 0, pts = M ? M.points : 0;
  const count = re => inv && g.items ? g.items.reduce((a, i) => a + (re.test(i.name) ? inv[i.id] || 0 : 0), 0) : null;

  if (P.state === 'Hospital') add('hospital', 97, 'Get out of hospital', `You are out in ${P.until ? span(P.until - now) : 'a while'}. A medical item cuts the time${cd('medical') ? `, and your medical cooldown is ${span(cd('medical'))}` : ''}.`, 'Open medical items', URLS.medical, 'any');
  if (P.state === 'Jail') add('jail', 97, 'You are in jail', `You are out in ${P.until ? span(P.until - now) : 'a while'}. You can wait, pay bail, or ask to be busted.`, 'Open the jail', URLS.jail, 'any');
  if (P.state === 'Abroad') {
    const c = travelPlan(g, set).find(x => x.country === P.country), n = c && c.goods.slice(0, 2).map(x => `${x.name} (${money(x.gain)} each)`).join(' or ');
    add('abroad', 96, `Stock up in ${P.country}, then fly home`, n ? `Best margins here are ${n}, if they are in stock.` : 'Fill your travel slots before you leave.', 'Open Torn', URLS.home, 'any');
  }

  const gp = gymPlan(u, g, set);
  if (E && !set.stacking) {
    const r = E.cur / E.max, left = E.fullAt - now, boosted = H && H.cur > H.max && E.cur >= 25;
    let s = r >= 1 ? 94 : r >= 0.75 || left < 36e5 ? 78 : r >= 0.35 ? 46 : 0;
    const fight = early || set.goal === 'level';
    if (s && fight) add('energy-attack', s + 1, `Spend ${num(E.cur)} energy on attacks`, `${r >= 1 ? 'Your bar is full, so you are losing regeneration. ' : ''}Each attack costs 25. Pick high-level targets with lower stats than yours, and leave them for the most experience.`, 'Find targets', URLS.targets, 'torn', gp && gp.pick ? ['Train instead', URLS.gym] : null);
    if (boosted) s = 99;
    if (s && (!fight || boosted)) {
      const pk = gp && gp.pick, cost = pk ? pk.best.energy_cost : 0, reps = cost ? Math.floor(E.cur / cost) : 0;
      const quarter = 9e5 - now % 9e5;
      const why = [boosted ? `Happy is above its maximum and drops back in ${span(quarter)}, so train now.` : r >= 1 ? 'Your bar is full, so you are losing regeneration.' : `Full in ${span(left)}.`];
      if (pk) { why.push(`${cap(pk.stat)} is furthest behind your target split.`); if (pk.best.id !== gp.active.id) why.push(`Switch from ${gp.active.name} first.`); if (reps) why.push(`Enough for ${plural(reps, 'train')}.`); }
      add('energy-gym', s + boost('stats', 3), pk ? `Train ${pk.stat} at ${pk.best.name}` : `Spend ${num(E.cur)} energy in the gym`, why.join(' '), 'Open the gym', URLS.gym);
    }
  }
  if (N) {
    const r = N.cur / N.max, s = r >= 1 ? 92 : r >= 0.7 || N.fullAt - now < 36e5 ? 74 : r >= 0.4 ? 42 : 0;
    if (s) add('nerve', s, `Spend ${num(N.cur)} nerve on crimes`, r >= 1 ? 'Your bar is full, so you are losing regeneration. Steady crimes also raise your maximum nerve.' : `Full in ${span(N.fullAt - now)}. Steady crimes raise your maximum nerve over time.`, 'Open crimes', URLS.crimes);
  }
  if (u.refills && set.points) {
    const can = pts >= 30, need = can ? `Costs 30 of your ${num(pts)} points.` : `Costs 30 points and you have ${num(pts)}.`, when = `The daily refill resets in ${span(reset)}.`;
    if (!u.refills.energy && E && !set.stacking) {
      if (E.cur <= E.max * 0.2) add('refill-e', can ? (late ? 90 : 72) : 34, 'Refill your energy', `${need} ${when}`, can ? 'Open points' : 'Buy points', can ? URLS.points : URLS.pmarket);
      else if (late && can) add('refill-e', 70, 'Empty your energy, then refill it', `A refill only tops you up to your maximum. ${when}`, 'Open points', URLS.points);
    }
    if (!u.refills.nerve && N && N.max >= 30 && N.cur <= N.max * 0.2 && can) add('refill-n', late ? 68 : 44, 'Refill your nerve', `${need} ${when}`, 'Open points', URLS.points);
  }
  if (cd('drug') === 0 && set.drugs && !early && E && E.cur + 250 <= 1000) {
    const x = count(/^xanax$/i);
    add('drug', (x ? 71 : 52) + boost('stats', 6), 'Your drug cooldown is clear', `Xanax gives 250 energy and a 6 to 8 hour cooldown. It can overdose, which empties your bars.${x ? ` You have ${num(x)}.` : x === 0 ? ' You have none, so check your faction armoury or the market.' : ''}`, x === 0 ? 'Open the market' : 'Open your drugs', x === 0 ? URLS.market : URLS.drugs, 'torn', u.faction ? ['Faction armoury', URLS.armoury] : null);
  }
  if (cd('booster') === 0) {
    const c = count(/^can of /i), bx = count(/feathery hotel coupon/i);
    if (c || bx) add('booster', 40 + boost('stats', 6), 'Use an energy booster', `Your booster cooldown is clear and you have ${plural((c || 0) + (bx || 0), 'energy item')}.`, 'Open boosters', URLS.boosters);
  }
  const ed = eduPlan(u, g);
  if (u.education && (!u.education.current || u.education.current.until * 1000 <= now) && !(ed && !ed.open.length)) {
    const x = ed && ed.open[0];
    add('education', 91, 'Start a course', x ? `Nothing is running. ${x.name} is a good next one: ${span(x.duration * 1000)}${x.prerequisites.cost ? ', ' + money(x.prerequisites.cost) : ''}.` : 'Nothing is running, and courses give permanent bonuses.', 'Open education', URLS.edu);
  }
  if (M && cash > set.cashLimit) {
    const there = P.state === 'Abroad' && P.country === 'Cayman Islands', trip = FLIGHTS['Cayman Islands'][0] * 2 * (METHODS[set.method] || 1);
    if (there) add('cash', 98, `Deposit ${money(cash)} in the Cayman bank`, 'You are already here, so bank it before you fly home.', 'Open Torn', URLS.home, 'any');
    else if (early) add('cash', 88, `Move ${money(cash)} off your hands`, 'Money in your wallet can be mugged. The Cayman bank needs travel, which opens at level 15, so use the city bank or stocks for now.', 'Open the bank', URLS.bank, 'torn', ['Open stocks', URLS.stocks]);
    else add('cash', 88, `Bank ${money(cash)} in the Cayman Islands`, `Money in your wallet can be mugged. The flight there and back takes about ${span(trip * 6e4)}.`, 'Open travel', URLS.travel, 'torn', ['Open stocks', URLS.stocks]);
  }
  if (M && (!M.city_bank || !M.city_bank.amount || M.city_bank.until * 1000 <= now)) {
    const matured = M.city_bank && M.city_bank.amount && M.city_bank.until * 1000 <= now, liquid = cash + (M.vault || 0);
    if (matured) add('bank', 86, 'Collect your bank investment', `${money(M.city_bank.amount + (M.city_bank.profit || 0))} has matured. Collect it and invest again.`, 'Open the bank', URLS.bank);
    else if (liquid >= 1e6) add('bank', 58 + boost('money', 14), 'Start a bank investment', `You have ${money(liquid)} in cash and vault, and nothing invested. Longer terms pay a better rate, but the money is locked in.`, 'Open the bank', URLS.bank);
  }
  const sp = stockPlan(u, g), ready = sp.filter(s => s.ready);
  if (ready.length) add('dividend', 84, `Collect ${plural(ready.length, 'stock benefit')}`, `${ready.map(s => s.acr).join(', ')} ${ready.length === 1 ? 'is' : 'are'} ready. The next one doesn\u2019t start counting until you collect.`, 'Open stocks', URLS.stocks, 'any');
  if ('faction' in u) {
    if (!u.faction) add('faction', 64, 'Join a faction', 'A faction gives you organized crimes, shared supplies and permanent bonuses.', 'Browse factions', URLS.factions, 'any');
    else if ('organizedCrime' in u) {
      const oc = u.organizedCrime;
      if (!oc) add('oc', 82, 'Join an organized crime', 'You are not in one. They pay out while you do other things.', 'Open faction crimes', URLS.oc);
      else if (oc.slots) {
        const me = oc.slots.find(s => s.user && u.profile && s.user.id === u.profile.id), it = me && me.item_requirement;
        if (it && !it.is_available) { const nm = (g.items || []).find(i => i.id === it.id); add('oc-item', 85, `Get ${nm ? nm.name : 'the item'} for your organized crime`, `Your role as ${me.position} in ${oc.name} needs it${oc.ready_at ? `, and the crime is ready in ${span(oc.ready_at * 1000 - now)}` : ''}.`, 'Open the market', nm ? URLS.market + '#/market/view=search&itemID=' + nm.id : URLS.market, 'torn', ['Faction armoury', URLS.armoury]); }
      }
    }
  }
  if ('job' in u && !u.job) add('job', 80, 'Get a job', 'City jobs and companies pay daily and raise your work stats.', 'Open city jobs', URLS.cityjobs, 'torn', ['Company list', URLS.joblist]);
  if (u.missions) {
    const cs = (u.missions.givers || []).flatMap(x => x.contracts || []), acc = cs.filter(c => c.status === 'Accepted'), av = cs.filter(c => c.status === 'Available');
    if (acc.length) {
      const soon = acc.filter(c => c.expires_at).sort((a, b) => a.expires_at - b.expires_at)[0], left = soon ? soon.expires_at * 1000 - now : Infinity;
      add('missions', left < 864e5 ? 76 : 48, `Finish ${plural(acc.length, 'mission')}`, soon ? `"${soon.title}" expires in ${span(left)}.` : 'You have accepted contracts open.', 'Open missions', URLS.missions);
    } else if (av.length) add('missions', 50, `Accept ${plural(av.length, 'new mission')}`, 'Missions pay cash and credits for exclusive rewards.', 'Open missions', URLS.missions);
  }
  if (u.merits && u.merits.available > 0) add('merits', 66, `Spend ${plural(u.merits.available, 'merit')}`, 'Unspent merits do nothing. Education length is a strong first pick, because it saves time on every course.', 'Open merits', URLS.awards, 'any');
  const ms = museumPlan(g, inv).filter(m => m.sets > 0);
  if (ms.length) { const p = ms.reduce((a, m) => a + m.sets * m.points, 0); add('museum', 47 + boost('money', 14), `Trade ${plural(ms.reduce((a, m) => a + m.sets, 0), 'museum set')}`, `Worth ${num(p)} points${g.point ? ', about ' + money(p * g.point) : ''}.`, 'Open the museum', URLS.museum); }
  if (lvl >= 15 && P.state === 'Okay') {
    const t = travelPlan(g, set)[0], busy = (E && E.cur / E.max > 0.35) || (N && N.cur / N.max > 0.4);
    add('travel', (busy ? 30 : 45) + boost('money', 22), t ? `Fly to ${t.country}` : 'Take a trip', t ? `Up to about ${money(t.profit)} with ${t.cap} \u00d7 ${t.goods[0].name}, ${span(t.trip * 6e4)} there and back.${busy ? ' Use your energy and nerve first.' : ''} Check stock before you leave.` : 'Flowers and plushies sell for more at home.', 'Open travel', URLS.travel, 'torn', ['Check stock', URLS.travelStock]);
  }
  if (B.chain && B.chain.current >= 10 && B.chain.timeout > 0 && D.t + B.chain.timeout * 1000 > now) add('chain', 73, `Your faction is on a ${num(B.chain.current)} chain`, `It breaks in ${span(D.t + B.chain.timeout * 1000 - now)} without a hit.`, 'Open the chain', URLS.chain);
  if (L && L.cur < L.max * 0.5 && P.state === 'Okay') add('life', 41, 'Heal up', `You are at ${num(L.cur)} of ${num(L.max)} life, which makes you an easy target.`, 'Open medical items', URLS.medical);
  if (set.race && u.icons && !u.icons.some(i => i.id === 17)) add('race', 26, 'Join a race', 'Racing runs in the background and builds your racing skill.', 'Open the raceway', URLS.racing);
  if (u.notifications) {
    const n = u.notifications;
    if (n.messages) add('messages', 33, `Read ${plural(n.messages, 'message')}`, 'Unread mail is waiting.', 'Open messages', URLS.messages, 'any');
    if (n.events >= 5) add('events', 20, `Check ${plural(n.events, 'event')}`, 'New events since you last looked.', 'Open events', URLS.events, 'any');
  }
  out.sort((a, b) => b.score - a.score);
  const free = P.state === 'Okay';
  return { place: P, now: out.filter(a => free || a.where === 'any'), later: free ? [] : out.filter(a => a.where === 'torn'), bars: { energy: E, nerve: N, happy: H, life: L }, cd: { drug: cd('drug'), booster: cd('booster'), medical: cd('medical') }, reset };
}
function cap(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }

function upcoming(D, set, now) {
  const u = D.user, r = advise(D, set, now), P = r.place, out = [];
  const add = (at, what, url) => { if (at && at > now) out.push({ at, what, url }); };
  if (P.until) add(P.until, P.state === 'Traveling' ? `Land in ${P.country}` : P.state === 'Jail' ? 'Out of jail' : 'Out of hospital', URLS.home);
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
  const u = D.user, g = D.g || {}, out = [], lvl = u.profile ? u.profile.level : 0, tot = u.battlestats ? STATS.reduce((a, s) => a + u.battlestats[s].value, 0) : 0;
  const gp = gymPlan(u, g, set), add = (done, t, d, url) => out.push({ done: !!done, t, d, url });
  if (u.education) add(u.education.current || u.education.complete.length, 'Keep a course running', 'Biochemistry and Intravenous Therapy are a common start, then Sports Science for gym gains.', URLS.edu);
  if ('job' in u) add(u.job, 'Hold a job', 'Work stats open better companies later.', URLS.cityjobs);
  if (u.battlestats) add(tot >= 1000, 'Reach 1,000 total battle stats', 'About 250 in each, enough to start winning fights.', URLS.gym);
  if ('faction' in u) add(u.faction, 'Join an active faction', 'Look for organized crimes, supplies and help with levelling.', URLS.factions);
  add(lvl >= 15, 'Reach level 15', 'Opens travel, a steady source of money. Many guides avoid drugs until then.', URLS.targets);
  if (u.money) add(u.money.city_bank && u.money.city_bank.amount, 'Put money in the bank', 'Fixed return with no risk of being mugged.', URLS.bank);
  if (u.stocks) add(u.stocks.some(s => s.bonus.increment > 0), 'Own your first benefit block', 'Pays out on a schedule for as long as you hold it.', URLS.stocks);
  if (u.battlestats) add(tot >= 1e5, 'Reach 100,000 total battle stats', 'Better gyms matter most here. Train before you unlock anything else.', URLS.gym);
  if (gp && gp.next) add(false, `Unlock ${gp.next.name}`, `Membership costs ${money(gp.next.cost)}. Gyms unlock as you train.`, URLS.gym);
  if (u.profile && u.profile.property) add(/private island/i.test(u.profile.property.name), 'Live on a Private Island', 'More happy means better gym gains. Renting is cheaper to start.', URLS.estate);
  if (u.battlestats) add(tot >= 1e7, 'Reach 10 million total battle stats', 'Specialist gyms and happy jumps come into play.', URLS.gym);
  return out;
}
if (typeof module !== 'undefined') module.exports = { advise, upcoming, milestones, bar, stockPlan, travelPlan, museumPlan, eduPlan, gymPlan, benefitValue, DEFAULTS, money, span, nextReset };
