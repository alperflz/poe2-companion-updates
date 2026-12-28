const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

const Registry = require('../src/economy-market-registry');
const Ggg = require('../src/economy-provider-ggg');
const PriceEngine = require('../src/economy-price-engine');
const Store = require('../src/economy-history-store');
const Sync = require('../src/economy-sync-service');

test('E1. GGG Currency Exchange parser handles bidirectional market_pair, volume-weighted ratio & inverted min/max bounds', () => {
  // Real GGG packet structure where pair order puts Greater Exalted BEFORE Divine
  const rawMarket = {
    league: 'Conquerors of Wraeclast',
    market_id: 'Metadata/Items/Currency/CurrencyAddModToRare2|Metadata/Items/Currency/CurrencyModValues',
    market_pair: ['Metadata/Items/Currency/CurrencyAddModToRare2', 'Metadata/Items/Currency/CurrencyModValues'],
    volume_traded: {
      'Metadata/Items/Currency/CurrencyAddModToRare2': 41031,
      'Metadata/Items/Currency/CurrencyModValues': 740
    },
    lowest_ratio: {
      'Metadata/Items/Currency/CurrencyAddModToRare2': 2,
      'Metadata/Items/Currency/CurrencyModValues': 1
    },
    highest_ratio: {
      'Metadata/Items/Currency/CurrencyAddModToRare2': 70,
      'Metadata/Items/Currency/CurrencyModValues': 1
    }
  };

  const norm = Ggg.normalizeGggMarketRecord(rawMarket, 1798282800);
  assert.ok(norm);
  assert.equal(norm.edges.length, 2);

  // Direction 1: Greater Exalted -> Divine (740 / 41031 Div per Greater Ex)
  const gExToDiv = norm.edges.find(e => e.baseId === 'greater-exalted-orb' && e.quoteId === 'divine');
  assert.ok(Math.abs(gExToDiv.referencePrice - (740 / 41031)) < 1e-6);
  assert.ok(gExToDiv.minRatio < gExToDiv.maxRatio);
  assert.ok(Math.abs(gExToDiv.minRatio - (1 / 70)) < 1e-6);
  assert.ok(Math.abs(gExToDiv.maxRatio - (1 / 2)) < 1e-6);

  // Direction 2: Divine -> Greater Exalted (41031 / 740 = 55.447...)
  const divToGEx = norm.edges.find(e => e.baseId === 'divine' && e.quoteId === 'greater-exalted-orb');
  assert.ok(Math.abs(divToGEx.referencePrice - (41031 / 740)) < 1e-5);
  assert.equal(divToGEx.minRatio, 2);
  assert.equal(divToGEx.maxRatio, 70);
});

test('E2. Category classification strictly separates Omens, Runes, Uncut Gems, and tiered Orbs', () => {
  assert.equal(Registry.classifyEconomyItem({ id: 'omen-of-whittling', name: 'Omen of Whittling', rawCategory: 'Ritual' }), 'omens');
  assert.equal(Registry.classifyEconomyItem({ id: 'adept-rune', name: 'Adept Rune', rawCategory: 'Runes' }), 'runes');
  assert.equal(Registry.classifyEconomyItem({ id: 'skill-14', name: 'Uncut Skill Gem (Level 14)', rawCategory: 'UncutGems' }), 'gems');
  assert.equal(Registry.classifyEconomyItem({ id: 'greater-chaos-orb', name: 'Greater Chaos Orb', rawCategory: 'Currency' }), 'currency');
  assert.equal(Registry.classifyEconomyItem({ id: 'preserved-jawbone', name: 'Preserved Jawbone', rawCategory: 'Abyss' }), 'abyss');
  assert.equal(Registry.classifyEconomyItem({ id: 'adaptive-catalyst', name: 'Adaptive Catalyst', rawCategory: 'Breach' }), 'catalysts');
});

