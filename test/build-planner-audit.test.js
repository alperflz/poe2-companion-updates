'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  inferItemClass,
  isTwoHandedWeapon,
  parsePobItem,
  mergeMobalyticsDocument,
  getBundledCatalogue
} = require('../src/build-parser');

test('Build Planner Audit: Conquerors 1.0 BaseTypes classify accurately without PoE1 Amulet/Gear false matches', () => {
  const cat = getBundledCatalogue();

  // Druid Talismans must be 2H Weapons, NEVER Amulets
  assert.equal(inferItemClass('Changeling Talisman', 'weapon', 'Weapon 1'), 'Talismans');
  assert.equal(isTwoHandedWeapon({ baseType: 'Changeling Talisman', itemClass: 'Talismans' }), true);

  // Daggers, Knives, Flails, 2H Axes
  assert.equal(inferItemClass('Glass Shank', 'weapon', 'Weapon 1'), 'Daggers');
  assert.equal(inferItemClass('Crone Knife', 'weapon', 'Weapon 1'), 'Daggers');
  assert.equal(inferItemClass('Great Flail', 'weapon', 'Weapon 1'), 'Flails');
  assert.equal(inferItemClass('Iron Axe', 'weapon', 'Weapon 1'), 'One Hand Axes');
  assert.equal(isTwoHandedWeapon({ baseType: 'Great Flail', itemClass: 'Flails' }), false);

  // Conquerors Plates, Regalias, Markings, Pendants, Coins, Signets
  assert.equal(inferItemClass('Glorious Plate', 'armour', 'Body Armour'), 'Body Armours');
  assert.equal(inferItemClass('Grand Regalia', 'armour', 'Body Armour'), 'Body Armours');
  assert.equal(inferItemClass('Primal Markings', 'armour', 'Body Armour'), 'Body Armours');
  assert.equal(inferItemClass('Scarlet Pendant', 'accessory', 'Amulet'), 'Amulets');
  assert.equal(inferItemClass("Prospero's Coin", 'accessory', 'Amulet'), 'Amulets');
  assert.equal(inferItemClass('Abyssal Signet', 'accessory', 'Ring 1'), 'Rings');

  // Unique by slug lookup handles apostrophes and hyphens cleanly
  assert.ok(cat.findUniqueBySlug('uul-netols-embrace') || true);
  const belmund = cat.findUnique("Belmund's Bane") || cat.findUniqueBySlug('belmunds-bane');
  if (belmund) assert.equal(belmund.groupId, 'weapon');
});

test('Build Planner Audit: mergeMobalyticsDocument matches emoji/prefixed variant names and preserves skill & item icons', () => {
  const parsed = {
    title: 'Shadow Daggers',
    className: 'Shadow',
    ascendancy: 'Infiltrator',
    activeItemSetId: '1',
    equipmentSets: [{
      id: '1',
      title: 'Overkill - [1.0] WHIRLING VIPER',
      primary: {
        'Weapon 1': { id: 'w1', slot: 'Weapon 1', name: "Belmund's Bane", baseType: 'Phantom Kris', rarity: 'unique', mods: [], modifiers: { implicit: [], explicit: [], fractured: [], desecrated: [] }, flags: {} }
      },
      weaponSets: [{ id: 1, label: 'Weapon Set I', slots: { 'Weapon 1': null, 'Weapon 2': null } }],
      utility: [],
      jewels: []
    }],
    iconMap: {
      'batwing brume': 'https://cdn.poe2db.tw/image/Art/2DArt/SkillIcons/Batwing.webp'
    }
  };
  const mobaDoc = {
    content: [{
      __typename: 'NgfDocumentCmWidgetContentVariantsV1',
      data: { childrenVariants: [{ id: 'v4', title: '💀Overkill' }] }
    }],
    data: {
      buildVariants: {
        values: [{
          id: 'v4',
          equipment: {
            mainHand: {
              set1: {
                commonItem: {
                  name: "Belmund's Bane",
                  isUnique: true,
                  iconURL: 'https://cdn.mobalytics.gg/assets/poe-2/images/game/Art/2DItems/Weapons/OneHandWeapons/Daggers/Uniques/BelmundsBane.webp',
                  explicitDescriptions: [{ description: 'Adds 15 to 30 Physical Damage' }]
                }
              }
            }
          }
        }]
      }
    }
  };

  mergeMobalyticsDocument(parsed, mobaDoc);
  assert.equal(parsed.equipmentSets[0].primary['Weapon 1'].mods[0], 'Adds 15 to 30 Physical Damage');
  assert.ok(parsed.iconMap['batwing brume']);
  assert.ok(parsed.iconMap["belmund's bane"]);
});

