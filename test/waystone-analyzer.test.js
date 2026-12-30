const test = require('node:test');
const assert = require('node:assert/strict');
const Data = require('../src/waystone-data');
const Registry = require('../src/waystone-modifier-registry');
const Parser = require('../src/waystone-parser');
const RewardEngine = require('../src/waystone-reward-engine');
const DifficultyEngine = require('../src/waystone-difficulty-engine');
const SynergyEngine = require('../src/waystone-synergy-engine');
const BuildCompat = require('../src/waystone-build-compatibility');
const Scoring = require('../src/waystone-scoring');
const Context = require('../src/waystone-context');
const TradeItem = require('../src/trade-item');

test('Versioned dataset metadata, checksum integrity, and atomic update rejection of PoE1/bad data', () => {
  const snap = Registry.getRegistrySnapshot();
  assert.equal(snap.metadata.schemaVersion, '1.0.0');
  assert.ok(snap.checksum && snap.checksum.length === 16);
  const check = Data.validateDataset(snap);
  assert.equal(check.valid, true, check.errors.join('; '));

  // Reject PoE1 contaminated dataset atomically and preserve offline verified dataset
  const poe1Bad = {
    metadata: { schemaVersion: '1.0.0', gamePatch: 'Path of Exile 1 - 3.25' },
    modifiers: snap.modifiers
  };
  const rejected = Data.attemptAtomicDatasetUpdate(snap, poe1Bad);
  assert.equal(rejected.applied, false);
  assert.equal(rejected.status, 'preserved_offline_fallback');
  assert.equal(rejected.dataset, snap);

  // Reject checksum tamper
  const tampered = { ...snap, checksum: 'deadbeef00000000' };
  const rejTamper = Data.attemptAtomicDatasetUpdate(snap, tampered);
  assert.equal(rejTamper.applied, false);
});

test('Waystone vs equipment classification routes Waystones cleanly without breaking Trade gear', () => {
  const rareSword = [
    'Item Class: Two Hand Swords',
    'Rarity: Rare',
    'Doom Edge',
    'Greatsword',
    '--------',
    'Physical Damage: 220-410',
    '--------',
    'Item Level: 80',
    '--------',
    '145% increased Physical Damage'
  ].join('\n');

  const rareWaystone = Context.getSampleWaystones()[0].rawText;
  const tablet = [
    'Item Class: Tablets',
    'Rarity: Magic',
    'Breach Tablet of Rarity',
    'Breach Tablet',
    '--------',
    'Uses Remaining: 10',
    '--------',
    'Adds an Otherworldy Breach to a Map',
    '18% increased Rarity of Items found in Map'
  ].join('\n');

  assert.equal(Parser.isWaystoneText(rareWaystone), true);
  assert.equal(Parser.isWaystoneText(rareSword), false);
  assert.equal(Parser.isWaystoneOrTabletText(tablet), true);
  assert.equal(Parser.isWaystoneText(tablet), false);

  // Ensure standard equipment parser still works identically
  const swordParsed = TradeItem.parseItem(rareSword);
  assert.equal(swordParsed.itemClass, 'Two Hand Swords');
  assert.equal(swordParsed.type, 'Greatsword');
});

test('Parser handles compound PoE2 affixes without double-counting header totals and preserves unknown modifiers', () => {
  const raw = [
    'Item Class: Waystones',
    'Rarity: Rare',
    'Ashbound Labyrinth',
    'Waystone (Tier 15)',
    '--------',
    'Waystone Tier: 15',
    'Monster Level: 79',
    'Item Rarity: +45% (augmented)',
    'Monster Pack Size: +10% (augmented)',
    'Waystone Drop Chance: +125% (augmented)',
    '--------',
    'Item Level: 79',
    '--------',
    'Players in Area are 18% Delirious (enchant)',
    '30% increased Tablets found in Area (enchant)',
    '--------',
    '-7% maximum Player Resistances, 10% more Pack size, 25% more Waystones found in Area',
    'Monsters deal 17% of Damage as Extra Cold',
    'Mysterious Unknown Custom Atlas Modifiers That Should Never Be Deleted'
  ].join('\n');

  const parsed = Parser.parseWaystone(raw);
  assert.equal(parsed.tier, 15);
  assert.equal(parsed.areaLevel, 79);
  assert.equal(parsed.displayPrimaryTitle, 'Waystone (Tier 15)');
  assert.equal(parsed.displaySecondaryTitle, 'Ashbound Labyrinth');
  assert.equal(parsed.headerStats.deliriumPercent, 18);

  // Compound mod counts as 1 explicit source affix, yet decomposes into 3 effects
  assert.equal(parsed.explicitModCount, 3);
  const compound = parsed.explicitAffixes.find(a => a.isCompound);
  assert.ok(compound, 'Compound affix detected');
  assert.equal(compound.effects.length, 3);
  assert.equal(compound.effects[0].modId, 'ws_player_max_res');
  assert.equal(compound.effects[0].rollQuality.available, true);
  assert.equal(compound.effects[0].rollQuality.min, -8);
  assert.equal(compound.effects[0].rollQuality.max, -6);
  assert.equal(compound.effects[0].rollQuality.rollPercentile, 50);

  // Unknown modifier preserved intact and flagged in unknownModifiers + lowers confidence
  assert.equal(parsed.unknownModifiers.length, 1);
  assert.match(parsed.unknownModifiers[0].cleanedText, /Mysterious Unknown/);
  assert.equal(parsed.rawText, raw);

  // No fabrication of Item Quantity when absent on Waystone
  const res = Scoring.analyzeWaystone(parsed, { profileId: 'currency' });
  assert.equal(res.reward.metrics.itemQuantity, null);
  assert.ok(res.dataConfidence.score < 100);
});

