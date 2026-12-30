'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const GearEditor = require('../src/gear-editor');
const ReleaseNotes = require('../src/release-notes');

test('flattenTradeCatalogue & filterCatalogueForSlot accurately classifies real PoE 2 catalogue bases and uniques', () => {
  const gz = fs.readFileSync(path.join(__dirname, '..', 'assets', 'trade-items.json.gz'));
  const rawCats = JSON.parse(gunzipSync(gz).toString('utf8'));
  const flat = GearEditor.flattenTradeCatalogue(rawCats);
  assert.ok(flat.length > 500, 'Expected hundreds of bundled PoE 2 catalogue items');
  assert.equal(flat.some(e => /^INCOMPLETE$/i.test(e.name) || /^INCOMPLETE$/i.test(e.baseType)), false, 'INCOMPLETE placeholders must be excluded');

  const w1 = GearEditor.filterCatalogueForSlot(flat, 'Weapon 1', { query: 'Greatsword', rarity: 'base', limit: 20 });
  assert.ok(w1.some(e => /Greatsword/i.test(e.baseType)), 'Greatsword should appear in Weapon 1');

  const w2 = GearEditor.filterCatalogueForSlot(flat, 'Weapon 2', { query: 'Quiver', rarity: 'base', limit: 20 });
  assert.ok(w2.some(e => /Quiver/i.test(e.baseType)), 'Quivers should appear in Weapon 2');

  const w2Focus = GearEditor.filterCatalogueForSlot(flat, 'Weapon 2', { query: 'Focus', rarity: 'base', limit: 20 });
  assert.ok(w2Focus.some(e => /Focus/i.test(e.baseType)), 'Foci should appear in Weapon 2');

  const belts = GearEditor.filterCatalogueForSlot(flat, 'Belt', { query: 'Headhunter', rarity: 'unique', limit: 10 });
  assert.ok(belts.some(e => e.name === 'Headhunter' && /Belt/i.test(e.baseType)), 'Headhunter should resolve under Belt');
});

test('scaleStatLine & buildSlotItemFromEditor upgrade stats and preserve stats when swapping bases', () => {
  const prev = {
    slot: 'Weapon 1',
    rarity: 'rare',
    name: 'Entropy Razor',
    baseType: 'Greatsword',
    implicits: ['+10% to Accuracy Rating'],
    explicits: ['+100 to maximum Life', '120% increased Physical Damage', 'Grants Skill: Level 10 Tempest'],
    runeNames: ['Iron Rune']
  };
  const scaled = GearEditor.scaleModifierList(prev.explicits, 20);
  assert.equal(scaled[0], '+120 to maximum Life');
  assert.equal(scaled[1], '144% increased Physical Damage');
  assert.equal(scaled[2], 'Grants Skill: Level 10 Tempest');

  const swapped = GearEditor.buildSlotItemFromEditor(prev, {
    baseType: 'Cultist Greathammer',
    rarity: 'rare',
    keepStats: true
  }, 'Weapon 1');
  assert.equal(swapped.baseType, 'Cultist Greathammer');
  assert.equal(swapped.itemClass, 'Two Hand Maces');
  assert.equal(swapped.isTwoHanded, true);
  assert.deepEqual(swapped.explicits, prev.explicits);
  assert.deepEqual(swapped.augments, ['Iron Rune']);
});

test('applySlotItemToModel updates equipment sets, multi-weapon-sets, jewels, and clears slots cleanly', () => {
  const baseSets = [{
    id: '1',
    title: 'Endgame',
    activeWeaponSet: 2,
    primary: { Helmet: { baseType: 'Greathelm', rarity: 'rare' } },
    weaponSets: [
      { id: 1, label: 'Weapon Set 1', slots: { 'Weapon 1': { baseType: 'Greatsword', rarity: 'rare' } } },
      { id: 2, label: 'Weapon Set 2', slots: { 'Weapon 1': { baseType: 'Longbow', rarity: 'rare' } } }
    ],
    utility: [],
    jewels: [],
    unresolved: [{ slot: 'Gloves', itemId: 99 }]
  }];

  const newBow = { baseType: 'Expert Dualstring Bow', rarity: 'rare', explicits: ['+25% increased Attack Speed'] };
  const afterWs2 = GearEditor.applySlotItemToModel({
    sets: baseSets,
    activeEquipmentSetId: '1',
    activeWeaponSetId: 2,
    slotKey: 'Weapon 1',
    nextItem: newBow
  });
  assert.equal(afterWs2.equipmentSets[0].weaponSets[1].slots['Weapon 1'].baseType, 'Expert Dualstring Bow');
  assert.equal(afterWs2.equipmentSets[0].weaponSets[0].slots['Weapon 1'].baseType, 'Greatsword');

  const cleared = GearEditor.applySlotItemToModel({
    sets: afterWs2.equipmentSets,
    activeEquipmentSetId: '1',
    activeWeaponSetId: 1,
    slotKey: 'Helmet',
    nextItem: null
  });
  assert.equal(cleared.equipmentSets[0].primary.Helmet, undefined);
});

