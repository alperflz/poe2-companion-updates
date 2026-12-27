const { readFileSync } = require('node:fs');
const path = require('node:path');
const { gunzipSync, inflateSync, inflateRawSync } = require('node:zlib');
const {
  isBareSocketableName,
  detectAugmentType,
  formatAugmentTypeLabel,
  buildSocketSummary,
  buildModifierDisplayGroups
} = require('./item-presentation');
const PassiveTreeData = require('./passive-tree-data');
const PassiveTreeParser = require('./passive-tree-parser');

function getPassiveTreeSafe() {
  try { return PassiveTreeData.getBundledTree(); } catch { return null; }
}

const ASCENDANCY_CLASS = {
  deadeye: 'Ranger', pathfinder: 'Ranger',
  infernalist: 'Witch', bloodmage: 'Witch', 'blood mage': 'Witch', lich: 'Witch', 'abyssal lich': 'Witch',
  stormweaver: 'Sorceress', chronomancer: 'Sorceress', 'disciple of varashta': 'Sorceress',
  invoker: 'Monk', 'acolyte of chayula': 'Monk', chayula: 'Monk',
  titan: 'Warrior', warbringer: 'Warrior', 'smith of kitava': 'Warrior',
  witchhunter: 'Mercenary', 'gemling legionnaire': 'Mercenary', tactician: 'Mercenary',
  amazon: 'Huntress', ritualist: 'Huntress',
  shaman: 'Druid', oracle: 'Druid',
  'master at arms': 'Duelist', gladiator: 'Duelist', champion: 'Duelist', slayer: 'Duelist',
  assassin: 'Shadow'
};