test('Dangerous synergy & difficulty engines flag lethal combinations and corrupted lockouts', () => {
  const deadly = Parser.parseWaystone(Context.getSampleWaystones()[1].rawText);
  const res = Scoring.analyzeWaystone(deadly, { profileId: 'safe' });

  assert.equal(res.parsed.corrupted, true);
  assert.equal(res.difficulty.revivesResolved, 0);
  assert.equal(res.scores.riskLevel, 'Deadly');
  assert.notEqual(res.recommendation.action, 'Run Now', 'Deadly map must never receive Run Now');
  assert.ok(res.synergy.dangerSynergies.length >= 2, 'Should trigger crit+speed/proj and 0-revive/delirium synergies');
  assert.ok(res.economy.blockedActions.length >= 1, 'Corrupted must block currency craft recommendations');
  assert.equal(res.economy.marketPrice, 'Unknown');

  // Same Waystone scored under Safe Progression vs Currency Farming must differ meaningfully
  const resCurrency = Scoring.analyzeWaystone(deadly, { profileId: 'currency' });
  assert.ok(resCurrency.scores.waystoneScore > res.scores.waystoneScore, 'Currency tolerance > Safe tolerance for deadly delirious map');
});

test('Unidentified Waystone returns N/A scores cleanly without fabricated rolls', () => {
  const unid = Parser.parseWaystone(Context.getSampleWaystones()[3].rawText);
  const res = Scoring.analyzeWaystone(unid);
  assert.equal(unid.unidentified, true);
  assert.equal(res.scores.waystoneScore, null);
  assert.equal(res.scores.lootScore, null);
  assert.equal(res.scores.difficultyScore, null);
  assert.equal(res.recommendation.action, 'Identify First');
});

test('Build Compatibility separates Current Gear vs Target Build vs Generic vs Manual and detects CI/Recovery conflicts', () => {
  const deadlyRecoveryMap = Parser.parseWaystone([
    'Item Class: Waystones',
    'Rarity: Rare',
    'Hollow Echo',
    'Waystone (Tier 15)',
    '--------',
    'Waystone Tier: 15',
    '--------',
    'Players have 39% less Recovery Rate of Life and Energy Shield',
    'Area has patches of Ignited Ground',
    'Monsters deal 16% of Damage as Extra Chaos'
  ].join('\n'));

  // Generic mode must NOT invent build score
  const generic = Scoring.analyzeWaystone(deadlyRecoveryMap, { buildContext: { mode: 'generic' } });
  assert.equal(generic.buildCompat.available, false);
  assert.equal(generic.scores.buildCompatibilityScore, null);

  // Manual ES / CI profile catches Recovery & Ignited Ground conflict while Chaos Inoculation counters Extra Chaos!
  const esCi = Scoring.analyzeWaystone(deadlyRecoveryMap, {
    buildContext: {
      mode: 'manual',
      manualProfile: { label: 'CI ES Lich', defenseStyle: 'es', chaosImmune: true, recoveryReliant: true, overcapResMargin: 35, comfortTier: 16 }
    }
  });
  assert.equal(esCi.buildCompat.available, true);
  assert.ok(esCi.buildCompat.criticalConflicts.some(c => /Recovery/i.test(c.title)));
  assert.ok(esCi.buildCompat.favorableTraits.some(f => /Chaos Inoculation/i.test(f.title)));

  // Target build tag vs Current gear tag remain distinct
  const targetFit = BuildCompat.evaluateBuildCompatibility(deadlyRecoveryMap, generic.difficulty, {
    mode: 'target_build',
    buildName: 'Endgame Target CI',
    slots: { Body: { itemClass: 'Body Armours', defences: { energyShield: 500 }, mods: [] } },
    keystones: ['Chaos Inoculation']
  });
  assert.match(targetFit.sourceLabel, /Target Build/);
  assert.ok(targetFit.missingDataNotes.some(n => /Target Build/i.test(n)));
});

