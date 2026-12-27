const test = require('node:test');
const assert = require('node:assert/strict');

const UC = require('../src/upgrade-context');
const CMP = require('../src/upgrade-comparison');
const COMPAT = require('../src/upgrade-compatibility');
const QB = require('../src/upgrade-query-builder');
const RANK = require('../src/upgrade-ranking');
const { createTradeClient } = require('../src/trade');

const GREATSWORD_CURRENT = `
Item Class: Two Hand Swords
Rarity: Rare
Entropy Razor
Greatsword
--------
Physical Damage: 180-310
Attacks per Second: 1.45
Critical Hit Chance: 6.50%
--------
Requires: Level 72, 114 Str, 76 Dex
Item Level: 80
--------
{ Prefix Modifier }
110% increased Physical Damage (Local)
22% increased Attack Speed (Local)
+45 to Strength
+32% to Fire Resistance
`;

const GREATSWORD_CANDIDATE_BETTER = `
Item Class: Two Hand Swords
Rarity: Rare
Apocalypse Edge
Greatsword
--------
Physical Damage: 255-430
Attacks per Second: 1.50
Critical Hit Chance: 6.80%
--------
Requires: Level 78, 122 Str, 76 Dex
Item Level: 82
--------
+48 to Strength
+36% to Fire Resistance
+4 to Level of all Attack Skills
Socketed Rune: Iron Rune
Bonded: 10% increased Area of Effect while Empowered (bonded)
Gain 15% more Damage against Low Life Enemies
`;

const MOD_ONLY_TARGET = UC.normalizeItem({
  id: 'moba-w1',
  slot: 'Weapon 1',
  baseType: 'Greatsword',
  itemClass: 'Two Hand Swords',
  rarity: 'rare',
  defences: {},
  offence: {},
  mods: [
    '150% increased Physical Damage',
    '20% increased Attack Speed',
    '+4 to Level of all Attack Skills',
    '+30 to Strength'
  ]
}, 'target', 'Weapon 1');

const CRAFT_BASE_TARGET = {
  id: 'target-base',
  slot: 'Weapon 1',
  baseType: 'Greatsword',
  itemClass: 'Two Hand Swords',
  rarity: 'rare',
  isBaseOnly: true,
  modifiers: { implicit: [], explicit: [], crafted: [], fractured: [], desecrated: [], enchant: [], rune: [], bonded: [], target: [] },
  mods: []
};

test('1-6. Baseline guards, target data quality (modifier-only vs craft-base vs complete) & unknown DPS transparency', () => {
  // 1 & 2. Missing current gear forces Target Match and blocks Direct Upgrade
  const sess = UC.createUpgradeSession({ selectedSlot: 'Weapon 1', searchMode: 'direct', currentGear: {} });
  assert.equal(sess.searchMode, 'target');
  const propNoCur = QB.buildUpgradeTradeProposal({ slotKey: 'Weapon 1', searchMode: 'direct', currentItem: null, targetItem: MOD_ONLY_TARGET });
  assert.equal(propNoCur.preview.baselineMissing, true);

  // 3. Valid current weapon import parses properties & mods cleanly
  const cur = UC.normalizeItem(GREATSWORD_CURRENT, 'current', 'Weapon 1');
  assert.ok(cur.offence.physDps > 300);
  assert.equal(cur.offence.attacksPerSecond, 1.45);
  assert.equal(UC.classifyItemDataQuality(cur).state, 'complete');

  // 5 & 6. Modifier-only Target (e.g. Mobalytics) does NOT fabricate BaseType DPS; Craft Base stays distinct
  assert.equal(UC.classifyItemDataQuality(MOD_ONLY_TARGET).state, 'modifier_only');
  assert.equal(UC.classifyItemDataQuality(CRAFT_BASE_TARGET).state, 'craft_base');

  const cand = UC.normalizeItem(GREATSWORD_CANDIDATE_BETTER, 'candidate', 'Weapon 1');
  const cmpModTarget = CMP.compareThreeWay(null, cand, MOD_ONLY_TARGET);
  assert.equal(cmpModTarget.targetDataQuality.state, 'modifier_only');
  assert.equal(cmpModTarget.targetCoverage.available, true);
  assert.ok(cmpModTarget.targetCoverage.matchedCount >= 1);
  assert.ok(cmpModTarget.targetCoverage.summaryText.includes('target effects matched'));
  // Unverified mods MUST NOT fail coverage blindly without reporting unverifiable count
  assert.equal(typeof cmpModTarget.targetCoverage.unverifiableCount, 'number');

  const cmpBase = CMP.compareThreeWay(null, cand, CRAFT_BASE_TARGET);
  assert.equal(cmpBase.targetDataQuality.state, 'craft_base');
  assert.equal(cmpBase.targetCoverage.available, false);
  assert.equal(cmpBase.targetCoverage.ratio, null);
});

