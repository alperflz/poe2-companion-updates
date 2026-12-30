const assert = require('node:assert/strict');
const test = require('node:test');
const { createTradeClient, buildTradeWebUrl } = require('../src/trade');

const armour = [
  'Item Class: Body Armours', 'Rarity: Rare', 'Storm Veil', 'Warlord Cuirass',
  '--------', 'Armour: 506', '--------', 'Requires: Level 80, 121 Str',
  '--------', 'Item Level: 81',
  '--------', '{ Rune Modifier }', '36% increased Armour, Evasion and Energy Shield',
  '--------', '{ Implicit Modifier }', '+21(15-25)% of Armour also applies to Elemental Damage',
  '--------', '{ Prefix Modifier "Girded" }', '72(68-79)% increased Armour',
  '{ Prefix Modifier "Reinforced" }', '+84(76-95) to Armour',
  '{ Prefix Modifier "Vigorous" }', '+160(160-179) to maximum Life',
  '+37(36-40)% to Lightning Resistance', '+22(20-23)% to Chaos Resistance',
  '+26(26-30)% to Cold Resistance', '--------', 'Corrupted'
].join('\r\n');

test('bundled stat catalogue preserves selectable local, implicit and rune modifiers', async () => {
  const client = createTradeClient(async () => new Response('', { status: 503 }), 'Companion test');
  const item = await client.prepare(armour);

  assert.equal(item.name, 'Storm Veil');
  assert.equal(item.type, 'Warlord Cuirass');
  assert.equal(item.bundledStats, true);
  assert.deepEqual(item.stats.map(stat => [stat.id, stat.roll]), [
    ['rune.stat_3523867985', 36],
    ['implicit.stat_3362812763', 21],
    ['explicit.stat_1062208444', 72],
    ['explicit.stat_3484657501', 84],
    ['explicit.stat_3299347043', 160],
    ['explicit.stat_1671376347', 37],
    ['explicit.stat_2923486259', 22],
    ['explicit.stat_4220027924', 26]
  ]);
});

test('hybrid and pure rolls of the same affix form one summed filter', async () => {
  const client = createTradeClient(async () => new Response('', { status: 503 }), 'Companion test');
  const extraAffix = '{ Desecrated Prefix Modifier "Crocodile\'s" }\r\n40(39-42)% increased Armour\r\n';
  const withHybrid = armour.replace('{ Prefix Modifier "Reinforced" }', extraAffix + '{ Prefix Modifier "Reinforced" }');
  const item = await client.prepare(withHybrid);
  const combined = item.stats.find(stat => stat.id === 'desecrated.stat_1062208444');
  assert.equal(combined.roll, 112);
  assert.equal(combined.text, '112% increased Armour');
  assert.deepEqual(combined.components, [72, 40]);
  assert.equal(item.stats.some(stat => stat.id === 'explicit.stat_1062208444'), false);
  assert.equal(item.stats.filter(stat => stat.id).length, 8);
  assert.ok(item.stats.some(stat => stat.id === 'rune.stat_3523867985'));
  assert.ok(item.stats.some(stat => stat.id === 'implicit.stat_3362812763'));

  const sameDomain = await client.prepare(withHybrid.replace('Desecrated Prefix', 'Prefix'));
  const explicit = sameDomain.stats.find(stat => stat.id === 'explicit.stat_1062208444');
  assert.equal(explicit.roll, 112);
  assert.deepEqual(explicit.components, [72, 40]);

  const withRuneArmour = await client.prepare(withHybrid.replace(
    '36% increased Armour, Evasion and Energy Shield', '+26 to Armour'
  ));
  assert.equal(withRuneArmour.stats.find(stat => stat.id === 'rune.stat_3484657501').roll, 26);
  assert.equal(withRuneArmour.stats.find(stat => stat.id === 'explicit.stat_3484657501').roll, 84);
});

