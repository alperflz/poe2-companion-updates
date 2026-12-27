(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./item-presentation'));
  } else {
    root.PoeUpgradeContext = factory(root.PoeItemPresentation);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (IP) {
  'use strict';

  const PRIMARY_SLOTS = [
    { key: 'Weapon 1', label: 'Main Hand', shortLabel: 'Weapon', area: 'weapon1', itemClasses: ['One Hand Swords', 'Two Hand Swords', 'One Hand Axes', 'Two Hand Axes', 'One Hand Maces', 'Two Hand Maces', 'Bows', 'Crossbows', 'Staves', 'Quarterstaves', 'Wands', 'Sceptres', 'Daggers', 'Spears', 'Flails'] },
    { key: 'Weapon 2', label: 'Off-Hand', shortLabel: 'Off-Hand', area: 'weapon2', itemClasses: ['One Hand Swords', 'One Hand Axes', 'One Hand Maces', 'Daggers', 'Spears', 'Wands', 'Sceptres', 'Shields', 'Bucklers', 'Crest Shields', 'Targes', 'Tower Shields', 'Quivers', 'Foci'] },
    { key: 'Helmet', label: 'Helmet', shortLabel: 'Helmet', area: 'helmet', itemClasses: ['Helmets'] },
    { key: 'Body Armour', label: 'Body Armour', shortLabel: 'Armour', area: 'body', itemClasses: ['Body Armours'] },
    { key: 'Gloves', label: 'Gloves', shortLabel: 'Gloves', area: 'gloves', itemClasses: ['Gloves'] },
    { key: 'Boots', label: 'Boots', shortLabel: 'Boots', area: 'boots', itemClasses: ['Boots'] },
    { key: 'Amulet', label: 'Amulet', shortLabel: 'Amulet', area: 'amulet', itemClasses: ['Amulets'] },
    { key: 'Ring 1', label: 'Left Ring', shortLabel: 'Ring 1', area: 'ring1', itemClasses: ['Rings'] },
    { key: 'Ring 2', label: 'Right Ring', shortLabel: 'Ring 2', area: 'ring2', itemClasses: ['Rings'] },
    { key: 'Belt', label: 'Belt', shortLabel: 'Belt', area: 'belt', itemClasses: ['Belts'] }
  ];

  const EXTRA_SLOTS = [
    { key: 'Flask 1', label: 'Life Flask', shortLabel: 'Flask 1', area: 'flask1', kind: 'utility', itemClasses: ['Flasks'] },
    { key: 'Flask 2', label: 'Mana Flask', shortLabel: 'Flask 2', area: 'flask2', kind: 'utility', itemClasses: ['Flasks'] },
    { key: 'Charm 1', label: 'Charm 1', shortLabel: 'Charm 1', area: 'charm1', kind: 'utility', itemClasses: ['Charms'] },
    { key: 'Charm 2', label: 'Charm 2', shortLabel: 'Charm 2', area: 'charm2', kind: 'utility', itemClasses: ['Charms'] },
    { key: 'Charm 3', label: 'Charm 3', area: 'charm3', kind: 'utility', itemClasses: ['Charms'] },
    { key: 'Jewel', label: 'Passive Jewel', shortLabel: 'Jewel', area: 'jewel', kind: 'jewel', itemClasses: ['Jewels'] }
  ];

  const ALL_SLOTS = [...PRIMARY_SLOTS, ...EXTRA_SLOTS];

  const TWO_HAND_CLASSES = new Set([
    'Bows', 'Crossbows', 'Staves', 'Quarterstaves',
    'Two Hand Swords', 'Two Hand Axes', 'Two Hand Maces'
  ]);
  const TWO_HAND_BASE_RX = /\b(?:Greatsword|Greatblade|Greathammer|Greatmace|Greataxe|Quarterstaff|Longstaff|Warstaff|Crossbow|Bow)\b/i;

  const SUPPORTED_CURRENCIES = [
    { id: 'exalted', name: 'Exalted Orb', asset: '../assets/currency/exalted.png' },
    { id: 'divine', name: 'Divine Orb', asset: '../assets/currency/divine.png' },
    { id: 'chaos', name: 'Chaos Orb', asset: '../assets/currency/chaos.png' },
    { id: 'alch', name: 'Orb of Alchemy', asset: '../assets/currency/alch.png' },
    { id: 'regal', name: 'Regal Orb', asset: '../assets/currency/regal.png' },
    { id: 'vaal', name: 'Vaal Orb', asset: '../assets/currency/vaal.png' },
    { id: 'annul', name: 'Orb of Annulment', asset: '../assets/currency/annul.png' },
    { id: 'chance', name: 'Orb of Chance', asset: '../assets/currency/chance.png' },
    { id: 'mirror', name: 'Mirror of Kalandra', asset: '../assets/currency/mirror.png' }
  ];

  function getCurrencyMeta(currencyIdOrName) {
    const k = String(currencyIdOrName || '').trim().toLowerCase();
    return SUPPORTED_CURRENCIES.find(c => c.id === k || c.name.toLowerCase() === k)
      || { id: k || 'exalted', name: currencyIdOrName || 'Exalted Orb', asset: '../assets/currency/exalted.png' };
  }

  const TRADE_PROP_CLASS_MAP = {
    'one hand sword': 'One Hand Swords',
    'one handed sword': 'One Hand Swords',
    'two hand sword': 'Two Hand Swords',
    'two handed sword': 'Two Hand Swords',
    'one hand axe': 'One Hand Axes',
    'one handed axe': 'One Hand Axes',
    'two hand axe': 'Two Hand Axes',
    'two handed axe': 'Two Hand Axes',
    'one hand mace': 'One Hand Maces',
    'one handed mace': 'One Hand Maces',
    'two hand mace': 'Two Hand Maces',
    'two handed mace': 'Two Hand Maces',
    bow: 'Bows',
    crossbow: 'Crossbows',
    staff: 'Staves',
    warstaff: 'Quarterstaves',
    quarterstaff: 'Quarterstaves',
    wand: 'Wands',
    sceptre: 'Sceptres',
    dagger: 'Daggers',
    spear: 'Spears',
    flail: 'Flails',
    shield: 'Shields',
    'crest shield': 'Shields',
    'tower shield': 'Shields',
    targe: 'Shields',
    buckler: 'Bucklers',
    focus: 'Foci',
    quiver: 'Quivers'
  };

  const CATEGORY_TO_CLASS = {
    'weapon.onesword': 'One Hand Swords',
    'weapon.twosword': 'Two Hand Swords',
    'weapon.oneaxe': 'One Hand Axes',
    'weapon.twoaxe': 'Two Hand Axes',
    'weapon.onemace': 'One Hand Maces',
    'weapon.twomace': 'Two Hand Maces',
    'weapon.bow': 'Bows',
    'weapon.crossbow': 'Crossbows',
    'weapon.staff': 'Staves',
    'weapon.warstaff': 'Quarterstaves',
    'weapon.wand': 'Wands',
    'weapon.sceptre': 'Sceptres',
    'weapon.dagger': 'Daggers',
    'weapon.spear': 'Spears',
    'weapon.flail': 'Flails',
    'armour.shield': 'Shields',
    'armour.buckler': 'Bucklers',
    'armour.quiver': 'Quivers',
    'armour.focus': 'Foci',
    'armour.helmet': 'Helmets',
    'armour.chest': 'Body Armours',
    'armour.gloves': 'Gloves',
    'armour.boots': 'Boots',
    'accessory.amulet': 'Amulets',
    'accessory.ring': 'Rings',
    'accessory.belt': 'Belts',
    flask: 'Flasks',
    charm: 'Charms',
    jewel: 'Jewels'
  };

  function inferItemClass(baseType, slotHint = '') {
    const s = `${baseType || ''} ${slotHint || ''}`.toLowerCase();
    if (/quiver/.test(s)) return 'Quivers';
    if (/buckler/.test(s)) return 'Bucklers';
    if (/shield|targe|oaksworn|aegis|bastion|crest\b/.test(s)) return 'Shields';
    if (/focus|foci|effigy/.test(s)) return 'Foci';
    if (/crossbow/.test(s)) return 'Crossbows';
    if (/\bbow\b/.test(s)) return 'Bows';
    if (/quarterstaff|warstaff/.test(s)) return 'Quarterstaves';
    if (/staff|staves/.test(s)) return 'Staves';
    if (/wand/.test(s)) return 'Wands';
    if (/sceptre/.test(s)) return 'Sceptres';
    if (/dagger|kris|shank|dirk/.test(s)) return 'Daggers';
    if (/greatsword|greatblade|two[\s-]hand(?:ed)? sword|sanctuary sword/.test(s)) return 'Two Hand Swords';
    if (/sword|blade/.test(s)) return 'One Hand Swords';
    if (/two[\s-]hand(?:ed)? axe|greataxe|poleaxe|labrys/.test(s)) return 'Two Hand Axes';
    if (/axe/.test(s)) return 'One Hand Axes';
    if (/greathammer|greatmace|\bmaul\b|two[\s-]hand(?:ed)? mace/.test(s)) return 'Two Hand Maces';
    if (/mace|hammer|club/.test(s)) return 'One Hand Maces';
    if (/spear|pike/.test(s)) return 'Spears';
    if (/flail/.test(s)) return 'Flails';
    if (/helm|hood|tiara|circlet|crown|mask|cap|sallet|bascinet|greathelm/.test(s)) return 'Helmets';
    if (/body|armour|robe|vest|jacket|raiment|cuirass|coat|platemail|brigandine|mantle|mail|garb|regalia/.test(s)) return 'Body Armours';
    if (/glove|gauntlet|mitt|wrap|bracer|cuffs/.test(s)) return 'Gloves';
    if (/boot|greave|slipper|sandal|legging|sabaton/.test(s)) return 'Boots';
    if (/amulet|talisman/.test(s)) return 'Amulets';
    if (/ring/.test(s)) return 'Rings';
    if (/belt|sash/.test(s)) return 'Belts';
    if (/charm/.test(s)) return 'Charms';
    if (/flask/.test(s)) return 'Flasks';
    if (/jewel|diamond|sapphire|emerald|ruby/.test(s)) return 'Jewels';
    return '';
  }

  function classifyItemDataQuality(item) {
    if (!item || (!item.baseType && !item.name)) {
      return { state: 'unresolved', label: 'Unresolved Item', hasDisplayedStats: false, hasModifiers: false };
    }
    const modCount = Array.isArray(item.mods) ? item.mods.length : 0;
    const hasWeaponStats = Boolean(item.offence?.physDps > 0 || item.offence?.totalDps > 0 || item.offence?.attacksPerSecond > 0 || item.offence?.physicalDamage);
    const hasArmourStats = Boolean(item.defences?.armour > 0 || item.defences?.evasion > 0 || item.defences?.energyShield > 0 || item.defences?.blockChance > 0);
    const hasDisplayedStats = hasWeaponStats || hasArmourStats || Boolean(item.defences?.spirit > 0);
    const cls = String(item.itemClass || inferItemClass(item.baseType, item.slot)).toLowerCase();
    const expectsWeaponOrArmourStats = /sword|axe|mace|bow|crossbow|staff|quarterstaff|wand|dagger|spear|flail|helmet|body|glove|boot|shield|buckler|targe|focus/.test(cls);

    if (modCount === 0 && item.rarity !== 'unique' && !hasDisplayedStats) {
      return { state: 'craft_base', label: 'Craft Base', hasDisplayedStats: false, hasModifiers: false };
    }
    if (modCount > 0 && expectsWeaponOrArmourStats && !hasWeaponStats && !hasArmourStats) {
      return { state: 'modifier_only', label: 'Modifier-Only Target', hasDisplayedStats: false, hasModifiers: true };
    }
    if ((hasDisplayedStats && modCount > 0) || item.rarity === 'unique') {
      return { state: 'complete', label: 'Complete Item Data', hasDisplayedStats, hasModifiers: modCount > 0 };
    }
    return { state: 'partial', label: 'Partial Item Data', hasDisplayedStats, hasModifiers: modCount > 0 };
  }

  function countCurrentGearProgress(currentGear = {}, hasGiantsBlood = false) {
    const w1 = currentGear['Weapon 1'];
    const offhandOccupiedBy2H = Boolean(w1 && isTwoHandedWeapon(w1) && !hasGiantsBlood && !/bows/i.test(w1.itemClass || inferItemClass(w1.baseType, 'Weapon 1')));
    const relevantPrimary = PRIMARY_SLOTS.filter(s => !(s.key === 'Weapon 2' && offhandOccupiedBy2H && !currentGear['Weapon 2']));
    const recorded = relevantPrimary.filter(s => Boolean(currentGear[s.key])).length;
    const total = relevantPrimary.length;
    const statusLabel = recorded === 0
      ? `No current gear entered (0 / ${total} primary slots)`
      : `${recorded} / ${total} primary slots recorded`;
    return { recorded, total, offhandOccupiedBy2H, statusLabel };
  }

  function inferSlotForItem(item) {
    if (!item) return '';
    if (item.slot && ALL_SLOTS.some(s => s.key.toLowerCase() === String(item.slot).toLowerCase())) {
      return ALL_SLOTS.find(s => s.key.toLowerCase() === String(item.slot).toLowerCase()).key;
    }
    const cls = String(item.itemClass || inferItemClass(item.baseType, item.slot)).trim();
    if (/^(?:Shields|Bucklers|Crest Shields|Targes|Tower Shields|Quivers|Foci)$/i.test(cls)) return 'Weapon 2';
    const match = PRIMARY_SLOTS.find(s => s.itemClasses.some(c => c.toLowerCase() === cls.toLowerCase()))
      || EXTRA_SLOTS.find(s => s.itemClasses.some(c => c.toLowerCase() === cls.toLowerCase()));
    return match ? match.key : '';
  }

  function isTwoHandedWeapon(item) {
    if (!item) return false;
    if (item.itemClass && TWO_HAND_CLASSES.has(item.itemClass)) return true;
    return TWO_HAND_BASE_RX.test(item.baseType || '')
      && !/one hand|buckler|shield|wand|sceptre|dagger|spear|flail/i.test(item.itemClass || item.baseType || '');
  }

  function parseDamageAvg(rangeStr) {
    if (!rangeStr) return 0;
    let total = 0;
    for (const m of String(rangeStr).matchAll(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/g)) {
      total += (Number(m[1]) + Number(m[2])) / 2;
    }
    return total;
  }

  function cleanModLine(line) {
    return String(line || '')
      .replace(/\[[^\[\]|]+\|([^\[\]]+)\]/g, '$1')
      .replace(/\[([a-z][a-z\d_ ]*)\]/gi, '$1')
      .replace(/<[^>\n]*>/g, '')
      .replace(/\{[^}]+\}/g, '')
      .replace(/\s+\((?:implicit|explicit|rune|augment|crafted|fractured|desecrated|enchant|bonded|sanctified|veiled|mutated)\)\s*$/i, '')
      .replace(/[−–—]/g, '-')
      .trim();
  }

  function stripRangePreview(line) {
    return String(line || '').replace(/(?<=\d)\s*\([+-]?\d+(?:\.\d+)?\s*-\s*[+-]?\d+(?:\.\d+)?\)(?=%|\s|$)/g, '');
  }

  function extractModTagSuffix(line) {
    const m = String(line || '').match(/\s+\((implicit|explicit|rune|augment|crafted|fractured|desecrated|enchant|bonded|sanctified|veiled|mutated)\)\s*$/i);
    return m ? m[1].toLowerCase() : '';
  }

  /**
   * Parse in-game / PoB2 raw item text into unified normalized item structure.
   */
  function parseRawItemText(raw, id = 'pasted') {
    const text = String(raw || '').trim();
    if (!text) return null;
    const rawLines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const rarityLine = rawLines.find(l => /^Rarity:\s*/i.test(l));
    const rarity = rarityLine ? rarityLine.replace(/^Rarity:\s*/i, '').trim().toLowerCase() : 'rare';
    const headerIdx = rarityLine ? rawLines.indexOf(rarityLine) : -1;
    const afterRarity = headerIdx >= 0 ? rawLines.slice(headerIdx + 1) : rawLines;

    const item = {
      id: String(id),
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
      flask: {},
      sockets: 0,
      socketString: '',
      runes: [],
      socketedAugments: [],
      flags: { corrupted: false, mirrored: false, split: false, unidentified: false, fractured: false },
      modifiers: { implicit: [], explicit: [], crafted: [], fractured: [], desecrated: [], enchant: [], rune: [], bonded: [], target: [] },
      mods: [],
      isBaseOnly: false,
      rawText: text
    };

    const nameLines = [];
    let pastHeader = false;
    let inRequirements = false;
    let implicitCount = null;
    let implicitsRead = 0;
    let curKind = 'explicit';
    const MOD_HINT_RX = /\b(increased|reduced|more|less|adds|to maximum|to all|chance|socketed|grants|per second|damage taken|while|when|if you|on kill|on hit|cannot be|recover|regenerate)\b/i;

    for (const rawLine of afterRarity) {
      if (/^[-–]{3,}$/.test(rawLine)) { pastHeader = true; inRequirements = false; curKind = 'explicit'; continue; }
      if (/^(?:Unique ID|Selected Variant|Has Alt Variant|Variant|Catalyst|Talisman|Note|Radius|Limited to|Charm Slots|Stack Size):/i.test(rawLine)) {
        pastHeader = true;
        continue;
      }
      if (/^(?:Crafted|Prefix|Suffix):/i.test(rawLine)) {
        if (nameLines.length) pastHeader = true;
        continue;
      }
      if (/^Item Class:\s*/i.test(rawLine)) { item.itemClass = rawLine.split(':').slice(1).join(':').trim(); pastHeader = true; continue; }
      if (/^Item Level:\s*/i.test(rawLine)) { item.itemLevel = Number(rawLine.split(':')[1].trim()) || null; pastHeader = true; continue; }
      if (/^Quality:\s*/i.test(rawLine)) { item.quality = Number(rawLine.replace(/[^0-9.]/g, '')) || null; pastHeader = true; continue; }
      if (/^LevelReq:\s*/i.test(rawLine)) { item.levelReq = Number(rawLine.split(':')[1].trim()) || null; pastHeader = true; continue; }
      if (/^Requires:?\s*$/i.test(rawLine) || /^Requirements:?\s*$/i.test(rawLine)) { inRequirements = true; pastHeader = true; continue; }
      if (/^Requires:?\s+\S/i.test(rawLine)) {
        pastHeader = true;
        const reqText = rawLine.replace(/^Requires:?\s+/i, '');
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
        const m = rawLine.match(/^(Level|Str|Dex|Int):\s*(\d+)/i);
        if (m) {
          const k = m[1].toLowerCase();
          if (k === 'level') item.levelReq = Number(m[2]);
          else item.requirements[k] = Number(m[2]);
          continue;
        }
        inRequirements = false;
      }
      if (/^Sockets:\s*/i.test(rawLine)) {
        item.socketString = rawLine.split(':').slice(1).join(':').trim();
        item.sockets = item.socketString ? item.socketString.split(/[\s-]+/).filter(Boolean).length : 0;
        pastHeader = true;
        continue;
      }
      if (/^Runes?:\s*/i.test(rawLine)) {
        const runeText = rawLine.split(':').slice(1).join(':').trim();
        if (runeText && runeText !== 'None') {
          for (const r of runeText.split(/\s*,\s*/).filter(Boolean)) {
            if (IP?.isBareSocketableName?.(r)) item.runes.push(r);
            else item.modifiers.rune.push(r);
          }
        }
        pastHeader = true;
        continue;
      }
      if (/^Armour:\s*/i.test(rawLine)) { item.defences.armour = Number(rawLine.replace(/[^0-9.]/g, '')) || null; pastHeader = true; continue; }
      if (/^Evasion(?: Rating)?:\s*/i.test(rawLine)) { item.defences.evasion = Number(rawLine.replace(/[^0-9.]/g, '')) || null; pastHeader = true; continue; }
      if (/^Energy Shield:\s*/i.test(rawLine)) { item.defences.energyShield = Number(rawLine.replace(/[^0-9.]/g, '')) || null; pastHeader = true; continue; }
      if (/^(?:Chance to )?Block(?: Chance)?:\s*/i.test(rawLine)) { item.defences.blockChance = Number(rawLine.replace(/[^0-9.]/g, '')) || null; pastHeader = true; continue; }
      if (/^Spirit:\s*/i.test(rawLine)) { item.defences.spirit = Number(rawLine.replace(/[^0-9.]/g, '')) || null; pastHeader = true; continue; }
      if (/^Physical Damage:\s*/i.test(rawLine)) { item.offence.physicalDamage = rawLine.split(':').slice(1).join(':').replace(/\([^)]*\)/g, '').trim(); pastHeader = true; continue; }
      if (/^Elemental Damage:\s*/i.test(rawLine)) { item.offence.elementalDamage = rawLine.split(':').slice(1).join(':').replace(/\([^)]*\)/g, '').trim(); pastHeader = true; continue; }
      if (/^Chaos Damage:\s*/i.test(rawLine)) { item.offence.chaosDamage = rawLine.split(':').slice(1).join(':').replace(/\([^)]*\)/g, '').trim(); pastHeader = true; continue; }
      if (/^Attacks per Second:\s*/i.test(rawLine)) { item.offence.attacksPerSecond = Number(rawLine.split(':')[1].replace(/[^0-9.]/g, '')) || null; pastHeader = true; continue; }
      if (/^Critical (?:Hit |Strike )?Chance:\s*/i.test(rawLine)) { item.offence.critChance = Number(rawLine.split(':')[1].replace(/[^0-9.]/g, '')) || null; pastHeader = true; continue; }
      if (/^Weapon Range:\s*/i.test(rawLine)) { item.offence.weaponRange = rawLine.split(':').slice(1).join(':').trim(); pastHeader = true; continue; }
      if (/^Recovers\s+(\d+)\s+Life\s+over\s+([\d.]+)\s+Seconds/i.test(rawLine)) {
        const m = rawLine.match(/^Recovers\s+(\d+)\s+Life\s+over\s+([\d.]+)\s+Seconds/i);
        item.flask.lifeRecovery = Number(m[1]);
        item.flask.duration = Number(m[2]);
        pastHeader = true;
        continue;
      }
      if (/^Recovers\s+(\d+)\s+Mana\s+over\s+([\d.]+)\s+Seconds/i.test(rawLine)) {
        const m = rawLine.match(/^Recovers\s+(\d+)\s+Mana\s+over\s+([\d.]+)\s+Seconds/i);
        item.flask.manaRecovery = Number(m[1]);
        item.flask.duration = Number(m[2]);
        pastHeader = true;
        continue;
      }
      if (/^Consumes\s+(\d+)\s+of\s+(\d+)\s+Charges/i.test(rawLine)) {
        const m = rawLine.match(/^Consumes\s+(\d+)\s+of\s+(\d+)\s+Charges/i);
        item.flask.chargesPerUse = Number(m[1]);
        item.flask.maxCharges = Number(m[2]);
        pastHeader = true;
        continue;
      }
      if (/^Implicits:\s*/i.test(rawLine)) { implicitCount = Number(rawLine.split(':')[1].trim()) || 0; pastHeader = true; continue; }
      if (/^Corrupted$/i.test(rawLine)) { item.flags.corrupted = true; pastHeader = true; continue; }
      if (/^Mirrored$/i.test(rawLine)) { item.flags.mirrored = true; pastHeader = true; continue; }
      if (/^Split$/i.test(rawLine)) { item.flags.split = true; pastHeader = true; continue; }
      if (/^Unidentified$/i.test(rawLine)) { item.flags.unidentified = true; pastHeader = true; continue; }
      if (/^Fractured Item$/i.test(rawLine)) { item.flags.fractured = true; pastHeader = true; continue; }

      if (!pastHeader && nameLines.length < 2 && !/^[+\-\d]/.test(rawLine) && !/^\{/.test(rawLine) && !MOD_HINT_RX.test(rawLine)) {
        nameLines.push(rawLine);
        continue;
      }

      pastHeader = true;
      if (/^\{/.test(rawLine) && /Modifier\b/i.test(rawLine) && !rawLine.replace(/\{[^}]+\}/g, '').trim()) {
        const hdr = rawLine.match(/^\{\s*(\w+)/);
        if (hdr) curKind = hdr[1].toLowerCase();
        continue;
      }

      const tagMatches = [...rawLine.matchAll(/\{([^}]+)\}/g)].map(m => m[1].toLowerCase());
      const endTag = extractModTagSuffix(rawLine);
      const kindHint = endTag || (tagMatches.find(t => /bonded|rune|augment|enchant|fractured|desecrated|crafted|implicit/.test(t)) || curKind);
      const cleaned = stripRangePreview(cleanModLine(rawLine));
      if (!cleaned) continue;

      if (/^Bonded:\s*/i.test(cleaned) || /bonded/.test(kindHint)) {
        item.modifiers.bonded.push(cleaned);
      } else if (/rune|augment/.test(kindHint)) {
        if (IP?.isBareSocketableName?.(cleaned)) item.runes.push(cleaned);
        else item.modifiers.rune.push(cleaned);
      } else if (/enchant/.test(kindHint)) {
        item.modifiers.enchant.push(cleaned);
      } else if (/fractured/.test(kindHint)) {
        item.modifiers.fractured.push(cleaned);
        item.flags.fractured = true;
      } else if (/desecrated/.test(kindHint)) {
        item.modifiers.desecrated.push(cleaned);
      } else if (/crafted/.test(kindHint)) {
        item.modifiers.crafted.push(cleaned);
      } else if (/implicit/.test(kindHint) || (implicitCount !== null && implicitsRead < implicitCount)) {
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
    if (!item.itemClass) item.itemClass = inferItemClass(item.baseType, '');

    if (item.offence.attacksPerSecond) {
      const aps = item.offence.attacksPerSecond;
      const phys = parseDamageAvg(item.offence.physicalDamage);
      const ele = parseDamageAvg(item.offence.elementalDamage);
      const chaos = parseDamageAvg(item.offence.chaosDamage);
      if (phys > 0) item.offence.physDps = Number((phys * aps).toFixed(1));
      if (ele > 0) item.offence.eleDps = Number((ele * aps).toFixed(1));
      if (phys + ele + chaos > 0) item.offence.totalDps = Number(((phys + ele + chaos) * aps).toFixed(1));
    }

    const displayGroups = IP?.buildModifierDisplayGroups ? IP.buildModifierDisplayGroups(item) : [];
    item.mods = displayGroups.flatMap(g => g.key === 'target' ? [] : g.lines);
    if (!item.mods.length) {
      item.mods = [
        ...item.modifiers.implicit, ...item.modifiers.explicit, ...item.modifiers.fractured,
        ...item.modifiers.desecrated, ...item.modifiers.crafted, ...item.modifiers.enchant,
        ...item.modifiers.rune, ...item.modifiers.bonded
      ];
    }
    item.isBaseOnly = item.mods.length === 0 && rarity !== 'unique';
    item.socketedAugments = item.runes.map((r, i) => ({
      socketIndex: i + 1,
      name: r,
      augmentType: IP?.detectAugmentType ? IP.detectAugmentType(r) : 'rune',
      typeLabel: IP?.formatAugmentTypeLabel ? IP.formatAugmentTypeLabel(IP?.detectAugmentType?.(r)) : 'Rune',
      effects: [],
      unresolved: false
    }));
    item.socketInfo = IP?.buildSocketSummary ? IP.buildSocketSummary(item) : { total: item.sockets, knownTotal: item.sockets, occupied: item.socketedAugments.length, empty: Math.max(0, item.sockets - item.socketedAugments.length), sockets: [] };
    return item;
  }

  /**
   * Normalize a Trade API listing object (from trade.js nextPage) into the exact same item contract.
   */
  function normalizeTradeListing(listing, slotHint = '', searchCategory = '') {
    if (!listing || typeof listing !== 'object') return null;
    const frameMap = { 0: 'normal', 1: 'magic', 2: 'rare', 3: 'unique' };
    const rarity = String(listing.rarity || frameMap[listing.frameType] || (listing.name ? 'unique' : 'rare')).toLowerCase();
    const baseType = String(listing.type || listing.baseType || '').trim();
    const name = rarity === 'unique' || rarity === 'rare' ? String(listing.name || '').trim() : '';
    const defences = {};
    const offence = {};
    const requirements = {};
    const flask = {};
    let quality = null;
    let levelReq = null;
    let detectedClass = '';

    const readPropNum = valStr => Number(String(valStr || '').replace(/[^0-9.]/g, '')) || null;
    const propStr = vals => (Array.isArray(vals) ? vals.map(v => Array.isArray(v) ? v[0] : v).filter(Boolean).join(', ') : '');

    for (const p of (Array.isArray(listing.properties) ? listing.properties : [])) {
      const pname = cleanModLine(p?.name || '');
      const val = propStr(p?.values);
      if (TRADE_PROP_CLASS_MAP[pname.toLowerCase()]) {
        detectedClass = TRADE_PROP_CLASS_MAP[pname.toLowerCase()];
        continue;
      }
      if (/^Quality$/i.test(pname)) quality = readPropNum(val);
      else if (/^Armour$/i.test(pname)) defences.armour = readPropNum(val);
      else if (/^Evasion(?: Rating)?$/i.test(pname)) defences.evasion = readPropNum(val);
      else if (/^Energy Shield$/i.test(pname)) defences.energyShield = readPropNum(val);
      else if (/^(?:Chance to )?Block$/i.test(pname)) defences.blockChance = readPropNum(val);
      else if (/^Spirit$/i.test(pname)) defences.spirit = readPropNum(val);
      else if (/^Physical Damage$/i.test(pname)) offence.physicalDamage = val;
      else if (/^Elemental Damage$/i.test(pname)) offence.elementalDamage = val;
      else if (/^Chaos Damage$/i.test(pname)) offence.chaosDamage = val;
      else if (/^Attacks per Second$/i.test(pname)) offence.attacksPerSecond = readPropNum(val);
      else if (/^Critical (?:Hit |Strike )?Chance$/i.test(pname)) offence.critChance = readPropNum(val);
      else if (/^Weapon Range$/i.test(pname)) offence.weaponRange = val;
    }

    // Use Trade's extended precomputed values only if missing from properties, never double count
    if (listing.extended && typeof listing.extended === 'object') {
      if (!defences.armour && listing.extended.ar > 0) defences.armour = listing.extended.ar;
      if (!defences.evasion && listing.extended.ev > 0) defences.evasion = listing.extended.ev;
      if (!defences.energyShield && listing.extended.es > 0) defences.energyShield = listing.extended.es;
      if (!offence.physDps && listing.extended.pdps > 0) offence.physDps = Number(Number(listing.extended.pdps).toFixed(1));
      if (!offence.eleDps && listing.extended.edps > 0) offence.eleDps = Number(Number(listing.extended.edps).toFixed(1));
      if (!offence.totalDps && listing.extended.dps > 0) offence.totalDps = Number(Number(listing.extended.dps).toFixed(1));
    }

    if (offence.attacksPerSecond) {
      const aps = offence.attacksPerSecond;
      const phys = parseDamageAvg(offence.physicalDamage);
      const ele = parseDamageAvg(offence.elementalDamage);
      const chaos = parseDamageAvg(offence.chaosDamage);
      if (!offence.physDps && phys > 0) offence.physDps = Number((phys * aps).toFixed(1));
      if (!offence.eleDps && ele > 0) offence.eleDps = Number((ele * aps).toFixed(1));
      if (!offence.totalDps && (phys + ele + chaos > 0)) offence.totalDps = Number(((phys + ele + chaos) * aps).toFixed(1));
    }

    for (const r of (Array.isArray(listing.requirements) ? listing.requirements : [])) {
      const rname = String(r?.name || '').trim().toLowerCase();
      const val = readPropNum(propStr(r?.values));
      if (!val) continue;
      if (rname === 'level') levelReq = val;
      else if (rname === 'str' || rname === 'strength') requirements.str = val;
      else if (rname === 'dex' || rname === 'dexterity') requirements.dex = val;
      else if (rname === 'int' || rname === 'intelligence') requirements.int = val;
    }

    const modifiers = { implicit: [], explicit: [], crafted: [], fractured: [], desecrated: [], enchant: [], rune: [], bonded: [], target: [] };
    const modEntries = [];
    for (const m of (Array.isArray(listing.mods) ? listing.mods : [])) {
      const text = stripRangePreview(cleanModLine(m?.text || m));
      if (!text) continue;
      const kind = String(m?.kind || 'explicit').toLowerCase();
      const bucket = modifiers[kind] ? kind : (kind === 'augment' ? 'rune' : 'explicit');
      modifiers[bucket].push(text);
      modEntries.push({ text, kind: bucket, id: m?.id || '' });
    }

    const socketedAugments = (Array.isArray(listing.socketedItems) ? listing.socketedItems : []).map((si, idx) => {
      const aName = String(si?.baseType || si?.typeLine || si?.name || `Socket #${idx + 1}`);
      const augmentType = IP?.detectAugmentType ? IP.detectAugmentType(aName) : 'augment';
      return {
        socketIndex: idx + 1,
        name: aName,
        augmentType,
        typeLabel: IP?.formatAugmentTypeLabel ? IP.formatAugmentTypeLabel(augmentType) : 'Augment',
        effects: Array.isArray(si?.explicitMods) ? si.explicitMods.map(cleanModLine).filter(Boolean) : [],
        unresolved: false
      };
    });
    const runes = socketedAugments.map(a => a.name);
    const totalSockets = Array.isArray(listing.sockets) ? listing.sockets.length : socketedAugments.length;

    const resolvedClass = detectedClass
      || listing.itemClass
      || inferItemClass(baseType, '')
      || CATEGORY_TO_CLASS[searchCategory]
      || inferItemClass(baseType, slotHint);

    const item = {
      id: String(listing.id || `${baseType}-${listing.account || 'anon'}-${listing.amount || 0}`),
      listingId: String(listing.id || ''),
      name,
      baseType,
      itemClass: resolvedClass,
      rarity,
      itemLevel: Number(listing.level) || null,
      quality,
      levelReq,
      requirements,
      defences,
      offence,
      flask,
      sockets: totalSockets,
      socketString: totalSockets ? 'S '.repeat(totalSockets).trim() : '',
      runes,
      socketedAugments,
      socketInfo: {
        total: totalSockets,
        knownTotal: Math.max(totalSockets, socketedAugments.length),
        occupied: socketedAugments.length,
        empty: Math.max(0, Math.max(totalSockets, socketedAugments.length) - socketedAugments.length),
        sockets: Array.from({ length: Math.max(totalSockets, socketedAugments.length) }, (_, idx) => {
          const aug = socketedAugments[idx];
          return aug
            ? { index: idx + 1, state: 'occupied', ...aug }
            : { index: idx + 1, state: 'empty', name: '', augmentType: '', typeLabel: 'Empty Socket', effects: [], unresolved: false };
        })
      },
      flags: {
        corrupted: Boolean(listing.corrupted),
        mirrored: Boolean(listing.duplicated),
        split: Boolean(listing.split),
        unidentified: false,
        fractured: Boolean(listing.fractured || modifiers.fractured.length)
      },
      modifiers,
      modEntries,
      mods: modEntries.map(m => m.text),
      isBaseOnly: false,
      iconUrl: listing.icon || '',
      listingMeta: {
        amount: Number(listing.amount) || 0,
        currencyId: String(listing.currencyId || getCurrencyMeta(listing.currency).id).toLowerCase(),
        currencyName: getCurrencyMeta(listing.currency || listing.currencyId).name,
        account: listing.account || '',
        whisper: listing.whisper || '',
        indexed: listing.indexed || '',
        available: true
      }
    };
    return item;
  }

  /**
   * Normalize any item (Build Planner object, raw text, or Trade listing) into a shared structure.
   */
  function normalizeItem(input, contextRole = 'current', slotHint = '') {
    if (!input) return null;
    if (typeof input === 'string') {
      const parsed = parseRawItemText(input, `${contextRole}-${slotHint || 'raw'}`);
      return parsed ? { ...parsed, contextRole, slot: parsed.slot || inferSlotForItem(parsed) || slotHint } : null;
    }
    if (!input.modifiers && (input.amount !== undefined && (input.currencyId !== undefined || input.currency !== undefined))) {
      const norm = normalizeTradeListing(input, slotHint);
      return norm ? { ...norm, contextRole, slot: inferSlotForItem(norm) || slotHint } : null;
    }
    const modifiers = {
      implicit: [...(input.modifiers?.implicit || [])],
      explicit: [...(input.modifiers?.explicit || [])],
      crafted: [...(input.modifiers?.crafted || [])],
      fractured: [...(input.modifiers?.fractured || [])],
      desecrated: [...(input.modifiers?.desecrated || [])],
      enchant: [...(input.modifiers?.enchant || [])],
      rune: [...(input.modifiers?.rune || [])],
      bonded: [...(input.modifiers?.bonded || [])],
      target: [...(input.modifiers?.target || [])]
    };
    if (!modifiers.explicit.length && Array.isArray(input.mods) && input.mods.length) {
      const hasAnyMod = Object.values(modifiers).some(arr => arr.length > 0);
      if (!hasAnyMod) modifiers.explicit = input.mods.map(m => typeof m === 'string' ? m : m?.text).filter(Boolean);
    }
    const flatMods = [
      ...modifiers.implicit, ...modifiers.explicit, ...modifiers.fractured,
      ...modifiers.desecrated, ...modifiers.crafted, ...modifiers.enchant,
      ...modifiers.rune, ...modifiers.bonded
    ];
    const cloned = {
      id: String(input.id || `${contextRole}-${slotHint || input.baseType || 'item'}`),
      contextRole,
      slot: input.slot || slotHint || inferSlotForItem(input),
      name: String(input.name || ''),
      baseType: String(input.baseType || ''),
      itemClass: String(input.itemClass || inferItemClass(input.baseType, input.slot || slotHint)),
      rarity: String(input.rarity || (input.name ? 'unique' : 'rare')).toLowerCase(),
      itemLevel: input.itemLevel || null,
      quality: input.quality || null,
      levelReq: input.levelReq || null,
      requirements: { ...(input.requirements || {}) },
      defences: { ...(input.defences || {}) },
      offence: { ...(input.offence || {}) },
      flask: { ...(input.flask || {}) },
      sockets: Number(input.sockets || 0),
      socketString: String(input.socketString || ''),
      runes: [...(input.runes || [])],
      socketedAugments: [...(input.socketedAugments || [])],
      socketInfo: input.socketInfo || (IP?.buildSocketSummary ? IP.buildSocketSummary(input) : { total: 0, knownTotal: 0, occupied: 0, empty: 0, sockets: [] }),
      flags: { corrupted: false, mirrored: false, split: false, unidentified: false, fractured: false, ...(input.flags || {}) },
      modifiers,
      mods: flatMods,
      ...(input.listingMeta ? { listingMeta: { ...input.listingMeta } } : {}),
      isBaseOnly: Boolean(input.isBaseOnly || (!flatMods.length && String(input.rarity || '').toLowerCase() !== 'unique')),
      nodeId: input.nodeId || '',
      iconUrl: input.iconUrl || '',
      rawText: input.rawText || (Array.isArray(input.rawLines) ? input.rawLines.join('\n') : '')
    };
    return cloned;
  }

  function formatRawTextFromItem(item) {
    if (!item) return '';
    if (item.rawText) return item.rawText;
    const rarityTitle = { unique: 'Unique', rare: 'Rare', magic: 'Magic', normal: 'Normal' }[item.rarity] || 'Rare';
    const sections = [];
    const header = [];
    if (item.itemClass) header.push(`Item Class: ${item.itemClass}`);
    header.push(`Rarity: ${rarityTitle}`);
    if (item.name) header.push(item.name);
    if (item.baseType) header.push(item.baseType);
    sections.push(header);

    const props = [];
    if (item.quality > 0) props.push(`Quality: +${item.quality}%`);
    if (item.defences?.armour > 0) props.push(`Armour: ${item.defences.armour}`);
    if (item.defences?.evasion > 0) props.push(`Evasion Rating: ${item.defences.evasion}`);
    if (item.defences?.energyShield > 0) props.push(`Energy Shield: ${item.defences.energyShield}`);
    if (item.defences?.spirit > 0) props.push(`Spirit: ${item.defences.spirit}`);
    if (item.offence?.physicalDamage) props.push(`Physical Damage: ${item.offence.physicalDamage}`);
    if (item.offence?.elementalDamage) props.push(`Elemental Damage: ${item.offence.elementalDamage}`);
    if (item.offence?.attacksPerSecond) props.push(`Attacks per Second: ${item.offence.attacksPerSecond}`);
    if (item.offence?.critChance) props.push(`Critical Hit Chance: ${item.offence.critChance}%`);
    if (props.length) sections.push(props);

    if (item.levelReq > 0 || item.requirements?.str || item.requirements?.dex || item.requirements?.int) {
      const rp = [];
      if (item.levelReq > 0) rp.push(`Level ${item.levelReq}`);
      if (item.requirements?.str) rp.push(`${item.requirements.str} Str`);
      if (item.requirements?.dex) rp.push(`${item.requirements.dex} Dex`);
      if (item.requirements?.int) rp.push(`${item.requirements.int} Int`);
      sections.push([`Requires: ${rp.join(', ')}`]);
    }
    if (item.itemLevel > 0) sections.push([`Item Level: ${item.itemLevel}`]);

    const fmtGroup = (arr, tag) => (arr || []).map(l => (tag ? `${l} (${tag})` : l));
    if ((item.modifiers?.implicit || []).length) {
      sections.push(fmtGroup(item.modifiers.implicit, 'implicit'));
    }
    const mainModLines = [];
    for (const [tag, arr] of [
      ['fractured', item.modifiers?.fractured],
      ['desecrated', item.modifiers?.desecrated],
      ['explicit', item.modifiers?.explicit],
      ['crafted', item.modifiers?.crafted],
      ['enchant', item.modifiers?.enchant],
      ['rune', item.modifiers?.rune],
      ['bonded', item.modifiers?.bonded]
    ]) {
      if (Array.isArray(arr) && arr.length) {
        mainModLines.push(...fmtGroup(arr, tag === 'explicit' ? '' : tag));
      }
    }
    if (mainModLines.length) sections.push(mainModLines);

    const flags = [];
    if (item.flags?.corrupted) flags.push('Corrupted');
    if (item.flags?.mirrored) flags.push('Mirrored');
    if (flags.length) sections.push(flags);

    return sections.map(s => s.join('\n')).join('\n--------\n');
  }

  function mapModeToIntent(mode, hasCurrent) {
    if (mode === 'direct') return hasCurrent ? 'improve_current' : 'find_target';
    if (mode === 'target') return 'match_target_mods';
    if (mode === 'budget') return 'find_target';
    if (mode === 'custom') return 'custom';
    return hasCurrent ? 'improve_current' : 'find_target';
  }

  function mapIntentToMode(intent, hasCurrent) {
    if (intent === 'improve_current') return hasCurrent ? 'direct' : 'target';
    if (intent === 'match_target_mods') return 'target';
    if (intent === 'find_craft_base' || intent === 'find_target') return 'target';
    if (intent === 'custom') return 'custom';
    return 'target';
  }

  function createUpgradeSession(opts = {}) {
    const currentGear = opts.currentGear && typeof opts.currentGear === 'object' ? { ...opts.currentGear } : {};
    const selectedSlot = opts.selectedSlot || 'Weapon 1';
    const hasCurrentSelected = Boolean(currentGear[selectedSlot]);

    // Separate independent Search Scope from Search Intent (Default Scope = Exact Target Item!)
    const rawIntent = opts.searchIntent || mapModeToIntent(opts.searchMode, hasCurrentSelected);
    const searchIntent = (rawIntent === 'improve_current' && !hasCurrentSelected) ? 'find_target' : rawIntent;
    const searchScope = opts.searchScope
      || (opts.hardConstraints?.requireBaseType === false && opts.searchScopeExplicit ? 'compatible_alternatives' : 'exact_target');
    const searchPurpose = opts.searchPurpose === 'craft' || searchIntent === 'find_craft_base' ? 'craft' : (opts.searchPurpose || 'equip');
    const searchMode = mapIntentToMode(searchIntent, hasCurrentSelected);

    return {
      sessionId: opts.sessionId || `upg-${Date.now().toString(36)}`,
      currentGear, // slotKey -> normalized item
      currentSource: opts.currentSource || (Object.keys(currentGear).length ? 'manual_paste' : 'none'), // 'none' | 'manual_paste' | 'saved_snapshot'
      targetBuildName: opts.targetBuildName || '',
      targetEquipmentSetId: opts.targetEquipmentSetId || '',
      targetWeaponSetId: Number(opts.targetWeaponSetId || 1),
      activePassiveSpecId: opts.activePassiveSpecId || '',
      selectedSlot,
      searchScope, // 'exact_target' | 'compatible_alternatives' | 'custom_type'
      searchIntent, // 'find_target' | 'match_target_mods' | 'improve_current' | 'find_craft_base' | 'custom'
      searchMode, // derived compatibility alias: 'direct' | 'target' | 'budget' | 'custom'
      searchPurpose, // 'equip' | 'craft'
      serverSort: opts.serverSort || 'auto', // 'auto' | 'pdps_desc' | 'dps_desc' | 'price_asc' | 'price_desc' | 'ar_desc' | 'indexed_desc'
      customTypeFilter: opts.customTypeFilter || '',
      upgradeGoal: opts.upgradeGoal || '',
      budget: {
        amount: opts.budget?.amount !== undefined ? opts.budget.amount : null,
        currency: opts.budget?.currency || 'exalted',
        conversionRates: opts.budget?.conversionRates || null,
        rateUpdatedAt: opts.budget?.rateUpdatedAt || null,
        source: opts.budget?.source || (Number(opts.budget?.amount) > 0 ? 'user' : 'neutral_default')
      },
      league: opts.league || 'Conquerors of Wraeclast',
      hardConstraints: {
        corrupted: opts.hardConstraints?.corrupted || 'any', // 'any' | 'false' | 'true'
        minItemLevel: opts.hardConstraints?.minItemLevel ?? null,
        maxReqLevel: opts.hardConstraints?.maxReqLevel ?? null,
        requireBaseType: searchScope === 'exact_target',
        protectedStats: Array.isArray(opts.hardConstraints?.protectedStats) ? opts.hardConstraints.protectedStats : []
      },
      targetModifierSelections: Array.isArray(opts.targetModifierSelections) ? opts.targetModifierSelections : [],
      groupedTargetSelections: Array.isArray(opts.groupedTargetSelections) ? opts.groupedTargetSelections : [],
      workspaceScreen: opts.workspaceScreen || 'overview', // 'overview' | 'search' | 'results'
      priorities: Array.isArray(opts.priorities) ? opts.priorities : [],
      results: Array.isArray(opts.results) ? opts.results : [],
      selectedCandidateId: opts.selectedCandidateId || '',
      savedCandidates: Array.isArray(opts.savedCandidates) ? opts.savedCandidates : [],
      searchTimestamp: opts.searchTimestamp || null
    };
  }

  function createCurrentGearSnapshot(name, currentGear = {}, characterContext = {}) {
    const cleanGear = {};
    for (const slot of ALL_SLOTS) {
      if (currentGear[slot.key]) cleanGear[slot.key] = currentGear[slot.key];
    }
    return {
      id: `snap-${Date.now().toString(36)}`,
      name: String(name || 'Current Gear Set').trim(),
      savedAt: new Date().toISOString(),
      slotCount: Object.keys(cleanGear).length,
      currentGear: cleanGear,
      characterContext: {
        level: characterContext.level || null,
        str: characterContext.str ?? null,
        dex: characterContext.dex ?? null,
        int: characterContext.int ?? null
      }
    };
  }

  return {
    PRIMARY_SLOTS,
    EXTRA_SLOTS,
    ALL_SLOTS,
    TWO_HAND_CLASSES,
    SUPPORTED_CURRENCIES,
    getCurrencyMeta,
    inferItemClass,
    classifyItemDataQuality,
    countCurrentGearProgress,
    inferSlotForItem,
    isTwoHandedWeapon,
    parseRawItemText,
    normalizeTradeListing,
    normalizeItem,
    formatRawTextFromItem,
    mapIntentToMode,
    mapModeToIntent,
    createUpgradeSession,
    createCurrentGearSnapshot
  };
});