test('7-10 & 16 & 18. Compatibility engine separation (Current vs Target), Giant Blood, class detection & warning deduplication', () => {
  const cur2H = UC.normalizeItem(GREATSWORD_CURRENT, 'current', 'Weapon 1');
  const second2H = UC.normalizeItem({ slot: 'Weapon 2', baseType: 'Greatsword', itemClass: 'Two Hand Swords', rarity: 'rare', mods: ['+40 to Strength'] }, 'candidate', 'Weapon 2');
  const shield = UC.normalizeItem({ slot: 'Weapon 2', baseType: 'Tower Shield', itemClass: 'Shields', rarity: 'rare', mods: ['+80 to maximum Life'] }, 'candidate', 'Weapon 2');
  const wand = UC.normalizeItem({ slot: 'Weapon 2', baseType: 'Attuned Wand', itemClass: 'Wands', rarity: 'rare', mods: [] }, 'candidate', 'Weapon 2');

  // 9 & 10. Current Gear empty -> Current compatibility is 'unknown', Target 2H blocks Target compatibility cleanly without pretending user has 2H equipped
  const unknownCurVsShield = COMPAT.evaluateCompatibility({
    slotKey: 'Weapon 2',
    searchMode: 'budget',
    candidateItem: shield,
    comparison: CMP.compareThreeWay(null, shield, null),
    allCurrentGear: {}, // NO current gear!
    buildContext: { keystones: [], targetPrimaryMap: { 'Weapon 1': cur2H } }
  });
  assert.equal(unknownCurVsShield.currentCompatibility.state, 'unknown');
  assert.equal(unknownCurVsShield.targetCompatibility.state, 'known_conflict');
  // In Budget mode without Current Gear, valid Shield is NOT hard-blocked as incompatible by target-only pairing!
  assert.notEqual(unknownCurVsShield.state, 'known_conflict');

  // In Target Match mode, target conflict becomes known_conflict, strictly deduplicated
  const targetModeConflict = COMPAT.evaluateCompatibility({
    slotKey: 'Weapon 2',
    searchMode: 'target',
    candidateItem: shield,
    comparison: CMP.compareThreeWay(null, shield, null),
    allCurrentGear: {},
    buildContext: { keystones: [], targetPrimaryMap: { 'Weapon 1': cur2H } }
  });
  assert.equal(targetModeConflict.state, 'known_conflict');
  // 16. Warning deduplication: 2h_blocks_offhand appears ONLY ONCE even if checked across contexts
  assert.equal(targetModeConflict.conflicts.filter(c => c.code === '2h_blocks_offhand').length, 1);

  // 8. Valid 2H off-hand with Giant's Blood
  const giantsOk = COMPAT.evaluateCompatibility({
    slotKey: 'Weapon 2',
    searchMode: 'direct',
    candidateItem: second2H,
    comparison: CMP.compareThreeWay(null, second2H, null),
    allCurrentGear: { 'Weapon 1': cur2H },
    buildContext: { keystones: ["Giant's Blood"] },
    characterContext: { level: 90, str: 400, dex: 150, int: 100 }
  });
  assert.equal(giantsOk.state, 'verified_compatible');

  // 7. Invalid weapon class (Bow on Boots) -> wrong_slot_class conflict
  const bow = UC.normalizeItem({ slot: 'Boots', baseType: 'Gemini Bow', itemClass: 'Bows', rarity: 'rare' }, 'candidate', 'Boots');
  const wrongClass = COMPAT.evaluateCompatibility({ slotKey: 'Boots', candidateItem: bow, comparison: CMP.compareThreeWay(null, bow, null) });
  assert.equal(wrongClass.state, 'known_conflict');
  assert.ok(wrongClass.conflicts.some(c => c.code === 'wrong_slot_class'));

  // 18. Current equipment progress calculation respects occupied off-hand under 2H without Giant's Blood
  const progNoGB = UC.countCurrentGearProgress({ 'Weapon 1': cur2H }, false);
  assert.equal(progNoGB.offhandOccupiedBy2H, true);
  assert.equal(progNoGB.recorded, 1);
  assert.equal(progNoGB.total, 9);

  const progWithGB = UC.countCurrentGearProgress({ 'Weapon 1': cur2H }, true);
  assert.equal(progWithGB.offhandOccupiedBy2H, false);
  assert.equal(progWithGB.total, 10);

  // PoE2 real Trade API pipe-markup properties ([Sword|Two Hand Sword], [ElementalDamage|Elemental] Damage, [Critical|Critical Hit] Chance)
  const listedLongsword = UC.normalizeTradeListing({
    id: 'ls-1', amount: 1, currencyId: 'divine', currency: 'Divine Orb', type: 'Regalia Longsword',
    properties: [
      { name: '[Sword|Two Hand Sword]', values: [] },
      { name: '[Physical] Damage', values: [['63-104', 0]] },
      { name: '[ElementalDamage|Elemental] Damage', values: [['110-167', 5]] },
      { name: '[Critical|Critical Hit] Chance', values: [['5.00%', 0]] },
      { name: 'Attacks per Second', values: [['1.25', 0]] }
    ]
  }, 'Weapon 1', 'weapon.twosword');
  assert.equal(listedLongsword.itemClass, 'Two Hand Swords');
  assert.equal(listedLongsword.offence.critChance, 5);
  assert.ok(listedLongsword.offence.eleDps > 150);

  // Trade property weapon-class extraction ensures 'Two Handed Sword' or 'Shield' never becomes unknown_class
  const listedShield = UC.normalizeTradeListing({
    id: 'sh-1', amount: 5, currencyId: 'exalted', type: 'Bastion',
    properties: [{ name: 'Shield', values: [] }, { name: 'Armour', values: [['320', 1]] }]
  }, 'Weapon 2', 'armour.shield');
  assert.equal(listedShield.itemClass, 'Shields');
  assert.notEqual(COMPAT.evaluateCompatibility({ slotKey: 'Weapon 2', candidateItem: listedShield, comparison: CMP.compareThreeWay(null, listedShield, null) }).state, 'known_conflict');
});

