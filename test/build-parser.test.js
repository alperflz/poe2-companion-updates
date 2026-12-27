const test = require('node:test');
const assert = require('node:assert/strict');
const { deflateSync, deflateRawSync, gunzipSync } = require('node:zlib');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const {
  ASCENDANCY_CLASS,
  SPIRIT_SKILL_RX,
  getBundledCatalogue,
  decodeXmlEntities,
  inferItemClass,
  isTwoHandedWeapon,
  resolveBuildGemName,
  parsePobItem,
  parsePobXml,
  parsePoe2BuildJson,
  parsePoe2BuildZipBuffer,
  mergeMobalyticsDocument,
  parseMobalyticsDocument,
  decodePobInput,
  itemToTradeText
} = require('../src/build-parser');
const { parseItem, resolveBase } = require('../src/trade-item');

function encodePob(xml) {
  return deflateSync(Buffer.from(xml, 'utf8')).toString('base64url');
}

test('1 & 21. Single 2H weapon parsed once with accurate damage/DPS and no local double-counting', () => {
  const xml = `
  <PathOfBuilding>
    <Build className="Duelist" ascendClassName="Master at Arms" level="94" mainSocketGroup="1" />
    <Items activeItemSet="1">
      <Item id="1">
        Rarity: RARE
        Woe Edge
        Greatsword
        Item Level: 82
        Quality: 20
        Sockets: S S
        Physical Damage: 120-200
        Elemental Damage: 20-40 (Fire)
        Attacks per Second: 1.50
        Critical Strike Chance: 6.50
        Requires Level 72, 160 Str, 80 Dex
        140% increased Physical Damage
        +25 to Strength
      </Item>
      <ItemSet id="1" title="Main" useSecondWeaponSet="false">
        <Slot name="Weapon 1" itemId="1" />
      </ItemSet>
    </Items>
  </PathOfBuilding>`;
  const res = parsePobXml(xml);
  assert.equal(res.ok, true);
  assert.equal(res.equipmentSets.length, 1);
  const s1 = res.equipmentSets[0];
  const w1 = s1.primary['Weapon 1'];
  assert.ok(w1);
  assert.equal(w1.baseType, 'Greatsword');
  assert.equal(w1.name, 'Woe Edge');
  assert.equal(isTwoHandedWeapon(w1), true);
  // Weapon 2 must NOT be duplicated into primary slots
  assert.equal(s1.primary['Weapon 2'], undefined);
  assert.equal(s1.unresolved.length, 0);
  // Phys damage 120-200 avg 160 * 1.5 = 240; Ele 20-40 avg 30 * 1.5 = 45; Total = 285
  assert.equal(w1.offence.physDps, 240);
  assert.equal(w1.offence.eleDps, 45);
  assert.equal(w1.offence.totalDps, 285);
});