const SPIRIT_SKILL_RX = /^(?:Herald|Archmage|Wind Dancer|Combat Frenzy|Cast on|Raging Spirits|Blasphemy|Attrition|Ghost Dance|Grim Feast|Blink|Withering Presence|Lingering Illusion|Time of Need|Berserk|Charge Infusion|Overwhelming Presence|Alchemist's Boon|Scavenged Plating|Magma Barrier|Sacrifice|Purity|War Banner|Defiance Banner|Dread Banner|Arctic Armour|Vitality|Clarity|Precision|Cannibalism|Blood of the Arena|Sand of the Dunes|Blood Pool|Convalescence|Elemental Conflux|Plague Bearer|Companion|Tame Beast)/i;

const TWO_HAND_CLASSES = new Set(['Bows', 'Crossbows', 'Staves', 'Quarterstaves', 'Warstaves', 'Two Hand Swords', 'Two Hand Axes', 'Two Hand Maces', 'Talismans']);
const TWO_HAND_BASE_RX = /\b(?:Greatsword|Greatblade|Greathammer|Greatmace|Greataxe|Quarterstaff|Longstaff|Warstaff|Talisman|Crossbow|Bow)\b/i;

const PRIMARY_SLOT_IDS = [
  'Weapon 1', 'Weapon 2', 'Helmet', 'Body Armour', 'Gloves', 'Boots', 'Amulet', 'Ring 1', 'Ring 2', 'Belt'
];

let cachedCatalogue = null;

function decodeXmlEntities(value) {
  return String(value || '')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function createItemCatalogue(groups) {
  const baseMap = new Map();
  const uniqueMap = new Map();
  const uniqueSlugMap = new Map();
  for (const grp of Array.isArray(groups) ? groups : []) {
    const groupId = grp.id || 'other';
    for (const entry of grp.entries || []) {
      if (!entry?.type) continue;
      const typeKey = entry.type.toLowerCase();
      if (entry.flags?.unique && entry.name) {
        const hit = { groupId, name: entry.name, type: entry.type, disc: entry.disc || '' };
        const uKey = `${entry.name.toLowerCase()}|${typeKey}`;
        if (!uniqueMap.has(uKey)) uniqueMap.set(uKey, hit);
        const nameOnlyKey = entry.name.toLowerCase();
        if (!uniqueMap.has(nameOnlyKey)) uniqueMap.set(nameOnlyKey, hit);
        const slugKey = entry.name.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (slugKey && !uniqueSlugMap.has(slugKey)) uniqueSlugMap.set(slugKey, hit);
      } else if (!baseMap.has(typeKey)) {
        baseMap.set(typeKey, { groupId, type: entry.type, disc: entry.disc || '' });
      }
    }
  }
  return {
    findBase(baseType) {
      return baseMap.get(String(baseType || '').trim().toLowerCase()) || null;
    },
    findUnique(name, baseType) {
      const n = String(name || '').trim().toLowerCase();
      const b = String(baseType || '').trim().toLowerCase();
      return (n && b && uniqueMap.get(`${n}|${b}`)) || (n && uniqueMap.get(n)) || null;
    },
    findUniqueBySlug(slug) {
      const k = String(slug || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      return k ? (uniqueSlugMap.get(k) || null) : null;
    }
  };
}

function getBundledCatalogue() {
  if (cachedCatalogue) return cachedCatalogue;
  try {
    const gzPath = path.join(__dirname, '..', 'assets', 'trade-items.json.gz');
    const groups = JSON.parse(gunzipSync(readFileSync(gzPath)).toString('utf8'));
    cachedCatalogue = createItemCatalogue(groups);
  } catch {
    cachedCatalogue = createItemCatalogue([]);
  }
  return cachedCatalogue;
}

function inferItemClass(baseType, groupId, slotHint) {
  const s = `${baseType || ''} ${slotHint || ''}`.toLowerCase();
  if (/quiver/i.test(s)) return 'Quivers';
  if (/buckler/i.test(s)) return 'Bucklers';
  if (/shield|targe|oaksworn|crest/i.test(s)) return 'Shields';
  if (/focus|foci/i.test(s)) return 'Foci';
  if (/talisman/i.test(s) && groupId !== 'accessory') return 'Talismans';
  if (/bow/i.test(s) && !/crossbow/i.test(s)) return 'Bows';
  if (/crossbow/i.test(s)) return 'Crossbows';
  if (/quarterstaff|warstaff/i.test(s)) return 'Quarterstaves';
  if (/staff/i.test(s)) return 'Staves';
  if (/wand/i.test(s)) return 'Wands';
  if (/sceptre/i.test(s)) return 'Sceptres';
  if (/flail/i.test(s)) return 'Flails';
  if (/dagger|kris|shank|knife|stiletto|poignard|cinquedea|dirk|ripper|\bsai\b/i.test(s)) return 'Daggers';
  if (/greatsword|two hand sword|sanctuary sword/i.test(s)) return 'Two Hand Swords';
  if (/sword|blade/i.test(s)) return 'One Hand Swords';
  if (/greataxe|two hand axe/i.test(s)) return 'Two Hand Axes';
  if (/\baxe\b|hatchet|cleaver/i.test(s)) return 'One Hand Axes';
  if (/greathammer|greatmace|two hand mace/i.test(s)) return 'Two Hand Maces';
  if (/mace|hammer/i.test(s)) return 'One Hand Maces';
  if (/spear/i.test(s)) return 'Spears';
  if (/helm|hood|tiara|circlet|crown|mask|cap/i.test(s)) return 'Helmets';
  if (/body|armour|robe|vest|jacket|raiment|cuirass|coat|platemail|brigandine|mantle|mail|plate|regalia|markings|doublet|tunic|scales|frock|hauberk|garb/i.test(s)) return 'Body Armours';
  if (/glove|gauntlet|mitt|wrap/i.test(s)) return 'Gloves';
  if (/boot|greave|slipper|sandal/i.test(s)) return 'Boots';
  if (/amulet|pendant|coin|chain/i.test(s)) return 'Amulets';
  if (/ring|signet/i.test(s)) return 'Rings';
  if (/belt|sash/i.test(s)) return 'Belts';
  if (/charm/i.test(s)) return 'Charms';
  if (/flask/i.test(s)) return 'Flasks';
  if (groupId === 'jewel' || /\b(?:jewel|diamond|sapphire|emerald|ruby|timeless)\b/i.test(s)) return 'Jewels';
  if (groupId === 'flask') return 'Flasks';
  return '';
}

function isTwoHandedWeapon(item) {
  if (!item) return false;
  if (item.itemClass && TWO_HAND_CLASSES.has(item.itemClass)) return true;
  if (item.weaponRange && /two[- ]hand/i.test(String(item.itemClass || ''))) return true;
  return TWO_HAND_BASE_RX.test(item.baseType || '') && !/one hand|buckler|shield|wand|sceptre|dagger|spear|flail|amulet/i.test(item.itemClass || item.baseType || '');
}

function parseDamageAvg(rangeStr) {
  if (!rangeStr) return 0;
  let total = 0;
  for (const m of String(rangeStr).matchAll(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/g)) {
    total += (Number(m[1]) + Number(m[2])) / 2;
  }
  return total;
}

function parsePobItem(rawBlock, id, catalogue = getBundledCatalogue()) {
  const cleanBlock = decodeXmlEntities(rawBlock).replace(/<ModRange[^>]*\/?>/gi, '');
  const rawLines = cleanBlock.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const rarityLine = rawLines.find(l => /^Rarity:\s*/i.test(l));
  const rarity = rarityLine ? rarityLine.replace(/^Rarity:\s*/i, '').trim().toLowerCase() : 'rare';
  const headerIdx = rarityLine ? rawLines.indexOf(rarityLine) : -1;
  const afterRarity = headerIdx >= 0 ? rawLines.slice(headerIdx + 1) : rawLines;

  const item = {
    id: String(id || ''),
    name: '',
    baseType: '',
    itemClass: '',
    rarity,
    itemLevel: null,
    quality: null,
    levelReq: null,
    requirements: {},
    defences: {},
    offence: {},
    sockets: 0,
    socketString: '',
    runes: [],
    socketedAugments: [],
    flags: { corrupted: false, mirrored: false, split: false, unidentified: false, fractured: false },
    modifiers: { implicit: [], explicit: [], crafted: [], fractured: [], desecrated: [], enchant: [], rune: [], bonded: [], target: [] },
    mods: [],
    isBaseOnly: false,
    baseResolved: false,
    uniqueResolved: false,
    rawLines
  };

  const nameLines = [];
  const prefixSuffixHints = [];
  let implicitCount = null;
  let implicitsRead = 0;
  let pastHeader = false;
  let inRequirements = false;

  const MOD_HINT_RX = /\b(increased|reduced|more|less|adds|to maximum|to all|chance|socketed|grants|per second|damage taken|while|when|if you|on kill|on hit|cannot be|recover|regenerate)\b/i;

  for (const line of afterRarity) {
    if (/^[-–]{3,}$/.test(line)) { pastHeader = true; inRequirements = false; continue; }
    if (/^(?:Unique ID|Selected Variant|Has Alt Variant|Variant|Catalyst|Talisman|Note):/i.test(line)) { pastHeader = true; continue; }
    if (/^Crafted:\s*/i.test(line)) { if (nameLines.length) pastHeader = true; continue; }
    if (/^(?:Prefix|Suffix):/i.test(line)) {
      pastHeader = true;
      const rawAffix = line.replace(/^(?:Prefix|Suffix):\s*(?:\{[^}]*\})?/i, '').trim();
      if (rawAffix && rawAffix !== 'None') {
        const readable = rawAffix.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\d+$/, '').trim();
        prefixSuffixHints.push(`${line.split(':')[0]}: ${readable}`);
      }
      continue;
    }
    if (/^Item Class:\s*/i.test(line)) { item.itemClass = line.split(':')[1].trim(); pastHeader = true; continue; }
    if (/^Item Level:\s*/i.test(line)) { item.itemLevel = Number(line.split(':')[1].trim()) || null; pastHeader = true; continue; }
    if (/^Quality:\s*/i.test(line)) { item.quality = Number(line.replace(/[^0-9.]/g, '')) || null; pastHeader = true; continue; }
    if (/^LevelReq:\s*/i.test(line)) { item.levelReq = Number(line.split(':')[1].trim()) || null; pastHeader = true; continue; }
    if (/^Requires:?\s*$/i.test(line) || /^Requirements:?\s*$/i.test(line)) { inRequirements = true; pastHeader = true; continue; }
    if (/^Requires:?\s+\S/i.test(line)) {
      pastHeader = true;
      const reqText = line.replace(/^Requires:?\s+/i, '');
      const lv = reqText.match(/Level\s+(\d+)/i);
      const str = reqText.match(/(\d+)\s*Str/i);
      const dex = reqText.match(/(\d+)\s*Dex/i);
      const intl = reqText.match(/(\d+)\s*Int/i);
      if (lv) item.levelReq = Number(lv[1]);
      if (str) item.requirements.str = Number(str[1]);
      if (dex) item.requirements.dex = Number(dex[1]);
      if (intl) item.requirements.int = Number(intl[1]);
      continue;
    }
    if (inRequirements) {
      const m = line.match(/^(Level|Str|Dex|Int):\s*(\d+)/i);
      if (m) {
        const k = m[1].toLowerCase();
        if (k === 'level') item.levelReq = Number(m[2]);
        else item.requirements[k] = Number(m[2]);
        continue;
      }
      inRequirements = false;
    }
    if (/^Sockets:\s*/i.test(line)) {
      item.socketString = line.split(':').slice(1).join(':').trim();
      item.sockets = item.socketString ? item.socketString.split(/[\s-]+/).filter(Boolean).length : 0;
      pastHeader = true;
      continue;
    }
    if (/^Runes?:\s*/i.test(line)) {
      const runeText = line.split(':').slice(1).join(':').trim();
      if (runeText && runeText !== 'None') {
        for (const r of runeText.split(/\s*,\s*/).filter(Boolean)) {
          if (isBareSocketableName(r)) {
            if (!item.runes.includes(r)) item.runes.push(r);
          } else {
            if (!item.modifiers.rune.includes(r)) item.modifiers.rune.push(r);
          }
        }
      }
      pastHeader = true;
      continue;
    }
    if (/^Armour:\s*/i.test(line)) { item.defences.armour = Number(line.replace(/[^0-9.]/g, '')) || null; pastHeader = true; continue; }
    if (/^Evasion(?: Rating)?:\s*/i.test(line)) { item.defences.evasion = Number(line.replace(/[^0-9.]/g, '')) || null; pastHeader = true; continue; }
    if (/^Energy Shield:\s*/i.test(line)) { item.defences.energyShield = Number(line.replace(/[^0-9.]/g, '')) || null; pastHeader = true; continue; }
    if (/^(?:Chance to )?Block(?: Chance)?:\s*/i.test(line)) { item.defences.blockChance = Number(line.replace(/[^0-9.]/g, '')) || null; pastHeader = true; continue; }
    if (/^Spirit:\s*/i.test(line)) { item.defences.spirit = Number(line.replace(/[^0-9.]/g, '')) || null; pastHeader = true; continue; }
    if (/^Physical Damage:\s*/i.test(line)) { item.offence.physicalDamage = line.split(':').slice(1).join(':').replace(/\([^)]*\)/g, '').trim(); pastHeader = true; continue; }
    if (/^Elemental Damage:\s*/i.test(line)) { item.offence.elementalDamage = line.split(':').slice(1).join(':').replace(/\([^)]*\)/g, '').trim(); pastHeader = true; continue; }
    if (/^Chaos Damage:\s*/i.test(line)) { item.offence.chaosDamage = line.split(':').slice(1).join(':').replace(/\([^)]*\)/g, '').trim(); pastHeader = true; continue; }
    if (/^Attacks per Second:\s*/i.test(line)) { item.offence.attacksPerSecond = Number(line.split(':')[1].replace(/[^0-9.]/g, '')) || null; pastHeader = true; continue; }
    if (/^Critical (?:Hit |Strike )?Chance:\s*/i.test(line)) { item.offence.critChance = Number(line.split(':')[1].replace(/[^0-9.]/g, '')) || null; pastHeader = true; continue; }
    if (/^Weapon Range:\s*/i.test(line)) { item.offence.weaponRange = line.split(':').slice(1).join(':').trim(); pastHeader = true; continue; }
    if (/^(?:Radius|Limited to|Charm Slots):/i.test(line)) { pastHeader = true; continue; }
    if (/^Implicits:\s*/i.test(line)) { implicitCount = Number(line.split(':')[1].trim()) || 0; pastHeader = true; continue; }

    if (/^Corrupted$/i.test(line)) { item.flags.corrupted = true; pastHeader = true; continue; }
    if (/^Mirrored$/i.test(line)) { item.flags.mirrored = true; pastHeader = true; continue; }
    if (/^Split$/i.test(line)) { item.flags.split = true; pastHeader = true; continue; }
    if (/^Unidentified$/i.test(line)) { item.flags.unidentified = true; pastHeader = true; continue; }
    if (/^Fractured Item$/i.test(line)) { item.flags.fractured = true; pastHeader = true; continue; }

    if (!pastHeader && nameLines.length < 2 && !/^[+\-\d]/.test(line) && !/^\{/.test(line) && !MOD_HINT_RX.test(line)) {
      nameLines.push(line);
      continue;
    }

    pastHeader = true;
    const tagMatches = [...line.matchAll(/\{([^}]+)\}/g)].map(m => m[1].toLowerCase());
    const cleaned = line.replace(/\{[^}]+\}/g, '').trim();
    if (!cleaned) continue;

    if (/^Bonded:\s*/i.test(cleaned) || tagMatches.some(t => t.includes('bonded'))) {
      if (!item.modifiers.bonded.includes(cleaned)) item.modifiers.bonded.push(cleaned);
      if ((tagMatches.some(t => t.includes('rune') || t.includes('augment'))) && implicitCount !== null && implicitsRead < implicitCount) {
        implicitsRead++;
      }
    } else if (tagMatches.some(t => t.includes('rune') || t.includes('augment'))) {
      if (isBareSocketableName(cleaned)) {
        if (!item.runes.includes(cleaned)) item.runes.push(cleaned);
      } else {
        if (!item.modifiers.rune.includes(cleaned)) item.modifiers.rune.push(cleaned);
      }
      if (implicitCount !== null && implicitsRead < implicitCount) implicitsRead++;
    } else if (tagMatches.some(t => t.includes('enchant'))) {
      item.modifiers.enchant.push(cleaned);
      if (implicitCount !== null && implicitsRead < implicitCount) implicitsRead++;
    } else if (tagMatches.some(t => t.includes('fractured'))) {
      item.modifiers.fractured.push(cleaned);
      item.flags.fractured = true;
    } else if (tagMatches.some(t => t.includes('desecrated'))) {
      item.modifiers.desecrated.push(cleaned);
    } else if (tagMatches.some(t => t.includes('crafted'))) {
      item.modifiers.crafted.push(cleaned);
    } else if (tagMatches.some(t => t.includes('implicit')) || (implicitCount !== null && implicitsRead < implicitCount)) {
      item.modifiers.implicit.push(cleaned);
      implicitsRead++;
    } else {
      item.modifiers.explicit.push(cleaned);
    }
  }

  if ((rarity === 'unique' || rarity === 'rare' || rarity === 'magic') && nameLines.length >= 2) {
    item.name = nameLines[0];
    item.baseType = nameLines[1];
  } else if (nameLines.length >= 1) {
    item.baseType = nameLines[0];
  }

  if (item.offence.attacksPerSecond) {
    const aps = item.offence.attacksPerSecond;
    const physAvg = parseDamageAvg(item.offence.physicalDamage);
    const eleAvg = parseDamageAvg(item.offence.elementalDamage);
    const chaosAvg = parseDamageAvg(item.offence.chaosDamage);
    if (physAvg > 0) item.offence.physDps = Number((physAvg * aps).toFixed(1));
    if (eleAvg > 0) item.offence.eleDps = Number((eleAvg * aps).toFixed(1));
    if (physAvg + eleAvg + chaosAvg > 0) item.offence.totalDps = Number(((physAvg + eleAvg + chaosAvg) * aps).toFixed(1));
  }

  const normalizedGroups = buildModifierDisplayGroups(item);
  const allRealMods = normalizedGroups.flatMap(g => g.key === 'target' ? [] : g.lines);
  item.mods = allRealMods;
  if (!allRealMods.length && prefixSuffixHints.length) item.modifiers.target = prefixSuffixHints;
  item.isBaseOnly = allRealMods.length === 0 && rarity !== 'unique';

  item.socketedAugments = item.runes.map((r, i) => {
    const augmentType = detectAugmentType(r);
    return {
      socketIndex: i + 1,
      name: r,
      augmentType,
      typeLabel: formatAugmentTypeLabel(augmentType),
      effects: [],
      unresolved: false
    };
  });
  item.socketInfo = buildSocketSummary(item);

  const uniqueHit = rarity === 'unique' ? catalogue.findUnique(item.name, item.baseType) : null;
  const baseHit = catalogue.findBase(item.baseType);
  item.uniqueResolved = Boolean(uniqueHit);
  item.baseResolved = Boolean(uniqueHit || baseHit);
  const groupId = uniqueHit?.groupId || baseHit?.groupId || '';
  if (!item.itemClass) item.itemClass = inferItemClass(item.baseType, groupId, '');

  return item;
}