test('11-15 & 17. Query relevance, Trade mapping vs local, score suppression on incompatible & strict tier ranking', () => {
  // Trade category resolves 'Two Handed Swords' cleanly (no generic 'weapon' leak!)
  assert.equal(QB.resolveEquipmentTradeCategory('Weapon 1', { itemClass: 'Two Handed Swords', baseType: 'Greatsword' }), 'weapon.twosword');
  assert.equal(QB.resolveEquipmentTradeCategory('Weapon 2', { itemClass: 'Crest Shields', baseType: 'Oaksworn Crest Shield' }), 'armour.shield');

  // Attack Skill Level maps to verified explicit.stat_3035140377; physDps without min is missingValueFilters (NOT unsupportedFilters); generic skillLevel is unsupportedFilters!
  const prop = QB.buildUpgradeTradeProposal({
    slotKey: 'Weapon 1',
    searchMode: 'target',
    targetItem: MOD_ONLY_TARGET,
    priorities: [
      { key: 'physDps', requirementKind: 'soft', min: null },
      { key: 'attackSkillLevel', requirementKind: 'soft', min: 4 },
      { key: 'skillLevel', requirementKind: 'soft', min: 2 }
    ]
  });
  assert.equal(prop.preview.serverSupportedFilters.some(f => f.key === 'attackSkillLevel'), true);
  assert.equal(prop.preview.missingValueFilters.some(f => f.key === 'physDps'), true);
  assert.equal(prop.preview.unsupportedFilters.some(u => u.key === 'skillLevel'), true);
  assert.equal(prop.preview.unsupportedFilters.some(u => u.key === 'physDps'), false);

  // Broad query with zero active server criteria triggers queryRelevance advisory
  const broadProp = QB.buildUpgradeTradeProposal({ slotKey: 'Weapon 1', searchMode: 'budget', priorities: [{ key: 'physDps', requirementKind: 'soft', min: null }] });
  assert.equal(broadProp.queryRelevance.level, 'broad_unfiltered');
  assert.ok(broadProp.queryRelevance.warning.length > 0);

  // 11 & 12. Ranking & Score Integrity: incompatible candidate MUST have preferenceScore === null and rank strictly last!
  const cur = UC.normalizeItem(GREATSWORD_CURRENT, 'current', 'Weapon 1');
  const validHigh = UC.normalizeItem(GREATSWORD_CANDIDATE_BETTER, 'candidate', 'Weapon 1');
  const validWeak = UC.normalizeItem({
    id: 'weak-sword', amount: 1, currencyId: 'exalted', type: 'Greatsword', itemClass: 'Two Hand Swords',
    properties: [{ name: 'Physical Damage', values: [['60-100', 0]] }, { name: 'Attacks per Second', values: [['1.20', 0]] }],
    requirements: [{ name: 'Level', values: [['15', 0]] }],
    mods: []
  }, 'candidate', 'Weapon 1');
  const wrongClassBad = UC.normalizeItem({
    id: 'bad-axe', amount: 2, currencyId: 'exalted', type: 'Greataxe', itemClass: 'Two Hand Axes',
    properties: [{ name: 'Physical Damage', values: [['300-500', 1]] }, { name: 'Attacks per Second', values: [['1.40', 0]] }],
    mods: [{ text: '+60 to Strength', kind: 'explicit' }, { text: '+40% to Fire Resistance', kind: 'explicit' }]
  }, 'candidate', 'Boots');

  const evValid = RANK.evaluateCandidate({
    slotKey: 'Weapon 1', searchMode: 'direct', currentItem: cur, targetItem: MOD_ONLY_TARGET, candidateItem: validHigh,
    priorities: [{ key: 'physDps', requirementKind: 'soft' }, { key: 'attackSkillLevel', requirementKind: 'soft', min: 4 }],
    characterContext: { level: 90, str: 300, dex: 150, int: 100 }
  });
  const evWeak = RANK.evaluateCandidate({
    slotKey: 'Weapon 1', searchMode: 'direct', currentItem: cur, targetItem: MOD_ONLY_TARGET, candidateItem: validWeak,
    priorities: [{ key: 'physDps', requirementKind: 'soft' }, { key: 'attackSkillLevel', requirementKind: 'soft', min: 4 }],
    characterContext: { level: 90, str: 300, dex: 150, int: 100 }
  });
  const evIncompat = RANK.evaluateCandidate({
    slotKey: 'Boots', searchMode: 'custom', candidateItem: wrongClassBad,
    priorities: [{ key: 'str', requirementKind: 'soft', min: 40 }, { key: 'fireRes', requirementKind: 'soft', min: 30 }]
  });

  // CRITICAL V3 RULE: Incompatible item MUST NOT display pseudo-score like 65/100!
  assert.equal(evIncompat.classification, 'incompatible');
  assert.equal(evIncompat.preferenceScore, null);
  assert.equal(evIncompat.rankTier, 4);

  const ranked = RANK.sortEvaluatedCandidates([evIncompat, evWeak, evValid], 'default');
  assert.equal(ranked[0].candidate.id, validHigh.id);
  assert.equal(ranked[ranked.length - 1].candidate.id, 'bad-axe');

  // 17. Multi-currency budget transparency
  const divListing = UC.normalizeItem({ id: 'div-1', amount: 1, currencyId: 'divine', currency: 'Divine Orb', type: 'Greatsword' }, 'candidate', 'Weapon 1');
  const unknownRate = RANK.evaluateBudget(divListing, { amount: 50, currency: 'exalted' });
  assert.equal(unknownRate.withinBudget, null);
  assert.equal(unknownRate.currencyName, 'Divine Orb');
});