test('E3. Price changes never fabricate 0 / -100% on zero-volume hours and convert historical points using own timestamp rate', () => {
  const nowSec = 1798286400;
  const series = [
    // 24h ago: Divine was 200 Ex; Item cost 400 Ex -> 2.0 Divine at that time!
    { tsMs: (nowSec - 24 * 3600) * 1000, price: 400, priceInDivine: 2.0, volumeExalted: 5000, zeroVolume: false },
    // 1h ago: zero trades occurred! Must be skipped cleanly
    { tsMs: (nowSec - 3600) * 1000, price: 0, priceInDivine: 0, volumeExalted: 0, zeroVolume: true }
  ];

  // Today: Divine jumped to 400 Ex; Item is 600 Ex -> +50% in Exalted, BUT 1.5 Div -> -25% in Divine!
  const exChange = PriceEngine.computePriceChange({ currentPrice: 600, series, windowMs: 24 * 3600 * 1000, nowMs: nowSec * 1000, quoteCurrency: 'exalted' });
  assert.equal(exChange.available, true);
  assert.equal(exChange.netDelta, 200);
  assert.equal(exChange.pctDelta, 50);

  const divChange = PriceEngine.computePriceChange({ currentPrice: 1.5, series, windowMs: 24 * 3600 * 1000, nowMs: nowSec * 1000, quoteCurrency: 'divine' });
  assert.equal(divChange.available, true);
  assert.equal(divChange.netDelta, -0.5);
  assert.equal(divChange.pctDelta, -25);

  // Querying 1H change when 1h bucket had zeroVolume returns available: false (NEVER -100%!)
  const oneHour = PriceEngine.computePriceChange({ currentPrice: 600, series, windowMs: 3600 * 1000, nowMs: nowSec * 1000, toleranceMs: 1800 * 1000 });
  assert.equal(oneHour.available, false);
});

test('E4. Normalized sorting, low-volume spike isolation & full-precision currency converter', () => {
  const ratios = { divineExalted: 340, chaosExalted: 14 };
  const p10Ex = PriceEngine.formatAdaptivePrice(10, ratios, 'adaptive');
  const p2Div = PriceEngine.formatAdaptivePrice(680, ratios, 'adaptive');
  // 2 Divine (~680 Ex) must strictly outrank 10 Exalted even though raw number 10 > 2
  assert.ok(p2Div.normalizedExalted > p10Ex.normalizedExalted);

  // Low-volume +500% spike excluded from liquid Top Gainers
  const movers = PriceEngine.computeMarketMovers([
    { id: 'thin-item', name: 'Thin Item', category: 'other', exaltedValue: 50, volumeExalted: 25, change24hPct: 500 },
    { id: 'liquid-item', name: 'Divine Orb', category: 'currency', exaltedValue: 340, volumeExalted: 50000, change24hPct: 18 }
  ], { timeframe: '24h' });
  assert.equal(movers.topGainers.length, 1);
  assert.equal(movers.topGainers[0].id, 'liquid-item');
  assert.equal(movers.lowVolumeSpikes[0].id, 'thin-item');

  // Tiny conversion precision (e.g. 1 Exalted -> Divine ~0.002941) never rounded to 0
  const exItem = { id: 'exalted', name: 'Exalted Orb', exaltedValue: 1, rateKind: 'direct_market' };
  const divItem = { id: 'divine', name: 'Divine Orb', exaltedValue: 340, rateKind: 'direct_market' };
  const conv = PriceEngine.convertCurrency(exItem, divItem, 1);
  assert.equal(conv.ok, true);
  assert.ok(conv.total > 0.0029 && conv.total < 0.003);
  assert.notEqual(PriceEngine.formatPreciseNumber(conv.total), '0');
});