test('trade uses checked filters and formats structured and legacy listing modifiers', async () => {
  let query;
  const client = createTradeClient(async (url, options) => {
    if (url.includes('/data/')) return new Response('', { status: 503 });
    if (url.includes('/search/')) {
      query = JSON.parse(options.body).query;
      return Response.json({ id: 'mock-search', result: ['mock-item'], total: 1 });
    }
    assert.match(url, /\/fetch\/mock-item\?/);
    return Response.json({
      result: [{
        item: {
          name: 'Storm Veil',
          typeLine: 'Warlord Cuirass',
          explicitMods: [
            { description: '+84 to [Armour|Armour]', hash: 'stat.explicit.stat_3484657501' },
            '+26% to Cold Resistance',
            { domain: 'explicit' }
          ]
        },
        listing: { price: { amount: 1, currency: 'exalted' } }
      }]
    });
  }, 'Companion test');
  const item = await client.prepare(armour);
  const stats = item.stats.filter(stat => stat.roll !== 84).map(({ id, roll }) => ({ id, min: roll }));
  const result = await client.search(item, item.league, { stats, minimum: 5, sameCorruption: true });

  assert.equal(query.stats[0].type, 'count');
  assert.equal(query.stats[0].value.min, 5);
  assert.deepEqual(query.stats[0].filters.map(stat => stat.id), stats.map(stat => stat.id));
  assert.equal(query.filters.misc_filters.filters.corrupted.option, 'true');
  assert.equal(result.applied.stats.length, 7);
  assert.equal(result.applied.stats[0].value.min, 36);
  assert.equal(result.listings[0].type, 'Warlord Cuirass');
  assert.deepEqual(result.listings[0].mods, [
    { text: '+84 to Armour', kind: 'explicit', id: 'explicit.stat_3484657501' },
    { text: '+26% to Cold Resistance', kind: 'explicit' }
  ]);
});

test('first search uses bundled data without waiting for live catalogues and compares all six filters', async () => {
  const client = createTradeClient(async (url, options) => {
    if (url.includes('/data/')) return new Promise(() => {});
    if (url.includes('/search/')) {
      const [group] = JSON.parse(options.body).query.stats;
      assert.equal(group.value.min, 4);
      assert.equal(group.filters.length, 6);
      return Response.json({ id: 'result', result: ['listing'], total: 1 });
    }
    return Response.json({ result: [{
      item: { explicitMods: [
        { hash: 'stat.explicit.stat_1062208444', description: '82% increased [Armour|Armour]' },
        { hash: 'stat.explicit.stat_3484657501', description: '+84 to Armour' },
        { hash: 'stat.explicit.stat_3299347043', description: '+170 to maximum Life' },
        { hash: 'stat.explicit.stat_1671376347', description: '+38% to Lightning Resistance' },
        { hash: 'stat.explicit.stat_2923486259', description: '+12% to Chaos Resistance' }
      ] },
      listing: { price: { amount: 5, currency: 'exalted' } }
    }] });
  }, 'Companion test');
  const item = await client.prepare(armour);
  const stats = item.stats.filter(stat => stat.kind === 'explicit').map(({ id, roll }) => ({ id, min: roll }));
  const result = await client.search(item, item.league, { stats, minimum: 4 });
  assert.equal(result.ok, true);
  assert.deepEqual(result.listings[0].statMatches.map(stat => [stat.state, stat.roll]), [
    ['matched', 82], ['matched', 84], ['matched', 170], ['matched', 38], ['outside', 12], ['missing', undefined]
  ]);
});

test('Trade pages keep server price order, stop at 100, and retry a failed details page', async () => {
  const ids = Array.from({ length: 110 }, (_, index) => String(index + 1));
  const fetches = [];
  let refuseOnce = true;
  const client = createTradeClient(async (url, options) => {
    if (url.includes('/data/')) return new Response('', { status: 403 });
    if (url.includes('/search/')) {
      const { query, sort } = JSON.parse(options.body);
      assert.equal(query.status.option, 'available');
      assert.equal(sort.price, 'desc');
      return Response.json({ id: 'search', result: ids, total: 10000 });
    }
    const batch = url.split('/fetch/')[1].split('?')[0].split(',');
    fetches.push(batch);
    if (refuseOnce) {
      refuseOnce = false;
      return Response.json({ error: { message: 'Details temporarily unavailable' } }, { status: 400 });
    }
    return Response.json({ result: batch.toReversed().map(id => ({
      id, item: { name: id }, listing: { price: { amount: 120 - Number(id), currency: 'exalted' } }
    })) });
  }, 'Companion test');
  const item = await client.prepare(armour);
  const result = await client.search(item, item.league, { priceOrder: 'desc', market: 'available' });
  assert.equal(result.available, 100);
  assert.equal(result.constrained, true);
  assert.match(result.message, /^Listing details · Trade HTTP 400/);
  assert.equal(result.hasMore, true);
  assert.equal(fetches.length, 1);
  const loaded = [];
  let page;
  do {
    page = await result.nextPage();
    loaded.push(...page.listings.map(listing => listing.name));
  } while (page.hasMore);
  assert.deepEqual(fetches[0], fetches[1]);
  assert.ok(fetches.every(batch => batch.length <= 10));
  assert.deepEqual(loaded, ids.slice(0, 100));
});