test('Atlas & Tablet setup separates layers cleanly and Comparison flags Tier mismatches', () => {
  const s = Context.getSampleWaystones();
  const parsedT15 = Parser.parseWaystone(s[0].rawText);
  const parsedT14 = Parser.parseWaystone(s[2].rawText);

  const setup = Scoring.evaluateAtlasAndTabletsSetup(parsedT15, {
    atlasNotableIds: ['valuable_paths', 'pathkeepers'],
    smallPackNodes: 5,
    smallRarityNodes: 2,
    tablets: [Data.PRESET_TABLETS[0], Data.PRESET_TABLETS[1]],
    liquidEmotionId: 'liquid_guilt'
  });

  assert.equal(setup.slottedCount, 2);
  assert.equal(setup.layers.atlasTree.summary.atlasPackBonus, 10);
  assert.equal(setup.layers.liquidEmotion.deliriousPercent, 9);
  assert.ok(setup.unverifiedFormulaNote.length > 20);

  const cmp = Scoring.compareWaystones([parsedT15, parsedT14], { profileId: 'sustain', sortBy: 'waystoneSustainScore' });
  assert.equal(cmp.tierMismatch, true);
  assert.deepEqual(cmp.tiersPresent, [14, 15]);
  assert.ok(cmp.bestIds.sustain);
});

test('Performance benchmark: parsing and full 10-metric analysis executes well under 100 ms', () => {
  const sample = Context.getSampleWaystones()[1].rawText;
  const start = performance.now();
  for (let i = 0; i < 50; i++) {
    const parsed = Parser.parseWaystone(sample);
    Scoring.analyzeWaystone(parsed, {
      profileId: 'currency',
      buildContext: { mode: 'manual', manualProfile: { defenseStyle: 'es', recoveryReliant: true } }
    });
  }
  const avgMs = (performance.now() - start) / 50;
  assert.ok(avgMs < 100, `Expected <100 ms per Waystone, measured ${avgMs.toFixed(2)} ms`);
});

test('Real PoE2 Ctrl+Alt+C Waystone with Monster Rarity header, multi-line Crit modifier, and inline bounds parses with 100% confidence', () => {
  const realAltCopied = [
    'Item Class: Waystones',
    'Rarity: Rare',
    'Cataclysm Sanctuary',
    'Waystone (Tier 15)',
    '--------',
    'Waystone Tier: 15',
    'Monster Level: 79',
    'Item Rarity: +13% (augmented)',
    'Monster Rarity: +18% (augmented)',
    'Monster Pack Size: +22% (augmented)',
    'Waystone Drop Chance: +85% (augmented)',
    'Revives Available: 0',
    '--------',
    'Item Level: 79',
    '--------',
    '{ Prefix Modifier "of Precision" (Tier: 1) }',
    'Monsters have 35(30-40)% increased Accuracy Rating',
    '{ Prefix Modifier "of Stunning" (Tier: 1) }',
    'Monsters have 90(90-100)% increased Stun Buildup',
    '{ Prefix Modifier "Deadly" (Tier: 1) }',
    'Monsters have 232(200-240)% increased Critical Hit Chance',
    'Monsters have +21(21-25)% Critical Damage Bonus',
    '{ Suffix Modifier "Armoured" (Tier: 1) }',
    'Monsters are Armoured',
    '{ Suffix Modifier "Insulated" (Tier: 1) }',
    'Monsters gain 18(12-25)% of maximum Life as Extra maximum Energy Shield',
    '{ Suffix Modifier "Evasive" (Tier: 1) }',
    'Monsters are Evasive',
    '--------',
    'Can be used in a Map Device, allowing you to enter a Map. Waystones can only be used once.',
    '--------',
    'Corrupted'
  ].join('\n');

  const parsed = Parser.parseWaystone(realAltCopied);
  assert.equal(parsed.unknownModifiers.length, 0, 'Instructional line and Monster Rarity header must NOT be unknown modifiers');
  assert.equal(parsed.headerStats.monsterRarity, 18);
  assert.equal(parsed.prefixCount, 3, 'Must count 3 Prefixes instead of 0');
  assert.equal(parsed.suffixCount, 3, 'Must count 3 Suffixes instead of 0');

  // Second line of Deadly Crit must stay in Prefix (same Ctrl+Alt+C block), NOT leak into Implicits
  const implicits = parsed.sourceAffixes.filter(a => a.affixType === 'implicit');
  assert.equal(implicits.length, 0, 'Multi-line Crit Damage Bonus must not leak into Implicits');

  // Inline client roll bounds (90-100) and (12-25) must produce real Roll Quality percentiles
  const stun = parsed.allEffects.find(e => e.modId === 'ws_monster_stun_buildup');
  assert.equal(stun.rollQuality.available, true);
  assert.equal(stun.rollQuality.rollPercentile, 0);
  const es = parsed.allEffects.find(e => e.modId === 'ws_monster_life_as_es');
  assert.equal(es.rollQuality.available, true);
  assert.equal(es.rollQuality.rollPercentile, 46);

  const res = Scoring.analyzeWaystone(parsed, { profileId: 'balanced' });
  assert.equal(res.reward.metrics.monsterRarity, 18);
  assert.ok(res.difficulty.subScores.crowdDensityPressure > 0, 'Header Pack Size +22% must contribute to Crowd & Density axis');
  assert.equal(res.dataConfidence.score, 100, 'All modifiers, Monster Rarity, and headers verified cleanly at 100%');
});