test('2, 3, 4. Dual Wield, Bow + Quiver, and special Giant Blood 2H + Shield stay distinct', () => {
  const xml = `
  <PathOfBuilding>
    <Build className="Warrior" ascendClassName="Titan" level="90" />
    <Items activeItemSet="1">
      <Item id="1">Rarity: RARE\nBlood Fang\nBroad Sword\nPhysical Damage: 50-90\nAttacks per Second: 1.60\n</Item>
      <Item id="2">Rarity: RARE\nIron Fang\nBroad Sword\nPhysical Damage: 45-85\nAttacks per Second: 1.60\n</Item>
      <Item id="3">Rarity: RARE\nStorm Bow\nDualstring Bow\nPhysical Damage: 60-110\nAttacks per Second: 1.25\n</Item>
      <Item id="4">Rarity: RARE\nHawk Quiver\nBroadhead Quiver\n+30% increased Bow Damage\n</Item>
      <Item id="5">Rarity: RARE\nTitan Maul\nCultist Greathammer\nItem Class: Two Hand Maces\nPhysical Damage: 150-250\nAttacks per Second: 1.10\n</Item>
      <Item id="6">Rarity: UNIQUE\nOaksworn\nSigil Crest Shield\nArmour: 240\nBlock Chance: 30%\n</Item>
      <ItemSet id="1" title="Dual Wield"><Slot name="Weapon 1" itemId="1"/><Slot name="Weapon 2" itemId="2"/></ItemSet>
      <ItemSet id="2" title="Bow Setup"><Slot name="Weapon 1" itemId="3"/><Slot name="Weapon 2" itemId="4"/></ItemSet>
      <ItemSet id="3" title="Giants Blood"><Slot name="Weapon 1" itemId="5"/><Slot name="Weapon 2" itemId="6"/></ItemSet>
    </Items>
  </PathOfBuilding>`;
  const res = parsePobXml(xml);
  assert.equal(res.equipmentSets.length, 3);
  const [dw, bow, gb] = res.equipmentSets;
  assert.equal(dw.primary['Weapon 1'].name, 'Blood Fang');
  assert.equal(dw.primary['Weapon 2'].name, 'Iron Fang');
  assert.equal(isTwoHandedWeapon(dw.primary['Weapon 1']), false);

  assert.equal(isTwoHandedWeapon(bow.primary['Weapon 1']), true);
  assert.equal(bow.primary['Weapon 2'].baseType, 'Broadhead Quiver');

  assert.equal(isTwoHandedWeapon(gb.primary['Weapon 1']), true);
  assert.equal(gb.primary['Weapon 2'].name, 'Oaksworn');
});

test('5, 6, 7, 8. Preserves real Equipment Set titles, separates Weapon Sets without inventing a 3rd set, and isolates empty slots', () => {
  const xml = `
  <PathOfBuilding>
    <Build className="Ranger" ascendClassName="Deadeye" level="95" />
    <Items activeItemSet="2">
      <Item id="1">Rarity: RARE\nCheap Bow\nShortbow\n</Item>
      <Item id="2">Rarity: RARE\nCheap Chest\nLeather Vest\nEvasion Rating: 300\n</Item>
      <Item id="3">Rarity: UNIQUE\nVoltaxic Rift\nFanatic Bow\nChaos Damage: 10-90\n</Item>
      <Item id="4">Rarity: RARE\nEndgame Chest\nFalconer's Jacket\nEvasion Rating: 1200\nSpirit: 40\n</Item>
      <Item id="5">Rarity: RARE\nSwap Wand\nAttuned Wand\n</Item>
      <Item id="6">Rarity: RARE\nSwap Focus\nCrystal Focus\n</Item>
      <Item id="7">Rarity: UNIQUE\nHeadhunter\nHeavy Belt\n</Item>
      <ItemSet id="1" title="Budget">
        <Slot name="Weapon 1" itemId="1"/>
        <Slot name="Body Armour" itemId="2"/>
      </ItemSet>
      <ItemSet id="2" title="Endgame" useSecondWeaponSet="true">
        <Slot name="Weapon 1" itemId="3"/>
        <Slot name="Body Armour" itemId="4"/>
        <Slot name="Weapon 1 Swap" itemId="5"/>
        <Slot name="Weapon 2 Swap" itemId="6"/>
        <Slot name="Belt" itemId="7"/>
      </ItemSet>
      <ItemSet id="3" title="High Investment">
        <Slot name="Weapon 1" itemId="3"/>
        <Slot name="Body Armour" itemId="4"/>
      </ItemSet>
    </Items>
  </PathOfBuilding>`;
  const res = parsePobXml(xml);
  assert.equal(res.activeItemSetId, '2');
  assert.deepEqual(res.equipmentSets.map(s => s.title), ['Budget', 'Endgame', 'High Investment']);
  const [budget, endgame, highInv] = res.equipmentSets;
  assert.equal(budget.primary['Body Armour'].baseType, 'Leather Vest');
  assert.equal(endgame.primary['Body Armour'].baseType, "Falconer's Jacket");
  assert.equal(endgame.primary['Body Armour'].defences.spirit, 40);
  // Active weapon set respected without creating an artificial 3rd weapon set
  assert.equal(endgame.activeWeaponSet, 2);
  assert.equal(endgame.weaponSets.length, 2);
  assert.equal(endgame.weaponSets[0].slots['Weapon 1'].name, 'Voltaxic Rift');
  assert.equal(endgame.weaponSets[1].slots['Weapon 1'].baseType, 'Attuned Wand');
  assert.equal(endgame.weaponSets[1].slots['Weapon 2'].baseType, 'Crystal Focus');
  // Empty slots remain undefined and never fall back to another set's belt
  assert.equal(budget.primary['Belt'], undefined);
  assert.equal(highInv.primary['Belt'], undefined);
  assert.equal(endgame.primary['Helmet'], undefined);
});