test('19-23 & Trade Client: UI error cleanup, stale guard & Trade 429 / Abort / Pagination contracts', async () => {
  const { formatUserError } = require('../src/upgrade-finder-ui');
  const cleanedIpcErr = formatUserError("Error invoking remote method 'upgrade:parse-item': Error: Could not read PoE 2 item text.", 'paste');
  assert.equal(cleanedIpcErr.includes('Error invoking remote method'), false);
  assert.match(cleanedIpcErr, /Ctrl\+C/i);

  let mode = 'ok';
  const client = createTradeClient(async (url) => {
    if (mode === '429') return new Response('', { status: 429, headers: { 'Retry-After': '10' } });
    if (url.includes('/search/')) return Response.json({ id: 'upg-v3', result: ['id-1'], total: 1 });
    return Response.json({
      result: [{
        id: 'id-1',
        item: {
          name: 'Dusk Saw', typeLine: 'Greatsword', ilvl: 82, frameType: 2,
          icon: 'https://web.poecdn.com/test2.png',
          properties: [{ name: 'Two Handed Sword', values: [] }, { name: 'Physical Damage', values: [['260-420', 1]] }, { name: 'Attacks per Second', values: [['1.45', 0]] }],
          explicitMods: ['+4 to Level of all Attack Skills']
        },
        listing: { price: { amount: 1, currency: 'divine' }, account: { name: 'seller_v3' } }
      }]
    });
  }, 'Upgrade Finder V3 Test');

  const okRes = await client.searchUpgradeQuery({ query: { status: { option: 'available' }, stats: [] }, sort: { price: 'asc' } }, 'Standard');
  assert.equal(okRes.ok, true);
  const norm = UC.normalizeTradeListing(okRes.listings[0], 'Weapon 1', 'weapon.twosword');
  assert.equal(norm.itemClass, 'Two Hand Swords');
  assert.equal(norm.listingMeta.currencyName, 'Divine Orb');
  assert.ok(norm.offence.physDps > 450);

  const ac = new AbortController();
  ac.abort();
  await assert.rejects(() => client.searchUpgradeQuery({ query: { status: { option: 'available' } } }, 'Standard', ac.signal));

  mode = '429';
  const rlRes = await client.searchUpgradeQuery({ query: { status: { option: 'available' } } }, 'Standard');
  assert.equal(rlRes.ok, false);
});

