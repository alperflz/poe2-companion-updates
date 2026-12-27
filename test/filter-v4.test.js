const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Engine = require('../src/filter-engine');
const I18n = require('../src/i18n');

const V39_PATH = path.join(__dirname, '..', 'assets', 'ALPER_V3_9_Conquerors.filter');
const v39Raw = fs.readFileSync(V39_PATH, 'utf8');

test('Group A: Lossless parse & byte-for-byte no-op round-trip of Conquerors V3.9 base filter', () => {
  const ast = Engine.parseFilterText(v39Raw, { sourceVersion: 'Conquerors V3.9' });
  assert.ok(ast.rules.length >= 350, `Expected >= 350 rules, got ${ast.rules.length}`);
  assert.ok(ast.preamble.includes('NeverSink'), 'MIT / NeverSink header must be preserved');
  assert.equal(/\uFFFD|MÃ³rrigan|OisÃ­n/.test(v39Raw), false, 'No mojibake allowed in V3.9 filter');

  const noOp = Engine.compileFilter(ast, { originalRawText: v39Raw, strictness: 'regular' });
  assert.equal(noOp.text, v39Raw, 'Unmodified filter compile must match original text byte-for-byte');
});

test('Group B: Evaluator handles Show/Hide order, Continue chains, exact BaseType, and failedNearMatches trace', () => {
  const sample = [
    'Show # Continue Chain Base',
    '    Class == "Two Hand Swords"',
    '    SetBorderColor 100 100 255 255',
    '    Continue',
    '',
    'Hide # High iLvl threshold miss',
    '    BaseType == "Greatsword"',
    '    ItemLevel >= 82',
    '    SetFontSize 40',
    '',
    'Show # Catch Greatsword < 82',
    '    BaseType == "Greatsword"',
    '    SetFontSize 34',
    '    SetTextColor 220 220 220 255'
  ].join('\n');

  const ast = Engine.parseFilterText(sample);
  const lowSword = Engine.evaluateItemAgainstFilter(ast.rules, {
    baseType: 'Greatsword',
    itemClass: 'Two Hand Swords',
    rarity: 'Rare',
    itemLevel: 79
  });
  assert.equal(lowSword.continueChain.length, 1);
  assert.equal(lowSword.terminalRule.visibility, 'Show');
  assert.deepEqual(lowSword.effectiveStyle.borderColor, [100, 100, 255, 255], 'Continue border style must merge');
  assert.equal(lowSword.failedNearMatches.length, 1, 'Should record why ItemLevel >= 82 did not match');

  const unknownIlvl = Engine.evaluateItemAgainstFilter(ast.rules, {
    baseType: 'Greatsword',
    itemClass: 'Two Hand Swords'
  });
  assert.equal(unknownIlvl.unknownFields.includes('ItemLevel'), true);
});