test('Official PoE2 Trade URLs point to pathofexile.com/trade2/search/poe2 and preserve query params', async () => {
  const client = createTradeClient(async url => {
    if (url.includes('/data/')) return new Response('', { status: 503 });
    if (url.includes('/search/')) return Response.json({ id: 'abcXYZ99', result: [], total: 0 });
    return new Response('', { status: 503 });
  }, 'Companion test');

  const item = await client.prepare(armour);
  const res = await client.search(item, 'Conquerors of Wraeclast', { stats: [], minimum: 0 });
  assert.equal(res.tradeUrl, 'https://www.pathofexile.com/trade2/search/poe2/Conquerors%20of%20Wraeclast/abcXYZ99');

  const preUrl = client.buildOverlayUrl(item, 'Conquerors of Wraeclast', { stats: [{ id: item.stats[2].id, min: 70 }], minimum: 1 });
  assert.ok(preUrl.startsWith('https://www.pathofexile.com/trade2/search/poe2/Conquerors%20of%20Wraeclast?q='));
  const decoded = JSON.parse(decodeURIComponent(preUrl.split('?q=')[1]));
  assert.equal(decoded.query.type, 'Warlord Cuirass');
  assert.equal(decoded.query.stats[0].filters[0].id, 'explicit.stat_1062208444');

  assert.equal(
    buildTradeWebUrl('Standard', { searchId: 'testId' }),
    'https://www.pathofexile.com/trade2/search/poe2/Standard/testId'
  );
});

test('Extracts P1-P10 / S1-S10 affix tiers and combat DPS from copied items and Trade API listings', async () => {
  const sword = [
    'Item Class: Two Hand Swords', 'Rarity: Rare', 'Doom Edge', 'Greatsword',
    '--------', 'Physical Damage: 100-200', 'Elemental Damage: 50-100', 'Attacks per Second: 1.50',
    'Quality: +20% (augmented)', '--------', 'Item Level: 82',
    '--------', '{ Prefix Modifier "Flaring" (Tier: 2) — Damage, Physical, Attack }', 'Adds 46 to 74 Physical Damage',
    '{ Suffix Modifier "of Skill" (Tier: 2) — Attack, Gem }', '+4 to Level of all Melee Skills',
    '{ Suffix Modifier "of Quickness" (Tier: 10) }', '8% increased Attack Speed'
  ].join('\r\n');

  const client = createTradeClient(async (url) => {
    if (url.includes('/data/')) return new Response('', { status: 503 });
    if (url.includes('/search/')) return Response.json({ id: 'tier-s1', result: ['row-1'], total: 1 });
    return Response.json({
      result: [{
        id: 'row-1',
        item: {
          name: 'Rage Fang',
          baseType: 'Greatsword',
          ilvl: 82,
          explicitMods: [
            {
              description: 'Adds 75 to 128 [Fire|Fire] Damage',
              domain: 'explicit',
              hash: 'stat.explicit.stat_709508406',
              mods: [{ name: 'Blasting', tier: 'P3', level: 65, magnitudes: [{ min: '67', max: '89' }] }]
            },
            {
              description: '+483 to Accuracy Rating',
              domain: 'explicit',
              hash: 'stat.explicit.stat_691932474',
              mods: [{ name: 'of Precision', tier: 'S1', level: 82, magnitudes: [{ min: '450', max: '600' }] }]
            }
          ],
          extended: { dps: 338, pdps: 225, edps: 113 }
        },
        listing: { price: { amount: 15, currency: 'exalted' }, account: { name: 'Tester' } }
      }]
    });
  }, 'Companion test');

  const item = await client.prepare(sword);
  assert.equal(item.combatSummary.pdps, 225);
  assert.equal(item.combatSummary.edps, 113);
  assert.equal(item.combatSummary.totalDps, 338);
  assert.equal(item.stats[0].tier, 'P2');
  assert.equal(item.stats[1].tier, 'S2');
  assert.equal(item.stats[2].tier, 'S10');

  const res = await client.search(item, 'Conquerors of Wraeclast', { stats: [], minimum: 0 });
  assert.equal(res.listings[0].mods[0].tier, 'P3');
  assert.equal(res.listings[0].mods[0].affixName, 'Blasting');
  assert.equal(res.listings[0].mods[0].modLevel, 65);
  assert.equal(res.listings[0].mods[1].tier, 'S1');
});