test('V4 Exact Search Scope, Target Modifiers, Unique Identity & Intent Independence (15 scenarios)', () => {
  const TARGET_GS = UC.normalizeItem({
    slot: 'Weapon 1',
    name: 'Entropy Razor',
    baseType: 'Greatsword',
    itemClass: 'Two Hand Swords',
    rarity: 'rare',
    mods: [
      '+4 to Level of all Melee Skills',
      '45% increased Physical Damage',
      'Adds 18 to 34 Physical Damage',
      '22% increased Attack Speed',
      'Leeches 5% of Physical Damage as Life',
      '+140 to Accuracy Rating',
      'Gain 2 Rage on Hit with Attacks'
    ]
  }, 'target', 'Weapon 1');

  // 1 & 2. Default session locks Exact BaseType (Greatsword) without opening Advanced settings
  const sessV4 = UC.createUpgradeSession({ selectedSlot: 'Weapon 1', targetBuildName: 'Master Yi' });
  assert.equal(sessV4.searchScope, 'exact_target');
  assert.equal(sessV4.hardConstraints.requireBaseType, true);

  const exactProp = QB.buildUpgradeTradeProposal({
    slotKey: 'Weapon 1',
    searchScope: sessV4.searchScope,
    searchIntent: 'find_target',
    targetItem: TARGET_GS,
    budget: { amount: 20, currency: 'divine', source: 'user' }
  });
  assert.equal(exactProp.query.type, 'Greatsword');
  assert.equal(exactProp.query.filters.type_filters.filters.category.option, 'weapon.twosword');
  assert.equal(exactProp.preview.scopeLabel, 'Greatsword Only');
  assert.equal(exactProp.preview.contextualCtaLabel, 'Search Greatsword');

  // 8. Switching intent to find_craft_base or changing budget MUST NOT drop exact Greatsword BaseType!
  const craftProp = QB.buildUpgradeTradeProposal({
    slotKey: 'Weapon 1',
    searchScope: 'exact_target',
    searchIntent: 'find_craft_base',
    targetItem: TARGET_GS,
    budget: { amount: 5, currency: 'divine', source: 'user' }
  });
  assert.equal(craftProp.query.type, 'Greatsword');
  assert.equal(craftProp.preview.searchPurpose, 'craft');

  // 3 & 4. Strict local scope validation rejects Tyrant Blade / Balanced Longsword from Exact Greatsword Results!
  const gsCand = UC.normalizeItem({
    id: 'l-gs', baseType: 'Greatsword', itemClass: 'Two Hand Swords', rarity: 'rare',
    mods: ['+4 to Level of all Melee Skills', '60% increased Physical Damage'],
    listingMeta: { amount: 12, currencyId: 'divine', priceCurrency: 'divine' }
  }, 'candidate', 'Weapon 1');
  const tyrantCand = UC.normalizeItem({
    id: 'l-tyr', baseType: 'Tyrant Blade', itemClass: 'Two Hand Swords', rarity: 'rare',
    mods: ['+4 to Level of all Melee Skills', '90% increased Physical Damage'],
    listingMeta: { amount: 8, currencyId: 'divine', priceCurrency: 'divine' }
  }, 'candidate', 'Weapon 1');
  const longCand = UC.normalizeItem({
    id: 'l-long', baseType: 'Balanced Longsword', itemClass: 'Two Hand Swords', rarity: 'rare',
    mods: ['+3 to Level of all Melee Skills'],
    listingMeta: { amount: 6, currencyId: 'divine', priceCurrency: 'divine' }
  }, 'candidate', 'Weapon 1');

  const evaluatedMix = [gsCand, tyrantCand, longCand].map(c => RANK.evaluateCandidate({
    slotKey: 'Weapon 1',
    searchScope: 'exact_target',
    expectedBaseType: 'Greatsword',
    targetItem: TARGET_GS,
    candidateItem: c
  }));
  const scopedExact = RANK.filterCandidatesByScope(evaluatedMix, { searchScope: 'exact_target', expectedBaseType: 'Greatsword' });
  assert.equal(scopedExact.matched.length, 1);
  assert.equal(scopedExact.matched[0].candidate.baseType, 'Greatsword');
  assert.equal(scopedExact.excluded.length, 2);

  // 4b. When 0 exact Greatswords exist, propose manual alternatives button instead of auto-expanding
  const emptyExactScope = RANK.filterCandidatesByScope(
    evaluatedMix.filter(e => e.candidate.baseType !== 'Greatsword'),
    { searchScope: 'exact_target', expectedBaseType: 'Greatsword' }
  );
  assert.equal(emptyExactScope.matched.length, 0);
  const broad = QB.suggestBroadeningOptions(exactProp, { searchScope: 'exact_target', budget: { amount: 20, currency: 'divine' } });
  assert.ok(broad.some(o => o.id === 'search_alternatives' && o.patch.searchScope === 'compatible_alternatives'));

  // 5. Alternatives scope accepts all compatible 2H swords and clears query.type
  const altProp = QB.buildUpgradeTradeProposal({
    slotKey: 'Weapon 1',
    searchScope: 'compatible_alternatives',
    searchIntent: 'find_target',
    targetItem: TARGET_GS
  });
  assert.equal(altProp.query.type, undefined);
  assert.equal(altProp.query.filters.type_filters.filters.category.option, 'weapon.twosword');
  const scopedAlts = RANK.filterCandidatesByScope(evaluatedMix, { searchScope: 'compatible_alternatives' });
  assert.equal(scopedAlts.matched.length, 3);

  // 6. Exact Unique Search (Headhunter)
  const HEADHUNTER = UC.normalizeItem({
    slot: 'Belt', name: 'Headhunter', baseType: 'Heavy Belt', rarity: 'unique', itemClass: 'Belts',
    mods: ['+40 to Strength']
  }, 'target', 'Belt');
  const uniqueProp = QB.buildUpgradeTradeProposal({ slotKey: 'Belt', searchScope: 'exact_target', searchIntent: 'find_target', targetItem: HEADHUNTER });
  assert.equal(uniqueProp.query.name, 'Headhunter');
  assert.equal(uniqueProp.query.type, 'Heavy Belt');
  assert.equal(uniqueProp.query.filters.type_filters.filters.rarity.option, 'unique');
  const rareBelt = UC.normalizeItem({ id: 'b1', name: 'Soul Cord', baseType: 'Heavy Belt', rarity: 'rare', itemClass: 'Belts' }, 'candidate', 'Belt');
  const hhCand = UC.normalizeItem({ id: 'b2', name: 'Headhunter', baseType: 'Heavy Belt', rarity: 'unique', itemClass: 'Belts' }, 'candidate', 'Belt');
  assert.equal(RANK.validateCandidateScopeMatch(rareBelt, { searchScope: 'exact_target', expectedUniqueName: 'Headhunter', expectedBaseType: 'Heavy Belt' }).excludedByExactScope, true);
  assert.equal(RANK.validateCandidateScopeMatch(hhCand, { searchScope: 'exact_target', expectedUniqueName: 'Headhunter', expectedBaseType: 'Heavy Belt' }).matchesExactScope, true);

  // 7, 9, 15. Direct Target Modifier Selections -> real Trade Stat IDs + required/preferred + min/max + unmapped transparency
  const modSels = QB.buildTargetModifierSelections(TARGET_GS, 'Weapon 1');
  assert.equal(modSels.length, 7);
  const meleeSel = modSels.find(m => m.metricKey === 'meleeSkillLevel');
  const physSel = modSels.find(m => m.metricKey === 'incPhysDmg');
  const apsSel = modSels.find(m => m.metricKey === 'attackSpeed');
  const accSel = modSels.find(m => m.metricKey === 'accuracy');
  const rageSel = modSels.find(m => /Rage on Hit/i.test(m.rawText));
  assert.equal(meleeSel.tradeStatId, 'explicit.stat_9187492');
  assert.equal(physSel.tradeStatId, 'explicit.stat_1509134228');
  assert.equal(apsSel.tradeStatId, 'explicit.stat_210067635');
  assert.equal(accSel.tradeStatId, 'explicit.stat_691932474');
  assert.equal(rageSel.tradeMappingAvailable, false);

  meleeSel.selected = true; meleeSel.minValue = 4; meleeSel.requirementKind = 'required';
  physSel.selected = true; physSel.minValue = 45; physSel.requirementKind = 'preferred';
  rageSel.selected = true;

  const modSearchProp = QB.buildUpgradeTradeProposal({
    slotKey: 'Weapon 1',
    searchScope: 'exact_target',
    searchIntent: 'match_target_mods',
    targetItem: TARGET_GS,
    targetModifierSelections: modSels
  });
  assert.equal(modSearchProp.query.type, 'Greatsword');
  assert.deepEqual(modSearchProp.preview.statAndFilters, [{ id: 'explicit.stat_9187492', value: { min: 4 } }]);
  assert.deepEqual(modSearchProp.preview.statCountFilters, [{ id: 'explicit.stat_1509134228', value: { min: 45 } }]);
  assert.equal(modSearchProp.preview.unsupportedFilters.length, 1);

  // 10 & 11. Numerical target threshold >= target (45% target vs 60% candidate = meets_threshold), and no repeated 'No current item' in row explanations
  const cmpHigher = CMP.compareThreeWay(null, gsCand, TARGET_GS);
  const physMatch = cmpHigher.tarVsCand.matched.find(m => /increased physical damage/i.test(m.base.raw));
  assert.equal(physMatch.state, 'meets_threshold');
  assert.equal(evaluatedMix[0].explanations.some(e => /No current item is entered for this slot/i.test(e.text)), false);

  // 12 & 13. Custom Type Search filters strictly to custom BaseType
  const customProp = QB.buildUpgradeTradeProposal({
    slotKey: 'Weapon 1',
    searchScope: 'custom_type',
    searchIntent: 'custom',
    customTypeFilter: { baseType: 'Tyrant Blade' },
    targetItem: TARGET_GS
  });
  assert.equal(customProp.query.type, 'Tyrant Blade');
  assert.equal(RANK.validateCandidateScopeMatch(tyrantCand, { searchScope: 'custom_type', expectedBaseType: 'Tyrant Blade' }).matchesExactScope, true);
});