test('Group C: Single-item isolation & zero duplicate emission on repeated edits and Build Planner sync', () => {
  const sample = [
    'Show # S+ Currencies',
    '    Class == "Stackable Currency"',
    '    BaseType == "Mirror of Kalandra" "Divine Orb"',
    '    SetFontSize 45',
    '    SetTextColor 255 240 180 255',
    '',
    'Show # Two Hand Swords',
    '    Class == "Two Hand Swords"',
    '    BaseType == "Greatsword" "Balanced Longsword" "Tyrant Blade"',
    '    SetFontSize 32'
  ].join('\n');

  const ast = Engine.parseFilterText(sample);
  const itemOverrides = {
    'Divine Orb': {
      visibility: 'Show',
      tier: 'S+',
      actionsPatch: { bgColor: [255, 255, 255, 255], textColor: [255, 0, 0, 255], fontSize: 45 }
    },
    'Greatsword': {
      visibility: 'Show',
      tier: 'A',
      actionsPatch: { fontSize: 40, borderColor: [216, 178, 106, 255] }
    }
  };

  // Compile multiple times cleanly
  const c1 = Engine.compileFilter(ast, { itemOverrides });
  const c2 = Engine.compileFilter(ast, { itemOverrides });
  assert.equal(c1.text, c2.text);

  // Check Mirror of Kalandra is unaffected by Divine Orb edit
  const divineEval = Engine.evaluateItemAgainstFilter(c1.compiledRules, { baseType: 'Divine Orb', itemClass: 'Stackable Currency' });
  const mirrorEval = Engine.evaluateItemAgainstFilter(c1.compiledRules, { baseType: 'Mirror of Kalandra', itemClass: 'Stackable Currency' });
  assert.deepEqual(divineEval.effectiveStyle.bgColor, [255, 255, 255, 255]);
  assert.notDeepEqual(mirrorEval.effectiveStyle.bgColor, [255, 255, 255, 255]);

  // Check Greatsword override does not mutate Balanced Longsword
  const greatEval = Engine.evaluateItemAgainstFilter(c1.compiledRules, { baseType: 'Greatsword', itemClass: 'Two Hand Swords' });
  const balEval = Engine.evaluateItemAgainstFilter(c1.compiledRules, { baseType: 'Balanced Longsword', itemClass: 'Two Hand Swords' });
  assert.equal(greatEval.effectiveStyle.fontSize, 40);
  assert.equal(balEval.effectiveStyle.fontSize, 32);

  // Build sync idempotence across multiple runs
  const build = {
    name: 'Duelist Sandblast',
    items: [
      { baseType: 'Greatsword', rarity: 'Rare', slot: 'Weapon 1' },
      { baseType: 'Greatsword', rarity: 'Rare', slot: 'Weapon 1 Swap' },
      { baseType: 'Heavy Belt', name: 'Headhunter', rarity: 'Unique', slot: 'Belt' }
    ]
  };
  const profile = Engine.createEmptyFilterProfile('Test');
  const s1 = Engine.buildRulesFromBuild(build, ast, profile, { minIlvl: 82 });
  profile.buildRules = s1.rules;
  const compiledBuild = Engine.compileFilter(ast, { buildRules: [...s1.rules, ...s1.rules] });
  const greatswordMatches = compiledBuild.compiledRules.filter(r => (r.conditions?.BaseType?.values || []).includes('Greatsword'));
  assert.equal(greatswordMatches.length, 2, 'Should keep 1 build rule + 1 base rule without duplicating build rules');
});

test('Group D: Strictness modes preserve S+ items and restore cleanly back to regular', () => {
  const ast = Engine.parseFilterText(v39Raw, { sourceVersion: 'Conquerors V3.9' });
  const strict = Engine.compileFilter(ast, { strictness: 'ultra-strict', originalRawText: v39Raw });
  const div = Engine.evaluateItemAgainstFilter(strict.compiledRules, { baseType: 'Divine Orb', itemClass: 'Stackable Currency', areaLevel: 82 });
  assert.equal(div.finalVisibility, 'Show', 'Ultra-strict must never hide Divine Orb');

  const restored = Engine.compileFilter(ast, { strictness: 'regular', originalRawText: v39Raw });
  assert.equal(restored.text, v39Raw);
});

test('Group E: Conflict detector finds critical bugs and validates V3.9 cleanly', () => {
  const ast = Engine.parseFilterText(v39Raw, { sourceVersion: 'Conquerors V3.9' });
  const baseIssues = Engine.detectFilterConflicts(ast.rules);
  const fatalBase = baseIssues.filter(i => i.code === 'mojibake_basetype' || i.code === 'impossible_ilvl' || i.code === 'invalid_rgb');
  assert.equal(fatalBase.length, 0, 'Conquerors V3.9 should have 0 fatal syntax/mojibake/contradiction errors');

  const badFilter = [
    'Show',
    '    BaseType == "Exalted Orb"',
    '    ItemLevel >= 85',
    '    ItemLevel <= 70',
    '    SetFontSize 99',
    '    SetTextColor 300 0 0 255',
    '',
    'Hide',
    '    BaseType == "Exalted Orb"',
    '    ItemLevel >= 85',
    '    ItemLevel <= 70'
  ].join('\n');
  const badAst = Engine.parseFilterText(badFilter);
  const issues = Engine.detectFilterConflicts(badAst.rules);
  const codes = new Set(issues.map(i => i.code));
  assert.ok(codes.has('invalid_font_size'));
  assert.ok(codes.has('invalid_rgb'));
  assert.ok(codes.has('impossible_ilvl'));
  assert.ok(codes.has('show_hide_conflict'));
});