function itemToTradeText(item) {
  if (!item || !item.baseType) return '';
  const rarityCap = item.rarity ? item.rarity.charAt(0).toUpperCase() + item.rarity.slice(1) : 'Rare';
  const itemClass = item.itemClass || inferItemClass(item.baseType, '', '');
  const lines = [];
  if (itemClass) lines.push(`Item Class: ${itemClass}`);
  lines.push(`Rarity: ${rarityCap}`);
  if (item.name && (item.rarity === 'unique' || item.rarity === 'rare')) lines.push(item.name);
  lines.push(item.baseType);
  if (item.itemLevel) {
    lines.push('--------');
    lines.push(`Item Level: ${item.itemLevel}`);
  }
  const addModSection = (label, arr) => {
    if (!arr?.length) return;
    lines.push('--------');
    if (label) lines.push(`{ ${label} }`);
    for (const m of arr) lines.push(m);
  };
  addModSection('Rune Modifier', [...(item.modifiers?.rune || []), ...(item.modifiers?.bonded || [])]);
  addModSection('Implicit Modifier', item.modifiers?.implicit);
  addModSection('Fractured Modifier', item.modifiers?.fractured);
  addModSection('Desecrated Modifier', item.modifiers?.desecrated);
  addModSection('', [...(item.modifiers?.explicit || []), ...(item.modifiers?.crafted || [])]);
  if (item.flags?.corrupted) {
    lines.push('--------');
    lines.push('Corrupted');
  }
  return lines.join('\n');
}

function parsePobXml(xml, catalogue = getBundledCatalogue()) {
  const className = decodeXmlEntities(xml.match(/<Build[^>]*\bclassName="([^"]+)"/i)?.[1] || '');
  const ascendancy = decodeXmlEntities(xml.match(/<Build[^>]*\bascendClassName="([^"]+)"/i)?.[1] || '');
  const level = xml.match(/<Build[^>]*\blevel="(\d+)"/i)?.[1] || '';
  const mainIdx = Number(xml.match(/<Build[^>]*\bmainSocketGroup="(\d+)"/i)?.[1] || 1);

  const skillGroups = [...xml.matchAll(/<Skill\b([^>]*)>([\s\S]*?)<\/Skill>/gi)].flatMap((m, idx) => {
    if (/enabled="false"/i.test(m[1])) return [];
    const gems = [...m[2].matchAll(/<Gem\b([^>]*)>/gi)]
      .filter(g => !/enabled="false"/i.test(g[1]))
      .map(g => ({
        name: decodeXmlEntities(g[1].match(/\bnameSpec="([^"]+)"/i)?.[1] || ''),
        level: g[1].match(/\blevel="(\d+)"/i)?.[1] || '',
        quality: g[1].match(/\bquality="(\d+)"/i)?.[1] || ''
      }))
      .filter(g => g.name);
    return gems.length ? [{ idx: idx + 1, gems }] : [];
  });
  const mainGroup = skillGroups.find(g => g.idx === mainIdx) || skillGroups[0];
  const mainSkill = mainGroup?.gems[0]?.name || '';
  const skills = skillGroups.map(g => {
    const lead = g.gems[0];
    const prefix = g.idx === mainGroup?.idx ? '[Ana] ' : SPIRIT_SKILL_RX.test(lead.name) ? '[Spirit] ' : '';
    const lvl = lead.level ? ` [Lv${lead.level}]` : '';
    return `${prefix}${lead.name}${lvl}${g.gems.length > 1 ? ' + ' + g.gems.slice(1).map(s => s.name).join(' + ') : ''}`;
  }).join('\n');

  const itemMap = new Map();
  for (const m of xml.matchAll(/<Item\b[^>]*\bid="(\d+)"[^>]*>([\s\S]*?)<\/Item>/gi)) {
    const item = parsePobItem(m[2], m[1], catalogue);
    if (item.baseType) itemMap.set(item.id, item);
  }

  const activeItemSetId = xml.match(/<Items[^>]*\bactiveItemSet="(\d+)"/i)?.[1] || '1';
  const itemSetMatches = [...xml.matchAll(/<ItemSet\b([^>]*)>([\s\S]*?)<\/ItemSet>/gi)];

  function buildSetFromSlots(setId, title, useSecondWeaponSet, slotXml) {
    const primary = {};
    const weaponSwap = {};
    const weaponSet3 = {};
    const utility = [];
    const unresolved = [];
    for (const s of slotXml.matchAll(/<Slot\b([^>]*)\/>/gi)) {
      const slotName = decodeXmlEntities(s[1].match(/\bname="([^"]+)"/i)?.[1] || '');
      const itemId = s[1].match(/\bitemId="(\d+)"/i)?.[1];
      if (!slotName || !itemId || itemId === '0') continue;
      if (/Abyssal/i.test(slotName)) continue;
      const resolvedItem = itemMap.get(itemId);
      if (!resolvedItem) {
        unresolved.push({ slot: slotName, itemId });
        continue;
      }
      const item = { ...resolvedItem, slot: slotName.replace(/\s*(?:Swap(?:\s*2)?|Set\s*[23])$/i, '') };
      if (!item.itemClass) item.itemClass = inferItemClass(item.baseType, '', item.slot);
      if (/^Weapon [12] (?:Swap 2|Set 3)$/i.test(slotName)) {
        weaponSet3[item.slot] = item;
      } else if (/^Weapon [12] Swap$/i.test(slotName)) {
        weaponSwap[item.slot] = item;
      } else if (/^(?:Flask|Charm)/i.test(slotName)) {
        utility.push({ ...item, slot: slotName });
      } else {
        primary[slotName] = item;
      }
    }
    const hasSwap = Object.keys(weaponSwap).length > 0;
    const hasSet3 = Object.keys(weaponSet3).length > 0;
    const weaponSets = [{ id: 1, label: 'Weapon Set I', slots: { 'Weapon 1': primary['Weapon 1'] || null, 'Weapon 2': primary['Weapon 2'] || null } }];
    if (hasSwap || hasSet3) {
      weaponSets.push({ id: 2, label: 'Weapon Set II', slots: { 'Weapon 1': weaponSwap['Weapon 1'] || null, 'Weapon 2': weaponSwap['Weapon 2'] || null } });
    }
    if (hasSet3) {
      weaponSets.push({ id: 3, label: 'Weapon Set III', slots: { 'Weapon 1': weaponSet3['Weapon 1'] || null, 'Weapon 2': weaponSet3['Weapon 2'] || null } });
    }
    return {
      id: String(setId),
      title: title || `Equipment Set ${setId}`,
      activeWeaponSet: useSecondWeaponSet && hasSwap ? 2 : 1,
      primary,
      weaponSets,
      utility,
      unresolved
    };
  }

  let equipmentSets = [];
  if (itemSetMatches.length) {
    equipmentSets = itemSetMatches.map((m, idx) => {
      const attrs = m[1];
      const setId = attrs.match(/\bid="(\d+)"/i)?.[1] || String(idx + 1);
      const title = decodeXmlEntities(attrs.match(/\btitle="([^"]+)"/i)?.[1] || '');
      const useSecond = /useSecondWeaponSet="true"/i.test(attrs);
      return buildSetFromSlots(setId, title, useSecond, m[2]);
    });
  } else {
    const itemsSection = xml.match(/<Items\b[^>]*>([\s\S]*?)<\/Items>/i)?.[1] || xml;
    const useSecond = /useSecondWeaponSet="true"/i.test(xml);
    equipmentSets = [buildSetFromSlots('1', 'Default Equipment', useSecond, itemsSection)];
  }

  // Passive Tree Sockets -> Jewels
  const jewels = [];
  const jewelIds = new Set();
  for (const sock of xml.matchAll(/<Socket\b([^>]*)\/>/gi)) {
    const nodeId = sock[1].match(/\bnodeId="(\d+)"/i)?.[1];
    const itemId = sock[1].match(/\bitemId="(\d+)"/i)?.[1];
    if (!itemId || itemId === '0') continue;
    const it = itemMap.get(itemId);
    if (it) {
      jewelIds.add(itemId);
      jewels.push({ ...it, slot: 'Jewel', nodeId: nodeId || null });
    }
  }
  const slottedIds = new Set();
  for (const eqSet of equipmentSets) {
    for (const it of Object.values(eqSet.primary)) if (it?.id) slottedIds.add(it.id);
    for (const ws of eqSet.weaponSets) for (const it of Object.values(ws.slots)) if (it?.id) slottedIds.add(it.id);
    for (const it of eqSet.utility) if (it?.id) slottedIds.add(it.id);
  }
  for (const [id, it] of itemMap) {
    if (jewelIds.has(id) || slottedIds.has(id)) continue;
    if (/Jewel/i.test(it.itemClass) || /\b(?:Diamond|Sapphire|Emerald|Ruby|Time-Lost|Timeless)\b/i.test(it.baseType)) {
      jewels.push({ ...it, slot: 'Jewel', nodeId: null });
    }
  }

  const treeUrl = xml.match(/<URL>\s*([^<\s]+)\s*<\/URL>/i)?.[1] || '';
  const nodesStr = xml.match(/<Spec[^>]*\bnodes="([^"]+)"/i)?.[1] || '';
  const nodeCount = nodesStr ? nodesStr.split(',').filter(Boolean).length : 0;
  const passives = [nodeCount ? `Passive Tree nodes: ${nodeCount}` : '', treeUrl ? `Tree URL: ${treeUrl}` : ''].filter(Boolean).join('\n');

  let activePassiveSpecId = '1';
  let passiveSpecs = [];
  const treeIndex = getPassiveTreeSafe();
  if (treeIndex) {
    const parsedSpecs = PassiveTreeParser.parsePobPassiveSpecs(xml, treeIndex, { className, ascendancy, level });
    activePassiveSpecId = parsedSpecs.activeSpecId;
    passiveSpecs = parsedSpecs.specs;
    const activeSpecObj = passiveSpecs.find(s => s.id === activePassiveSpecId) || passiveSpecs[0];
    if (activeSpecObj) {
      const granted = PassiveTreeParser.extractItemGrantedPassives(
        [
          ...Object.values(equipmentSets.find(s => s.id === activeItemSetId)?.primary || {}).filter(Boolean).map(item => ({ item, weaponSets: [] })),
          ...(jewels || []).map(item => ({ item, weaponSets: [] }))
        ],
        treeIndex
      );
      activeSpecObj.itemGranted = granted;
    }
  }

  const activeSet = equipmentSets.find(s => s.id === activeItemSetId) || equipmentSets[0];
  const flatGearItems = [
    ...Object.values(activeSet?.primary || {}).filter(Boolean),
    ...(activeSet?.utility || []),
    ...jewels
  ];
  const gearLines = [...new Set(flatGearItems.map(it => it.name && it.rarity === 'unique' ? `${it.name} (${it.baseType})` : it.baseType))];

  return {
    ok: true,
    title: [className, ascendancy, mainSkill].filter(Boolean).join(' - ') || 'PoB2 Build',
    className, ascendancy, level, mainSkill, skills,
    activeItemSetId: activeSet?.id || '1',
    equipmentSets,
    jewels,
    activePassiveSpecId,
    passiveSpecs,
    gear: gearLines.join('\n'),
    gearItems: flatGearItems,
    passives,
    treeUrl,
    nodeCount
  };
}

