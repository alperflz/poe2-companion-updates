(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./waystone-data'),
      require('./waystone-reward-engine'),
      require('./waystone-difficulty-engine'),
      require('./waystone-synergy-engine'),
      require('./waystone-build-compatibility')
    );
  } else {
    root.PoeWaystoneScoring = factory(
      root.PoeWaystoneData,
      root.PoeWaystoneRewardEngine,
      root.PoeWaystoneDifficultyEngine,
      root.PoeWaystoneSynergyEngine,
      root.PoeWaystoneBuildCompat
    );
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Data, RewardEngine, DifficultyEngine, SynergyEngine, BuildCompat) {
  'use strict';

  function computeDataConfidence(parsed, buildCompat) {
    if (!parsed) return { score: 0, label: 'None', reasons: ['No item parsed.'] };
    if (parsed.unidentified) return { score: 15, label: 'Low (Unidentified)', reasons: ['Item is Unidentified; modifiers are hidden.'] };

    let score = 100;
    const reasons = [];
    const totalAff = parsed.sourceAffixes?.length || 0;
    const unknownCnt = parsed.unknownModifiers?.length || 0;
    if (unknownCnt > 0) {
      const penalty = Math.min(45, unknownCnt * 14);
      score -= penalty;
      reasons.push(`${unknownCnt} unrecognized modifier clause(s) preserved as unknown (-${penalty}%).`);
    }
    if (!parsed.tier && parsed.isWaystone) {
      score -= 18;
      reasons.push('Waystone Tier could not be confirmed from header (-18%).');
    }
    if (parsed.isWaystone && parsed.headerStats?.waystoneDropChance === null && totalAff > 0) {
      score -= 8;
      reasons.push('Clipboard header summary (Waystone Drop Chance / Rarity) omitted; scoring from modifier lines only (-8%).');
    }
    if (parsed.reviveStatus?.source !== 'item_clipboard' && parsed.isWaystone) {
      score -= 5;
      reasons.push('Revive count inferred from modifier count (not explicitly printed in clipboard) (-5%).');
    }
    if (!buildCompat?.available) {
      reasons.push('Build-agnostic mode or missing gear/build profile (map-only evaluation).');
    } else if (buildCompat.missingDataNotes?.length) {
      score -= 4;
      reasons.push('Partial character data notes attached (-4%).');
    }
    const finalScore = Math.max(5, Math.min(100, Math.round(score)));
    const label = finalScore >= 85 ? 'High' : finalScore >= 60 ? 'Moderate' : 'Low';
    return { score: finalScore, label, reasons };
  }

  function evaluateAtlasAndTabletsSetup(parsed, setup = {}) {
    const atlasIds = new Set(setup.atlasNotableIds || []);
    const smallPackNodes = Math.max(0, Math.min(25, Number(setup.smallPackNodes) || 0));
    const smallRarityNodes = Math.max(0, Math.min(25, Number(setup.smallRarityNodes) || 0));
    const tablets = Array.isArray(setup.tablets) ? setup.tablets.slice(0, 4) : [];
    const emotion = setup.liquidEmotionId
      ? (Data.LIQUID_EMOTIONS || []).find(e => e.id === setup.liquidEmotionId) || null
      : null;

    // 1. Waystone Layer
    const waystoneEffects = [];
    if (parsed?.tier) waystoneEffects.push(`Tier ${parsed.tier} (Area Level ${parsed.areaLevel || '?'})`);
    if (parsed?.headerStats?.waystoneDropChance) waystoneEffects.push(`+${parsed.headerStats.waystoneDropChance}% Waystone Drop Chance`);
    if (parsed?.headerStats?.itemRarity) waystoneEffects.push(`+${parsed.headerStats.itemRarity}% Item Rarity`);
    if (parsed?.headerStats?.packSize) waystoneEffects.push(`+${parsed.headerStats.packSize}% Pack Size`);
    if (parsed?.explicitModCount) waystoneEffects.push(`${parsed.explicitModCount} Explicit Modifier(s)`);

    // 2. Atlas Tree Layer
    const atlasEffects = [];
    let atlasPackBonus = smallPackNodes * 2;
    let atlasRarityBonus = smallRarityNodes * 4;
    let atlasBossWaystoneBonus = 0;
    let atlasWaystoneRarity = 0;
    let atlasTabletQty = 0;
    let atlasExtraCityTablet = 0;

    if (smallPackNodes > 0) atlasEffects.push(`+${atlasPackBonus}% Pack Size (${smallPackNodes} small travel node(s) @ 2% min)`);
    if (smallRarityNodes > 0) atlasEffects.push(`+${atlasRarityBonus}% Item Rarity (${smallRarityNodes} small node(s), estimated)`);

    for (const notable of (Data.ATLAS_NOTABLES || [])) {
      if (!atlasIds.has(notable.id)) continue;
      for (const eff of notable.effects) {
        atlasEffects.push(`${notable.name}: ${eff.label}`);
        if (eff.stat === 'pack_size_pct') atlasPackBonus += (eff.value || 0);
        if (eff.stat === 'item_rarity_pct') atlasRarityBonus += (eff.value || 0);
        if (eff.stat === 'boss_waystone_qty_pct') atlasBossWaystoneBonus += (eff.value || 0);
        if (eff.stat === 'waystone_rarity_pct') atlasWaystoneRarity += (eff.value || 0);
        if (eff.stat === 'tablet_qty_pct') atlasTabletQty += (eff.value || 0);
        if (eff.stat === 'extra_tablet_slot_city') atlasExtraCityTablet += (eff.value || 0);
      }
    }

    // 3. Tablets Layer (up to supported slots)
    const maxSlots = (parsed?.estimatedTabletSlots ?? 3) + atlasExtraCityTablet;
    const tabletEffects = [];
    const tabletEncounters = [];
    let tabletRaritySum = 0;
    let tabletPackSum = 0;
    let tabletWaystoneSum = 0;

    for (const tab of tablets) {
      if (!tab) continue;
      if (tab.baseType) tabletEncounters.push(tab.name || tab.baseType);
      const lines = [...(tab.implicits || []), ...(tab.explicits || [])];
      for (const l of lines) {
        tabletEffects.push(`${tab.baseType || 'Tablet'}: ${l}`);
        const rar = /(\d+)%\s+increased Rarity of Items found/i.exec(l);
        if (rar) tabletRaritySum += Number(rar[1]);
        const pack = /(\d+)%\s+increased Pack Size/i.exec(l);
        if (pack) tabletPackSum += Number(pack[1]);
        const ws = /(\d+)%\s+increased Quantity of Waystones/i.exec(l);
        if (ws) tabletWaystoneSum += Number(ws[1]);
      }
    }

    // 4. Delirium / Liquid Emotion Layer
    const emotionEffects = [];
    if (emotion) {
      emotionEffects.push(`${emotion.name}: Players are ${emotion.deliriousPercent}% Delirious · ${emotion.bonusText}`);
    }

    return {
      slotCapacity: maxSlots,
      slottedCount: tablets.length,
      slotWarning: parsed?.isWaystone && tablets.length > maxSlots
        ? `Waystone (${parsed.explicitModCount} mods) normally supports up to ${maxSlots} Tablet slot(s); ${tablets.length} selected.`
        : '',
      layers: {
        baseWaystone: { label: 'Base Waystone', items: waystoneEffects },
        atlasTree: {
          label: 'Atlas Passive Tree',
          items: atlasEffects,
          summary: { atlasPackBonus, atlasRarityBonus, atlasBossWaystoneBonus, atlasWaystoneRarity, atlasTabletQty }
        },
        tablets: {
          label: 'Precursor Tablets',
          items: tabletEffects,
          encounters: tabletEncounters,
          summary: { tabletRaritySum, tabletPackSum, tabletWaystoneSum }
        },
        liquidEmotion: {
          label: 'Delirium Anoint (Liquid Emotion)',
          items: emotionEffects,
          deliriousPercent: emotion?.deliriousPercent || 0
        }
      },
      unverifiedFormulaNote: 'PoE 2 patch scaling between Waystone multipliers, Atlas nodes, and Precursor Tablets may interact diminishingly or multiplicatively per mechanic. Layers are reported separately without fabricating combined totals.'
    };
  }

  function buildCraftAndEconomyAdvice(parsed, scores, difficulty, reward, marketInfo = null) {
    const economy = {
      marketPrice: marketInfo?.priceText || 'Unknown',
      priceSource: marketInfo?.source || 'Not queried (no fabricated market price)',
      craftStatus: '',
      safeCraftActions: [],
      blockedActions: []
    };

    if (!parsed) return economy;
    if (parsed.unidentified) {
      economy.craftStatus = 'Identify first — Unidentified modifiers cannot be scored or crafted.';
      economy.safeCraftActions.push('Use a Scroll of Wisdom before investing currency or entering the map.');
      return economy;
    }

    if (parsed.corrupted) {
      economy.craftStatus = (parsed.explicitModCount || 0) >= 8
        ? `Corrupted ${parsed.explicitModCount}-Mod Endgame Waystone — Locked & Juiced.`
        : 'Corrupted — Modifiers and rarity are permanently locked.';
      economy.blockedActions.push('Cannot apply Orb of Transmutation, Orb of Augmentation, Regal Orb, Exalted Orb, Chaos Orb, Vaal Orb, or Desecration.');
      if ((parsed.explicitModCount || 0) >= 8 && scores.lootScore >= 60) {
        economy.safeCraftActions.push('8–10 Mod corrupted map with strong rarity/density — keep for high-juice Tablet farming or list on Trade (do not vendor).');
      } else if (difficulty.riskLevel === 'Deadly' || (scores.waystoneScore !== null && scores.waystoneScore < 42)) {
        economy.safeCraftActions.push('Not worth risking Portal/Revive loss unless needed for Atlas completion — store or trade if T15/T16 is valuable.');
      } else {
        economy.safeCraftActions.push('Corrupted Waystone is ready to run as-is if Build Compatibility and Revives are acceptable.');
      }
      return economy;
    }

    // Uncorrupted PoE 2 crafting options by rarity & affix count
    if (parsed.rarity === 'normal') {
      economy.craftStatus = 'Normal (0 modifiers) — Craftable baseline.';
      economy.safeCraftActions.push('Apply Orb of Transmutation + Orb of Augmentation (or Orb of Alchemy) before running — 0-mod Waystones give poor sustain and loot.');
      if ((parsed.tier || 0) >= 14) {
        economy.safeCraftActions.push('For T14-T16 farming, upgrade to Rare and check danger rolls before investing Tablets.');
      }
    } else if (parsed.rarity === 'magic') {
      economy.craftStatus = `Magic (${parsed.explicitModCount}/2 mods) — Ready for Regal upgrade.`;
      if (difficulty.riskLevel === 'Deadly' || difficulty.hazards.some(h => h.severity === 'critical')) {
        economy.safeCraftActions.push('Hazardous modifier already present — consider Orb of Alteration/scour-equivalent reroll rather than Regal/Exalting further.');
      } else {
        economy.safeCraftActions.push('Apply Regal Orb to promote to Rare (adds a 3rd affix & increases Tablet slot availability on Atlas).');
      }
    } else if (parsed.rarity === 'rare') {
      const openSlots = Math.max(0, 6 - (parsed.explicitModCount || 0));
      economy.craftStatus = `Rare (${parsed.explicitModCount}/6 explicit mods, ${openSlots} open slot(s)).`;
      if (difficulty.riskLevel === 'Deadly' && scores.lootScore < 55) {
        economy.safeCraftActions.push('High lethality with modest loot return — save high-value Tablets for a cleaner Waystone or reroll with Chaos Orb.');
      } else if (openSlots > 0 && scores.lootScore >= 45 && difficulty.riskLevel !== 'Deadly') {
        economy.safeCraftActions.push(`${openSlots} open affix slot(s) available — Exalted Orb can add Pack Size / Rarity / Waystone Drop Chance, though adding a 6th mod removes remaining Revives.`);
      }
      if ((parsed.tier || 0) === 15 && !parsed.deliriumPercent) {
        economy.safeCraftActions.push('Vaal Orb can corrupt a T15 Waystone up to T16 (risks rerolling mods).');
      }
      if (!reward.metrics.deliriumPercent && scores.lootScore >= 55 && difficulty.riskLevel !== 'Deadly') {
        economy.safeCraftActions.push('Strong candidate to instill with Liquid Emotions (Delirium Anoint) before slotting Precursor Tablets.');
      }
    }
    return economy;
  }

  function buildRecommendation(parsed, waystoneScore, loot, difficulty, synergy, buildCompat, profile) {
    if (!parsed) {
      return {
        action: 'No Waystone Loaded',
        tone: 'neutral',
        headline: 'Paste a PoE 2 Waystone or copy one in-game with Ctrl+C.',
        pros: [],
        warnings: [],
        actionSteps: []
      };
    }
    if (parsed.unidentified) {
      return {
        action: 'Identify First',
        tone: 'warning',
        headline: 'Unidentified Waystones hide all hazard and reward rolls.',
        pros: parsed.tier ? [`Tier ${parsed.tier} (Area Level ${parsed.areaLevel || '?'})`] : [],
        warnings: ['Cannot verify lethality, revives, or sustain until identified.'],
        actionSteps: ['Identify in-game with a Scroll of Wisdom, then re-copy with Ctrl+C.']
      };
    }

    const pros = [];
    const warnings = [];
    const m = loot.metrics || {};

    if ((m.areaItemRarity || 0) >= 25) pros.push(`Strong Area Item Rarity (+${m.areaItemRarity}%)`);
    if ((m.monsterRarity || 0) >= 18) pros.push(`Monster Rarity Bonus (+${m.monsterRarity}%)`);
    if ((parsed.explicitModCount || 0) >= 8) pros.push(`${parsed.explicitModCount}-Mod Corrupted Endgame Scaling`);
    if ((m.packSize || 0) >= 18) pros.push(`High Monster Pack Size (+${m.packSize}%)`);
    if ((m.waystoneDropChance || 0) >= 120) pros.push(`Excellent Waystone Sustain (+${m.waystoneDropChance}%)`);
    if ((m.rareMonsters || 0) >= 25 || (m.rareExtraModsCount || 0) > 0) pros.push('Elevated Rare Monster density/modifiers');
    if (loot.encounters?.length) pros.push(`${loot.encounters.length} bonus encounter(s): ${loot.encounters.map(e => e.name).slice(0, 3).join(', ')}`);
    for (const s of (synergy.lootSynergies || [])) pros.push(`Synergy: ${s.title}`);

    for (const c of (buildCompat.criticalConflicts || [])) warnings.push(`Build Conflict: ${c.title}`);
    for (const s of (synergy.dangerSynergies || [])) warnings.push(`Danger Combo: ${s.title}`);
    for (const h of (difficulty.hazards || []).slice(0, 3)) {
      if (!warnings.some(w => w.includes(h.name))) warnings.push(`${h.name}: ${h.cleanedLine}`);
    }

    let action = 'Run Now';
    let tone = 'positive';
    let headline = `Solid fit for ${profile.name}.`;

    const buildBad = buildCompat.available && buildCompat.compatibilityScore < 50;
    const deadly = difficulty.riskLevel === 'Deadly';
    const highRisk = difficulty.riskLevel === 'High';
    const isHighModJuice = (parsed.explicitModCount || 0) >= 8 || ((m.areaItemRarity || 0) >= 30 && (parsed.tier || 0) >= 14);

    if (buildBad) {
      action = parsed.corrupted ? 'Avoid / Sell to Other Build' : 'Reroll — Build Conflict';
      tone = 'danger';
      headline = `Serious build conflict(s) detected (${buildCompat.compatibilityScore}/100 build fit).`;
    } else if (deadly && profile.riskTolerance === 'low') {
      action = parsed.corrupted ? 'Do Not Run (Safe Profile)' : 'Reroll — Too Lethal';
      tone = 'danger';
      headline = isHighModJuice
        ? `Valuable juiced map (${loot.lootScore}/100 loot), but Deadly (${difficulty.difficultyScore}/100) exceeds Safe Progression tolerance — save or trade.`
        : `Deadly risk (${difficulty.difficultyScore}/100 difficulty) exceeds Safe Progression tolerance.`;
    } else if (deadly && loot.lootScore < 55 && !isHighModJuice) {
      action = parsed.corrupted ? 'High-Risk Skip / Store' : 'Reroll Recommended';
      tone = 'danger';
      headline = `Deadly lethality (${difficulty.difficultyScore}/100) without elite loot return (${loot.lootScore}/100).`;
    } else if (deadly) {
      action = isHighModJuice ? 'High-Value Juiced (High Risk)' : 'High-Risk High-Reward';
      tone = 'warning';
      headline = `Strong loot potential (${loot.lootScore}/100) with Deadly threats (${difficulty.difficultyScore}/100). Check Revives & Tablet investment.`;
    } else if (waystoneScore >= 68 && (loot.lootScore >= 60 || loot.monsterDensityScore >= 62 || isHighModJuice) && !deadly) {
      action = 'High-Value Juicing Candidate';
      tone = 'positive';
      headline = `Top-tier rewards for ${profile.name} with controlled risk (${difficulty.riskLevel}).`;
    } else if (loot.waystoneSustainScore >= 65 && loot.lootScore < 50) {
      action = 'Waystone Sustain Map';
      tone = 'positive';
      headline = 'Ideal for rebuilding Waystone pool rather than heavy Tablet currency investment.';
    } else if (highRisk && waystoneScore < 48) {
      action = parsed.corrupted ? 'Run Carefully or Bench' : 'Consider Reroll / Upgrade';
      tone = 'warning';
      headline = 'Elevated difficulty with below-average returns for selected farming profile.';
    }

    const actionSteps = [];
    if (tone === 'positive' && (parsed.estimatedTabletSlots || 0) >= 2 && loot.lootScore >= 55) {
      actionSteps.push(`Supports up to ${parsed.estimatedTabletSlots} Precursor Tablet(s) — pair with ${profile.shortLabel} Tablets.`);
    }
    if (difficulty.revivesResolved === 0) {
      actionSteps.push('0 Revives remaining — treat as one-shot map instance.');
    }
    if (parsed.unknownModifiers?.length) {
      actionSteps.push(`Review ${parsed.unknownModifiers.length} unrecognized modifier line(s) manually in the Affix List.`);
    }

    return {
      action,
      tone,
      headline,
      pros: [...new Set(pros)].slice(0, 6),
      warnings: [...new Set(warnings)].slice(0, 6),
      actionSteps
    };
  }

  function evaluateMarketValueTier(parsed, reward) {
    if (!parsed || parsed.unidentified) {
      return { grade: 'N/A', label: 'Unidentified', points: 0, tags: [], stashRegex: '' };
    }
    const m = reward?.metrics || {};
    const tier = parsed.tier || 0;
    const modCnt = parsed.explicitModCount || 0;
    const effRarity = Math.round((m.areaItemRarity || 0) + ((m.monsterRarity || 0) * 0.85));
    const pack = m.packSize || 0;
    const rares = m.rareMonsters || 0;
    const del = m.deliriumPercent || 0;
    const hasOverrun = (reward?.encounters || []).some(e => e.tags?.includes('overrun'));

    let pts = 0;
    const tags = [];
    if (tier >= 16) { pts += 24; tags.push('Tier 16'); }
    else if (tier === 15) { pts += 20; tags.push('Tier 15'); }
    else if (tier === 14) { pts += 14; tags.push('Tier 14'); }
    else if (tier >= 11) { pts += 8; tags.push(`Tier ${tier}`); }
    else if (tier > 0) { pts += 2; }

    if (modCnt >= 9) { pts += 28; tags.push(`${modCnt}-Mod Corrupted`); }
    else if (modCnt >= 7) { pts += 20; tags.push(`${modCnt}-Mod Corrupted`); }
    else if (modCnt === 6) { pts += 12; tags.push('6-Mod Rare'); }
    else if (modCnt >= 4) { pts += 6; }

    if (effRarity >= 50) { pts += 28; tags.push(`+${effRarity}% Rarity Value`); }
    else if (effRarity >= 30) { pts += 22; tags.push(`+${effRarity}% Rarity`); }
    else if (effRarity >= 20) { pts += 14; tags.push(`+${effRarity}% Rarity`); }
    else if (effRarity >= 10) { pts += 6; }

    if (pack >= 20) { pts += 10; tags.push(`+${pack}% Pack Size`); }
    else if (pack >= 10) { pts += 5; }

    if (rares >= 30 || (m.rareExtraModsCount || 0) >= 1) {
      pts += 10;
      tags.push(rares >= 30 ? `+${rares}% Rare Monsters` : 'Extra Rare Mod');
    }
    if (hasOverrun) { pts += 16; tags.push('Overrun Abyssal'); }
    if (del >= 20) { pts += 10; tags.push(`${del}% Delirious`); }
    else if (del > 0) { pts += 5; }

    const points = Math.max(0, Math.min(100, pts));
    let grade = 'C';
    let label = 'Standard / Needs Crafting';
    if (points >= 82) { grade = 'S+'; label = 'Chase Endgame (Trade / Heavy Juice)'; }
    else if (points >= 68) { grade = 'S'; label = 'High-Value Endgame Map'; }
    else if (points >= 52) { grade = 'A'; label = 'Strong Farmable Waystone'; }
    else if (points >= 35) { grade = 'B'; label = 'Solid / Sustain Run'; }

    // poe2way-style stash filter regex helper for finding similar high-value maps
    const regexParts = [];
    if (tier >= 15) regexParts.push('"tier: 1[56]"');
    else if (tier >= 14) regexParts.push('"tier: 1[456]"');
    if (effRarity >= 30) regexParts.push('"rity: \\\\+([3-9]\\\\d|\\\\d{3})%"');
    else if (effRarity >= 20) regexParts.push('"rity: \\\\+([2-9]\\\\d|\\\\d{3})%"');
    if (pack >= 20) regexParts.push('"pack size: \\\\+([2-9]\\\\d)%"');
    if (hasOverrun) regexParts.push('"overrun"');

    return {
      grade,
      label,
      points,
      effectiveRarity: effRarity,
      tags: tags.slice(0, 5),
      stashRegex: regexParts.join(' ')
    };
  }

  function analyzeWaystone(parsed, options = {}) {
    const profileKey = options.profileId && Data.FARMING_PROFILES[options.profileId] ? options.profileId : 'balanced';
    const profileBase = Data.FARMING_PROFILES[profileKey];
    const weights = profileKey === 'custom' && options.customWeights
      ? normalizeWeights(options.customWeights)
      : profileBase.weights;
    const profile = { ...profileBase, weights };

    const reward = RewardEngine.evaluateRewards(parsed);
    const difficulty = DifficultyEngine.evaluateDifficulty(parsed);
    const synergy = SynergyEngine.evaluateSynergies(parsed, reward, difficulty);
    const buildCompat = BuildCompat.evaluateBuildCompatibility(parsed, difficulty, options.buildContext || { mode: 'generic' });
    const dataConfidence = computeDataConfidence(parsed, buildCompat);
    const setupBreakdown = evaluateAtlasAndTabletsSetup(parsed, options.setup || {});
    const valueTier = evaluateMarketValueTier(parsed, reward);

    let waystoneScore = null;
    if (parsed && !parsed.unidentified && reward.available && difficulty.available) {
      const safetyScore = Math.max(0, 100 - difficulty.difficultyScore);
      let raw =
        (reward.lootScore * weights.loot) +
        (reward.monsterDensityScore * weights.density) +
        (reward.waystoneSustainScore * weights.sustain) +
        (reward.monsterQualityScore * weights.monsterQuality) +
        (safetyScore * weights.safety);

      // Profile-specific speed penalty for slows/high monster life
      if (profile.penalizeClearSlows) {
        const hasSlow = (parsed.allEffects || []).some(e => e.tags?.includes('clear_slow'));
        if (hasSlow) raw -= 10;
      }
      // High-Mod & High-Rarity PoE 2 Endgame Value calibration for farming profiles (non-HC/safe)
      if (profile.riskTolerance !== 'low') {
        const juiceBonus = Math.round(Math.max(0, (valueTier.points - 48) * 0.28));
        raw += Math.min(14, juiceBonus);
      }
      // Synergy bonus/penalty nudge (capped so subscores remain clear)
      raw += Math.max(-10, Math.min(14, synergy.netSynergyDelta * 0.35));

      // Personal build conflict nudge ONLY if personal build context active
      if (buildCompat.available && buildCompat.compatibilityScore < 60) {
        raw -= Math.round((60 - buildCompat.compatibilityScore) * 0.25);
      }
      waystoneScore = Math.max(0, Math.min(100, Math.round(raw)));
    }

    const recommendation = buildRecommendation(parsed, waystoneScore, reward, difficulty, synergy, buildCompat, profile);
    const economy = buildCraftAndEconomyAdvice(parsed, { waystoneScore, ...reward }, difficulty, reward, options.marketInfo);

    return {
      analyzedAt: Date.now(),
      profile,
      parsed,
      valueTier,
      scores: {
        waystoneScore,
        lootScore: reward.lootScore,
        difficultyScore: difficulty.difficultyScore,
        clearDifficulty: difficulty.clearDifficulty,
        monsterDensityScore: reward.monsterDensityScore,
        monsterQualityScore: reward.monsterQualityScore,
        waystoneSustainScore: reward.waystoneSustainScore,
        buildCompatibilityScore: buildCompat.compatibilityScore,
        riskLevel: difficulty.riskLevel,
        dataConfidence: dataConfidence.score
      },
      dataConfidence,
      reward,
      difficulty,
      synergy,
      buildCompat,
      recommendation,
      economy,
      setupBreakdown
    };
  }

  function normalizeWeights(w = {}) {
    const raw = {
      loot: Math.max(0, Number(w.loot) || 0),
      density: Math.max(0, Number(w.density) || 0),
      monsterQuality: Math.max(0, Number(w.monsterQuality) || 0),
      sustain: Math.max(0, Number(w.sustain) || 0),
      safety: Math.max(0, Number(w.safety) || 0)
    };
    const sum = raw.loot + raw.density + raw.monsterQuality + raw.sustain + raw.safety;
    if (sum <= 0) return Data.FARMING_PROFILES.balanced.weights;
    return {
      loot: raw.loot / sum,
      density: raw.density / sum,
      monsterQuality: raw.monsterQuality / sum,
      sustain: raw.sustain / sum,
      safety: raw.safety / sum
    };
  }

  function compareWaystones(items, options = {}) {
    const sortBy = options.sortBy || 'waystoneScore';
    const analyzed = (items || []).map((entry, idx) => {
      const result = entry.scores ? entry : analyzeWaystone(entry, options);
      return {
        compareIndex: idx,
        id: entry.id || `cmp_${idx}`,
        ...result
      };
    });

    const tiers = [...new Set(analyzed.map(a => a.parsed?.tier).filter(Boolean))];
    const tierMismatch = tiers.length > 1;

    const getVal = (item, key) => {
      if (key === 'difficultyScore') return item.scores.difficultyScore ?? 999; // lowest difficulty is safest
      return item.scores[key] ?? -1;
    };

    const ranked = [...analyzed].sort((a, b) => {
      if (sortBy === 'difficultyScore') return getVal(a, 'difficultyScore') - getVal(b, 'difficultyScore');
      return getVal(b, sortBy) - getVal(a, sortBy);
    });

    const bestIds = {
      overall: [...analyzed].sort((a, b) => (b.scores.waystoneScore ?? -1) - (a.scores.waystoneScore ?? -1))[0]?.id || null,
      loot: [...analyzed].sort((a, b) => (b.scores.lootScore ?? -1) - (a.scores.lootScore ?? -1))[0]?.id || null,
      sustain: [...analyzed].sort((a, b) => (b.scores.waystoneSustainScore ?? -1) - (a.scores.waystoneSustainScore ?? -1))[0]?.id || null,
      safest: [...analyzed].sort((a, b) => (a.scores.difficultyScore ?? 999) - (b.scores.difficultyScore ?? 999))[0]?.id || null
    };

    return {
      items: ranked,
      sortBy,
      tierMismatch,
      tiersPresent: tiers.sort((a, b) => a - b),
      tierWarning: tierMismatch
        ? `Comparing different Waystone Tiers (${tiers.map(t => 'T' + t).join(', ')}) — Area Level and monster baseline scaling differ.`
        : '',
      bestIds
    };
  }

  return {
    analyzeWaystone,
    compareWaystones,
    evaluateAtlasAndTabletsSetup,
    computeDataConfidence,
    normalizeWeights
  };
});