test('recordPriceHistoryEntry deduplicates lookups and filters cleanly', () => {
  let list = [];
  list = GearEditor.recordPriceHistoryEntry(list, {
    raw: 'Rarity: Unique\nHeadhunter\nHeavy Belt',
    title: 'Headhunter',
    baseType: 'Heavy Belt',
    rarity: 'unique',
    league: 'Conquerors of Wraeclast'
  });
  list = GearEditor.recordPriceHistoryEntry(list, {
    raw: 'Rarity: Unique\nHeadhunter\nHeavy Belt',
    title: 'Headhunter',
    baseType: 'Heavy Belt',
    rarity: 'unique',
    league: 'Conquerors of Wraeclast',
    priceSummary: '45–60 Divine (12)',
    totalListings: 12
  });
  assert.equal(list.length, 1);
  assert.equal(list[0].priceSummary, '45–60 Divine (12)');
  assert.equal(GearEditor.filterPriceHistory(list, 'headhunter').length, 1);
  assert.equal(GearEditor.filterPriceHistory(list, 'wand').length, 0);
});

test('flattenTradeStats, filterTradeStats & instantiateStatTemplate work against bundled trade-stats.json.gz', () => {
  const gz = fs.readFileSync(path.join(__dirname, '..', 'assets', 'trade-stats.json.gz'));
  const rawStats = JSON.parse(gunzipSync(gz).toString('utf8'));
  const flatStats = GearEditor.flattenTradeStats(rawStats);
  assert.ok(flatStats.length > 1000, 'Expected full bundled trade stat catalogue');

  const lifeStats = GearEditor.filterTradeStats(flatStats, { query: 'maximum life', kind: 'explicit', limit: 20 });
  assert.ok(lifeStats.some(s => s.template === '# to maximum Life'));
  assert.equal(GearEditor.instantiateStatTemplate('# to maximum Life', 120), '+120 to maximum Life');
  assert.equal(GearEditor.instantiateStatTemplate('Adds # to # Physical Damage', 15, 32), 'Adds 15 to 32 Physical Damage');
});

test('ReleaseNotes v0.8.1 through v0.9.1 have complete bilingual EN and TR entries', () => {
  const allEn = ReleaseNotes.getAllNotesLocalized('en');
  const allTr = ReleaseNotes.getAllNotesLocalized('tr');
  assert.deepEqual(allEn.map(n => n.version), ['0.9.1', '0.9.0', '0.8.15', '0.8.14', '0.8.13', '0.8.12', '0.8.11', '0.8.10', '0.8.9', '0.8.8', '0.8.7', '0.8.6', '0.8.5', '0.8.4', '0.8.3', '0.8.2', '0.8.1']);
  assert.equal(allTr.length, allEn.length);
  allEn.forEach((en, idx) => {
    const tr = allTr[idx];
    assert.ok(en.sections.length >= 1);
    assert.equal(tr.sections.length, en.sections.length);
    assert.notEqual(tr.title, en.title);
    assert.notEqual(tr.summary, en.summary);
  });
});

test('ALPER_V3_9_Conquerors.filter has valid UTF-8 characters, balanced BaseType quotes, and bundled portraits exist', () => {
  const filterTxt = fs.readFileSync(path.join(__dirname, '..', 'assets', 'ALPER_V3_9_Conquerors.filter'), 'utf8');
  assert.equal(/Ã|\uFFFD/.test(filterTxt), false, 'Default filter must not contain UTF-8 mojibake');
  assert.ok(filterTxt.includes('"Mórrigan\'s Insight"'));
  assert.ok(filterTxt.includes('"Oisín\'s Oath"'));
  for (const line of filterTxt.split(/\r?\n/)) {
    if (/^\s*BaseType\b/.test(line)) {
      const qCount = (line.match(/"/g) || []).length;
      assert.equal(qCount % 2, 0, `Unbalanced quotes in filter line: ${line}`);
    }
  }
  const portraitsDir = path.join(__dirname, '..', 'assets', 'portraits');
  for (const expected of ['duelist.webp', 'master-at-arms.webp', 'ranger.webp', 'deadeye.webp', 'warrior.webp', 'titan.webp', 'sorceress.webp', 'stormweaver.webp', 'witch.webp', 'infernalist.webp', 'monk.webp', 'invoker.webp', 'mercenary.webp', 'witchhunter.webp', 'huntress.webp', 'amazon.webp', 'druid.webp', 'shaman.webp']) {
    const p = path.join(portraitsDir, expected);
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 10000, `Missing portrait asset: ${expected}`);
  }
});