function decodePobInput(raw, catalogue = getBundledCatalogue()) {
  if (Buffer.isBuffer(raw)) {
    if (raw.length >= 4 && raw.readUInt32LE(0) === 0x04034b50) {
      return parsePoe2BuildZipBuffer(raw, {}, catalogue);
    }
    raw = raw.toString('utf8');
  }
  const trimmed = String(raw || '').trim();
  if (!trimmed) throw new Error('Import content cannot be empty.');
  if (trimmed.startsWith('{')) {
    try {
      const json = JSON.parse(trimmed);
      if (Array.isArray(json.inventory_slots) || Array.isArray(json.skills) || Array.isArray(json.passives)) {
        return parsePoe2BuildJson(json, {}, catalogue);
      }
    } catch {}
  }
  if (/^<PathOfBuilding/i.test(trimmed) || trimmed.includes('<Build ')) return parsePobXml(trimmed, catalogue);
  if (/^[A-Za-z0-9+/_=-]{40,}$/.test(trimmed)) {
    const b64 = trimmed.replace(/-/g, '+').replace(/_/g, '/');
    const xml = inflateSync(Buffer.from(b64, 'base64')).toString('utf8');
    if (xml.includes('<PathOfBuilding') || xml.includes('<Build')) return parsePobXml(xml, catalogue);
  }
  throw new Error('No valid PoB2 code, XML, or .build file found.');
}

const POE2_ASCENDANCY_CODES = {
  Warrior1: ['Warrior', 'Titan'], Warrior2: ['Warrior', 'Warbringer'], Warrior3: ['Warrior', 'Smith of Kitava'],
  Ranger1: ['Ranger', 'Deadeye'], Ranger2: ['Ranger', 'Pathfinder'],
  Huntress1: ['Huntress', 'Amazon'], Huntress2: ['Huntress', 'Ritualist'],
  Witch1: ['Witch', 'Infernalist'], Witch2: ['Witch', 'Blood Mage'], Witch3: ['Witch', 'Lich'],
  Sorceress1: ['Sorceress', 'Stormweaver'], Sorceress2: ['Sorceress', 'Chronomancer'],
  Mercenary1: ['Mercenary', 'Witchhunter'], Mercenary2: ['Mercenary', 'Gemling Legionnaire'], Mercenary3: ['Mercenary', 'Tactician'],
  Monk1: ['Monk', 'Invoker'], Monk2: ['Monk', 'Acolyte of Chayula'],
  Druid1: ['Druid', 'Shaman'], Druid2: ['Druid', 'Oracle'],
  Duelist1: ['Duelist', 'Master at Arms'], Duelist2: ['Duelist', 'Gladiator'], Duelist3: ['Duelist', 'Champion'],
  Shadow1: ['Shadow', 'Assassin']
};

const INTERNAL_GEM_ALIASES = {
  Persistence: 'Prolonged Duration',
  Twofold: 'Heightened Charges',
  LifeThief: 'Life Leech',
  SoulThief: 'Mana Leech',
  Ingenuity: 'Cooldown Recovery',
  MagnifiedEffect: 'Magnified Area',
  ConcentratedEffect: 'Concentrated Area',
  MartialTempo: 'Rapid Attacks',
  ArcaneTempo: 'Rapid Casting',
  Scattershot: 'Multishot',
  PrimalArmament: 'Elemental Armament',
  Inspiration: 'Efficiency',
  Overpower: 'Stun',
  Comorbidity: 'Escalating Poison',
  Deceleration: 'Heavy Projectiles',
  AdditionalRemnant: 'Abundant Remnants',
  Dissipate: 'Harmonic Remnants',
  Interlude: 'Remnant Potency',
  ChaosInfusion: 'Chaos Attunement',
  ColdInfusion: 'Cold Attunement',
  FireInfusion: 'Fire Attunement',
  LightningInfusion: 'Lightning Attunement',
  Profusion: 'Charge Profusion',
  ZerphisLegacy: "Zerphi's Infamy",
  AtaluiBloodletting: "Atalui's Bloodletting",
  AtaluisBloodletting: "Atalui's Bloodletting",
  UruksSmelting: "Uruk's Smelting",
  DaressosPassion: "Daresso's Passion",
  TacatisIre: "Tacati's Ire",
  KhatalsRejuvenation: "Khatal's Rejuvenation",
  UulNetolsEmbrace: "Uul-Netol's Embrace",
  DiallasDesire: "Dialla's Desire",
  RigwaldsFerocity: "Rigwald's Ferocity",
  GarukhansResolve: "Garukhan's Resolve",
  PlayerDefaultDaggerDagger: 'Dagger Stab',
  Cannibalism: 'Cannibalism I'
};

const INTERNAL_TIERED_GEM_ALIASES = {
  InterludeII: 'Remnant Resonance',
  InterludeIII: 'Remnant Potency III'
};

function resolveBuildGemName(rawId) {
  let token = String(rawId || '').split('/').pop() || '';
  if (!token) return '';
  token = token.replace(/^(?:SkillGemAscendancy|SkillGem|SupportGem)/i, '');
  let roman = '';
  const tierMatch = token.match(/(One|Two|Three|Four|Five)$/);
  if (tierMatch) {
    roman = { One: 'I', Two: 'II', Three: 'III', Four: 'IV', Five: 'V' }[tierMatch[1]] || '';
    token = token.slice(0, -tierMatch[1].length);
  }
  const exactTiered = roman ? INTERNAL_TIERED_GEM_ALIASES[`${token}${roman}`] : '';
  if (exactTiered) return exactTiered;
  const alias = INTERNAL_GEM_ALIASES[token];
  let display = alias || token
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\bOf\b/g, 'of')
    .replace(/\bThe\b/g, 'the')
    .replace(/\bAnd\b/g, 'and')
    .replace(/\bIn\b/g, 'in')
    .replace(/\bOn\b/g, 'on')
    .trim();
  if (roman && !/\b(?:I|II|III|IV|V)$/.test(display)) display = `${display} ${roman}`;
  return display;
}