test('parseItem extracts socket count and minSockets populates equipment_filters.rune_sockets', async () => {
  const socketedArmour = [
    'Item Class: Body Armours', 'Rarity: Rare', 'Iron Shell', 'Warlord Cuirass',
    '--------', 'Quality: +20%', 'Sockets: S S S', '--------',
    'Item Level: 82', '--------', '+150 to maximum Life'
  ].join('\r\n');
  let capturedQuery;
  const client = createTradeClient(async (url, options) => {
    if (url.includes('/data/')) return new Response('', { status: 503 });
    if (url.includes('/search/')) {
      capturedQuery = JSON.parse(options.body).query;
      return Response.json({ id: 'sock-q', result: [], total: 0 });
    }
    return Response.json({ result: [] });
  }, 'Companion test');

  const item = await client.prepare(socketedArmour);
  assert.equal(item.sockets, 3);
  const res = await client.search(item, 'Conquerors of Wraeclast', { stats: [], minimum: 0, minSockets: 3 });
  assert.deepEqual(capturedQuery.filters.equipment_filters, { filters: { rune_sockets: { min: 3 } } });
  assert.equal(res.applied.sockets, 3);
});

test('matches Spirit duplicate hashes, negated reduced/increased stats, and weapon vs ring local/global disambiguation', async () => {
  const cuirass = [
    'Item Class: Body Armours', 'Rarity: Rare', 'Rapture Ward', 'Warlord Cuirass',
    '--------', 'Armour: 1007', '--------', 'Item Level: 80',
    '--------', '{ Implicit Modifier }', '+23(15-25)% of Armour also applies to Elemental Damage',
    '--------',
    '{ Prefix Modifier "Girded" (Tier: 1) }', '103(101-110)% increased Armour',
    '{ Prefix Modifier (Tier: 5) }', '+45(43-46) to Spirit',
    '{ Prefix Modifier "Vigorous" (Tier: 3) }', '+188(180-199) to maximum Life',
    '{ Suffix Modifier (Tier: 2) }', '54(55-51)% reduced Poison Duration on you',
    '{ Suffix Modifier (Tier: 1) }', '35% reduced Attribute Requirements',
    '{ Suffix Modifier (Tier: 4) }', '+27(26-30)% to Cold Resistance'
  ].join('\r\n');

  let capturedQuery;
  const client = createTradeClient(async (url, options) => {
    if (url.includes('/data/')) return new Response('', { status: 503 });
    if (url.includes('/search/')) {
      capturedQuery = JSON.parse(options.body).query;
      return Response.json({ id: 'neg-q', result: ['row-neg'], total: 1 });
    }
    return Response.json({
      result: [{
        id: 'row-neg',
        item: {
          name: 'Test Plate',
          baseType: 'Warlord Cuirass',
          explicitMods: [
            { hash: 'stat.explicit.stat_3981240776', description: '+46 to Spirit' },
            { hash: 'stat.explicit.stat_3301100256', description: '56% reduced Poison Duration on you' },
            { hash: 'stat.explicit.stat_3639275092', description: '30% reduced Attribute Requirements' }
          ]
        },
        listing: { price: { amount: 2, currency: 'exalted' } }
      }]
    });
  }, 'Companion test');

  const item = await client.prepare(cuirass);
  assert.equal(item.stats.length, 7);
  assert.ok(item.stats.every(s => Boolean(s.id)), 'All 7 mods must resolve to a Trade stat ID');

  const spirit = item.stats.find(s => /Spirit/.test(s.text));
  const poison = item.stats.find(s => /Poison Duration/.test(s.text));
  const attrReq = item.stats.find(s => /Attribute Requirements/.test(s.text));
  assert.equal(spirit.id, 'explicit.stat_3981240776');
  assert.equal(poison.id, 'explicit.stat_3301100256');
  assert.equal(poison.negated, true);
  assert.equal(attrReq.id, 'explicit.stat_3639275092');
  assert.equal(attrReq.negated, true);

  const res = await client.search(item, 'Conquerors of Wraeclast', {
    stats: [
      { id: spirit.id, min: 45 },
      { id: poison.id, min: 54 },
      { id: attrReq.id, min: 35 }
    ],
    minimum: 3
  });
  assert.deepEqual(capturedQuery.stats[0].filters, [
    { id: 'explicit.stat_3981240776', value: { min: 45 } },
    { id: 'explicit.stat_3301100256', value: { max: -54 } },
    { id: 'explicit.stat_3639275092', value: { max: -35 } }
  ]);
  assert.deepEqual(res.listings[0].statMatches.map(m => [m.state, m.roll, m.range]), [
    ['matched', 46, { min: 45 }],
    ['matched', 56, { min: 54 }],
    ['outside', 30, { min: 35 }]
  ]);

  const weapon = await client.prepare([
    'Item Class: Two Hand Swords', 'Rarity: Rare', 'Test Blade', 'Greatsword',
    '--------', 'Item Level: 81', '--------',
    '+172 to Accuracy Rating', '8% increased Attack Speed'
  ].join('\r\n'));
  assert.equal(weapon.stats[0].id, 'explicit.stat_691932474');
  assert.equal(weapon.stats[1].id, 'explicit.stat_210067635');

  const ring = await client.prepare([
    'Item Class: Rings', 'Rarity: Rare', 'Test Band', 'Gold Ring',
    '--------', 'Item Level: 81', '--------',
    '+172 to Accuracy Rating', '8% increased Attack Speed'
  ].join('\r\n'));
  assert.equal(ring.stats[0].id, 'explicit.stat_803737631');
  assert.equal(ring.stats[1].id, 'explicit.stat_681332047');
});

