const test = require('node:test');
const assert = require('node:assert/strict');
const BuildDiff = require('../src/build-diff');

function makeSampleEntry(overrides = {}) {
  const baseProfile = {
    name: 'Deadeye LA',
    className: 'Ranger',
    ascendancy: 'Deadeye',
    skill: 'Lightning Arrow',
    level: '90',
    league: 'Conquerors of Wraeclast',
    notes: 'My personal leveling notes',
    url: 'https://pobb.in/abc123',
    source: 'pobb.in',
    importedAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-20T10:00:00.000Z',
    buildText: 'OLD_RAW'
  };
  const basePlanner = {
    passives: 'Passive Tree nodes: 100',
    skills: '[Main] Lightning Arrow [Lv19] + Rapid Attacks I + Efficiency I\nHerald of Thunder',
    ascendancy: '1. Gathering Winds\n2. Endless Munitions',
    gear: '',
    equipmentSets: [
      {
        id: '1',
        title: 'Endgame',
        skills: '[Main] Lightning Arrow [Lv19] + Rapid Attacks I + Efficiency I\nHerald of Thunder',
        primary: {
          'Weapon 1': {
            slot: 'Weapon 1',
            name: 'Tempest Bow',
            baseType: 'Expert Dualstring Bow',
            rarity: 'rare',
            sockets: 2,
            runes: ['Iron Rune'],
            mods: ['150% increased Physical Damage', '+20% increased Attack Speed']
          },
          Helmet: {
            slot: 'Helmet',
            name: '',
            baseType: 'Expert Hunter Hood',
            rarity: 'rare',
            mods: ['+70 to maximum Life', '+35% to Fire Resistance']
          }
        },
        utility: [{ slot: 'Flask 1', name: 'Ultimate Life Flask', baseType: 'Ultimate Life Flask', rarity: 'magic', mods: [] }],
        jewels: []
      }
    ],
    activeEquipmentSetId: '1',
    activePassiveSpecId: '1',
    passiveSpecs: [
      { id: '1', title: 'Endgame', allocated: { '100': true, '101': true, '200': true } }
    ],
    milestones: { '0': true, '2': true },
    targetStats: 'Spell Suppression / Attack Speed'
  };
  return {
    profile: { ...baseProfile, ...(overrides.profile || {}) },
    planner: { ...basePlanner, ...(overrides.planner || {}) }
  };
}

test('diffBuilds reports zero changes for identical builds', () => {
  const oldEntry = makeSampleEntry();
  const newEntry = makeSampleEntry();
  const diff = BuildDiff.diffBuilds(oldEntry, newEntry);
  assert.equal(diff.hasChanges, false);
  assert.equal(diff.counts.total, 0);
  assert.equal(diff.gearChanges.length, 0);
  assert.equal(diff.gemChanges.length, 0);
  assert.equal(diff.passiveChanges.length, 0);
});