test('9, 10, 11, 12, 13, 15. Unique, Rare, Craft Base, Long Mod List, Corrupted/Mirrored, and Conditional Mods preserved cleanly', () => {
  const xml = `
  <PathOfBuilding>
    <Build className="Witch" ascendClassName="Infernalist" level="91" />
    <Items activeItemSet="1">
      <Item id="1">
        Rarity: UNIQUE
        Pragmatism
        Explorer Armour
        Item Level: 78
        Armour: 410
        Evasion Rating: 410
        Corrupted
        Charms use no Charges
      </Item>
      <Item id="2">
        Rarity: RARE
        Crafted: true
        Soldier Helm
        Item Level: 82
      </Item>
      <Item id="3">
        Rarity: RARE
        Doom Crown
        Paragon Greathelm
        Item Level: 84
        Quality: 20
        Sockets: S S
        Rune: Iron Rune
        Armour: 680
        Energy Shield: 210
        Requires Level 75, 110 Str, 110 Int
        Implicits: 2
        {enchant}+20% to Fire Resistance
        +15 to all Attributes
        +30 to Spirit
        {fractured}+112 to maximum Life
        {desecrated}18% increased Global Critical Strike Chance while a Rare or Unique Enemy is in Presence
        {crafted}+28% to Cold Resistance
        +38% to Lightning Resistance
        +34% to Chaos Resistance
        12% increased Rarity of Items found
        Regenerate 18.5 Life per second
        Adds 4 to 9 Physical Damage to Attacks
        -10% to Fire Resistance
        Corrupted
        Mirrored
      </Item>
      <ItemSet id="1" title="Main">
        <Slot name="Body Armour" itemId="1"/>
        <Slot name="Gloves" itemId="2"/>
        <Slot name="Helmet" itemId="3"/>
      </ItemSet>
    </Items>
  </PathOfBuilding>`;
  const res = parsePobXml(xml);
  const { primary } = res.equipmentSets[0];

  const uniq = primary['Body Armour'];
  assert.equal(uniq.rarity, 'unique');
  assert.equal(uniq.name, 'Pragmatism');
  assert.equal(uniq.flags.corrupted, true);
  assert.equal(uniq.isBaseOnly, false);

  const craftBase = primary['Gloves'];
  assert.equal(craftBase.baseType, 'Soldier Helm');
  assert.equal(craftBase.isBaseOnly, true);
  assert.equal(craftBase.mods.length, 0);
  // Irrelevant offensive fields are NOT zero-filled
  assert.equal(craftBase.offence.physDps, undefined);

  const doomCrown = primary['Helmet'];
  assert.equal(doomCrown.name, 'Doom Crown');
  assert.equal(doomCrown.quality, 20);
  assert.equal(doomCrown.itemLevel, 84);
  assert.equal(doomCrown.sockets, 2);
  assert.deepEqual(doomCrown.runes, ['Iron Rune']);
  assert.equal(doomCrown.defences.armour, 680);
  assert.equal(doomCrown.defences.energyShield, 210);
  assert.equal(doomCrown.levelReq, 75);
  assert.deepEqual(doomCrown.requirements, { str: 110, int: 110 });
  assert.equal(doomCrown.flags.corrupted, true);
  assert.equal(doomCrown.flags.mirrored, true);
  assert.equal(doomCrown.flags.fractured, true);
  assert.ok(doomCrown.modifiers.enchant.includes('+20% to Fire Resistance'));
  assert.equal(doomCrown.modifiers.implicit.length, 1);
  assert.ok(doomCrown.modifiers.fractured.includes('+112 to maximum Life'));
  assert.ok(doomCrown.modifiers.desecrated[0].includes('while a Rare or Unique Enemy is in Presence'));
  assert.ok(doomCrown.modifiers.crafted.includes('+28% to Cold Resistance'));
  // Signs, multi-number ranges, and decimals must remain verbatim
  assert.ok(doomCrown.mods.includes('Regenerate 18.5 Life per second'));
  assert.ok(doomCrown.mods.includes('Adds 4 to 9 Physical Damage to Attacks'));
  assert.ok(doomCrown.mods.includes('-10% to Fire Resistance'));
});