test('Group F: Legacy migration & 3-way base filter migration preserve customizations and create rollback snapshot', () => {
  const legacy = JSON.stringify([
    {
      name: 'Old Duelist',
      rules: [{ name: 'Greatsword', itemClass: 'Two Hand Swords', rarity: 'Rare', ilvl: 82, tier: 'S', fontSize: 42, soundId: 6, show: true }],
      currencyBlock: 'Show\n    BaseType == "Chaos Orb"\n    SetFontSize 40'
    }
  ]);
  const store = Engine.migrateLegacyProfiles(legacy, null);
  assert.equal(store.migratedLegacy, true);
  assert.ok(store.profiles.some(p => p.name.includes('Old Duelist') && p.customRules.length >= 2));

  const oldBase = Engine.parseFilterText('Show # Alpha\n    BaseType == "Divine Orb"\n    SetFontSize 45\n\nShow # Removed\n    BaseType == "Old Orb"\n    SetFontSize 34');
  const newBase = Engine.parseFilterText('Show # Alpha\n    BaseType == "Divine Orb"\n    SetFontSize 45');
  const prof = Engine.createEmptyFilterProfile('MyEdits', {
    itemOverrides: { 'Divine Orb': { ruleId: oldBase.rules[0].ruleId, visibility: 'Show', tier: 'S+' } },
    ruleOverrides: { [oldBase.rules[1].ruleId]: { visibility: 'Hide' } }
  });
  const mig = Engine.migrateFilterProfile(oldBase, newBase, prof);
  assert.equal(mig.migratedProfile.snapshots.length, 1);
  assert.equal(mig.migratedProfile.itemOverrides['Divine Orb'].ruleId, newBase.rules[0].ruleId);
  assert.ok(mig.report.conflictCount >= 1);
});

test('Group G: Turkish translations resolve cleanly for Loot Filter Studio V4 UI strings', () => {
  assert.equal(I18n.translateExact('Filter Editor'), 'Filtre Editörü');
  assert.equal(I18n.translateExact('Loot Simulator'), 'Drop Simülatörü');
  assert.equal(I18n.translateExact('Currency Tier Board'), 'Currency Katman Tahtası');
  assert.equal(I18n.translateExact('Save to PoE 2 Folder'), 'PoE 2 Klasörüne Kaydet');
});

test('Group H: Explicit Show/Hide item override on V3.9 Greatsword drops cleanly without inheriting UnidentifiedItemTier >= 5', () => {
  const ast = Engine.parseFilterText(v39Raw, { sourceVersion: 'Conquerors V3.9' });
  const compiled = Engine.compileFilter(ast, {
    itemOverrides: {
      Greatsword: {
        ruleId: 'legacy_duelist_tier_5',
        visibility: 'Show',
        tier: 'S+',
        actionsPatch: {
          fontSize: 45,
          textColor: [255, 0, 0, 255],
          borderColor: [255, 0, 0, 255],
          bgColor: [255, 255, 255, 255],
          soundId: 6,
          soundVol: 300,
          beam: 'Red',
          minimapIcon: '1 Yellow Diamond'
        }
      }
    }
  });

  // Even a standard Normal or Tier-1 Rare Greatsword in AreaLevel 80 must match S+ Show!
  for (const sample of [
    { baseType: 'Greatsword', itemClass: 'Two Hand Swords', rarity: 'Normal', itemLevel: 72, areaLevel: 80 },
    { baseType: 'Greatsword', itemClass: 'Two Hand Swords', rarity: 'Magic', itemLevel: 75, areaLevel: 80 },
    { baseType: 'Greatsword', itemClass: 'Two Hand Swords', rarity: 'Rare', itemLevel: 78, areaLevel: 80, identified: false, unidentifiedTier: 1 }
  ]) {
    const ev = Engine.evaluateItemAgainstFilter(compiled.compiledRules, sample);
    assert.equal(ev.finalVisibility, 'Show');
    assert.equal(ev.sourceLayer, 'customization');
    assert.equal(ev.effectiveStyle.fontSize, 45);
    assert.deepEqual(ev.effectiveStyle.textColor, [255, 0, 0, 255]);
  }
});