test('E5. Persistent store deduplication, daily volume-weighted aggregate, league isolation & alert cooldown', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poe2-eco-test-'));
  try {
    const store = Store.createEconomyStore(tmpDir);
    const edge1 = { realm: 'poe2', league: 'Conquerors of Wraeclast', marketPair: 'divine|exalted', baseId: 'divine', quoteId: 'exalted', bucketTimestamp: 1798200000, baseVolume: 10, quoteVolume: 3000, referencePrice: 300, minRatio: 295, maxRatio: 305, zeroVolume: false };
    const edge2 = { realm: 'poe2', league: 'Conquerors of Wraeclast', marketPair: 'divine|exalted', baseId: 'divine', quoteId: 'exalted', bucketTimestamp: 1798203600, baseVolume: 20, quoteVolume: 6600, referencePrice: 330, minRatio: 325, maxRatio: 335, zeroVolume: false };

    const r1 = store.upsertHourlyBuckets('Conquerors of Wraeclast', [
      { bucketTimestamp: 1798200000, edges: [edge1] },
      { bucketTimestamp: 1798203600, edges: [edge2] }
    ]);
    assert.equal(r1.inserted, 2);

    // Re-inserting same bucket produces 0 duplicates
    const r2 = store.upsertHourlyBuckets('Conquerors of Wraeclast', [{ bucketTimestamp: 1798200000, edges: [edge1] }]);
    assert.equal(r2.inserted, 0);
    assert.equal(r2.totalRecords, 2);

    // League isolation: Standard remains empty
    const stdData = store.readLeagueData('Standard');
    assert.equal(Object.keys(stdData.hourlySnapshots).length, 0);

    // Daily weighted aggregate: (3000 + 6600) / (10 + 20) = 9600 / 30 = 320 (NOT arithmetic mean 315!)
    const daily = PriceEngine.aggregateDailyVolumeWeighted([edge1, edge2]);
    assert.equal(daily.length, 1);
    assert.equal(daily[0].referencePrice, 320);

    // Price Alert fires ONCE on marker_1 and does NOT spam again on marker_1 or within cooldown
    store.saveWatchlist({
      alerts: [{ id: 'a1', league: 'Conquerors of Wraeclast', itemId: 'omen-of-whittling', itemName: 'Omen of Whittling', condition: 'below', threshold: 4, quoteCurrency: 'divine', cooldownMinutes: 60, enabled: true, lastTriggered: null, lastEvaluatedCursor: '' }]
    });
    const fakeItems = [{ id: 'omen-of-whittling', name: 'Omen of Whittling', exaltedValue: 1020, volumeExalted: 5000 }]; // 3.0 Div < 4 Div
    const hits1 = store.evaluateAlerts('Conquerors of Wraeclast', fakeItems, 'snap_1', { divineExalted: 340, chaosExalted: 14 });
    assert.equal(hits1.length, 1);
    const hitsRepeat = store.evaluateAlerts('Conquerors of Wraeclast', fakeItems, 'snap_1', { divineExalted: 340, chaosExalted: 14 });
    assert.equal(hitsRepeat.length, 0, 'Same snapshot cursor must not duplicate alert');
    const hitsCooldown = store.evaluateAlerts('Conquerors of Wraeclast', fakeItems, 'snap_2', { divineExalted: 340, chaosExalted: 14 });
    assert.equal(hitsCooldown.length, 0, 'Cooldown must suppress immediate repeat');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('E6. Cumulative sparkline conversion stays > -100%, deduplicates apostrophe/GGG variants, and filter suggestions never mutate overrides', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poe2-eco-e6-'));
  try {
    const svc = Sync.createEconomyService({ userDataDir: tmpDir, defaultLeague: 'Conquerors of Wraeclast' });
    const league = 'Conquerors of Wraeclast';

    // Simulate Omen with extreme cumulative sparkline swing (+90 -> -90.8) that previously caused -180.8% bug
    svc.store.saveNinjaSnapshot(league, {
      league,
      fetchedAt: new Date().toISOString(),
      ratios: { divineExalted: 340, divineChaos: 24, chaosExalted: 14.17 },
      items: [
        {
          id: 'hinekora-s-lock',
          detailsId: 'hinekoras-lock',
          ninjaType: 'Currency',
          name: "Hinekora's Lock",
          category: 'currency',
          image: '',
          divineValue: 25,
          exaltedValue: 8500,
          volumePrimaryDivine: 120,
          volumeExalted: 40800,
          sparkline7d: [0, 5, 10, 12, 14, 15, 20],
          change7dPct: 20
        },
        {
          id: 'omen-of-secret-compartments',
          detailsId: 'omen-of-secret-compartments',
          ninjaType: 'Ritual',
          name: 'Omen of Secret Compartments',
          category: 'omens',
          image: '',
          divineValue: 0.4,
          exaltedValue: 136,
          volumePrimaryDivine: 5,
          volumeExalted: 1700,
          sparkline7d: [0, 10, 20, 40, 65, 90, -90.8],
          change7dPct: -90.8
        },
        {
          id: 'low-vol-spike',
          detailsId: 'low-vol-spike',
          ninjaType: 'Currency',
          name: 'Thin Market Orb',
          category: 'currency',
          image: '',
          divineValue: 2,
          exaltedValue: 680,
          volumePrimaryDivine: 0.05,
          volumeExalted: 17,
          sparkline7d: [0, 0, 500],
          change7dPct: 500
        }
      ]
    });

    // Inject GGG hourly bucket with punctuation-less "HinekorasLock" name + Divine/Exalted edge
    const bTs = Math.floor(Date.now() / 1000) - 600;
    svc.store.upsertHourlyBuckets(league, [{
      bucketTimestamp: bTs,
      edges: [
        { realm: 'poe2', league, marketPair: 'divine|exalted', baseId: 'divine', baseName: 'Divine Orb', quoteId: 'exalted', quoteName: 'Exalted Orb', bucketTimestamp: bTs, baseVolume: 100, quoteVolume: 34000, referencePrice: 340, minRatio: 335, maxRatio: 345, zeroVolume: false },
        { realm: 'poe2', league, marketPair: 'hinekoraslock|divine', baseId: 'hinekoraslock', baseName: 'Hinekoras Lock', baseCategory: 'currency', quoteId: 'divine', quoteName: 'Divine Orb', bucketTimestamp: bTs, baseVolume: 10, quoteVolume: 260, referencePrice: 26, minRatio: 25, maxRatio: 27, zeroVolume: false }
      ]
    }], { [bTs]: { divineExalted: 340 } });

    const view = svc.buildUnifiedLeagueView(league);

    // 1. No -180.8% impossible drop; strict > -100% guarantee
    const omen = view.items.find(x => x.id === 'omen-of-secret-compartments');
    assert.ok(omen, 'Omen present in unified view');
    assert.ok(omen.change24hPct > -100 && omen.change24hPct < 0, `Expected realistic drop between -100% and 0%, got ${omen.change24hPct}`);

    // 2. Zero Hinekora duplicates (GGG Hinekoras Lock merges onto Hinekora's Lock!)
    const hinekoraMatches = view.items.filter(x => Registry.normAlphaKey(x.name).includes('hinekoraslock'));
    assert.equal(hinekoraMatches.length, 1, 'GGG Hinekoras Lock must merge onto canonical Hinekora\'s Lock');
    assert.equal(hinekoraMatches[0].name, "Hinekora's Lock");

    // 3. Loot Filter suggestions never mutate overrides object and exclude low-volume spike
    const originalOverrides = { "Hinekora's Lock": { tier: 'D' } };
    const frozenCopy = JSON.stringify(originalOverrides);
    const sug = svc.computeFilterSuggestions(league, originalOverrides);
    assert.equal(JSON.stringify(originalOverrides), frozenCopy);
    assert.ok(sug.some(s => s.name === "Hinekora's Lock" && s.recommendedTier === 'S+'));
    assert.ok(!sug.some(s => s.name === 'Thin Market Orb'), 'Low-volume spikes must not become filter suggestions');

    // 4. Sync progress always emits terminal running=false progress=100 even when GGG returns fewer buckets or 95%
    const events = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async url => {
      if (String(url).includes('currency-exchange/poe2')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ next_change_id: Math.floor(Date.now() / 1000) + 7200, markets: [] })
        };
      }
      return { ok: false, status: 503, json: async () => ({}) };
    };
    try {
      const syncRes = await svc.syncLeague(league, {
        force: true,
        gggHours: 2,
        onProgress: p => events.push({ ...p })
      });
      assert.ok(syncRes.ok);
    } finally {
      globalThis.fetch = origFetch;
    }
    const lastEvt = events[events.length - 1];
    assert.ok(lastEvt, 'Terminal progress event must be emitted');
    assert.equal(lastEvt.running, false);
    assert.equal(lastEvt.progress, 100);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('E7. Economy categories include Conquerors Forgemarks (Crimson Iron, Scarlet/Undying Hide) & Verisium plus metadata images', () => {
  const Ninja = require('../src/economy-provider-ninja');
  assert.ok(Ninja.NINJA_EXCHANGE_CATEGORIES.includes('Forgemarks'));
  assert.ok(Ninja.NINJA_EXCHANGE_CATEGORIES.includes('Verisium'));

  assert.equal(Registry.classifyEconomyItem({ id: 'crimson-iron', name: 'Crimson Iron', rawCategory: 'Forgemarks' }), 'forgemarks');
  assert.equal(Registry.classifyEconomyItem({ id: 'scarlet-hide', name: 'Scarlet Hide', rawCategory: 'Forgemarks' }), 'forgemarks');
  assert.equal(Registry.classifyEconomyItem({ id: 'undying-hide', name: 'Undying Hide' }), 'forgemarks');
  assert.equal(Registry.classifyEconomyItem({ id: 'adaptive-alloy', name: 'Adaptive Alloy', rawCategory: 'Verisium' }), 'crafting_materials');

  const staticIdx = Registry.buildStaticIndex([
    { id: 'UncutGems', entries: [{ id: 'uncut-skill-gem-20', text: 'Uncut Skill Gem (Level 20)', image: '/gen/image/mock/UncutSkill20.png' }] },
    { id: 'Runes', entries: [{ id: 'perfect-iron-rune', text: 'Perfect Iron Rune', image: '/gen/image/mock/PerfectRuneEnhance.png' }] }
  ]);
  const gemIdent = Registry.resolveMetadataIdentity('Metadata/Items/Gems/SkillGemUncut20', staticIdx);
  assert.equal(gemIdent.name, 'Uncut Skill Gem (Level 20)');
  assert.match(gemIdent.image, /web\.poecdn\.com/);
  const runeIdent = Registry.resolveMetadataIdentity('Metadata/Items/SoulCores/RuneEnhancePerfect', staticIdx);
  assert.equal(runeIdent.name, 'Perfect Iron Rune');
  assert.match(runeIdent.image, /web\.poecdn\.com/);
});