function mapBuildInventorySlot(invId, x = 0) {
  const s = String(invId || '').trim();
  if (s === 'Weapon1') return { target: 'w1', ws: 1, slot: 'Weapon 1' };
  if (s === 'Offhand1') return { target: 'w1', ws: 1, slot: 'Weapon 2' };
  if (s === 'Weapon2') return { target: 'w2', ws: 2, slot: 'Weapon 1' };
  if (s === 'Offhand2') return { target: 'w2', ws: 2, slot: 'Weapon 2' };
  if (s === 'Weapon3') return { target: 'w3', ws: 3, slot: 'Weapon 1' };
  if (s === 'Offhand3') return { target: 'w3', ws: 3, slot: 'Weapon 2' };
  if (/^Flask/i.test(s)) return { target: 'utility', slot: `Flask ${Number(x || 0) + 1}` };
  if (/^Charm/i.test(s)) return { target: 'utility', slot: `Charm ${Number(x || 0) + 1}` };
  const map = {
    Helm1: 'Helmet', BodyArmour1: 'Body Armour', Gloves1: 'Gloves', Boots1: 'Boots',
    Amulet1: 'Amulet', Belt1: 'Belt', Ring1: 'Ring 1', Ring2: 'Ring 2'
  };
  return { target: 'primary', slot: map[s] || s };
}

function parseBuildSlotEntry(entry, idx, catalogue) {
  const mapping = mapBuildInventorySlot(entry?.inventory_id, entry?.slot_x);
  const lines = String(entry?.additional_text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const rawModLines = [];
  let baseTypeFromText = '';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (i === 0 && !/^\d+\.\s*/.test(line)) {
      baseTypeFromText = line;
    } else {
      rawModLines.push(line.replace(/^\d+\.\s*/, '').trim());
    }
  }
  const uniqueName = String(entry?.unique_name || '').trim();
  const uniqueHit = uniqueName ? catalogue.findUnique(uniqueName, baseTypeFromText) : null;
  const resolvedBase = baseTypeFromText || uniqueHit?.type || '';
  const baseHit = resolvedBase ? catalogue.findBase(resolvedBase) : null;
  const itemClass = inferItemClass(resolvedBase || uniqueName, uniqueHit?.groupId || baseHit?.groupId || '', mapping.slot);
  const rarity = uniqueName ? 'unique' : rawModLines.length ? 'rare' : 'rare';

  return {
    mapping,
    item: {
      id: `build-${idx + 1}`,
      slot: mapping.slot,
      name: uniqueName,
      baseType: resolvedBase || uniqueName,
      itemClass,
      rarity,
      itemLevel: Array.isArray(entry?.level_interval) ? entry.level_interval[0] : null,
      quality: null,
      levelReq: null,
      requirements: {},
      defences: {},
      offence: {},
      sockets: 0,
      socketString: '',
      runes: [],
      socketedAugments: [],
      socketInfo: { total: 0, knownTotal: 0, occupied: 0, empty: 0, sockets: [] },
      flags: { corrupted: false, mirrored: false, split: false, unidentified: false, fractured: false },
      modifiers: {
        implicit: [], explicit: rawModLines, crafted: [], fractured: [],
        desecrated: [], enchant: [], rune: [], bonded: [], target: []
      },
      mods: rawModLines,
      isBaseOnly: rawModLines.length === 0 && rarity !== 'unique',
      baseResolved: Boolean(uniqueHit || baseHit),
      uniqueResolved: Boolean(uniqueHit),
      rawLines: lines
    }
  };
}

function buildEquipmentSetFromJson(json, setId, title, catalogue) {
  const primary = {};
  const ws1 = { 'Weapon 1': null, 'Weapon 2': null };
  const ws2 = { 'Weapon 1': null, 'Weapon 2': null };
  const ws3 = { 'Weapon 1': null, 'Weapon 2': null };
  const utility = [];
  const slots = Array.isArray(json?.inventory_slots) ? json.inventory_slots : [];

  slots.forEach((entry, idx) => {
    const parsed = parseBuildSlotEntry(entry, idx, catalogue);
    const { mapping, item } = parsed;
    if (!item.baseType && !item.name) return;
    if (mapping.target === 'w1') {
      ws1[mapping.slot] = item;
      primary[mapping.slot] = item;
    } else if (mapping.target === 'w2') {
      ws2[mapping.slot] = item;
    } else if (mapping.target === 'w3') {
      ws3[mapping.slot] = item;
    } else if (mapping.target === 'utility') {
      utility.push(item);
    } else {
      primary[mapping.slot] = item;
    }
  });

  const hasWs2 = Boolean(ws2['Weapon 1'] || ws2['Weapon 2']);
  const hasWs3 = Boolean(ws3['Weapon 1'] || ws3['Weapon 2']);
  const weaponSets = [{ id: 1, label: 'Weapon Set I', slots: ws1 }];
  if (hasWs2 || hasWs3) weaponSets.push({ id: 2, label: 'Weapon Set II', slots: ws2 });
  if (hasWs3) weaponSets.push({ id: 3, label: 'Weapon Set III', slots: ws3 });

  return {
    id: String(setId),
    title: title || json?.name || `Set ${setId}`,
    activeWeaponSet: 1,
    primary,
    weaponSets,
    utility,
    jewels: [],
    unresolved: []
  };
}

function parseBuildSkillsArray(skillsArr) {
  const groups = [];
  for (const s of (Array.isArray(skillsArr) ? skillsArr : [])) {
    const active = resolveBuildGemName(s?.id);
    if (!active) continue;
    const supports = (Array.isArray(s.support_skills) ? s.support_skills : [])
      .map(sup => resolveBuildGemName(sup?.id))
      .filter(Boolean);
    const minLv = Array.isArray(s.level_interval) ? s.level_interval[0] : '';
    groups.push({ active, supports, minLv });
  }
  const mainHit = groups.find(g => g.supports.length >= 4 && !SPIRIT_SKILL_RX.test(g.active))
    || groups.find(g => !SPIRIT_SKILL_RX.test(g.active) && g.supports.length > 0)
    || groups[0];
  const skillsText = groups.map(g => {
    const prefix = g === mainHit ? '[Ana] ' : SPIRIT_SKILL_RX.test(g.active) ? '[Spirit] ' : '';
    const lv = g.minLv ? ` [Lv${g.minLv}]` : '';
    return `${prefix}${g.active}${lv}${g.supports.length ? ' + ' + g.supports.join(' + ') : ''}`;
  }).join('\n');
  return { mainSkill: mainHit?.active || '', skills: skillsText };
}

function parsePoe2BuildJson(json, options = {}, catalogue = getBundledCatalogue()) {
  const ascCode = String(json?.ascendancy || '').trim();
  const [mappedClass, mappedAsc] = POE2_ASCENDANCY_CODES[ascCode] || ['', ''];
  const className = options.className || mappedClass || '';
  const ascendancy = options.ascendancy || mappedAsc || '';
  const { mainSkill, skills } = parseBuildSkillsArray(json?.skills);
  const eqSet = buildEquipmentSetFromJson(json, '1', options.variantTitle || json?.name || 'Build', catalogue);
  const nodeCount = Array.isArray(json?.passives) ? json.passives.length : 0;
  const passives = [nodeCount ? `Passive Tree nodes: ${nodeCount}` : '', json?.link ? `Source: ${json.link}` : ''].filter(Boolean).join('\n');
  const flatGearItems = [...Object.values(eqSet.primary).filter(Boolean), ...eqSet.utility];
  const gearLines = [...new Set(flatGearItems.map(it => it.name && it.rarity === 'unique' ? `${it.name} (${it.baseType})` : it.baseType))];

  const treeIndex = getPassiveTreeSafe();
  let passiveSpecs = [];
  if (treeIndex && Array.isArray(json?.passives) && json.passives.length) {
    passiveSpecs = [PassiveTreeParser.parsePoe2BuildJsonPassives(json.passives, {
      id: '1',
      title: options.variantTitle || json?.name || 'Build Passive',
      className,
      ascendancy
    }, treeIndex)];
  }

  return {
    ok: true,
    title: options.title || json?.name || [className, ascendancy, mainSkill].filter(Boolean).join(' - ') || 'PoE 2 Build',
    className,
    ascendancy,
    level: '',
    mainSkill,
    skills,
    activeItemSetId: '1',
    equipmentSets: [eqSet],
    jewels: [],
    activePassiveSpecId: '1',
    passiveSpecs,
    gear: gearLines.join('\n'),
    gearItems: flatGearItems,
    passives,
    treeUrl: '',
    nodeCount,
    url: json?.link || options.url || '',
    author: json?.author || ''
  };
}

