(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./upgrade-context'), require('./upgrade-comparison'));
  } else {
    root.PoeUpgradeQueryBuilder = factory(root.PoeUpgradeContext, root.PoeUpgradeComparison);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (UC, CMP) {
  'use strict';

  /**
   * Authoritative mapping from Upgrade Finder metric keys -> Official PoE2 Trade Stat IDs & labels.
   * Only verified stat IDs are mapped here; unknown/unmapped stats are transparently flagged Not Supported!
   */
  const METRIC_TO_TRADE_STAT = {
    maxLife: { id: 'explicit.stat_3299347043', text: '# to maximum Life', kind: 'explicit' },
    maxMana: { id: 'explicit.stat_1050105434', text: '# to maximum Mana', kind: 'explicit' },
    spirit: { id: 'explicit.stat_3981240776', text: '# to Spirit', kind: 'explicit' },
    fireRes: { id: 'explicit.stat_3372524247', text: '#% to Fire Resistance', kind: 'explicit' },
    coldRes: { id: 'explicit.stat_4220027924', text: '#% to Cold Resistance', kind: 'explicit' },
    lightningRes: { id: 'explicit.stat_1671376347', text: '#% to Lightning Resistance', kind: 'explicit' },
    chaosRes: { id: 'explicit.stat_2923486259', text: '#% to Chaos Resistance', kind: 'explicit' },
    allEleRes: { id: 'explicit.stat_2901986750', text: '#% to all Elemental Resistances', kind: 'explicit' },
    str: { id: 'explicit.stat_4080418644', text: '# to Strength', kind: 'explicit' },
    dex: { id: 'explicit.stat_3261801346', text: '# to Dexterity', kind: 'explicit' },
    int: { id: 'explicit.stat_328541901', text: '# to Intelligence', kind: 'explicit' },
    moveSpeed: { id: 'explicit.stat_2250533757', text: '#% increased Movement Speed', kind: 'explicit' },
    castSpeed: { id: 'explicit.stat_2891184298', text: '#% increased Cast Speed', kind: 'explicit' },
    incSpellDmg: { id: 'explicit.stat_2974417149', text: '#% increased Spell Damage', kind: 'explicit' },
    incEleDmg: { id: 'explicit.stat_3141070085', text: '#% increased Elemental Damage', kind: 'explicit' },
    attackSkillLevel: { id: 'explicit.stat_3035140377', text: '# to Level of all Attack Skills', kind: 'explicit' },
    meleeSkillLevel: { id: 'explicit.stat_9187492', text: '# to Level of all Melee Skills', kind: 'explicit' },
    spellSkillLevel: { id: 'explicit.stat_124131830', text: '# to Level of all Spell Skills', kind: 'explicit' },
    projectileSkillLevel: { id: 'explicit.stat_1202301673', text: '# to Level of all Projectile Skills', kind: 'explicit' },
    minionSkillLevel: { id: 'explicit.stat_2162097452', text: '# to Level of all Minion Skills', kind: 'explicit' },
    critDamage: { id: 'explicit.stat_3556824919', text: '#% to Critical Damage Bonus', kind: 'explicit' },
    lifeRegen: { id: 'explicit.stat_3325883026', text: '# Life Regeneration per second', kind: 'explicit' },
    manaRegen: { id: 'explicit.stat_789117908', text: '#% increased Mana Regeneration Rate', kind: 'explicit' },
    incPhysDmg: { id: 'explicit.stat_1509134228', text: '#% increased Physical Damage', kind: 'explicit' },
    addedPhysDmg: { id: 'explicit.stat_1940865751', weaponId: 'explicit.stat_1940865751', globalId: 'explicit.stat_3032590688', text: 'Adds # to # Physical Damage', kind: 'explicit' },
    accuracy: { id: 'explicit.stat_803737631', weaponId: 'explicit.stat_691932474', text: '# to Accuracy Rating', kind: 'explicit' },
    attackSpeed: { id: 'explicit.stat_681332047', weaponId: 'explicit.stat_210067635', text: '#% increased Attack Speed', kind: 'explicit' },
    critChanceGlobal: { id: 'explicit.stat_587431675', text: '#% increased Critical Hit Chance', kind: 'explicit' },
    lifeLeechPhys: { id: 'explicit.stat_55876295', text: 'Leeches #% of Physical Damage as Life', kind: 'explicit' },
    manaLeechPhys: { id: 'explicit.stat_669069897', text: 'Leeches #% of Physical Damage as Mana', kind: 'explicit' },
    lifeOnKill: { id: 'explicit.stat_2023107756', text: 'Recover #% of maximum Life on Kill', kind: 'explicit' },
    manaOnKill: { id: 'explicit.stat_1030153674', text: 'Recover #% of maximum Mana on Kill', kind: 'explicit' }
  };

  function resolveMetricTradeStat(metricKey, role = 'weapon') {
    const entry = METRIC_TO_TRADE_STAT[metricKey];
    if (!entry) return null;
    const isWeapon = role === 'weapon' || role === 'caster_weapon';
    const statId = isWeapon ? (entry.weaponId || entry.id) : (entry.globalId || entry.id);
    return { ...entry, id: statId };
  }

  /**
   * Build direct selectable Target Modifier rows directly from Target Item modifiers.
   * Preserves user selection state without guessing missing values or auto-checking everything.
   */
  function buildTargetModifierSelections(targetItem, slotKey = 'Weapon 1', existingSelections = []) {
    if (!targetItem) return [];
    const role = resolveSlotRole(slotKey, targetItem, null);
    const clsStr = String(targetItem.itemClass || UC.inferItemClass(targetItem.baseType, slotKey) || '').toLowerCase();
    const isWeapon = /sword|axe|mace|bow|crossbow|quarterst|staff|staves|dagger|spear|flail|wand/.test(clsStr);
    const prevById = new Map();
    const prevByNorm = new Map();
    for (const prev of (Array.isArray(existingSelections) ? existingSelections : [])) {
      if (!prev) continue;
      if (prev.id) prevById.set(prev.id, prev);
      if (prev.normTemplate) prevByNorm.set(`${prev.sourceType || ''}::${prev.normTemplate}`, prev);
    }

    const groups = [
      ['Implicit', 'implicit', targetItem.modifiers?.implicit || []],
      ['Fractured', 'fractured', targetItem.modifiers?.fractured || []],
      ['Desecrated', 'desecrated', targetItem.modifiers?.desecrated || []],
      ['Explicit', 'explicit', targetItem.modifiers?.explicit || []],
      ['Crafted', 'crafted', targetItem.modifiers?.crafted || []],
      ['Bonded', 'bonded', targetItem.modifiers?.bonded || []]
    ];

    const rows = [];
    const seen = new Set();
    let idx = 0;
    for (const [sourceLabel, sourceKind, lines] of groups) {
      for (const rawLine of lines) {
        const cleaned = String(rawLine || '').trim();
        if (!cleaned || /^(?:\{.*\}|Rarity:|Item Level:|Quality:|Level:|Str:|Dex:|Int:|Armour:|Evasion:|Energy Shield:|Block:|Physical Damage:|Elemental Damage:|Chaos Damage:|Attacks per Second:|Critical Strike Chance:|Note:|Corrupted|Mirrored|Split|Unidentified)$/i.test(cleaned)) {
          continue;
        }
        const dedupKey = `${sourceKind}::${cleaned.toLowerCase()}`;
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);

        const pm = CMP.parseSemanticModifier(cleaned, sourceKind, { isWeapon });
        const primary = pm.contributions?.[0] || null;
        const metricKey = primary?.key || null;
        const metricLabel = metricKey ? (CMP.METRIC_DEFS[metricKey]?.label || metricKey) : '';
        const targetValue = primary && Number.isFinite(primary.value)
          ? Number(primary.value)
          : (Number.isFinite(pm.firstNumber) ? Number(pm.firstNumber) : null);
        const tradeStat = metricKey ? resolveMetricTradeStat(metricKey, role) : null;
        const id = `tmod_${sourceKind}_${idx++}_${(metricKey || pm.normTemplate || 'raw').replace(/[^a-z0-9_]/gi, '').slice(0, 20)}`;
        const prev = prevById.get(id) || prevByNorm.get(`${sourceLabel}::${pm.normTemplate}`);

        rows.push({
          id,
          rawText: cleaned,
          normTemplate: pm.normTemplate,
          sourceType: sourceLabel,
          sourceKind,
          metricKey,
          metricLabel,
          semanticGroupId: primary?.semanticGroupId || '',
          operation: primary?.operation || '',
          modScope: primary?.modScope || 'global',
          targetValue,
          selected: Boolean(prev?.selected),
          minValue: Number.isFinite(Number(prev?.minValue)) && prev?.minValue !== '' && prev?.minValue !== null ? Number(prev.minValue) : null,
          maxValue: Number.isFinite(Number(prev?.maxValue)) && prev?.maxValue !== '' && prev?.maxValue !== null ? Number(prev.maxValue) : null,
          requirementKind: prev?.requirementKind === 'required' ? 'required' : 'preferred',
          tradeStatId: tradeStat?.id || '',
          tradeStatText: tradeStat?.text || '',
          tradeMappingAvailable: Boolean(tradeStat?.id),
          isConditional: Boolean(pm.conditional || pm.isMoreLess),
          sourceRestriction: prev?.sourceRestriction || 'any'
        });
      }
    }
    return rows;
  }

  /**
   * Build V5 Grouped Semantic Target Stat rows (e.g. Desecrated 44% + Explicit 65% -> Increased Physical Damage 109%).
   * Merges ONLY compatible semanticGroupIds; keeps conditional, More/Less, local/global, and unknown mods separate!
   */
  function buildGroupedTargetModifierSelections(targetItem, slotKey = 'Weapon 1', existingGroups = []) {
    const flatRows = buildTargetModifierSelections(targetItem, slotKey);
    if (!flatRows.length) return [];

    const prevByGid = new Map();
    for (const pg of (Array.isArray(existingGroups) ? existingGroups : [])) {
      if (pg?.groupKey) prevByGid.set(pg.groupKey, pg);
    }

    const groups = [];
    const byKey = new Map();

    for (const row of flatRows) {
      const canGroup = Boolean(row.semanticGroupId && !row.isConditional);
      const groupKey = canGroup ? row.semanticGroupId : `single::${row.id}`;
      if (!byKey.has(groupKey)) {
        const prev = prevByGid.get(groupKey);
        const def = row.metricKey ? CMP.METRIC_DEFS[row.metricKey] : null;
        const unit = def?.unit || '';
        const grp = {
          groupKey,
          semanticGroupId: row.semanticGroupId || '',
          metricKey: row.metricKey,
          label: def?.label || row.rawText,
          unit,
          modScope: row.modScope,
          operation: row.operation,
          isSemanticGrouped: canGroup,
          totalTargetValue: row.targetValue !== null ? row.targetValue : null,
          selected: Boolean(prev?.selected),
          selectionMode: prev?.selectionMode === 'source' ? 'source' : 'semantic',
          minValue: Number.isFinite(Number(prev?.minValue)) && prev?.minValue !== '' && prev?.minValue !== null ? Number(prev.minValue) : null,
          maxValue: Number.isFinite(Number(prev?.maxValue)) && prev?.maxValue !== '' && prev?.maxValue !== null ? Number(prev.maxValue) : null,
          requirementKind: prev?.requirementKind === 'required' ? 'required' : 'preferred',
          sourceRestriction: prev?.sourceRestriction || 'any',
          expanded: Boolean(prev?.expanded),
          tradeStatId: row.tradeStatId || '',
          tradeMappingAvailable: row.tradeMappingAvailable,
          isConditional: row.isConditional,
          children: []
        };
        byKey.set(groupKey, grp);
        groups.push(grp);
      }
      const grp = byKey.get(groupKey);
      const prevGrp = prevByGid.get(groupKey);
      const prevChild = prevGrp?.children?.find(c => c.id === row.id || (`${c.sourceKind}::${c.normTemplate}` === `${row.sourceKind}::${row.normTemplate}`));
      grp.children.push({
        ...row,
        selected: Boolean(prevChild?.selected)
      });
      if (canGroup && row.targetValue !== null && grp.children.length > 1) {
        grp.totalTargetValue = Number(grp.children.reduce((acc, c) => acc + (Number(c.targetValue) || 0), 0).toPrecision(10));
      }
    }
    return groups;
  }

  const EQUIPMENT_FILTER_KEYS = new Set(['physDps', 'eleDps', 'totalDps', 'aps', 'critChance', 'armour', 'evasion', 'energyShield']);

  const HUMAN_CATEGORY_LABELS = {
    'weapon': 'All Weapons',
    'weapon.onesword': 'One-Hand Sword',
    'weapon.twosword': 'Two-Hand Sword',
    'weapon.oneaxe': 'One-Hand Axe',
    'weapon.twoaxe': 'Two-Hand Axe',
    'weapon.onemace': 'One-Hand Mace',
    'weapon.twomace': 'Two-Hand Mace',
    'weapon.bow': 'Bow',
    'weapon.crossbow': 'Crossbow',
    'weapon.staff': 'Staff',
    'weapon.warstaff': 'Quarterstaff',
    'weapon.wand': 'Wand',
    'weapon.sceptre': 'Sceptre',
    'weapon.dagger': 'Dagger',
    'weapon.spear': 'Spear',
    'weapon.flail': 'Flail',
    'armour.shield': 'Shield',
    'armour.buckler': 'Buckler',
    'armour.quiver': 'Quiver',
    'armour.focus': 'Focus',
    'armour.helmet': 'Helmet',
    'armour.chest': 'Body Armour',
    'armour.gloves': 'Gloves',
    'armour.boots': 'Boots',
    'accessory.amulet': 'Amulet',
    'accessory.ring': 'Ring',
    'accessory.belt': 'Belt',
    'flask': 'Flask',
    'charm': 'Charm',
    'jewel': 'Jewel'
  };

  function resolveHumanCategoryLabel(catCode) {
    return HUMAN_CATEGORY_LABELS[catCode] || 'Compatible Equipment';
  }

  /**
   * Determine the exact functional role of a slot based on item class & slot identity.
   * Never treats Weapon 2 blindly as Armour when holding a weapon/quiver/focus!
   */
  function resolveSlotRole(slotKey = 'Weapon 1', targetItem = null, currentItem = null) {
    const ref = currentItem || targetItem;
    const cls = String(ref?.itemClass || UC.inferItemClass(ref?.baseType, slotKey) || '').toLowerCase();
    if (/^(?:wands|staves)$/.test(cls)) return 'caster_weapon';
    if (/^(?:sceptres|foci)$/.test(cls)) return 'caster_offhand';
    if (cls === 'quivers') return 'quiver';
    if (/^(?:shields|bucklers|crest shields|targes|tower shields)$/.test(cls)) return 'shield';
    if (/sword|axe|mace|bow|crossbow|quarterstaves|dagger|spear|flail/.test(cls)) return 'weapon';

    if (slotKey === 'Weapon 1') return 'weapon';
    if (slotKey === 'Weapon 2') return 'shield';
    if (slotKey === 'Boots') return 'boots';
    if (/^(?:Helmet|Body Armour|Gloves)$/.test(slotKey)) return 'armour';
    if (/^(?:Amulet|Ring 1|Ring 2|Belt)$/.test(slotKey)) return 'accessory';
    if (slotKey === 'Jewel') return 'jewel';
    return 'utility';
  }

  function getApplicableUpgradeGoals(slotKey = 'Weapon 1', ctx = {}) {
    const role = resolveSlotRole(slotKey, ctx.targetItem, ctx.currentItem);
    const baseGoals = {
      weapon: [
        { id: 'higher_dps', label: 'Higher Weapon DPS', desc: 'Prioritize Physical / Total weapon damage', focusKeys: ['physDps', 'eleDps', 'totalDps', 'aps'] },
        { id: 'faster_crit', label: 'Attack Speed & Crit', desc: 'Focus on APS and local critical hit chance', focusKeys: ['aps', 'critChance', 'physDps'] },
        { id: 'match_target', label: 'Match Target Build', desc: 'Match modifiers from the target weapon', focusKeys: [] },
        { id: 'custom', label: 'Custom Criteria', desc: 'Your own stat priorities', focusKeys: [] }
      ],
      caster_weapon: [
        { id: 'spell_power', label: 'Spell Damage & Cast Speed', desc: 'Focus on spell damage, cast speed, and skill levels', focusKeys: ['incSpellDmg', 'incEleDmg', 'castSpeed', 'skillLevel', 'critDamage'] },
        { id: 'match_target', label: 'Match Target Build', desc: 'Match spell modifiers from the target weapon', focusKeys: [] },
        { id: 'custom', label: 'Custom Criteria', desc: 'Your own stat priorities', focusKeys: [] }
      ],
      caster_offhand: [
        { id: 'spell_power', label: 'Spell Power & Cast Speed', desc: 'Focus on spell damage, cast speed, and critical bonus', focusKeys: ['incSpellDmg', 'castSpeed', 'spirit', 'skillLevel'] },
        { id: 'spirit_es', label: 'Spirit & Energy Shield', desc: 'Increase Spirit and Energy Shield defence', focusKeys: ['spirit', 'energyShield', 'maxMana'] },
        { id: 'match_target', label: 'Match Target Build', desc: 'Match target off-hand modifiers', focusKeys: [] },
        { id: 'custom', label: 'Custom Criteria', desc: 'Your own stat priorities', focusKeys: [] }
      ],
      quiver: [
        { id: 'higher_dps', label: 'Bow Damage & Attack Speed', desc: 'Attack speed, critical, and attribute support', focusKeys: ['attackSpeed', 'critChanceGlobal', 'critDamage', 'dex'] },
        { id: 'match_target', label: 'Match Target Build', desc: 'Match target quiver modifiers', focusKeys: [] },
        { id: 'custom', label: 'Custom Criteria', desc: 'Your own stat priorities', focusKeys: [] }
      ],
      shield: [
        { id: 'better_defence', label: 'Higher Block & Defences', desc: 'Armour / Evasion / ES and block chance', focusKeys: ['armour', 'evasion', 'energyShield', 'blockChance', 'maxLife'] },
        { id: 'preserve_res', label: 'Preserve Resistances & Life', desc: 'Upgrade without losing current resistances and life', focusKeys: ['maxLife', 'fireRes', 'coldRes', 'lightningRes', 'chaosRes'] },
        { id: 'match_target', label: 'Match Target Build', desc: 'Use target shield as baseline', focusKeys: [] },
        { id: 'custom', label: 'Custom Criteria', desc: 'Your own stat priorities', focusKeys: [] }
      ],
      boots: [
        { id: 'move_and_defence', label: 'Movement Speed & Defences', desc: 'Movement Speed and boot defences', focusKeys: ['moveSpeed', 'armour', 'evasion', 'energyShield', 'maxLife'] },
        { id: 'preserve_res', label: 'Preserve Resistances & Speed', desc: 'Prevent speed and resistance losses', focusKeys: ['moveSpeed', 'fireRes', 'coldRes', 'lightningRes', 'chaosRes'] },
        { id: 'match_target', label: 'Match Target Build', desc: 'Match target boot modifiers', focusKeys: [] },
        { id: 'custom', label: 'Custom Criteria', desc: 'Your own stat priorities', focusKeys: [] }
      ],
      armour: [
        { id: 'better_defence', label: 'Higher Defences', desc: 'Increase Armour, Evasion, or Energy Shield', focusKeys: ['armour', 'evasion', 'energyShield', 'spirit'] },
        { id: 'more_life', label: 'More Life / Spirit', desc: 'Grow your Life and Spirit pool', focusKeys: ['maxLife', 'spirit', 'energyShield'] },
        { id: 'preserve_res', label: 'Preserve Resistances & Attributes', desc: 'Maintain current resistance and attribute requirements', focusKeys: ['fireRes', 'coldRes', 'lightningRes', 'chaosRes', 'str', 'dex', 'int'] },
        { id: 'match_target', label: 'Match Target Build', desc: 'Match target armour modifiers', focusKeys: [] },
        { id: 'custom', label: 'Custom Criteria', desc: 'Your own stat priorities', focusKeys: [] }
      ],
      accessory: [
        { id: 'more_life_mana', label: 'Life, Mana & Spirit', desc: 'Focus on survivability and reservation pools', focusKeys: ['maxLife', 'maxMana', 'spirit', 'lifeRegen'] },
        { id: 'preserve_res', label: 'Preserve Resistances & Attributes', desc: 'Cover missing resistances or attributes', focusKeys: ['fireRes', 'coldRes', 'lightningRes', 'chaosRes', 'allEleRes', 'str', 'dex', 'int'] },
        { id: 'damage_scale', label: 'Damage & Skill Scaling', desc: 'Skill levels, cast/attack speed, or critical bonus', focusKeys: ['skillLevel', 'castSpeed', 'attackSpeed', 'critDamage', 'incEleDmg'] },
        { id: 'match_target', label: 'Match Target Build', desc: 'Use target accessory as baseline', focusKeys: [] },
        { id: 'custom', label: 'Custom Criteria', desc: 'Your own stat priorities', focusKeys: [] }
      ],
      utility: [
        { id: 'match_target', label: 'Match Target Build', desc: 'Match target flask / charm base', focusKeys: [] },
        { id: 'custom', label: 'Custom Criteria', desc: 'Add custom filters', focusKeys: [] }
      ],
      jewel: [
        { id: 'match_target', label: 'Match Target Jewel', desc: 'Search for target jewel type and modifiers', focusKeys: ['maxLife', 'critDamage', 'attackSpeed', 'castSpeed', 'incEleDmg'] },
        { id: 'custom', label: 'Custom Criteria', desc: 'Select custom jewel modifiers', focusKeys: [] }
      ]
    };
    return baseGoals[role] || baseGoals.armour;
  }

  /**
   * Build-Aware Stat Priority Suggestions with strict slot relevance and Evidence Metadata.
   * Never adds generic Maximum Life or Resistances onto Weapons!
   */
  function suggestBuildPriorities(params = {}) {
    const {
      slotKey = 'Weapon 1',
      currentItem = null,
      targetItem = null,
      buildMeta = {},
      passiveSummary = null,
      upgradeGoal = ''
    } = params;
    const role = resolveSlotRole(slotKey, targetItem, currentItem);
    const curProf = currentItem ? CMP.extractItemProfile(currentItem) : null;
    const tarProf = targetItem ? CMP.extractItemProfile(targetItem) : null;
    const cm = curProf?.metrics || {};
    const tm = tarProf?.metrics || {};

    const suggestions = [];
    const seen = new Set();
    const pushSug = (key, requirementKind, provenance, reason, source, min = null, weight = 1) => {
      if (!key || seen.has(key) || !CMP.METRIC_DEFS[key]) return;
      seen.add(key);
      const tradeMappingAvailable = Boolean(METRIC_TO_TRADE_STAT[key] || EQUIPMENT_FILTER_KEYS.has(key));
      const fullReason = !tradeMappingAvailable
        ? `${reason} (No Trade API mapping — will be checked locally on returned results)`
        : reason;
      suggestions.push({
        key,
        label: CMP.METRIC_DEFS[key].label,
        requirementKind, // 'hard' | 'protected' | 'soft'
        provenance,
        reason: fullReason,
        source,
        targetValue: Number.isFinite(tm[key]) ? tm[key] : null,
        currentValue: Number.isFinite(cm[key]) ? cm[key] : null,
        applicableRole: role,
        tradeMappingAvailable,
        min,
        weight
      });
    };

    const isWeaponSlot = role === 'weapon' || role === 'caster_weapon';
    const isArmourRole = role === 'armour' || role === 'boots' || role === 'shield';

    // 1. Verified Target Item Properties & Modifiers (slot-specific evidence)
    if (targetItem) {
      if (role === 'weapon') {
        if (tm.physDps > 0) {
          pushSug('physDps', 'soft', 'Target Weapon', 'Physical DPS — directly comparable between target and current weapon.', 'target_item', cm.physDps > 0 ? Math.round(cm.physDps) : null, 1.5);
        }
        if (tm.eleDps > 0 && (!tm.physDps || tm.eleDps >= tm.physDps * 0.45)) {
          pushSug('eleDps', 'soft', 'Target Weapon', 'Elemental DPS — target weapon includes elemental damage.', 'target_item', cm.eleDps > 0 ? Math.round(cm.eleDps) : null, 1.25);
        }
        if (tm.aps > 0) {
          pushSug('aps', 'soft', 'Target Weapon', 'Attack Speed — present on target weapon.', 'target_item', null, 1.1);
        }
        if (tm.critChance > 0) {
          pushSug('critChance', 'soft', 'Target Weapon', 'Critical Hit Chance (Local) — present on target weapon.', 'target_item', null, 1.0);
        }
      } else if (role === 'caster_weapon' || role === 'caster_offhand') {
        if (tm.incSpellDmg > 0) pushSug('incSpellDmg', 'soft', 'Target Caster Item', 'Spell Damage — present on target item.', 'target_item', null, 1.4);
        if (tm.incEleDmg > 0) pushSug('incEleDmg', 'soft', 'Target Caster Item', 'Elemental Damage — present on target item.', 'target_item', null, 1.2);
        if (tm.castSpeed > 0) pushSug('castSpeed', 'soft', 'Target Caster Item', 'Cast Speed — present on target item.', 'target_item', null, 1.2);
        if (tm.spirit > 0) pushSug('spirit', 'protected', 'Target Item Mod', `Spirit (${tm.spirit}) — present on target item.`, 'target_item', tm.spirit, 1.3);
        if (tm.energyShield > 0) pushSug('energyShield', 'soft', 'Target Item Defence', 'Energy Shield — target item defence value.', 'target_item', null, 1.0);
      } else if (role === 'boots' || role === 'armour' || role === 'shield') {
        if (role === 'boots' && tm.moveSpeed > 0) {
          pushSug('moveSpeed', 'hard', 'Target Boots', `Movement Speed — present on target boots (+${tm.moveSpeed}%).`, 'target_item', Math.max(15, tm.moveSpeed - 5), 1.45);
        }
        if (tm.armour > 0) pushSug('armour', 'soft', role === 'boots' ? 'Target Boots' : 'Target Armour', 'Armour — matches the target item armour defence profile.', 'target_item', null, 1.1);
        if (tm.evasion > 0) pushSug('evasion', 'soft', role === 'boots' ? 'Target Boots' : 'Target Armour', 'Evasion — matches the target item evasion defence profile.', 'target_item', null, 1.1);
        if (tm.energyShield > 0) pushSug('energyShield', 'soft', role === 'boots' ? 'Target Boots' : 'Target Armour', 'Energy Shield — ES defence is present on the target item.', 'target_item', null, 1.15);
        if (tm.blockChance > 0 && role === 'shield') pushSug('blockChance', 'soft', 'Target Shield', 'Block Chance — core shield defence stat.', 'target_item', null, 1.0);
        if (tm.spirit > 0) pushSug('spirit', 'protected', 'Target Item Mod', `Spirit (${tm.spirit}) — present on target armour.`, 'target_item', tm.spirit, 1.35);
      } else if (role === 'accessory' || role === 'quiver' || role === 'jewel') {
        if (tm.spirit > 0) pushSug('spirit', 'protected', 'Target Item Mod', `Spirit (${tm.spirit}) — present on target accessory.`, 'target_item', tm.spirit, 1.35);
        if (tm.maxMana > 0) pushSug('maxMana', 'soft', 'Target Accessory', 'Maximum Mana — present on target item.', 'target_item', null, 1.0);
        if (tm.attackSpeed > 0) pushSug('attackSpeed', 'soft', 'Target Item Mod', 'Attack Speed — present on target item.', 'target_item', null, 1.1);
        if (tm.castSpeed > 0) pushSug('castSpeed', 'soft', 'Target Item Mod', 'Cast Speed — present on target item.', 'target_item', null, 1.1);
        if (tm.critDamage > 0) pushSug('critDamage', 'soft', 'Target Item Mod', 'Critical Damage Bonus — present on target item.', 'target_item', null, 1.1);
      }

      if (tm.attackSkillLevel > 0) pushSug('attackSkillLevel', 'soft', 'Target Item Mod', `Attack Skill Level (+${tm.attackSkillLevel}) — present on target item (filterable on Trade server).`, 'target_item', tm.attackSkillLevel, 1.35);
      if (tm.meleeSkillLevel > 0) pushSug('meleeSkillLevel', 'soft', 'Target Item Mod', `Melee Skill Level (+${tm.meleeSkillLevel}) — present on target item (filterable on Trade server).`, 'target_item', tm.meleeSkillLevel, 1.35);
      if (tm.spellSkillLevel > 0) pushSug('spellSkillLevel', 'soft', 'Target Item Mod', `Spell Skill Level (+${tm.spellSkillLevel}) — present on target item (filterable on Trade server).`, 'target_item', tm.spellSkillLevel, 1.35);
      if (tm.projectileSkillLevel > 0) pushSug('projectileSkillLevel', 'soft', 'Target Item Mod', `Projectile Skill Level (+${tm.projectileSkillLevel}) — present on target item (filterable on Trade server).`, 'target_item', tm.projectileSkillLevel, 1.35);
      if (tm.minionSkillLevel > 0) pushSug('minionSkillLevel', 'soft', 'Target Item Mod', `Minion Skill Level (+${tm.minionSkillLevel}) — present on target item (filterable on Trade server).`, 'target_item', tm.minionSkillLevel, 1.35);
      if (tm.skillLevel > 0) {
        pushSug('skillLevel', 'soft', 'Target Item Mod', `Skill Level (+${tm.skillLevel}) — present on target item mod, but exact Trade stat ID depends on skill subtype.`, 'target_item', tm.skillLevel, 1.3);
      }
      // Target explicit resistances / life / attributes ONLY when NOT a weapon slot or explicitly present on that non-weapon target
      if (!isWeaponSlot) {
        if (tm.maxLife > 0) pushSug('maxLife', 'soft', 'Target Item Mod', `Maximum Life — present on target ${slotKey} (+${tm.maxLife}).`, 'target_item', null, 1.2);
        if (tm.allEleRes > 0) pushSug('allEleRes', 'soft', 'Target Item Mod', 'All Elemental Resistances — present on target item.', 'target_item', null, 1.15);
        if (tm.fireRes > 0) pushSug('fireRes', 'soft', 'Target Item Mod', 'Fire Resistance — present on target item.', 'target_item', null, 1.0);
        if (tm.coldRes > 0) pushSug('coldRes', 'soft', 'Target Item Mod', 'Cold Resistance — present on target item.', 'target_item', null, 1.0);
        if (tm.lightningRes > 0) pushSug('lightningRes', 'soft', 'Target Item Mod', 'Lightning Resistance — present on target item.', 'target_item', null, 1.0);
        if (tm.chaosRes > 0) pushSug('chaosRes', 'soft', 'Target Item Mod', 'Chaos Resistance — present on target item.', 'target_item', null, 1.0);
        if (tm.str > 0) pushSug('str', 'soft', 'Target Item Mod', 'Strength — present on target item.', 'target_item', null, 0.9);
        if (tm.dex > 0) pushSug('dex', 'soft', 'Target Item Mod', 'Dexterity — present on target item.', 'target_item', null, 0.9);
        if (tm.int > 0) pushSug('int', 'soft', 'Target Item Mod', 'Intelligence — present on target item.', 'target_item', null, 0.9);
      }
    }

    // 2. Current Item Preservation & Direct Upgrade Baseline (strictly grounded in Current item!)
    if (currentItem) {
      if (role === 'weapon') {
        if (cm.physDps > 0) pushSug('physDps', 'soft', 'Current Weapon', `Physical DPS — to improve upon your current weapon (${cm.physDps} DPS).`, 'current_item', Math.round(cm.physDps), 1.5);
        if (cm.eleDps > 0 && (!cm.physDps || cm.eleDps >= cm.physDps * 0.45)) pushSug('eleDps', 'soft', 'Current Weapon', `Elemental DPS — present on your current weapon (${cm.eleDps} eDPS).`, 'current_item', Math.round(cm.eleDps), 1.25);
        if (cm.aps > 0) pushSug('aps', 'soft', 'Current Weapon', `Attack Speed — current weapon speed (${cm.aps}/s).`, 'current_item', null, 1.05);
        if (cm.critChance > 0) pushSug('critChance', 'soft', 'Current Weapon', `Critical Hit Chance (Local) — ${cm.critChance}% on current weapon.`, 'current_item', null, 0.95);
        if (cm.str >= 25) pushSug('str', 'protected', 'Current Item Protection', `Strength (+${cm.str}) — can be protected so losing it does not lock requirements.`, 'current_item', cm.str, 1.0);
        if (cm.dex >= 25) pushSug('dex', 'protected', 'Current Item Protection', `Dexterity (+${cm.dex}) — present on your current weapon.`, 'current_item', cm.dex, 1.0);
        if (cm.int >= 25) pushSug('int', 'protected', 'Current Item Protection', `Intelligence (+${cm.int}) — present on your current weapon.`, 'current_item', cm.int, 1.0);
      } else {
        if (cm.spirit > 0) pushSug('spirit', 'protected', 'Current Item Protection', `Spirit (${cm.spirit}) — protect to avoid losing Spirit gem reservations.`, 'current_item', cm.spirit, 1.3);
        if (role === 'boots' && cm.moveSpeed > 0) pushSug('moveSpeed', 'protected', 'Current Boots Protection', `Movement Speed (${cm.moveSpeed}%) — avoid dropping below your current boot speed.`, 'current_item', cm.moveSpeed, 1.4);
        if (cm.fireRes >= 20) pushSug('fireRes', 'protected', 'Current Item Protection', `Fire Resistance (+${cm.fireRes}%) — protect to prevent resistance loss.`, 'current_item', Math.max(15, cm.fireRes - 5), 1.05);
        if (cm.coldRes >= 20) pushSug('coldRes', 'protected', 'Current Item Protection', `Cold Resistance (+${cm.coldRes}%) — protect to prevent resistance loss.`, 'current_item', Math.max(15, cm.coldRes - 5), 1.05);
        if (cm.lightningRes >= 20) pushSug('lightningRes', 'protected', 'Current Item Protection', `Lightning Resistance (+${cm.lightningRes}%) — protect to prevent resistance loss.`, 'current_item', Math.max(15, cm.lightningRes - 5), 1.05);
        if (cm.chaosRes >= 15) pushSug('chaosRes', 'protected', 'Current Item Protection', `Chaos Resistance (+${cm.chaosRes}%) — current item protection.`, 'current_item', cm.chaosRes, 0.95);
        if (cm.str >= 25) pushSug('str', 'protected', 'Current Item Protection', `Strength (+${cm.str}) — protect to maintain other gear/gem requirements.`, 'current_item', cm.str, 0.95);
        if (cm.dex >= 25) pushSug('dex', 'protected', 'Current Item Protection', `Dexterity (+${cm.dex}) — current item attribute contribution.`, 'current_item', cm.dex, 0.95);
        if (cm.int >= 25) pushSug('int', 'protected', 'Current Item Protection', `Intelligence (+${cm.int}) — current item attribute contribution.`, 'current_item', cm.int, 0.95);
        if (cm.maxLife >= 40) pushSug('maxLife', 'soft', 'Current Item Baseline', `Maximum Life — current item has +${cm.maxLife}.`, 'current_item', Math.max(30, cm.maxLife - 10), 1.15);
      }
    }

    // 3. Verified Skill Metadata & Slot Role Fallbacks (ONLY appropriate to slot role!)
    const skillsRaw = String(buildMeta.skillsText || '');
    const mainLine = skillsRaw.split(/\r?\n/).find(l => l.startsWith('[Ana]') || l.startsWith('[Main]')) || skillsRaw.split(/\r?\n/)[0] || '';
    const hasSpiritGems = /\[Spirit\]/i.test(skillsRaw);

    if (hasSpiritGems && (slotKey === 'Body Armour' || slotKey === 'Amulet' || role === 'caster_offhand')) {
      pushSug('spirit', 'soft', 'Verified Skill Gem Data', 'Active [Spirit] gems are present in the build.', 'skill_metadata', null, 1.25);
    }

    if (role === 'weapon' && !suggestions.some(s => s.key === 'physDps' || s.key === 'eleDps' || s.key === 'totalDps')) {
      pushSug('physDps', 'soft', 'Weapon Slot Role', 'Physical DPS — core damage metric for weapon slots.', 'slot_role', null, 1.4);
      pushSug('aps', 'soft', 'Weapon Slot Role', 'Attacks per Second (APS) — weapon smoothness and total DPS multiplier.', 'slot_role', null, 1.1);
      pushSug('critChance', 'soft', 'Weapon Slot Role', 'Critical Hit Chance (Local) — base weapon critical evaluation.', 'slot_role', null, 0.95);
    } else if (role === 'caster_weapon' && !suggestions.some(s => s.key === 'incSpellDmg')) {
      if (/Cast|Spell|Spark|Nova|Orb|Arc|Frost/i.test(mainLine) || !mainLine) {
        pushSug('incSpellDmg', 'soft', 'Caster Weapon Role', 'Increased Spell Damage — primary scaling stat for caster weapons.', 'slot_role', null, 1.4);
        pushSug('castSpeed', 'soft', 'Caster Weapon Role', 'Cast Speed — spell casting speed.', 'slot_role', null, 1.15);
      }
    } else if (role === 'boots') {
      pushSug('moveSpeed', 'soft', 'Boots Slot Role', 'Movement Speed — top priority movement stat on boots.', 'slot_role', 20, 1.4);
    } else if (isArmourRole && !suggestions.some(s => s.key === 'armour' || s.key === 'evasion' || s.key === 'energyShield')) {
      if (passiveSummary && /energy shield/i.test(JSON.stringify(passiveSummary.increasedTotals || []).toLowerCase())) {
        pushSug('energyShield', 'soft', 'Passive Tree Data', 'Passive tree includes Energy Shield increases.', 'passive_tree', null, 1.1);
      }
      pushSug('maxLife', 'soft', 'Armour Slot Role', 'Maximum Life — core life pool for armour pieces.', 'slot_role', null, 1.15);
    } else if (role === 'accessory' && !suggestions.length) {
      pushSug('maxLife', 'soft', 'Accessory Slot Role', 'Maximum Life — life contribution on accessories.', 'slot_role', null, 1.15);
      pushSug('allEleRes', 'soft', 'Accessory Slot Role', 'All Elemental Resistances — Trade-filtered option for balancing resistances.', 'slot_role', null, 1.0);
    }

    // 4. Optional emphasis from selected Upgrade Goal (reorder matching goal keys to top cleanly)
    const goals = getApplicableUpgradeGoals(slotKey, { currentItem, targetItem });
    const goalObj = goals.find(g => g.id === upgradeGoal);
    if (goalObj?.focusKeys?.length) {
      const idxMap = new Map(goalObj.focusKeys.map((k, i) => [k, i]));
      suggestions.sort((a, b) => {
        const ia = idxMap.has(a.key) ? idxMap.get(a.key) : 99;
        const ib = idxMap.has(b.key) ? idxMap.get(b.key) : 99;
        return ia - ib;
      });
    }

    return suggestions;
  }

  function resolveEquipmentTradeCategory(slotKey, preferredItem) {
    const cls = String(preferredItem?.itemClass || UC.inferItemClass(preferredItem?.baseType, slotKey) || '').trim().toLowerCase();
    const map = {
      'one hand swords': 'weapon.onesword',
      'one handed swords': 'weapon.onesword',
      'one-hand swords': 'weapon.onesword',
      'one-handed swords': 'weapon.onesword',
      'two hand swords': 'weapon.twosword',
      'two handed swords': 'weapon.twosword',
      'two-hand swords': 'weapon.twosword',
      'two-handed swords': 'weapon.twosword',
      'one hand axes': 'weapon.oneaxe',
      'one handed axes': 'weapon.oneaxe',
      'two hand axes': 'weapon.twoaxe',
      'two handed axes': 'weapon.twoaxe',
      'one hand maces': 'weapon.onemace',
      'one handed maces': 'weapon.onemace',
      'two hand maces': 'weapon.twomace',
      'two handed maces': 'weapon.twomace',
      bows: 'weapon.bow',
      crossbows: 'weapon.crossbow',
      staves: 'weapon.staff',
      quarterstaves: 'weapon.warstaff',
      warstaves: 'weapon.warstaff',
      wands: 'weapon.wand',
      sceptres: 'weapon.sceptre',
      daggers: 'weapon.dagger',
      spears: 'weapon.spear',
      flails: 'weapon.flail',
      shields: 'armour.shield',
      'crest shields': 'armour.shield',
      targes: 'armour.shield',
      'tower shields': 'armour.shield',
      bucklers: 'armour.buckler',
      quivers: 'armour.quiver',
      foci: 'armour.focus',
      helmets: 'armour.helmet',
      'body armours': 'armour.chest',
      gloves: 'armour.gloves',
      boots: 'armour.boots',
      amulets: 'accessory.amulet',
      rings: 'accessory.ring',
      belts: 'accessory.belt',
      flasks: 'flask',
      charms: 'charm',
      jewels: 'jewel'
    };
    if (map[cls]) return map[cls];
    const slotFallback = {
      'Weapon 1': 'weapon',
      'Weapon 2': 'armour.shield',
      Helmet: 'armour.helmet',
      'Body Armour': 'armour.chest',
      Gloves: 'armour.gloves',
      Boots: 'armour.boots',
      Amulet: 'accessory.amulet',
      'Ring 1': 'accessory.ring',
      'Ring 2': 'accessory.ring',
      Belt: 'accessory.belt',
      'Flask 1': 'flask',
      'Flask 2': 'flask',
      'Charm 1': 'charm',
      'Charm 2': 'charm',
      'Charm 3': 'charm',
      Jewel: 'jewel'
    };
    return slotFallback[slotKey] || '';
  }

  /**
   * Build validated PoE2 Trade API search payload + transparent Search Preview.
   * V4 cleanly decouples:
   * - searchScope ('exact_target' [DEFAULT] | 'compatible_alternatives' | 'custom_type')
   * - searchIntent ('find_target' | 'match_target_mods' | 'improve_current' | 'find_craft_base' | 'custom')
   * - budget constraint & targetModifierSelections
   * Marks any unmappable filter explicitly as `unsupportedFilters` instead of silently guessing stat IDs!
   */
  function buildUpgradeTradeProposal(params = {}) {
    const inferredScope = params.searchScope
      || (params.hardConstraints && params.hardConstraints.requireBaseType === false ? 'compatible_alternatives' : 'exact_target');
    const inferredIntent = params.searchIntent
      || (UC.mapModeToIntent ? UC.mapModeToIntent(params.searchMode || 'target', Boolean(params.currentItem)) : 'find_target');
    const {
      slotKey = 'Weapon 1',
      searchScope = inferredScope,
      searchIntent = inferredIntent,
      searchMode = UC.mapIntentToMode ? UC.mapIntentToMode(searchIntent, Boolean(params.currentItem)) : (params.searchMode || 'target'),
      searchPurpose = searchIntent === 'find_craft_base' ? 'craft' : (params.searchPurpose === 'craft' ? 'craft' : 'equip'),
      customTypeFilter = {},
      currentItem = null,
      targetItem = null,
      priorities = [],
      targetModifierSelections = [],
      groupedTargetSelections = [],
      serverSort = 'auto',
      hardConstraints = {},
      budget = {},
      marketStatus = 'available'
    } = params;

    const effectiveIntent = searchIntent || 'find_target';
    const effectiveScope = searchScope || 'exact_target';
    const warnings = [];
    const baselineMissing = (effectiveIntent === 'improve_current' || params.searchMode === 'direct') && !currentItem;
    if (baselineMissing) {
      warnings.push('No current item is entered for this slot yet; add a Current Item for comparative upgrades or select the "Find Target Item" intent.');
    }

    const refItem = targetItem || currentItem;
    const role = resolveSlotRole(slotKey, targetItem, currentItem);
    const query = {
      status: { option: marketStatus === 'securable' ? 'securable' : 'available' },
      stats: [],
      filters: {}
    };

    const typeFilters = {};
    const resolvedCategory = effectiveScope === 'custom_type' && customTypeFilter?.category
      ? customTypeFilter.category
      : resolveEquipmentTradeCategory(slotKey, refItem);
    if (resolvedCategory) typeFilters.category = { option: resolvedCategory };

    const isUniqueTarget = targetItem?.rarity === 'unique' && Boolean(targetItem?.name);
    let isExactUniqueSearch = false;
    let expectedBaseType = '';
    let expectedUniqueName = '';

    if (effectiveScope === 'exact_target') {
      if (isUniqueTarget) {
        query.name = targetItem.name;
        if (targetItem.baseType) query.type = targetItem.baseType;
        typeFilters.rarity = { option: 'unique' };
        isExactUniqueSearch = true;
        expectedUniqueName = targetItem.name;
        expectedBaseType = targetItem.baseType || '';
      } else if (refItem?.baseType) {
        query.type = refItem.baseType;
        expectedBaseType = refItem.baseType;
      }
    } else if (effectiveScope === 'custom_type') {
      if (customTypeFilter?.baseType) {
        query.type = String(customTypeFilter.baseType).trim();
        expectedBaseType = query.type;
      }
    }

    if (!isExactUniqueSearch && hardConstraints.rarity && hardConstraints.rarity !== 'any') {
      typeFilters.rarity = { option: hardConstraints.rarity };
    }
    if (Object.keys(typeFilters).length) {
      query.filters.type_filters = { filters: typeFilters };
    }

    const constraintReasons = [];
    const miscFilters = {};
    if (hardConstraints.corrupted === 'true' || hardConstraints.corrupted === 'false') {
      miscFilters.corrupted = { option: hardConstraints.corrupted };
      constraintReasons.push({
        key: 'corrupted',
        label: hardConstraints.corrupted === 'true' ? 'Corrupted Only' : 'Non-Corrupted Only (Clean)',
        reason: 'Explicitly selected corruption filter'
      });
    }
    if (Number.isFinite(Number(hardConstraints.minItemLevel)) && Number(hardConstraints.minItemLevel) > 0) {
      const ilvl = Math.floor(Number(hardConstraints.minItemLevel));
      miscFilters.ilvl = { min: ilvl };
      constraintReasons.push({
        key: 'minItemLevel',
        label: `Min iLvl ${ilvl}`,
        reason: searchPurpose === 'craft'
          ? 'Minimum item level constraint for crafting base'
          : 'User-specified minimum iLvl'
      });
    }
    if (Object.keys(miscFilters).length) {
      query.filters.misc_filters = { filters: miscFilters };
    }

    const reqFilters = {};
    if (Number.isFinite(Number(hardConstraints.maxReqLevel)) && Number(hardConstraints.maxReqLevel) > 0) {
      const maxLv = Math.floor(Number(hardConstraints.maxReqLevel));
      reqFilters.lvl = { max: maxLv };
      constraintReasons.push({
        key: 'maxReqLevel',
        label: `Max Lv ${maxLv}`,
        reason: 'Character level or user-defined equippability cap'
      });
    }
    if (Object.keys(reqFilters).length) {
      query.filters.req_filters = { filters: reqFilters };
    }

    // Trade price budget
    const tradeFilters = {};
    if (Number(budget.amount) > 0) {
      const priceObj = { max: Number(budget.amount) };
      if (['exalted', 'divine', 'chaos'].includes(String(budget.currency || '').toLowerCase())) {
        priceObj.option = String(budget.currency).toLowerCase();
      }
      tradeFilters.price = priceObj;
      constraintReasons.push({
        key: 'budget',
        label: `Max ${budget.amount} ${UC.getCurrencyMeta(budget.currency).name}`,
        reason: budget.source === 'user' ? 'User budget cap' : 'Active session budget cap'
      });
    }
    if (Object.keys(tradeFilters).length) {
      query.filters.trade_filters = { filters: tradeFilters };
    }
    if (query.type || query.name) {
      constraintReasons.push({
        key: 'baseType',
        label: query.name ? `Unique: ${query.name}` : `Base: ${query.type}`,
        reason: isExactUniqueSearch
          ? 'Exact match scope for selected Target Unique item'
          : (effectiveScope === 'exact_target' ? 'Exact match scope for selected Target BaseType' : 'Custom item type filter')
      });
    }

    // Equipment local weapon DPS / Armour filters (equipment_filters in PoE2 Trade API)
    const equipFilters = {};
    const statAndFilters = [];
    const statCountFilters = [];
    const serverSupportedFilters = [];
    const missingValueFilters = [];
    const unsupportedFilters = [];
    const sourceRestrictionWarnings = [];
    let duplicateStatIdsPrevented = 0;

    const pushTradeStatOnce = (statId, valObj, isReq, labelText, metricKey, sourceTag) => {
      const existingAnd = statAndFilters.find(f => f.id === statId);
      const existingCnt = statCountFilters.find(f => f.id === statId);
      if (existingAnd || existingCnt) {
        duplicateStatIdsPrevented++;
        return false;
      }
      const filterObj = Object.keys(valObj).length ? { id: statId, value: valObj } : { id: statId };
      if (isReq) {
        statAndFilters.push(filterObj);
        serverSupportedFilters.push({ key: metricKey, label: labelText, scope: 'stat_and', status: 'supported_server_active', source: sourceTag });
      } else {
        statCountFilters.push(filterObj);
        serverSupportedFilters.push({ key: metricKey, label: `${labelText} (Preferred)`, scope: 'stat_count', status: 'supported_server_active', source: sourceTag });
      }
      return true;
    };

    // 1A. V5 Grouped Target Stat Selections (deduplicated semantic groups + explicit source restriction tracking!)
    for (const grp of (Array.isArray(groupedTargetSelections) ? groupedTargetSelections : [])) {
      if (!grp) continue;
      const checkedChildren = (grp.children || []).filter(c => c.selected);
      const isActive = Boolean(grp.selected || checkedChildren.length > 0);
      if (!isActive) continue;

      const usingSourceMode = grp.selectionMode === 'source' && checkedChildren.length > 0;
      const desiredSource = grp.sourceRestriction && grp.sourceRestriction !== 'any'
        ? grp.sourceRestriction
        : (usingSourceMode ? checkedChildren.map(c => c.sourceKind).find(k => k && k !== 'explicit') || '' : '');

      let statId = grp.tradeStatId || (grp.metricKey ? resolveMetricTradeStat(grp.metricKey, role)?.id : '');
      const hasMultiSourcesChecked = usingSourceMode && checkedChildren.length > 1;
      if (hasMultiSourcesChecked && desiredSource && desiredSource !== 'explicit') {
        const msg = `The "${desiredSource}" source restriction for ${grp.label} cannot be weighted separately with multiple sources in the Trade API — the combined numeric threshold is sent to the server.`;
        sourceRestrictionWarnings.push({ key: grp.metricKey || grp.groupKey, label: grp.label, requestedSource: desiredSource, reason: msg });
        unsupportedFilters.push({
          key: grp.metricKey || grp.groupKey,
          label: `${grp.label} [${desiredSource}]`,
          status: 'unsupported_source_filter',
          localCheckable: false,
          reason: msg
        });
      } else if (desiredSource && desiredSource !== 'explicit' && ['desecrated', 'fractured', 'crafted', 'implicit', 'rune'].includes(desiredSource) && statId && statId.startsWith('explicit.')) {
        // Single-source restriction natively supported on PoE2 Trade API via source prefix!
        statId = statId.replace(/^explicit\./, `${desiredSource}.`);
      } else if (desiredSource && desiredSource !== 'explicit') {
        const msg = `The "${desiredSource}" source restriction for ${grp.label} is not separated in the PoE2 Trade API stat ID — only the numeric value is filtered on the server, while source verification runs locally.`;
        sourceRestrictionWarnings.push({ key: grp.metricKey || grp.groupKey, label: grp.label, requestedSource: desiredSource, reason: msg });
        unsupportedFilters.push({
          key: grp.metricKey || grp.groupKey,
          label: `${grp.label} [${desiredSource}]`,
          status: 'unsupported_source_filter',
          localCheckable: false,
          reason: msg
        });
      }
      let minV = Number.isFinite(Number(grp.minValue)) && grp.minValue !== '' && grp.minValue !== null ? Number(grp.minValue) : null;
      let maxV = Number.isFinite(Number(grp.maxValue)) && grp.maxValue !== '' && grp.maxValue !== null ? Number(grp.maxValue) : null;
      if (usingSourceMode && minV === null) {
        const childMins = checkedChildren.map(c => Number(c.minValue)).filter(v => Number.isFinite(v) && v > 0);
        if (childMins.length) minV = Number(childMins.reduce((a, b) => a + b, 0).toPrecision(10));
      }

      if (!statId) {
        unsupportedFilters.push({
          key: grp.metricKey || grp.groupKey,
          label: grp.label,
          status: 'local_evaluation_only',
          localCheckable: Boolean(grp.metricKey),
          reason: 'No verified Trade API stat ID is mapped for this target mod; it will be checked locally on returned results'
        });
        continue;
      }

      const valObj = {};
      if (minV !== null) valObj.min = minV;
      if (maxV !== null) valObj.max = maxV;
      const lbl = `${grp.label}${minV !== null ? ` ≥ ${minV}` : ''}${maxV !== null ? ` ≤ ${maxV}` : ''}`;
      const isReq = grp.requirementKind === 'required' || checkedChildren.some(c => c.requirementKind === 'required');
      pushTradeStatOnce(statId, valObj, isReq, lbl, grp.metricKey || grp.groupKey, 'grouped_target_stat');
    }

    // 1B. Flat Direct Target Modifier Selections (backward-compatible & strictly deduplicated by tradeStatId)
    for (const sel of (Array.isArray(targetModifierSelections) ? targetModifierSelections : [])) {
      if (!sel || !sel.selected) continue;
      if (sel.sourceRestriction && sel.sourceRestriction !== 'any' && sel.sourceRestriction !== 'explicit') {
        const msg = `The "${sel.sourceRestriction}" source restriction for ${sel.rawText} cannot be filtered separately via the Trade API.`;
        sourceRestrictionWarnings.push({ key: sel.metricKey || sel.id, label: sel.rawText, requestedSource: sel.sourceRestriction, reason: msg });
        unsupportedFilters.push({
          key: sel.metricKey || sel.id,
          label: `${sel.rawText} [${sel.sourceRestriction}]`,
          status: 'unsupported_source_filter',
          localCheckable: false,
          reason: msg
        });
      }
      const minV = Number.isFinite(Number(sel.minValue)) && sel.minValue !== '' && sel.minValue !== null ? Number(sel.minValue) : null;
      const maxV = Number.isFinite(Number(sel.maxValue)) && sel.maxValue !== '' && sel.maxValue !== null ? Number(sel.maxValue) : null;
      const statId = sel.tradeStatId || (sel.metricKey ? resolveMetricTradeStat(sel.metricKey, role)?.id : '');
      if (!statId) {
        unsupportedFilters.push({
          key: sel.metricKey || sel.id,
          label: sel.rawText,
          status: 'local_evaluation_only',
          localCheckable: Boolean(sel.metricKey),
          reason: 'No verified Trade API stat ID is mapped for this target mod; it will be checked locally on returned results'
        });
        continue;
      }
      const valObj = {};
      if (minV !== null) valObj.min = minV;
      if (maxV !== null) valObj.max = maxV;
      const lbl = `${sel.metricLabel || sel.rawText}${minV !== null ? ` ≥ ${minV}` : ''}${maxV !== null ? ` ≤ ${maxV}` : ''}`;
      pushTradeStatOnce(statId, valObj, sel.requirementKind === 'required', lbl, sel.metricKey || sel.id, 'target_modifier');
    }

    // 2. Priority metrics & Protected stats (DPS/Armour/Advanced criteria)
    const allCriteria = [...priorities];
    for (const prot of (hardConstraints.protectedStats || [])) {
      if (!allCriteria.some(c => c.key === prot.key && c.requirementKind === 'protected')) {
        allCriteria.push({ key: prot.key, label: prot.label, requirementKind: 'protected', min: prot.min, provenance: 'Protected Stat' });
      }
    }

    for (const crit of allCriteria) {
      const key = crit.key;
      const lbl = crit.label || CMP.METRIC_DEFS[key]?.label || key;
      const minVal = Number.isFinite(Number(crit.min)) && crit.min !== '' && crit.min !== null && Number(crit.min) > 0 ? Number(crit.min) : null;
      const maxVal = Number.isFinite(Number(crit.max)) && crit.max !== '' && crit.max !== null && Number(crit.max) > 0 ? Number(crit.max) : null;
      const isHard = crit.requirementKind === 'hard' || crit.requirementKind === 'protected';

      // Weapon & Armour local equipment_filters (supported natively by Trade API when min/max threshold is set!)
      if (EQUIPMENT_FILTER_KEYS.has(key)) {
        const efKey = {
          physDps: 'pdps',
          eleDps: 'edps',
          totalDps: 'dps',
          aps: 'aps',
          critChance: 'crit',
          armour: 'ar',
          evasion: 'ev',
          energyShield: 'es'
        }[key];
        if (efKey && (minVal !== null || maxVal !== null)) {
          equipFilters[efKey] = {};
          if (minVal !== null) equipFilters[efKey].min = minVal;
          if (maxVal !== null) equipFilters[efKey].max = maxVal;
          serverSupportedFilters.push({ key, label: `${lbl}${minVal !== null ? ` ≥ ${minVal}` : ''}${maxVal !== null ? ` ≤ ${maxVal}` : ''}`, scope: 'equipment_filters', status: 'supported_server_active' });
        } else {
          // Preferred metric without min value is NOT an unsupported stat — only missing a threshold for server-side filtering!
          missingValueFilters.push({
            key,
            label: lbl,
            status: 'missing_criterion_value',
            reason: 'Filterable on the Trade server; prioritized in local ranking only because no minimum value was set'
          });
        }
        continue;
      }

      const mapped = resolveMetricTradeStat(key, role);
      if (!mapped) {
        unsupportedFilters.push({
          key,
          label: lbl,
          status: 'local_evaluation_only',
          localCheckable: true,
          reason: 'Does not map 1-to-1 to an official Trade stat ID; will be checked locally on returned results'
        });
        continue;
      }

      const valObj = {};
      if (minVal !== null) valObj.min = minVal;
      if (maxVal !== null) valObj.max = maxVal;
      const filterObj = Object.keys(valObj).length ? { id: mapped.id, value: valObj } : { id: mapped.id };
      if (isHard) {
        if (!statAndFilters.some(f => f.id === mapped.id)) {
          statAndFilters.push(filterObj);
          serverSupportedFilters.push({ key, label: `${lbl}${minVal !== null ? ` ≥ ${minVal}` : ''}`, scope: 'stat_and', status: 'supported_server_active' });
        }
      } else {
        if (!statCountFilters.some(f => f.id === mapped.id) && !statAndFilters.some(f => f.id === mapped.id)) {
          statCountFilters.push(filterObj);
          serverSupportedFilters.push({ key, label: `${lbl}${minVal !== null ? ` ≥ ${minVal}` : ''} (Preferred)`, scope: 'stat_count', status: 'supported_server_active' });
        }
      }
    }

    if (Object.keys(equipFilters).length) {
      query.filters.equipment_filters = { filters: equipFilters };
    }
    if (statAndFilters.length) {
      query.stats.push({ type: 'and', filters: statAndFilters });
    }
    if (statCountFilters.length) {
      const countMin = (effectiveIntent === 'find_target' || effectiveIntent === 'find_craft_base' || searchMode === 'budget')
        ? 1
        : Math.max(1, Math.min(statCountFilters.length, Math.ceil(statCountFilters.length * 0.5)));
      query.stats.push({ type: 'count', value: { min: countMin }, filters: statCountFilters });
    }

    const hasExactScopeLock = Boolean(query.type || query.name);
    const activeServerCriteriaCount = serverSupportedFilters.length + (isExactUniqueSearch ? 1 : 0);
    let queryRelevance = {
      level: activeServerCriteriaCount >= 2 ? 'high' : (activeServerCriteriaCount === 1 || hasExactScopeLock ? 'moderate' : 'broad_unfiltered'),
      activeServerCriteriaCount,
      warning: '',
      suggestions: []
    };
    if (activeServerCriteriaCount === 0 && !hasExactScopeLock) {
      queryRelevance.warning = 'No active BaseType or stat threshold on the server side; this search may return overly broad results.';
      if (missingValueFilters.length) {
        queryRelevance.suggestions.push(`Enter a minimum value for ${missingValueFilters[0].label} to enable server-side filtering.`);
      }
    }

    // Resolve genuine PoE2 Trade API server sort so raised budgets find stronger upgrades instead of 1 Div floor!
    const resolveSortSpec = () => {
      const hasBudget = Number(budget.amount) > 0;
      if (serverSort === 'pdps_desc') return { sort: { pdps: 'desc' }, id: 'pdps_desc', label: 'Highest Physical DPS' };
      if (serverSort === 'dps_desc') return { sort: { dps: 'desc' }, id: 'dps_desc', label: 'Highest Total DPS' };
      if (serverSort === 'price_asc') return { sort: { price: 'asc' }, id: 'price_asc', label: 'Lowest Price' };
      if (serverSort === 'price_desc') return { sort: { price: 'desc' }, id: 'price_desc', label: 'Closest to Budget (Price Desc)' };
      if (serverSort === 'ar_desc') return { sort: { ar: 'desc' }, id: 'ar_desc', label: 'Highest Armour' };
      if (serverSort === 'indexed_desc') return { sort: { indexed: 'desc' }, id: 'indexed_desc', label: 'Newest Listings' };
      // Smart 'auto' default
      if (effectiveIntent === 'find_craft_base' || searchPurpose === 'craft') {
        return { sort: { price: 'asc' }, id: 'price_asc', label: 'Cheapest Base (Price Asc)' };
      }
      if (role === 'weapon') {
        const prefersEle = Number(targetItem?.offence?.eleDps || 0) > Number(targetItem?.offence?.physDps || 0);
        return prefersEle
          ? { sort: { dps: 'desc' }, id: 'dps_desc', label: 'Smart Sort: Total DPS (High → Low)' }
          : { sort: { pdps: 'desc' }, id: 'pdps_desc', label: 'Smart Sort: Physical DPS (High → Low)' };
      }
      if (hasBudget) {
        return { sort: { price: 'desc' }, id: 'price_desc', label: 'Smart Sort: Highest Value Within Budget' };
      }
      return { sort: { price: 'asc' }, id: 'price_asc', label: 'Price (Low → High)' };
    };
    const sortSpec = resolveSortSpec();
    const sort = sortSpec.sort;
    const humanCategory = resolveHumanCategoryLabel(resolvedCategory);
    const scopeLabel = isExactUniqueSearch
      ? `${expectedUniqueName} Only`
      : (query.type
        ? `${query.type} Only`
        : (effectiveScope === 'compatible_alternatives'
          ? `Compatible Alternatives (${humanCategory})`
          : `Custom Type (${humanCategory})`));

    const targetDisplayName = isUniqueTarget ? targetItem.name : (refItem?.baseType || slotKey);
    const contextualCtaLabel = (() => {
      if (effectiveScope === 'compatible_alternatives' && effectiveIntent === 'find_target') return 'Search Compatible Alternatives';
      if (effectiveIntent === 'match_target_mods') return `Search ${targetDisplayName} (With Stats)`;
      if (effectiveIntent === 'improve_current') return `Search ${targetDisplayName} Upgrades`;
      if (effectiveIntent === 'find_craft_base') return `Search ${targetDisplayName} Bases`;
      return `Search ${targetDisplayName}`;
    })();

    const humanSummaryLines = [
      scopeLabel,
      humanCategory,
      Number(budget.amount) > 0 ? `Max ${budget.amount} ${UC.getCurrencyMeta(budget.currency).name}` : 'No Budget Limit',
      searchPurpose === 'craft' || effectiveIntent === 'find_craft_base' ? 'Craft Base Focused' : 'Ready to Equip'
    ];

    return {
      query,
      sort,
      warnings,
      queryRelevance,
      preview: {
        slotKey,
        scope: effectiveScope,
        scopeLabel,
        searchIntent: effectiveIntent,
        searchMode,
        searchPurpose,
        expectedBaseType,
        expectedUniqueName,
        isExactUniqueSearch,
        contextualCtaLabel,
        baselineMissing,
        category: resolvedCategory || '',
        humanCategory,
        humanSummaryLines,
        baseTypeLock: query.type || 'All Compatible Bases',
        uniqueLock: query.name || '',
        budget: Number(budget.amount) > 0 ? `${budget.amount} ${UC.getCurrencyMeta(budget.currency).name}` : 'Unlimited',
        hardCount: statAndFilters.length + Object.keys(equipFilters).length,
        softCount: statCountFilters.length,
        constraintReasons,
        serverSupportedFilters,
        missingValueFilters,
        statAndFilters,
        statCountFilters,
        equipFilters,
        unsupportedFilters,
        sourceRestrictionWarnings,
        duplicateStatIdsPrevented,
        serverSort: sortSpec.id,
        serverSortLabel: sortSpec.label,
        queryRelevance
      }
    };
  }

  /**
   * Generate explicit, user-confirmable broadening proposals when zero listings return.
   * NEVER alters searchScope silently without user action!
   */
  function suggestBroadeningOptions(proposal, params = {}) {
    const options = [];
    if (Number(params.budget?.amount) > 0) {
      const nextBudget = Math.ceil(Number(params.budget.amount) * 1.5);
      options.push({
        id: 'increase_budget',
        label: `Increase budget by 50% (${nextBudget} ${UC.getCurrencyMeta(params.budget.currency).name})`,
        patch: { budget: { ...params.budget, amount: nextBudget } }
      });
    }
    const checkedMods = (params.targetModifierSelections || []).filter(m => m.selected);
    if (checkedMods.some(m => m.requirementKind === 'required' || Number(m.minValue) > 0)) {
      options.push({
        id: 'relax_target_mods',
        label: 'Relax selected target mods from Required to Preferred / flexible threshold',
        patch: {
          targetModifierSelections: (params.targetModifierSelections || []).map(m => m.selected
            ? { ...m, requirementKind: 'preferred', minValue: null }
            : m)
        }
      });
    }
    if ((params.searchScope || 'exact_target') === 'exact_target') {
      options.push({
        id: 'search_alternatives',
        label: 'Search Compatible Alternative BaseTypes (exit Exact scope)',
        patch: {
          searchScope: 'compatible_alternatives',
          hardConstraints: { ...params.hardConstraints, requireBaseType: false }
        }
      });
    }
    const softList = (params.priorities || []).filter(p => p.requirementKind === 'soft');
    if (softList.length > 1) {
      options.push({
        id: 'relax_soft',
        label: `Reduce extra stat thresholds (down to ${softList.length - 1} priorities)`,
        patch: { priorities: (params.priorities || []).filter(p => p.requirementKind !== 'soft').concat(softList.slice(0, softList.length - 1)) }
      });
    }
    if (Number(params.hardConstraints?.minItemLevel) > 0) {
      options.push({
        id: 'clear_ilvl',
        label: 'Clear minimum iLvl filter',
        patch: { hardConstraints: { ...params.hardConstraints, minItemLevel: null } }
      });
    }
    return options;
  }

  return {
    METRIC_TO_TRADE_STAT,
    resolveMetricTradeStat,
    buildTargetModifierSelections,
    buildGroupedTargetModifierSelections,
    HUMAN_CATEGORY_LABELS,
    resolveHumanCategoryLabel,
    resolveSlotRole,
    getApplicableUpgradeGoals,
    suggestBuildPriorities,
    resolveEquipmentTradeCategory,
    buildUpgradeTradeProposal,
    suggestBroadeningOptions
  };
});
