(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./atlas-dataset'), require('./atlas-tree-engine'), require('./atlas-tablet-engine'));
  } else {
    root.PoeAtlasEffectEngine = factory(root.PoeAtlasDataset, root.PoeAtlasTreeEngine, root.PoeAtlasTabletEngine);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Dataset, TreeEngine, TabletEngine) {
  'use strict';

  /**
   * Unified Semantic Effect & Layered Calculation Engine:
   * Combines:
   *  1) Selected Map & Biome
   *  2) Waystone (or synthetic tier/mod count setup)
   *  3) Allocated Core + Mechanic Atlas Passive Trees
   *  4) Slotted Precursor Tablets (within Waystone mod-count slot allowance)
   * Rules:
   * - Separates `increased`, `more`, `additional`, `chance`, `unlock`
   * - Never mixes `boss_only` rarity/quantity with general `area` rarity/quantity
   * - Honors `conditionBiome` and `minAreaLevel` (75+)
   * - Never double-counts identical source items
   */
  function evaluateStrategyEffects(input = {}) {
    const ds = input.dataset || Dataset.buildFullDataset();
    const atlasPlan = input.atlasPlan || TreeEngine.createEmptyAtlasPlan(ds);
    const biomeId = input.biomeId || 'grass';
    const areaLevel = Number(input.areaLevel) || Math.max(65, 64 + (Number(input.waystoneTier) || 15));
    const waystoneModCount = Number(input.waystoneModCount ?? input.waystoneAnalysis?.parsed?.explicitCount ?? 0);
    const slotRule = TabletEngine.getEligibleTabletSlots(waystoneModCount);
    const rawTablets = Array.isArray(input.tablets) ? input.tablets : [];
    const activeTablets = rawTablets.slice(0, slotRule.slots);
    const skippedTablets = rawTablets.slice(slotRule.slots);

    const contributions = []; // { sourceType, sourceLabel, statId, label, unit, op, scope, value, conditionNote }
    const blockedConditions = [];

    // 1. Collect Atlas Passive effects across all trees (deduplicated node IDs per tree)
    for (const treeDef of (ds.trees || [])) {
      const allocIds = Array.from(new Set(atlasPlan?.trees?.[treeDef.id]?.allocated || []));
      const nodesById = new Map((treeDef.nodes || []).map(n => [n.id, n]));
      for (const nId of allocIds) {
        const node = nodesById.get(nId);
        if (!node || !Array.isArray(node.effects)) continue;
        if (node.minAreaLevel && areaLevel < node.minAreaLevel) {
          blockedConditions.push({
            source: node.name,
            reason: `Requires Area Level ${node.minAreaLevel}+ (current Lv ${areaLevel})`
          });
          continue;
        }
        for (const eff of node.effects) {
          if (eff.minAreaLevel && areaLevel < eff.minAreaLevel) {
            blockedConditions.push({
              source: node.name,
              reason: `Effect "${eff.label}" requires Area Level ${eff.minAreaLevel}+ (current Lv ${areaLevel})`
            });
            continue;
          }
          if (Array.isArray(eff.conditionBiome) && !eff.conditionBiome.includes(biomeId)) {
            blockedConditions.push({
              source: node.name,
              reason: `Biome-conditional (${eff.conditionBiome.join(', ')}), inactive in "${biomeId}"`
            });
            continue;
          }
          contributions.push({
            sourceType: 'atlas_tree',
            sourceLabel: `${treeDef.name}: ${node.name}`,
            statId: eff.statId,
            label: eff.label,
            unit: eff.unit,
            op: eff.op,
            scope: eff.scope,
            value: Number(eff.value) || 0,
            verificationStatus: node.verificationStatus || 'partial_verified'
          });
        }
      }
    }

    // 2. Compute Tablet Modifier Effectiveness multiplier BEFORE applying Tablet mods
    const tabletEffTotalPct = contributions
      .filter(c => c.statId === 'tablet_mod_effect' || c.statId === 'tablet_mod_effect_city')
      .reduce((sum, c) => sum + c.value, 0);
    const tabletScale = 1 + tabletEffTotalPct / 100;

    // 3. Collect Active Tablets (strictly up to allowed slot limit)
    for (let idx = 0; idx < activeTablets.length; idx++) {
      const tab = activeTablets[idx];
      if (!tab) continue;
      for (const exp of (tab.explicits || [])) {
        if (!exp || exp.statId === 'unmapped_tablet_mod') continue;
        const val = Number(exp.value) || 0;
        const scaledVal = exp.op === 'increased' || exp.op === 'more' || exp.op === 'chance'
          ? Math.round(val * tabletScale * 10) / 10
          : val;
        contributions.push({
          sourceType: 'tablet',
          sourceLabel: `Tablet #${idx + 1}: ${tab.name}`,
          statId: exp.statId,
          label: exp.raw || exp.statId,
          unit: exp.unit,
          op: exp.op,
          scope: exp.scope || 'area',
          value: scaledVal,
          baseValue: val,
          scaledByTabletEff: tabletScale !== 1 && scaledVal !== val,
          verificationStatus: exp.verificationStatus || 'verified'
        });
      }
    }

    // 4. Add Waystone baseline metrics separately (kept distinct from Atlas/Tablet in breakdown, no double counting)
    const ws = input.waystoneAnalysis?.parsed?.headerStats || {};
    const waystoneEffPct = contributions
      .filter(c => c.statId === 'waystone_mod_effect')
      .reduce((sum, c) => sum + c.value, 0);
    const wsScale = 1 + waystoneEffPct / 100;

    const wsMetricMap = [
      ['waystone_drop', 'waystone_qty', 'Waystone Quantity', 'area'],
      ['item_rarity', 'item_rarity', 'Item Rarity in Area', 'area'],
      ['item_quantity', 'item_quantity', 'Item Quantity in Area', 'area'],
      ['pack_size', 'pack_size', 'Monster Pack Size', 'area'],
      ['rare_monsters', 'rare_monsters', 'Rare Monsters', 'area'],
      ['magic_monsters', 'magic_monsters', 'Magic Monsters', 'area']
    ];
    for (const [wsKey, statId, label, scope] of wsMetricMap) {
      const rawVal = Number(ws[wsKey]);
      if (Number.isFinite(rawVal) && rawVal !== 0) {
        contributions.push({
          sourceType: 'waystone',
          sourceLabel: `Waystone (scaled x${wsScale.toFixed(2)})`,
          statId,
          label,
          unit: 'pct',
          op: 'increased',
          scope,
          value: Math.round(rawVal * wsScale * 10) / 10,
          baseValue: rawVal,
          verificationStatus: 'verified'
        });
      }
    }

    // 5. Aggregate semantically WITHOUT merging different op or different scope (boss_only !== area!)
    const buckets = new Map();
    for (const c of contributions) {
      const key = `${c.statId}::${c.op}::${c.scope}`;
      if (!buckets.has(key)) {
        buckets.set(key, {
          statId: c.statId,
          label: c.label,
          unit: c.unit,
          op: c.op,
          scope: c.scope,
          total: c.op === 'more' ? 1 : 0,
          sources: []
        });
      }
      const b = buckets.get(key);
      if (c.op === 'more') {
        b.total = Math.round(((b.total * (1 + c.value / 100)) - 1) * 1000) / 10; // normalized below
      } else {
        b.total = Math.round((b.total + c.value) * 100) / 100;
      }
      b.sources.push({ sourceType: c.sourceType, sourceLabel: c.sourceLabel, value: c.value, op: c.op });
    }

    // Fix multiplicative `more` aggregation properly when there are multiple `more` entries in same bucket
    for (const b of buckets.values()) {
      if (b.op === 'more') {
        const mult = b.sources.reduce((acc, s) => acc * (1 + s.value / 100), 1);
        b.total = Math.round((mult - 1) * 1000) / 10;
      }
    }

    // 6. Strategy Cost Breakdown (transparent; never guesses fake Divine/hour!)
    const preserveChance = buckets.get('tablet_preserve_use_chance::chance::tablet_cost')?.total || 0;
    const tabletCosts = activeTablets.map(t => TabletEngine.evaluateTabletMarketCost(t, input.economyState, { preserveUseChancePct: preserveChance }));
    const knownTabletCost = tabletCosts.reduce((sum, tc) => tc.perUseExalted != null ? sum + tc.perUseExalted : sum, 0);
    const hasMissingTabletPrices = activeTablets.length > 0 && tabletCosts.some(tc => tc.perUseExalted == null);

    return {
      areaLevel,
      biomeId,
      slotRule,
      activeTabletCount: activeTablets.length,
      skippedTabletCount: skippedTablets.length,
      tabletModMultiplier: Math.round(tabletScale * 100) / 100,
      waystoneModMultiplier: Math.round(wsScale * 100) / 100,
      aggregated: Array.from(buckets.values()),
      byScope: {
        area: Array.from(buckets.values()).filter(b => b.scope === 'area' || b.scope === 'biome_conditional'),
        bossOnly: Array.from(buckets.values()).filter(b => b.scope === 'boss_only'),
        mechanics: Array.from(buckets.values()).filter(b => b.scope.startsWith('mechanic_')),
        unlocks: Array.from(buckets.values()).filter(b => b.op === 'unlock' || b.scope === 'atlas' || b.scope === 'tablet_cost')
      },
      blockedConditions,
      economics: {
        preserveTabletUseChancePct: preserveChance,
        knownCostPerRunExalted: hasMissingTabletPrices && knownTabletCost === 0 ? null : Math.round(knownTabletCost * 100) / 100,
        hasUnpricedMaterials: hasMissingTabletPrices,
        profitPerHourStatus: 'unverified_no_drop_rate_model',
        tabletCostDetails: tabletCosts
      }
    };
  }

  /**
   * Deterministic Atlas Optimizer for active Farm Focus + remaining point budget.
   * NEVER mutates the user's tree automatically — returns a confirmable preview plan!
   */
  function generateAtlasOptimizationPreview({
    dataset,
    treeId = 'core',
    currentPlan,
    progressionState = {},
    focusId = 'currency_sustain',
    pointBudget = 75
  }) {
    const ds = dataset || Dataset.buildFullDataset();
    const treeDef = (ds.trees || []).find(t => t.id === treeId);
    if (!treeDef) return { ok: false, message: 'Tree not found.' };

    const focus = (ds.farmFocusProfiles || []).find(f => f.id === focusId) || ds.farmFocusProfiles?.[0];
    const preferred = new Set(focus?.preferredStats || []);
    const indexed = TreeEngine.indexTree(treeDef);
    let workingPlan = currentPlan ? JSON.parse(JSON.stringify(currentPlan)) : TreeEngine.createEmptyAtlasPlan(ds);
    const cap = Math.min(treeDef.maxPoints, Number(pointBudget) || treeDef.maxPoints);

    const addedNodes = [];
    const blockedNodes = [];

    function scoreNode(n) {
      let s = 0;
      for (const eff of (n.effects || [])) {
        if (preferred.has(eff.statId)) s += 25 + (Number(eff.value) || 0) * 0.4;
        else s += 3 + (Number(eff.value) || 0) * 0.05;
      }
      if (n.type === 'notable') s += 8;
      if (n.type === 'keystone') s += 10;
      return s;
    }

    let guard = 0;
    while (guard++ < 40) {
      const alloc = new Set(workingPlan.trees?.[treeId]?.allocated || [treeDef.startNodeId]);
      const spent = TreeEngine.getAllocatedPointCount(indexed, alloc);
      if (spent >= cap) break;

      let bestCandidate = null;
      let bestRatio = -1;

      for (const node of treeDef.nodes) {
        if (alloc.has(node.id) || node.id === treeDef.startNodeId) continue;
        const pathRes = TreeEngine.findShortestPath(indexed, alloc, node.id, progressionState);
        if (!pathRes.reachable) {
          if (!blockedNodes.some(b => b.id === node.id)) {
            blockedNodes.push({ id: node.id, name: node.name, reason: pathRes.blocker?.en || 'Blocked' });
          }
          continue;
        }
        if (spent + pathRes.neededCost > cap) continue;
        const pathValue = pathRes.path.reduce((acc, pId) => {
          const pn = indexed.nodesById.get(pId);
          return acc + (pn ? scoreNode(pn) : 0);
        }, 0);
        const ratio = pathValue / Math.max(1, pathRes.neededCost);
        if (ratio > bestRatio) {
          bestRatio = ratio;
          bestCandidate = { node, pathRes };
        }
      }

      if (!bestCandidate || bestRatio <= 0) break;
      const applied = TreeEngine.allocateNodeWithPath(indexed, workingPlan, bestCandidate.node.id, progressionState, { respectEarnedCap: false });
      if (!applied.ok || !applied.changed) break;
      workingPlan = applied.plan;
      for (const aId of applied.added) addedNodes.push(aId);
    }

    return {
      ok: true,
      treeId,
      focusId: focus?.id || focusId,
      addedNodes,
      blockedNodes,
      previewPlan: workingPlan
    };
  }

  return {
    evaluateStrategyEffects,
    generateAtlasOptimizationPreview
  };
});
