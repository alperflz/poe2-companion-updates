(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PoeWaystoneRewardEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function sumEffects(effects, pred) {
    let total = 0;
    let found = false;
    for (const ef of effects) {
      if (!pred(ef)) continue;
      if (Number.isFinite(ef.value)) {
        total += ef.value;
        found = true;
      }
    }
    return { total, found };
  }

  function evaluateRewards(parsed) {
    if (!parsed || parsed.unidentified) {
      return {
        available: false,
        reason: parsed?.unidentified ? 'Unidentified item — identify in-game before evaluating rewards.' : 'No Waystone loaded.',
        lootScore: null,
        monsterDensityScore: null,
        monsterQualityScore: null,
        waystoneSustainScore: null,
        metrics: {
          areaItemRarity: null,
          bossOrConditionalRarity: null,
          itemQuantity: null,
          bossQuantity: null,
          packSize: null,
          magicPackSize: null,
          magicMonsters: null,
          rareMonsters: null,
          rareExtraModsCount: 0,
          monsterEffectiveness: null,
          waystoneDropChance: null,
          bossWaystoneBonus: null,
          tabletDropBonus: null,
          goldFound: null,
          experienceGain: null,
          deliriumPercent: parsed?.headerStats?.deliriumPercent || 0
        },
        encounters: [],
        breakdown: []
      };
    }

    const effects = (parsed.allEffects || []).filter(e => e.matched);
    const hdr = parsed.headerStats || {};

    // Explicit Area Rarity vs Boss/Conditional Rarity (never mixed)
    const affixRarity = sumEffects(effects, e => e.modId === 'ws_item_rarity_map');
    const areaItemRarity = Number.isFinite(hdr.itemRarity)
      ? Math.max(hdr.itemRarity, affixRarity.total)
      : (affixRarity.found ? affixRarity.total : null);
    const monsterRarity = Number.isFinite(hdr.monsterRarity) ? hdr.monsterRarity : null;

    const bossRarity = sumEffects(effects, e => e.modId === 'ws_boss_rarity');
    const bossOrConditionalRarity = bossRarity.found ? bossRarity.total : null;

    // General Item Quantity — strictly null unless explicitly stated on Waystone or mod (never fabricated!)
    const affixQty = sumEffects(effects, e => e.modId === 'ws_item_quantity_map');
    const itemQuantity = Number.isFinite(hdr.itemQuantity)
      ? Math.max(hdr.itemQuantity, affixQty.total)
      : (affixQty.found ? affixQty.total : null);
    const bossQty = sumEffects(effects, e => e.modId === 'ws_boss_qty');

    // Pack Size vs Magic Pack Size
    const affixPackSize = sumEffects(effects, e => e.modId === 'ws_pack_size_map');
    const packSize = Number.isFinite(hdr.packSize)
      ? Math.max(hdr.packSize, affixPackSize.total)
      : (affixPackSize.found ? affixPackSize.total : null);
    const affixMagicPack = sumEffects(effects, e => e.modId === 'ws_magic_pack_size');
    const magicPackSize = affixMagicPack.found ? affixMagicPack.total : null;

    // Monster Composition
    const affixMagicMon = sumEffects(effects, e => e.modId === 'ws_magic_monsters');
    const magicMonsters = Number.isFinite(hdr.magicMonsters)
      ? Math.max(hdr.magicMonsters, affixMagicMon.total)
      : (affixMagicMon.found ? affixMagicMon.total : null);

    const affixRareMon = sumEffects(effects, e => e.modId === 'ws_rare_monsters');
    const rareMonsters = Number.isFinite(hdr.rareMonsters)
      ? Math.max(hdr.rareMonsters, affixRareMon.total)
      : (affixRareMon.found ? affixRareMon.total : null);

    const rareExtraMods = sumEffects(effects, e => e.modId === 'ws_rare_additional_mod');
    const rareSurpassingChance = sumEffects(effects, e => e.modId === 'ws_rare_monster_surpassing_mod');

    const affixEff = sumEffects(effects, e => e.modId === 'ws_monster_effectiveness');
    const monsterEffectiveness = Number.isFinite(hdr.monsterEffectiveness)
      ? Math.max(hdr.monsterEffectiveness, affixEff.total)
      : (affixEff.found ? affixEff.total : null);

    // Waystone Sustain (strictly separated from general loot)
    const affixWaystoneDrop = sumEffects(effects, e => e.modId === 'ws_waystone_quantity_map');
    const waystoneDropChance = Number.isFinite(hdr.waystoneDropChance)
      ? Math.max(hdr.waystoneDropChance, affixWaystoneDrop.total)
      : (affixWaystoneDrop.found ? affixWaystoneDrop.total : null);

    const bossWsBonus = sumEffects(effects, e => e.modId === 'ws_boss_waystone_chance');
    const tabletDrop = sumEffects(effects, e => e.modId === 'ws_tablet_drop_area');
    const goldFound = sumEffects(effects, e => e.modId === 'ws_gold_found');
    const xpGain = sumEffects(effects, e => e.modId === 'ws_experience_gain');
    const extraPacks = sumEffects(effects, e => e.modId === 'ws_additional_packs');
    const deliriumPercent = hdr.deliriumPercent || 0;

    // Encounter detection
    const encounterMap = new Map();
    for (const ef of effects) {
      if (ef.effectScope !== 'league_mechanic' && !ef.tags?.includes('encounter')) continue;
      const key = ef.modId || ef.name;
      if (!encounterMap.has(key)) {
        encounterMap.set(key, {
          name: ef.name,
          detail: ef.cleanedLine,
          tags: ef.tags
        });
      }
    }
    if (deliriumPercent > 0 && !encounterMap.has('ws_deliriousness_enchant')) {
      encounterMap.set('ws_deliriousness_enchant', {
        name: 'Delirium Layer',
        detail: `${deliriumPercent}% Delirious`,
        tags: ['delirium']
      });
    }
    const encounters = [...encounterMap.values()];

    // === TRANSPARENT SUB-SCORING (0-100) ===
    const breakdown = [];
    const tierFactor = parsed.tier ? Math.min(20, Math.round((parsed.tier / 16) * 20)) : 8;

    // 1. Monster Density Score (Pack size + Magic pack size + Magic monsters + Additional packs + Swarm encounters)
    let densityScore = 10;
    if (packSize > 0) {
      const pts = Math.min(42, packSize * 1.15);
      densityScore += pts;
      breakdown.push({ dimension: 'Density', label: `Pack Size (+${packSize}%)`, points: Math.round(pts) });
    }
    if (magicPackSize > 0) {
      const pts = Math.min(18, magicPackSize * 0.45);
      densityScore += pts;
      breakdown.push({ dimension: 'Density', label: `Magic Pack Size (+${magicPackSize}%)`, points: Math.round(pts) });
    }
    if (magicMonsters > 0) {
      const pts = Math.min(18, magicMonsters * 0.35);
      densityScore += pts;
      breakdown.push({ dimension: 'Density', label: `Magic Monsters (+${magicMonsters}%)`, points: Math.round(pts) });
    }
    if (extraPacks.found && extraPacks.total > 0) {
      const pts = Math.min(14, extraPacks.total * 2.5);
      densityScore += pts;
      breakdown.push({ dimension: 'Density', label: `Additional Monster Packs (${extraPacks.total})`, points: Math.round(pts) });
    }
    if (encounters.some(e => e.tags.includes('breach') || e.tags.includes('abyss'))) {
      densityScore += 12;
      breakdown.push({ dimension: 'Density', label: 'High-density encounter (Breach/Abyss)', points: 12 });
    }

    // 2. Monster Quality Score (Rare Monsters + Monster Rarity + Extra Rare Modifiers + Effectiveness + Boss Mods + Tier)
    let qualityScore = Math.round(tierFactor * 0.6);
    if (monsterRarity > 0) {
      const pts = Math.min(22, monsterRarity * 0.7);
      qualityScore += pts;
      breakdown.push({ dimension: 'Monster Quality', label: `Monster Rarity (+${monsterRarity}%)`, points: Math.round(pts) });
    }
    if (rareMonsters > 0) {
      const pts = Math.min(34, rareMonsters * 0.65);
      qualityScore += pts;
      breakdown.push({ dimension: 'Monster Quality', label: `Rare Monsters (+${rareMonsters}%)`, points: Math.round(pts) });
    }
    if (rareExtraMods.found && rareExtraMods.total > 0) {
      const pts = Math.min(28, rareExtraMods.total * 16);
      qualityScore += pts;
      breakdown.push({ dimension: 'Monster Quality', label: `Rare Monsters +${rareExtraMods.total} Modifier(s)`, points: Math.round(pts) });
    }
    if (rareSurpassingChance.found && rareSurpassingChance.total > 0) {
      const pts = Math.min(18, rareSurpassingChance.total * 0.45);
      qualityScore += pts;
      breakdown.push({ dimension: 'Monster Quality', label: `Rare Extra Modifier Chance (+${rareSurpassingChance.total}%)`, points: Math.round(pts) });
    }
    if (monsterEffectiveness > 0) {
      const pts = Math.min(18, monsterEffectiveness * 0.55);
      qualityScore += pts;
      breakdown.push({ dimension: 'Monster Quality', label: `Monster Effectiveness (+${monsterEffectiveness}%)`, points: Math.round(pts) });
    }

    // 3. Loot Score (Area Rarity + Explicit Item Quantity + Density interaction + Encounters + Delirium)
    let lootScore = Math.round(tierFactor * 0.75);
    if (areaItemRarity > 0) {
      const pts = Math.min(36, areaItemRarity * 0.36);
      lootScore += pts;
      breakdown.push({ dimension: 'Loot', label: `Area Item Rarity (+${areaItemRarity}%)`, points: Math.round(pts) });
    }
    if (itemQuantity > 0) {
      const pts = Math.min(26, itemQuantity * 1.1);
      lootScore += pts;
      breakdown.push({ dimension: 'Loot', label: `Explicit Item Quantity (+${itemQuantity}%)`, points: Math.round(pts) });
    }
    if (deliriumPercent > 0) {
      const pts = Math.min(22, deliriumPercent * 0.42);
      lootScore += pts;
      breakdown.push({ dimension: 'Loot', label: `Delirium Layer (${deliriumPercent}% Delirious)`, points: Math.round(pts) });
    }
    if (packSize > 0 || rareMonsters > 0) {
      const pts = Math.min(16, ((packSize || 0) * 0.3) + ((rareMonsters || 0) * 0.15));
      lootScore += pts;
      breakdown.push({ dimension: 'Loot', label: 'Pack / Rare Drop Frequency', points: Math.round(pts) });
    }
    if (encounters.length) {
      const pts = Math.min(14, encounters.length * 5);
      lootScore += pts;
      breakdown.push({ dimension: 'Loot', label: `Bonus Encounters (${encounters.length})`, points: Math.round(pts) });
    }
    if (bossOrConditionalRarity > 0 || (bossQty.found && bossQty.total > 0)) {
      const pts = Math.min(12, ((bossOrConditionalRarity || 0) * 0.15) + ((bossQty.total || 0) * 0.25));
      lootScore += pts;
      breakdown.push({ dimension: 'Loot', label: 'Conditional Boss Drop Bonuses', points: Math.round(pts) });
    }

    // 4. Waystone Sustain Score (Kept separate from Currency/General Loot!)
    let sustainScore = parsed.tier ? Math.min(18, Math.round((parsed.tier / 16) * 18)) : 6;
    if (waystoneDropChance > 0) {
      const pts = Math.min(62, waystoneDropChance * 0.28);
      sustainScore += pts;
      breakdown.push({ dimension: 'Sustain', label: `Waystone Drop Chance (+${waystoneDropChance}%)`, points: Math.round(pts) });
    } else if (parsed.explicitModCount > 0) {
      const est = Math.min(30, parsed.explicitModCount * 6);
      sustainScore += est;
      breakdown.push({ dimension: 'Sustain', label: `${parsed.explicitModCount} Explicit Mods (Suffix Sustain Scaling)`, points: est });
    }
    if (bossWsBonus.found && bossWsBonus.total > 0) {
      const pts = Math.min(18, bossWsBonus.total * 0.5);
      sustainScore += pts;
      breakdown.push({ dimension: 'Sustain', label: `Boss Higher-Tier Waystone Bonus (+${bossWsBonus.total}%)`, points: Math.round(pts) });
    }
    if (tabletDrop.found && tabletDrop.total > 0) {
      const pts = Math.min(12, tabletDrop.total * 0.35);
      sustainScore += pts;
      breakdown.push({ dimension: 'Sustain', label: `Increased Tablets Found (+${tabletDrop.total}%)`, points: Math.round(pts) });
    }

    const clamp = v => Math.max(0, Math.min(100, Math.round(v)));

    return {
      available: true,
      lootScore: clamp(lootScore),
      monsterDensityScore: clamp(densityScore),
      monsterQualityScore: clamp(qualityScore),
      waystoneSustainScore: clamp(sustainScore),
      metrics: {
        areaItemRarity,
        monsterRarity,
        bossOrConditionalRarity,
        itemQuantity,
        bossQuantity: bossQty.found ? bossQty.total : null,
        packSize,
        magicPackSize,
        magicMonsters,
        rareMonsters,
        rareExtraModsCount: rareExtraMods.found ? rareExtraMods.total : 0,
        monsterEffectiveness,
        waystoneDropChance,
        bossWaystoneBonus: bossWsBonus.found ? bossWsBonus.total : null,
        tabletDropBonus: tabletDrop.found ? tabletDrop.total : null,
        goldFound: goldFound.found ? goldFound.total : null,
        experienceGain: xpGain.found ? xpGain.total : null,
        deliriumPercent
      },
      encounters,
      breakdown
    };
  }

  return {
    evaluateRewards
  };
});
