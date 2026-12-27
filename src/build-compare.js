(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./upgrade-context'),
      require('./upgrade-comparison'),
      require('./upgrade-compatibility'),
      require('./item-presentation')
    );
  } else {
    root.PoeBuildCompare = factory(
      root.PoeUpgradeContext,
      root.PoeUpgradeComparison,
      root.PoeUpgradeCompatibility,
      root.PoeItemPresentation
    );
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (UC, COMP, COMPAT, IP) {
  'use strict';

  const WEAPON_PHYSICAL_DEFAULT = [
    { key: 'incPhys', label: '% Increased Physical Damage', patterns: [/increased physical damage/i] },
    { key: 'addedPhys', label: 'Flat Physical Damage', patterns: [/adds \d+.*physical damage/i] },
    { key: 'aps', label: 'Attack Speed', patterns: [/increased attack speed/i] },
    { key: 'crit', label: 'Critical Hit / Damage', patterns: [/critical (?:hit|strike) chance|critical damage bonus/i] },
    { key: 'accuracy', label: 'Accuracy Rating', patterns: [/to accuracy rating/i] },
    { key: 'skillLv', label: 'Level of Melee / Attack Skills', patterns: [/to level of all (?:melee|attack|projectile|fire|cold|lightning|chaos|physical|\w+) skills/i] }
  ];

  const WEAPON_CASTER_DEFAULT = [
    { key: 'spellDmg', label: 'Increased Spell / Elemental Damage', patterns: [/increased (?:spell|elemental|fire|cold|lightning|chaos) damage/i] },
    { key: 'castSpeed', label: 'Cast Speed', patterns: [/increased cast speed/i] },
    { key: 'skillLv', label: 'Level of Spell / All Skills', patterns: [/to level of all (?:spell|minion|fire|cold|lightning|chaos|\w+) skills/i] },
    { key: 'critSpell', label: 'Spell / Critical Chance or Damage', patterns: [/critical/i] },
    { key: 'mana', label: 'Maximum Mana / Mana Regen', patterns: [/maximum mana|mana regeneration/i] }
  ];

  function getSlotBaselineCriteria(slotKey, itemClass = '') {
    const cls = String(itemClass || '').toLowerCase();
    const s = String(slotKey || '').toLowerCase();
    const isCasterWeapon = /wand|staff|staves|sceptre/.test(cls);
    const isAttackWeapon = /sword|axe|mace|bow|crossbow|quarterst|dagger|spear|flail/.test(cls);
    if (s.startsWith('weapon') || isAttackWeapon || isCasterWeapon) {
      if (isCasterWeapon) return WEAPON_CASTER_DEFAULT;
      if (/focus|buckler|shield|targe|crest/.test(cls)) {
        return [
          { key: 'life', label: 'Maximum Life', patterns: [/maximum life/i] },
          { key: 'def', label: 'Local Defence / Block', patterns: [/armour|evasion|energy shield|chance to block/i] },
          { key: 'res', label: 'Elemental / Chaos Resistance', patterns: [/resistance/i] },
          { key: 'attr', label: 'Attributes (Str / Dex / Int)', patterns: [/to (?:strength|dexterity|intelligence|all attributes)/i] }
        ];
      }
      if (/quiver/.test(cls)) {
        return [
          { key: 'addedDmg', label: 'Flat Attack Damage', patterns: [/adds \d+.*damage to attacks/i] },
          { key: 'bowDmg', label: 'Damage with Bow Skills / Projectile Speed', patterns: [/bow skills|projectile speed|attack speed/i] },
          { key: 'crit', label: 'Critical Chance / Damage', patterns: [/critical/i] },
          { key: 'accuracy', label: 'Accuracy Rating', patterns: [/to accuracy rating/i] }
        ];
      }
      return WEAPON_PHYSICAL_DEFAULT;
    }
    if (s === 'boots') {
      return [
        { key: 'ms', label: 'Movement Speed', patterns: [/increased movement speed/i] },
        { key: 'life', label: 'Maximum Life', patterns: [/maximum life/i] },
        { key: 'fireRes', label: 'Fire Resistance', patterns: [/fire resistance|all elemental resistances/i] },
        { key: 'coldRes', label: 'Cold Resistance', patterns: [/cold resistance|all elemental resistances/i] },
        { key: 'lightRes', label: 'Lightning Resistance', patterns: [/lightning resistance|all elemental resistances/i] }
      ];
    }
    if (s === 'gloves') {
      return [
        { key: 'life', label: 'Maximum Life', patterns: [/maximum life/i] },
        { key: 'spd', label: 'Attack / Cast Speed', patterns: [/increased (?:attack|cast) speed/i] },
        { key: 'dmg', label: 'Added Attack Damage / Accuracy', patterns: [/adds \d+.*to attacks|accuracy/i] },
        { key: 'res', label: 'Elemental / Chaos Resistance', patterns: [/resistance/i] }
      ];
    }
    if (s === 'body armour' || s === 'helmet') {
      return [
        { key: 'life', label: 'Maximum Life', patterns: [/maximum life/i] },
        { key: 'def', label: 'Increased Armour / Evasion / ES', patterns: [/armour|evasion|energy shield/i] },
        { key: 'spirit', label: 'Spirit (if applicable)', patterns: [/to spirit/i] },
        { key: 'fireRes', label: 'Fire Resistance', patterns: [/fire resistance|all elemental resistances/i] },
        { key: 'coldRes', label: 'Cold Resistance', patterns: [/cold resistance|all elemental resistances/i] },
        { key: 'lightRes', label: 'Lightning Resistance', patterns: [/lightning resistance|all elemental resistances/i] }
      ];
    }
    if (s === 'amulet') {
      return [
        { key: 'life', label: 'Maximum Life', patterns: [/maximum life/i] },
        { key: 'spirit', label: 'Spirit', patterns: [/to spirit/i] },
        { key: 'skillLv', label: 'Level of All Skills', patterns: [/level of all/i] },
        { key: 'res', label: 'Resistances', patterns: [/resistance/i] },
        { key: 'attr', label: 'Attributes', patterns: [/to (?:strength|dexterity|intelligence|all attributes)/i] }
      ];
    }
    if (s.startsWith('ring') || s === 'belt') {
      return [
        { key: 'life', label: 'Maximum Life', patterns: [/maximum life/i] },
        { key: 'fireRes', label: 'Fire Resistance', patterns: [/fire resistance|all elemental resistances/i] },
        { key: 'coldRes', label: 'Cold Resistance', patterns: [/cold resistance|all elemental resistances/i] },
        { key: 'lightRes', label: 'Lightning Resistance', patterns: [/lightning resistance|all elemental resistances/i] },
        { key: 'chaosRes', label: 'Chaos Resistance', patterns: [/chaos resistance/i] }
      ];
    }
    return [
      { key: 'life', label: 'Maximum Life', patterns: [/maximum life/i] },
      { key: 'res', label: 'Resistances', patterns: [/resistance/i] }
    ];
  }

  function cleanModifierText(line) {
    return String(line || '')
      .replace(/\(\s*[+-]?\d+(?:\.\d+)?\s*-\s*[+-]?\d+(?:\.\d+)?\s*\)/g, '')
      .replace(/\s+\((?:implicit|explicit|rune|augment|crafted|fractured|desecrated|enchant|bonded)\)$/i, '')
      .trim();
  }

  function formatMetricValue(val, unit = '') {
    if (!Number.isFinite(val)) return '—';
    const rounded = Number.isInteger(val) ? String(val) : String(Number(val.toFixed(1)));
    return unit === 'DPS' ? `${rounded} DPS` : (unit === '/s' ? `${rounded}/s` : `${rounded}${unit}`);
  }

  function buildTargetSlotResolution(candNorm, activeModel = {}) {
    const primaryMap = activeModel.primaryMap || {};
    const inferredSlot = UC.inferSlotForItem(candNorm) || 'Weapon 1';
    const is2H = UC.isTwoHandedWeapon(candNorm);

    if (inferredSlot === 'Ring 1' || inferredSlot === 'Ring 2') {
      const r1 = primaryMap['Ring 1'];
      const r2 = primaryMap['Ring 2'];
      if (r1 && r2) {
        const scoreRing = tar => {
          const tn = UC.normalizeItem(tar, 'target', tar.slot || inferredSlot);
          const c = COMP.compareThreeWay(null, candNorm, tn);
          const sc = (c.effectiveCoverage?.satisfiedCount || 0) * 10 + (c.tarVsCand?.matched?.length || 0);
          return { tar, slot: tar.slot || 'Ring 1', score: sc };
        };
        const s1 = scoreRing({ ...r1, slot: 'Ring 1' });
        const s2 = scoreRing({ ...r2, slot: 'Ring 2' });
        const best = s2.score > s1.score ? s2 : s1;
        return { resolvedSlot: best.slot, buildSlotItem: best.tar };
      }
      if (r1) return { resolvedSlot: 'Ring 1', buildSlotItem: { ...r1, slot: 'Ring 1' } };
      if (r2) return { resolvedSlot: 'Ring 2', buildSlotItem: { ...r2, slot: 'Ring 2' } };
      return { resolvedSlot: 'Ring 1', buildSlotItem: null };
    }

    if (inferredSlot === 'Weapon 1' || inferredSlot === 'Weapon 2') {
      if (is2H) {
        const w1 = primaryMap['Weapon 1'];
        return { resolvedSlot: 'Weapon 1', buildSlotItem: w1 ? { ...w1, slot: 'Weapon 1' } : null };
      }
      const exact = primaryMap[inferredSlot];
      if (exact) return { resolvedSlot: inferredSlot, buildSlotItem: { ...exact, slot: inferredSlot } };
      const fallbackSlot = inferredSlot === 'Weapon 2' ? 'Weapon 1' : 'Weapon 2';
      if (primaryMap[fallbackSlot]) return { resolvedSlot: inferredSlot, buildSlotItem: { ...primaryMap[fallbackSlot], slot: fallbackSlot } };
      return { resolvedSlot: inferredSlot, buildSlotItem: null };
    }

    if (primaryMap[inferredSlot]) {
      return { resolvedSlot: inferredSlot, buildSlotItem: { ...primaryMap[inferredSlot], slot: inferredSlot } };
    }
    const pool = [...(activeModel.utility || []), ...(activeModel.jewels || [])];
    const extraMatch = pool.find(it => (UC.inferSlotForItem(it) || '').toLowerCase() === inferredSlot.toLowerCase());
    return { resolvedSlot: inferredSlot, buildSlotItem: extraMatch || null };
  }

  function compareClipboardItemToBuild(params = {}) {
    const {
      rawText = '',
      item = null,
      activeModel = {},
      customTargets = [],
      buildContext = {}
    } = params;

    const candInput = String(rawText || '').trim() || item;
    if (!candInput) throw new Error('No item data found to compare.');

    const provisionalSlot = UC.inferSlotForItem(
      typeof candInput === 'string' ? UC.parseRawItemText(candInput, 'clipboard-cand') : candInput
    ) || 'Weapon 1';
    const candNorm = UC.normalizeItem(candInput, 'candidate', provisionalSlot);
    if (!candNorm) throw new Error('Could not read item text. Keep the game in English and press Ctrl+C over the item.');

    const { resolvedSlot, buildSlotItem } = buildTargetSlotResolution(candNorm, activeModel);
    candNorm.slot = resolvedSlot;

    const tarNorm = buildSlotItem
      ? UC.normalizeItem(buildSlotItem, 'target', buildSlotItem.slot || resolvedSlot)
      : null;

    const comp = COMP.compareThreeWay(null, candNorm, tarNorm);

    const compatibility = COMPAT
      ? COMPAT.evaluateCompatibility({
          slotKey: resolvedSlot,
          searchMode: 'target',
          candidateItem: candNorm,
          comparison: comp,
          allCurrentGear: activeModel.primaryMap || {},
          buildContext
        })
      : null;

    const candCleanMods = (candNorm.mods || []).map(cleanModifierText).filter(Boolean);
    const cleanTargets = (Array.isArray(customTargets) ? customTargets : [])
      .map(s => String(s || '').trim())
      .filter(Boolean);

    const candPres = IP ? IP.resolveItemPresentation(candNorm) : { primaryName: candNorm.name || candNorm.baseType, secondaryName: candNorm.baseType };
    const tarPres = tarNorm && IP ? IP.resolveItemPresentation(tarNorm) : null;

    const metricHighlights = [];
    for (const m of (comp.metrics || [])) {
      if ((m.scope !== 'item_weapon' && m.scope !== 'item_defence') || !Number.isFinite(m.candidateValue)) continue;
      metricHighlights.push({
        key: m.key,
        label: m.label,
        unit: m.unit,
        candidateFormatted: formatMetricValue(m.candidateValue, m.unit),
        targetFormatted: Number.isFinite(m.targetValue) ? formatMetricValue(m.targetValue, m.unit) : null,
        delta: Number.isFinite(m.targetDelta) ? m.targetDelta : null
      });
    }

    // Mode A: Explicit user-entered target stats
    if (cleanTargets.length > 0) {
      const matched = [];
      const missing = [];
      for (const t of cleanTargets) {
        const rx = new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        const hit = candCleanMods.find(m => rx.test(m));
        if (hit) matched.push({ target: t, mod: hit, state: 'exact_match', detail: hit });
        else missing.push({ target: t, label: t, state: 'missing' });
      }
      const total = cleanTargets.length;
      const score = total ? Math.round((matched.length / total) * 100) : 0;
      return {
        mode: 'custom_targets',
        modeLabel: 'Custom Stat Check',
        resolvedSlot,
        candidate: candNorm,
        candidatePresentation: candPres,
        target: tarNorm,
        targetPresentation: tarPres,
        compatibility,
        metricHighlights,
        score,
        matchedCount: matched.length,
        totalCount: total,
        badgeText: `${score}% Custom Target (${matched.length}/${total})`,
        matched,
        belowTarget: [],
        missing,
        extra: candCleanMods.filter(m => !matched.some(x => x.mod === m)).map(m => ({ label: m })),
        explanation: 'Evaluated against your manually entered target stats.'
      };
    }

    // Mode B: Active Build has a real target item with modifiers in this slot
    const semanticRows = comp.semanticComparison?.rows || [];
    const targetSemanticRows = semanticRows.filter(r => r.targetValue !== null);
    const ungroupedTargetMatches = (comp.tarVsCand?.matched || []).filter(e => !e.base?.isSupported);
    const ungroupedTargetMissing = (comp.tarVsCand?.missing || []).filter(e => !e.base?.isSupported);
    const hasRealTargetMods = Boolean(
      tarNorm && !comp.targetIsCraftBase && (targetSemanticRows.length + ungroupedTargetMatches.length + ungroupedTargetMissing.length) > 0
    );

    if (hasRealTargetMods) {
      const matched = [];
      const belowTarget = [];
      const missing = [];
      const usedCandModRaw = new Set();

      for (const r of targetSemanticRows) {
        for (const c of (r.candidateContributors || [])) usedCandModRaw.add(cleanModifierText(c.raw).toLowerCase());
        const tVal = formatMetricValue(r.targetValue, r.unit);
        if (r.state === 'exceeds_target' || r.state === 'exact_match') {
          const cVal = formatMetricValue(r.candidateValue, r.unit);
          const diffSign = r.deltaVsTarget > 0 ? `+${formatMetricValue(r.deltaVsTarget, r.unit)}` : 'Equal';
          matched.push({
            label: `${r.label}: ${cVal}`,
            detail: `Target: ${tVal} (${diffSign})`,
            state: r.state
          });
        } else if (r.state === 'below_target') {
          const cVal = formatMetricValue(r.candidateValue, r.unit);
          belowTarget.push({
            label: `${r.label}: ${cVal}`,
            detail: `Target: ${tVal} (${formatMetricValue(r.deltaVsTarget, r.unit)})`,
            state: r.state
          });
        } else {
          missing.push({
            label: `${r.label} (Target: ${tVal})`,
            state: 'missing'
          });
        }
      }

      for (const u of ungroupedTargetMatches) {
        const candRaw = cleanModifierText(u.candidate?.raw || '');
        if (candRaw) usedCandModRaw.add(candRaw.toLowerCase());
        if (u.state === 'below_threshold') {
          belowTarget.push({
            label: candRaw || cleanModifierText(u.base.raw),
            detail: `Target: ${cleanModifierText(u.base.raw)}`,
            state: 'below_target'
          });
        } else {
          matched.push({
            label: candRaw || cleanModifierText(u.base.raw),
            detail: 'Matched target',
            state: 'exact_match'
          });
        }
      }

      for (const u of ungroupedTargetMissing) {
        missing.push({
          label: cleanModifierText(u.base?.raw || ''),
          state: 'missing'
        });
      }

      const extra = semanticRows
        .filter(r => r.targetValue === null && r.candidateValue !== null)
        .map(r => {
          for (const c of (r.candidateContributors || [])) usedCandModRaw.add(cleanModifierText(c.raw).toLowerCase());
          return { label: `${r.label}: ${formatMetricValue(r.candidateValue, r.unit)}` };
        });

      for (const rawMod of candCleanMods) {
        if (!usedCandModRaw.has(rawMod.toLowerCase())) {
          extra.push({ label: rawMod });
        }
      }

      const totalCount = matched.length + belowTarget.length + missing.length;
      const weightedScore = totalCount > 0
        ? Math.round(((matched.length + belowTarget.length * 0.5) / totalCount) * 100)
        : 0;

      return {
        mode: 'target_item',
        modeLabel: 'Build Target Item Comparison',
        resolvedSlot,
        candidate: candNorm,
        candidatePresentation: candPres,
        target: tarNorm,
        targetPresentation: tarPres,
        compatibility,
        metricHighlights,
        score: weightedScore,
        matchedCount: matched.length,
        belowCount: belowTarget.length,
        totalCount,
        badgeText: `${weightedScore}% Build Match (${matched.length}/${totalCount})`,
        matched,
        belowTarget,
        missing,
        extra,
        explanation: belowTarget.length
          ? `${matched.length} target stats met, ${belowTarget.length} below target, ${missing.length} missing.`
          : `${matched.length}/${totalCount} target stats matched.`
      };
    }

    // Mode C: Craft Base target or empty build slot -> slot-appropriate PoE2 criteria (never armour resistances on a sword!)
    const slotCriteria = getSlotBaselineCriteria(resolvedSlot, candNorm.itemClass);
    const matched = [];
    const missing = [];
    const usedCandMods = new Set();

    for (const c of slotCriteria) {
      const hit = candCleanMods.find(m => c.patterns.some(rx => rx.test(m)));
      if (hit) {
        usedCandMods.add(hit.toLowerCase());
        matched.push({ label: `${c.label}: ${hit}`, state: 'exact_match' });
      } else {
        missing.push({ label: c.label, state: 'missing' });
      }
    }
    const extra = candCleanMods
      .filter(m => !usedCandMods.has(m.toLowerCase()))
      .map(m => ({ label: m }));
    const total = slotCriteria.length;
    const score = total ? Math.round((matched.length / total) * 100) : 0;

    return {
      mode: 'slot_baseline',
      modeLabel: tarNorm ? 'Craft Base (Slot Criteria)' : 'Slot Criteria (Empty Target)',
      resolvedSlot,
      candidate: candNorm,
      candidatePresentation: candPres,
      target: tarNorm,
      targetPresentation: tarPres,
      compatibility,
      metricHighlights,
      score,
      matchedCount: matched.length,
      belowCount: 0,
      totalCount: total,
      badgeText: `${score}% Slot Match (${matched.length}/${total})`,
      matched,
      belowTarget: [],
      missing,
      extra,
      explanation: tarNorm
        ? `${tarPres?.primaryName || resolvedSlot} in the build is a Craft Base (no modifier lines); evaluated using ${resolvedSlot} slot criteria.`
        : `No target item defined for ${resolvedSlot} in this build; evaluated using ${resolvedSlot} slot criteria.`
    };
  }

  return {
    getSlotBaselineCriteria,
    buildTargetSlotResolution,
    compareClipboardItemToBuild
  };
});