function parsePoe2BuildZipBuffer(buf, options = {}, catalogue = getBundledCatalogue()) {
  const files = [];
  let off = 0;
  while (off + 30 < buf.length) {
    if (buf.readUInt32LE(off) !== 0x04034b50) break;
    const comp = buf.readUInt16LE(off + 8);
    const compSize = buf.readUInt32LE(off + 18);
    const nameLen = buf.readUInt16LE(off + 26);
    const extraLen = buf.readUInt16LE(off + 28);
    const fileName = buf.slice(off + 30, off + 30 + nameLen).toString('utf8');
    const dataStart = off + 30 + nameLen + extraLen;
    const rawData = buf.slice(dataStart, dataStart + compSize);
    off = dataStart + compSize;
    if (!/\.build$/i.test(fileName)) continue;
    try {
      const jsonStr = (comp === 8 ? inflateRawSync(rawData) : rawData).toString('utf8');
      const json = JSON.parse(jsonStr);
      const cleanVariant = (json.name || fileName.replace(/\.build$/i, ''))
        .replace(/\s+-\s+.*$/, '')
        .trim();
      files.push({ fileName, variantTitle: cleanVariant || json.name || fileName, json });
    } catch {}
  }
  if (!files.length) throw new Error('No valid .build file found inside the ZIP archive.');

  const equipmentSets = files.map((f, idx) => buildEquipmentSetFromJson(f.json, String(idx + 1), f.variantTitle, catalogue));
  const wantedName = String(options.activeVariantName || '').trim().toLowerCase();
  let activeIdx = wantedName ? files.findIndex(f => f.variantTitle.toLowerCase() === wantedName || (f.json.name || '').toLowerCase().includes(wantedName)) : -1;
  if (activeIdx < 0) activeIdx = files.length - 1;
  const activeEntry = files[activeIdx];
  const baseParsed = parsePoe2BuildJson(activeEntry.json, options, catalogue);
  const activeSet = equipmentSets[activeIdx];
  const flatGearItems = [...Object.values(activeSet.primary).filter(Boolean), ...activeSet.utility];
  const gearLines = [...new Set(flatGearItems.map(it => it.name && it.rarity === 'unique' ? `${it.name} (${it.baseType})` : it.baseType))];

  const treeIndex = getPassiveTreeSafe();
  const zipPassiveSpecs = treeIndex ? files.map((f, idx) =>
    PassiveTreeParser.parsePoe2BuildJsonPassives(f.json?.passives || [], {
      id: String(idx + 1),
      title: f.variantTitle,
      className: baseParsed.className,
      ascendancy: baseParsed.ascendancy
    }, treeIndex)
  ) : baseParsed.passiveSpecs;

  return {
    ...baseParsed,
    activeItemSetId: activeSet.id,
    activePassiveSpecId: activeSet.id,
    passiveSpecs: zipPassiveSpecs,
    equipmentSets,
    gear: gearLines.join('\n'),
    gearItems: flatGearItems,
    raw: JSON.stringify(activeEntry.json, null, 2)
  };
}

