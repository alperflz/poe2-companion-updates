(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./upgrade-context'));
  } else {
    root.PoeUpgradeComparison = factory(root.PoeUpgradeContext);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (UC) {
  'use strict';

  /**
   * Canonical metric catalogue with polarity & unit transparency.
   * lowerIsBetter = true ensures requirements/costs never show as "upgrade" when higher.
   */
  const METRIC_DEFS = {
    physDps: { label: 'Physical DPS', unit: 'DPS', higherIsBetter: true, scope: 'item_weapon' },
    eleDps: { label: 'Elemental DPS', unit: 'DPS', higherIsBetter: true, scope: 'item_weapon' },
    totalDps: { label: 'Total Weapon DPS', unit: 'DPS', higherIsBetter: true, scope: 'item_weapon' },
    aps: { label: 'Attacks per Second (APS)', unit: '/s', higherIsBetter: true, scope: 'item_weapon' },
    critChance: { label: 'Critical Hit Chance (Local)', unit: '%', higherIsBetter: true, scope: 'item_weapon' },
    armour: { label: 'Armour', unit: '', higherIsBetter: true, scope: 'item_defence' },
    evasion: { label: 'Evasion Rating', unit: '', higherIsBetter: true, scope: 'item_defence' },
    energyShield: { label: 'Energy Shield', unit: '', higherIsBetter: true, scope: 'item_defence' },
    blockChance: { label: 'Block Chance', unit: '%', higherIsBetter: true, scope: 'item_defence' },
    spirit: { label: 'Spirit', unit: '', higherIsBetter: true, scope: 'character' },
    maxLife: { label: 'Maximum Life', unit: '', higherIsBetter: true, scope: 'character' },
    maxMana: { label: 'Maximum Mana', unit: '', higherIsBetter: true, scope: 'character' },
    fireRes: { label: 'Fire Resistance', unit: '%', higherIsBetter: true, scope: 'character' },
    coldRes: { label: 'Cold Resistance', unit: '%', higherIsBetter: true, scope: 'character' },
    lightningRes: { label: 'Lightning Resistance', unit: '%', higherIsBetter: true, scope: 'character' },
    chaosRes: { label: 'Chaos Resistance', unit: '%', higherIsBetter: true, scope: 'character' },
    allEleRes: { label: 'All Elemental Resistances', unit: '%', higherIsBetter: true, scope: 'character' },
    totalEleRes: { label: 'Total Elemental Resistance (Item)', unit: '%', higherIsBetter: true, scope: 'character' },
    str: { label: 'Strength', unit: '', higherIsBetter: true, scope: 'character' },
    dex: { label: 'Dexterity', unit: '', higherIsBetter: true, scope: 'character' },
    int: { label: 'Intelligence', unit: '', higherIsBetter: true, scope: 'character' },
    moveSpeed: { label: 'Movement Speed', unit: '%', higherIsBetter: true, scope: 'character' },
    attackSpeed: { label: 'Attack Speed (Mod)', unit: '%', higherIsBetter: true, scope: 'mod' },
    castSpeed: { label: 'Cast Speed', unit: '%', higherIsBetter: true, scope: 'character' },
    incSpellDmg: { label: 'Increased Spell Damage', unit: '%', higherIsBetter: true, scope: 'character' },
    incEleDmg: { label: 'Increased Elemental Damage', unit: '%', higherIsBetter: true, scope: 'character' },
    incPhysDmg: { label: 'Increased Physical Damage', unit: '%', higherIsBetter: true, scope: 'mod' },
    addedPhysDmg: { label: 'Added Physical Damage (Avg)', unit: '', higherIsBetter: true, scope: 'mod' },
    accuracy: { label: 'Accuracy Rating', unit: '', higherIsBetter: true, scope: 'mod' },
    lifeLeechPhys: { label: 'Physical Life Leech', unit: '%', higherIsBetter: true, scope: 'character' },
    manaLeechPhys: { label: 'Physical Mana Leech', unit: '%', higherIsBetter: true, scope: 'character' },
    lifeOnKill: { label: 'Life on Kill', unit: '%', higherIsBetter: true, scope: 'character' },
    manaOnKill: { label: 'Mana on Kill', unit: '%', higherIsBetter: true, scope: 'character' },
    attackSkillLevel: { label: 'Attack Skill Level (+Lv)', unit: '', higherIsBetter: true, scope: 'character' },
    meleeSkillLevel: { label: 'Melee Skill Level (+Lv)', unit: '', higherIsBetter: true, scope: 'character' },
    spellSkillLevel: { label: 'Spell Skill Level (+Lv)', unit: '', higherIsBetter: true, scope: 'character' },
    projectileSkillLevel: { label: 'Projectile Skill Level (+Lv)', unit: '', higherIsBetter: true, scope: 'character' },
    minionSkillLevel: { label: 'Minion Skill Level (+Lv)', unit: '', higherIsBetter: true, scope: 'character' },
    fireSkillLevel: { label: 'Fire Skill Level (+Lv)', unit: '', higherIsBetter: true, scope: 'character' },
    coldSkillLevel: { label: 'Cold Skill Level (+Lv)', unit: '', higherIsBetter: true, scope: 'character' },
    lightningSkillLevel: { label: 'Lightning Skill Level (+Lv)', unit: '', higherIsBetter: true, scope: 'character' },
    chaosSkillLevel: { label: 'Chaos Skill Level (+Lv)', unit: '', higherIsBetter: true, scope: 'character' },
    physSkillLevel: { label: 'Physical Skill Level (+Lv)', unit: '', higherIsBetter: true, scope: 'character' },
    skillLevel: { label: 'Skill Gem Level (+Lv)', unit: '', higherIsBetter: true, scope: 'character' },
    lifeRegen: { label: 'Life Regeneration', unit: '/s', higherIsBetter: true, scope: 'character' },
    manaRegen: { label: 'Mana Regeneration Rate', unit: '%', higherIsBetter: true, scope: 'character' },
    critChanceGlobal: { label: 'Increased Critical Strike Chance', unit: '%', higherIsBetter: true, scope: 'character' },
    critDamage: { label: 'Critical Damage Bonus', unit: '%', higherIsBetter: true, scope: 'character' },
    levelReq: { label: 'Level Requirement', unit: 'Lv', higherIsBetter: false, scope: 'requirement' },
    reqStr: { label: 'Strength Requirement', unit: 'Str', higherIsBetter: false, scope: 'requirement' },
    reqDex: { label: 'Dexterity Requirement', unit: 'Dex', higherIsBetter: false, scope: 'requirement' },
    reqInt: { label: 'Intelligence Requirement', unit: 'Int', higherIsBetter: false, scope: 'requirement' }
  };

  function numAvg(str) {
    const m = String(str || '').match(/(-?\d+(?:\.\d+)?)\s*(?:to|-)\s*(-?\d+(?:\.\d+)?)/i);
    if (m) return (Number(m[1]) + Number(m[2])) / 2;
    const n = String(str || '').match(/(-?\d+(?:\.\d+)?)/);
    return n ? Number(n[1]) : 0;
  }

  /**
   * Parse semantic value, operation, condition, and local/global scope of one modifier line.
   * Local weapon modifiers are strictly isolated from global character modifiers.
   */
  function parseSemanticModifier(line, sourceKind = 'explicit', itemCtx = {}) {
    const raw = String(line || '').trim();
    const isLocalTag = /\(local\)/i.test(raw);
    const cleaned = raw
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/(?<=\d)\s*\([+-]?\d+(?:\.\d+)?\s*-\s*[+-]?\d+(?:\.\d+)?\)(?=%|\s|$)/g, '')
      .replace(/\s*\((?:implicit|fractured|desecrated|crafted|enchant|augmented|rune|bonded|local|unscalable)\)\s*$/ig, '')
      .replace(/\s+/g, ' ')
      .trim();
    const lc = cleaned.toLowerCase();

    const conditional = /\b(?:while|when|if you|recently|against|during)\b/i.test(cleaned);
    const isMoreLess = /\b(?:more|less)\b/i.test(cleaned);
    const isReduced = /\breduced\b/i.test(cleaned);
    const isWeapon = Boolean(itemCtx.isWeapon);
    const isGlobalTag = /\bglobal\b|\bto attacks\b/i.test(cleaned);

    // Hybrid or multi-value lines produce multiple compatible semantic contributions
    const contributions = [];
    const addContrib = (key, value, semanticType = 'flat', forceScope = null) => {
      if (!Number.isFinite(value) || value === 0) return;
      const canBeLocalWeapon = key === 'incPhysDmg' || key === 'addedPhysDmg' || key === 'accuracy' || key === 'attackSpeed' || key === 'critChanceGlobal';
      let modScope = forceScope || 'global';
      if (!forceScope && canBeLocalWeapon) {
        if (isGlobalTag) modScope = 'global';
        else if (isLocalTag || isWeapon) modScope = 'local';
        else modScope = 'global';
      }
      const operation = isMoreLess ? (/\bless\b/i.test(cleaned) ? 'less' : 'more') : semanticType;
      const semanticGroupId = `${key}|${operation}|${modScope}|${conditional ? 'cond' : 'uncond'}`;
      contributions.push({
        key,
        value: Number(value.toPrecision(10)),
        semanticType: operation === 'local' ? semanticType : operation,
        operation,
        modScope,
        conditional,
        semanticGroupId
      });
    };

    // Conditional & More/Less modifiers are NEVER summed blindly into unconditional additive base totals
    if (!conditional && !isMoreLess) {
      let m;
      if ((m = lc.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+maximum life$/))) addContrib('maxLife', Number(m[1]));
      else if ((m = lc.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+maximum mana$/))) addContrib('maxMana', Number(m[1]));
      else if ((m = lc.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+spirit$/))) addContrib('spirit', Number(m[1]));
      else if ((m = lc.match(/^\+?(-?\d+(?:\.\d+)?)%\s+to\s+fire resistance$/))) addContrib('fireRes', Number(m[1]), 'pct');
      else if ((m = lc.match(/^\+?(-?\d+(?:\.\d+)?)%\s+to\s+cold resistance$/))) addContrib('coldRes', Number(m[1]), 'pct');
      else if ((m = lc.match(/^\+?(-?\d+(?:\.\d+)?)%\s+to\s+lightning resistance$/))) addContrib('lightningRes', Number(m[1]), 'pct');
      else if ((m = lc.match(/^\+?(-?\d+(?:\.\d+)?)%\s+to\s+chaos resistance$/))) addContrib('chaosRes', Number(m[1]), 'pct');
      else if ((m = lc.match(/^\+?(-?\d+(?:\.\d+)?)%\s+to\s+all elemental resistances$/))) {
        const v = Number(m[1]);
        addContrib('allEleRes', v, 'pct');
        addContrib('fireRes', v, 'pct');
        addContrib('coldRes', v, 'pct');
        addContrib('lightningRes', v, 'pct');
      } else if ((m = lc.match(/^\+?(-?\d+(?:\.\d+)?)%\s+to\s+(fire|cold|lightning|chaos)\s+and\s+(fire|cold|lightning|chaos)\s+resistances?$/))) {
        const v = Number(m[1]);
        const map = { fire: 'fireRes', cold: 'coldRes', lightning: 'lightningRes', chaos: 'chaosRes' };
        addContrib(map[m[2]], v, 'pct');
        addContrib(map[m[3]], v, 'pct');
      } else if ((m = lc.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+(strength|dexterity|intelligence)$/))) {
        const map = { strength: 'str', dexterity: 'dex', intelligence: 'int' };
        addContrib(map[m[2]], Number(m[1]));
      } else if ((m = lc.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+(strength|dexterity|intelligence)\s+and\s+(strength|dexterity|intelligence)$/))) {
        const map = { strength: 'str', dexterity: 'dex', intelligence: 'int' };
        addContrib(map[m[2]], Number(m[1]));
        addContrib(map[m[3]], Number(m[1]));
      } else if ((m = lc.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+all attributes$/))) {
        const v = Number(m[1]);
        addContrib('str', v);
        addContrib('dex', v);
        addContrib('int', v);
      } else if ((m = lc.match(/^(\d+(?:\.\d+)?)%\s+(increased|reduced)\s+movement speed$/))) {
        addContrib('moveSpeed', m[2] === 'reduced' ? -Number(m[1]) : Number(m[1]), 'increased', 'global');
      } else if ((m = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+attack speed$/))) {
        addContrib('attackSpeed', Number(m[1]), 'increased');
      } else if ((m = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+cast speed$/))) {
        addContrib('castSpeed', Number(m[1]), 'increased', 'global');
      } else if ((m = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+spell damage$/))) {
        addContrib('incSpellDmg', Number(m[1]), 'increased', 'global');
      } else if ((m = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+elemental damage$/))) {
        addContrib('incEleDmg', Number(m[1]), 'increased', 'global');
      } else if ((m = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+physical damage$/))) {
        addContrib('incPhysDmg', Number(m[1]), 'increased');
      } else if ((m = lc.match(/^adds\s+(\d+(?:\.\d+)?)\s+to\s+(\d+(?:\.\d+)?)\s+physical damage(?:\s+to\s+attacks)?$/))) {
        addContrib('addedPhysDmg', (Number(m[1]) + Number(m[2])) / 2, 'flat');
      } else if ((m = lc.match(/^\+?(\d+(?:\.\d+)?)\s+to\s+accuracy rating$/))) {
        addContrib('accuracy', Number(m[1]), 'flat');
      } else if ((m = lc.match(/^leech(?:es)?\s+(\d+(?:\.\d+)?)%\s+of\s+physical(?:\s+attack)?\s+damage\s+as\s+life$/))) {
        addContrib('lifeLeechPhys', Number(m[1]), 'pct', 'global');
      } else if ((m = lc.match(/^leech(?:es)?\s+(\d+(?:\.\d+)?)%\s+of\s+physical(?:\s+attack)?\s+damage\s+as\s+mana$/))) {
        addContrib('manaLeechPhys', Number(m[1]), 'pct', 'global');
      } else if ((m = lc.match(/^recover\s+(\d+(?:\.\d+)?)%\s+of\s+maximum\s+life\s+on\s+kill$/))) {
        addContrib('lifeOnKill', Number(m[1]), 'pct', 'global');
      } else if ((m = lc.match(/^recover\s+(\d+(?:\.\d+)?)%\s+of\s+maximum\s+mana\s+on\s+kill$/))) {
        addContrib('manaOnKill', Number(m[1]), 'pct', 'global');
      } else if ((m = lc.match(/^\+?(\d+)\s+to\s+level of all\s+(.+?)\s+skills?$/))) {
        const sub = m[2].trim();
        const val = Number(m[1]);
        if (sub === 'attack') addContrib('attackSkillLevel', val, 'flat', 'global');
        else if (sub === 'melee') addContrib('meleeSkillLevel', val, 'flat', 'global');
        else if (sub === 'spell') addContrib('spellSkillLevel', val, 'flat', 'global');
        else if (sub === 'projectile') addContrib('projectileSkillLevel', val, 'flat', 'global');
        else if (sub === 'minion') addContrib('minionSkillLevel', val, 'flat', 'global');
        else if (/^fire\b/.test(sub)) addContrib('fireSkillLevel', val, 'flat', 'global');
        else if (/^cold\b/.test(sub)) addContrib('coldSkillLevel', val, 'flat', 'global');
        else if (/^lightning\b/.test(sub)) addContrib('lightningSkillLevel', val, 'flat', 'global');
        else if (/^chaos\b/.test(sub)) addContrib('chaosSkillLevel', val, 'flat', 'global');
        else if (/^physical\b/.test(sub)) addContrib('physSkillLevel', val, 'flat', 'global');
        else addContrib('skillLevel', val, 'flat', 'global');
      } else if ((m = lc.match(/^regenerate\s+(\d+(?:\.\d+)?)\s+life\s+per\s+second$/))) {
        addContrib('lifeRegen', Number(m[1]), 'flat', 'global');
      } else if ((m = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+mana regeneration rate$/))) {
        addContrib('manaRegen', Number(m[1]), 'increased', 'global');
      } else if ((m = lc.match(/^(\d+(?:\.\d+)?)%\s+increased\s+critical(?: hit| strike)?\s+chance$/))) {
        addContrib('critChanceGlobal', Number(m[1]), 'increased');
      } else if ((m = lc.match(/^\+?(\d+(?:\.\d+)?)%\s+to\s+critical damage bonus$/))) {
        addContrib('critDamage', Number(m[1]), 'pct', 'global');
      }
      // Hybrid example: +X to maximum Life and +Y to Armour
      if ((m = lc.match(/\+?(\d+(?:\.\d+)?)\s+to\s+maximum life\b.*\b(increased|to)\s+/)) && !contributions.length) {
        addContrib('maxLife', Number(m[1]));
      }
    }

    // Build normalized comparison key for semantic modifier alignment
    const normTemplate = cleaned
      .replace(/^\+/g, '')
      .replace(/\b\d+(?:\.\d+)?\b/g, '#')
      .replace(/\s+/g, ' ')
      .toLowerCase();

    return {
      raw: cleaned,
      sourceKind,
      sourceVerified: Boolean(sourceKind && sourceKind !== 'unknown' && !itemCtx.sourceUnverified),
      normTemplate,
      conditional,
      isMoreLess,
      isReduced,
      isLocalExplicit: isLocalTag || (isWeapon && contributions.some(c => c.modScope === 'local')),
      isSupported: contributions.length > 0,
      contributions,
      firstNumber: numAvg(cleaned)
    };
  }

  /**
   * Extract normalized numeric metrics, semantic stat groups & parsed modifiers for one item.
   * Prevents duplicate raw entries & separates Local Weapon modifiers from Global Character modifiers!
   */
  function extractItemProfile(item) {
    if (!item) return null;
    const metrics = {};
    const parsedMods = [];
    const semanticGroups = {};
    const clsStr = String(item.itemClass || UC.inferItemClass(item.baseType, item.slot) || '').toLowerCase();
    const isWeapon = /sword|axe|mace|bow|crossbow|quarterst|staff|staves|dagger|spear|flail|wand/.test(clsStr);
    const itemCtx = {
      isWeapon,
      sourceUnverified: Boolean(item.sourceUnverified || item.listingMeta)
    };

    const mObj = item.modifiers || {};
    const hasGroupedMods = ['implicit', 'explicit', 'fractured', 'desecrated', 'crafted', 'enchant', 'rune', 'bonded']
      .some(k => Array.isArray(mObj[k]) && mObj[k].length > 0);
    const modGroups = hasGroupedMods
      ? [
          ['implicit', mObj.implicit || []],
          ['fractured', mObj.fractured || []],
          ['desecrated', mObj.desecrated || []],
          ['explicit', mObj.explicit || []],
          ['crafted', mObj.crafted || []],
          ['enchant', mObj.enchant || []],
          ['rune', mObj.rune || []],
          ['bonded', mObj.bonded || []]
        ]
      : [['explicit', Array.isArray(item.mods) ? item.mods : []]];

    const addMetric = (key, val) => {
      if (!Number.isFinite(val)) return;
      metrics[key] = Number(((metrics[key] || 0) + val).toPrecision(10));
    };
    const addSemanticGroup = (contrib, pm) => {
      const gid = contrib.semanticGroupId;
      if (!gid) return;
      if (!semanticGroups[gid]) {
        const def = METRIC_DEFS[contrib.key] || { label: contrib.key, unit: '', higherIsBetter: true };
        semanticGroups[gid] = {
          semanticGroupId: gid,
          key: contrib.key,
          label: def.label,
          unit: def.unit,
          higherIsBetter: def.higherIsBetter !== false,
          operation: contrib.operation,
          modScope: contrib.modScope,
          totalValue: 0,
          contributors: []
        };
      }
      semanticGroups[gid].totalValue = Number((semanticGroups[gid].totalValue + contrib.value).toPrecision(10));
      semanticGroups[gid].contributors.push({
        raw: pm.raw,
        sourceKind: pm.sourceKind,
        value: contrib.value,
        normTemplate: pm.normTemplate
      });
    };

    // Header / core displayed properties (already include local modifiers on the item!)
    if (item.offence?.physDps > 0) metrics.physDps = Number(item.offence.physDps);
    if (item.offence?.eleDps > 0) metrics.eleDps = Number(item.offence.eleDps);
    if (item.offence?.totalDps > 0) metrics.totalDps = Number(item.offence.totalDps);
    if (item.offence?.attacksPerSecond > 0) metrics.aps = Number(item.offence.attacksPerSecond);
    if (item.offence?.critChance > 0) metrics.critChance = Number(item.offence.critChance);

    if (item.defences?.armour > 0) metrics.armour = Number(item.defences.armour);
    if (item.defences?.evasion > 0) metrics.evasion = Number(item.defences.evasion);
    if (item.defences?.energyShield > 0) metrics.energyShield = Number(item.defences.energyShield);
    if (item.defences?.blockChance > 0) metrics.blockChance = Number(item.defences.blockChance);
    if (item.defences?.spirit > 0) addMetric('spirit', Number(item.defences.spirit));

    if (item.levelReq > 0) metrics.levelReq = Number(item.levelReq);
    if (item.requirements?.str > 0) metrics.reqStr = Number(item.requirements.str);
    if (item.requirements?.dex > 0) metrics.reqDex = Number(item.requirements.dex);
    if (item.requirements?.int > 0) metrics.reqInt = Number(item.requirements.int);

    const hasDisplayedWeaponDps = Boolean(item.offence?.totalDps > 0 || item.offence?.physDps > 0);
    const conditionalMods = [];
    const unsupportedMods = [];
    const seenSourceRaw = new Set();

    for (const [kind, lines] of modGroups) {
      for (const line of lines) {
        const cleanedLine = String(line || '').trim();
        if (!cleanedLine) continue;
        // Prevent duplicate lines mirrored under the exact same source classification
        const exactKey = `${kind}::${cleanedLine.toLowerCase()}`;
        if (seenSourceRaw.has(exactKey)) continue;
        seenSourceRaw.add(exactKey);

        const pm = parseSemanticModifier(cleanedLine, kind, itemCtx);
        parsedMods.push(pm);
        if (pm.conditional || pm.isMoreLess) {
          conditionalMods.push(pm);
          continue;
        }
        if (!pm.contributions.length) {
          unsupportedMods.push(pm);
          continue;
        }
        for (const c of pm.contributions) {
          addSemanticGroup(c, pm);
          // Do NOT double-count local weapon attackSpeed / crit modifiers when item already reports displayed weapon APS/Crit
          if (hasDisplayedWeaponDps && (c.key === 'attackSpeed' || c.key === 'critChanceGlobal') && c.modScope === 'local') {
            continue;
          }
          addMetric(c.key, c.value);
        }
      }
    }

    // Also include known socketed augment effects (if not already reflected in rune modifiers)
    for (const aug of (item.socketedAugments || [])) {
      for (const eff of (aug.effects || [])) {
        if (!parsedMods.some(m => m.raw.toLowerCase() === String(eff).toLowerCase())) {
          const pm = parseSemanticModifier(eff, 'rune', itemCtx);
          parsedMods.push(pm);
          if (!pm.conditional && !pm.isMoreLess) {
            for (const c of pm.contributions) {
              addSemanticGroup(c, pm);
              addMetric(c.key, c.value);
            }
          } else {
            conditionalMods.push(pm);
          }
        }
      }
    }

    // Derived total elemental resistance ONLY as a convenience sum of explicit fire+cold+lightning
    const sumEleRes = (metrics.fireRes || 0) + (metrics.coldRes || 0) + (metrics.lightningRes || 0);
    if (sumEleRes !== 0) metrics.totalEleRes = Number(sumEleRes.toPrecision(10));

    return {
      item,
      isWeapon,
      metrics,
      semanticGroups,
      parsedMods,
      conditionalMods,
      unsupportedMods
    };
  }

  /**
   * Compare aggregated compatible semantic stat totals across Current, Candidate, and Target.
   * Local/global, More/Increased, and Conditional modifiers NEVER mix!
   */
  function compareSemanticGroups(curProf, candProf, tarProf) {
    const curGroups = curProf?.semanticGroups || {};
    const candGroups = candProf?.semanticGroups || {};
    const tarGroups = tarProf?.semanticGroups || {};
    const allGroupIds = new Set([
      ...Object.keys(curGroups),
      ...Object.keys(candGroups),
      ...Object.keys(tarGroups)
    ]);

    const rows = [];
    for (const gid of allGroupIds) {
      const sample = tarGroups[gid] || candGroups[gid] || curGroups[gid];
      const curVal = Number.isFinite(curGroups[gid]?.totalValue) ? curGroups[gid].totalValue : null;
      const candVal = Number.isFinite(candGroups[gid]?.totalValue) ? candGroups[gid].totalValue : null;
      const tarVal = Number.isFinite(tarGroups[gid]?.totalValue) ? tarGroups[gid].totalValue : null;

      let deltaVsCur = null;
      let relPctVsCur = null;
      if (curVal !== null && candVal !== null) {
        deltaVsCur = Number((candVal - curVal).toPrecision(10));
        if (curVal !== 0) relPctVsCur = Number(((deltaVsCur / Math.abs(curVal)) * 100).toFixed(1));
      }

      let deltaVsTar = null;
      let relPctVsTar = null;
      if (tarVal !== null && candVal !== null) {
        deltaVsTar = Number((candVal - tarVal).toPrecision(10));
        if (tarVal !== 0) relPctVsTar = Number(((deltaVsTar / Math.abs(tarVal)) * 100).toFixed(1));
      }

      let state = 'neutral';
      if (tarVal !== null) {
        if (candVal === null) state = 'missing';
        else if (deltaVsTar === 0) state = 'exact_match';
        else if (sample.higherIsBetter ? candVal > tarVal : candVal < tarVal) state = 'exceeds_target';
        else state = 'below_target';
      } else if (curVal !== null && candVal !== null) {
        state = deltaVsCur > 0 ? 'better' : (deltaVsCur < 0 ? 'worse' : 'equal');
      } else if (candVal !== null) {
        state = 'additional';
      }

      rows.push({
        semanticGroupId: gid,
        key: sample.key,
        label: sample.label,
        unit: sample.unit,
        higherIsBetter: sample.higherIsBetter,
        operation: sample.operation,
        modScope: sample.modScope,
        currentValue: curVal,
        candidateValue: candVal,
        targetValue: tarVal,
        deltaVsCurrent: deltaVsCur,
        relPctVsCurrent: relPctVsCur,
        deltaVsTarget: deltaVsTar,
        relPctVsTarget: relPctVsTar,
        state,
        currentContributors: curGroups[gid]?.contributors || [],
        candidateContributors: candGroups[gid]?.contributors || [],
        targetContributors: tarGroups[gid]?.contributors || []
      });
    }

    const tarRows = rows.filter(r => r.targetValue !== null);
    const exceedsCount = tarRows.filter(r => r.state === 'exceeds_target').length;
    const exactCount = tarRows.filter(r => r.state === 'exact_match').length;
    const belowCount = tarRows.filter(r => r.state === 'below_target').length;
    const missingCount = tarRows.filter(r => r.state === 'missing').length;
    const unverifiableCount = (tarProf?.conditionalMods?.length || 0) + (tarProf?.unsupportedMods?.length || 0);
    const satisfiedCount = exceedsCount + exactCount;
    const evaluatedCount = tarRows.length;

    const sp = [];
    if (satisfiedCount > 0) sp.push(`${satisfiedCount}/${evaluatedCount} effective stat targets`);
    if (belowCount > 0) sp.push(`${belowCount} below target`);
    if (missingCount > 0) sp.push(`${missingCount} missing`);
    if (unverifiableCount > 0) sp.push(`${unverifiableCount} isolated/unverified`);

    return {
      rows,
      effectiveCoverage: {
        available: evaluatedCount > 0,
        mode: 'effective_semantic',
        satisfiedCount,
        exceedsCount,
        exactCount,
        belowCount,
        missingCount,
        unverifiableCount,
        evaluatedCount,
        ratio: evaluatedCount > 0 ? Number((satisfiedCount / evaluatedCount).toFixed(2)) : null,
        summaryText: sp.join(' · ') || 'No effective stat comparison'
      }
    };
  }

  /**
   * Compute safe directional comparison for one metric between a baseline (current/target) and candidate.
   * Never fabricates % gains when baseline is 0 or unknown!
   */
  function compareSingleMetric(key, curVal, candVal, tarVal) {
    const def = METRIC_DEFS[key] || { label: key, unit: '', higherIsBetter: true, scope: 'item' };
    const hasCur = Number.isFinite(curVal);
    const hasCand = Number.isFinite(candVal);
    const hasTar = Number.isFinite(tarVal);

    let delta = null;
    let relPct = null;
    let direction = 'unknown';

    if (hasCur && hasCand) {
      delta = Number((candVal - curVal).toPrecision(10));
      if (curVal !== 0) {
        relPct = Number(((delta / Math.abs(curVal)) * 100).toFixed(1));
      }
      if (delta === 0) direction = 'equal';
      else if (def.higherIsBetter) direction = delta > 0 ? 'better' : 'worse';
      else direction = delta < 0 ? 'better' : 'worse'; // lowerIsBetter
    } else if (!hasCur && hasCand && candVal !== 0) {
      direction = 'gained';
      delta = candVal;
    } else if (hasCur && curVal !== 0 && !hasCand) {
      direction = 'lost';
      delta = -curVal;
    }

    let targetDelta = null;
    let meetsTarget = null;
    if (hasTar && hasCand) {
      targetDelta = Number((candVal - tarVal).toPrecision(10));
      meetsTarget = def.higherIsBetter ? candVal >= tarVal : candVal <= tarVal;
    } else if (hasTar && !hasCand) {
      meetsTarget = false;
    }

    return {
      key,
      label: def.label,
      unit: def.unit,
      higherIsBetter: def.higherIsBetter,
      scope: def.scope,
      currentValue: hasCur ? curVal : null,
      candidateValue: hasCand ? candVal : null,
      targetValue: hasTar ? tarVal : null,
      delta,
      relPct,
      direction,
      targetDelta,
      meetsTarget,
      confidence: (hasCur && hasCand) ? 'verified' : 'partial'
    };
  }

  /**
   * Align and compare modifier lists 1-to-1 between two items.
   * Ensures a single candidate modifier NEVER satisfies multiple separate target rows!
   */
  function alignModifiers(baseProfile, candidateProfile) {
    const matched = [];
    const missing = [];
    const additional = [];

    const baseMods = baseProfile?.parsedMods || [];
    const candMods = candidateProfile?.parsedMods || [];
    const usedCand = new Set();

    // Prioritize higher target requirement rolls first so greedy matching never under-allocates the stronger target row
    const orderedIndices = baseMods.map((_, i) => i).sort((ia, ib) => (baseMods[ib].firstNumber || 0) - (baseMods[ia].firstNumber || 0));
    const resultByIdx = new Array(baseMods.length);

    for (const idx of orderedIndices) {
      const bm = baseMods[idx];
      let bestIdx = -1;
      let matchKind = '';

      // 1. Exact text + exact source match
      bestIdx = candMods.findIndex((cm, i) => !usedCand.has(i) && cm.raw.toLowerCase() === bm.raw.toLowerCase() && cm.sourceKind === bm.sourceKind && cm.sourceVerified);
      if (bestIdx >= 0) {
        matchKind = 'exact';
      } else {
        // 2. Exact text match
        bestIdx = candMods.findIndex((cm, i) => !usedCand.has(i) && cm.raw.toLowerCase() === bm.raw.toLowerCase());
        if (bestIdx >= 0) {
          matchKind = 'exact';
        } else {
          // 3. Semantic template + scope compatible match (pick highest value candidate match available!)
          const candidates = [];
          candMods.forEach((cm, i) => {
            if (usedCand.has(i)) return;
            if (cm.normTemplate !== bm.normTemplate) return;
            if (Boolean(cm.conditional) !== Boolean(bm.conditional)) return;
            if (Boolean(cm.isMoreLess) !== Boolean(bm.isMoreLess)) return;
            const bScope = bm.contributions?.[0]?.modScope;
            const cScope = cm.contributions?.[0]?.modScope;
            if (bScope && cScope && bScope !== cScope) return;
            candidates.push({ cm, i });
          });
          if (candidates.length) {
            candidates.sort((a, b) => {
              const sameSrc = (b.cm.sourceVerified && b.cm.sourceKind === bm.sourceKind ? 1 : 0) - (a.cm.sourceVerified && a.cm.sourceKind === bm.sourceKind ? 1 : 0);
              if (sameSrc !== 0) return sameSrc;
              return (b.cm.firstNumber || 0) - (a.cm.firstNumber || 0);
            });
            bestIdx = candidates[0].i;
            matchKind = 'semantic';
          }
        }
      }

      if (bestIdx >= 0) {
        usedCand.add(bestIdx);
        const cm = candMods[bestIdx];
        const meetsMin = (bm.firstNumber > 0 && cm.firstNumber > 0) ? cm.firstNumber >= bm.firstNumber : true;
        let sourceMatchState = 'unverified';
        if (cm.sourceVerified && bm.sourceKind) {
          sourceMatchState = cm.sourceKind === bm.sourceKind ? 'matched' : 'mismatch';
        } else if (bm.sourceKind === 'explicit') {
          sourceMatchState = cm.sourceVerified ? 'matched' : 'unverified';
        }
        resultByIdx[idx] = {
          matched: true,
          entry: {
            base: bm,
            candidate: cm,
            matchKind,
            meetsThreshold: meetsMin,
            sourceMatchState,
            state: matchKind === 'exact' ? 'exact_match' : (meetsMin ? 'meets_threshold' : 'below_threshold')
          }
        };
      } else {
        resultByIdx[idx] = { matched: false, entry: { base: bm, sourceMatchState: 'missing', state: 'missing' } };
      }
    }

    for (const r of resultByIdx) {
      if (r.matched) matched.push(r.entry);
      else missing.push(r.entry);
    }

    candMods.forEach((cm, i) => {
      if (!usedCand.has(i)) additional.push({ candidate: cm, state: 'additional' });
    });

    return { matched, missing, additional };
  }

  /**
   * Full Three-Way Comparison: Current vs Candidate vs Target.
   * Properly distinguishes missing Current equipment and Craft-Base / mod-less Targets!
   */
  function compareThreeWay(currentItem, candidateItem, targetItem) {
    const curProf = extractItemProfile(currentItem);
    const candProf = extractItemProfile(candidateItem);
    const tarProf = extractItemProfile(targetItem);

    const hasCurrent = Boolean(curProf);
    const hasTarget = Boolean(tarProf);
    const currentDataQuality = currentItem ? UC.classifyItemDataQuality(currentItem) : { state: 'missing', label: 'No Current Item', hasDisplayedStats: false, hasModifiers: false };
    const targetDataQuality = targetItem ? UC.classifyItemDataQuality(targetItem) : { state: 'missing', label: 'No Target Item', hasDisplayedStats: false, hasModifiers: false };
    const targetHasMods = Boolean(tarProf && tarProf.parsedMods.length > 0);
    const targetIsCraftBase = targetDataQuality.state === 'craft_base';

    const allKeys = new Set([
      ...Object.keys(curProf?.metrics || {}),
      ...Object.keys(candProf?.metrics || {}),
      ...Object.keys(tarProf?.metrics || {})
    ]);

    const metrics = [];
    for (const key of allKeys) {
      metrics.push(compareSingleMetric(
        key,
        curProf ? (curProf.metrics[key] ?? null) : null,
        candProf ? (candProf.metrics[key] ?? null) : null,
        tarProf ? (tarProf.metrics[key] ?? null) : null
      ));
    }

    const curVsCand = hasCurrent && candProf ? alignModifiers(curProf, candProf) : null;
    const tarVsCand = targetHasMods && candProf ? alignModifiers(tarProf, candProf) : null;
    const curVsTar = hasCurrent && targetHasMods ? alignModifiers(curProf, tarProf) : null;
    const semanticComparison = compareSemanticGroups(curProf, candProf, tarProf);

    const gains = [];
    const losses = [];
    const unchanged = [];
    const unverified = [];

    if (hasCurrent && candProf) {
      for (const m of metrics) {
        if (m.direction === 'better' || m.direction === 'gained') gains.push(m);
        else if (m.direction === 'worse' || m.direction === 'lost') losses.push(m);
        else if (m.direction === 'equal') unchanged.push(m);
      }
    }

    for (const um of (candProf?.unsupportedMods || [])) {
      unverified.push({ raw: um.raw, reason: 'Automatic numeric comparison not supported; raw text preserved' });
    }
    for (const cm of (candProf?.conditionalMods || [])) {
      unverified.push({ raw: cm.raw, reason: cm.isMoreLess ? 'More/Less multiplier — cannot be compared without character simulation' : 'Conditional effect' });
    }

    const tarMatched = tarVsCand?.matched || [];
    const exactMatchedCount = tarMatched.filter(x => x.state === 'exact_match').length;
    const meetsThresholdCount = tarMatched.filter(x => x.state === 'meets_threshold').length;
    const belowThresholdCount = tarMatched.filter(x => x.state === 'below_threshold').length;
    const unverifiableTargetCount = targetHasMods
      ? tarProf.parsedMods.filter(m => m.conditional || m.isMoreLess || !m.isSupported).length
      : 0;
    const missingCount = tarVsCand ? tarVsCand.missing.filter(m => !(m.base.conditional || m.base.isMoreLess || !m.base.isSupported)).length : 0;
    const comparableTargetTotal = targetHasMods ? Math.max(0, tarProf.parsedMods.length - unverifiableTargetCount) : 0;
    const positiveMatchCount = exactMatchedCount + meetsThresholdCount;

    let coverageSummary = '';
    if (targetHasMods) {
      const sp = [];
      if (positiveMatchCount > 0) sp.push(`${positiveMatchCount} target effects matched`);
      if (belowThresholdCount > 0) sp.push(`${belowThresholdCount} below target`);
      if (missingCount > 0) sp.push(`${missingCount} missing`);
      if (unverifiableTargetCount > 0) sp.push(`${unverifiableTargetCount} unverified`);
      coverageSummary = sp.join(' · ') || `${tarProf.parsedMods.length} target mods`;
    }

    const targetCoverage = targetHasMods
      ? {
          available: comparableTargetTotal > 0,
          exactMatchedCount,
          meetsThresholdCount,
          belowThresholdCount,
          missingCount,
          unverifiableCount: unverifiableTargetCount,
          evaluatedCount: comparableTargetTotal,
          matchedCount: positiveMatchCount,
          totalTargetMods: tarProf.parsedMods.length,
          summaryText: coverageSummary,
          ratio: comparableTargetTotal > 0 ? Number((positiveMatchCount / comparableTargetTotal).toFixed(2)) : null,
          missingTargetMods: tarVsCand ? tarVsCand.missing.map(x => x.base.raw) : []
        }
      : {
          available: false,
          exactMatchedCount: 0,
          meetsThresholdCount: 0,
          belowThresholdCount: 0,
          missingCount: 0,
          unverifiableCount: 0,
          evaluatedCount: 0,
          reason: targetIsCraftBase
            ? 'Target item is a Craft Base only (no modifier lines defined); a synthetic match percentage was not calculated.'
            : 'Target build item has no modifiers to compare.',
          matchedCount: 0,
          totalTargetMods: 0,
          summaryText: targetIsCraftBase ? 'Craft Base target' : 'No target mods',
          ratio: null,
          missingTargetMods: []
        };

    const currentDeficitsVsTarget = [];
    if (hasCurrent && hasTarget) {
      for (const key of Object.keys(tarProf.metrics)) {
        const def = METRIC_DEFS[key];
        if (!def || def.scope === 'requirement') continue;
        const tv = tarProf.metrics[key];
        const cv = curProf.metrics[key] ?? 0;
        if (def.higherIsBetter && cv < tv) {
          currentDeficitsVsTarget.push({ key, label: def.label, currentValue: cv, targetValue: tv, deficit: Number((tv - cv).toPrecision(8)) });
        }
      }
    }

    return {
      hasCurrent,
      hasTarget,
      targetIsCraftBase,
      currentDataQuality,
      targetDataQuality,
      profiles: { current: curProf, candidate: candProf, target: tarProf },
      metrics,
      semanticComparison,
      effectiveCoverage: semanticComparison.effectiveCoverage,
      gains,
      losses,
      unchanged,
      unverified,
      curVsCand,
      tarVsCand,
      curVsTar,
      targetCoverage,
      currentDeficitsVsTarget
    };
  }

  return {
    METRIC_DEFS,
    parseSemanticModifier,
    extractItemProfile,
    compareSingleMetric,
    compareSemanticGroups,
    alignModifiers,
    compareThreeWay
  };
});
