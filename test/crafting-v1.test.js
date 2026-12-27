const test = require('node:test');
const assert = require('node:assert/strict');

const Data = require('../src/crafting-data');
const Core = require('../src/crafting-core');
const Calc = require('../src/crafting-calc');

const SAMPLE_SWORD = [
  'Item Class: Two Hand Swords',
  'Rarity: Rare',
  'Entropy Razor',
  'Greatsword',
  '--------',
  'Item Level: 83',
  'Quality: +20% (augmented)',
  '--------',
  '162% increased Physical Damage',
  'Adds 24 to 48 Physical Damage',
  '68% increased Physical Damage / +148 to Accuracy Rating',
  '+4 to Level of all Attack Skills',
  'Gain 14 Mana per Enemy Killed'
].join('\n');

test('Group A: Item parser resolves PoE2 item capacities, hybrid separation, special states, and jewel 2P/2S cap', () => {
  const sword = Core.parseCraftingItem(SAMPLE_SWORD, 'test');
  assert.equal(sword.baseType, 'Greatsword');
  assert.equal(sword.itemClass, 'Two Hand Swords');
  assert.equal(sword.prefixes.length, 3);
  assert.equal(sword.suffixes.length, 2);
  assert.equal(sword.openPrefixes, 0);
  assert.equal(sword.openSuffixes, 1);

  const hybridMod = sword.prefixes.find(m => m.familyId === 'local_phys_hybrid_acc');
  assert.ok(hybridMod && hybridMod.isHybrid && hybridMod.modGroup === 'LocalPhysicalDamageAndAccuracy');

  const jewel = Core.parseCraftingItem({ baseType: 'Emerald', itemClass: 'Jewels', rarity: 'rare', itemLevel: 82 });
  assert.equal(jewel.slotLimits.maxPrefixes, 2);
  assert.equal(jewel.slotLimits.maxSuffixes, 2);
  assert.equal(jewel.slotLimits.maxExplicit, 4, 'PoE 2 Rare Jewels allow max 4 explicit mods, not 6');

  const flask = Core.parseCraftingItem({ baseType: 'Ultimate Life Flask', itemClass: 'Flasks', rarity: 'magic', itemLevel: 75 });
  assert.equal(flask.slotLimits.supportsRare, false);
});

test('Group B & C: PoE2 Currency, Fracturing, Corrupted locks, Conflicting Omens, Whittling modLevel & Omen of Light', () => {
  const sword = Core.parseCraftingItem(SAMPLE_SWORD, 'test');
  sword.prefixes.forEach(m => { m.plannerTag = 'keep'; });
  sword.suffixes[0].plannerTag = 'keep'; // +4 Attack Skills
  sword.suffixes[1].plannerTag = 'replace'; // Mana per enemy killed

  // Exalt Sinistral fails because prefixes are 3/3; Exalt Dextral succeeds cleanly on open suffix
  const sinEx = Core.evaluateOperation(sword, 'exalted', ['omen_sinistral_exaltation']);
  assert.equal(sinEx.eligibility, 'invalid');
  const dexEx = Core.evaluateOperation(sword, 'exalted', ['omen_dextral_exaltation']);
  assert.equal(dexEx.eligibility, 'possible');
  assert.equal(dexEx.riskLevel, 'safe');

  // Conflicting Sinistral + Dextral Exaltation rejected
  const dualOmen = Core.evaluateOperation(sword, 'exalted', ['omen_sinistral_exaltation', 'omen_dextral_exaltation']);
  assert.equal(dualOmen.eligibility, 'invalid');

  // Whittling targets lowest modLevel (Gain Mana per Kill mLvl 38) — NOT Tier number!
  const wt = Core.getWhittlingTargets(sword);
  assert.ok(wt.targets.some(t => t.familyId === 'mana_on_kill'), 'Whittling must target lowest modLevel modifier');

  // Any operation that CAN remove a Keep modifier cannot be labeled safe!
  const sinErasure = Core.evaluateOperation(sword, 'chaos', ['omen_sinistral_erasure']);
  assert.notEqual(sinErasure.riskLevel, 'safe');
  assert.ok(sinErasure.protectedAtRisk.length === 3);

  // Omen of Light only works when Desecrated mod exists, with 0 risk to non-Desecrated Keep mods
  const lightFail = Core.evaluateOperation(sword, 'annul', ['omen_light']);
  assert.equal(lightFail.eligibility, 'invalid');

  const withDesec = Core.parseCraftingItem({
    baseType: 'Greatsword',
    itemClass: 'Two Hand Swords',
    rarity: 'rare',
    itemLevel: 83,
    explicitMods: ['165% increased Physical Damage'],
    desecratedMods: ['Desecrated: Gain Onslaught for 5 seconds on Kill']
  });
  withDesec.prefixes[0].plannerTag = 'keep';
  const lightOk = Core.evaluateOperation(withDesec, 'annul', ['omen_light']);
  assert.equal(lightOk.eligibility, 'possible');
  assert.equal(lightOk.protectedAtRisk.length, 0);
  assert.equal(lightOk.riskLevel, 'safe');

  // Corrupted blocks standard currency
  const corrSword = Core.parseCraftingItem(SAMPLE_SWORD + '\n--------\nCorrupted', 'test');
  assert.equal(Core.evaluateOperation(corrSword, 'chaos', []).eligibility, 'invalid');
});