test('14. Unresolved BaseType and missing item reference handled gracefully without breaking build import', () => {
  const xml = `
  <PathOfBuilding>
    <Build className="Monk" ascendClassName="Invoker" />
    <Items activeItemSet="1">
      <Item id="1">Rarity: RARE\nMythical Prototype\nUnknown Custom BaseType XYZ\n+50 to Spirit\n</Item>
      <ItemSet id="1" title="Main">
        <Slot name="Body Armour" itemId="1"/>
        <Slot name="Amulet" itemId="999"/>
      </ItemSet>
    </Items>
  </PathOfBuilding>`;
  const res = parsePobXml(xml);
  assert.equal(res.ok, true);
  const s = res.equipmentSets[0];
  assert.equal(s.primary['Body Armour'].baseResolved, false);
  assert.equal(s.unresolved.length, 1);
  assert.deepEqual(s.unresolved[0], { slot: 'Amulet', itemId: '999' });
});

test('16 & 17. Flasks, arbitrary Charms, and Passive Tree Jewels with nodeId classified separately', () => {
  const xml = `
  <PathOfBuilding>
    <Build className="Huntress" ascendClassName="Amazon" />
    <Items activeItemSet="1">
      <Item id="1">Rarity: MAGIC\nSapping Ultimate Life Flask\nUltimate Life Flask\n50% increased Amount Recovered\n</Item>
      <Item id="2">Rarity: UNIQUE\nRite of Passage\nGolden Charm\n</Item>
      <Item id="3">Rarity: MAGIC\nSurgeon's Silver Charm\nSilver Charm\n</Item>
      <Item id="4">Rarity: MAGIC\nEndless Thawing Charm\nThawing Charm\n</Item>
      <Item id="5">Rarity: UNIQUE\nPrism of Belief\nDiamond\n+3 to Level of all Spark Skills\n</Item>
      <Item id="6">Rarity: RARE\nLoath Heart\nSapphire\n+12% increased Maximum Energy Shield\n</Item>
      <ItemSet id="1" title="Main">
        <Slot name="Flask 1" itemId="1"/>
        <Slot name="Charm 1" itemId="2"/>
        <Slot name="Charm 2" itemId="3"/>
        <Slot name="Charm 3" itemId="4"/>
      </ItemSet>
    </Items>
    <Tree activeSpec="1">
      <Spec nodes="101,102">
        <Sockets>
          <Socket nodeId="26725" itemId="5"/>
          <Socket nodeId="41263" itemId="6"/>
        </Sockets>
      </Spec>
    </Tree>
  </PathOfBuilding>`;
  const res = parsePobXml(xml);
  const s = res.equipmentSets[0];
  assert.equal(Object.keys(s.primary).length, 0);
  assert.equal(s.utility.length, 4);
  assert.equal(res.jewels.length, 2);
  assert.equal(res.jewels[0].name, 'Prism of Belief');
  assert.equal(res.jewels[0].nodeId, '26725');
  assert.equal(res.jewels[1].nodeId, '41263');
});