test('Waystone storage normalizes corrupted data and parser supports Conquerors Tier X Waystone headers without Item Class', () => {
  const Storage = require('../src/waystone-storage');
  const prevStorage = global.localStorage;
  try {
    global.localStorage = {
      getItem: k => {
        if (k === 'poe2-waystone-settings-v1') return JSON.stringify({ setup: null, manualProfile: null, customWeights: 'bad' });
        if (k === 'poe2-waystone-history-v1') return JSON.stringify([null, { bad: true }, { id: 'ok', rawText: 'Waystone (Tier 15)' }]);
        if (k === 'poe2-waystone-compare-v1') return JSON.stringify('not-an-array');
        return null;
      },
      setItem: () => {}
    };
    const settings = Storage.loadSettings();
    assert.ok(Array.isArray(settings.setup.atlasNotableIds));
    assert.ok(Array.isArray(settings.setup.tablets));
    assert.equal(typeof settings.customWeights.loot, 'number');
    assert.equal(Storage.loadHistory().length, 1);
    assert.deepEqual(Storage.loadCompareList(), []);
  } finally {
    global.localStorage = prevStorage;
  }

  const tierPrefixSnippet = [
    'Rarity: Magic',
    'Tier 14 Waystone',
    '--------',
    '60% increased Waystones found in Area'
  ].join('\n');
  assert.equal(Parser.isWaystoneText(tierPrefixSnippet), true);
  const parsed = Parser.parseWaystone(tierPrefixSnippet);
  assert.equal(parsed.tier, 14);
});

test('10-mod Corrupted T15 Waystone with 36% Rarity achieves S-tier market value and strong Currency/Farm score while preserving Deadly risk warnings', () => {
  const tenModRaw = [
    'Item Class: Waystones',
    'Rarity: Rare',
    'Mirage Vortex',
    'Waystone (Tier 15)',
    '--------',
    'Waystone Tier: 15',
    'Monster Level: 79',
    'Item Rarity: +36% (augmented)',
    'Monster Rarity: +22% (augmented)',
    'Monster Pack Size: +28% (augmented)',
    'Rare Monsters: +44% (augmented)',
    'Waystone Drop Chance: +210% (augmented)',
    'Revives Available: 0',
    '--------',
    'Item Level: 79',
    '--------',
    '36% increased Rarity of Items found in Map',
    '28% increased Pack Size in Map',
    'Map has 44% increased number of Rare Monsters',
    '210% increased Quantity of Waystones found in Map',
    'Monsters in Area have 22% increased Rarity',
    'Monsters deal 17% of Damage as Extra Cold',
    'Monsters have 14% increased Attack, Cast and Movement Speed',
    'Monsters have 215% increased Critical Hit Chance',
    '-7% maximum Player Resistances',
    'Map is overrun by the Abyssal',
    '--------',
    'Corrupted'
  ].join('\n');

  const parsed = Parser.parseWaystone(tenModRaw);
  assert.equal(parsed.explicitModCount, 10);
  const resCurrency = Scoring.analyzeWaystone(parsed, { profileId: 'currency' });
  const resSafe = Scoring.analyzeWaystone(parsed, { profileId: 'safe' });

  assert.ok(resCurrency.scores.lootScore >= 75, `Expected Loot >= 75, got ${resCurrency.scores.lootScore}`);
  assert.ok(resCurrency.scores.waystoneScore >= 75, `Expected Currency WaystoneScore >= 75, got ${resCurrency.scores.waystoneScore}`);
  assert.ok(['S', 'S+'].includes(resCurrency.valueTier.grade), `Expected S or S+ value tier, got ${resCurrency.valueTier.grade}`);
  assert.ok(resCurrency.valueTier.stashRegex.includes('tier: 1[56]'));
  assert.equal(resCurrency.scores.riskLevel, 'Deadly');
  assert.notEqual(resCurrency.recommendation.action, 'High-Risk Skip / Store');
  assert.notEqual(resCurrency.recommendation.action, 'Reroll Recommended');
  assert.ok(resSafe.scores.waystoneScore < resCurrency.scores.waystoneScore - 20);
});
