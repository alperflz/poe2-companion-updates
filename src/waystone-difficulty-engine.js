(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PoeWaystoneDifficultyEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function scaleContribution(ef) {
    const base = ef.threatBaseWeight || 0;
    if (!base) return 0;
    if (!Number.isFinite(ef.value) || ef.statUnit === 'flag') return base;
    // Scale proportionally when value has meaningful range (avoid fake multipliers)
    switch (ef.modId) {
      case 'ws_player_max_res':
        return Math.round(Math.abs(ef.value) * 3.4); // -8% -> 27 pts
      case 'ws_less_recovery':
        return Math.round(ef.value * 0.62); // 40% -> 25 pts
      case 'ws_less_cooldown':
        return Math.round(ef.value * 0.45);
      case 'ws_extra_fire':
      case 'ws_extra_cold':
      case 'ws_extra_lightning':
      case 'ws_extra_chaos':
        return Math.round(Math.max(8, ef.value * 1.15)); // 19% -> 22 pts
      case 'ws_monster_ele_pen':
        return Math.round(Math.max(10, ef.value * 1.55)); // 14% -> 22 pts
      case 'ws_monster_speed':
        return Math.round(Math.max(10, ef.value * 1.35)); // 15% -> 20 pts
      case 'ws_monster_crit_chance':
        return Math.round(Math.max(6, ef.value * 0.068)); // 240% -> 16 pts
      case 'ws_monster_crit_bonus':
        return Math.round(Math.max(5, ef.value * 0.55)); // 25% -> 14 pts
      case 'ws_additional_projectiles':
        return Math.round(ef.value * 7); // 3 proj -> 21 pts
      case 'ws_monster_more_life':
        return Math.round(Math.max(8, ef.value * 0.72)); // 25% -> 18 pts
      case 'ws_deliriousness_enchant':
        return Math.round(ef.value * 0.52); // 50% -> 26 pts
      case 'ws_rare_additional_mod':
        return Math.round(ef.value * 13);
      default:
        return base;
    }
  }

  function evaluateDifficulty(parsed) {
    if (!parsed || parsed.unidentified) {
      return {
        available: false,
        difficultyScore: null,
        clearDifficulty: null,
        riskLevel: parsed?.unidentified ? 'Unknown (Unidentified)' : 'Unknown',
        subScores: {
          offensiveThreat: null,
          defensiveMonsterScaling: null,
          playerDebuffs: null,
          crowdDensityPressure: null,
          reviveFailureRisk: null
        },
        hazards: [],
        breakdown: []
      };
    }

    const effects = (parsed.allEffects || []).filter(e => e.matched);
    let offensive = 0;
    let defensive = 0;
    let playerDebuffs = 0;
    let crowd = 0;
    const hazards = [];
    const breakdown = [];

    for (const ef of effects) {
      const pts = scaleContribution(ef);
      if (pts <= 0) continue;
      if (ef.difficultyClass === 'offensive') {
        offensive += pts;
      } else if (ef.difficultyClass === 'defensive') {
        defensive += pts;
      } else if (ef.difficultyClass === 'player_debuff') {
        playerDebuffs += pts;
      } else if (ef.difficultyClass === 'crowd_density') {
        crowd += pts;
      }

      if (pts >= 8) {
        hazards.push({
          modId: ef.modId,
          name: ef.name,
          cleanedLine: ef.cleanedLine,
          category: ef.difficultyClass,
          points: pts,
          severity: pts >= 20 ? 'critical' : pts >= 14 ? 'high' : 'moderate',
          tags: ef.tags || []
        });
      }
      breakdown.push({
        category: ef.difficultyClass,
        label: ef.cleanedLine,
        points: pts
      });
    }

    // Header-derived crowd pressure (when Pack Size / Rare Monsters come from compound affix totals in header)
    const hdr = parsed.headerStats || {};
    if (crowd === 0) {
      if ((hdr.packSize || 0) > 0) crowd += Math.min(14, Math.round(hdr.packSize * 0.45));
      if ((hdr.rareMonsters || 0) > 0) crowd += Math.min(12, Math.round(hdr.rareMonsters * 0.25));
      if ((hdr.magicMonsters || 0) > 0) crowd += Math.min(8, Math.round(hdr.magicMonsters * 0.18));
    }

    // Revive & Failure Risk dimension
    const revives = parsed.reviveStatus?.explicitValue !== null
      ? parsed.reviveStatus.explicitValue
      : parsed.reviveStatus?.estimatedValue;
    let reviveRisk = 0;
    if (revives === 0) reviveRisk += 26;
    else if (revives === 1) reviveRisk += 18;
    else if (revives === 2) reviveRisk += 11;
    else if (revives !== null && revives <= 4) reviveRisk += 4;
    if (parsed.corrupted) reviveRisk += 4;

    if (revives === 0) {
      hazards.push({
        modId: 'revives_zero',
        name: 'Zero Revives Available',
        cleanedLine: parsed.reviveStatus.source === 'item_clipboard' ? '0 Revives Remaining' : '0 Revives Remaining (Est. from 6+ mods)',
        category: 'revive_risk',
        points: 26,
        severity: 'high',
        tags: ['zero_revives']
      });
    }

    // Tier baseline pressure (T15-16 Lv79-80 hits meaningfully harder than T1 Lv65)
    const tierBaseline = parsed.tier ? Math.round((parsed.tier / 16) * 14) : 4;

    const norm = (val, maxExpected) => Math.max(0, Math.min(100, Math.round((val / maxExpected) * 100)));
    const subScores = {
      offensiveThreat: norm(offensive, 72),
      defensiveMonsterScaling: norm(defensive, 48),
      playerDebuffs: norm(playerDebuffs, 60),
      crowdDensityPressure: norm(crowd, 48),
      reviveFailureRisk: norm(reviveRisk, 32)
    };

    // Overall Difficulty Score (0-100, higher = harder)
    const rawDifficulty =
      tierBaseline +
      (subScores.offensiveThreat * 0.34) +
      (subScores.playerDebuffs * 0.28) +
      (subScores.defensiveMonsterScaling * 0.14) +
      (subScores.crowdDensityPressure * 0.12) +
      (subScores.reviveFailureRisk * 0.12);

    const difficultyScore = Math.max(0, Math.min(100, Math.round(rawDifficulty)));

    // Clear Difficulty (how much build slow-down / EHP / DPS check the map puts on fast clearing)
    const slowAndDefenseTax =
      (subScores.defensiveMonsterScaling * 0.42) +
      (subScores.crowdDensityPressure * 0.24) +
      (subScores.offensiveThreat * 0.20) +
      (subScores.playerDebuffs * 0.14);
    const clearDifficulty = Math.max(0, Math.min(100, Math.round(slowAndDefenseTax + (tierBaseline * 0.5))));

    hazards.sort((a, b) => b.points - a.points);

    let riskLevel = 'Safe';
    const criticalCount = hazards.filter(h => h.severity === 'critical').length;
    if (difficultyScore >= 68 || (criticalCount >= 2 && difficultyScore >= 55)) {
      riskLevel = 'Deadly';
    } else if (difficultyScore >= 44 || criticalCount >= 1) {
      riskLevel = 'High';
    } else if (difficultyScore >= 24) {
      riskLevel = 'Moderate';
    }

    return {
      available: true,
      difficultyScore,
      clearDifficulty,
      riskLevel,
      revivesResolved: revives,
      reviveSource: parsed.reviveStatus?.source,
      subScores,
      hazards,
      breakdown
    };
  }

  return {
    evaluateDifficulty
  };
});