test('V5 Semantic Stat Aggregation, Local/Global Isolation, Duplicate Prevention & 1-to-1 Source Matching (Section 19)', () => {
  const TAR_SEM = UC.normalizeItem({
    slot: 'Weapon 1',
    name: 'Entropy Razor',
    baseType: 'Greatsword',
    itemClass: 'Two Hand Swords',
    rarity: 'rare',
    modifiers: {
      implicit: [],
      desecrated: ['44% increased Physical Damage'],
      explicit: [
        '65% increased Physical Damage',
        '+4 to Level of all Melee Skills',
        '30% increased Physical Damage while on Full Life',
        '15% more Physical Damage'
      ],
      fractured: [], crafted: [], enchant: [], rune: [], bonded: []
    }
  }, 'target', 'Weapon 1');

  const CAND_SEM = UC.normalizeItem({
    id: 'cand-sem-162',
    baseType: 'Greatsword',
    itemClass: 'Two Hand Swords',
    rarity: 'rare',
    modifiers: {
      explicit: [
        '126% increased Physical Damage',
        '36% increased Physical Damage',
        '+4 to Level of all Melee Skills'
      ]
    },
    listingMeta: { amount: 25, currencyId: 'divine', priceCurrency: 'divine' }
  }, 'candidate', 'Weapon 1');

  // 1-4. Semantic Aggregation: 44% Desecrated + 65% Explicit = 109% vs 126% + 36% = 162% (+53%)
  // While conditional ("while on Full Life") and More ("15% more") stay strictly isolated!
  const cmpSem = CMP.compareThreeWay(null, CAND_SEM, TAR_SEM);
  const physLocalRow = cmpSem.semanticComparison.rows.find(r => r.semanticGroupId === 'incPhysDmg|increased|local|uncond');
  assert.ok(physLocalRow, 'Expected local incPhysDmg semantic group');
  assert.equal(physLocalRow.targetValue, 109);
  assert.equal(physLocalRow.candidateValue, 162);
  assert.equal(physLocalRow.deltaVsTarget, 53);
  assert.equal(physLocalRow.state, 'exceeds_target');
  assert.equal(physLocalRow.targetContributors.length, 2);
  assert.equal(physLocalRow.candidateContributors.length, 2);

  // Check More and Conditional did NOT enter target 109%
  assert.equal(cmpSem.profiles.target.conditionalMods.length, 2);

  // 5. Local vs Global separation: Global weapon/ring mod does NOT merge with Local weapon mod
  const RING_GLOBAL = UC.normalizeItem({
    slot: 'Ring 1',
    baseType: 'Iron Ring',
    itemClass: 'Rings',
    rarity: 'rare',
    modifiers: { explicit: ['30% increased Physical Damage'] }
  }, 'candidate', 'Ring 1');
  const ringProf = CMP.extractItemProfile(RING_GLOBAL);
  assert.ok(ringProf.semanticGroups['incPhysDmg|increased|global|uncond']);
  assert.equal(ringProf.semanticGroups['incPhysDmg|increased|local|uncond'], undefined);

  // 6 & 7. Grouped Target Stats + Duplicate Query Stat Prevention + Unsupported Source Restriction Warning
  const grouped = QB.buildGroupedTargetModifierSelections(TAR_SEM, 'Weapon 1');
  const physGrp = grouped.find(g => g.semanticGroupId === 'incPhysDmg|increased|local|uncond');
  assert.ok(physGrp);
  assert.equal(physGrp.totalTargetValue, 109);
  assert.equal(physGrp.children.length, 2);

  // Even when selecting in source mode with BOTH Desecrated + Explicit children checked, stat_1509134228 is sent ONLY ONCE!
  physGrp.selectionMode = 'source';
  physGrp.selected = true;
  physGrp.minValue = 109;
  physGrp.children[0].selected = true; // 44% Desecrated
  physGrp.children[1].selected = true; // 65% Explicit
  const propDupCheck = QB.buildUpgradeTradeProposal({
    slotKey: 'Weapon 1',
    searchScope: 'exact_target',
    searchIntent: 'match_target_mods',
    targetItem: TAR_SEM,
    groupedTargetSelections: grouped,
    targetModifierSelections: QB.buildTargetModifierSelections(TAR_SEM, 'Weapon 1').map(m => ({ ...m, selected: true }))
  });
  const allStatIdsSent = [
    ...(propDupCheck.preview.statAndFilters || []).map(f => f.id),
    ...(propDupCheck.preview.statCountFilters || []).map(f => f.id)
  ];
  assert.equal(allStatIdsSent.filter(id => id === 'explicit.stat_1509134228').length, 1);
  assert.ok(propDupCheck.preview.duplicateStatIdsPrevented >= 1);
  assert.ok(propDupCheck.preview.sourceRestrictionWarnings.some(w => w.requestedSource === 'desecrated'));

  // 8. Duplicate raw modifier within same source does NOT double-count
  const DUP_RAW_ITEM = UC.normalizeItem({
    baseType: 'Greatsword',
    itemClass: 'Two Hand Swords',
    modifiers: { explicit: ['65% increased Physical Damage', '65% increased Physical Damage'] }
  }, 'candidate', 'Weapon 1');
  assert.equal(CMP.extractItemProfile(DUP_RAW_ITEM).semanticGroups['incPhysDmg|increased|local|uncond'].totalValue, 65);

  // 9. One candidate modifier CANNOT satisfy two separate target modifier rows in 1-to-1 alignModifiers!
  const ONE_MOD_CAND = UC.normalizeItem({
    baseType: 'Greatsword',
    itemClass: 'Two Hand Swords',
    modifiers: { explicit: ['126% increased Physical Damage'] }
  }, 'candidate', 'Weapon 1');
  const alignSingle = CMP.alignModifiers(CMP.extractItemProfile(TAR_SEM), CMP.extractItemProfile(ONE_MOD_CAND));
  const physMatched = alignSingle.matched.filter(m => /increased physical damage/i.test(m.base.raw) && !/full life/i.test(m.base.raw));
  const physMissing = alignSingle.missing.filter(m => /increased physical damage/i.test(m.base.raw) && !/full life/i.test(m.base.raw));
  assert.equal(physMatched.length, 1);
  assert.equal(physMissing.length, 1);

  // 10. Distinct Selected Search Criteria Satisfaction vs Effective Coverage vs Source Coverage
  physGrp.selectionMode = 'semantic';
  physGrp.selected = true;
  physGrp.minValue = 109;
  physGrp.requirementKind = 'required';
  const evSem = RANK.evaluateCandidate({
    slotKey: 'Weapon 1',
    searchScope: 'exact_target',
    expectedBaseType: 'Greatsword',
    targetItem: TAR_SEM,
    candidateItem: CAND_SEM,
    groupedTargetSelections: [physGrp]
  });
  assert.equal(evSem.criteriaSummary.metCount, 1);
  assert.equal(evSem.comparison.effectiveCoverage.satisfiedCount, 2); // 109% Phys & +4 Melee
  assert.notEqual(evSem.criteriaSummary.label, evSem.comparison.effectiveCoverage.summaryText);
});

