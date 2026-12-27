const test = require('node:test');
const assert = require('node:assert/strict');
const BuildCompare = require('../src/build-compare');

const GREATSWORD_CLIPBOARD = [
  'Item Class: Two Hand Swords',
  'Rarity: Rare',
  'Dread Bite',
  'Greatsword',
  '--------',
  'Physical Damage: 245-412',
  'Critical Hit Chance: 5.50%',
  'Attacks per Second: 1.25',
  '--------',
  'Requirements:',
  'Level: 65',
  'Str: 110',
  'Dex: 95',
  '--------',
  'Item Level: 81',
  '--------',
  '120% increased Physical Damage',
  '+3 to Level of all Attack Skills',
  '+145 to Accuracy Rating',
  'Gain 24 Mana per enemy killed'
].join('\n');

const ACTIVE_MODEL = {
  primaryMap: {
    'Weapon 1': {
      slot: 'Weapon 1',
      name: 'Entropy Razor',
      baseType: 'Greatsword',
      itemClass: 'Two Hand Swords',
      rarity: 'rare',
      itemLevel: 82,
      modifiers: {
        implicit: [],
        desecrated: ['44% increased Physical Damage'],
        explicit: [
          '65% increased Physical Damage',
          '+4 to Level of all Melee Skills',
          '+98 to Accuracy Rating',
          'Gain 36 Mana per enemy killed'
        ],
        fractured: [],
        crafted: [],
        enchant: [],
        rune: [],
        bonded: []
      }
    },
    Boots: {
      slot: 'Boots',
      name: 'Rapture Trail',
      baseType: 'Totemic Greaves',
      itemClass: 'Boots',
      rarity: 'rare',
      modifiers: {
        explicit: ['30% increased Movement Speed', '+90 to maximum Life', '+35% to Fire Resistance']
      }
    }
  },
  utility: [],
  jewels: []
};

test('1. Two-Handed Greatsword compares against Build Weapon 1 Greatsword without armour resistance/mana-regen pollution', () => {
  const res = BuildCompare.compareClipboardItemToBuild({
    rawText: GREATSWORD_CLIPBOARD,
    activeModel: ACTIVE_MODEL,
    customTargets: [],
    buildContext: { keystones: [] }
  });

  assert.equal(res.mode, 'target_item');
  assert.equal(res.resolvedSlot, 'Weapon 1');
  assert.ok(res.target, 'Should match Weapon 1 Greatsword in build');

  const allLabels = [
    ...res.matched.map(x => x.label),
    ...res.belowTarget.map(x => x.label),
    ...res.missing.map(x => x.label)
  ].join(' | ').toLowerCase();

  assert.ok(!allLabels.includes('fire resistance'), 'Greatsword comparison must NOT check Fire Resistance');
  assert.ok(!allLabels.includes('maximum life'), 'Greatsword comparison must NOT check maximum Life');
  assert.ok(!allLabels.includes('mana regeneration'), 'Greatsword comparison must NOT check Mana Regeneration');

  // 120% increased Physical Damage >= (44% + 65% = 109%) target semantic total!
  assert.ok(res.matched.some(m => /increased physical damage/i.test(m.label)), 'Should recognize semantic 120% >= 109% Physical Damage match');
  // +145 Accuracy >= +98 Accuracy
  assert.ok(res.matched.some(m => /accuracy/i.test(m.label)), 'Should recognize Accuracy match');
  // Missing: +4 to Level of all Melee Skills (Attack Skills != Melee Skills), Gain 36 Mana per enemy killed (> 24 Mana)
  assert.ok(res.missing.some(m => /melee skill/i.test(m.label)), 'Should flag missing Melee Skill Level');
  // Weapon DPS extracted cleanly
  assert.ok(res.metricHighlights.some(m => m.key === 'physDps'), 'Should include Physical DPS highlight');
  // Extra Attack Skills visible cleanly
  assert.ok(res.extra.some(e => /attack skill/i.test(e.label)), 'Should list +3 Attack Skills under extra candidate stats');
});

test('2. Craft Base / empty slot uses slot-appropriate defaults instead of global armour resistances for weapons', () => {
  const craftBaseModel = {
    primaryMap: {
      'Weapon 1': {
        slot: 'Weapon 1',
        name: '',
        baseType: 'Greatsword',
        itemClass: 'Two Hand Swords',
        rarity: 'rare',
        modifiers: { explicit: [] }
      }
    },
    utility: [],
    jewels: []
  };

  const res = BuildCompare.compareClipboardItemToBuild({
    rawText: GREATSWORD_CLIPBOARD,
    activeModel: craftBaseModel,
    customTargets: []
  });

  assert.equal(res.mode, 'slot_baseline');
  assert.ok(res.matched.some(m => /physical damage/i.test(m.label)));
  assert.ok(!res.missing.some(m => /fire resistance|maximum life/i.test(m.label)));
});

test('3. Custom user targets override automatic build comparison cleanly', () => {
  const res = BuildCompare.compareClipboardItemToBuild({
    rawText: GREATSWORD_CLIPBOARD,
    activeModel: ACTIVE_MODEL,
    customTargets: ['Physical Damage', 'Attack Skills', 'Attack Speed']
  });

  assert.equal(res.mode, 'custom_targets');
  assert.equal(res.matchedCount, 2);
  assert.equal(res.totalCount, 3);
  assert.equal(res.missing[0].target, 'Attack Speed');
});

test('4. Ring comparison checks both Ring 1 and Ring 2 and picks the best matching slot', () => {
  const ringRaw = [
    'Item Class: Rings',
    'Rarity: Rare',
    'Storm Band',
    'Gold Ring',
    '--------',
    'Item Level: 78',
    '--------',
    '+75 to maximum Life',
    '+38% to Cold Resistance'
  ].join('\n');

  const model = {
    primaryMap: {
      'Ring 1': { slot: 'Ring 1', baseType: 'Ruby Ring', itemClass: 'Rings', rarity: 'rare', modifiers: { explicit: ['+40% to Fire Resistance'] } },
      'Ring 2': { slot: 'Ring 2', baseType: 'Gold Ring', itemClass: 'Rings', rarity: 'rare', modifiers: { explicit: ['+70 to maximum Life', '+35% to Cold Resistance'] } }
    }
  };

  const res = BuildCompare.compareClipboardItemToBuild({
    rawText: ringRaw,
    activeModel: model,
    customTargets: []
  });

  assert.equal(res.resolvedSlot, 'Ring 2');
  assert.equal(res.score, 100);
});