test('Unique Diamonds, Grants Skill, DPS parsing (Fire/Cold/Q20), DPS filter, and T1 hybrid merging work cleanly', async () => {
  const prism = [
    'Item Class: Jewels', 'Rarity: Unique', 'Prism of Belief', 'Diamond',
    '--------', 'Limited to: 1', '--------', 'Item Level: 81',
    '--------', '+2 to Level of all Skeletal Sniper Skills', 'Grants Skill: Level 18 Blink'
  ].join('\r\n');
  const megalomaniac = [
    'Item Class: Jewels', 'Rarity: Unique', 'Megalomaniac', 'Diamond',
    '--------', 'Limited to: 1', '--------', 'Item Level: 82',
    '--------', 'Allocates Strike True (enchant)', 'Allocates Devastation (enchant)'
  ].join('\r\n');
  const hybridWeapon = [
    'Item Class: Two Hand Swords', 'Rarity: Rare', 'Blood Rend', 'Greatsword',
    '--------', 'Physical Damage: 200-400', 'Fire Damage: 40-60', 'Attacks per Second: 1.25',
    '--------', 'Item Level: 82',
    '--------',
    '{ Prefix Modifier "Champion\'s" (Tier: 4) }', '46% increased Physical Damage',
    '{ Prefix Modifier "Tyrannical" (Tier: 1) }', '165% increased Physical Damage'
  ].join('\r\n');

  let lastQuery;
  const client = createTradeClient(async (url, options) => {
    if (url.includes('/data/')) return new Response('', { status: 503 });
    if (url.includes('/search/')) {
      lastQuery = JSON.parse(options.body).query;
      return Response.json({ id: 'hyb-q', result: ['row-hyb'], total: 1 });
    }
    return Response.json({
      result: [{
        id: 'row-hyb',
        item: {
          name: 'Corpse Splitter',
          baseType: 'Greatsword',
          explicitMods: [
            { hash: 'stat.explicit.stat_1509134228', description: '165% increased Physical Damage' },
            { hash: 'stat.explicit.stat_1509134228', description: '50% increased Physical Damage' }
          ]
        },
        listing: { price: { amount: 5, currency: 'divine' } }
      }]
    });
  }, 'Companion test');

  const prismItem = await client.prepare(prism);
  assert.equal(prismItem.stats.some(s => /Limited to/i.test(s.text)), false);
  assert.equal(prismItem.stats.find(s => /Skeletal Sniper/i.test(s.text))?.id, 'explicit.stat_448592698|161');
  assert.ok(prismItem.stats.find(s => /Grants Skill/i.test(s.text))?.id);

  const megaItem = await client.prepare(megalomaniac);
  assert.equal(megaItem.stats.length, 2);
  assert.ok(megaItem.stats.every(s => Boolean(s.id) && Array.isArray(s.altIds) && s.altIds.length === 2));
  await client.search(megaItem, 'Conquerors of Wraeclast', {
    stats: megaItem.stats.map(s => ({ id: s.id })),
    minimum: 2
  });
  assert.equal(lastQuery.stats.length, 2);
  assert.equal(lastQuery.stats[0].type, 'count');
  assert.equal(lastQuery.stats[0].value.min, 1);

  const wpn = await client.prepare(hybridWeapon);
  assert.equal(wpn.combatSummary.pdps, 375);
  assert.equal(wpn.combatSummary.edps, 63);
  assert.equal(wpn.combatSummary.totalDps, 438);
  assert.equal(wpn.combatSummary.q20TotalDps, 513);

  const phys = wpn.stats[0];
  assert.equal(phys.tier, 'P1');
  assert.deepEqual(phys.tiers, ['P4', 'P1']);
  assert.equal(phys.roll, 211);

  const wpnRes = await client.search(wpn, 'Conquerors of Wraeclast', {
    stats: [{ id: phys.id, min: 211 }],
    minimum: 1,
    minDps: 450,
    maxDps: 800,
    dpsKind: 'pdps'
  });
  assert.deepEqual(lastQuery.filters.equipment_filters.filters.pdps, { min: 450, max: 800 });
  assert.deepEqual(wpnRes.applied.dpsFilter, { kind: 'pdps', min: 450, max: 800 });
  assert.equal(wpnRes.listings[0].statMatches[0].state, 'matched');
  assert.equal(wpnRes.listings[0].statMatches[0].roll, 215);
});