test('Group D: Modifier pool enforces iLvl, group blocking, prefix/suffix capacity, Essence & Bone compatibility', () => {
  const sword = Core.parseCraftingItem(SAMPLE_SWORD, 'test');
  const pool = Core.computeModifierPool(sword, { affixType: 'any', showIncompatible: true });
  const physGroup = pool.find(m => m.familyId === 'local_phys_pct');
  const lifeArmor = pool.find(m => m.familyId === 'max_life');
  const speedSuf = pool.find(m => m.familyId === 'attack_speed');
  const meleeSkills = pool.find(m => m.familyId === 'gem_melee_skills');

  assert.equal(physGroup.status, 'blocked_group');
  assert.equal(lifeArmor.status, 'incompatible_class');
  assert.equal(speedSuf.status, 'eligible');
  assert.equal(meleeSkills.status, 'eligible', 'Melee Skills is distinct modGroup from Attack Skills and must be eligible');

  // Jawbone vs Rib class isolation
  const jawOnArmour = Core.evaluateDesecration(
    Core.parseCraftingItem({ baseType: 'Warlord Cuirass', itemClass: 'Body Armours', rarity: 'rare', itemLevel: 82 }),
    'preserved_jawbone'
  );
  assert.equal(jawOnArmour.eligibility, 'invalid');

  // Perfect Essence requires Rare item
  const perfOnMagic = Core.evaluateEssence(
    Core.parseCraftingItem({ baseType: 'Greatsword', itemClass: 'Two Hand Swords', rarity: 'magic', itemLevel: 82 }),
    'essence_perfect_haste'
  );
  assert.equal(perfOnMagic.eligibility, 'invalid');
});

test('Group E, F & G: Route Finder, budget check, missing price guard & Scenario 2 full suffix handling', () => {
  const sword = Core.parseCraftingItem(SAMPLE_SWORD, 'test');
  sword.prefixes.forEach(m => { m.plannerTag = 'keep'; });
  const targets = [{ familyId: 'attack_speed', name: '% increased Attack Speed', affixType: 'suffix', modGroup: 'AttackSpeed', maxTierNum: 2 }];

  const routes = Calc.findCraftingRoutes(sword, targets, { budgetExalted: 300, riskTolerance: 'safe' });
  assert.ok(routes.routes.some(r => r.methodType === 'direct_exalt'), 'Should suggest Dextral Exaltation for open suffix');
  assert.ok(routes.routes.every(r => !r.metrics.keepRisk), 'Safe policy must exclude keep-risk routes');

  // Missing price is never silently treated as 0 Exalted
  const missingCost = Calc.getSingleStepCost('unpriced_fake_orb', [], Calc.DEFAULT_BASELINE_PRICES_EXALTED.prices);
  assert.equal(missingCost.hasMissingPrices, true);
  assert.equal(missingCost.costExalted, null);

  // Scenario 2: Fill suffix 3/3 -> Direct Exalt route disappears and removal routes appear under controlled risk
  sword.suffixes.push(Core.resolveModifierDetails('+12% to Fire Resistance', 'Two Hand Swords'));
  Core.recomputeSlotCapacities(sword);
  const fullRoutes = Calc.findCraftingRoutes(sword, targets, { budgetExalted: 500, riskTolerance: 'low_risk' });
  assert.equal(fullRoutes.routes.some(r => r.methodType === 'direct_exalt'), false);
  assert.ok(fullRoutes.routes.some(r => r.methodType === 'targeted_chaos' || r.methodType === 'annul_then_exalt'));
});

