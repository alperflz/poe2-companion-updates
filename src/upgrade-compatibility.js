(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./upgrade-context'), require('./upgrade-comparison'));
  } else {
    root.PoeUpgradeCompatibility = factory(root.PoeUpgradeContext, root.PoeUpgradeComparison);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (UC, CMP) {
  'use strict';

  const OFFHAND_SHIELD_CLASSES = new Set(['Shields', 'Bucklers', 'Crest Shields', 'Targes', 'Tower Shields']);
  const TWO_HAND_MARTIAL_RE = /^(?:Two Hand Swords|Two Hand Axes|Two Hand Maces)$/i;
  const BOW_CROSSBOW_QUIVER_COMPAT = { Bows: 'Quivers' };

  function pushUnique(arr, entry) {
    if (!entry) return;
    const dedupKey = String(entry.code || entry.key || entry.label || '').toLowerCase();
    if (!dedupKey || arr.some(x => String(x.code || x.key || x.label || '').toLowerCase() === dedupKey)) return;
    arr.push(entry);
  }

  function hasGiantsBlood(buildContext = {}) {
    const ks = (buildContext.keystones || []).map(k => String(k || '').toLowerCase());
    if (ks.some(k => k.includes("giant's blood") || k.includes('giants blood'))) return true;
    const rawPassives = String(buildContext.passivesText || '').toLowerCase();
    return rawPassives.includes("giant's blood");
  }

  function extractAllocatedPassiveNames(item) {
    const out = [];
    for (const grp of ['enchant', 'implicit', 'explicit']) {
      for (const line of (item?.modifiers?.[grp] || [])) {
        const m = String(line || '').match(/^Allocates\s+([A-Za-z0-9' -]+)$/i);
        if (m) out.push(m[1].trim());
      }
    }
    return [...new Set(out)];
  }

  /**
   * Evaluate Main-hand / Off-hand weapon pairing for a specific gear context (current OR target).
   */
  function evaluateWeaponPairing(slotKey, candidateItem, candClass, giantsBlood, gearMap = {}) {
    const conflicts = [];
    const warnings = [];
    if (!candidateItem || !candClass) return { conflicts, warnings };

    if (slotKey === 'Weapon 1' && UC.isTwoHandedWeapon(candidateItem) && gearMap['Weapon 2']) {
      const w2 = gearMap['Weapon 2'];
      const w2Cls = String(w2.itemClass || UC.inferItemClass(w2.baseType, 'Weapon 2'));
      const allowedOffhand =
        (BOW_CROSSBOW_QUIVER_COMPAT[candClass] === w2Cls)
        || (giantsBlood && TWO_HAND_MARTIAL_RE.test(candClass) && (OFFHAND_SHIELD_CLASSES.has(w2Cls) || TWO_HAND_MARTIAL_RE.test(w2Cls)));
      if (!allowedOffhand) {
        pushUnique(warnings, {
          code: '2h_displaces_offhand',
          label: 'Off-Hand Slot Disabled',
          detail: `Equipping a two-handed ${candClass || 'weapon'} (${candidateItem.baseType}) will unequip ${w2.baseType || 'Off-Hand'}.`
        });
      }
    }

    if (slotKey === 'Weapon 2' && gearMap['Weapon 1'] && UC.isTwoHandedWeapon(gearMap['Weapon 1'])) {
      const w1 = gearMap['Weapon 1'];
      const w1Cls = String(w1.itemClass || UC.inferItemClass(w1.baseType, 'Weapon 1'));
      const allowed =
        (BOW_CROSSBOW_QUIVER_COMPAT[w1Cls] === candClass)
        || (giantsBlood && TWO_HAND_MARTIAL_RE.test(w1Cls) && (OFFHAND_SHIELD_CLASSES.has(candClass) || TWO_HAND_MARTIAL_RE.test(candClass)));
      if (!allowed) {
        pushUnique(conflicts, {
          code: '2h_blocks_offhand',
          label: 'Main Hand is Two-Handed',
          detail: `Cannot use ${candClass || 'this off-hand'} while ${w1.baseType || w1Cls} is equipped in Main Hand${OFFHAND_SHIELD_CLASSES.has(candClass) || TWO_HAND_MARTIAL_RE.test(candClass) ? " (Giant's Blood keystone is not active)" : ''}.`
        });
      }
    }
    return { conflicts, warnings };
  }

  /**
   * Evaluate equippability, slot compatibility, separate Current vs Target compatibility,
   * protected stats, and cross-slot attribute/resistance risks without duplicating warnings.
   */
  function evaluateCompatibility(params = {}) {
    const {
      slotKey,
      searchMode = 'target',
      currentItem,
      candidateItem,
      comparison,
      allCurrentGear = {},
      characterContext = {},
      hardConstraints = {},
      buildContext = {}
    } = params;

    const conflicts = [];
    const warnings = [];
    const protectedViolations = [];
    const infoNotes = [];

    if (!candidateItem) {
      return {
        state: 'cannot_verify',
        stateLabel: 'Cannot Verify',
        currentCompatibility: { state: 'unknown', stateLabel: 'Unknown', conflicts: [], warnings: [] },
        targetCompatibility: { state: 'unknown', stateLabel: 'Unknown', conflicts: [], warnings: [] },
        conflicts,
        warnings,
        protectedViolations,
        infoNotes: ['No candidate item data.'],
        deltas: {}
      };
    }

    const slotDef = UC.ALL_SLOTS.find(s => s.key === slotKey);
    const candClass = String(candidateItem.itemClass || UC.inferItemClass(candidateItem.baseType, slotKey)).trim();
    const giantsBlood = hasGiantsBlood(buildContext);

    // 1. Intrinsic Slot & Item Class Compatibility
    if (slotDef && candClass) {
      const okGiantsBloodDual = slotKey === 'Weapon 2' && giantsBlood && TWO_HAND_MARTIAL_RE.test(candClass);
      const okClass = okGiantsBloodDual || slotDef.itemClasses.some(c => c.toLowerCase() === candClass.toLowerCase());
      if (!okClass) {
        pushUnique(conflicts, {
          code: 'wrong_slot_class',
          label: `Class Mismatch (${candClass} → ${slotDef.label})`,
          detail: `"${candidateItem.baseType || candidateItem.name}" (${candClass}) cannot be equipped in the ${slotDef.label} slot.`
        });
      }
    } else if (!candClass) {
      pushUnique(warnings, {
        code: 'unknown_class',
        label: 'Item Class Unverified',
        detail: 'Candidate item is missing itemClass information.'
      });
    }

    // 2. Separate Current Gear Compatibility vs Target Build Compatibility (never conflate!)
    const hasAnyCurrentGear = Boolean(currentItem || Object.values(allCurrentGear || {}).some(Boolean));
    const currentPairing = hasAnyCurrentGear
      ? evaluateWeaponPairing(slotKey, candidateItem, candClass, giantsBlood, allCurrentGear)
      : { conflicts: [], warnings: [] };

    const targetMap = buildContext.targetPrimaryMap || {};
    const hasAnyTargetGear = Boolean(Object.values(targetMap).some(Boolean));
    // If target build itself explicitly equips Weapon 1 2H + Weapon 2 (2H or Shield), treat target configuration as valid Giant's Blood setup
    const targetImpliesGiantsBlood = giantsBlood
      || (targetMap['Weapon 1'] && UC.isTwoHandedWeapon(targetMap['Weapon 1']) && targetMap['Weapon 2']
        && (TWO_HAND_MARTIAL_RE.test(targetMap['Weapon 2'].itemClass || '') || OFFHAND_SHIELD_CLASSES.has(targetMap['Weapon 2'].itemClass || '')));
    const targetPairing = hasAnyTargetGear
      ? evaluateWeaponPairing(slotKey, candidateItem, candClass, targetImpliesGiantsBlood, targetMap)
      : { conflicts: [], warnings: [] };

    for (const c of currentPairing.conflicts) pushUnique(conflicts, c);
    for (const w of currentPairing.warnings) pushUnique(warnings, w);

    // Only enforce Target Build weapon pairing as a hard conflict when in Target Match mode OR if Target has no ambiguity;
    // when Current Gear is empty and user searches Off-Hand in Budget/Custom mode, report Target conflict transparently as a warning!
    if (searchMode === 'target' || !hasAnyCurrentGear) {
      if (searchMode === 'target') {
        for (const c of targetPairing.conflicts) pushUnique(conflicts, c);
      } else {
        for (const c of targetPairing.conflicts) {
          pushUnique(warnings, { ...c, label: `Target Build Conflict: ${c.label}` });
        }
      }
    }
    for (const w of targetPairing.warnings) pushUnique(warnings, w);

    // 3. Hard Constraints: BaseType / Unique Identity / Corrupted
    if (hardConstraints.requireBaseType && hardConstraints.requiredBaseType) {
      if (String(candidateItem.baseType || '').toLowerCase() !== String(hardConstraints.requiredBaseType).toLowerCase()) {
        pushUnique(conflicts, {
          code: 'basetype_mismatch',
          label: 'Base Type Mismatch',
          detail: `Required BaseType "${hardConstraints.requiredBaseType}", candidate is "${candidateItem.baseType}".`
        });
      }
    }
    if (hardConstraints.requiredUniqueName) {
      if (String(candidateItem.name || '').toLowerCase() !== String(hardConstraints.requiredUniqueName).toLowerCase()) {
        pushUnique(conflicts, {
          code: 'unique_mismatch',
          label: 'Required Unique Mismatch',
          detail: `Expected "${hardConstraints.requiredUniqueName}".`
        });
      }
    }
    if (hardConstraints.corrupted === 'false' && candidateItem.flags?.corrupted) {
      pushUnique(conflicts, {
        code: 'corrupted_blocked',
        label: 'Corrupted Restricted',
        detail: 'Search criteria only allow non-Corrupted items.'
      });
    } else if (hardConstraints.corrupted === 'true' && !candidateItem.flags?.corrupted) {
      pushUnique(conflicts, {
        code: 'uncorrupted_blocked',
        label: 'Corrupted Required',
        detail: 'Search criteria require a Corrupted item.'
      });
    }

    // 4. Character Level & Attribute Requirements
    const charLevel = Number(characterContext.level || 0);
    const hasExactStats = Boolean(
      Number.isFinite(characterContext.str)
      && Number.isFinite(characterContext.dex)
      && Number.isFinite(characterContext.int)
    );

    if (candidateItem.levelReq > 0 && charLevel > 0 && candidateItem.levelReq > charLevel) {
      pushUnique(conflicts, {
        code: 'req_level',
        label: `Insufficient Level (Lv ${candidateItem.levelReq})`,
        detail: `Character level (${charLevel}) is below this item's required level of ${candidateItem.levelReq}.`
      });
    }
    if (hardConstraints.maxReqLevel > 0 && candidateItem.levelReq > hardConstraints.maxReqLevel) {
      pushUnique(conflicts, {
        code: 'max_req_level',
        label: `Max Level Exceeded (Lv ${candidateItem.levelReq} > ${hardConstraints.maxReqLevel})`,
        detail: 'Selected maximum level requirement exceeded.'
      });
    }

    const reqAttrs = [
      ['str', 'Strength', candidateItem.requirements?.str],
      ['dex', 'Dexterity', candidateItem.requirements?.dex],
      ['int', 'Intelligence', candidateItem.requirements?.int]
    ];
    for (const [k, label, reqVal] of reqAttrs) {
      if (!reqVal) continue;
      if (hasExactStats && characterContext[k] < reqVal) {
        pushUnique(conflicts, {
          code: `req_${k}`,
          label: `Insufficient ${label} (${characterContext[k]} / ${reqVal})`,
          detail: `${label} requirement exceeds character total.`
        });
      }
    }

    // 5. Indirect Cross-Slot Attribute Loss Check
    const metricMap = new Map((comparison?.metrics || []).map(m => [m.key, m]));
    for (const [k, label] of [['str', 'Strength'], ['dex', 'Dexterity'], ['int', 'Intelligence']]) {
      const m = metricMap.get(k);
      if (m && Number.isFinite(m.delta) && m.delta < 0) {
        if (hasExactStats) {
          const remaining = characterContext[k] + m.delta;
          const highestOtherReq = Math.max(0, ...Object.entries(allCurrentGear)
            .filter(([sk, it]) => sk !== slotKey && it?.requirements?.[k] > 0)
            .map(([, it]) => it.requirements[k]));
          const candReq = candidateItem.requirements?.[k] || 0;
          const maxNeeded = Math.max(highestOtherReq, candReq);
          if (maxNeeded > 0 && remaining < maxNeeded) {
            pushUnique(conflicts, {
              code: `indirect_attr_${k}`,
              label: `${label} Loss Locks Equipment`,
              detail: `${m.delta} ${label} change drops total to ${remaining} (at least ${maxNeeded} needed).`
            });
          } else {
            pushUnique(warnings, {
              code: `attr_drop_${k}`,
              label: `${m.delta} ${label} Loss`,
              detail: 'May affect other equipment and skill gem requirements.'
            });
          }
        } else {
          pushUnique(warnings, {
            code: `attr_drop_${k}`,
            label: `${m.delta} ${label} Loss`,
            detail: 'Gem/equipment lock could not be verified without total character attribute data.'
          });
        }
      }
    }

    // 6. Resistance & Spirit Item-Level Delta (NEVER fake cap predictions without full char sheet!)
    const deltas = {};
    for (const rk of ['fireRes', 'coldRes', 'lightningRes', 'chaosRes', 'spirit']) {
      const m = metricMap.get(rk);
      if (m && Number.isFinite(m.delta)) deltas[rk] = m.delta;
    }
    if ((deltas.fireRes < 0) || (deltas.coldRes < 0) || (deltas.lightningRes < 0) || (deltas.chaosRes < 0)) {
      const lostList = ['fireRes', 'coldRes', 'lightningRes', 'chaosRes']
        .filter(k => (deltas[k] || 0) < 0)
        .map(k => `${CMP.METRIC_DEFS[k].label} (${deltas[k]}%)`);
      pushUnique(warnings, {
        code: 'res_loss',
        label: `Resistance Loss Risk: ${lostList.join(', ')}`,
        detail: 'Only item-level resistance delta is shown; full character cap calculation requires character data.'
      });
    }
    if ((deltas.spirit || 0) < 0) {
      pushUnique(warnings, {
        code: 'spirit_loss',
        label: `Spirit Decreasing (${deltas.spirit})`,
        detail: 'Active Spirit gem reservations may be affected by this drop.'
      });
    }

    // 7. Item-Granted Passive Loss (Anoint)
    if (currentItem) {
      const curGranted = extractAllocatedPassiveNames(currentItem);
      const candGranted = new Set(extractAllocatedPassiveNames(candidateItem).map(x => x.toLowerCase()));
      for (const pName of curGranted) {
        if (!candGranted.has(pName.toLowerCase())) {
          pushUnique(warnings, {
            code: 'lost_anoint',
            label: `Item-Granted Passive Loss: ${pName}`,
            detail: `The "Allocates ${pName}" effect on the current item is missing from the candidate.`
          });
        }
      }
    }

    // 8. Protected Stat Threshold Checks
    const candMetrics = comparison?.profiles?.candidate?.metrics || {};
    for (const prot of (hardConstraints.protectedStats || [])) {
      if (!prot || !prot.key || !Number.isFinite(Number(prot.min))) continue;
      const minNeed = Number(prot.min);
      const candVal = candMetrics[prot.key];
      const def = CMP.METRIC_DEFS[prot.key];
      if (!Number.isFinite(candVal)) {
        pushUnique(protectedViolations, {
          key: prot.key,
          code: `prot_${prot.key}`,
          label: `${prot.label || def?.label || prot.key} ≥ ${minNeed}`,
          actual: null,
          min: minNeed,
          reason: 'Candidate item lacks this stat or it could not be measured.'
        });
      } else if (def?.higherIsBetter === false ? candVal > minNeed : candVal < minNeed) {
        pushUnique(protectedViolations, {
          key: prot.key,
          code: `prot_${prot.key}`,
          label: `${prot.label || def?.label || prot.key} (${candVal} < ${minNeed})`,
          actual: candVal,
          min: minNeed,
          reason: `Below protected minimum threshold (${minNeed}).`
        });
      }
    }

    // 9. Explicit Separate Compatibility States
    const hasMissingCharContext = !charLevel || !hasExactStats;
    const hasUnsupported = (comparison?.unverified?.length || 0) > 0;

    const currentCompatibility = !hasAnyCurrentGear
      ? {
          state: 'unknown',
          stateLabel: 'Unknown (No Current Gear)',
          conflicts: [],
          warnings: []
        }
      : {
          state: currentPairing.conflicts.length > 0 ? 'known_conflict' : (hasMissingCharContext ? 'partially_verified' : 'verified_compatible'),
          stateLabel: currentPairing.conflicts.length > 0 ? 'Conflicts with Current Gear' : (hasMissingCharContext ? 'Partially Verified' : 'Compatible with Current Gear'),
          conflicts: currentPairing.conflicts,
          warnings: currentPairing.warnings
        };

    const targetCompatibility = !hasAnyTargetGear
      ? { state: 'no_target', stateLabel: 'No Target Defined', conflicts: [], warnings: [] }
      : {
          state: targetPairing.conflicts.length > 0 ? 'known_conflict' : 'verified_compatible',
          stateLabel: targetPairing.conflicts.length > 0 ? 'Conflicts with Target Build' : 'Compatible with Target Build',
          conflicts: targetPairing.conflicts,
          warnings: targetPairing.warnings
        };

    let state = 'verified_compatible';
    let stateLabel = 'Verified Compatible';

    if (conflicts.length > 0 || protectedViolations.length > 0) {
      state = 'known_conflict';
      stateLabel = 'Known Conflict / Violation';
    } else if (!candClass) {
      state = 'cannot_verify';
      stateLabel = 'Cannot Verify';
    } else if (hasMissingCharContext || !hasAnyCurrentGear || hasUnsupported || warnings.length > 0) {
      state = 'partially_verified';
      stateLabel = !hasAnyCurrentGear ? 'Current Character Unknown (Target/Slot Compatible)' : 'Partially Verified';
      if (hasMissingCharContext) {
        infoNotes.push('Character requirements were partially verified because full character level/attribute profile is missing.');
      }
    }

    return {
      state,
      stateLabel,
      currentCompatibility,
      targetCompatibility,
      conflicts,
      warnings,
      protectedViolations,
      infoNotes,
      deltas
    };
  }

  return {
    hasGiantsBlood,
    extractAllocatedPassiveNames,
    evaluateWeaponPairing,
    evaluateCompatibility
  };
});