test('18 & 19. itemToTradeText round-trips cleanly through Trade parseItem & resolves against catalogue', () => {
  const cat = getBundledCatalogue();
  const rawGroups = JSON.parse(gunzipSync(readFileSync(path.join(__dirname, '..', 'assets', 'trade-items.json.gz'))).toString('utf8'));
  const xml = `
  <PathOfBuilding>
    <Build className="Ranger" ascendClassName="Deadeye" />
    <Items activeItemSet="1">
      <Item id="1">
        Rarity: UNIQUE
        Headhunter
        Heavy Belt
        Item Level: 80
        Corrupted
        +40 to Strength
        +40 to Dexterity
      </Item>
      <Item id="2">
        Rarity: RARE
        Dread Grasp
        Greatsword
        Item Level: 83
        Two Hand Swords
        +110 to maximum Life
      </Item>
      <ItemSet id="1" title="Endgame">
        <Slot name="Belt" itemId="1"/>
        <Slot name="Weapon 1" itemId="2"/>
      </ItemSet>
    </Items>
  </PathOfBuilding>`;
  const parsed = parsePobXml(xml);
  const belt = parsed.equipmentSets[0].primary['Belt'];
  const sword = parsed.equipmentSets[0].primary['Weapon 1'];

  const beltRaw = itemToTradeText(belt);
  const swordRaw = itemToTradeText(sword);
  const tradeBelt = parseItem(beltRaw);
  const tradeSword = parseItem(swordRaw);

  assert.equal(tradeBelt.rarity, 'unique');
  assert.equal(tradeBelt.name, 'Headhunter');
  assert.equal(tradeBelt.type, 'Heavy Belt');
  assert.equal(tradeBelt.corrupted, true);
  assert.equal(tradeBelt.level, 80);
  assert.ok(cat.findUnique('Headhunter', 'Heavy Belt'));
  assert.equal(resolveBase(tradeBelt, rawGroups).type, 'Heavy Belt');

  assert.equal(tradeSword.rarity, 'rare');
  assert.equal(tradeSword.name, 'Dread Grasp');
  assert.equal(tradeSword.type, 'Greatsword');
  assert.ok(cat.findBase('Greatsword'));
  assert.equal(resolveBase(tradeSword, rawGroups).type, 'Greatsword');

  // Filter deduplication simulation across active set (must never duplicate Weapon 2 for 2H)
  const itemsToExport = [
    ...Object.values(parsed.equipmentSets[0].primary),
    ...parsed.equipmentSets[0].utility,
    ...parsed.jewels
  ];
  const uniqueBases = [...new Set(itemsToExport.map(i => i.baseType).filter(Boolean))];
  assert.deepEqual(uniqueBases, ['Heavy Belt', 'Greatsword']);
});