test('Group H: Deterministic seeded Monte Carlo & 6-axis Data Confidence reporting', () => {
  const sword = Core.parseCraftingItem(SAMPLE_SWORD, 'test');
  const targets = [{ familyId: 'attack_speed', affixType: 'suffix', modGroup: 'AttackSpeed' }];
  const plan = [{ currencyId: 'exalted', omens: ['omen_dextral_exaltation'] }];

  const run1 = Calc.runMonteCarloSimulation(sword, plan, targets, { iterations: 400, seed: 777 });
  const run2 = Calc.runMonteCarloSimulation(sword, plan, targets, { iterations: 400, seed: 777 });
  assert.equal(run1.successes, run2.successes, 'Same seed must produce deterministic results');
  assert.equal(run1.medianCostExalted, run2.medianCostExalted);

  const prob = Calc.calculateOperationProbability(sword, 'exalted', ['omen_dextral_exaltation'], targets);
  assert.equal(prob.calculationType, 'Estimated Calculation');
  const conf = Calc.computeConfidenceBreakdown(sword, prob);
  assert.ok(conf.itemParseCoverage.includes('/5'));
  assert.equal(conf.datasetVersion, Data.DATASET_MANIFEST.datasetVersion);
});

test('Group I: Real PoE2 Sorrow Gutter item isolates Sockets/Runes/Implicits/Fractured and stacks Whittling + Dextral Erasure + Perfect Chaos cleanly', () => {
  const realGreatsword = [
    'Item Class: Two Hand Swords',
    'Rarity: Rare',
    'Sorrow Gutter',
    'Greatsword',
    '--------',
    'Item Level: 80',
    'Quality: +20% (augmented)',
    'Sockets: S S',
    '--------',
    '36% increased Physical Damage (rune)',
    '--------',
    '25% increased Melee Strike Range with this weapon (implicit)',
    '--------',
    '48(45-54)% increased Physical Damage',
    '+108(98-123) to Accuracy Rating',
    'Adds 46(34-51) to 74(58-86) Physical Damage',
    'Adds 98(93-119) to 148(142-182) Fire Damage',
    '26(26-28)% increased Attack Speed',
    '+4 to Level of all Melee Skills',
    'Leeches 8.59(8-8.9)% of Physical Damage as Mana (fractured)'
  ].join('\n');

  const item = Core.parseCraftingItem(realGreatsword, 'clipboard');
  assert.equal(item.runes.length, 1, '36% Phys Rune must live in runes[], never in Prefixes');
  assert.equal(item.implicits.length, 1, '25% Melee Strike Range must live in implicits[], never removable');
  assert.equal(item.unclassifiedMods.length, 0, 'Sockets line must never leak into unclassifiedMods');
  assert.equal(item.prefixes.length, 3, 'Hybrid Phys+Accuracy merges to keep Prefixes at true 3/3');
  assert.equal(item.suffixes.length, 3, 'Leech (fractured), Attack Speed, +4 Melee Skills -> 3/3 Suffixes');

  const manaLeech = item.suffixes.find(m => m.familyId === 'mana_leech_phys');
  assert.equal(manaLeech.fractured, true, 'Fractured suffix must be marked fractured & locked');

  // Execute Perfect Chaos + Omen of Whittling + Omen of Dextral Erasure!
  const evalCombo = Core.evaluateOperation(item, 'perfect_chaos', ['omen_whittling', 'omen_dextral_erasure']);
  assert.equal(evalCombo.eligibility, 'possible');
  assert.equal(evalCombo.removalPool.every(m => m.affixType === 'suffix' && !m.fractured), true, 'Must ONLY target non-fractured suffix');

  const simRes = Calc.executeOperation(item, 'perfect_chaos', ['omen_whittling', 'omen_dextral_erasure'], { seed: 101 });
  assert.equal(simRes.ok, true);
  assert.equal(simRes.removedMods.length, 1);
  assert.equal(simRes.removedMods[0].affixType, 'suffix');
  assert.equal(simRes.removedMods[0].fractured, false, 'Must NEVER remove fractured mod');
  assert.equal(simRes.addedMods.length, 1, 'Chaos MUST add +1 replacement mod after removal');
  assert.equal(simRes.after.runes.length, 1, 'Rune must stay intact');
  assert.equal(simRes.after.implicits.length, 1, 'Implicit must stay intact');
  assert.ok(simRes.addedMods[0].modLevel >= 50, 'Perfect Chaos Orb replacement must obey modLevel >= 50 floor');
});

