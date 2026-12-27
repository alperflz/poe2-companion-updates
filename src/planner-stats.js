(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./upgrade-comparison'),
      require('./upgrade-context')
    );
  } else {
    root.PoePlannerStats = factory(
      root.PoeUpgradeComparison,
      root.PoeUpgradeContext
    );
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (CMP, UC) {
  'use strict';

  function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  function roundClean(v) {
    if (!Number.isFinite(v)) return 0;
    return Math.abs(v - Math.round(v)) < 0.05 ? Math.round(v) : Number(v.toFixed(1));
  }

  function cleanModLine(raw) {
    return String(raw || '')
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/(?<=\d)\s*\([+-]?\d+(?:\.\d+)?\s*-\s*[+-]?\d+(?:\.\d+)?\)(?=%|\s|$)/g, '')
      .replace(/\s*\((?:implicit|fractured|desecrated|crafted|enchant|augmented|rune|bonded|local|unscalable)\)\s*$/ig, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function classifyPassiveBucket(statKey, isPct, isIncreased) {
    const k = String(statKey || '').toLowerCase();
    if (/fire resistance/.test(k)) return { id: 'fireRes', label: 'Fire Resistance', cat: 'resistances', unit: '%' };
    if (/cold resistance/.test(k)) return { id: 'coldRes', label: 'Cold Resistance', cat: 'resistances', unit: '%' };
    if (/lightning resistance/.test(k)) return { id: 'lightningRes', label: 'Lightning Resistance', cat: 'resistances', unit: '%' };
    if (/chaos resistance/.test(k)) return { id: 'chaosRes', label: 'Chaos Resistance', cat: 'resistances', unit: '%' };
    if (/all elemental resistances/.test(k)) return { id: 'allEleRes', label: 'All Elemental Resistances', cat: 'resistances', unit: '%' };
    if (/strength.*dexterity.*intelligence|all attributes/.test(k)) return { id: 'allAttr', label: 'All Attributes', cat: 'attributes', unit: '' };
    if (/\bstrength\b/.test(k) && !isPct && !isIncreased) return { id: 'str', label: 'Strength', cat: 'attributes', unit: '' };
    if (/\bdexterity\b/.test(k) && !isPct && !isIncreased) return { id: 'dex', label: 'Dexterity', cat: 'attributes', unit: '' };
    if (/\bintelligence\b/.test(k) && !isPct && !isIncreased) return { id: 'int', label: 'Intelligence', cat: 'attributes', unit: '' };
    if (/maximum life/.test(k)) return isIncreased ? { id: 'incLife', label: 'Increased Maximum Life', cat: 'defence', unit: '%' } : { id: 'maxLife', label: 'Maximum Life', cat: 'defence', unit: '' };
    if (/maximum mana/.test(k)) return isIncreased ? { id: 'incMana', label: 'Increased Maximum Mana', cat: 'attributes', unit: '%' } : { id: 'maxMana', label: 'Maximum Mana', cat: 'attributes', unit: '' };
    if (/maximum energy shield|energy shield\b/.test(k)) return (isIncreased || isPct) ? { id: 'incEs', label: 'Increased Energy Shield', cat: 'defence', unit: '%' } : { id: 'energyShield', label: 'Energy Shield', cat: 'defence', unit: '' };
    if (/\barmour\b/.test(k)) return (isIncreased || isPct) ? { id: 'incArmour', label: 'Increased Armour', cat: 'defence', unit: '%' } : { id: 'armour', label: 'Armour', cat: 'defence', unit: '' };
    if (/\bevasion/.test(k)) return (isIncreased || isPct) ? { id: 'incEvasion', label: 'Increased Evasion Rating', cat: 'defence', unit: '%' } : { id: 'evasion', label: 'Evasion Rating', cat: 'defence', unit: '' };
    if (/\bspirit\b/.test(k) && !isIncreased) return { id: 'spirit', label: 'Spirit', cat: 'attributes', unit: '' };
    if (/movement speed/.test(k)) return { id: 'moveSpeed', label: 'Movement Speed', cat: 'resistances', unit: '%' };
    if (/attack speed/.test(k)) return { id: 'attackSpeed', label: 'Increased Attack Speed', cat: 'offense', unit: '%' };
    if (/cast speed/.test(k)) return { id: 'castSpeed', label: 'Increased Cast Speed', cat: 'offense', unit: '%' };
    if (/critical.*chance/.test(k)) return { id: 'critChanceGlobal', label: 'Increased Critical Hit Chance', cat: 'offense', unit: '%' };
    if (/critical.*damage|critical multiplier/.test(k)) return { id: 'critDamage', label: 'Critical Damage Bonus', cat: 'offense', unit: '%' };
    if (/block chance|chance to block/.test(k)) return { id: 'blockChance', label: 'Block Chance', cat: 'defence', unit: '%' };
    if (/physical damage/.test(k) && isIncreased) return { id: 'incPhysDmg', label: 'Increased Physical Damage (Global)', cat: 'offense', unit: '%' };
    if (/elemental damage/.test(k) && isIncreased) return { id: 'incEleDmg', label: 'Increased Elemental Damage', cat: 'offense', unit: '%' };
    if (/spell damage/.test(k) && isIncreased) return { id: 'incSpellDmg', label: 'Increased Spell Damage', cat: 'offense', unit: '%' };
    if (/attack damage|damage with attacks/.test(k) && isIncreased) return { id: 'incAttackDmg', label: 'Increased Attack Damage', cat: 'offense', unit: '%' };
    if (/accuracy/.test(k)) return { id: 'accuracy', label: 'Accuracy Rating', cat: 'offense', unit: (isIncreased || isPct) ? '%' : '' };
    return null;
  }

  function formatSigned(val, unit = '', isPercent = false) {
    const r = roundClean(val);
    if (!r) return '0' + unit;
    const prefix = r > 0 && !isPercent ? '+' : '';
    return `${prefix}${r}${unit}`;
  }

  /**
   * Computes a transparent full build stat overview strictly from:
   * - Active Equipment Set + Weapon Set (primaryMap + utility + jewels)
   * - Active Allocated Passive Tree summary (if loaded)
   * Handles both PoB2 XML items (displayed properties) and Mobalytics / JSON builds (modifier-only items).
   */
  function computeBuildFullStats({ model = null, passiveSummary = null, keystones = [], className = '', ascendancy = '' } = {}) {
    const CmpApi = CMP || (typeof globalThis !== 'undefined' ? globalThis.PoeUpgradeComparison : null);
    const UcApi = UC || (typeof globalThis !== 'undefined' ? globalThis.PoeUpgradeContext : null);
    const primaryMap = model?.primaryMap || {};
    const utility = Array.isArray(model?.utility) ? model.utility : [];
    const jewels = Array.isArray(model?.jewels) ? model.jewels : [];

    const buckets = new Map();
    const addBucket = (id, label, cat, unit, sourceKind, value, note = '') => {
      const v = num(value);
      if (!v) return;
      if (!buckets.has(id)) {
        buckets.set(id, { id, label, cat, unit, gear: 0, jewel: 0, passive: 0, total: 0, note });
      }
      const b = buckets.get(id);
      if (sourceKind === 'gear') b.gear = roundClean(b.gear + v);
      else if (sourceKind === 'jewel') b.jewel = roundClean(b.jewel + v);
      else b.passive = roundClean(b.passive + v);
      b.total = roundClean(b.gear + b.jewel + b.passive);
    };

    const weapons = [];
    const otherGearMods = [];
    const isWeaponItem = it => {
      if (!it) return false;
      const clsStr = String(it.itemClass || UcApi?.inferItemClass?.(it.baseType, it.slot) || '').toLowerCase();
      return /sword|axe|mace|bow|crossbow|quarterst|staff|staves|dagger|spear|flail|talisman|wand|sceptre|focus/.test(clsStr)
        || (['Weapon 1', 'Weapon 2'].includes(it.slot) && (num(it.dps) > 0 || num(it.physDps) > 0 || num(it.aps) > 0));
    };

    let equippedCount = 0;
    let totalSockets = 0;
    let occupiedSockets = 0;

    const globalKeys = {
      maxLife: ['Maximum Life', 'defence', ''],
      maxMana: ['Maximum Mana', 'attributes', ''],
      spirit: ['Spirit', 'attributes', ''],
      fireRes: ['Fire Resistance', 'resistances', '%'],
      coldRes: ['Cold Resistance', 'resistances', '%'],
      lightningRes: ['Lightning Resistance', 'resistances', '%'],
      chaosRes: ['Chaos Resistance', 'resistances', '%'],
      allEleRes: ['All Elemental Resistances', 'resistances', '%'],
      str: ['Strength', 'attributes', ''],
      dex: ['Dexterity', 'attributes', ''],
      int: ['Intelligence', 'attributes', ''],
      moveSpeed: ['Movement Speed', 'resistances', '%'],
      attackSpeed: ['Increased Attack Speed', 'offense', '%'],
      castSpeed: ['Increased Cast Speed', 'offense', '%'],
      incSpellDmg: ['Increased Spell Damage', 'offense', '%'],
      incEleDmg: ['Increased Elemental Damage', 'offense', '%'],
      incPhysDmg: ['Increased Physical Damage (Global)', 'offense', '%'],
      addedPhysDmg: ['Added Physical Damage (Avg)', 'offense', ''],
      critChanceGlobal: ['Increased Critical Hit Chance', 'offense', '%'],
      critDamage: ['Critical Damage Bonus', 'offense', '%'],
      accuracy: ['Accuracy Rating', 'offense', ''],
      lifeRegen: ['Life Regeneration', 'defence', '/s'],
      manaRegen: ['Mana Regeneration Rate', 'attributes', '%'],
      lifeLeechPhys: ['Physical Life Leech', 'defence', '%'],
      manaLeechPhys: ['Physical Mana Leech', 'attributes', '%'],
      lifeOnKill: ['Recover % Life on Kill', 'defence', '%'],
      manaOnKill: ['Recover % Mana on Kill', 'attributes', '%'],
      skillLevel: ['+Level to All Skills', 'offense', ''],
      attackSkillLevel: ['+Level to Attack Skills', 'offense', ''],
      meleeSkillLevel: ['+Level to Melee Skills', 'offense', ''],
      spellSkillLevel: ['+Level to Spell Skills', 'offense', ''],
      projectileSkillLevel: ['+Level to Projectile Skills', 'offense', ''],
      minionSkillLevel: ['+Level to Minion Skills', 'offense', ''],
      fireSkillLevel: ['+Level to Fire Spell Skills', 'offense', ''],
      coldSkillLevel: ['+Level to Cold Spell Skills', 'offense', ''],
      lightningSkillLevel: ['+Level to Lightning Spell Skills', 'offense', ''],
      chaosSkillLevel: ['+Level to Chaos Spell Skills', 'offense', ''],
      physSkillLevel: ['+Level to Physical Spell Skills', 'offense', '']
    };

    const processItem = (it, slotName, sourceKind) => {
      if (!it || typeof it !== 'object') return;
      if (sourceKind === 'gear') equippedCount++;

      // Count sockets/runes across all item schemas (socketInfo, socketedAugments, augments, runes)
      const sInfoTotal = num(it.socketInfo?.knownTotal || it.socketInfo?.total || it.sockets || it.socketCount);
      const sInfoOcc = num(
        it.socketInfo?.occupied ||
        (Array.isArray(it.socketedAugments) ? it.socketedAugments.length : 0) ||
        (Array.isArray(it.augments) ? it.augments.length : 0) ||
        (Array.isArray(it.runes) ? it.runes.length : 0)
      );
      occupiedSockets += sInfoOcc;
      totalSockets += Math.max(sInfoTotal, sInfoOcc);

      const hasDispArmour = num(it.armour || it.defences?.armour) > 0;
      const hasDispEvasion = num(it.evasion || it.defences?.evasion) > 0;
      const hasDispEs = num(it.energyShield || it.defences?.energyShield) > 0;
      const hasDispSpirit = num(it.spirit || it.defences?.spirit) > 0;
      const itemIsWep = sourceKind === 'gear' && isWeaponItem(it);

      const mObj = it.modifiers || {};
      const realLines = [
        ...(mObj.implicit || []),
        ...(mObj.fractured || []),
        ...(mObj.desecrated || []),
        ...(mObj.explicit || []),
        ...(mObj.crafted || []),
        ...(mObj.enchant || []),
        ...(mObj.rune || []),
        ...(mObj.bonded || []),
        ...(Array.isArray(it.mods) ? it.mods : [])
      ];
      const itemForCmp = (!realLines.length && Array.isArray(mObj.target) && mObj.target.length)
        ? { ...it, modifiers: { ...mObj, explicit: [...mObj.target] } }
        : it;
      const prof = CmpApi?.extractItemProfile ? CmpApi.extractItemProfile(itemForCmp) : null;
      const m = prof?.metrics || {};
      const sg = prof?.semanticGroups || {};

      // Weapon summary (supports BOTH precomputed weapon DPS AND weapon local mod highlights when DPS header unavailable)
      const weaponHighlights = [];
      if (sourceKind === 'gear' && (slotName === 'Weapon 1' || slotName === 'Weapon 2') && itemIsWep) {
        const physDps = num(m.physDps || it.physDps || it.offence?.physDps);
        const eleDps = num(m.eleDps || it.eleDps || it.offence?.eleDps);
        const totalDps = num(m.totalDps || it.dps || it.offence?.totalDps) || (physDps + eleDps);
        const aps = num(m.aps || it.aps || it.offence?.attacksPerSecond);
        const crit = num(m.critChance || it.crit || it.offence?.critChance);
        weapons.push({
          slot: slotName,
          name: it.name || it.baseType || slotName,
          baseType: it.baseType || '',
          physDps: roundClean(physDps),
          eleDps: roundClean(eleDps),
          totalDps: roundClean(totalDps),
          aps: aps ? Number(aps.toFixed(2)) : 0,
          critChance: crit ? Number(crit.toFixed(2)) : 0,
          highlights: weaponHighlights
        });
      }

      // Equipment displayed defences (PoB2 / clipboard parsed)
      if (sourceKind === 'gear') {
        addBucket('armour', 'Armour', 'defence', '', 'gear', m.armour || num(it.armour || it.defences?.armour));
        addBucket('evasion', 'Evasion Rating', 'defence', '', 'gear', m.evasion || num(it.evasion || it.defences?.evasion));
        addBucket('energyShield', 'Energy Shield', 'defence', '', 'gear', m.energyShield || num(it.energyShield || it.defences?.energyShield));
        addBucket('blockChance', 'Block Chance', 'defence', '%', 'gear', m.blockChance || num(it.block || it.defences?.blockChance));
        if (!sg.spirit && num(it.spirit || it.defences?.spirit) > 0) {
          addBucket('spirit', 'Spirit', 'attributes', '', 'gear', num(it.spirit || it.defences?.spirit));
        }
      }

      for (const g of Object.values(sg)) {
        if (g.modScope === 'local') continue;
        if (g.key === 'spirit' && hasDispSpirit && g.contributors?.some(c => c.sourceKind === 'implicit' || c.sourceKind === 'rune')) continue;
        const def = globalKeys[g.key];
        if (!def) continue;
        addBucket(g.key, def[0], def[1], def[2], sourceKind, g.totalValue);
      }

      // Gather all lines (fallback to modifiers.target when item only carries target mods!)
      const allLines = realLines.length ? realLines : [...(mObj.target || [])];
      const seenLine = new Set();

      // Track lines already matched by CmpApi so we NEVER double-count them
      const handledByCmp = new Set(
        (prof?.parsedMods || [])
          .filter(pm => pm.isSupported && !pm.conditional && !pm.isMoreLess)
          .map(pm => pm.raw.toLowerCase())
      );

      for (const rawL of allLines) {
        const clean = cleanModLine(rawL);
        if (!clean || seenLine.has(clean.toLowerCase())) continue;
        seenLine.add(clean.toLowerCase());
        const lc = clean.toLowerCase();

        // Collect weapon local modifier highlights cleanly when item has no precomputed DPS header
        if (itemIsWep && weapons.length) {
          if (/increased physical damage|adds \d+ to \d+ (?:physical|fire|cold|lightning|chaos) damage|increased attack speed|to critical|level of all .* skills/i.test(clean)) {
            weaponHighlights.push(clean);
          }
        }

        if (handledByCmp.has(lc)) continue;
        // Skip conditional/while/when modifiers from flat additive buckets, put in mechanics
        if (/\b(?:while|when|if you|recently|against|during)\b/i.test(clean)) {
          otherGearMods.push({ kind: slotName, text: clean });
          continue;
        }

        let match;
        let matchedExtra = false;

        // Flat Armour / Evasion / Energy Shield from mods when item doesn't already provide precomputed header totals
        if ((match = lc.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+armour$/))) {
          if (!hasDispArmour) addBucket('armour', 'Armour', 'defence', '', sourceKind, Number(match[1]));
          matchedExtra = true;
        } else if ((match = lc.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+evasion(?:\s+rating)?$/))) {
          if (!hasDispEvasion) addBucket('evasion', 'Evasion Rating', 'defence', '', sourceKind, Number(match[1]));
          matchedExtra = true;
        } else if ((match = lc.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+maximum energy shield$/))) {
          if (!hasDispEs) addBucket('energyShield', 'Energy Shield', 'defence', '', sourceKind, Number(match[1]));
          matchedExtra = true;
        } else if ((match = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+armour$/))) {
          addBucket('incArmour', 'Increased Armour (Gear)', 'defence', '%', sourceKind, Number(match[1]));
          matchedExtra = true;
        } else if ((match = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+evasion(?:\s+rating)?$/))) {
          addBucket('incEvasion', 'Increased Evasion Rating (Gear)', 'defence', '%', sourceKind, Number(match[1]));
          matchedExtra = true;
        } else if ((match = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+(?:maximum\s+)?energy shield$/))) {
          addBucket('incEs', 'Increased Energy Shield (Gear)', 'defence', '%', sourceKind, Number(match[1]));
          matchedExtra = true;
        } else if ((match = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+armour\s+and\s+evasion$/))) {
          const v = Number(match[1]);
          addBucket('incArmour', 'Increased Armour (Gear)', 'defence', '%', sourceKind, v);
          addBucket('incEvasion', 'Increased Evasion Rating (Gear)', 'defence', '%', sourceKind, v);
          matchedExtra = true;
        } else if ((match = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+evasion\s+and\s+energy shield$/))) {
          const v = Number(match[1]);
          addBucket('incEvasion', 'Increased Evasion Rating (Gear)', 'defence', '%', sourceKind, v);
          addBucket('incEs', 'Increased Energy Shield (Gear)', 'defence', '%', sourceKind, v);
          matchedExtra = true;
        } else if ((match = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+armour\s+and\s+energy shield$/))) {
          const v = Number(match[1]);
          addBucket('incArmour', 'Increased Armour (Gear)', 'defence', '%', sourceKind, v);
          addBucket('incEs', 'Increased Energy Shield (Gear)', 'defence', '%', sourceKind, v);
          matchedExtra = true;
        } else if ((match = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+armour,\s*evasion\s+and\s+energy shield$/))) {
          const v = Number(match[1]);
          addBucket('incArmour', 'Increased Armour (Gear)', 'defence', '%', sourceKind, v);
          addBucket('incEvasion', 'Increased Evasion Rating (Gear)', 'defence', '%', sourceKind, v);
          addBucket('incEs', 'Increased Energy Shield (Gear)', 'defence', '%', sourceKind, v);
          matchedExtra = true;
        } else if ((match = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+maximum\s+life$/))) {
          addBucket('incLife', 'Increased Maximum Life', 'defence', '%', sourceKind, Number(match[1]));
          matchedExtra = true;
        } else if ((match = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+maximum\s+mana$/))) {
          addBucket('incMana', 'Increased Maximum Mana', 'attributes', '%', sourceKind, Number(match[1]));
          matchedExtra = true;
        } else if ((match = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+spirit$/))) {
          addBucket('incSpirit', 'Increased Spirit', 'attributes', '%', sourceKind, Number(match[1]));
          matchedExtra = true;
        } else if ((match = lc.match(/^grants\s+(\d+(?:\.\d+)?)\s+spirit$/))) {
          if (!hasDispSpirit) addBucket('spirit', 'Spirit', 'attributes', '', sourceKind, Number(match[1]));
          matchedExtra = true;
        } else if ((match = lc.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+strength,\s*dexterity\s+and\s+intelligence$/))) {
          const v = Number(match[1]);
          addBucket('str', 'Strength', 'attributes', '', sourceKind, v);
          addBucket('dex', 'Dexterity', 'attributes', '', sourceKind, v);
          addBucket('int', 'Intelligence', 'attributes', '', sourceKind, v);
          matchedExtra = true;
        } else if ((match = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+rarity\s+of\s+items\s+found$/))) {
          addBucket('rarity', 'Item Rarity (IIR)', 'attributes', '%', sourceKind, Number(match[1]));
          matchedExtra = true;
        } else if ((match = lc.match(/^regenerate\s+(\d+(?:\.\d+)?)%\s+of\s+(?:maximum\s+)?life\s+per\s+second$/))) {
          addBucket('lifeRegenPct', 'Life Regeneration (% max/s)', 'defence', '%/s', sourceKind, Number(match[1]));
          matchedExtra = true;
        } else if ((match = lc.match(/^gain\s+(\d+(?:\.\d+)?)\s+life\s+per\s+enemy\s+killed$/))) {
          addBucket('lifeKillFlat', 'Life on Kill (Flat)', 'defence', '', sourceKind, Number(match[1]));
          matchedExtra = true;
        } else if ((match = lc.match(/^gain\s+(\d+(?:\.\d+)?)\s+mana\s+per\s+enemy\s+killed$/))) {
          addBucket('manaKillFlat', 'Mana on Kill (Flat)', 'attributes', '', sourceKind, Number(match[1]));
          matchedExtra = true;
        } else if ((match = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+(?:damage\s+with\s+attacks|attack\s+damage)$/))) {
          addBucket('incAttackDmg', 'Increased Attack Damage', 'offense', '%', sourceKind, Number(match[1]));
          matchedExtra = true;
        } else if ((match = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+(fire|cold|lightning|chaos)\s+damage$/))) {
          const elem = match[2];
          const label = `Increased ${elem[0].toUpperCase() + elem.slice(1)} Damage`;
          addBucket(`inc_${elem}_dmg`, label, 'offense', '%', sourceKind, Number(match[1]));
          matchedExtra = true;
        } else if ((match = lc.match(/^adds\s+(\d+(?:\.\d+)?)\s+to\s+(\d+(?:\.\d+)?)\s+(fire|cold|lightning|chaos)\s+damage(?:\s+to\s+attacks)?$/))) {
          if (!itemIsWep) {
            const elem = match[3];
            const avg = (Number(match[1]) + Number(match[2])) / 2;
            const label = `Added ${elem[0].toUpperCase() + elem.slice(1)} Damage to Attacks (Avg)`;
            addBucket(`added_${elem}_dmg`, label, 'offense', '', sourceKind, avg);
          }
          matchedExtra = true;
        } else if ((match = lc.match(/^\+?(\d+(?:\.\d+)?)%\s+to\s+critical\s+(?:hit|strike)\s+chance$/))) {
          if (!itemIsWep) {
            addBucket('baseCritChance', '+% Critical Hit Chance (Gear)', 'offense', '%', sourceKind, Number(match[1]));
          }
          matchedExtra = true;
        } else if ((match = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+critical\s+(?:damage\s+bonus|hit\s+damage)$/))) {
          addBucket('critDamage', 'Critical Damage Bonus', 'offense', '%', sourceKind, Number(match[1]));
          matchedExtra = true;
        } else if ((match = lc.match(/^\+?(\d+)\s+to\s+level of all\s+(fire|cold|lightning|chaos|physical)\s+(?:spell\s+)?skills?$/))) {
          const elem = match[2];
          const keyMap = {
            fire: ['fireSkillLevel', '+Level to Fire Spell Skills'],
            cold: ['coldSkillLevel', '+Level to Cold Spell Skills'],
            lightning: ['lightningSkillLevel', '+Level to Lightning Spell Skills'],
            chaos: ['chaosSkillLevel', '+Level to Chaos Spell Skills'],
            physical: ['physSkillLevel', '+Level to Physical Spell Skills']
          };
          const def = keyMap[elem];
          if (def) addBucket(def[0], def[1], 'offense', '', sourceKind, Number(match[1]));
          matchedExtra = true;
        } else if ((match = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+stun\s+threshold$/))) {
          addBucket('incStunThresh', 'Increased Stun Threshold', 'defence', '%', sourceKind, Number(match[1]));
          matchedExtra = true;
        } else if ((match = lc.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+stun\s+threshold$/))) {
          addBucket('flatStunThresh', 'Stun Threshold (Flat)', 'defence', '', sourceKind, Number(match[1]));
          matchedExtra = true;
        } else if ((match = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+(?:skill\s+)?cooldown\s+recovery\s+rate$/))) {
          addBucket('cdrRate', 'Cooldown Recovery Rate', 'attributes', '%', sourceKind, Number(match[1]));
          matchedExtra = true;
        }

        if (!matchedExtra && clean.length >= 4) {
          otherGearMods.push({ kind: slotName, text: clean });
        }
      }
    };

    for (const [slotKey, item] of Object.entries(primaryMap)) {
      processItem(item, slotKey, 'gear');
    }
    for (const j of jewels) {
      processItem(j, 'Jewel', 'jewel');
    }
    for (const u of utility) {
      if (String(u?.slot || '').toLowerCase().includes('charm')) {
        processItem(u, 'Charm', 'gear');
      }
    }

    // Aggregate passive tree summary if loaded
    const extraPassiveLines = [];
    if (passiveSummary) {
      for (const ft of (passiveSummary.flatTotals || [])) {
        const m = classifyPassiveBucket(ft.key, ft.isPct, false);
        if (m) {
          if (m.id === 'allAttr') {
            addBucket('str', 'Strength', 'attributes', '', 'passive', ft.value);
            addBucket('dex', 'Dexterity', 'attributes', '', 'passive', ft.value);
            addBucket('int', 'Intelligence', 'attributes', '', 'passive', ft.value);
          } else if (m.id === 'allEleRes') {
            addBucket('allEleRes', 'All Elemental Resistances', 'resistances', '%', 'passive', ft.value);
            addBucket('fireRes', 'Fire Resistance', 'resistances', '%', 'passive', ft.value);
            addBucket('coldRes', 'Cold Resistance', 'resistances', '%', 'passive', ft.value);
            addBucket('lightningRes', 'Lightning Resistance', 'resistances', '%', 'passive', ft.value);
          } else {
            addBucket(m.id, m.label, m.cat, m.unit, 'passive', ft.value);
          }
        } else {
          extraPassiveLines.push({ id: `pt_flat_${ft.key}`, label: ft.text, cat: 'offense', unit: '', gear: 0, jewel: 0, passive: ft.value, total: ft.value, rawDisplay: ft.text });
        }
      }
      for (const it of (passiveSummary.increasedTotals || [])) {
        const m = classifyPassiveBucket(it.key, true, true);
        if (m) addBucket(m.id, m.label, m.cat, m.unit, 'passive', it.value);
        else extraPassiveLines.push({ id: `pt_inc_${it.key}`, label: it.text, cat: 'offense', unit: '%', gear: 0, jewel: 0, passive: it.value, total: it.value, rawDisplay: it.text });
      }
    }

    const getVal = id => buckets.get(id)?.total || 0;
    const getB = id => buckets.get(id) || { gear: 0, jewel: 0, passive: 0, total: 0 };

    const skillLevels = [
      'skillLevel', 'meleeSkillLevel', 'attackSkillLevel', 'spellSkillLevel', 'projectileSkillLevel',
      'minionSkillLevel', 'fireSkillLevel', 'coldSkillLevel', 'lightningSkillLevel', 'chaosSkillLevel', 'physSkillLevel'
    ]
      .map(id => buckets.get(id))
      .filter(b => b && b.total > 0);

    const allRows = [
      ...[...buckets.values()].map(b => ({
        ...b,
        displayTotal: formatSigned(b.total, b.unit, false)
      })),
      ...extraPassiveLines.map(x => ({
        ...x,
        displayTotal: x.rawDisplay
      }))
    ];

    const catRank = { defence: 1, resistances: 2, attributes: 3, offense: 4, mechanics: 5 };
    allRows.sort((a, b) => (catRank[a.cat] || 9) - (catRank[b.cat] || 9) || Math.abs(b.total) - Math.abs(a.total));

    const mechanics = [
      ...(keystones || []).map(k => ({ kind: 'Keystone', text: k })),
      ...((passiveSummary?.moreModifiers || []).map(m => ({ kind: 'More', text: m }))),
      ...((passiveSummary?.conversions || []).map(c => ({ kind: 'Convert', text: `${c.line} (${c.nodeName})` }))),
      ...((passiveSummary?.gainAsExtra || []).map(g => ({ kind: 'Extra', text: `${g.line} (${g.nodeName})` }))),
      ...((passiveSummary?.mechanics || []).filter(m => !m.isKeystone).map(m => ({ kind: 'Passive', text: `${m.line} (${m.nodeName})` }))),
      ...otherGearMods
    ];

    return {
      meta: {
        className: className || '',
        ascendancy: ascendancy || '',
        equippedCount,
        jewelsCount: jewels.length,
        passiveNodesActive: passiveSummary?.effectiveNodeCount || 0,
        occupiedSockets,
        totalSockets,
        hasPassiveTree: Boolean(passiveSummary && passiveSummary.effectiveNodeCount > 0)
      },
      weapons,
      kpis: {
        lifeFlat: getB('maxLife'),
        lifeInc: getB('incLife'),
        manaFlat: getB('maxMana'),
        manaInc: getB('incMana'),
        spirit: getB('spirit'),
        armour: getB('armour'),
        incArmour: getB('incArmour'),
        evasion: getB('evasion'),
        incEvasion: getB('incEvasion'),
        energyShield: getB('energyShield'),
        incEs: getB('incEs'),
        blockChance: getB('blockChance'),
        fireRes: getB('fireRes'),
        coldRes: getB('coldRes'),
        lightningRes: getB('lightningRes'),
        chaosRes: getB('chaosRes'),
        str: getB('str'),
        dex: getB('dex'),
        int: getB('int'),
        moveSpeed: getB('moveSpeed'),
        attackSpeed: getB('attackSpeed'),
        castSpeed: getB('castSpeed'),
        critChanceGlobal: getB('critChanceGlobal'),
        critDamage: getB('critDamage'),
        rarity: getB('rarity'),
        lifeRegen: getB('lifeRegen'),
        lifeRegenPct: getB('lifeRegenPct')
      },
      skillLevels,
      mechanics,
      rows: allRows,
      getVal
    };
  }

  return {
    computeBuildFullStats,
    formatSigned,
    roundClean
  };
});
