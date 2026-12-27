// Sample account in the same shape the API returns. Used by the demo and by the tests.
function demoData(now) {
  const s = Math.floor(now / 1000), H = 3600, D = 86400;
  const bs = v => ({ value: v, modifier: 0, modifiers: [] });
  const gym = (id, name, cls, energy_cost, cost, a, b, c, d) => ({ id, name, class: cls, energy_cost, cost, modifiers: { strength: a, speed: b, defense: c, dexterity: d }, note: null });
  const it = (id, name, type, price, abroad) => ({ id, name, type, price, abroad });
  const st = (id, name, acronym, price, requirement, frequency, description, passive) => ({ id, name, acronym, market: { price }, bonus: { passive: !!passive, frequency, requirement, description } });
  const crs = (id, name, days, courses, effect, cost) => ({ id, name, code: '', duration: days * D, prerequisites: { cost: cost || 0, courses }, rewards: { effect } });
  const items = [
    it(206, 'Xanax', 'Drug', 834000, { 'South Africa': 765000, Japan: 760000 }), it(261, 'Wolverine Plushie', 'Plushie', 9800, { Canada: 30 }), it(258, 'Jaguar Plushie', 'Plushie', 12500, { Mexico: 10000 }), it(618, 'Stingray Plushie', 'Plushie', 8900, { 'Cayman Islands': 400 }),
    it(266, 'Nessie Plushie', 'Plushie', 51000, { 'United Kingdom': 200 }), it(268, 'Red Fox Plushie', 'Plushie', 50000, { 'United Kingdom': 1000 }), it(269, 'Monkey Plushie', 'Plushie', 49000, { Argentina: 400 }), it(273, 'Chamois Plushie', 'Plushie', 49500, { Switzerland: 400 }),
    it(274, 'Panda Plushie', 'Plushie', 72000, { China: 400 }), it(281, 'Lion Plushie', 'Plushie', 74000, { 'South Africa': 400 }), it(384, 'Camel Plushie', 'Plushie', 79000, { UAE: 14000 }), it(215, 'Kitten Plushie', 'Plushie', 700), it(187, 'Teddy Bear Plushie', 'Plushie', 650), it(186, 'Sheep Plushie', 'Plushie', 600),
    it(260, 'Dahlia', 'Flower', 5200, { Mexico: 300 }), it(263, 'Crocus', 'Flower', 7100, { Canada: 600 }), it(264, 'Orchid', 'Flower', 22000, { Hawaii: 700 }), it(267, 'Heather', 'Flower', 49000, { 'United Kingdom': 5000 }), it(271, 'Ceibo Flower', 'Flower', 48000, { Argentina: 500 }),
    it(272, 'Edelweiss', 'Flower', 47000, { Switzerland: 900 }), it(277, 'Cherry Blossom', 'Flower', 61000, { Japan: 500 }), it(276, 'Peony', 'Flower', 71000, { China: 5000 }), it(282, 'African Violet', 'Flower', 70000, { 'South Africa': 2000 }), it(385, 'Tribulus Omanense', 'Flower', 78000, { UAE: 6000 }), it(617, 'Banana Orchid', 'Flower', 8000, { 'Cayman Islands': 4000 }),
    it(1361, 'PCP Kit', 'Other', 120000), it(367, 'Feathery Hotel Coupon', 'Booster', 13790000), it(987, 'Can of Crocozade', 'Energy Drink', 1100000),
  ];
  const g = {
    items, homes: [{ id: 9, name: 'Villa', modifications: ['Hot Tub', 'Sauna', 'Small Pool', 'Medium Pool', 'Small Vault', 'Medium Vault'], staff: ['Maid', 'Guard'] }], point: 32500, bank: [{ days: 7, rate: 20 }, { days: 14, rate: 22 }, { days: 30, rate: 25 }, { days: 60, rate: 28 }, { days: 90, rate: 32 }],
    gyms: [gym(8, 'Global Gym', 'Lightweight', 5, 10000, 2.8, 2.8, 2.8, 2.8), gym(9, 'Knuckle Heads', 'Middleweight', 10, 50000, 4.8, 4.4, 4, 4.2), gym(10, 'Pioneer Fitness', 'Middleweight', 10, 100000, 4.4, 4.6, 4.8, 4.4), gym(11, 'Anabolic Anomalies', 'Middleweight', 10, 250000, 5, 4.6, 5.2, 4.6), gym(12, 'Core', 'Middleweight', 10, 500000, 5, 5.2, 5, 5)],
    museum: [{ name: 'Plushie Set', points: 10, items: [186, 187, 215, 258, 261, 266, 268, 269, 273, 274, 281, 384, 618] }, { name: 'Flower Set', points: 10, items: [260, 263, 264, 267, 271, 272, 276, 277, 282, 385, 617] }],
    stocks: [st(1, 'Torn & Shanghai Banking', 'TSB', 1120, 3000000, 31, '$50,000,000'), st(5, 'Insured On Us', 'IOU', 190, 3000000, 31, '$12,000,000'), st(6, 'Grain', 'GRN', 330, 500000, 31, '$4,000,000'), st(9, 'The Torn City Times', 'TCT', 340, 100000, 31, '$1,000,000'), st(16, 'Symbiotic Ltd.', 'SYM', 800, 500000, 7, '1x Drug Pack'), st(18, 'Performance Ribaldry', 'PRN', 610, 1000000, 7, '1x Erotic DVD'), st(24, 'Feathery Hotels Group', 'FHG', 790, 2000000, 7, '1x Feathery Hotel Coupon'), st(17, 'Lucky Shots Casino', 'LSC', 480, 500000, 7, '1x Lottery Voucher'), st(20, 'Home Retail Group', 'HRG', 270, 10000000, 31, '1x Random Property'), st(4, 'Legal Authorities Group', 'LAG', 390, 750000, 7, '1x Lawyer\u2019s Business Card'), st(10, 'West Side University', 'WSU', 105, 1000000, 7, '10% education course time reduction', true)],
    merits: [{ id: 18, name: 'Nerve Bar' }, { id: 24, name: 'Education Length' }, { id: 27, name: 'Bank Interest' }, { id: 1, name: 'Brawn' }],
    education: [{ id: 1, name: 'Biology', courses: [crs(1, 'Introduction to Biochemistry', 7, [], 'Unlocks further biology courses'), crs(2, 'Intravenous Therapy', 14, [1], 'Allows use of blood bags')] }, { id: 2, name: 'Sports Science', courses: [crs(3, 'Introduction to Sports Science', 7, [], 'Unlocks further sports courses'), crs(4, 'Strength and Conditioning', 14, [3], '1% strength gym gains', 5000), crs(5, 'Sports Nutrition', 21, [3], '1% defense gym gains', 5000)] }, { id: 3, name: 'Business', courses: [crs(6, 'Introduction to Business', 7, [], 'Unlocks further business courses')] }],
  };
  const user = {
    profile: { id: 1, name: 'SamplePlayer', level: 22, rank: 'Average', age: 212, property: { id: 1, name: 'Villa' }, status: { state: 'Okay', description: 'Okay', until: null } },
    bars: { energy: { current: 135, maximum: 150, increment: 5, interval: 600, tick_time: 240, full_time: 1440 }, nerve: { current: 38, maximum: 45, increment: 1, interval: 300, tick_time: 130, full_time: 1930 }, happy: { current: 1840, maximum: 2525, increment: 5, interval: 900, tick_time: 400, full_time: 122800 }, life: { current: 1130, maximum: 1260, increment: 63, interval: 300, tick_time: 90, full_time: 690 }, chain: null },
    cooldowns: { drug: 0, medical: 0, booster: 5400 }, refills: { energy: false, nerve: false, token: true, special_count: 0 },
    money: { points: 84, wallet: 12400000, company: 0, vault: 0, cayman_bank: 0, city_bank: { amount: 20000000, profit: 740000, duration: 30, until: s + 6 * D + 4 * H, invested_at: s - 24 * D }, faction: null, daily_networth: 98000000 },
    education: { complete: [1, 3], current: { id: 2, until: s + 3 * D + 5 * H } }, travel: { destination: 'Torn', method: null, departed_at: null, arrival_at: null, time_left: 0 },
    battlestats: { strength: bs(61200), defense: bs(48100), speed: bs(57400), dexterity: bs(39900), total: 206600 },
    gym: { id: 9, name: 'Knuckle Heads', unlocked_gyms: [{ id: 8, name: 'Global Gym', available: true }, { id: 9, name: 'Knuckle Heads', available: true }, { id: 10, name: 'Pioneer Fitness', available: true }] },
    job: { type: 'company', id: 1, type_id: 1, name: 'Sample Oil Rig', rating: 6, position: 'Trainee', days_in_company: 41 }, workstats: { manual_labor: 8200, intelligence: 6100, endurance: 7400, total: 21700 },
    faction: { id: 1, name: 'Sample Faction', position: 'Member', days_in_faction: 60 },
    organizedCrime: { id: 1, name: 'Mob Mentality', status: 'Planning', ready_at: s + 19 * H, slots: [{ position: 'Looter', user: { id: 1, name: 'SamplePlayer', progress: 40 }, item_requirement: { id: 1361, is_reusable: false, is_available: false } }] },
    missions: { credits: 214, givers: [{ id: 3, name: 'Duke', contracts: [{ title: 'A Kidney Situation', difficulty: 'Medium', status: 'Accepted', expires_at: s + 15 * H }, { title: 'Rising Costs', difficulty: 'Easy', status: 'Accepted', expires_at: s + 3 * D }] }], rewards: [] },
    merits: { available: 2, used: 11, medals: 5, honors: 8, upgrades: [{ id: 24, level: 2 }, { id: 18, level: 1 }] }, notifications: { messages: 1, events: 7, awards: 0, competition: 0 }, icons: [{ id: 6, title: 'Male' }],
    stocks: [{ id: 9, shares: 100000, transactions: [], bonus: { available: true, increment: 1, progress: 31, frequency: 31 } }, { id: 10, shares: 1000000, transactions: [], bonus: { available: false, increment: 1, progress: 7, frequency: 7 } }],
    skills: [{ slug: 'search_for_cash', name: 'Search for Cash', level: 100 }, { slug: 'shoplifting', name: 'Shoplifting', level: 47.3 }, { slug: 'pickpocketing', name: 'Pickpocketing', level: 22.8 }, { slug: 'racing', name: 'Racing', level: 61 }],
    perks: { enhancer: ['+ 2 Travel items (Medium Suitcase)'], job: [], faction: ['+ 4 travel capacity'], book: [], property: [], education: [], stock: [], merit: [] }, property: { id: 5, owner: { id: 2, name: 'Landlord' }, property: { id: 9, name: 'Villa' }, happy: 2500, upkeep: { property: 20000, staff: 0 }, market_price: 9000000, modifications: ['Hot Tub', 'Small Pool'], staff: [] }, bazaar: { exists: false },
    networth: { total: 98400000, timestamp: s }, virus: null,
  };
  return { t: now, user, g, inv: { 206: 2, 186: 3, 187: 2, 215: 1, 258: 1, 261: 2, 266: 1, 268: 1, 269: 1, 273: 1, 274: 1, 281: 1, 384: 1, 618: 2, 260: 4, 263: 2, 987: 1 }, key: { type: 'Sample' }, log: null };
}
if (typeof module !== 'undefined') module.exports = { demoData };