test('32. Enforced stat missing counts as missed, smart serverSort defaults & single-source prefix mapping', () => {
  const TAR_G = UC.normalizeItem({
    slot: 'Weapon 1',
    name: 'Entropy Razor',
    baseType: 'Greatsword',
    itemClass: 'Two Hand Swords',
    rarity: 'rare',
    modifiers: {
      desecrated: ['44% increased Physical Damage'],
      explicit: ['65% increased Physical Damage', '+4 to Level of all Melee Skills', '+98 to Accuracy Rating']
    }
  }, 'target', 'Weapon 1');

  const CAND_MISSING_MELEE = UC.normalizeItem({
    slot: 'Weapon 1',
    name: 'Hate Spiker',
    baseType: 'Greatsword',
    itemClass: 'Two Hand Swords',
    rarity: 'rare',
    listingMeta: { amount: 1, currencyId: 'divine' },
    offence: { physDps: 368.3, totalDps: 374.1, attacksPerSecond: 1.16 },
    modifiers: {
      explicit: ['52% increased Physical Damage', 'Adds 20 to 57 Physical Damage']
    }
  }, 'candidate', 'Weapon 1');

  const CAND_WITH_MELEE = UC.normalizeItem({
    slot: 'Weapon 1',
    name: 'Slayer Edge',
    baseType: 'Greatsword',
    itemClass: 'Two Hand Swords',
    rarity: 'rare',
    listingMeta: { amount: 70, currencyId: 'divine' },
    offence: { physDps: 686.9, totalDps: 686.9, attacksPerSecond: 1.45 },
    modifiers: {
      explicit: ['140% increased Physical Damage', '+4 to Level of all Melee Skills']
    }
  }, 'candidate', 'Weapon 1');

  const grouped = QB.buildGroupedTargetModifierSelections(TAR_G, 'Weapon 1');
  const physGrp = grouped.find(g => g.semanticGroupId === 'incPhysDmg|increased|local|uncond');
  const meleeGrp = grouped.find(g => /Melee/i.test(g.label));
  assert.ok(physGrp && meleeGrp);
  physGrp.selected = true;
  physGrp.requirementKind = 'required';
  physGrp.minValue = 40;
  meleeGrp.selected = true;
  meleeGrp.requirementKind = 'required';
  meleeGrp.minValue = 4;

  // Missing +4 Melee Skills on parsed item must count as missed (1/2, NOT 1/1!)
  const evMiss = RANK.evaluateCandidate({
    slotKey: 'Weapon 1',
    searchScope: 'exact_target',
    expectedBaseType: 'Greatsword',
    targetItem: TAR_G,
    candidateItem: CAND_MISSING_MELEE,
    groupedTargetSelections: [physGrp, meleeGrp]
  });
  assert.equal(evMiss.criteriaSummary.totalCount, 2);
  assert.equal(evMiss.criteriaSummary.evaluatedCount, 2);
  assert.equal(evMiss.criteriaSummary.metCount, 1);
  assert.equal(evMiss.criteriaSummary.missedCount, 1);

  // Server sort defaults: auto physical weapon -> pdps desc; craft base -> price asc; explicit price_desc -> price desc
  const propAuto = QB.buildUpgradeTradeProposal({
    slotKey: 'Weapon 1',
    searchScope: 'exact_target',
    searchIntent: 'match_target_mods',
    searchPurpose: 'equip',
    serverSort: 'auto',
    targetItem: TAR_G,
    groupedTargetSelections: [physGrp, meleeGrp]
  });
  assert.deepEqual(propAuto.sort, { pdps: 'desc' });
  assert.ok(propAuto.query.stats.some(s => s.type === 'and' && s.filters.some(f => f.id === 'explicit.stat_9187492' && f.value?.min === 4)));

  const propPriceDesc = QB.buildUpgradeTradeProposal({
    slotKey: 'Weapon 1',
    searchScope: 'exact_target',
    serverSort: 'price_desc',
    targetItem: TAR_G,
    groupedTargetSelections: [meleeGrp]
  });
  assert.deepEqual(propPriceDesc.sort, { price: 'desc' });

  const propCraft = QB.buildUpgradeTradeProposal({
    slotKey: 'Weapon 1',
    searchScope: 'exact_target',
    searchPurpose: 'craft',
    serverSort: 'auto',
    targetItem: TAR_G
  });
  assert.deepEqual(propCraft.sort, { price: 'asc' });

  // Single-source desecrated selection emits desecrated.stat_1509134228 without unsupported warning
  const physDesecOnly = {
    ...physGrp,
    selectionMode: 'source',
    minValue: 44,
    children: physGrp.children.map((c, idx) => ({ ...c, selected: idx === 0 }))
  };
  const propDesec = QB.buildUpgradeTradeProposal({
    slotKey: 'Weapon 1',
    searchScope: 'exact_target',
    targetItem: TAR_G,
    groupedTargetSelections: [physDesecOnly]
  });
  assert.ok(propDesec.preview.statAndFilters.some(f => f.id === 'desecrated.stat_1509134228'));

  // price_desc local sorting orders 70 Divine before 1 Divine
  const evHit = RANK.evaluateCandidate({
    slotKey: 'Weapon 1',
    searchScope: 'exact_target',
    expectedBaseType: 'Greatsword',
    targetItem: TAR_G,
    candidateItem: CAND_WITH_MELEE,
    groupedTargetSelections: [physGrp, meleeGrp]
  });
  const sortedByPriceDesc = RANK.sortEvaluatedCandidates([evMiss, evHit], 'price_desc');
  assert.equal(sortedByPriceDesc[0].candidate.name, 'Slayer Edge');
});