test("Pale Sovereign's Demand cross-domain stats, maxDps bounds, and bundled EquipmentIcons artwork resolve cleanly", async () => {
  const EquipmentIcons = require('../src/equipment-icons-data');
  assert.match(EquipmentIcons.findItemIcon('Greatsword'), /2HGreatSword12\.webp/);
  assert.match(EquipmentIcons.findItemIcon("Pale Sovereign's Demand", 'unique'), /ConquerorsDemand\.webp/);
  assert.ok(EquipmentIcons.getSlotPlaceholderSvg('Two Hand Swords').startsWith('data:image/svg+xml,'));

  const paleSovereign = [
    'Item Class: Jewels', 'Rarity: Unique', "Pale Sovereign's Demand", 'Diamond',
    '--------', 'Limited to: 1', '--------', 'Item Level: 82',
    '--------',
    'Immune to Maim',
    'Grants Lesser Menace Affinity',
    'Grants Moderate Charged Affinity',
    '--------', 'Corrupted'
  ].join('\r\n');

  const client = createTradeClient(async (url) => {
    if (url.includes('/data/')) return new Response('', { status: 503 });
    if (url.includes('/search/')) return Response.json({ id: 'ps-q', result: [], total: 0 });
    return Response.json({ result: [] });
  }, 'Companion test');

  const item = await client.prepare(paleSovereign);
  assert.equal(item.stats.length, 3);
  assert.equal(item.stats[0].id, 'enchant.stat_3429557654');
  assert.equal(item.stats[1].id, 'explicit.stat_1867001943|12');
  assert.equal(item.stats[2].id, 'explicit.stat_3850797892|9');
});

