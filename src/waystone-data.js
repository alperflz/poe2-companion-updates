(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PoeWaystoneData = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DATASET_METADATA = {
    schemaVersion: '1.0.0',
    datasetVersion: '2026.12.ws-v1',
    gamePatch: 'PoE 2 — Conquerors of Wraeclast (1.0)',
    activeLeagueDefault: 'Conquerors of Wraeclast',
    lastVerifiedDate: '2026-12-25',
    sources: {
      primary: [
        {
          name: 'Official GGG Trade Stat & Item Catalogue',
          url: 'https://www.pathofexile.com/developer/docs',
          bundledAsset: 'assets/trade-stats.json.gz, assets/trade-items.json.gz',
          role: 'Canonical PoE 2 stat IDs, Waystone & Tablet base types, official English mod text'
        },
        {
          name: 'Path of Exile 2 Official Site',
          url: 'https://www.pathofexile.com/',
          role: 'Game patch rules, Waystone tiers, Revive & Tablet system structure'
        }
      ],
      secondary: [
        {
          name: 'PoE2DB Waystones Database',
          url: 'https://poe2db.tw/us/Waystones',
          subUrls: [
            'https://poe2db.tw/us/Waystones_low_tier',
            'https://poe2db.tw/us/Waystones_mid_tier',
            'https://poe2db.tw/us/Waystones_top_tier'
          ],
          role: 'Prefix/suffix separation, tier bracket bounds, compound affix pairings'
        },
        {
          name: 'PoE2 Wiki',
          url: 'https://www.poe2wiki.net/wiki/Waystone',
          role: 'Mechanic rules verification (T1-T16 area levels, Tablet slots, Revive rules)'
        }
      ]
    },
    supportedFeatures: [
      'waystone_tiers_1_16',
      'tier_brackets_low_mid_top',
      'compound_affix_decomposition',
      'precursor_tablets_standard_and_unique',
      'liquid_emotions_delirium',
      'atlas_passive_scope_separation',
      'atomic_offline_dataset_verification'
    ],
    limitations: [
      'Exact internal GGG spawn weights are marked Unknown (null) where not verified from primary sources.',
      'Combined multiplicative/diminishing return formulas between Waystone + Tablet + Atlas multipliers vary by patch; Setup Inspector reports separate layers cleanly unless exact stacking is verified.',
      'Generic Item Quantity is only reported when explicitly present on the item or modifier text and never fabricated.'
    ]
  };

  function stableStringify(value) {
    if (value === null || typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
    const keys = Object.keys(value).sort();
    return '{' + keys.map(k => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}';
  }

  function computeChecksum(payload) {
    const str = typeof payload === 'string' ? payload : stableStringify(payload);
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (ch + i);
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    return ('00000000' + h1.toString(16)).slice(-8) + ('00000000' + h2.toString(16)).slice(-8);
  }

  const TIER_TABLE = Array.from({ length: 16 }, (_, idx) => {
    const tier = idx + 1;
    const areaLevel = 64 + tier; // PoE 2 T1 = Level 65 ... T16 = Level 80
    const bracket = tier <= 5 ? 'low' : tier <= 10 ? 'mid' : 'top';
    const bracketLabel = bracket === 'low' ? 'Low Tier (T1-T5)' : bracket === 'mid' ? 'Mid Tier (T6-T10)' : 'Top Tier (T11-T16)';
    return { tier, areaLevel, bracket, bracketLabel, baseType: `Waystone (Tier ${tier})` };
  });

  function getTierInfo(tier) {
    const n = Number(tier);
    if (!Number.isFinite(n) || n < 1 || n > 16) return null;
    return TIER_TABLE[Math.round(n) - 1] || null;
  }

  const TABLET_BASE_TYPES = [
    { baseType: 'Breach Tablet', mechanic: 'breach', defaultImplicit: 'Adds an Otherworldy Breach to a Map' },
    { baseType: 'Delirium Tablet', mechanic: 'delirium', defaultImplicit: 'Adds a Mirror of Delirium to a Map' },
    { baseType: 'Ritual Tablet', mechanic: 'ritual', defaultImplicit: 'Adds Ritual Altars to a Map' },
    { baseType: 'Expedition Tablet', mechanic: 'expedition', defaultImplicit: 'Adds a Kalguuran Expedition to a Map' },
    { baseType: 'Abyss Tablet', mechanic: 'abyss', defaultImplicit: 'Adds Abysses to a Map' },
    { baseType: 'Irradiated Tablet', mechanic: 'irradiated', defaultImplicit: 'Irradiates Maps (+1 Monster Level / Tower area bonus where applicable)' },
    { baseType: 'Overseer Tablet', mechanic: 'boss', defaultImplicit: 'Empowers the Map Boss of a Map' },
    { baseType: 'Temple Tablet', mechanic: 'temple', defaultImplicit: 'Modifies Maps with Temple encounters' }
  ];

  const UNIQUE_TABLETS = [
    { name: 'Anoint in Blood', baseType: 'Irradiated Tablet' },
    { name: 'Clear Skies', baseType: 'Delirium Tablet' },
    { name: 'Cruel Hegemony', baseType: 'Overseer Tablet' },
    { name: 'Forgotten By Time', baseType: 'Expedition Tablet' },
    { name: 'Freedom of Faith', baseType: 'Ritual Tablet' },
    { name: 'Mastered Domain', baseType: 'Irradiated Tablet' },
    { name: 'Season of the Hunt', baseType: 'Overseer Tablet' },
    { name: 'The Grand Project', baseType: 'Irradiated Tablet' },
    { name: 'Unforeseen Consequences', baseType: 'Abyss Tablet' },
    { name: 'Visions of Paradise', baseType: 'Irradiated Tablet' },
    { name: 'Wraeclast Besieged', baseType: 'Breach Tablet' }
  ];

  const FARMING_PROFILES = {
    balanced: {
      id: 'balanced',
      name: 'Balanced Farming',
      shortLabel: 'Balanced',
      description: 'Balances Loot Quality, Monster Density, Waystone Sustain and manageable Risk.',
      weights: { loot: 0.30, density: 0.25, sustain: 0.20, monsterQuality: 0.15, safety: 0.10 },
      riskTolerance: 'moderate',
      emphasizes: ['rarity', 'pack_size', 'sustain', 'rare_monsters']
    },
    currency: {
      id: 'currency',
      name: 'Currency Farming',
      shortLabel: 'Currency',
      description: 'Prioritizes Item Rarity, Pack Size, Rare Monsters, Delirium and league monster multipliers (Breach/Abyss/Ritual).',
      weights: { loot: 0.38, density: 0.30, monsterQuality: 0.22, sustain: 0.05, safety: 0.05 },
      riskTolerance: 'high',
      emphasizes: ['rarity', 'pack_size', 'delirium', 'breach', 'expedition', 'gold']
    },
    density: {
      id: 'density',
      name: 'High Density',
      shortLabel: 'High Density',
      description: 'Maximizes Pack Size, Magic/Rare pack count and extra mechanic monster spawns.',
      weights: { density: 0.48, monsterQuality: 0.22, loot: 0.18, sustain: 0.07, safety: 0.05 },
      riskTolerance: 'high',
      emphasizes: ['pack_size', 'magic_pack_size', 'additional_packs', 'abyss', 'breach']
    },
    rarity: {
      id: 'rarity',
      name: 'Rare Item Farming',
      shortLabel: 'Rarity / Gear',
      description: 'Focuses on Item Rarity, Rare Monsters, Extra Rare Modifiers and high-tier item drops.',
      weights: { loot: 0.40, monsterQuality: 0.32, density: 0.15, sustain: 0.08, safety: 0.05 },
      riskTolerance: 'high',
      emphasizes: ['rarity', 'rare_monsters', 'rare_mods', 'boss_rarity']
    },
    sustain: {
      id: 'sustain',
      name: 'Waystone Sustain',
      shortLabel: 'Sustain',
      description: 'Prioritizes Waystone Drop Chance, Map Boss Waystone drops, and high-tier progression.',
      weights: { sustain: 0.52, safety: 0.18, loot: 0.15, density: 0.10, monsterQuality: 0.05 },
      riskTolerance: 'moderate',
      emphasizes: ['waystone_drop', 'boss_waystone', 'tier', 'suffix_quantity']
    },
    safe: {
      id: 'safe',
      name: 'Safe Progression',
      shortLabel: 'Safe / HC',
      description: 'Strongly penalizes lethal damage mods, -Max Resistances, Less Recovery, and 0-revive maps.',
      weights: { safety: 0.52, sustain: 0.20, loot: 0.12, density: 0.10, monsterQuality: 0.06 },
      riskTolerance: 'low',
      emphasizes: ['revives', 'low_threat', 'sustain']
    },
    speed: {
      id: 'speed',
      name: 'Speed Farming',
      shortLabel: 'Speed',
      description: 'Rewards smooth clear flow; penalizes Monster Speed spikes, Temporal Chains, Chilled Ground, and extra Monster Life.',
      weights: { safety: 0.30, density: 0.28, loot: 0.22, sustain: 0.12, monsterQuality: 0.08 },
      riskTolerance: 'moderate',
      penalizeClearSlows: true,
      emphasizes: ['fast_clear', 'pack_size', 'no_slows']
    },
    boss: {
      id: 'boss',
      name: 'Boss Farming',
      shortLabel: 'Bossing',
      description: 'Emphasizes Boss Loot Quantity/Rarity, Boss Waystone Drop Chance, and single-target safety.',
      weights: { monsterQuality: 0.30, loot: 0.28, sustain: 0.22, safety: 0.15, density: 0.05 },
      riskTolerance: 'moderate',
      emphasizes: ['boss_loot', 'boss_waystone', 'rare_mods', 'single_target_safety']
    },
    custom: {
      id: 'custom',
      name: 'Custom Profile',
      shortLabel: 'Custom',
      description: 'User-defined weightings across Loot, Density, Monster Quality, Sustain and Safety.',
      weights: { loot: 0.25, density: 0.25, monsterQuality: 0.15, sustain: 0.20, safety: 0.15 },
      riskTolerance: 'moderate',
      emphasizes: []
    }
  };

  // Liquid Emotions (Waystone Delirium Instilling / Anoints) — verified PoE2DB entries
  const LIQUID_EMOTIONS = [
    { id: 'liquid_ire', name: 'Diluted Liquid Ire', deliriousPercent: 7, bonusText: '20% increased Magic Monsters', tags: ['delirium', 'magic_monsters'], sourceUrl: 'https://poe2db.tw/us/Diluted_Liquid_Ire', verificationStatus: 'verified_secondary' },
    { id: 'liquid_guilt', name: 'Diluted Liquid Guilt', deliriousPercent: 9, bonusText: '8% increased Pack Size', tags: ['delirium', 'pack_size'], sourceUrl: 'https://poe2db.tw/us/Diluted_Liquid_Guilt', verificationStatus: 'verified_secondary' },
    { id: 'liquid_greed', name: 'Liquid Greed', deliriousPercent: 12, bonusText: 'Increased Rarity of Items found in Area', tags: ['delirium', 'rarity'], sourceUrl: 'https://poe2db.tw/us/Liquid_Emotions', verificationStatus: 'partial_range' },
    { id: 'liquid_paranoia', name: 'Liquid Paranoia', deliriousPercent: 15, bonusText: 'Increased Rare Monsters in Area', tags: ['delirium', 'rare_monsters'], sourceUrl: 'https://poe2db.tw/us/Liquid_Emotions', verificationStatus: 'partial_range' },
    { id: 'liquid_disgust', name: 'Liquid Disgust', deliriousPercent: 18, bonusText: '30% increased Tablets found in Area', tags: ['delirium', 'tablet_drop'], sourceUrl: 'https://poe2db.tw/us/Liquid_Disgust', verificationStatus: 'verified_secondary' },
    { id: 'liquid_suffering', name: 'Concentrated Liquid Suffering', deliriousPercent: 25, bonusText: 'Unique Monsters have 1 additional Rare Modifier', tags: ['delirium', 'boss', 'rare_mods'], sourceUrl: 'https://poe2db.tw/us/Concentrated_Liquid_Suffering', verificationStatus: 'verified_secondary' },
    { id: 'liquid_isolation', name: 'Potent Liquid Melancholy', deliriousPercent: 50, bonusText: 'High Delirium layer (+Difficulty & Reward Progress)', tags: ['delirium'], sourceUrl: 'https://poe2db.tw/us/Potent_Liquid_Melancholy', verificationStatus: 'verified_secondary' }
  ];

  // Verified Core & Mechanic Atlas Passives (clearly separated from Waystone base)
  const ATLAS_NOTABLES = [
    {
      id: 'valuable_paths',
      name: 'Valuable Paths',
      category: 'Waystones',
      effects: [
        { stat: 'waystone_rarity_pct', value: 50, label: '50% increased Rarity of Waystones found' },
        { stat: 'boss_waystone_qty_pct', value: 10, label: '10% increased Quantity of Waystones dropped by Map Bosses' }
      ],
      requirement: 'Lv70+ Areas (Eastern/Western Gateway)',
      sourceUrl: 'https://poe2db.tw/us/Valuable_Paths',
      verificationStatus: 'verified_secondary'
    },
    {
      id: 'pathkeepers',
      name: 'Pathkeepers',
      category: 'Waystones',
      effects: [
        { stat: 'boss_waystone_qty_pct', value: 15, label: '15% increased Quantity of Waystones dropped by Map Bosses' }
      ],
      requirement: 'Core Atlas Passive Tree',
      sourceUrl: 'https://poe2db.tw/us/Pathkeepers',
      verificationStatus: 'verified_secondary'
    },
    {
      id: 'radiant_waystones',
      name: 'Radiant Waystones',
      category: 'Waystones',
      effects: [
        { stat: 'boss_higher_waystone_chance', value: null, label: 'Increased chance for Map Bosses to drop a Waystone of current tier or higher' }
      ],
      requirement: 'Core Atlas Passive Tree',
      sourceUrl: 'https://poe2db.tw/us/Radiant_Waystones',
      verificationStatus: 'verified_secondary'
    },
    {
      id: 'industrial_improvements',
      name: 'Industrial Improvements',
      category: 'Tablets',
      effects: [
        { stat: 'extra_tablet_slot_city', value: 1, label: 'Allows an extra Tablet slot in qualifying biome maps' }
      ],
      requirement: 'Core Atlas Passive Tree',
      sourceUrl: 'https://www.poe2wiki.net/wiki/Precursor_Tablet',
      verificationStatus: 'verified_secondary'
    },
    {
      id: 'mountain_mastery',
      name: 'Mountain Mastery',
      category: 'Loot & Tablets',
      effects: [
        { stat: 'item_rarity_pct', value: 8, label: '8% increased Rarity of Items found (Lv75+ / Mastery node option)' },
        { stat: 'pack_size_pct', value: 8, label: '8% increased Pack Size (Lv75+ / Mastery node option)' },
        { stat: 'tablet_qty_pct', value: 60, label: '60% increased Quantity of Tablets found (Lv75+ variant)' }
      ],
      requirement: 'Lv75+ Areas (Burning Monolith)',
      sourceUrl: 'https://poe2db.tw/us/Mountain_Mastery',
      verificationStatus: 'verified_secondary'
    },
    {
      id: 'swamp_biome_pack_size',
      name: 'Atlas Small Pack Size Travel (Estimated Nodes)',
      category: 'Density',
      effects: [
        { stat: 'pack_size_per_node_pct', value: 2, label: '+2% to +3% increased Pack Size per allocated small travel node' }
      ],
      requirement: 'Core Atlas Small Passives',
      sourceUrl: 'https://poe2db.tw/us/Atlas_passive_skill',
      verificationStatus: 'partial_range'
    }
  ];

  // Preset Tablet templates verified from assets/trade-stats.json.gz
  const PRESET_TABLETS = [
    {
      id: 'breach_density',
      name: 'Breach Tablet (Density + Splinters)',
      baseType: 'Breach Tablet',
      uses: 10,
      implicits: ['Adds an Otherworldy Breach to a Map'],
      explicits: [
        'Breaches in Map have 15% increased Pack Size',
        '18% increased Quantity of Breach Splinters dropped by Breach Monsters in Map',
        'Map has 20% increased number of Rare Monsters'
      ],
      sourceUrl: 'assets/trade-stats.json.gz'
    },
    {
      id: 'delirium_splinter',
      name: 'Delirium Tablet (Mirror + Bosses)',
      baseType: 'Delirium Tablet',
      uses: 10,
      implicits: ['Adds a Mirror of Delirium to a Map'],
      explicits: [
        'Delirium Monsters in Map have 12% increased Pack Size',
        '20% increased Stack size of Simulacrum Splinters found in Map',
        'Slaying Rare Monsters in Map pauses the Delirium Mirror Timer for 1 second'
      ],
      sourceUrl: 'assets/trade-stats.json.gz'
    },
    {
      id: 'ritual_omens',
      name: 'Ritual Tablet (Omens + Rerolls)',
      baseType: 'Ritual Tablet',
      uses: 10,
      implicits: ['Adds Ritual Altars to a Map'],
      explicits: [
        'Ritual Favours in Map have 25% increased chance to be Omens',
        'Ritual Altars in Map allow rerolling Favours an additional time',
        '12% increased Rarity of Items found in Map'
      ],
      sourceUrl: 'assets/trade-stats.json.gz'
    },
    {
      id: 'irradiated_quant',
      name: 'Irradiated Tablet (Rarity + Pack Size)',
      baseType: 'Irradiated Tablet',
      uses: 10,
      implicits: ['Empowers area with Irradiated encounters'],
      explicits: [
        '18% increased Rarity of Items found in Map',
        '10% increased Pack Size in Map',
        '25% increased Quantity of Waystones found in Map'
      ],
      sourceUrl: 'assets/trade-stats.json.gz'
    },
    {
      id: 'overseer_boss',
      name: 'Overseer Tablet (Boss Drops & Sustain)',
      baseType: 'Overseer Tablet',
      uses: 10,
      implicits: ['Empowers the Map Boss of a Map'],
      explicits: [
        '30% increased Quantity of Items dropped by Map Bosses',
        '40% increased Rarity of Items dropped by Map Bosses',
        'Map Boss has +25% chance to drop a Waystone of the current tier or higher'
      ],
      sourceUrl: 'assets/trade-stats.json.gz'
    },
    {
      id: 'expedition_logbooks',
      name: 'Expedition Tablet (Runic & Logbooks)',
      baseType: 'Expedition Tablet',
      uses: 10,
      implicits: ['Adds a Kalguuran Expedition to a Map'],
      explicits: [
        'Area contains 20% increased number of Runic Monster Markers',
        '25% increased Quantity of Expedition Logbooks dropped by Runic Monsters in Map',
        '12% increased Pack Size in Map'
      ],
      sourceUrl: 'assets/trade-stats.json.gz'
    },
    {
      id: 'abyss_rare',
      name: 'Abyss Tablet (Abyss Rares & Currency)',
      baseType: 'Abyss Tablet',
      uses: 10,
      implicits: ['Adds Abysses to a Map'],
      explicits: [
        'Map contains 1 additional Abyss',
        'Abysses in Map spawn 20% increased Monsters',
        '20% increased chance for Desecrated Currency from Abysses in Map'
      ],
      sourceUrl: 'assets/trade-stats.json.gz'
    }
  ];

  // Dangerous & Advantageous Modifier Synergy Rules
  const SYNERGY_RULES = [
    {
      id: 'syn_max_res_extra_ele',
      kind: 'danger',
      basis: 'deterministic',
      severity: 'critical',
      title: 'Lowered Max Resistances + Extra Elemental Damage',
      explanation: 'Lowering player maximum elemental resistances compounds every point of monster Extra Fire/Cold/Lightning damage because post-mitigation elemental hits grow super-linearly (e.g. dropping from 75% to 69% cap raises elemental hit taken from 25% to 31%, a 24% relative spike before Extra Damage).',
      allTags: ['player_max_res_penalty'],
      anyTags: ['extra_fire', 'extra_cold', 'extra_lightning', 'ele_pen'],
      scoreImpact: -18
    },
    {
      id: 'syn_max_res_ele_weakness',
      kind: 'danger',
      basis: 'deterministic',
      severity: 'critical',
      title: 'Maximum Resistance Penalty + Elemental Weakness Curse',
      explanation: 'Both modifiers attack elemental mitigation simultaneously. Builds without high over-capped resistances risk falling far below their reduced elemental cap.',
      allTags: ['player_max_res_penalty', 'curse_ele_weakness'],
      scoreImpact: -16
    },
    {
      id: 'syn_ele_pen_extra_ele',
      kind: 'danger',
      basis: 'deterministic',
      severity: 'high',
      title: 'Elemental Penetration + Monster Extra Elemental Damage',
      explanation: 'Monster hits both deal extra elemental scaling and penetrate a portion of your elemental resistance simultaneously.',
      allTags: ['ele_pen'],
      anyTags: ['extra_fire', 'extra_cold', 'extra_lightning'],
      scoreImpact: -14
    },
    {
      id: 'syn_crit_speed_proj',
      kind: 'danger',
      basis: 'heuristic',
      severity: 'critical',
      title: 'Critical Strike Scaling + Monster Speed / Extra Projectiles',
      explanation: 'Elevated crit chance/bonus combined with faster monster attack/cast speed or overlapping projectiles produces sharp burst-damage spikes, especially on shotgunning packs.',
      allTags: ['monster_crit'],
      anyTags: ['monster_speed', 'extra_projectiles'],
      scoreImpact: -16
    },
    {
      id: 'syn_recovery_degen',
      kind: 'danger',
      basis: 'deterministic',
      severity: 'high',
      title: 'Less Recovery Rate + Ground / DoT Pressure',
      explanation: 'Reduced Life & Energy Shield recovery rate directly weakens sustain while Ignited Ground, Poison on Hit, or Bleeding on Hit apply continuous damage pressure.',
      allTags: ['less_recovery'],
      anyTags: ['ignited_ground', 'monster_poison', 'monster_bleed'],
      scoreImpact: -15
    },
    {
      id: 'syn_chill_temp_chains',
      kind: 'danger',
      basis: 'heuristic',
      severity: 'high',
      title: 'Double Action-Speed Slow (Chilled Ground + Temporal Chains)',
      explanation: 'Chilled Ground and periodic Temporal Chains stack movement and skill-execution slowdowns, raising dodge failure risk and drastically lowering clear speed.',
      allTags: ['chilled_ground', 'curse_temp_chains'],
      scoreImpact: -12
    },
    {
      id: 'syn_armour_break_crit',
      kind: 'danger',
      basis: 'heuristic',
      severity: 'high',
      title: 'Armour Break + High Burst Damage',
      explanation: 'Monsters breaking Armour equal to Physical Damage dealt strip physical mitigation right before follow-up crits or extra physical/elemental hits.',
      allTags: ['armour_break'],
      anyTags: ['monster_crit', 'monster_speed', 'extra_fire', 'extra_cold', 'extra_lightning'],
      scoreImpact: -11
    },
    {
      id: 'syn_delirium_density_threat',
      kind: 'danger',
      basis: 'heuristic',
      severity: 'high',
      title: 'High Delirium + Monster Scaling / Rare Modifiers',
      explanation: 'Deep Deliriousness reduces player damage output / raises incoming damage naturally; stacking Extra Rare Modifiers, More Monster Life, or Monster Speed heavily extends fight duration.',
      allTags: ['delirium_high'],
      anyTags: ['monster_life', 'rare_mods', 'monster_speed'],
      scoreImpact: -12
    },
    {
      id: 'syn_zero_revive_lethal',
      kind: 'danger',
      basis: 'deterministic',
      severity: 'critical',
      title: 'Zero Revives Remaining on High-Lethality Map',
      explanation: 'With 0 revives available on a dangerous 6+ modifier map, any burst spike from penetration, crits, or chaos damage terminates the entire Waystone immediately.',
      allTags: ['zero_revives'],
      anyTags: ['player_max_res_penalty', 'extra_chaos', 'monster_crit', 'ele_pen'],
      scoreImpact: -14
    },
    {
      id: 'syn_pack_rare_rarity',
      kind: 'loot',
      basis: 'heuristic',
      severity: 'positive',
      title: 'Pack Size + Monster Count + Item Rarity Engine',
      explanation: 'Larger packs containing more Magic/Rare monsters multiply the roll frequency of Area Item Rarity bonuses across the entire map.',
      anyTags: ['pack_size', 'magic_monsters', 'rare_monsters'],
      allTags: ['item_rarity'],
      scoreImpact: +14
    },
    {
      id: 'syn_rare_mod_rarity',
      kind: 'loot',
      basis: 'heuristic',
      severity: 'positive',
      title: 'Extra Rare Monster Modifiers + Rare Spawn Density',
      explanation: 'Additional Rare Monster modifiers improve drop tier conversions per Rare monster, scaling cleanly when the map also rolls higher Rare Monster count or Pack Size.',
      allTags: ['rare_mods'],
      anyTags: ['rare_monsters', 'pack_size', 'item_rarity'],
      scoreImpact: +12
    },
    {
      id: 'syn_delirium_pack_splinters',
      kind: 'loot',
      basis: 'heuristic',
      severity: 'positive',
      title: 'Delirium Fog / Anoint + Pack Size & League Encounters',
      explanation: 'Delirium reward bars fill from total monster kills in the area, so high Pack Size, Abyss, or Breach monsters accelerate Simulacrum Splinter and reward progress.',
      anyTags: ['delirium_any', 'delirium_high'],
      otherAnyTags: ['pack_size', 'abyss', 'breach', 'magic_monsters'],
      scoreImpact: +12
    },
    {
      id: 'syn_sustain_combo',
      kind: 'loot',
      basis: 'heuristic',
      severity: 'positive',
      title: 'Waystone Sustain + Monster Density Synergy',
      explanation: 'High Waystone Drop Chance paired with expanded Pack Size, Rare/Magic monsters, or Boss Waystone multipliers increases map-return drop rolls per clear.',
      allTags: ['waystone_drop'],
      anyTags: ['boss_waystone', 'rare_monsters', 'magic_monsters', 'pack_size'],
      scoreImpact: +10
    }
  ];

  // Validate an external or cached dataset atomically before accepting it.
  function validateDataset(candidate) {
    const errors = [];
    if (!candidate || typeof candidate !== 'object') {
      return { valid: false, errors: ['Dataset payload is empty or non-object.'] };
    }
    if (!candidate.metadata || typeof candidate.metadata.schemaVersion !== 'string') {
      errors.push('Missing metadata.schemaVersion.');
    } else if (candidate.metadata.schemaVersion !== DATASET_METADATA.schemaVersion) {
      errors.push(`Incompatible schema version (${candidate.metadata.schemaVersion} vs ${DATASET_METADATA.schemaVersion}).`);
    }
    if (!candidate.metadata?.gamePatch || /Path of Exile 1|PoE 1\b/i.test(String(candidate.metadata.gamePatch))) {
      errors.push('Dataset is not verified for Path of Exile 2.');
    }
    if (!Array.isArray(candidate.modifiers) || candidate.modifiers.length < 15) {
      errors.push('Modifier registry incomplete (<15 entries).');
    } else {
      const seen = new Set();
      for (const m of candidate.modifiers) {
        if (!m.id || !m.text) {
          errors.push(`Modifier entry missing id/text: ${JSON.stringify(m).slice(0, 60)}`);
          break;
        }
        if (seen.has(m.id)) {
          errors.push(`Duplicate modifier id: ${m.id}`);
          break;
        }
        seen.add(m.id);
      }
    }
    if (candidate.checksum && candidate.corePayload) {
      const actual = computeChecksum(candidate.corePayload);
      if (actual !== candidate.checksum) {
        errors.push(`Checksum mismatch (expected ${candidate.checksum}, got ${actual}).`);
      }
    }
    return { valid: errors.length === 0, errors };
  }

  function attemptAtomicDatasetUpdate(currentVerifiedDataset, incomingDataset) {
    const check = validateDataset(incomingDataset);
    if (!check.valid) {
      return {
        applied: false,
        dataset: currentVerifiedDataset,
        status: 'preserved_offline_fallback',
        errors: check.errors
      };
    }
    return {
      applied: true,
      dataset: incomingDataset,
      status: 'updated',
      errors: []
    };
  }

  function resolveWaystoneAsset(parsed, iconMap = {}) {
    const candidates = [];
    if (parsed?.baseType) candidates.push(String(parsed.baseType).trim().toLowerCase());
    if (parsed?.isTablet && parsed?.name) candidates.push(String(parsed.name).trim().toLowerCase());
    if (parsed?.isWaystone && parsed?.tier) candidates.push(`waystone (tier ${parsed.tier})`);
    for (const key of candidates) {
      if (iconMap && iconMap[key]) {
        return { url: iconMap[key], source: 'verified_cache', fallbackText: parsed.baseType || 'Waystone' };
      }
    }
    return {
      url: '',
      source: 'neutral_tier_emblem',
      fallbackText: parsed?.isWaystone && parsed?.tier ? `T${parsed.tier}` : (parsed?.isTablet ? 'TAB' : 'WS')
    };
  }

  return {
    DATASET_METADATA,
    TIER_TABLE,
    TABLET_BASE_TYPES,
    UNIQUE_TABLETS,
    FARMING_PROFILES,
    LIQUID_EMOTIONS,
    ATLAS_NOTABLES,
    PRESET_TABLETS,
    SYNERGY_RULES,
    computeChecksum,
    validateDataset,
    attemptAtomicDatasetUpdate,
    getTierInfo,
    resolveWaystoneAsset
  };
});