function slugToTitle(slug) {
  return String(slug || '').trim().split('-').filter(Boolean)
    .map(w => (/^(?:of|the|in|on|at|and|for|to)$/i.test(w) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

function mobaItemToBuildItem(slotObj, slotName, iconCollector, catalogue = getBundledCatalogue(), idSuffix = '') {
  if (!slotObj) return null;
  const ci = slotObj.commonItem || (slotObj.jewelSlug || slotObj.slug || slotObj.name ? slotObj : null);
  if (!ci) return null;
  const rawName = String(ci.name || '').trim();
  const slug = String(ci.slug || ci.jewelSlug || '').trim();
  if (!rawName && !slug) return null;
  const isUnique = Boolean(ci.isUnique);
  const slugUniqueHit = (isUnique || ci.jewelSlug) && slug ? catalogue.findUniqueBySlug(slug) : null;
  const directUniqueHit = isUnique && rawName ? catalogue.findUnique(rawName) : null;
  const uniqueHit = directUniqueHit || slugUniqueHit;

  const displayName = rawName || uniqueHit?.name || (slug ? slugToTitle(slug) : '');
  const itemName = isUnique ? displayName : '';
  const baseHit = !isUnique && displayName ? catalogue.findBase(displayName) : null;
  const resolvedBase = isUnique ? (uniqueHit?.type || ci.baseType || '') : (baseHit?.type || displayName || '');
  const itemClass = inferItemClass(resolvedBase || ci.itemClassSlug || displayName, uniqueHit?.groupId || baseHit?.groupId || '', slotName);

  const explicit = [];
  const fractured = [];
  const desecrated = [];
  for (const d of (Array.isArray(ci.explicitDescriptions) ? ci.explicitDescriptions : [])) {
    const desc = String(d?.description || '').trim();
    if (!desc) continue;
    const modKinds = Array.isArray(d?.modifiers) ? d.modifiers.map(m => String(m).toLowerCase()) : [];
    if (modKinds.includes('fractured')) fractured.push(desc);
    else if (modKinds.includes('desecrated')) desecrated.push(desc);
    else explicit.push(desc);
  }
  const implicit = [];
  for (const d of (Array.isArray(ci.implicitDescriptions) ? ci.implicitDescriptions : [])) {
    const desc = String(d?.description || d || '').trim();
    if (desc) implicit.push(desc);
  }

  let levelReq = null;
  const requirements = {};
  for (const r of (Array.isArray(ci.requirements) ? ci.requirements : [])) {
    const rk = String(r?.name || '').toLowerCase();
    const rv = parseInt(String(r?.value || ''), 10);
    if (!Number.isFinite(rv)) continue;
    if (rk === 'level') levelReq = rv;
    else if (rk === 'str' || rk === 'strength') requirements.str = rv;
    else if (rk === 'dex' || rk === 'dexterity') requirements.dex = rv;
    else if (rk === 'int' || rk === 'intelligence') requirements.int = rv;
  }

  const runes = [];
  for (const r of (Array.isArray(slotObj.runes) ? slotObj.runes : [])) {
    const rSlug = typeof r === 'string' ? r : (r?.slug || r?.name || '');
    const rName = slugToTitle(rSlug);
    if (!rName) continue;
    runes.push(rName);
    const rIcon = r?.iconUrl || r?.iconURL;
    if (iconCollector && rIcon && !/runesocketfilled/i.test(rIcon)) iconCollector[rName.toLowerCase()] = rIcon;
  }

  const iconUrl = ci.iconURL || ci.iconUrl || slotObj.iconURL || '';
  if (iconCollector && iconUrl) {
    if (itemName) iconCollector[itemName.toLowerCase()] = iconUrl;
    if (resolvedBase) iconCollector[resolvedBase.toLowerCase()] = iconUrl;
  }

  const allMods = [...implicit, ...fractured, ...desecrated, ...explicit];
  const nodeNum = String(slotObj.nodeSlug || '').match(/(\d+)/)?.[1] || undefined;
  const item = {
    id: `moba-${slotName}-${idSuffix || slug || '1'}`,
    slot: slotName,
    nodeId: nodeNum,
    name: itemName,
    baseType: resolvedBase || displayName || itemName,
    itemClass,
    rarity: isUnique ? 'unique' : allMods.length ? 'rare' : 'rare',
    itemLevel: null,
    quality: null,
    levelReq,
    requirements,
    defences: {},
    offence: {},
    sockets: runes.length,
    socketString: runes.length ? 'S '.repeat(runes.length).trim() : '',
    runes,
    socketedAugments: runes.map((r, i) => ({ socketIndex: i + 1, name: r, kind: detectAugmentType(r), unresolved: false })),
    socketInfo: {
      total: runes.length,
      knownTotal: runes.length,
      occupied: runes.length,
      empty: 0,
      sockets: runes.map((r, i) => ({ index: i + 1, state: 'occupied', name: r, kind: detectAugmentType(r), typeLabel: formatAugmentTypeLabel(detectAugmentType(r)), unresolved: false }))
    },
    flags: {
      corrupted: Boolean(slotObj.corrupted || ci.corrupted),
      mirrored: false,
      split: false,
      unidentified: false,
      fractured: fractured.length > 0
    },
    modifiers: {
      implicit, explicit, crafted: [], fractured, desecrated, enchant: [], rune: [], bonded: [], target: []
    },
    mods: allMods,
    blocksOffHand: slotObj.blocksOffHand,
    isBaseOnly: allMods.length === 0 && !isUnique,
    baseResolved: Boolean(uniqueHit || baseHit),
    uniqueResolved: Boolean(uniqueHit),
    rawLines: allMods
  };
  item.socketInfo = buildSocketSummary(item);
  return item;
}

function getMobalyticsVariants(mobaDoc) {
  const titleMap = new Map();
  const varWidget = (mobaDoc?.content || []).find(w => w?.__typename === 'NgfDocumentCmWidgetContentVariantsV1');
  for (const cv of (varWidget?.data?.childrenVariants || [])) {
    if (cv?.id) titleMap.set(cv.id, String(cv.title || '').trim());
  }
  const values = Array.isArray(mobaDoc?.data?.buildVariants?.values) ? mobaDoc.data.buildVariants.values : [];
  return values.map((v, idx) => ({
    id: v?.id || String(idx + 1),
    title: titleMap.get(v?.id) || `Set ${idx + 1}`,
    variant: v
  }));
}

function buildMobaVariantWeaponSets(variantEq, iconCollector, catalogue, prefixId = '') {
  const wSets = [];
  for (const [idx, key] of ['set1', 'set2', 'set3'].entries()) {
    const num = idx + 1;
    const label = num === 1 ? 'Weapon Set I' : num === 2 ? 'Weapon Set II' : 'Weapon Set III';
    const mh = variantEq?.mainHand?.[key] ? mobaItemToBuildItem(variantEq.mainHand[key], 'Weapon 1', iconCollector, catalogue, `${prefixId}s${num}w1`) : null;
    const oh = variantEq?.offHand?.[key] ? mobaItemToBuildItem(variantEq.offHand[key], 'Weapon 2', iconCollector, catalogue, `${prefixId}s${num}w2`) : null;
    wSets.push({ id: num, label, slots: { 'Weapon 1': mh, 'Weapon 2': oh }, hasAny: Boolean(mh || oh) });
  }
  const hasWs3 = wSets[2].hasAny;
  const hasWs2 = wSets[1].hasAny;
  const out = [{ id: 1, label: 'Weapon Set I', slots: wSets[0].slots }];
  if (hasWs2 || hasWs3) out.push({ id: 2, label: 'Weapon Set II', slots: wSets[1].slots });
  if (hasWs3) out.push({ id: 3, label: 'Weapon Set III', slots: wSets[2].slots });
  return out;
}

function mergeItemMetadata(targetItem, mobaItem) {
  if (!targetItem || !mobaItem) return targetItem;
  if (!targetItem.runes?.length && mobaItem.runes?.length) {
    targetItem.runes = mobaItem.runes;
    targetItem.sockets = mobaItem.sockets;
    targetItem.socketString = mobaItem.socketString;
    targetItem.socketedAugments = mobaItem.socketedAugments;
    targetItem.socketInfo = buildSocketSummary(targetItem);
  }
  if (!targetItem.levelReq && mobaItem.levelReq) targetItem.levelReq = mobaItem.levelReq;
  if (!Object.keys(targetItem.requirements || {}).length && Object.keys(mobaItem.requirements || {}).length) {
    targetItem.requirements = mobaItem.requirements;
  }
  if (!targetItem.modifiers?.fractured?.length && mobaItem.modifiers?.fractured?.length) {
    targetItem.modifiers.fractured = mobaItem.modifiers.fractured;
    targetItem.flags.fractured = true;
  }
  if (!targetItem.modifiers?.desecrated?.length && mobaItem.modifiers?.desecrated?.length) {
    targetItem.modifiers.desecrated = mobaItem.modifiers.desecrated;
  }
  if (!targetItem.mods?.length && mobaItem.mods?.length) {
    targetItem.mods = mobaItem.mods;
    targetItem.modifiers.explicit = mobaItem.modifiers.explicit;
    targetItem.modifiers.implicit = mobaItem.modifiers.implicit;
    targetItem.isBaseOnly = false;
  }
  return targetItem;
}

function enrichMobaItemFromPob(mobaItem, pobItem) {
  if (!mobaItem || !pobItem) return mobaItem;
  if (!mobaItem.name && pobItem.name) mobaItem.name = pobItem.name;
  if (!mobaItem.itemLevel && pobItem.itemLevel) mobaItem.itemLevel = pobItem.itemLevel;
  if (!mobaItem.quality && pobItem.quality) mobaItem.quality = pobItem.quality;
  if ((!mobaItem.sockets || mobaItem.sockets < (pobItem.sockets || 0)) && pobItem.sockets > 0) {
    mobaItem.sockets = pobItem.sockets;
    mobaItem.socketString = pobItem.socketString || mobaItem.socketString;
    if (!mobaItem.runes?.length && pobItem.runes?.length) {
      mobaItem.runes = pobItem.runes;
      mobaItem.socketedAugments = pobItem.socketedAugments;
    }
    mobaItem.socketInfo = buildSocketSummary(mobaItem);
  }
  if (Object.keys(pobItem.offence || {}).length && !Object.keys(mobaItem.offence || {}).length) {
    mobaItem.offence = { ...pobItem.offence };
  }
  if (Object.keys(pobItem.defences || {}).length && !Object.keys(mobaItem.defences || {}).length) {
    mobaItem.defences = { ...pobItem.defences };
  }
  if (pobItem.modifiers?.bonded?.length && !mobaItem.modifiers?.bonded?.length) {
    mobaItem.modifiers.bonded = [...pobItem.modifiers.bonded];
  }
  if (!mobaItem.mods?.length && pobItem.mods?.length) {
    mobaItem.mods = [...pobItem.mods];
    mobaItem.modifiers = { ...(pobItem.modifiers || mobaItem.modifiers) };
    mobaItem.isBaseOnly = false;
  }
  return mobaItem;
}

function countEqSetSlotOverlap(setA, setB) {
  let score = 0;
  for (const key of PRIMARY_SLOT_IDS) {
    const a = setA?.primary?.[key];
    const b = setB?.primary?.[key];
    if (!a || !b) continue;
    const aKey = String(a.name || a.baseType || '').toLowerCase();
    const bKey = String(b.name || b.baseType || '').toLowerCase();
    if (aKey && bKey && aKey === bKey) score += 2;
    else if (a.baseType && b.baseType && a.baseType.toLowerCase() === b.baseType.toLowerCase()) score += 1;
  }
  return score;
}

function mergeMobalyticsDocument(parsed, mobaDoc, options = {}, catalogue = getBundledCatalogue()) {
  if (!parsed || !mobaDoc?.data?.buildVariants) return parsed;
  const mobaFull = parseMobalyticsDocument(mobaDoc, { ...options, title: parsed.title }, catalogue);
  const iconCollector = { ...(parsed.iconMap || {}), ...(mobaFull.iconMap || {}) };
  const normTitle = t => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  const pobSets = Array.isArray(parsed.equipmentSets) ? parsed.equipmentSets : [];
  const mobaSets = Array.isArray(mobaFull.equipmentSets) ? mobaFull.equipmentSets : [];

  if (mobaSets.length && (mobaSets.length > pobSets.length || (pobSets.length === 1 && /^default/i.test(pobSets[0]?.title || '')))) {
    const wantedLower = String(options.activeVariantName || '').trim().toLowerCase();
    let bestMatchedSetId = mobaFull.activeItemSetId;
    for (const ps of pobSets) {
      let target = (wantedLower && mobaSets.find(ms => ms.title.toLowerCase() === wantedLower))
        || mobaSets.find(ms => ms.title.toLowerCase() === String(ps.title || '').toLowerCase())
        || mobaSets.find(ms => {
          const pn = normTitle(ps.title);
          const mn = normTitle(ms.title);
          return pn && mn && !/^default/.test(pn) && (pn === mn || pn.startsWith(mn) || mn.startsWith(pn));
        });
      if (!target) {
        let bestScore = -1;
        for (const ms of mobaSets) {
          const sc = countEqSetSlotOverlap(ps, ms);
          if (sc > bestScore) { bestScore = sc; target = ms; }
        }
      }
      if (target) {
        bestMatchedSetId = target.id;
        for (const slotKey of PRIMARY_SLOT_IDS) {
          if (target.primary?.[slotKey] && ps.primary?.[slotKey]) {
            enrichMobaItemFromPob(target.primary[slotKey], ps.primary[slotKey]);
          } else if (!target.primary?.[slotKey] && ps.primary?.[slotKey]) {
            target.primary[slotKey] = ps.primary[slotKey];
          }
        }
        if ((ps.weaponSets || []).length > (target.weaponSets || []).length) {
          for (const pws of ps.weaponSets) {
            const mws = (target.weaponSets || []).find(w => w.id === pws.id);
            if (!mws) target.weaponSets.push(pws);
            else {
              if (mws.slots['Weapon 1'] && pws.slots['Weapon 1']) enrichMobaItemFromPob(mws.slots['Weapon 1'], pws.slots['Weapon 1']);
              if (mws.slots['Weapon 2'] && pws.slots['Weapon 2']) enrichMobaItemFromPob(mws.slots['Weapon 2'], pws.slots['Weapon 2']);
            }
          }
          target.weaponSets.sort((a, b) => a.id - b.id);
        }
        if (!target.jewels?.length && parsed.jewels?.length) target.jewels = [...parsed.jewels];
        if (parsed.skills && !target.skills) target.skills = parsed.skills;
      }
    }
    parsed.equipmentSets = mobaSets;
    parsed.activeItemSetId = bestMatchedSetId || mobaSets[0].id;
    const activeSet = mobaSets.find(s => String(s.id) === String(parsed.activeItemSetId)) || mobaSets[0];
    if (activeSet) {
      if (activeSet.jewels?.length) parsed.jewels = activeSet.jewels;
      const flatGearItems = [
        ...Object.values(activeSet.primary || {}).filter(Boolean),
        ...(activeSet.utility || []),
        ...(parsed.jewels || [])
      ];
      parsed.gearItems = flatGearItems;
      parsed.gear = [...new Set(flatGearItems.map(it => it.name && it.rarity === 'unique' ? `${it.name} (${it.baseType})` : it.baseType))].join('\n');
    }
  } else {
    const variants = getMobalyticsVariants(mobaDoc);
    const slotMap = [
      ['helmet', 'Helmet'], ['body', 'Body Armour'], ['gloves', 'Gloves'], ['boots', 'Boots'],
      ['amulet', 'Amulet'], ['belt', 'Belt'], ['leftRing', 'Ring 1'], ['rightRing', 'Ring 2']
    ];
    pobSets.forEach((eqSet, idx) => {
      const eqLower = String(eqSet.title || '').toLowerCase();
      const eqNorm = normTitle(eqSet.title);
      const matched = variants.find(v => v.title.toLowerCase() === eqLower)
        || variants.find(v => eqNorm && (normTitle(v.title) === eqNorm || eqNorm.startsWith(normTitle(v.title))))
        || variants[idx];
      if (!matched?.variant) return;
      const eq = matched.variant.equipment || {};
      const mobaWsets = buildMobaVariantWeaponSets(eq, iconCollector, catalogue, `v${idx}-`);

      const existingWsets = Array.isArray(eqSet.weaponSets) ? [...eqSet.weaponSets] : [];
      for (const mw of mobaWsets) {
        const existing = existingWsets.find(w => w.id === mw.id);
        if (!existing) existingWsets.push(mw);
        else {
          if (!existing.slots['Weapon 1'] && mw.slots['Weapon 1']) existing.slots['Weapon 1'] = mw.slots['Weapon 1'];
          else if (existing.slots['Weapon 1'] && mw.slots['Weapon 1']) mergeItemMetadata(existing.slots['Weapon 1'], mw.slots['Weapon 1']);
          if (!existing.slots['Weapon 2'] && mw.slots['Weapon 2']) existing.slots['Weapon 2'] = mw.slots['Weapon 2'];
          else if (existing.slots['Weapon 2'] && mw.slots['Weapon 2']) mergeItemMetadata(existing.slots['Weapon 2'], mw.slots['Weapon 2']);
        }
      }
      existingWsets.sort((a, b) => a.id - b.id);
      eqSet.weaponSets = existingWsets;
      if (eqSet.primary?.['Weapon 1'] && mobaWsets[0]?.slots?.['Weapon 1']) mergeItemMetadata(eqSet.primary['Weapon 1'], mobaWsets[0].slots['Weapon 1']);
      if (eqSet.primary?.['Weapon 2'] && mobaWsets[0]?.slots?.['Weapon 2']) mergeItemMetadata(eqSet.primary['Weapon 2'], mobaWsets[0].slots['Weapon 2']);
      for (const [mKey, pSlot] of slotMap) {
        if (eq[mKey] && eqSet.primary?.[pSlot]) {
          mergeItemMetadata(eqSet.primary[pSlot], mobaItemToBuildItem(eq[mKey], pSlot, iconCollector, catalogue, `v${idx}`));
        }
      }
      const mobaJewels = (matched.variant.passiveTree?.jewels || []).map((jw, jIdx) =>
        mobaItemToBuildItem(jw, 'Jewel', iconCollector, catalogue, `v${idx}-j${jIdx + 1}`)
      ).filter(Boolean);
      if (mobaJewels.length) eqSet.jewels = mobaJewels;
    });
    const activeElseSet = (parsed.equipmentSets || []).find(s => String(s.id) === String(parsed.activeItemSetId)) || parsed.equipmentSets?.[0];
    if ((!parsed.jewels || !parsed.jewels.length) && activeElseSet?.jewels?.length) {
      parsed.jewels = activeElseSet.jewels;
    }
  }

  if (mobaFull.passiveSpecs?.length) {
    parsed.passiveSpecs = mobaFull.passiveSpecs;
    const activeSetTitle = (parsed.equipmentSets || []).find(s => String(s.id) === String(parsed.activeItemSetId))?.title || '';
    const activeSpec = (activeSetTitle && mobaFull.passiveSpecs.find(s => s.title === activeSetTitle))
      || mobaFull.passiveSpecs.find(s => String(s.id) === String(parsed.activeItemSetId))
      || mobaFull.passiveSpecs[0];
    if (activeSpec) {
      parsed.activePassiveSpecId = activeSpec.id;
      parsed.nodeCount = Object.keys(activeSpec.allocated || {}).length;
    }
  }

  parsed.iconMap = iconCollector;
  return parsed;
}

function buildMobaVariantSkillsText(variant, iconCollector) {
  const gemGroups = [];
  for (const g of (variant?.skillGems?.gems || [])) {
    const act = g?.activeSkill;
    if (!act?.name) continue;
    if (act.iconURL && iconCollector) iconCollector[act.name.toLowerCase()] = act.iconURL;
    const sups = (g.supportGems || g.subSkills || []).map(s => {
      const n = s?.name || '';
      if (n && (s.iconURL || s.gemIconURL) && iconCollector) iconCollector[n.toLowerCase()] = s.iconURL || s.gemIconURL;
      return n;
    }).filter(Boolean);
    gemGroups.push({ active: act.name, supports: sups, lv: act.level || '' });
  }
  const mainHit = gemGroups.find(g => g.supports.length >= 4 && !SPIRIT_SKILL_RX.test(g.active))
    || gemGroups.find(g => !SPIRIT_SKILL_RX.test(g.active) && g.supports.length > 0) || gemGroups[0];
  const skills = gemGroups.map(g => {
    const prefix = g === mainHit ? '[Ana] ' : SPIRIT_SKILL_RX.test(g.active) ? '[Spirit] ' : '';
    const lv = g.lv ? ` [Lv${g.lv}]` : '';
    return `${prefix}${g.active}${lv}${g.supports.length ? ' + ' + g.supports.join(' + ') : ''}`;
  }).join('\n');
  return { skills, mainSkill: mainHit?.active || '' };
}

function parseMobalyticsDocument(mobaDoc, options = {}, catalogue = getBundledCatalogue()) {
  const variants = getMobalyticsVariants(mobaDoc);
  const iconCollector = {};
  let className = '';
  let ascendancy = '';
  for (const tag of (mobaDoc?.tags?.data || [])) {
    if (tag.groupSlug === 'class' && !className) className = tag.name || '';
    if (tag.groupSlug === 'ascendancy' && !ascendancy) ascendancy = tag.name || '';
  }

  const slotMap = [
    ['helmet', 'Helmet'], ['body', 'Body Armour'], ['gloves', 'Gloves'], ['boots', 'Boots'],
    ['amulet', 'Amulet'], ['belt', 'Belt'], ['leftRing', 'Ring 1'], ['rightRing', 'Ring 2']
  ];

  const allSets = variants.map((v, idx) => {
    const eq = v.variant?.equipment || {};
    const primary = {};
    const weaponSets = buildMobaVariantWeaponSets(eq, iconCollector, catalogue, `m${idx}-`);
    if (weaponSets[0]?.slots['Weapon 1']) primary['Weapon 1'] = weaponSets[0].slots['Weapon 1'];
    if (weaponSets[0]?.slots['Weapon 2']) primary['Weapon 2'] = weaponSets[0].slots['Weapon 2'];
    for (const [mKey, pSlot] of slotMap) {
      if (eq[mKey]) {
        const parsedIt = mobaItemToBuildItem(eq[mKey], pSlot, iconCollector, catalogue, `m${idx}`);
        if (parsedIt) primary[pSlot] = parsedIt;
      }
    }
    const utility = [];
    for (const fk of ['flask1', 'flask2', 'charm1', 'charm2', 'charm3', 'charm4', 'charm5', 'charm6']) {
      if (eq[fk]) {
        const uLabel = fk.startsWith('flask') ? `Flask ${fk.slice(5)}` : `Charm ${fk.slice(5)}`;
        const uItem = mobaItemToBuildItem(eq[fk], uLabel, iconCollector, catalogue, `m${idx}`);
        if (uItem) utility.push(uItem);
      }
    }
    const jewels = (v.variant?.passiveTree?.jewels || []).map((jw, jIdx) =>
      mobaItemToBuildItem(jw, 'Jewel', iconCollector, catalogue, `m${idx}-j${jIdx + 1}`)
    ).filter(Boolean);
    const { skills: varSkills, mainSkill: varMain } = buildMobaVariantSkillsText(v.variant, iconCollector);
    const nodeLen = (v.variant?.passiveTree?.nodes || []).length;
    return {
      id: String(idx + 1),
      title: v.title,
      activeWeaponSet: 1,
      primary,
      weaponSets,
      utility,
      jewels,
      skills: varSkills,
      mainSkill: varMain,
      _hasContent: Boolean(Object.keys(primary).length || utility.length || jewels.length || nodeLen || varSkills),
      _rawVariant: v.variant,
      unresolved: []
    };
  });

  const nonEmptySets = allSets.filter(s => s._hasContent);
  const equipmentSets = (nonEmptySets.length ? nonEmptySets : allSets).map(({ _hasContent, _rawVariant, ...clean }) => clean);

  const wantedName = String(options.activeVariantName || '').trim().toLowerCase();
  let activeIdx = wantedName ? equipmentSets.findIndex(s => s.title.toLowerCase() === wantedName) : -1;
  if (activeIdx < 0) activeIdx = Math.max(0, equipmentSets.length - 1);
  const activeSet = equipmentSets[activeIdx] || { id: '1', title: 'Set 1', primary: {}, utility: [], jewels: [], skills: '', mainSkill: '' };
  const activeVariantObj = allSets.find(s => s.id === activeSet.id)?._rawVariant || variants[activeIdx]?.variant;
  const skills = activeSet.skills || '';
  const mainSkill = activeSet.mainSkill || '';

  const flatGearItems = [...Object.values(activeSet.primary).filter(Boolean), ...activeSet.utility];
  const gearLines = [...new Set(flatGearItems.map(it => it.name && it.rarity === 'unique' ? `${it.name} (${it.baseType})` : it.baseType))];

  const treeIndex = getPassiveTreeSafe();
  const keepIds = new Set(equipmentSets.map(s => s.id));
  const passiveSpecs = treeIndex ? variants
    .map((v, idx) => ({ v, id: String(idx + 1) }))
    .filter(x => keepIds.has(x.id))
    .map(x => PassiveTreeParser.parseMobalyticsPassiveSpec(x.v.variant?.passiveTree, {
      id: x.id,
      title: x.v.title,
      className,
      ascendancy
    }, treeIndex))
    .filter(Boolean) : [];
  const activePassiveSpec = passiveSpecs.find(s => s.id === activeSet.id) || passiveSpecs[activeIdx] || passiveSpecs[0];
  const activeNodeCount = activePassiveSpec ? Object.keys(activePassiveSpec.allocated || {}).length : 0;

  return {
    ok: true,
    title: options.title || mobaDoc?.data?.name || [className, ascendancy, mainSkill].filter(Boolean).join(' - ') || 'Mobalytics Build',
    className,
    ascendancy,
    level: '',
    mainSkill,
    skills,
    activeItemSetId: activeSet.id,
    activePassiveSpecId: activePassiveSpec?.id || activeSet.id,
    passiveSpecs,
    equipmentSets,
    jewels: activeSet.jewels || [],
    gear: gearLines.join('\n'),
    gearItems: flatGearItems,
    passives: activeNodeCount ? `Passive Tree nodes: ${activeNodeCount}` : '',
    treeUrl: '',
    nodeCount: activeNodeCount,
    iconMap: iconCollector,
    url: options.url || '',
    raw: JSON.stringify(activeVariantObj || {}, null, 2)
  };
}

module.exports = {
  ASCENDANCY_CLASS,
  PRIMARY_SLOT_IDS,
  SPIRIT_SKILL_RX,
  createItemCatalogue,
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
};
