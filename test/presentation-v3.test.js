const test = require('node:test');
const assert = require('node:assert/strict');

const {
  resolveItemPresentation,
  isBareSocketableName,
  detectAugmentType,
  buildSocketSummary,
  classifyUtilityKind,
  buildModifierDisplayGroups
} = require('../src/item-presentation');
const { parsePobXml, parsePobItem, itemToTradeText } = require('../src/build-parser');

test('Item naming hierarchy: Rare puts BaseType primary, Unique puts Unique name primary, Trade text unchanged', () => {
  const rareItem = {
    rarity: 'rare',
    name: 'Entropy Razor',
    baseType: 'Greatsword',
    itemClass: 'Two Hand Swords',
    itemLevel: 82,
    modifiers: { explicit: ['140% increased Physical Damage'], implicit: [], rune: [], bonded: [], crafted: [], fractured: [], desecrated: [], enchant: [] }
  };
  const rarePres = resolveItemPresentation(rareItem);
  assert.equal(rarePres.primaryName, 'Greatsword');
  assert.equal(rarePres.secondaryName, 'Entropy Razor');

  // Display hierarchy must not mutate real item fields or Trade export text
  const tradeRaw = itemToTradeText(rareItem);
  assert.ok(tradeRaw.includes('\nEntropy Razor\nGreatsword\n'));

  const magicItem = { rarity: 'magic', name: '', baseType: 'Sapping Ultimate Life Flask', itemClass: 'Flasks' };
  const magicPres = resolveItemPresentation(magicItem);
  assert.equal(magicPres.primaryName, 'Sapping Ultimate Life Flask');

  const uniqueItem = { rarity: 'unique', name: 'Headhunter', baseType: 'Heavy Belt', itemClass: 'Belts' };
  const uniqPres = resolveItemPresentation(uniqueItem);
  assert.equal(uniqPres.primaryName, 'Headhunter');
  assert.equal(uniqPres.secondaryName, 'Heavy Belt');
});

test('Sockets, Runes, Soul Cores, Augmentation Effects and Bonded modifiers separated cleanly', () => {
  const item = parsePobItem(`
    Rarity: RARE
    Havoc Grasp
    Paragon Greathelm
    Item Level: 84
    Sockets: S S
    Rune: Soul Core of Azcapa
    Implicits: 2
    {rune}+15% increased Spirit
    {rune}Bonded: +25 to maximum Life
    +110 to maximum Life
    +110 to maximum Life
    +32% to Cold Resistance
  `, '10');

  // Bare Soul Core name goes to socketedAugments / runes, NEVER modifiers or mod counts
  assert.deepEqual(item.runes, ['Soul Core of Azcapa']);
  assert.equal(item.socketedAugments.length, 1);
  assert.equal(item.socketedAugments[0].augmentType, 'soul_core');
  assert.equal(item.socketedAugments[0].typeLabel, 'Soul Core');

  const summary = buildSocketSummary(item);
  assert.equal(summary.total, 2);
  assert.equal(summary.occupied, 1);
  assert.equal(summary.empty, 1);
  assert.equal(summary.sockets[0].state, 'occupied');
  assert.equal(summary.sockets[1].state, 'empty');

  const groups = buildModifierDisplayGroups(item);
  const byKey = Object.fromEntries(groups.map(g => [g.key, g.lines]));
  assert.deepEqual(byKey.rune, ['+15% increased Spirit']);
  assert.deepEqual(byKey.bonded, ['Bonded: +25 to maximum Life']);
  // Duplicate '+110 to maximum Life' deduplicated cleanly
  assert.deepEqual(byKey.explicit, ['+110 to maximum Life', '+32% to Cold Resistance']);
  assert.equal(isBareSocketableName('Greater Iron Rune'), true);
  assert.equal(isBareSocketableName('+15% to Fire Resistance'), false);
  assert.equal(detectAugmentType('Soul Core of Azcapa'), 'soul_core');
});

test('Utility classification separates Flasks vs Charms strictly by metadata', () => {
  const xml = `
  <PathOfBuilding>
    <Build className="Ranger" ascendClassName="Deadeye" />
    <Items activeItemSet="1">
      <Item id="1">Rarity: MAGIC\nUltimate Life Flask\n</Item>
      <Item id="2">Rarity: UNIQUE\nRite of Passage\nGolden Charm\n</Item>
      <Item id="3">Rarity: MAGIC\nTopaz Charm\n</Item>
      <ItemSet id="1" title="Main">
        <Slot name="Flask 1" itemId="1"/>
        <Slot name="Charm 1" itemId="2"/>
        <Slot name="Charm 2" itemId="3"/>
      </ItemSet>
    </Items>
  </PathOfBuilding>`;
  const parsed = parsePobXml(xml);
  const util = parsed.equipmentSets[0].utility;
  assert.equal(util.length, 3);
  assert.equal(classifyUtilityKind(util[0]), 'flask');
  assert.equal(classifyUtilityKind(util[1]), 'charm');
  assert.equal(classifyUtilityKind(util[2]), 'charm');
});

test('Augment registry resolves slot-specific effects for Perfect Iron Rune, Astrid Creativity (+1 Crafted Mod), and Idols', () => {
  const greatsword = {
    itemClass: 'Two Hand Swords',
    baseType: 'Greatsword',
    sockets: 2,
    runes: ['Perfect Iron Rune', "Astrid's Creativity"]
  };
  const summary = buildSocketSummary(greatsword);
  assert.equal(summary.occupied, 2);
  assert.equal(summary.sockets[0].name, 'Perfect Iron Rune');
  assert.equal(summary.sockets[0].primaryEffect, '20% increased Physical Damage');
  assert.ok(summary.sockets[0].allEffects.length >= 2);
  assert.match(summary.sockets[0].icon, /cdn\.poe2db\.tw/);

  assert.equal(summary.sockets[1].name, "Astrid's Creativity");
  assert.equal(summary.sockets[1].primaryEffect, 'Can have 1 additional Crafted Modifiers');
  assert.deepEqual(summary.sockets[1].enchants, ['Socket-bound']);

  const wandSummary = buildSocketSummary({ itemClass: 'Wands', baseType: 'Attuned Wand', sockets: 1, runes: ['Perfect Iron Rune'] });
  assert.equal(wandSummary.sockets[0].primaryEffect, '60% increased Spell Damage');
});