test('diffBuilds detects gear replacements, same-item mod/rune edits, skill upgrades, and passive node names', () => {
  const oldEntry = makeSampleEntry();
  const newEntry = makeSampleEntry({
    profile: { level: '95' },
    planner: {
      equipmentSets: [
        {
          id: '1',
          title: 'Endgame',
          skills: '[Main] Lightning Arrow [Lv20] + Rapid Attacks I + Concentrated Area\nHerald of Thunder\n[Spirit] Wind Dancer',
          primary: {
            'Weapon 1': {
              slot: 'Weapon 1',
              name: 'Tempest Bow',
              baseType: 'Expert Dualstring Bow',
              rarity: 'rare',
              sockets: 2,
              runes: ['Perfect Iron Rune'],
              mods: ['185% increased Physical Damage', '+20% increased Attack Speed']
            },
            Helmet: {
              slot: 'Helmet',
              name: 'Alpha\'s Howl',
              baseType: 'Expert Hunter Hood',
              rarity: 'unique',
              mods: ['+100 to Spirit']
            },
            'Ring 2': {
              slot: 'Ring 2',
              name: 'Thief\'s Torment',
              baseType: 'Emerald Ring',
              rarity: 'unique',
              mods: ['Gain 50 Life per Enemy Hit with Attacks']
            }
          },
          utility: [{ slot: 'Flask 1', name: 'Ultimate Life Flask', baseType: 'Ultimate Life Flask', rarity: 'magic', mods: [] }],
          jewels: []
        },
        {
          id: '2',
          title: 'Uber Boss Swap',
          primary: {},
          utility: [],
          jewels: []
        }
      ],
      passiveSpecs: [
        { id: '1', title: 'Endgame', allocated: { '100': true, '200': true, '300': true, '301': true } }
      ]
    }
  });

  const nodeDict = {
    '101': { id: '101', name: 'Swift Killer', isNotable: true },
    '300': { id: '300', name: 'Acrobatics', isKeystone: true },
    '301': { id: '301', name: 'Small Dexterity', isNotable: false }
  };

  const diff = BuildDiff.diffBuilds(oldEntry, newEntry, {
    resolveNodeLabel: id => nodeDict[id] || null
  });

  assert.equal(diff.hasChanges, true);
  assert.equal(diff.metaChanges.length, 1);
  assert.equal(diff.metaChanges[0].from, '90');
  assert.equal(diff.metaChanges[0].to, '95');

  assert.deepEqual(diff.setChanges.added, ['Uber Boss Swap']);

  const weaponChange = diff.gearChanges.find(g => g.slot === 'Weapon 1');
  assert.equal(weaponChange.changeType, 'modified');
  assert.deepEqual(weaponChange.addedRunes, ['Perfect Iron Rune']);
  assert.deepEqual(weaponChange.removedRunes, ['Iron Rune']);
  assert.deepEqual(weaponChange.addedMods, ['185% increased Physical Damage']);
  assert.deepEqual(weaponChange.removedMods, ['150% increased Physical Damage']);

  const helmChange = diff.gearChanges.find(g => g.slot === 'Helmet');
  assert.equal(helmChange.changeType, 'replaced');
  assert.equal(helmChange.newItemLabel, 'Alpha\'s Howl (Expert Hunter Hood)');

  const ring2Change = diff.gearChanges.find(g => g.slot === 'Ring 2');
  assert.equal(ring2Change.changeType, 'added');

  const laGem = diff.gemChanges.find(g => g.groupName === 'Lightning Arrow');
  assert.equal(laGem.changeType, 'modified');
  assert.equal(laGem.oldLevel, 19);
  assert.equal(laGem.newLevel, 20);
  assert.deepEqual(laGem.addedSupports, ['Concentrated Area']);
  assert.deepEqual(laGem.removedSupports, ['Efficiency I']);

  const windDancer = diff.gemChanges.find(g => g.groupName === 'Wind Dancer');
  assert.equal(windDancer.changeType, 'added');

  assert.equal(diff.passiveChanges.length, 1);
  assert.equal(diff.passiveChanges[0].addedNodeCount, 2);
  assert.equal(diff.passiveChanges[0].removedNodeCount, 1);
  assert.deepEqual(diff.passiveChanges[0].addedNotableNames, ['Acrobatics']);
  assert.deepEqual(diff.passiveChanges[0].removedNotableNames, ['Swift Killer']);
});

test('mergeUpdatedBuild preserves local profile name, campaign milestones, notes, targetStats, and records history', () => {
  const oldEntry = makeSampleEntry({
    profile: { name: 'My Custom Named Build' }
  });
  const newDraft = makeSampleEntry({
    profile: { name: 'Author Updated Guide Name', level: '96', buildText: 'NEW_RAW' },
    planner: {
      milestones: {},
      targetStats: '',
      skills: '[Main] Lightning Arrow [Lv20] + Rapid Attacks I\nHerald of Thunder'
    }
  });

  const merged = BuildDiff.mergeUpdatedBuild(oldEntry, newDraft, {
    preserveName: true,
    preserveNotes: true,
    preserveMilestones: true,
    now: '2026-12-30T00:00:00.000Z'
  });

  assert.equal(merged.profile.name, 'My Custom Named Build');
  assert.equal(merged.profile.sourceTitle, 'Author Updated Guide Name');
  assert.equal(merged.profile.level, '96');
  assert.equal(merged.profile.notes, 'My personal leveling notes');
  assert.deepEqual(merged.planner.milestones, { '0': true, '2': true });
  assert.equal(merged.planner.targetStats, 'Spell Suppression / Attack Speed');
  assert.equal(merged.profile.updateHistory.length, 1);
  assert.equal(merged.profile.updateHistory[0].at, '2026-12-30T00:00:00.000Z');
  assert.ok(merged.profile.updateHistory[0].counts.total > 0);
});