test("Diamond option-suffixed stats (|option) match exact options, reject wrong options, mark bare-base ambiguous as unverified, and separate Jewel hints/flavour", async () => {
  const diamond = [
    'Item Class: Jewels',
    'Rarity: Unique',
    "Pale Sovereign's Demand",
    'Diamond',
    '--------',
    'Limited to: 1',
    '--------',
    'Item Level: 82',
    '--------',
    'Grants Lesser Anima Affinity',
    'Grants Moderate Marksman Affinity',
    '--------',
    'Place into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.',
    '--------',
    '"In the twilight of Wraeclast, even sovereign power must kneel."',
    '--------',
    'Corrupted'
  ].join('\r\n');

  const client = createTradeClient(async (url) => {
    if (url.includes('/data/')) return new Response('', { status: 503 });
    if (url.includes('/search/')) {
      return Response.json({ id: 'diam-opt', result: ['exact-row', 'wrong-opt-row', 'bare-hash-row', 'ext-hash-row'], total: 4 });
    }
    return Response.json({
      result: [
        {
          id: 'exact-row',
          listing: { price: { amount: 9, currency: 'divine' } },
          item: {
            name: "Pale Sovereign's Demand",
            baseType: 'Diamond',
            explicitMods: [
              { hash: 'stat.explicit.stat_1867001943|8', description: 'Grants Lesser Anima Affinity' },
              { hash: 'stat.explicit.stat_3850797892|32', description: 'Grants Moderate Marksman Affinity' }
            ]
          }
        },
        {
          id: 'wrong-opt-row',
          listing: { price: { amount: 19, currency: 'divine' } },
          item: {
            name: "Pale Sovereign's Demand",
            baseType: 'Diamond',
            explicitMods: [
              { hash: 'stat.explicit.stat_1867001943|13', description: 'Grants Lesser Agility Affinity' },
              { hash: 'stat.explicit.stat_3850797892|32', description: 'Grants Moderate Marksman Affinity' }
            ]
          }
        },
        {
          id: 'bare-hash-row',
          listing: { price: { amount: 35, currency: 'divine' } },
          item: {
            name: "Pale Sovereign's Demand",
            baseType: 'Diamond',
            explicitMods: [
              { hash: 'stat.explicit.stat_1867001943', description: 'Grants Lesser Anima Affinity' },
              { hash: 'stat.implicit.stat_3850797892|32', description: 'Grants Moderate Marksman Affinity' }
            ]
          }
        },
        {
          id: 'ext-hash-row',
          listing: { price: { amount: 35, currency: 'divine' } },
          item: {
            name: "Pale Sovereign's Demand",
            baseType: 'Diamond',
            explicitMods: [
              'Grants Lesser Anima Affinity',
              'Grants Moderate Marksman Affinity'
            ],
            extended: {
              hashes: {
                explicit: [
                  ['explicit.stat_1867001943|8', [0]],
                  ['explicit.stat_3850797892|32', [1]]
                ]
              }
            }
          }
        }
      ]
    });
  }, 'Companion test');

  const item = await client.prepare(diamond);
  assert.equal(item.usageHint, 'Place into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.');
  assert.equal(item.flavourText, '"In the twilight of Wraeclast, even sovereign power must kneel."');
  assert.deepEqual(item.stats.map(s => [s.id, s.text]), [
    ['explicit.stat_1867001943|8', 'Grants Lesser Anima Affinity'],
    ['explicit.stat_3850797892|32', 'Grants Moderate Marksman Affinity']
  ]);

  const res = await client.search(item, 'Conquerors of Wraeclast', {
    stats: item.stats.map(s => ({ id: s.id })),
    minimum: 2,
    sameCorruption: true
  });

  // Listing 1: exact |8 and |32 -> 2/2 matched
  assert.deepEqual(res.listings[0].statMatches.map(m => m.state), ['matched', 'matched']);
  // Listing 2: wrong option |13 on Anima Affinity -> strictly missing, |32 matched
  assert.deepEqual(res.listings[1].statMatches.map(m => m.state), ['missing', 'matched']);
  // Listing 3: bare hash without option is ambiguous (unverified), wrong modifier kind (implicit vs explicit) is missing
  assert.deepEqual(res.listings[2].statMatches.map(m => m.state), ['unverified', 'missing']);
  // Listing 4: string mods mapped via extended.hashes -> 2/2 matched
  assert.deepEqual(res.listings[3].statMatches.map(m => m.state), ['matched', 'matched']);
});
