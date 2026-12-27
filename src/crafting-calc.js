(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./crafting-data'), require('./crafting-core'));
  } else {
    root.PoeCraftingCalc = factory(root.PoeCraftingData, root.PoeCraftingCore);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Data, Core) {
  'use strict';

  function pickLang(opts) {
    if (opts && opts.lang) return opts.lang === 'tr' ? 'tr' : 'en';
    try {
      if (typeof globalThis !== 'undefined' && globalThis.PoeI18n?.getLanguage?.() === 'tr') return 'tr';
    } catch {}
    return 'en';
  }
  const L = (lang, en, tr) => (lang === 'tr' ? tr : en);

  function localizedCalcType(type, lang) {
    const map = {
      'Exact Calculation': L(lang, 'Exact Calculation', 'Kesin Hesaplama'),
      'Estimated Calculation': L(lang, 'Estimated Calculation', 'Tahmini Hesaplama'),
      'Qualitative Analysis': L(lang, 'Qualitative Analysis', 'Nitel Analiz'),
      'Unavailable': L(lang, 'Unavailable', 'Uygulanamaz')
    };
    return map[type] || type;
  }

  function formatSmartCurrencyCost(exaltedAmount, priceMapOrRatios = null, lang = 'en') {
    if (exaltedAmount === null || exaltedAmount === undefined || !Number.isFinite(Number(exaltedAmount))) return '—';
    const ex = Number(exaltedAmount);
    const divRate = Number(priceMapOrRatios?.divineExalted || priceMapOrRatios?.divine) || 340;
    const chaosRate = Number(priceMapOrRatios?.chaosExalted || priceMapOrRatios?.chaos) || 14;
    if (ex >= divRate) {
      const divs = (ex / divRate).toFixed(2);
      return `${divs} Div (~${Math.round(ex)} Ex)`;
    }
    if (chaosRate > 1.2 && ex >= chaosRate * 1.5) {
      const ch = (ex / chaosRate).toFixed(1).replace(/\.0$/, '');
      const exStr = ex >= 10 ? Math.round(ex) : ex.toFixed(1);
      return `${ch} Chaos (${exStr} Ex)`;
    }
    if (ex >= 10) return `${Math.round(ex)} Ex`;
    if (ex >= 1) return `${Number(ex.toFixed(1))} Ex`;
    return `${Number(ex.toFixed(2))} Ex`;
  }

  function formatStepMaterialSummary(currencyId, omens = [], priceMap = {}, lang = 'en') {
    const allMats = [
      ...(Data.CURRENCIES || []),
      ...(Data.ESSENCES || []),
      ...(Data.DESECRATION_MATERIALS || []),
      ...(Data.SPECIAL_MATERIALS || []),
      ...(Data.OMENS || [])
    ];
    const parts = [];
    const curObj = allMats.find(x => x.id === currencyId);
    const curPrice = priceMap[currencyId];
    parts.push({
      id: currencyId,
      qty: 1,
      name: curObj?.name || currencyId,
      priceEx: curPrice !== undefined && curPrice !== null ? Number(curPrice) : null
    });
    for (const om of (omens || [])) {
      const oid = typeof om === 'string' ? om : om?.id;
      const omObj = allMats.find(x => x.id === oid);
      const omPrice = priceMap[oid];
      parts.push({
        id: oid,
        qty: 1,
        name: omObj?.name || oid,
        priceEx: omPrice !== undefined && omPrice !== null ? Number(omPrice) : null
      });
    }
    const text = parts
      .map(p => `${p.qty}× ${p.name}${p.priceEx != null ? ` (${formatSmartCurrencyCost(p.priceEx, priceMap, lang)})` : ''}`)
      .join(' + ');
    return { parts, text };
  }

  function mulberry32(seed) {
    let a = (Number(seed) || 1337) >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function cloneState(s) {
    return JSON.parse(JSON.stringify(s));
  }

  function formatModWithRoll(fam, tierObj, rand) {
    const rolls = (tierObj.rolls || []).map(([minR, maxR]) => {
      const decimals = Number.isInteger(minR) && Number.isInteger(maxR) ? 0 : 1;
      const val = minR + (maxR - minR) * rand();
      return decimals === 0 ? Math.round(val) : Number(val.toFixed(1));
    });
    let idx = 0;
    const txt = tierObj.template.replace(/#/g, () => {
      const v = rolls[idx] ?? rolls[0] ?? 10;
      idx++;
      return String(v);
    });
    return {
      id: `mod_${Math.random().toString(36).slice(2, 8)}_${Date.now().toString(36).slice(-3)}`,
      rawText: txt,
      text: txt,
      values: rolls,
      affixType: fam.affixType,
      familyId: fam.familyId,
      modGroup: fam.modGroup,
      tier: `T${tierObj.tier}`,
      tierNum: tierObj.tier,
      modLevel: tierObj.modLevel,
      minIlvl: tierObj.minIlvl,
      rollRanges: tierObj.rolls || [],
      tags: [...(fam.tags || [])],
      scope: fam.scope || 'unknown',
      isHybrid: Boolean(fam.isHybrid),
      origin: fam.origin || 'Explicit',
      fractured: false,
      desecrated: fam.origin === 'Desecrated',
      unrevealed: false,
      plannerTag: 'keep_unset',
      verificationStatus: fam.weightStatus === 'Verified' ? 'Verified' : 'Estimated'
    };
  }

  function pickWeighted(candidates, rand) {
    if (!candidates.length) return null;
    const weights = candidates.map(c => (Number(c.weight) > 0 ? Number(c.weight) : 500));
    const total = weights.reduce((a, b) => a + b, 0);
    let r = rand() * total;
    for (let i = 0; i < candidates.length; i++) {
      r -= weights[i];
      if (r <= 0) return candidates[i];
    }
    return candidates[candidates.length - 1];
  }

  function buildCandidateModPool(itemState, options = {}) {
    const pool = Core.computeModifierPool(itemState, {
      minModLevel: options.minModLevel || 1,
      affixType: options.affixType || 'any',
      homogeniseTags: Boolean(options.homogeniseTags),
      showIncompatible: false
    }).filter(m => m.status === 'eligible' && m.eligibleTiers.length > 0);
    return pool;
  }

  function targetMatchesMod(mod, targets = []) {
    if (!mod || !targets.length) return false;
    return targets.some(t => {
      if (!t) return false;
      if (t.familyId && mod.familyId !== t.familyId) return false;
      if (t.modGroup && mod.modGroup !== t.modGroup && !t.familyId) return false;
      if (t.maxTierNum && (!mod.tierNum || mod.tierNum > Number(t.maxTierNum))) return false;
      if (t.minValue && (!mod.values?.length || mod.values[0] < Number(t.minValue))) return false;
      return true;
    });
  }

  function targetsSatisfiedOnItem(itemState, targets = [], mode = 'all') {
    if (!targets.length) return true;
    const mods = Core.getAllExplicitMods(itemState);
    if (mode === 'any') return targets.some(t => mods.some(m => targetMatchesMod(m, [t])));
    return targets.every(t => mods.some(m => targetMatchesMod(m, [t])));
  }

  function calculateOperationProbability(itemState, currencyOrOp, omens = [], targets = [], opts = {}) {
    const evalRes = Core.evaluateOperation(itemState, currencyOrOp, omens);
    if (evalRes.eligibility === 'invalid' || evalRes.eligibility === 'missing_info') {
      return {
        eligible: false,
        calculationType: 'Unavailable',
        pTargetLands: 0,
        pProtectedSurvive: 1,
        pBothSuccess: 0,
        pBrickOrUnwanted: 0,
        poolSize: 0,
        weightCoverage: 'Unknown',
        reason: evalRes.reason
      };
    }

    const cur = evalRes.operation;
    const omObjs = evalRes.omens || [];
    const homogenise = omObjs.some(o => o.tagMatchExisting);
    const addSide = omObjs.find(o => o.restrictAffixAdd)?.restrictAffixAdd || 'any';
    const remPool = evalRes.removalPool || [];
    const keepAtRisk = evalRes.protectedAtRisk || [];

    // Removal stage probability
    let pProtectedSurvive = 1;
    let avgRemovedModWeightStates = [cloneState(itemState)];
    if (cur.removeCount > 0 && remPool.length > 0) {
      const safeRemovals = remPool.filter(m => m.plannerTag !== 'keep');
      pProtectedSurvive = safeRemovals.length / remPool.length;
      avgRemovedModWeightStates = remPool.slice(0, 6).map(rm => {
        const next = cloneState(itemState);
        next.prefixes = next.prefixes.filter(m => m.id !== rm.id);
        next.suffixes = next.suffixes.filter(m => m.id !== rm.id);
        next.unclassifiedMods = next.unclassifiedMods.filter(m => m.id !== rm.id);
        return Core.recomputeSlotCapacities(next);
      });
    }

    if (cur.addCount <= 0 && cur.family !== 'essence') {
      return {
        eligible: true,
        calculationType: cur.family === 'fracture' ? 'Exact Calculation' : (cur.verificationStatus === 'Partial' ? 'Qualitative Analysis' : 'Exact Calculation'),
        pTargetLands: cur.family === 'fracture' ? (1 / Math.max(1, Core.getAllExplicitMods(itemState).length)) : 1,
        pProtectedSurvive,
        pBothSuccess: pProtectedSurvive,
        pBrickOrUnwanted: 1 - pProtectedSurvive,
        poolSize: remPool.length,
        weightCoverage: 'Verified',
        reason: evalRes.reason
      };
    }

    // Addition stage computed AFTER removal stage state transitions (never before Chaos removes!)
    let sumProbTarget = 0;
    let poolSizeSum = 0;
    let unknownWeightFound = false;

    for (const postRemState of avgRemovedModWeightStates) {
      const pool = buildCandidateModPool(postRemState, {
        minModLevel: cur.minModLevel || 1,
        affixType: addSide,
        homogeniseTags: homogenise
      });
      poolSizeSum += pool.length;
      if (!pool.length) continue;

      let totalW = 0;
      let targetW = 0;
      for (const fam of pool) {
        if (fam.weightStatus !== 'Verified') unknownWeightFound = fam.weightStatus;
        const eligTiers = fam.eligibleTiers || [];
        const tierRatio = targets.length
          ? eligTiers.filter(t => {
              const fakeMod = { familyId: fam.familyId, modGroup: fam.modGroup, tierNum: t.tier, values: [t.rolls?.[0]?.[1] ?? 0] };
              return targetMatchesMod(fakeMod, targets);
            }).length / Math.max(1, eligTiers.length)
          : 0;
        const w = Number(fam.weight) > 0 ? Number(fam.weight) : 500;
        totalW += w;
        if (targets.some(t => (!t.familyId || t.familyId === fam.familyId) && (!t.modGroup || t.modGroup === fam.modGroup))) {
          targetW += w * (tierRatio > 0 ? tierRatio : (targets.some(t => !t.maxTierNum && !t.minValue) ? 1 : 0));
        }
      }
      const pOne = totalW > 0 ? (targetW / totalW) : 0;
      const adds = omObjs.some(o => o.addCountOverride) ? Math.min(2, postRemState.openTotalSlots || 1) : Math.min(cur.addCount || 1, Math.max(1, postRemState.openTotalSlots || 1));
      const pLandHere = adds > 1 ? (1 - Math.pow(1 - pOne, adds)) : pOne;
      sumProbTarget += pLandHere;
    }

    const pTargetLands = targets.length ? (sumProbTarget / Math.max(1, avgRemovedModWeightStates.length)) : 1;
    const pBothSuccess = pTargetLands * pProtectedSurvive;
    const pBrickOrUnwanted = Math.max(0, 1 - pProtectedSurvive);
    const calculationType = unknownWeightFound === 'Unknown'
      ? 'Qualitative Analysis'
      : (unknownWeightFound === 'Estimated' ? 'Estimated Calculation' : 'Exact Calculation');

    return {
      eligible: true,
      calculationType,
      pTargetLands: Number(pTargetLands.toFixed(6)),
      pProtectedSurvive: Number(pProtectedSurvive.toFixed(6)),
      pBothSuccess: Number(pBothSuccess.toFixed(6)),
      pBrickOrUnwanted: Number(pBrickOrUnwanted.toFixed(6)),
      poolSize: Math.round(poolSizeSum / Math.max(1, avgRemovedModWeightStates.length)),
      weightCoverage: unknownWeightFound || 'Verified',
      protectedAtRisk: keepAtRisk.map(m => m.text),
      reason: evalRes.reason
    };
  }

  function executeOperation(itemState, currencyOrOp, omens = [], opts = {}) {
    const rand = opts.rand || mulberry32(opts.seed || Date.now());
    const evalRes = opts.isEssence
      ? Core.evaluateEssence(itemState, currencyOrOp, omens)
      : (opts.isDesecration ? Core.evaluateDesecration(itemState, currencyOrOp, omens) : Core.evaluateOperation(itemState, currencyOrOp, omens));

    if (evalRes.eligibility === 'invalid' || evalRes.eligibility === 'missing_info') {
      return { ok: false, reason: evalRes.reason, before: itemState, after: itemState, removedMods: [], addedMods: [], protectedLost: [], stateChanges: [] };
    }

    const before = cloneState(itemState);
    const after = cloneState(itemState);
    const removedMods = [];
    const addedMods = [];
    const stateChanges = [];
    const omObjs = evalRes.omens || [];
    const remSide = omObjs.find(o => o.restrictAffixRemove)?.restrictAffixRemove || 'any';
    const addSide = omObjs.find(o => o.restrictAffixAdd)?.restrictAffixAdd || 'any';
    const homogenise = omObjs.some(o => o.tagMatchExisting);

    if (opts.isEssence) {
      const ess = evalRes.essence;
      if (ess.mode === 'replace_rare') {
        const remPool = evalRes.removalPool || [];
        const pickedRem = remPool[Math.floor(rand() * remPool.length)];
        if (pickedRem) {
          removedMods.push(pickedRem);
          after.prefixes = after.prefixes.filter(m => m.id !== pickedRem.id);
          after.suffixes = after.suffixes.filter(m => m.id !== pickedRem.id);
          after.unclassifiedMods = after.unclassifiedMods.filter(m => m.id !== pickedRem.id);
        }
      } else {
        after.rarity = 'rare';
        stateChanges.push('Rarity -> Rare');
      }
      Core.recomputeSlotCapacities(after);
      const fam = Data.MODIFIER_FAMILIES.find(f => f.familyId === ess.guaranteedFamily)
        || { familyId: ess.guaranteedFamily, name: ess.name, affixType: ess.affixType, modGroup: ess.modGroup, tags: [], origin: 'Essence', tiers: [{ tier: 1, modLevel: 70, minIlvl: 1, rolls: [[15, 25]], template: `${ess.name} Guaranteed Mod` }] };
      const tierObj = ess.tier === 'Perfect' ? fam.tiers[0] : (fam.tiers[Math.min(2, fam.tiers.length - 1)] || fam.tiers[0]);
      const added = { ...formatModWithRoll(fam, tierObj, rand), origin: 'Essence' };
      if (added.affixType === 'prefix' && after.openPrefixes > 0) after.prefixes.push(added);
      else if (added.affixType === 'suffix' && after.openSuffixes > 0) after.suffixes.push(added);
      else after.unclassifiedMods.push(added);
      addedMods.push(added);
    } else if (opts.isDesecration) {
      const bone = evalRes.bone;
      const side = addSide !== 'any' ? addSide : (after.openSuffixes > 0 ? 'suffix' : 'prefix');
      const unrev = {
        id: `mod_unrev_${Date.now()}`,
        rawText: 'Unrevealed Desecrated Modifier',
        text: `Unrevealed Desecrated Modifier (${bone.tier} · ${side})`,
        values: [],
        affixType: side,
        modGroup: 'DesecratedUnrevealed',
        tier: 'Unrevealed',
        modLevel: bone.minModLevel,
        minIlvl: 1,
        tags: ['desecrated'],
        origin: 'Unrevealed',
        desecrated: true,
        unrevealed: true,
        plannerTag: 'keep_unset',
        verificationStatus: 'Verified'
      };
      if (side === 'prefix') after.prefixes.push(unrev);
      else after.suffixes.push(unrev);
      after.states.desecrated = true;
      after.states.unrevealed = true;
      addedMods.push(unrev);
      stateChanges.push('Added Unrevealed Desecrated Modifier');
    } else {
      const cur = evalRes.operation;
      if (cur.family === 'quality') {
        after.quality = Math.min(20, (after.quality || 0) + 1);
        stateChanges.push(`Quality +1% (${after.quality}%)`);
      } else if (cur.family === 'socket') {
        const maxS = after.slotLimits?.maxSockets || 2;
        after.sockets = Math.min(maxS, (after.sockets || 0) + 1);
        stateChanges.push(`Sockets -> ${after.sockets}`);
      } else if (cur.family === 'foresight') {
        after.states.foresightLocked = true;
        stateChanges.push("Hinekora's Lock Applied");
      } else if (cur.family === 'fracture') {
        const pool = Core.getAllExplicitMods(after).filter(m => !m.fractured);
        const picked = pool[Math.floor(rand() * pool.length)];
        if (picked) {
          picked.fractured = true;
          picked.origin = 'Fractured';
          after.states.fractured = true;
          stateChanges.push(`Fractured "${picked.text}"`);
        }
      } else if (cur.family === 'corrupt') {
        after.states.corrupted = true;
        stateChanges.push('Corrupted (Irreversible)');
      } else if (cur.family === 'divine') {
        for (const m of Core.getAllExplicitMods(after)) {
          if (m.rollRanges?.length) {
            const newVals = m.rollRanges.map(([a, b]) => (Number.isInteger(a) && Number.isInteger(b)) ? Math.round(a + (b - a) * rand()) : Number((a + (b - a) * rand()).toFixed(1)));
            m.values = newVals;
          }
        }
        if (omObjs.some(o => o.sanctifiesItem)) {
          after.states.sanctified = true;
          stateChanges.push('Sanctified (Irreversible)');
        } else {
          stateChanges.push('Rerolled Modifier Values');
        }
      } else {
        // Removal stage (Annul, Chaos, Whittling, Erasure, Omen of Light)
        const removeSteps = omObjs.find(o => o.removeCountOverride)?.removeCountOverride || cur.removeCount || 0;
        for (let step = 0; step < removeSteps; step++) {
          let remPool = [];
          if (omObjs.some(o => o.targetLowestModLevel)) remPool = Core.getWhittlingTargets(after, remSide).targets;
          else if (omObjs.some(o => o.targetOriginOnly)) remPool = Core.getRemovableExplicitMods(after, remSide, 'Desecrated');
          else remPool = Core.getRemovableExplicitMods(after, remSide);
          if (!remPool.length) break;
          const pickedRem = remPool[Math.floor(rand() * remPool.length)];
          removedMods.push(pickedRem);
          after.prefixes = after.prefixes.filter(m => m.id !== pickedRem.id);
          after.suffixes = after.suffixes.filter(m => m.id !== pickedRem.id);
          after.unclassifiedMods = after.unclassifiedMods.filter(m => m.id !== pickedRem.id);
        }
        Core.recomputeSlotCapacities(after);
        if (cur.rarityTransition) {
          after.rarity = cur.rarityTransition;
          stateChanges.push(`Rarity -> ${cur.rarityTransition}`);
          Core.recomputeSlotCapacities(after);
        }

        // Addition stage (evaluated cleanly on AFTER-removal state!)
        const addSteps = omObjs.find(o => o.addCountOverride)?.addCountOverride || cur.addCount || 0;
        for (let step = 0; step < addSteps; step++) {
          Core.recomputeSlotCapacities(after);
          if (after.openTotalSlots <= 0) break;
          const pool = buildCandidateModPool(after, {
            minModLevel: cur.minModLevel || 1,
            affixType: addSide,
            homogeniseTags: homogenise
          });
          const pickedFam = pickWeighted(pool, rand);
          if (!pickedFam) break;
          const pickedTier = pickedFam.eligibleTiers[Math.floor(rand() * pickedFam.eligibleTiers.length)] || pickedFam.eligibleTiers[0];
          const modObj = formatModWithRoll(pickedFam, pickedTier, rand);
          if (modObj.affixType === 'prefix') after.prefixes.push(modObj);
          else after.suffixes.push(modObj);
          addedMods.push(modObj);
        }
      }
    }

    if (after.states.foresightLocked && opts.currencyId !== 'hinekora_lock') {
      after.states.foresightLocked = false;
    }
    Core.recomputeSlotCapacities(after);
    const protectedLost = removedMods.filter(m => m.plannerTag === 'keep');

    return {
      ok: true,
      before,
      after,
      removedMods,
      addedMods,
      protectedLost,
      stateChanges,
      verificationStatus: evalRes.verificationStatus || 'Verified'
    };
  }

  // Market Price Snapshot & Expected Cost Engine
  const DEFAULT_BASELINE_PRICES_EXALTED = {
    league: 'Conquerors of Wraeclast',
    source: 'Baseline Reference (User editable)',
    verified: false,
    ratesToChaos: {
      divine: 340,
      exalted: 1,
      chaos: 14
    },
    prices: {
      transmute: 0.25, greater_transmute: 0.3, perfect_transmute: 20,
      aug: 0.25, greater_aug: 0.4, perfect_aug: 70,
      regal: 1, greater_regal: 2.4, perfect_regal: 21,
      alch: 1.3,
      exalted: 1, greater_exalted: 5.6, perfect_exalted: 714,
      chaos: 14, greater_chaos: 41, perfect_chaos: 837,
      annul: 129, divine: 340, fracturing: 895, vaal: 5, chance: 14.5, artificers: 1,
      whetstone: 1.6, scrap: 2.2, etcher: 1.7, bauble: 2.2,
      hinekora_lock: 139000, mirror: 696000,
      omen_sinistral_exaltation: 14, omen_dextral_exaltation: 9, omen_greater_exaltation: 4.2,
      omen_catalysing_exaltation: 24, omen_homogenising_exaltation: 120,
      omen_whittling: 1305, omen_sinistral_erasure: 1700, omen_dextral_erasure: 1514,
      omen_sinistral_annulment: 1835, omen_dextral_annulment: 1633,
      omen_light: 4920, omen_sinistral_crystallisation: 52, omen_dextral_crystallisation: 59,
      omen_sinistral_necromancy: 140, omen_dextral_necromancy: 65, omen_abyssal_echoes: 789,
      omen_sanctification: 179, omen_blessed: 51,
      gnawed_jawbone: 4, preserved_jawbone: 3, ancient_jawbone: 2125,
      gnawed_rib: 4, preserved_rib: 5.6, ancient_rib: 656,
      gnawed_collarbone: 7, preserved_collarbone: 46, ancient_collarbone: 817,
      preserved_cranium: 62
    }
  };

  function getSingleStepCost(currencyOrId, omens = [], priceMap = DEFAULT_BASELINE_PRICES_EXALTED.prices) {
    const id = typeof currencyOrId === 'string' ? currencyOrId : currencyOrId?.id;
    const basePrice = priceMap[id];
    const missingItems = [];
    let totalEx = 0;
    if (basePrice === undefined || basePrice === null) missingItems.push(id);
    else totalEx += Number(basePrice) || 0;

    for (const om of omens) {
      const oId = typeof om === 'string' ? om : om?.id;
      const oPrice = priceMap[oId];
      if (oPrice === undefined || oPrice === null) missingItems.push(oId);
      else totalEx += Number(oPrice) || 0;
    }

    const divRate = Number(priceMap.divine) || 180;
    return {
      costExalted: missingItems.length ? null : Number(totalEx.toFixed(2)),
      costDivine: missingItems.length ? null : Number((totalEx / divRate).toFixed(3)),
      hasMissingPrices: missingItems.length > 0,
      missingItems
    };
  }

  function calculateConfidenceCost(stepCostExalted, successProb, budgetExalted = null, repeatable = true) {
    if (!Number.isFinite(stepCostExalted) || !Number.isFinite(successProb) || successProb <= 0) {
      return {
        available: false,
        expectedAttempts: null,
        expectedCostExalted: null,
        medianCostExalted: null,
        p75CostExalted: null,
        p90CostExalted: null,
        p95CostExalted: null,
        pWithinBudget: null
      };
    }
    const p = Math.min(1, Math.max(1e-6, successProb));
    const geomPercentile = q => Math.ceil(Math.log(1 - q) / Math.log(1 - p));
    const expectedAttempts = repeatable ? (1 / p) : null;
    const medianAttempts = p >= 1 ? 1 : geomPercentile(0.5);
    const p75Attempts = p >= 1 ? 1 : geomPercentile(0.75);
    const p90Attempts = p >= 1 ? 1 : geomPercentile(0.90);
    const p95Attempts = p >= 1 ? 1 : geomPercentile(0.95);

    const maxAttemptsBudget = budgetExalted > 0 ? Math.floor(budgetExalted / Math.max(0.01, stepCostExalted)) : 0;
    const pWithinBudget = maxAttemptsBudget > 0 ? (1 - Math.pow(1 - p, maxAttemptsBudget)) : 0;

    return {
      available: true,
      repeatable,
      expectedAttempts: expectedAttempts ? Number(expectedAttempts.toFixed(2)) : null,
      expectedCostExalted: expectedAttempts ? Number((expectedAttempts * stepCostExalted).toFixed(2)) : null,
      medianCostExalted: Number((medianAttempts * stepCostExalted).toFixed(2)),
      p75CostExalted: Number((p75Attempts * stepCostExalted).toFixed(2)),
      p90CostExalted: Number((p90Attempts * stepCostExalted).toFixed(2)),
      p95CostExalted: Number((p95Attempts * stepCostExalted).toFixed(2)),
      pWithinBudget: Number(pWithinBudget.toFixed(4))
    };
  }

  // Crafting Route Finder (Bounded state-machine exploration across valid PoE 2 methods)
  function findCraftingRoutes(itemState, targets = [], options = {}) {
    const lang = pickLang(options);
    const budgetExalted = Number(options.budgetExalted) > 0 ? Number(options.budgetExalted) : null;
    const priceMap = { ...DEFAULT_BASELINE_PRICES_EXALTED.prices, ...(options.priceOverrides || {}) };
    const divRate = Number(priceMap.divine) || 340;
    const allowRisky = options.riskTolerance !== 'safe';
    const allowIrreversible = Boolean(options.allowCorrupt);

    const candidates = [];
    const seenSigs = new Set();
    const keepCount = Core.getAllExplicitMods(itemState).filter(m => m.plannerTag === 'keep').length;

    const addCandidate = (id, title, methodType, steps, metrics, notes = []) => {
      if (seenSigs.has(id)) return;
      seenSigs.add(id);
      if (metrics.keepRisk && !allowRisky) return;
      if (metrics.irreversible && !allowIrreversible) return;
      if (budgetExalted !== null && metrics.singleStepExalted !== null && metrics.singleStepExalted > budgetExalted) {
        metrics.exceedsBudget = true;
      } else if (budgetExalted !== null && metrics.expectedCostExalted !== null && metrics.expectedCostExalted > budgetExalted) {
        metrics.exceedsBudget = true;
      }
      if (metrics.calculationType) metrics.calculationTypeLabel = localizedCalcType(metrics.calculationType, lang);
      candidates.push({
        id,
        title,
        methodType,
        steps,
        metrics,
        notes,
        searchScope: L(lang, 'Bounded Heuristic Search', 'Sınırlı Sezgisel Arama')
      });
    };

    const st = itemState.states || {};
    if (st.corrupted || st.mirrored || st.sanctified) {
      const stLabel = st.corrupted ? 'Corrupted' : (st.mirrored ? 'Mirrored' : 'Sanctified');
      return {
        routes: [],
        blockedReason: L(lang,
          `Item is ${stLabel} and cannot receive crafting routes (consider starting from a fresh base or buying finished gear).`,
          `Eşya ${stLabel} durumunda olduğu için craft rotası uygulanamaz (temiz bir tabanla başlayın veya doğrudan Trade üzerinden hazır eşya alın).`),
        searchScope: L(lang, 'Bounded Heuristic Search', 'Sınırlı Sezgisel Arama')
      };
    }

    const r = String(itemState.rarity || 'rare').toLowerCase();
    // Strategy 1: Magic item -> Regal / Essence to Rare
    if (r === 'magic' || r === 'normal') {
      if (r === 'normal') {
        const probT = calculateOperationProbability(itemState, 'transmute', [], targets);
        const stepC = getSingleStepCost('transmute', [], priceMap);
        const costStat = calculateConfidenceCost(stepC.costExalted, probT.pTargetLands, budgetExalted, false);
        addCandidate('route_transmute', L(lang, 'Orb of Transmutation → Augmentation', 'Orb of Transmutation → Augmentation'), 'basic_upgrade', [
          {
            action: 'Orb of Transmutation',
            currencyId: 'transmute',
            omens: [],
            purpose: L(lang, 'Upgrade Normal -> Magic with 1st target affix.', 'Normal eşyayı 1. hedef stat ile Magic nadirliğine yükseltir.'),
            costExalted: stepC.costExalted,
            risk: 'safe'
          }
        ], {
          successProb: probT.pTargetLands,
          keepSurviveProb: 1,
          keepRisk: false,
          irreversible: false,
          singleStepExalted: stepC.costExalted,
          expectedCostExalted: costStat.expectedCostExalted,
          medianCostExalted: costStat.medianCostExalted,
          p90CostExalted: costStat.p90CostExalted,
          pWithinBudget: costStat.pWithinBudget,
          expectedCostDivine: costStat.expectedCostExalted ? Number((costStat.expectedCostExalted / divRate).toFixed(2)) : null,
          calculationType: probT.calculationType
        });
      }
      const probR = calculateOperationProbability(itemState, 'regal', ['omen_dextral_coronation'], targets);
      const stepR = getSingleStepCost('regal', ['omen_dextral_coronation'], priceMap);
      addCandidate('route_regal_coronation', L(lang, 'Regal Orb + Dextral/Sinistral Coronation', 'Regal Orb + Dextral/Sinistral Coronation'), 'regal', [
        {
          action: 'Regal Orb + Omen of Dextral Coronation',
          currencyId: 'regal',
          omens: ['omen_dextral_coronation'],
          purpose: L(lang, 'Upgrade Magic -> Rare cleanly while keeping existing affixes.', 'Mevcut statları bozmadan Magic -> Rare yükseltmesi yapar.'),
          costExalted: stepR.costExalted,
          risk: 'safe'
        }
      ], {
        successProb: probR.pTargetLands,
        keepSurviveProb: 1,
        keepRisk: false,
        singleStepExalted: stepR.costExalted,
        expectedCostExalted: stepR.costExalted && probR.pTargetLands > 0 ? Number((stepR.costExalted / probR.pTargetLands).toFixed(2)) : null,
        pWithinBudget: budgetExalted && stepR.costExalted ? (stepR.costExalted <= budgetExalted ? probR.pTargetLands : 0) : null,
        calculationType: probR.calculationType
      });
    }

    // Strategy 2: Open slots on Rare -> Direct Exalt / Sinistral / Dextral / Perfect Exalt / Homogenising
    if (r === 'rare' && itemState.openTotalSlots > 0) {
      const targetSides = new Set(targets.map(t => t.affixType).filter(Boolean));
      const trySides = targetSides.size ? [...targetSides] : (itemState.openSuffixes > 0 ? ['suffix'] : ['prefix']);
      for (const side of trySides) {
        if ((side === 'prefix' && itemState.openPrefixes <= 0) || (side === 'suffix' && itemState.openSuffixes <= 0)) continue;
        const sideOmen = side === 'prefix' ? 'omen_sinistral_exaltation' : 'omen_dextral_exaltation';
        const sideTr = side === 'prefix' ? 'Prefix' : 'Suffix';
        for (const [curId, label] of [
          ['exalted', `Exalted Orb + ${side === 'prefix' ? 'Sinistral' : 'Dextral'} Exaltation`],
          ['perfect_exalted', `Perfect Exalted Orb + ${side === 'prefix' ? 'Sinistral' : 'Dextral'} Exaltation`]
        ]) {
          const prob = calculateOperationProbability(itemState, curId, [sideOmen], targets);
          const sc = getSingleStepCost(curId, [sideOmen], priceMap);
          const cc = calculateConfidenceCost(sc.costExalted, prob.pBothSuccess, budgetExalted, false);
          addCandidate(`route_${curId}_${side}`, label, 'direct_exalt', [
            {
              action: label,
              currencyId: curId,
              omens: [sideOmen],
              purpose: L(lang,
                `Safely fills open ${side} slot without risking existing ${keepCount} protected modifier(s).`,
                `Mevcut ${keepCount} korumalı statı riske atmadan boş ${sideTr} slotunu güvenle doldurur.`),
              costExalted: sc.costExalted,
              risk: 'safe'
            }
          ], {
            successProb: prob.pBothSuccess,
            keepSurviveProb: 1,
            keepRisk: false,
            singleStepExalted: sc.costExalted,
            expectedCostExalted: cc.expectedCostExalted,
            medianCostExalted: cc.medianCostExalted,
            p90CostExalted: cc.p90CostExalted,
            pWithinBudget: cc.pWithinBudget,
            expectedCostDivine: cc.expectedCostExalted ? Number((cc.expectedCostExalted / divRate).toFixed(2)) : null,
            calculationType: prob.calculationType
          });
        }
      }
    }

    // Strategy 3: Desecration on Rare (Bone + Sinistral/Dextral Necromancy)
    if (r === 'rare' && !st.desecrated && itemState.slotLimits?.supportsDesecrate) {
      const targetSide = targets.find(t => t.affixType)?.affixType || (itemState.openSuffixes > 0 ? 'suffix' : 'prefix');
      const bone = Data.DESECRATION_MATERIALS.find(b => b.tier === 'Preserved' && (!b.applicableClasses?.length || b.applicableClasses.includes(itemState.itemClass)));
      if (bone && ((targetSide === 'prefix' && itemState.openPrefixes > 0) || (targetSide === 'suffix' && itemState.openSuffixes > 0))) {
        const necOmen = targetSide === 'prefix' ? 'omen_sinistral_necromancy' : 'omen_dextral_necromancy';
        const sc = getSingleStepCost(bone.id, [necOmen], priceMap);
        const sideTr = targetSide === 'prefix' ? 'Prefix' : 'Suffix';
        addCandidate(`route_desecrate_${targetSide}`, L(lang,
          `Desecrate (${bone.name} + ${targetSide === 'prefix' ? 'Sinistral' : 'Dextral'} Necromancy)`,
          `Desecration (${bone.name} + ${targetSide === 'prefix' ? 'Sinistral' : 'Dextral'} Necromancy)`), 'desecration', [
          {
            action: `${bone.name} + ${targetSide === 'prefix' ? 'Omen of Sinistral Necromancy' : 'Omen of Dextral Necromancy'}`,
            currencyId: bone.id,
            omens: [necOmen],
            purpose: L(lang,
              `Places unrevealed Desecrated ${targetSide} into open slot cleanly without removing Keep mods.`,
              `Koru işaretli statları silmeden boş ${sideTr} slotuna gizli Desecrated stat ekler.`),
            costExalted: sc.costExalted,
            risk: 'low'
          },
          {
            action: L(lang, 'Reveal at Well of Souls (Optional: Omen of Abyssal Echoes)', 'Well of Souls\'ta Aç (İsteğe Bağlı: Omen of Abyssal Echoes)'),
            currencyId: 'omen_abyssal_echoes',
            omens: [],
            purpose: L(lang, 'Pick best of 3 Well of Souls choices (or reroll choices once).', 'Well of Souls sunağındaki 3 seçenekten en iyisini seçin (veya Echoes ile yenileyin).'),
            costExalted: 0,
            risk: 'safe'
          }
        ], {
          successProb: 0.28,
          keepSurviveProb: 1,
          keepRisk: false,
          singleStepExalted: sc.costExalted,
          expectedCostExalted: sc.costExalted ? Number((sc.costExalted / 0.28).toFixed(2)) : null,
          expectedCostDivine: sc.costExalted ? Number(((sc.costExalted / 0.28) / divRate).toFixed(2)) : null,
          pWithinBudget: budgetExalted && sc.costExalted ? (sc.costExalted <= budgetExalted ? 0.28 : 0) : null,
          calculationType: 'Qualitative Analysis'
        }, [L(lang,
          'Well of Souls provides 3 reveal options; exact weight distribution across faction pools is Estimated/Partial.',
          'Well of Souls 3 seçenek sunar; kesin faction ağırlık dağılımı Tahmini/Kısmi veri düzeyindedir.')]);
      }
    }

    // Strategy 4: Full slot or unwanted mods -> Multi-Omen Whittling + Erasure + Chaos/Greater/Perfect Chaos
    if (r === 'rare') {
      const chaosCombos = [
        ['perfect_chaos', ['omen_whittling', 'omen_dextral_erasure'], 'Perfect Chaos Orb + Omen of Whittling + Dextral Erasure', 'suffix'],
        ['greater_chaos', ['omen_whittling', 'omen_dextral_erasure'], 'Greater Chaos Orb + Omen of Whittling + Dextral Erasure', 'suffix'],
        ['perfect_chaos', ['omen_whittling', 'omen_sinistral_erasure'], 'Perfect Chaos Orb + Omen of Whittling + Sinistral Erasure', 'prefix'],
        ['greater_chaos', ['omen_whittling', 'omen_sinistral_erasure'], 'Greater Chaos Orb + Omen of Whittling + Sinistral Erasure', 'prefix'],
        ['chaos', ['omen_whittling'], L(lang, 'Chaos Orb + Omen of Whittling (Lowest Mod Level)', 'Chaos Orb + Omen of Whittling (En Düşük mLvl)'), 'any']
      ];
      for (const [cId, oIds, label, side] of chaosCombos) {
        const wt = Core.getWhittlingTargets(itemState, side);
        if (!wt.targets.length) continue;
        const keepAtRisk = wt.targets.some(m => m.plannerTag === 'keep');
        const probC = calculateOperationProbability(itemState, cId, oIds, targets);
        if (!probC.eligible) continue;
        const sc = getSingleStepCost(cId, oIds, priceMap);
        const cc = calculateConfidenceCost(sc.costExalted, probC.pBothSuccess, budgetExalted, true);
        const floorEn = cId === 'perfect_chaos' ? 'modLevel >= 50 floor' : (cId === 'greater_chaos' ? 'modLevel >= 35 floor' : 'any modLevel');
        const floorTr = cId === 'perfect_chaos' ? 'mLvl >= 50 tabanında yeni stat' : (cId === 'greater_chaos' ? 'mLvl >= 35 tabanında yeni stat' : 'rastgele yeni stat');
        const sideTr = side === 'prefix' ? 'Prefix ' : (side === 'suffix' ? 'Suffix ' : '');
        addCandidate(`route_${cId}_${oIds.join('_')}`, label, 'targeted_chaos', [
          {
            action: label,
            currencyId: cId,
            omens: oIds,
            purpose: L(lang,
              `Removes lowest ${side === 'any' ? '' : side + ' '}modLevel (${wt.minModLevel ?? '?'}) -> rolls ${floorEn}.`,
              `En düşük ${sideTr}mod seviyesini (${wt.minModLevel ?? '?'}) siler -> ${floorTr} ekler.`),
            costExalted: sc.costExalted,
            risk: keepAtRisk ? 'medium' : 'safe'
          }
        ], {
          successProb: probC.pBothSuccess,
          keepSurviveProb: probC.pProtectedSurvive,
          keepRisk: keepAtRisk,
          singleStepExalted: sc.costExalted,
          expectedCostExalted: cc.expectedCostExalted,
          medianCostExalted: cc.medianCostExalted,
          p90CostExalted: cc.p90CostExalted,
          pWithinBudget: cc.pWithinBudget,
          expectedCostDivine: cc.expectedCostExalted ? Number((cc.expectedCostExalted / divRate).toFixed(2)) : null,
          calculationType: probC.calculationType
        }, wt.hasTie ? [L(lang, 'Multiple modifiers tie on modLevel; removal splits among tied mods.', 'Birden fazla stat aynı modLevel değerinde; silme şansı bu statlar arasında bölünür.')] : []);
      }

      // Annulment with Sinistral/Dextral -> Exalt
      for (const side of ['suffix', 'prefix']) {
        const remPool = Core.getRemovableExplicitMods(itemState, side);
        if (!remPool.length) continue;
        const annulOmen = side === 'prefix' ? 'omen_sinistral_annulment' : 'omen_dextral_annulment';
        const exaltOmen = side === 'prefix' ? 'omen_sinistral_exaltation' : 'omen_dextral_exaltation';
        const probA = calculateOperationProbability(itemState, 'annul', [annulOmen], []);
        const scA = getSingleStepCost('annul', [annulOmen], priceMap);
        const scE = getSingleStepCost('exalted', [exaltOmen], priceMap);
        const keepAtRisk = (probA.protectedAtRisk || []).length > 0;
        const sideTitle = side === 'prefix' ? 'Sinistral' : 'Dextral';
        addCandidate(`route_annul_${side}`, L(lang,
          `Targeted Annulment (${side}) -> Targeted Exaltation`,
          `Hedefli Annul (${side === 'prefix' ? 'Prefix' : 'Suffix'}) -> Hedefli Exalt`), 'annul_then_exalt', [
          {
            action: `Orb of Annulment + Omen of ${sideTitle} Annulment`,
            currencyId: 'annul',
            omens: [annulOmen],
            purpose: L(lang,
              `Opens 1 ${side} slot (${remPool.length} candidates).`,
              `1 adet ${side === 'prefix' ? 'Prefix' : 'Suffix'} slotu açar (${remPool.length} aday stat arasından).`),
            costExalted: scA.costExalted,
            risk: keepAtRisk ? 'high' : 'low'
          },
          {
            action: `Exalted Orb + Omen of ${sideTitle} Exaltation`,
            currencyId: 'exalted',
            omens: [exaltOmen],
            purpose: L(lang,
              `Re-rolls open ${side} slot cleanly.`,
              `Açılan ${side === 'prefix' ? 'Prefix' : 'Suffix'} slotuna güvenle yeni stat ekler.`),
            costExalted: scE.costExalted,
            risk: 'safe'
          }
        ], {
          successProb: Number((probA.pProtectedSurvive * 0.14).toFixed(4)),
          keepSurviveProb: probA.pProtectedSurvive,
          keepRisk: keepAtRisk,
          singleStepExalted: Number(((scA.costExalted || 0) + (scE.costExalted || 0)).toFixed(2)),
          expectedCostExalted: scA.costExalted ? Number((((scA.costExalted || 0) + (scE.costExalted || 15)) / Math.max(0.05, probA.pProtectedSurvive * 0.14)).toFixed(2)) : null,
          calculationType: 'Estimated Calculation'
        });
      }

      // Omen of Light if item has unwanted Desecrated mod
      if (st.desecrated && Core.getRemovableExplicitMods(itemState, 'any', 'Desecrated').length) {
        const scL = getSingleStepCost('annul', ['omen_light'], priceMap);
        addCandidate('route_omen_light', L(lang, 'Remove Desecrated Mod Safely (Omen of Light + Annul)', 'Desecrated Statı Güvenle Sil (Omen of Light + Annul)'), 'desecration_cleanse', [
          {
            action: 'Orb of Annulment + Omen of Light',
            currencyId: 'annul',
            omens: ['omen_light'],
            purpose: L(lang,
              'Removes ONLY the Desecrated modifier with zero risk to other protected mods.',
              'Diğer korumalı statlara sıfır riskle YALNIZCA Desecrated statı temizler.'),
            costExalted: scL.costExalted,
            risk: 'safe'
          }
        ], {
          successProb: 1,
          keepSurviveProb: 1,
          keepRisk: false,
          singleStepExalted: scL.costExalted,
          expectedCostExalted: scL.costExalted,
          medianCostExalted: scL.costExalted,
          pWithinBudget: budgetExalted && scL.costExalted ? (scL.costExalted <= budgetExalted ? 1 : 0) : 1,
          expectedCostDivine: scL.costExalted ? Number((scL.costExalted / divRate).toFixed(2)) : null,
          calculationType: 'Exact Calculation'
        });
      }

      // Strategy 5: Perfect Essence + Crystallisation Omen if target matches an Essence family
      for (const t of targets) {
        const matchingEss = Data.ESSENCES.find(e => e.tier === 'Perfect' && e.guaranteedFamily === t.familyId && (!e.applicableClasses?.length || e.applicableClasses.includes(itemState.itemClass)));
        if (!matchingEss) continue;
        const sideToClean = itemState.prefixes.some(m => m.plannerTag === 'replace') ? 'prefix' : 'suffix';
        const crystOmen = sideToClean === 'prefix' ? 'omen_sinistral_crystallisation' : 'omen_dextral_crystallisation';
        const evalEss = Core.evaluateEssence(itemState, matchingEss, [crystOmen]);
        if (evalEss.eligibility === 'invalid') continue;
        const keepAtRisk = (evalEss.protectedAtRisk || []).length > 0;
        const scEss = getSingleStepCost(matchingEss.id, [crystOmen], priceMap);
        const stepEssEx = scEss.costExalted ?? 85;
        const sideLabelTr = sideToClean === 'prefix' ? 'Prefix' : 'Suffix';
        addCandidate(`route_perf_ess_${matchingEss.id}`, `${matchingEss.name} + ${sideToClean === 'prefix' ? 'Sinistral' : 'Dextral'} Crystallisation`, 'perfect_essence', [
          {
            action: `${matchingEss.name} + ${sideToClean === 'prefix' ? 'Omen of Sinistral Crystallisation' : 'Omen of Dextral Crystallisation'}`,
            currencyId: matchingEss.id,
            omens: [crystOmen],
            purpose: L(lang,
              `Guarantees ${matchingEss.name} while restricting removal to ${sideToClean}.`,
              `Silme işlemini yalnızca ${sideLabelTr} tarafıyla sınırlayarak ${matchingEss.name} statını garanti ekler.`),
            costExalted: stepEssEx,
            risk: keepAtRisk ? 'high' : 'low'
          }
        ], {
          successProb: keepAtRisk ? Number((1 - (evalEss.protectedAtRisk.length / Math.max(1, evalEss.removalPool.length))).toFixed(3)) : 1,
          keepSurviveProb: keepAtRisk ? Number((1 - (evalEss.protectedAtRisk.length / Math.max(1, evalEss.removalPool.length))).toFixed(3)) : 1,
          keepRisk: keepAtRisk,
          singleStepExalted: stepEssEx,
          expectedCostExalted: stepEssEx,
          pWithinBudget: budgetExalted ? (stepEssEx <= budgetExalted ? 1 : 0) : null,
          calculationType: 'Estimated Calculation'
        }, [L(lang,
          'Perfect Essence replaces 1 existing mod deterministically; ensure protected side is shielded via Crystallisation Omen.',
          'Perfect Essence 1 mevcut statı garanti statla değiştirir; korunan taraf için uygun Sinistral/Dextral Crystallisation Omeni ekleyin.')]);
      }
    }

    // Sort cleanly: budget-fitting & safe first, then higher success probability / lower cost
    candidates.sort((a, b) => {
      if (Boolean(a.metrics.exceedsBudget) !== Boolean(b.metrics.exceedsBudget)) return a.metrics.exceedsBudget ? 1 : -1;
      if (Boolean(a.metrics.keepRisk) !== Boolean(b.metrics.keepRisk)) return a.metrics.keepRisk ? 1 : -1;
      return (b.metrics.successProb || 0) - (a.metrics.successProb || 0);
    });

    return {
      routes: candidates.slice(0, 10),
      searchScope: L(lang, 'Bounded Heuristic Search', 'Sınırlı Sezgisel Arama'),
      budgetExalted
    };
  }

  // Mass Monte Carlo Simulation (Seeded & cancellable)
  function runMonteCarloSimulation(itemState, stepsPlan = [], targets = [], opts = {}) {
    const lang = pickLang(opts);
    const iterations = Math.min(100000, Math.max(100, Number(opts.iterations) || 1000));
    const rand = mulberry32(opts.seed || 42);
    const priceMap = { ...DEFAULT_BASELINE_PRICES_EXALTED.prices, ...(opts.priceOverrides || {}) };
    const stepCosts = [];
    let successes = 0;
    let keepLosses = 0;

    for (let i = 0; i < iterations; i++) {
      let curState = cloneState(itemState);
      let iterCost = 0;
      let iterSuccess = false;
      let iterKeepLost = false;
      for (const step of stepsPlan) {
        const res = executeOperation(curState, step.currencyId, step.omens || [], { rand, isEssence: step.isEssence, isDesecration: step.isDesecration });
        const sc = getSingleStepCost(step.currencyId, step.omens || [], priceMap);
        iterCost += sc.costExalted || 0;
        if (!res.ok) break;
        if (res.protectedLost.length > 0) iterKeepLost = true;
        curState = res.after;
        if (targetsSatisfiedOnItem(curState, targets, 'all')) {
          iterSuccess = true;
          break;
        }
      }
      if (iterSuccess && !iterKeepLost) successes++;
      if (iterKeepLost) keepLosses++;
      stepCosts.push(iterCost);
    }

    stepCosts.sort((a, b) => a - b);
    const pct = q => stepCosts[Math.min(stepCosts.length - 1, Math.floor(q * stepCosts.length))] || 0;
    const rate = successes / iterations;
    return {
      iterations,
      seed: opts.seed || 42,
      successes,
      failures: iterations - successes,
      successRate: Number(rate.toFixed(6)),
      keepLossCount: keepLosses,
      keepLossRate: Number((keepLosses / iterations).toFixed(6)),
      avgCostExalted: Number((stepCosts.reduce((a, b) => a + b, 0) / iterations).toFixed(2)),
      medianCostExalted: pct(0.5),
      p75CostExalted: pct(0.75),
      p90CostExalted: pct(0.90),
      p95CostExalted: pct(0.95),
      sampleInsufficient: successes === 0,
      caveat: successes === 0
        ? L(lang,
            '0 successful hits in sampled iterations does not prove probability is 0; increase trial count or review pool eligibility.',
            'Bu deneme sayısında 0 isabet çıkması olasılığın 0 olduğu anlamına gelmez; deneme sayısını artırın veya hedef uygunluğunu kontrol edin.')
        : L(lang,
            'Monte Carlo runs use bundled weight estimates; exact GGG server spawn weights are not published in official API.',
            'Monte Carlo simülasyonu tahmini mod ağırlıklarını kullanır; GGG resmi API\'si gerçek drop ağırlıklarını paylaşmaz.')
    };
  }

  function buildDecisionSummary(itemState, targets = [], priceMap = DEFAULT_BASELINE_PRICES_EXALTED.prices, opts = {}) {
    const lang = pickLang(opts);
    const allMods = Core.getAllExplicitMods(itemState);
    const keepMods = allMods.filter(m => m.plannerTag === 'keep');
    const replaceMods = allMods.filter(m => m.plannerTag === 'replace');
    const matrix = Core.evaluateCraftability(itemState);
    const wt = Core.getWhittlingTargets(itemState);

    const strengths = [];
    const weaknesses = [];
    const recommendations = [];

    if (itemState.states?.corrupted) weaknesses.push(L(lang, 'Corrupted: standard crafting currencies blocked.', 'Corrupted: standart crafting currency işlemleri kilitlidir.'));
    if (itemState.states?.mirrored) weaknesses.push(L(lang, 'Mirrored: item cannot be modified.', 'Mirrored: eşya üzerinde değişiklik yapılamaz.'));
    if (itemState.openPrefixes > 0) strengths.push(L(lang, `${itemState.openPrefixes} open Prefix slot(s) available for Exaltation or Desecration.`, `Exaltation veya Desecration için ${itemState.openPrefixes} boş Prefix slotu mevcut.`));
    if (itemState.openSuffixes > 0) strengths.push(L(lang, `${itemState.openSuffixes} open Suffix slot(s) available without removing existing modifiers.`, `Mevcut statları silmeden ekleme yapabileceğiniz ${itemState.openSuffixes} boş Suffix slotu mevcut.`));
    if (keepMods.length > 0) strengths.push(L(lang, `${keepMods.length} modifier(s) marked Keep (Protected in planner only; does NOT lock item in-game).`, `${keepMods.length} stat "Koru" olarak işaretli (yalnızca planlayıcıda korunur; oyun içi gerçek kilit değildir).`));
    if (replaceMods.length > 0) weaknesses.push(L(lang, `${replaceMods.length} modifier(s) marked Replace (${replaceMods.map(m => m.text).slice(0, 2).join(', ')}).`, `${replaceMods.length} stat "Değiştir" olarak işaretli (${replaceMods.map(m => m.text).slice(0, 2).join(', ')}).`));
    if (itemState.states?.fractured) strengths.push(L(lang, 'Contains a Fractured modifier locked against Chaos/Annulment.', 'Chaos ve Annulment işlemlerine karşı kalıcı kilitli Fractured stat içeriyor.'));
    if (itemState.states?.desecrated) strengths.push(L(lang, 'Contains a Desecrated modifier (removable via Omen of Light + Annulment).', 'Desecrated stat içeriyor (Omen of Light + Annulment ile güvenle temizlenebilir).'));

    if (itemState.openSuffixes > 0 && targets.some(t => t.affixType === 'suffix')) {
      recommendations.push(L(lang,
        'Use Exalted Orb + Omen of Dextral Exaltation (or Preserved Bone + Dextral Necromancy) on open Suffix before risking Chaos/Annulment.',
        'Chaos/Annulment riski almadan önce boş Suffix slotunu Exalted Orb + Dextral Exaltation (veya Preserved Kemik + Dextral Necromancy) ile değerlendirin.'));
    }
    if (replaceMods.length > 0 && itemState.openSuffixes === 0 && itemState.openPrefixes === 0) {
      if (wt.targets.some(t => t.plannerTag === 'replace')) {
        recommendations.push(L(lang,
          `Omen of Whittling targets your marked replaceable mod (lowest modLevel ${wt.minModLevel}).`,
          `Omen of Whittling tam olarak "Değiştir" seçtiğiniz statı hedefliyor (en düşük mod seviyesi: mLvl ${wt.minModLevel}).`));
      } else {
        recommendations.push(L(lang,
          'Slots are full: use targeted Sinistral/Dextral Annulment or Erasure ONLY if protected-mod risk matches your tolerance.',
          'Tüm slotlar dolu: Sinistral/Dextral Annulment veya Erasure işlemlerini yalnızca "Koru" modlarındaki risk kabul edilebilir ise uygulayın.'));
      }
    }
    if (!recommendations.length) {
      recommendations.push(itemState.states?.corrupted
        ? L(lang, 'Item is locked; plan a fresh craft or compare directly against PoE 2 Trade listings.', 'Eşya kalıcı olarak kilitli; yeni bir tabandan başlayın veya canlı Trade ilanlarıyla karşılaştırın.')
        : L(lang, 'Select Target Modifiers and run Crafting Route Finder to compare cost & risk.', 'Maliyet ve riskleri karşılaştırmak için "Hedef Statlar" sekmesinden hedef belirleyip Crafting Planlarını hesaplayın.'));
    }

    return {
      craftable: !itemState.states?.corrupted && !itemState.states?.mirrored && !itemState.states?.sanctified,
      strengths,
      weaknesses,
      recommendations,
      whittlingSummary: wt,
      matrixSummary: {
        canAddPrefix: matrix.canAddPrefix,
        canAddSuffix: matrix.canAddSuffix,
        canRemovePrefix: matrix.canRemovePrefix,
        canRemoveSuffix: matrix.canRemoveSuffix,
        canDesecrate: matrix.canDesecrate
      }
    };
  }

  function computeConfidenceBreakdown(itemState, probResult = null, priceState = null, opts = {}) {
    const lang = pickLang(opts);
    const explicit = Core.getAllExplicitMods(itemState);
    const matched = explicit.filter(m => m.verificationStatus !== 'Unknown').length;
    const tierKnown = explicit.filter(m => m.tier && m.tier !== 'Unknown').length;
    return {
      itemParseCoverage: explicit.length
        ? L(lang, `${matched}/${explicit.length} modifiers matched`, `${matched}/${explicit.length} stat eşleşti`)
        : L(lang, 'Base item ready', 'Taban eşya hazır'),
      tierRangeVerification: explicit.length
        ? L(lang, `${tierKnown}/${explicit.length} tiers verified`, `${tierKnown}/${explicit.length} tier doğrulandı`)
        : L(lang, 'Verified capacities', 'Kapasiteler doğrulandı'),
      mechanicVerification: L(lang,
        'PoE 2 rules verified (Core/Omens); Special Alloys/Sanctification Partial',
        'PoE 2 kuralları doğrulandı (Core/Omen); Alloy/Sanctification verisi Kısmi'),
      weightDataStatus: probResult?.weightCoverage
        ? probResult.weightCoverage
        : L(lang, 'Estimated (Community baseline; GGG API does not publish drop weights)', 'Tahmini (Topluluk verisi; GGG resmi ağırlıkları paylaşmaz)'),
      priceStatus: priceState?.verified
        ? L(lang, `Live Exchange (${priceState.league})`, `Canlı Borsa (${priceState.league})`)
        : L(lang, 'Reference baseline / User editable', 'Referans baz fiyat / Düzenlenebilir'),
      datasetVersion: Data.DATASET_MANIFEST.datasetVersion
    };
  }

  return {
    DEFAULT_BASELINE_PRICES_EXALTED,
    mulberry32,
    cloneState,
    formatSmartCurrencyCost,
    formatStepMaterialSummary,
    localizedCalcType,
    calculateOperationProbability,
    executeOperation,
    getSingleStepCost,
    calculateConfidenceCost,
    findCraftingRoutes,
    runMonteCarloSimulation,
    buildDecisionSummary,
    computeConfidenceBreakdown,
    targetsSatisfiedOnItem
  };
});
