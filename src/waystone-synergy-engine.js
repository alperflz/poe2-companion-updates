(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./waystone-data'));
  } else {
    root.PoeWaystoneSynergyEngine = factory(root.PoeWaystoneData);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Data) {
  'use strict';

  function evaluateSynergies(parsed, rewardResult, difficultyResult) {
    if (!parsed || parsed.unidentified) {
      return {
        available: false,
        dangerSynergies: [],
        lootSynergies: [],
        allSynergies: [],
        netSynergyDelta: 0
      };
    }

    const activeTags = new Set();
    for (const ef of (parsed.allEffects || [])) {
      if (!ef.matched) continue;
      for (const t of (ef.tags || [])) activeTags.add(t);
    }

    const deliriumPct = rewardResult?.metrics?.deliriumPercent || parsed.headerStats?.deliriumPercent || 0;
    if (deliriumPct > 0) activeTags.add('delirium_any');
    if (deliriumPct >= 20) activeTags.add('delirium_high');

    const revives = difficultyResult?.revivesResolved;
    if (revives === 0) activeTags.add('zero_revives');

    if ((rewardResult?.metrics?.rareMonsters || 0) > 0) activeTags.add('rare_monsters');
    if ((rewardResult?.metrics?.magicMonsters || 0) > 0) activeTags.add('magic_monsters');
    if ((rewardResult?.metrics?.packSize || 0) > 0) activeTags.add('pack_size');
    if ((rewardResult?.metrics?.areaItemRarity || 0) > 0) activeTags.add('item_rarity');
    if ((rewardResult?.metrics?.waystoneDropChance || 0) > 0) activeTags.add('waystone_drop');

    const rules = Data?.SYNERGY_RULES || [];
    const triggered = [];

    for (const rule of rules) {
      const hasAll = !rule.allTags || rule.allTags.every(t => activeTags.has(t));
      const hasAny = !rule.anyTags || rule.anyTags.some(t => activeTags.has(t));
      const hasOtherAny = !rule.otherAnyTags || rule.otherAnyTags.some(t => activeTags.has(t));
      if (hasAll && hasAny && hasOtherAny) {
        triggered.push({
          id: rule.id,
          kind: rule.kind,
          basis: rule.basis,
          severity: rule.severity,
          title: rule.title,
          explanation: rule.explanation,
          scoreImpact: rule.scoreImpact
        });
      }
    }

    const dangerSynergies = triggered.filter(s => s.kind === 'danger');
    const lootSynergies = triggered.filter(s => s.kind === 'loot');
    const netSynergyDelta = triggered.reduce((acc, s) => acc + (s.scoreImpact || 0), 0);

    return {
      available: true,
      dangerSynergies,
      lootSynergies,
      allSynergies: triggered,
      netSynergyDelta
    };
  }

  return {
    evaluateSynergies
  };
});
