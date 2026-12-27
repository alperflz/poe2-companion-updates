const test = require('node:test');
const assert = require('node:assert/strict');

const PlannerStats = require('../src/planner-stats');

test('P1. Build Full Stats separates Main/Off-Hand weapon DPS, isolates weapon local physical damage, and aggregates Gear + Jewels + Passives', () => {
  const model = {
    primaryMap: {
      'Weapon 1': {
        slot: 'Weapon 1',
        name: 'Sorrow Gutter',
        baseType: 'Greatsword',
        itemClass: 'Two Hand Swords',
        physDps: 520,
        eleDps: 45,
        dps: 565,
        aps: 1.45,
        crit: 7.5,
        socketCount: 2,
        augments: [{ name: 'Iron Rune' }, { name: 'Iron Rune' }],
        mods: [
          '150% increased Physical Damage',
          '+4 to Level of all Melee Skills',
          '+22% to Fire Resistance'
        ]
      },
      'Body Armour': {
        slot: 'Body Armour',
        baseType: 'Warlord Cuirass',
        itemClass: 'Body Armours',
        armour: 920,
        mods: [
          '+145 to maximum Life',
          '+42% to Fire Resistance',
          '+38% to Cold Resistance',
          '+35 to Spirit'
        ]
      },
      'Ring 1': {
        slot: 'Ring 1',
        baseType: 'Topaz Ring',
        itemClass: 'Rings',
        mods: [
          '+15% to all Elemental Resistances',
          '+22 to all Attributes',
          '35% increased Physical Damage'
        ]
      }
    },
    utility: [],
    jewels: [
      {
        slot: 'Jewel',
        baseType: 'Ruby',
        mods: [
          '+12% to Fire Resistance',
          '+15 to Strength'
        ]
      }
    ]
  };

  const passiveSummary = {
    effectiveNodeCount: 42,
    flatTotals: [
      { key: 'to Strength', value: 85, isPct: false, text: '+85 to Strength' },
      { key: 'to all Elemental Resistances', value: 12, isPct: false, text: '+12% to all Elemental Resistances' },
      { key: 'to maximum Life', value: 60, isPct: false, text: '+60 to maximum Life' }
    ],
    increasedTotals: [
      { key: 'maximum Life', value: 44, text: '44% increased maximum Life' },
      { key: 'Physical Damage', value: 90, text: '90% increased Physical Damage' }
    ],
    moreModifiers: ['15% more Melee Damage'],
    conversions: [],
    gainAsExtra: [],
    mechanics: []
  };

  const out = PlannerStats.computeBuildFullStats({
    model,
    passiveSummary,
    keystones: ["Giant's Blood"],
    className: 'Warrior',
    ascendancy: 'Titan'
  });

  // 1. Weapon DPS shown individually for Weapon 1
  assert.equal(out.weapons.length, 1);
  assert.equal(out.weapons[0].totalDps, 565);

  // 2. Local weapon 150% inc Physical Damage must NOT leak into global Physical Damage (35 Ring + 90 Tree = 125, NOT 275!)
  const globalPhysRow = out.rows.find(r => r.id === 'incPhysDmg');
  assert.ok(globalPhysRow);
  assert.equal(globalPhysRow.total, 125);

  // 3. Fire Res: 22 + 42 (Gear Fire) + 12 (Jewel Fire) + 15 (Gear AllEle) + 12 (Tree AllEle) = 103%
  assert.equal(out.kpis.fireRes.total, 103);
  assert.equal(out.kpis.coldRes.total, 38 + 15 + 12); // 65%
  assert.equal(out.kpis.lightningRes.total, 15 + 12); // 27%

  // 4. Strength: 22 (Ring AllAttr) + 15 (Jewel) + 85 (Tree) = 122
  assert.equal(out.kpis.str.total, 122);
  assert.equal(out.kpis.spirit.total, 35);
  assert.equal(out.kpis.lifeFlat.total, 205); // 145 gear + 60 tree
  assert.equal(out.kpis.lifeInc.total, 44);
  assert.ok(out.skillLevels.some(s => s.id === 'meleeSkillLevel' && s.total === 4));
  assert.ok(out.mechanics.some(m => m.kind === 'Keystone' && m.text === "Giant's Blood"));
});

test('P2. Empty build produces clean zero state without fabricated totals', () => {
  const out = PlannerStats.computeBuildFullStats({ model: { primaryMap: {}, utility: [], jewels: [] }, passiveSummary: null });
  assert.equal(out.meta.equippedCount, 0);
  assert.equal(out.weapons.length, 0);
  assert.equal(out.kpis.lifeFlat.total, 0);
  assert.equal(out.rows.length, 0);
});

test('P3. Handles Mobalytics/PoB2 formats: PoB {tags}, hybrid defences, dual resistances, sockets, added ele damage, and modifiers.target fallback', () => {
  const model = {
    primaryMap: {
      'Weapon 1': {
        slot: 'Weapon 1',
        baseType: 'Omen Sceptre',
        itemClass: 'Sceptres',
        sockets: 2,
        socketInfo: { total: 2, knownTotal: 2, occupied: 2, sockets: [{}, {}] },
        defences: { spirit: 112 },
        modifiers: {
          implicit: ['{tags:spirit}Grants 100 Spirit (implicit)'],
          explicit: ['+3 to Level of all Minion Skills', '38% increased Spirit'],
          fractured: [], desecrated: [], crafted: [], enchant: [], rune: [], bonded: [], target: []
        }
      },
      'Body Armour': {
        slot: 'Body Armour',
        baseType: 'Expert Hexer Robe',
        itemClass: 'Body Armours',
        mods: [
          '{tags:defences}+75 to maximum Energy Shield',
          '95% increased Armour and Energy Shield',
          '+28% to Fire and Cold Resistances (desecrated)',
          '+18 to Strength, Dexterity and Intelligence'
        ]
      },
      'Helmet': {
        slot: 'Helmet',
        baseType: 'Soldier Greathelm',
        itemClass: 'Helmets',
        modifiers: {
          explicit: [],
          target: ['+90 to maximum Life', '+110 to Armour', '+2 to Level of all Lightning Spell Skills']
        }
      },
      'Gloves': {
        slot: 'Gloves',
        baseType: 'Furtive Wraps',
        itemClass: 'Gloves',
        mods: ['Adds 10 to 30 Fire Damage to Attacks', '22% increased Rarity of Items found']
      }
    },
    utility: [],
    jewels: []
  };

  const out = PlannerStats.computeBuildFullStats({ model, passiveSummary: null });
  assert.equal(out.meta.occupiedSockets, 2);
  assert.equal(out.kpis.energyShield.total, 75);
  assert.equal(out.kpis.incEs.total, 95);
  assert.equal(out.kpis.incArmour.total, 95);
  assert.equal(out.kpis.armour.total, 110); // From Helmet target fallback!
  assert.equal(out.kpis.lifeFlat.total, 90);
  assert.equal(out.kpis.fireRes.total, 28);
  assert.equal(out.kpis.coldRes.total, 28);
  assert.equal(out.kpis.str.total, 18);
  assert.equal(out.kpis.dex.total, 18);
  assert.equal(out.kpis.int.total, 18);
  assert.equal(out.kpis.rarity.total, 22);
  assert.ok(out.skillLevels.some(s => s.id === 'minionSkillLevel' && s.total === 3));
  assert.ok(out.skillLevels.some(s => s.id === 'lightningSkillLevel' && s.total === 2));
  assert.ok(out.rows.some(r => r.id === 'added_fire_dmg' && r.total === 20));
});