test('20 & 22. Persistence JSON round-trip and PoB compressed share-code / Skill Spirit regression checks', () => {
  const xml = decodeXmlEntities(`
  <PathOfBuilding>
    <Build className="Duelist" ascendClassName="Master at Arms" level="88" mainSocketGroup="2" />
    <Skills activeSkillSet="1">
      <SkillSet id="1">
        <Skill slot="Body Armour" enabled="true" label="Herald">
          <Gem nameSpec="War Banner" level="19" enabled="true" />
          <Gem nameSpec="Prolonged Duration II" level="1" enabled="true" />
        </Skill>
        <Skill slot="Weapon 1" enabled="true">
          <Gem nameSpec="Eviscerate" level="20" enabled="true" />
          <Gem nameSpec="Close Combat II" level="1" enabled="true" />
        </Skill>
      </SkillSet>
    </Skills>
    <Items activeItemSet="1">
      <Item id="1">Rarity: RARE\nDemon &amp; Bane\nParagon Greathelm\n+50 to Armour\n</Item>
      <ItemSet id="1" title="Main"><Slot name="Helmet" itemId="1"/></ItemSet>
    </Items>
    <Tree activeSpec="1">
      <Spec nodes="1,2,3,4,5" URL="https://poe2db.tw/us/passive-skill-tree/AAA=" />
    </Tree>
  </PathOfBuilding>`);
  const shareCode = encodePob(xml);
  const decoded = decodePobInput(shareCode);
  assert.equal(decoded.ok, true);
  assert.equal(decoded.className, 'Duelist');
  assert.equal(ASCENDANCY_CLASS['master at arms'], 'Duelist');
  assert.equal(decoded.mainSkill, 'Eviscerate');
  assert.equal(decoded.nodeCount, 5);
  assert.ok(decoded.skills.includes('[Spirit] War Banner [Lv19] + Prolonged Duration II'));
  assert.ok(decoded.skills.includes('[Ana] Eviscerate [Lv20] + Close Combat II'));
  assert.equal(SPIRIT_SKILL_RX.test('War Banner'), true);

  // JSON round-trip persistence check
  const persisted = JSON.parse(JSON.stringify(decoded));
  assert.equal(persisted.equipmentSets[0].primary['Helmet'].name, 'Demon & Bane');
  assert.equal(inferItemClass('Paragon Greathelm', '', 'Helmet'), 'Helmets');
});

function buildZipEntry(fileName, contentStr) {
  const nameBuf = Buffer.from(fileName, 'utf8');
  const compressed = deflateRawSync(Buffer.from(contentStr, 'utf8'));
  const hdr = Buffer.alloc(30 + nameBuf.length);
  hdr.writeUInt32LE(0x04034b50, 0);
  hdr.writeUInt16LE(20, 4);
  hdr.writeUInt16LE(0, 6);
  hdr.writeUInt16LE(8, 8);
  hdr.writeUInt32LE(compressed.length, 18);
  hdr.writeUInt16LE(nameBuf.length, 26);
  nameBuf.copy(hdr, 30);
  return Buffer.concat([hdr, compressed]);
}

