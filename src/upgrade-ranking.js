(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./upgrade-context'),
      require('./upgrade-comparison'),
      require('./upgrade-compatibility')
    );
  } else {
    root.PoeUpgradeRanking = factory(
      root.PoeUpgradeContext,
      root.PoeUpgradeComparison,
      root.PoeUpgradeCompatibility
    );
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (UC, CMP, COMPAT) {
  'use strict';

  const CLASS_LABELS = {
    meets_requirements: 'Meets Requirements',
    potential_upgrade: 'Potential Upgrade',
    trade_off: 'Trade-off',
    incompatible: 'Incompatible / Violation',
    needs_review: 'Needs Review'
  };

  /**
   * Evaluate listing price against user budget cleanly without fabricating conversion rates.
   */
  function evaluateBudget(candidateItem, budget = {}) {
    const lm = candidateItem?.listingMeta;
    const budgetAmount = Number(budget.amount || 0);
    const budgetCurrency = String(budget.currency || 'exalted').toLowerCase();

    if (!lm || !Number.isFinite(lm.amount) || lm.amount <= 0) {
      return {
        hasPrice: false,
        amount: null,
        currencyId: '',
        currencyName: 'No Price',
        withinBudget: null,
        convertedAmount: null,
        conversionAvailable: false,
        staleRate: false,
        note: 'No verified price on listing'
      };
    }

    const curId = String(lm.currencyId || UC.getCurrencyMeta(lm.currencyName).id).toLowerCase();
    const curMeta = UC.getCurrencyMeta(curId);

    if (budgetAmount <= 0) {
      return {
        hasPrice: true,
        amount: lm.amount,
        currencyId: curId,
        currencyName: curMeta.name,
        withinBudget: true,
        convertedAmount: null,
        conversionAvailable: curId === budgetCurrency,
        staleRate: false,
        note: ''
      };
    }

    if (curId === budgetCurrency) {
      return {
        hasPrice: true,
        amount: lm.amount,
        currencyId: curId,
        currencyName: curMeta.name,
        withinBudget: lm.amount <= budgetAmount,
        convertedAmount: lm.amount,
        conversionAvailable: true,
        staleRate: false,
        note: lm.amount > budgetAmount ? `Over budget (${budgetAmount} ${UC.getCurrencyMeta(budgetCurrency).name})` : ''
      };
    }

    // Cross-currency conversion ONLY when an explicit exchange rate table is supplied
    const rates = budget.conversionRates;
    const candRate = rates?.[curId];
    const budgetRate = rates?.[budgetCurrency];
    if (Number(candRate) > 0 && Number(budgetRate) > 0) {
      const converted = Number(((lm.amount * candRate) / budgetRate).toFixed(2));
      const staleMs = budget.rateUpdatedAt ? (Date.now() - Number(budget.rateUpdatedAt)) : Infinity;
      const staleRate = staleMs > 6 * 60 * 60 * 1000;
      return {
        hasPrice: true,
        amount: lm.amount,
        currencyId: curId,
        currencyName: curMeta.name,
        withinBudget: converted <= budgetAmount,
        convertedAmount: converted,
        conversionAvailable: true,
        staleRate,
        rateSource: budget.rateSource || 'User-Defined Rate',
        note: converted > budgetAmount
          ? `Estimated ${converted} ${UC.getCurrencyMeta(budgetCurrency).name} (over budget)`
          : `≈ ${converted} ${UC.getCurrencyMeta(budgetCurrency).name}`
      };
    }

    return {
      hasPrice: true,
      amount: lm.amount,
      currencyId: curId,
      currencyName: curMeta.name,
      withinBudget: null, // Unknown without conversion rate — never mark blindly within or over!
      convertedAmount: null,
      conversionAvailable: false,
      staleRate: false,
      note: `Cannot be compared directly to ${UC.getCurrencyMeta(budgetCurrency).name} without exchange rate data`
    };
  }

  /**
   * Evaluate one Candidate against Current Equipment, Target Build, Priorities, Compatibility, and Budget.
   * Produces deterministic explanations and never fakes Character DPS % or Gear Score!
   */
  /**
   * Validate whether a candidate strictly satisfies Exact Scope (BaseType / Unique identity).
   * Prevents off-base items (e.g. Balanced Longsword, Tyrant Blade) from leaking into Exact Greatsword results!
   */
  function validateCandidateScopeMatch(candidateItem, scopeParams = {}) {
    const searchScope = scopeParams.searchScope || 'exact_target';
    const expectedBase = String(scopeParams.expectedBaseType || '').trim().toLowerCase();
    const expectedUnique = String(scopeParams.expectedUniqueName || '').trim().toLowerCase();
    const candBase = String(candidateItem?.baseType || '').trim().toLowerCase();
    const candName = String(candidateItem?.name || '').trim().toLowerCase();
    const candRarity = String(candidateItem?.rarity || '').trim().toLowerCase();

    if (searchScope === 'exact_target') {
      if (expectedUnique) {
        const nameOk = candName === expectedUnique;
        const rarityOk = !candRarity || candRarity === 'unique';
        const baseOk = !expectedBase || !candBase || candBase === expectedBase;
        const ok = nameOk && rarityOk && baseOk;
        return {
          scope: 'exact_target',
          matchesExactScope: ok,
          excludedByExactScope: !ok,
          reason: ok ? 'Exact Unique match' : `Expected Unique: ${scopeParams.expectedUniqueName} (Got: ${candidateItem?.name || candidateItem?.baseType || '?'})`
        };
      }
      if (expectedBase) {
        const ok = Boolean(candBase) && candBase === expectedBase;
        return {
          scope: 'exact_target',
          matchesExactScope: ok,
          excludedByExactScope: !ok,
          reason: ok ? 'Exact BaseType match' : `Out-of-scope BaseType (Expected: ${scopeParams.expectedBaseType}, Got: ${candidateItem?.baseType || '?'})`
        };
      }
    }
    return {
      scope: searchScope,
      matchesExactScope: true,
      excludedByExactScope: false,
      reason: ''
    };
  }

  function filterCandidatesByScope(evaluatedList = [], scopeParams = null) {
    const matched = [];
    const excluded = [];
    for (const ev of (Array.isArray(evaluatedList) ? evaluatedList : [])) {
      const m = scopeParams
        ? validateCandidateScopeMatch(ev?.candidate, scopeParams)
        : (ev?.scopeMatch || validateCandidateScopeMatch(ev?.candidate, {}));
      if (m.excludedByExactScope) excluded.push(ev);
      else matched.push(ev);
    }
    return { matched, excluded };
  }

  function evaluateCandidate(params = {}) {
    const {
      slotKey,
      searchMode = 'target',
      searchScope = 'exact_target',
      expectedBaseType = '',
      expectedUniqueName = '',
      currentItem = null,
      targetItem = null,
      candidateItem,
      priorities = [],
      groupedTargetSelections = [],
      targetModifierSelections = [],
      hardConstraints = {},
      budget = {},
      allCurrentGear = {},
      characterContext = {},
      buildContext = {}
    } = params;

    const comparison = CMP.compareThreeWay(currentItem, candidateItem, targetItem);
    const compatibility = COMPAT.evaluateCompatibility({
      slotKey,
      searchMode,
      currentItem,
      candidateItem,
      comparison,
      allCurrentGear,
      characterContext,
      hardConstraints,
      buildContext
    });
    const budgetEval = evaluateBudget(candidateItem, budget);

    // Check explicit hard requirement metrics defined in priorities (deduplicated)
    const hardViolations = [...compatibility.conflicts, ...compatibility.protectedViolations];
    const pushViolation = v => {
      if (!hardViolations.some(x => (x.key || x.code || x.label) === (v.key || v.code || v.label))) {
        hardViolations.push(v);
      }
    };
    const candMetrics = comparison.profiles.candidate?.metrics || {};
    const candSemGroups = comparison.profiles.candidate?.semanticGroups || {};

    // Combine selected target modifier criteria + numeric priority criteria into unified evaluated criteria list
    const effectiveCriteria = [...priorities];
    for (const grp of (Array.isArray(groupedTargetSelections) ? groupedTargetSelections : [])) {
      const checkedChildren = (grp?.children || []).filter(c => c.selected);
      if (!grp?.selected && !checkedChildren.length) continue;
      if (!grp.metricKey) continue;
      const minV = Number.isFinite(Number(grp.minValue)) && grp.minValue !== '' && grp.minValue !== null
        ? Number(grp.minValue)
        : (grp.selectionMode === 'source' && checkedChildren.length
          ? checkedChildren.map(c => Number(c.minValue)).filter(v => Number.isFinite(v) && v > 0).reduce((a, b) => a + b, 0) || null
          : null);
      effectiveCriteria.push({
        key: grp.metricKey,
        semanticGroupId: grp.semanticGroupId || '',
        label: grp.label,
        requirementKind: (grp.requirementKind === 'required' || checkedChildren.some(c => c.requirementKind === 'required')) ? 'hard' : 'soft',
        min: minV,
        weight: 1.25
      });
    }
    for (const sel of (Array.isArray(targetModifierSelections) ? targetModifierSelections : [])) {
      if (!sel?.selected || !sel.metricKey) continue;
      if (effectiveCriteria.some(c => c.key === sel.metricKey)) continue;
      effectiveCriteria.push({
        key: sel.metricKey,
        semanticGroupId: sel.semanticGroupId || '',
        label: sel.metricLabel || sel.rawText,
        requirementKind: sel.requirementKind === 'required' ? 'hard' : 'soft',
        min: Number.isFinite(Number(sel.minValue)) && sel.minValue !== '' && sel.minValue !== null ? Number(sel.minValue) : null,
        weight: 1.25
      });
    }

    for (const p of effectiveCriteria) {
      if (p.requirementKind !== 'hard') continue;
      const minNeed = Number.isFinite(Number(p.min)) && Number(p.min) > 0 ? Number(p.min) : null;
      const val = p.semanticGroupId && candSemGroups[p.semanticGroupId]
        ? candSemGroups[p.semanticGroupId].totalValue
        : candMetrics[p.key];
      const def = CMP.METRIC_DEFS[p.key];
      if (!Number.isFinite(val)) {
        pushViolation({ key: p.key, label: `${p.label || def?.label || p.key}${minNeed !== null ? ` ≥ ${minNeed}` : ''} (missing on candidate)` });
      } else if (minNeed !== null && (def?.higherIsBetter === false ? val > minNeed : val < minNeed)) {
        pushViolation({ key: p.key, label: `${p.label || def?.label || p.key} (${val} < ${minNeed})` });
      }
    }
    if (budgetEval.withinBudget === false) {
      pushViolation({ key: 'budget', label: `Over Budget (${budgetEval.amount} ${budgetEval.currencyName})` });
    }

    // Multi-axis evaluation summary
    const hasSignificantGains = comparison.gains.some(g => [
      'physDps', 'eleDps', 'totalDps', 'maxLife', 'armour', 'evasion', 'energyShield',
      'spirit', 'attackSkillLevel', 'meleeSkillLevel', 'spellSkillLevel', 'projectileSkillLevel', 'minionSkillLevel', 'skillLevel',
      'moveSpeed', 'totalEleRes', 'fireRes', 'coldRes', 'lightningRes', 'chaosRes'
    ].includes(g.key));
    const hasLosses = comparison.losses.filter(l => CMP.METRIC_DEFS[l.key]?.scope !== 'requirement').length > 0;
    const hasUnknownData = (comparison.unverified.length > 0 && comparison.gains.length === 0 && comparison.losses.length === 0)
      || compatibility.state === 'cannot_verify';

    let classification = 'meets_requirements';
    if (hardViolations.length > 0) {
      classification = 'incompatible';
    } else if (!comparison.hasCurrent) {
      classification = hasUnknownData ? 'needs_review' : 'meets_requirements';
    } else if (hasSignificantGains && !hasLosses && compatibility.warnings.length === 0) {
      classification = 'potential_upgrade';
    } else if (comparison.gains.length > 0 && (hasLosses || compatibility.warnings.length > 0)) {
      classification = 'trade_off';
    } else if (hasLosses) {
      classification = 'trade_off';
    } else if (hasUnknownData) {
      classification = 'needs_review';
    }

    // Honest factual criteria checklist (NO arbitrary XX/100 score on incompatible items!)
    const metricMap = new Map(comparison.metrics.map(m => [m.key, m]));
    let metCount = 0;
    let missedCount = 0;
    let unknownCritCount = 0;
    const checkedCriteria = effectiveCriteria.filter(p => p && p.key);
    const hasParsedMods = (comparison.profiles.candidate?.parsedMods?.length || 0) > 0;
    for (const p of checkedCriteria) {
      const m = metricMap.get(p.key);
      const semVal = p.semanticGroupId && candSemGroups[p.semanticGroupId] ? candSemGroups[p.semanticGroupId].totalValue : null;
      const candV = Number.isFinite(semVal) ? semVal : m?.candidateValue;
      if (!Number.isFinite(candV)) {
        // Missing stat on a parsed candidate item is a MISSED criterion, NOT "unknown"!
        if (hasParsedMods || comparison.profiles.candidate?.isWeapon) missedCount++;
        else unknownCritCount++;
      } else if (Number.isFinite(Number(p.min)) && Number(p.min) > 0) {
        if (candV >= Number(p.min)) metCount++;
        else missedCount++;
      } else if (comparison.hasCurrent && m && Number.isFinite(m.delta)) {
        if (m.direction === 'better' || m.direction === 'gained' || m.direction === 'equal') metCount++;
        else missedCount++;
      } else if (candV > 0) {
        metCount++;
      } else {
        missedCount++;
      }
    }
    const evaluatedCriteriaCount = metCount + missedCount;
    const criteriaSummary = {
      metCount,
      missedCount,
      unknownCount: unknownCritCount,
      evaluatedCount: evaluatedCriteriaCount,
      totalCount: checkedCriteria.length,
      label: hardViolations.length > 0
        ? `Requirement Violation (${hardViolations.length})`
        : (evaluatedCriteriaCount > 0 ? `${metCount}/${evaluatedCriteriaCount} selected criteria met` : '')
    };

    // Numeric alignment ONLY when NOT incompatible AND criteria actually evaluated
    let preferenceScore = null;
    if (hardViolations.length === 0 && evaluatedCriteriaCount > 0) {
      let totalWeight = 0;
      let earned = 0;
      for (const p of checkedCriteria) {
        const w = Number(p.weight || 1);
        const m = metricMap.get(p.key);
        const semVal = p.semanticGroupId && candSemGroups[p.semanticGroupId] ? candSemGroups[p.semanticGroupId].totalValue : null;
        const candV = Number.isFinite(semVal) ? semVal : m?.candidateValue;
        if (!Number.isFinite(candV)) continue;
        totalWeight += w;
        if (Number.isFinite(Number(p.min)) && Number(p.min) > 0) {
          earned += candV >= Number(p.min) ? w : (candV / Number(p.min)) * w * 0.4;
        } else if (comparison.hasCurrent && m && Number.isFinite(m.delta)) {
          if (m.direction === 'better' || m.direction === 'gained') earned += w;
          else if (m.direction === 'equal') earned += w * 0.5;
          else earned -= w * 0.35;
        } else if (candV > 0) {
          earned += w * 0.7;
        }
      }
      if (totalWeight > 0) {
        const val = Math.max(0, Math.min(100, Math.round((earned / totalWeight) * 100)));
        preferenceScore = {
          value: val,
          evaluatedCount: evaluatedCriteriaCount,
          denominator: checkedCriteria.length,
          hardViolated: false,
          label: `${metCount}/${evaluatedCriteriaCount} criteria match`
        };
      }
    }

    // Deduplicated deterministic explanations (avoid repeating hardViolations already shown in compat bar)
    const explanations = [];
    const seenExp = new Set();
    const addExp = (tone, text) => {
      const k = String(text || '').toLowerCase();
      if (!k || seenExp.has(k)) return;
      seenExp.add(k);
      explanations.push({ tone, text });
    };

    for (const hv of hardViolations.slice(0, 3)) {
      addExp('bad', hv.label);
    }
    if (comparison.hasCurrent) {
      const keyOrder = ['physDps', 'totalDps', 'attackSkillLevel', 'meleeSkillLevel', 'spellSkillLevel', 'maxLife', 'spirit', 'skillLevel', 'moveSpeed', 'armour', 'evasion', 'energyShield', 'totalEleRes'];
      const sortedGains = [...comparison.gains].sort((a, b) => {
        const ia = keyOrder.indexOf(a.key);
        const ib = keyOrder.indexOf(b.key);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
      for (const g of sortedGains.slice(0, 3)) {
        const sign = g.delta > 0 ? '+' : '';
        const pctText = Number.isFinite(g.relPct) ? ` (${g.relPct > 0 ? '+' : ''}${g.relPct}%)` : '';
        addExp('good', `Higher ${g.label}: ${sign}${g.delta}${g.unit}${pctText}`);
      }
      for (const l of comparison.losses.filter(x => CMP.METRIC_DEFS[x.key]?.scope !== 'requirement').slice(0, 2)) {
        addExp('warn', `${l.label} decreases: ${l.delta}${l.unit}`);
      }
    }

    if (comparison.effectiveCoverage?.available && comparison.effectiveCoverage.summaryText) {
      addExp(comparison.effectiveCoverage.ratio >= 0.7 ? 'good' : 'muted', comparison.effectiveCoverage.summaryText);
    } else if (comparison.targetCoverage.available && comparison.targetCoverage.summaryText) {
      addExp(comparison.targetCoverage.ratio >= 0.7 ? 'good' : 'muted', comparison.targetCoverage.summaryText);
    }
    if (comparison.unverified.length > 0 && comparison.gains.length === 0 && comparison.losses.length === 0) {
      addExp('muted', `${comparison.unverified.length} mods excluded from numeric match (review manually).`);
    }

    const effBase = expectedBaseType || (targetItem?.baseType && searchScope === 'exact_target' && targetItem?.rarity !== 'unique' ? targetItem.baseType : '');
    const effUnique = expectedUniqueName || (targetItem?.rarity === 'unique' && searchScope === 'exact_target' ? targetItem.name : '');
    const scopeMatch = validateCandidateScopeMatch(candidateItem, {
      searchScope,
      expectedBaseType: effBase,
      expectedUniqueName: effUnique
    });

    const tradeOffCount =
      comparison.losses.filter(l => CMP.METRIC_DEFS[l.key]?.scope !== 'requirement').length
      + compatibility.warnings.length
      + (hardViolations.length * 10);

    // Primary slot metric for fast tabular scanning
    let primaryKey = 'maxLife';
    const clsLower = String(candidateItem?.itemClass || UC.inferItemClass(candidateItem?.baseType, slotKey) || '').toLowerCase();
    const isWeaponItem = Number.isFinite(candMetrics.physDps) || Number.isFinite(candMetrics.totalDps) || /sword|axe|mace|bow|crossbow|staff|quarterstaff|dagger|spear|flail/i.test(clsLower);
    const isCasterItem = /wand|sceptre|focus|foci/i.test(clsLower) || (Number.isFinite(candMetrics.incSpellDmg) && !isWeaponItem);
    if (slotKey === 'Weapon 1' || isWeaponItem) {
      primaryKey = Number.isFinite(candMetrics.physDps) ? 'physDps'
        : (Number.isFinite(candMetrics.totalDps) ? 'totalDps'
          : (Number.isFinite(candMetrics.incSpellDmg) ? 'incSpellDmg' : 'maxLife'));
    } else if (isCasterItem) {
      primaryKey = Number.isFinite(candMetrics.incSpellDmg) ? 'incSpellDmg'
        : (Number.isFinite(candMetrics.spirit) ? 'spirit'
          : (Number.isFinite(candMetrics.energyShield) ? 'energyShield' : 'castSpeed'));
    } else if (slotKey === 'Boots') {
      primaryKey = Number.isFinite(candMetrics.moveSpeed) ? 'moveSpeed' : 'maxLife';
    } else if (slotKey === 'Body Armour' || slotKey === 'Helmet' || slotKey === 'Gloves' || slotKey === 'Weapon 2') {
      primaryKey = Number.isFinite(candMetrics.armour) ? 'armour'
        : (Number.isFinite(candMetrics.energyShield) ? 'energyShield'
          : (Number.isFinite(candMetrics.evasion) ? 'evasion'
            : (Number.isFinite(candMetrics.blockChance) ? 'blockChance' : 'maxLife')));
    } else if (slotKey === 'Amulet' && Number.isFinite(candMetrics.spirit)) {
      primaryKey = 'spirit';
    }

    const primaryMetric = metricMap.get(primaryKey) || comparison.metrics[0] || null;

    // Ordering rank tier per V3 Section 6:
    // 0: Verified compatible + meets hard reqs (best upgrade / full target match)
    // 1: Compliant + unknown/partial current compatibility (meets target/hard reqs)
    // 2: Potential upgrades / valid trade-offs
    // 3: Needs review / incomplete evaluation
    // 4: Incompatible candidates (ALWAYS strictly last!)
    let rankTier = 3;
    if (hardViolations.length > 0 || classification === 'incompatible') rankTier = 4;
    else if ((classification === 'potential_upgrade' || classification === 'meets_requirements') && compatibility.state === 'verified_compatible') rankTier = 0;
    else if (classification === 'meets_requirements' || classification === 'potential_upgrade') rankTier = 1;
    else if (classification === 'trade_off') rankTier = 2;
    else rankTier = 3;

    return {
      candidate: candidateItem,
      comparison,
      compatibility,
      scopeMatch,
      budget: budgetEval,
      classification,
      classificationLabel: CLASS_LABELS[classification] || classification,
      rankTier,
      hardViolations,
      tradeOffCount,
      criteriaSummary,
      preferenceScore,
      explanations,
      primaryMetric
    };
  }

  function sortEvaluatedCandidates(list, sortBy = 'default') {
    const arr = [...(Array.isArray(list) ? list : [])];
    const numOrNull = v => (Number.isFinite(v) ? v : null);

    arr.sort((a, b) => {
      if (sortBy === 'price' || sortBy === 'price_desc') {
        const pa = numOrNull(a.budget?.convertedAmount ?? a.budget?.amount);
        const pb = numOrNull(b.budget?.convertedAmount ?? b.budget?.amount);
        if (pa === null && pb === null) return 0;
        if (pa === null) return 1;
        if (pb === null) return -1;
        return sortBy === 'price_desc' ? pb - pa : pa - pb;
      }
      if (sortBy === 'primary_metric') {
        const ma = numOrNull(a.primaryMetric?.candidateValue);
        const mb = numOrNull(b.primaryMetric?.candidateValue);
        if (ma === null && mb === null) return 0;
        if (ma === null) return 1;
        if (mb === null) return -1;
        return mb - ma;
      }
      if (sortBy === 'target_match') {
        const ta = a.comparison?.effectiveCoverage?.available
          ? a.comparison.effectiveCoverage.satisfiedCount
          : (a.comparison?.targetCoverage?.available ? a.comparison.targetCoverage.matchedCount : null);
        const tb = b.comparison?.effectiveCoverage?.available
          ? b.comparison.effectiveCoverage.satisfiedCount
          : (b.comparison?.targetCoverage?.available ? b.comparison.targetCoverage.matchedCount : null);
        if (ta === null && tb === null) return 0;
        if (ta === null) return 1;
        if (tb === null) return -1;
        return tb - ta;
      }
      if (sortBy === 'fewest_tradeoffs') {
        const ta = Number.isFinite(a.tradeOffCount) ? a.tradeOffCount : 999;
        const tb = Number.isFinite(b.tradeOffCount) ? b.tradeOffCount : 999;
        if (ta !== tb) return ta - tb;
        const pa = numOrNull(a.budget?.convertedAmount ?? a.budget?.amount);
        const pb = numOrNull(b.budget?.convertedAmount ?? b.budget?.amount);
        if (pa !== null && pb !== null) return pa - pb;
        return 0;
      }
      if (sortBy === 'preference_score') {
        const va = a.hardViolations.length > 0 ? 1 : 0;
        const vb = b.hardViolations.length > 0 ? 1 : 0;
        if (va !== vb) return va - vb;
        const sa = numOrNull(a.preferenceScore?.value);
        const sb = numOrNull(b.preferenceScore?.value);
        if (sa === null && sb === null) return 0;
        if (sa === null) return 1;
        if (sb === null) return -1;
        return sb - sa;
      }
      // Default Recommended Ordering (Section 6):
      // Tier first -> Criteria met count -> Target match count -> Higher Primary Stat -> Lower price
      if (a.rankTier !== b.rankTier) return a.rankTier - b.rankTier;
      const maMet = a.criteriaSummary?.metCount || 0;
      const mbMet = b.criteriaSummary?.metCount || 0;
      if (maMet !== mbMet) return mbMet - maMet;
      const ta = a.comparison?.effectiveCoverage?.available
        ? a.comparison.effectiveCoverage.satisfiedCount
        : (a.comparison?.targetCoverage?.available ? a.comparison.targetCoverage.matchedCount : 0);
      const tb = b.comparison?.effectiveCoverage?.available
        ? b.comparison.effectiveCoverage.satisfiedCount
        : (b.comparison?.targetCoverage?.available ? b.comparison.targetCoverage.matchedCount : 0);
      if (ta !== tb) return tb - ta;
      const pma = numOrNull(a.primaryMetric?.candidateValue);
      const pmb = numOrNull(b.primaryMetric?.candidateValue);
      if (pma !== null && pmb !== null && pma !== pmb) return pmb - pma;
      const pa = numOrNull(a.budget?.convertedAmount ?? a.budget?.amount);
      const pb = numOrNull(b.budget?.convertedAmount ?? b.budget?.amount);
      if (pa !== null && pb !== null) return pa - pb;
      return 0;
    });
    return arr;
  }

  return {
    CLASS_LABELS,
    validateCandidateScopeMatch,
    filterCandidatesByScope,
    evaluateBudget,
    evaluateCandidate,
    sortEvaluatedCandidates
  };
});