test('33. formatRawTextFromItem emits valid PoE2 section dividers for Trade Overlay parseItem & prepare', () => {
  const { parseItem } = require('../src/trade-item');
  const cand = UC.normalizeTradeListing({
    id: 'ov1',
    name: 'Demon Bite',
    type: 'Greatsword',
    rarity: 'Rare',
    level: 83,
    corrupted: true,
    requirements: [{ name: 'Level', values: [['78', 0]] }, { name: 'Str', values: [['150', 0]] }],
    properties: [
      { name: 'Physical Damage', values: [['335-580', 1]] },
      { name: 'Attacks per Second', values: [['1.50', 1]] },
      { name: 'Critical Strike Chance', values: [['7.10%', 1]] }
    ],
    mods: [
      { text: '142% increased Physical Damage', kind: 'explicit' },
      { text: '+4 to Level of all Melee Skills', kind: 'explicit' }
    ]
  }, 'Weapon 1', 'weapon.twosword');

  const raw = UC.formatRawTextFromItem(cand);
  const parsed = parseItem(raw);
  assert.equal(parsed.name, 'Demon Bite');
  assert.equal(parsed.type, 'Greatsword');
  assert.equal(parsed.level, 83);
  assert.equal(parsed.corrupted, true);
  assert.equal(parsed.modSections.length, 1);
  assert.equal(parsed.modSections[0].length, 2);
});