test('23. PoE2 .build JSON and ZIP archive parsing (Mobalytics Download Build File format)', () => {
  assert.equal(resolveBuildGemName('Metadata/Items/Gems/SkillGemEviscerate'), 'Eviscerate');
  assert.equal(resolveBuildGemName('Metadata/Items/Gems/SupportGemPersistence'), 'Prolonged Duration');
  assert.equal(resolveBuildGemName('Metadata/Items/Gems/SupportGemTwofold'), 'Heightened Charges');

  const act1Json = {
    name: 'ACT1 - Starter',
    ascendancy: 'Duelist1',
    passives: [101, 102, 103],
    inventory_slots: [
      { inventory_id: 'Weapon1', unique_name: 'Greentusk' },
      { inventory_id: 'Helm1', additional_text: 'Soldier Helm\n1. +45 to maximum Life\n2. +22% to Fire Resistance' }
    ],
    skills: [
      {
        id: 'Metadata/Items/Gems/SkillGemSlicingWinds',
        level_interval: [1, 10],
        support_skills: [{ id: 'Metadata/Items/Gems/SupportGemPersistence' }]
      }
    ]
  };

  const endgameJson = {
    name: 'Son Hali - Endgame',
    ascendancy: 'Duelist1',
    link: 'https://mobalytics.gg/poe-2/profile/test/builds/123',
    passives: Array.from({ length: 120 }, (_, i) => i + 1),
    inventory_slots: [
      { inventory_id: 'Weapon1', additional_text: 'Greatsword\n1. Adds 20 to 40 Physical Damage\n2. +18% to Attack Speed' },
      { inventory_id: 'Offhand1', additional_text: 'Greatsword\n1. +24% to Critical Hit Chance' },
      { inventory_id: 'Weapon2', unique_name: 'Greentusk' },
      { inventory_id: 'Offhand2', unique_name: 'Greentusk' },
      { inventory_id: 'Belt1', unique_name: 'Headhunter' },
      { inventory_id: 'Flask1', slot_x: 0, additional_text: 'Ultimate Life Flask\n1. 40% increased Amount Recovered' },
      { inventory_id: 'Charm1', slot_x: 0, unique_name: "Beira's Anguish" }
    ],
    skills: [
      {
        id: 'Metadata/Items/Gems/SkillGemEviscerate',
        level_interval: [19, 20],
        support_skills: [
          { id: 'Metadata/Items/Gems/SupportGemTwofold' },
          { id: 'Metadata/Items/Gems/SupportGemCloseCombat' },
          { id: 'Metadata/Items/Gems/SupportGemMomentum' },
          { id: 'Metadata/Items/Gems/SupportGemLifeThief' }
        ]
      },
      {
        id: 'Metadata/Items/Gems/SkillGemWarBanner',
        level_interval: [19, 20],
        support_skills: [{ id: 'Metadata/Items/Gems/SupportGemPersistence' }]
      }
    ]
  };

  const single = parsePoe2BuildJson(endgameJson);
  assert.equal(single.className, 'Duelist');
  assert.equal(single.ascendancy, 'Master at Arms');
  assert.equal(single.mainSkill, 'Eviscerate');
  assert.equal(single.nodeCount, 120);
  assert.equal(single.equipmentSets[0].weaponSets.length, 2);
  assert.equal(single.equipmentSets[0].weaponSets[1].slots['Weapon 1'].name, 'Greentusk');
  assert.equal(single.equipmentSets[0].primary['Belt'].baseType, 'Heavy Belt');
  assert.equal(single.equipmentSets[0].utility.length, 2);
  assert.ok(single.skills.includes('[Ana] Eviscerate [Lv19] + Heightened Charges + Close Combat + Momentum + Life Leech'));
  assert.ok(single.skills.includes('[Spirit] War Banner [Lv19] + Prolonged Duration'));

  const zipBuf = Buffer.concat([
    buildZipEntry('ACT1 - Starter.build', JSON.stringify(act1Json)),
    buildZipEntry('Son Hali - Endgame.build', JSON.stringify(endgameJson))
  ]);

  const zipRes = parsePoe2BuildZipBuffer(zipBuf, { activeVariantName: 'ACT1' });
  assert.equal(zipRes.equipmentSets.length, 2);
  assert.equal(zipRes.equipmentSets[0].title, 'ACT1');
  assert.equal(zipRes.equipmentSets[1].title, 'Son Hali');
  assert.equal(zipRes.activeItemSetId, '1');

  const decodedViaAutoZip = decodePobInput(zipBuf);
  assert.equal(decodedViaAutoZip.ok, true);
  assert.equal(decodedViaAutoZip.equipmentSets.length, 2);

  const decodedViaAutoJson = decodePobInput(JSON.stringify(endgameJson));
  assert.equal(decodedViaAutoJson.ok, true);
  assert.equal(decodedViaAutoJson.ascendancy, 'Master at Arms');
});