test('Group J: Smart Currency Denominations (Divine / Chaos / Exalted), Step Materials, and Clean EN/TR Localization', () => {
  const ratios = { divine: 341.7, chaos: 13.95 };
  assert.equal(Calc.formatSmartCurrencyCost(5, ratios, 'tr'), '5 Ex');
  assert.match(Calc.formatSmartCurrencyCost(129, ratios, 'tr'), /9\.2 Chaos \(129 Ex\)/);
  assert.match(Calc.formatSmartCurrencyCost(837.17, ratios, 'tr'), /2\.45 Div \(~837 Ex\)/);

  const stepMat = Calc.formatStepMaterialSummary('perfect_chaos', ['omen_whittling', 'omen_dextral_erasure'], {
    divine: 341.7,
    chaos: 13.95,
    perfect_chaos: 837.17,
    omen_whittling: 1305.29,
    omen_dextral_erasure: 1513.73
  }, 'tr');
  assert.equal(stepMat.parts.length, 3);
  assert.match(stepMat.text, /1× Perfect Chaos Orb/);
  assert.match(stepMat.text, /1× Omen of Whittling/);
  assert.match(stepMat.text, /1× Omen of Dextral Erasure/);

  const whittleTr = Data.getLocalizedSummary(Data.OMENS.find(o => o.id === 'omen_whittling'), 'tr');
  assert.match(whittleTr, /en düşük/i);

  const item = Core.parseCraftingItem('Item Class: Two Hand Swords\nRarity: Rare\nDoom Edge\nGreatsword\n--------\nItem Level: 80\n--------\n48% increased Physical Damage\n26% increased Attack Speed\n+4 to Level of all Melee Skills\n10% increased Light Radius', 'clipboard');
  const poolTr = Core.computeModifierPool(item, { lang: 'tr' });
  const physBlocked = poolTr.find(p => p.familyId === 'local_phys_pct');
  assert.match(physBlocked.reason, /zaten mevcut/i);

  const evCorruptTr = Core.evaluateOperation({ ...item, states: { ...item.states, corrupted: true } }, 'chaos', [], { lang: 'tr' });
  assert.match(evCorruptTr.reason, /Corrupted.*uygulanamaz/i);

  const decisionTr = Calc.buildDecisionSummary(item, [{ familyId: 'local_phys_flat', affixType: 'prefix' }], undefined, { lang: 'tr' });
  assert.ok(decisionTr.strengths.some(s => /boş Prefix slotu/i.test(s)));

  const routesTr = Calc.findCraftingRoutes(item, [{ familyId: 'local_phys_flat', affixType: 'prefix' }], { lang: 'tr' });
  assert.ok(routesTr.routes.length > 0);
  assert.ok(routesTr.routes[0].metrics.calculationTypeLabel);
  assert.doesNotMatch(routesTr.routes[0].steps[0].purpose, /Safely fills open|Removes lowest/i);
});

test('Group K: Standalone range modifiers (Mobalytics style) resolve exact affix side and tier', () => {
  const physRange = Core.resolveModifierDetails('(45-54)% increased Physical Damage', 'Two Hand Swords');
  assert.equal(physRange.affixType, 'prefix');
  assert.ok(Number.isFinite(physRange.tierNum) && physRange.tierNum >= 1);

  const accRange = Core.resolveModifierDetails('+(98-123) to Accuracy Rating', 'Two Hand Swords');
  assert.equal(accRange.affixType, 'suffix');
  assert.ok(Number.isFinite(accRange.tierNum) && accRange.tierNum >= 1);
});