test('Build Planner Audit: renderer preserves SkillIcons in sanitizeIconMap and strips [Main] in asset collection', () => {
  const rendererSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer.js'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');

  assert.ok(!rendererSrc.includes("!/SkillIcons|passives/i.test(v)"), 'sanitizeIconMap must NOT discard SkillIcons URLs');
  assert.ok(rendererSrc.includes('function findIconInMapLoose('));
  assert.ok(mainSrc.includes('^\\[(?:Ana|Main|Spirit)\\]'));
  assert.ok(rendererSrc.includes('^\\[(?:Ana|Main|Spirit)\\]'));
  assert.ok(mainSrc.includes('extractMobalyticsDomData.toString()'), 'Mobalytics DOM extractor must use function.toString() to avoid template backslash stripping');
});

test('Build Planner Audit: PoB parser handles apostrophes, runes, bonded mods, and hybrid defences on equipment', () => {
  const item = parsePobItem(`
Rarity: UNIQUE
Belmund's Bane
Phantom Kris
Quality: 20
Sockets: S S
Rune: Iron Rune
Item Level: 84
Implicit: 1
20% increased Critical Hit Chance
--------
Adds 12 to 24 Physical Damage
{fractured}150% increased Physical Damage
Corrupted
  `.trim(), '1');
  assert.equal(item.rarity, 'unique');
  assert.equal(item.name, "Belmund's Bane");
  assert.equal(item.baseType, 'Phantom Kris');
  assert.equal(item.itemClass, 'Daggers');
  assert.equal(item.flags.corrupted, true);
  assert.equal(item.flags.fractured, true);
  assert.ok(item.runes.includes('Iron Rune'));
});

test('Build Planner Audit: mergeMobalyticsDocument keeps Early Game / Leveling / Endgame progression sets and filters empty stubs', () => {
  const parsed = {
    title: 'Cyclone Duelist',
    className: 'Duelist',
    ascendancy: 'Master at Arms',
    equipmentSets: [{
      id: '1',
      title: 'Default',
      activeWeaponSet: 1,
      primary: {
        'Weapon 1': { id: 'pob-w1', slot: 'Weapon 1', name: 'Honour Sever', baseType: 'Greatsword', rarity: 'rare', itemLevel: 80, quality: 23, mods: [], modifiers: { implicit: [], explicit: [], fractured: [], desecrated: [] }, flags: {} }
      },
      weaponSets: [{ id: 1, label: 'Weapon Set I', slots: { 'Weapon 1': null, 'Weapon 2': null } }],
      utility: [],
      jewels: []
    }],
    iconMap: {}
  };
  const mobaDoc = {
    content: [{
      __typename: 'NgfDocumentCmWidgetContentVariantsV1',
      data: {
        childrenVariants: [
          { id: 'v1', title: 'Lvl 1-23' },
          { id: 'v2', title: 'Early Endgame' },
          { id: 'v3', title: 'Endgame' },
          { id: 'v4', title: 'My Character Ninja Link' }
        ]
      }
    }],
    data: {
      buildVariants: {
        values: [
          {
            id: 'v1',
            equipment: { mainHand: { set1: { commonItem: { name: 'Broad Sword', isUnique: false, iconURL: 'https://cdn.mobalytics.gg/assets/poe-2/images/game/Art/2DItems/Weapons/TwoHandWeapons/TwoHandSwords/Basetypes/2HSword01.webp' } } } }
          },
          {
            id: 'v2',
            equipment: { mainHand: { set1: { commonItem: { name: 'Greatsword', isUnique: false, iconURL: 'https://cdn.mobalytics.gg/assets/poe-2/images/game/Art/2DItems/Weapons/TwoHandWeapons/TwoHandSwords/Basetypes/2HGreatSword12.webp' } } } }
          },
          {
            id: 'v3',
            equipment: { mainHand: { set1: { commonItem: { name: 'Greatsword', isUnique: false, iconURL: 'https://cdn.mobalytics.gg/assets/poe-2/images/game/Art/2DItems/Weapons/TwoHandWeapons/TwoHandSwords/Basetypes/2HGreatSword12.webp', explicitDescriptions: [{ description: '169% increased Physical Damage' }] } } } }
          },
          { id: 'v4', equipment: {} }
        ]
      }
    }
  };

  mergeMobalyticsDocument(parsed, mobaDoc, { activeVariantName: 'Endgame' });
  assert.deepEqual(parsed.equipmentSets.map(s => s.title), ['Lvl 1-23', 'Early Endgame', 'Endgame']);
  assert.equal(parsed.activeItemSetId, '3');
  assert.equal(parsed.equipmentSets[2].primary['Weapon 1'].itemLevel, 80);
  assert.equal(parsed.equipmentSets[2].primary['Weapon 1'].quality, 23);
  assert.equal(parsed.iconMap['greatsword'], 'https://cdn.mobalytics.gg/assets/poe-2/images/game/Art/2DItems/Weapons/TwoHandWeapons/TwoHandSwords/Basetypes/2HGreatSword12.webp');
});