test('24. Mobalytics Weapon Set III (Set 3), jewels, runes, and fractured/desecrated modifiers preserved', () => {
  const baseZipBuild = parsePoe2BuildJson({
    name: 'Son Hali',
    ascendancy: 'Duelist1',
    inventory_slots: [
      { inventory_id: 'Weapon1', additional_text: 'Greatsword\n1. Adds 20 to 40 Physical Damage' },
      { inventory_id: 'Offhand1', additional_text: 'Greatsword\n1. +24% to Critical Hit Chance' },
      { inventory_id: 'Weapon2', unique_name: 'Greentusk' },
      { inventory_id: 'Helm1', additional_text: 'Paragon Greathelm\n1. +114 to maximum Mana\n2. +152 to maximum Life' }
    ]
  }, { variantTitle: 'Son Hali' });

  const mobaDoc = {
    tags: { data: [{ groupSlug: 'class', name: 'Duelist' }, { groupSlug: 'ascendancy', name: 'Master at Arms' }] },
    content: [{
      __typename: 'NgfDocumentCmWidgetContentVariantsV1',
      data: { childrenVariants: [{ id: 'v-son', title: 'Son Hali' }] }
    }],
    data: {
      name: 'Duelist Master Yi Buildi',
      buildVariants: {
        values: [{
          id: 'v-son',
          equipment: {
            helmet: {
              commonItem: {
                name: 'Paragon Greathelm',
                isUnique: false,
                iconURL: 'https://cdn.mobalytics.gg/helmet.webp',
                explicitDescriptions: [
                  { description: '+114 to maximum Mana', modifiers: ['fractured'] },
                  { description: '+152 to maximum Life', modifiers: ['desecrated'] }
                ]
              },
              runes: [{ slug: 'greater-glacial-rune', iconUrl: 'https://cdn.mobalytics.gg/socket.avif' }]
            },
            mainHand: {
              set1: { commonItem: { name: 'Greatsword', isUnique: false } },
              set2: { commonItem: { slug: 'greentusk', name: 'Greentusk', isUnique: true } },
              set3: null
            },
            offHand: {
              set1: { commonItem: { name: 'Greatsword', isUnique: false } },
              set2: null,
              set3: {
                commonItem: {
                  slug: 'arvils-wheel',
                  name: "Arvil's Wheel",
                  isUnique: true,
                  iconURL: 'https://cdn.mobalytics.gg/arvil.webp',
                  explicitDescriptions: [{ description: '72% increased Armour and Evasion', modifiers: null }]
                },
                runes: null
              }
            }
          },
          passiveTree: {
            jewels: [{ jewelSlug: 'pale-sovereigns-demand', isUnique: true, nodeSlug: 'node-11753', iconURL: 'https://cdn.mobalytics.gg/jewel.webp' }]
          },
          skillGems: {
            gems: [{ activeSkill: { name: 'Eviscerate', level: 20, iconURL: 'https://cdn.mobalytics.gg/evis.webp' }, supportGems: [] }]
          }
        }]
      }
    }
  };

  mergeMobalyticsDocument(baseZipBuild, mobaDoc);
  const sonSet = baseZipBuild.equipmentSets[0];
  assert.equal(sonSet.weaponSets.length, 3);
  assert.equal(sonSet.weaponSets[2].id, 3);
  assert.equal(sonSet.weaponSets[2].label, 'Weapon Set III');
  assert.equal(sonSet.weaponSets[2].slots['Weapon 1'], null);
  assert.equal(sonSet.weaponSets[2].slots['Weapon 2'].name, "Arvil's Wheel");
  assert.equal(sonSet.primary['Helmet'].flags.fractured, true);
  assert.deepEqual(sonSet.primary['Helmet'].runes, ['Greater Glacial Rune']);
  assert.equal(baseZipBuild.jewels.length, 1);
  assert.equal(baseZipBuild.jewels[0].name, "Pale Sovereign's Demand");
  assert.equal(baseZipBuild.jewels[0].nodeId, '11753');
  assert.equal(baseZipBuild.iconMap["arvil's wheel"], 'https://cdn.mobalytics.gg/arvil.webp');

  const standalone = parseMobalyticsDocument(mobaDoc, { activeVariantName: 'Son Hali' });
  assert.equal(standalone.className, 'Duelist');
  assert.equal(standalone.ascendancy, 'Master at Arms');
  assert.equal(standalone.equipmentSets[0].weaponSets.length, 3);
  assert.equal(standalone.equipmentSets[0].weaponSets[2].slots['Weapon 2'].name, "Arvil's Wheel");
});
