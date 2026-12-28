(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PoeEconomyRegistry = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ECONOMY_CATEGORIES = [
    { id: 'all', labelEn: 'All Markets', labelTr: 'Tüm Piyasalar' },
    { id: 'currency', labelEn: 'Currency & Orbs', labelTr: 'Currency & Orblar' },
    { id: 'omens', labelEn: 'Omens', labelTr: 'Omenler' },
    { id: 'essences', labelEn: 'Essences', labelTr: 'Essence\'lar' },
    { id: 'gems', labelEn: 'Gems', labelTr: 'Gemler' },
    { id: 'abyss', labelEn: 'Abyssal Materials', labelTr: 'Abyssal Materyaller' },
    { id: 'runes', labelEn: 'Runes', labelTr: 'Rünler' },
    { id: 'soul_cores', labelEn: 'Soul Cores', labelTr: 'Soul Core\'lar' },
    { id: 'catalysts', labelEn: 'Catalysts', labelTr: 'Katalizörler' },
    { id: 'fragments', labelEn: 'Fragments & Keys', labelTr: 'Parça & Anahtarlar' },
    { id: 'forgemarks', labelEn: 'Forgemarks & Hides', labelTr: 'Forgemark & Deriler' },
    { id: 'crafting_materials', labelEn: 'Alloys & Craft Mats', labelTr: 'Alloy, Flux & Verisium' },
    { id: 'delirium', labelEn: 'Delirium', labelTr: 'Delirium' },
    { id: 'expedition', labelEn: 'Expedition', labelTr: 'Expedition' },
    { id: 'idols', labelEn: 'Idols & Tablets', labelTr: 'İdol & Tabletler' },
    { id: 'league_items', labelEn: 'League Items', labelTr: 'Lig Eşyaları' },
    { id: 'other', labelEn: 'Other', labelTr: 'Diğer' }
  ];

  // Canonical metadata overrides verified from PoE 2 Currency Exchange packets & static trade data
  const GGG_METADATA_ALIAS = {
    'Metadata/Items/Currency/CurrencyAddModToRare': { id: 'exalted', name: 'Exalted Orb', category: 'currency' },
    'Metadata/Items/Currency/CurrencyAddModToRare2': { id: 'greater-exalted-orb', name: 'Greater Exalted Orb', category: 'currency' },
    'Metadata/Items/Currency/CurrencyAddModToRare3': { id: 'perfect-exalted-orb', name: 'Perfect Exalted Orb', category: 'currency' },
    'Metadata/Items/Currency/CurrencyModValues': { id: 'divine', name: 'Divine Orb', category: 'currency' },
    'Metadata/Items/Currency/CurrencyRerollRare': { id: 'chaos', name: 'Chaos Orb', category: 'currency' },
    'Metadata/Items/Currency/CurrencyRerollRare2': { id: 'greater-chaos-orb', name: 'Greater Chaos Orb', category: 'currency' },
    'Metadata/Items/Currency/CurrencyRerollRare3': { id: 'perfect-chaos-orb', name: 'Perfect Chaos Orb', category: 'currency' },
    'Metadata/Items/Currency/CurrencyUpgradeToRare': { id: 'alch', name: 'Orb of Alchemy', category: 'currency' },
    'Metadata/Items/Currency/CurrencyUpgradeToMagic': { id: 'transmute', name: 'Orb of Transmutation', category: 'currency' },
    'Metadata/Items/Currency/CurrencyUpgradeToMagic2': { id: 'greater-orb-of-transmutation', name: 'Greater Orb of Transmutation', category: 'currency' },
    'Metadata/Items/Currency/CurrencyUpgradeToMagic3': { id: 'perfect-orb-of-transmutation', name: 'Perfect Orb of Transmutation', category: 'currency' },
    'Metadata/Items/Currency/CurrencyAddModToMagic': { id: 'aug', name: 'Orb of Augmentation', category: 'currency' },
    'Metadata/Items/Currency/CurrencyAddModToMagic2': { id: 'greater-orb-of-augmentation', name: 'Greater Orb of Augmentation', category: 'currency' },
    'Metadata/Items/Currency/CurrencyAddModToMagic3': { id: 'perfect-orb-of-augmentation', name: 'Perfect Orb of Augmentation', category: 'currency' },
    'Metadata/Items/Currency/CurrencyUpgradeMagicToRare': { id: 'regal', name: 'Regal Orb', category: 'currency' },
    'Metadata/Items/Currency/CurrencyUpgradeMagicToRare2': { id: 'greater-regal-orb', name: 'Greater Regal Orb', category: 'currency' },
    'Metadata/Items/Currency/CurrencyUpgradeMagicToRare3': { id: 'perfect-regal-orb', name: 'Perfect Regal Orb', category: 'currency' },
    'Metadata/Items/Currency/CurrencyRemoveMod': { id: 'annul', name: 'Orb of Annulment', category: 'currency' },
    'Metadata/Items/Currency/CurrencyCorrupt': { id: 'vaal', name: 'Vaal Orb', category: 'currency' },
    'Metadata/Items/Currency/CurrencyUpgradeToUnique': { id: 'chance', name: 'Orb of Chance', category: 'currency' },
    'Metadata/Items/Currency/CurrencyDuplicate': { id: 'mirror', name: 'Mirror of Kalandra', category: 'currency' },
    'Metadata/Items/Currency/FracturingOrb': { id: 'fracturing-orb', name: 'Fracturing Orb', category: 'currency' },
    'Metadata/Items/Currency/HinekorasLock': { id: 'hinekoras-lock', name: "Hinekora's Lock", category: 'currency' },
    'Metadata/Items/Currency/CurrencyAddEquipmentSocket': { id: 'artificer', name: "Artificer's Orb", category: 'currency' },
    'Metadata/Items/Currency/CurrencyWeaponQuality': { id: 'whetstone', name: "Blacksmith's Whetstone", category: 'currency' },
    'Metadata/Items/Currency/CurrencyArmourQuality': { id: 'scrap', name: "Armourer's Scrap", category: 'currency' },
    'Metadata/Items/Currency/CurrencyWeaponMagicQuality': { id: 'etcher', name: "Arcanist's Etcher", category: 'currency' },
    'Metadata/Items/Currency/CurrencyFlaskQuality': { id: 'bauble', name: "Glassblower's Bauble", category: 'currency' },
    'Metadata/Items/Currency/OmenOnExaltAddPrefixes': { id: 'omen-of-sinistral-exaltation', name: 'Omen of Sinistral Exaltation', category: 'omens' },
    'Metadata/Items/Currency/OmenOnExaltAddSuffixes': { id: 'omen-of-dextral-exaltation', name: 'Omen of Dextral Exaltation', category: 'omens' },
    'Metadata/Items/Currency/OmenOnChaosRemoveLowest': { id: 'omen-of-whittling', name: 'Omen of Whittling', category: 'omens' },
    'Metadata/Items/Currency/OmenOnChaosRemovePrefix': { id: 'omen-of-sinistral-erasure', name: 'Omen of Sinistral Erasure', category: 'omens' },
    'Metadata/Items/Currency/OmenOnChaosRemoveSuffix': { id: 'omen-of-dextral-erasure', name: 'Omen of Dextral Erasure', category: 'omens' },
    'Metadata/Items/Currency/OmenOnAnnulRemoveAbyssMod': { id: 'omen-of-light', name: 'Omen of Light', category: 'omens' },
    'Metadata/Items/SoulCores/RuneEnhance': { id: 'iron-rune', name: 'Iron Rune', category: 'runes' },
    'Metadata/Items/SoulCores/RuneEnhanceGreater': { id: 'greater-iron-rune', name: 'Greater Iron Rune', category: 'runes' },
    'Metadata/Items/SoulCores/RuneEnhancePerfect': { id: 'perfect-iron-rune', name: 'Perfect Iron Rune', category: 'runes' },
    'Metadata/Items/SoulCores/RuneFire': { id: 'desert-rune', name: 'Desert Rune', category: 'runes' },
    'Metadata/Items/SoulCores/RuneFireGreater': { id: 'greater-desert-rune', name: 'Greater Desert Rune', category: 'runes' },
    'Metadata/Items/SoulCores/RuneFirePerfect': { id: 'perfect-desert-rune', name: 'Perfect Desert Rune', category: 'runes' },
    'Metadata/Items/SoulCores/RuneCold': { id: 'glacial-rune', name: 'Glacial Rune', category: 'runes' },
    'Metadata/Items/SoulCores/RuneColdGreater': { id: 'greater-glacial-rune', name: 'Greater Glacial Rune', category: 'runes' },
    'Metadata/Items/SoulCores/RuneColdPerfect': { id: 'perfect-glacial-rune', name: 'Perfect Glacial Rune', category: 'runes' },
    'Metadata/Items/SoulCores/RuneLightning': { id: 'storm-rune', name: 'Storm Rune', category: 'runes' },
    'Metadata/Items/SoulCores/RuneLightningGreater': { id: 'greater-storm-rune', name: 'Greater Storm Rune', category: 'runes' },
    'Metadata/Items/SoulCores/RuneLightningPerfect': { id: 'perfect-storm-rune', name: 'Perfect Storm Rune', category: 'runes' },
    'Metadata/Items/SoulCores/RuneStrength': { id: 'body-rune', name: 'Body Rune', category: 'runes' },
    'Metadata/Items/SoulCores/RuneStrengthGreater': { id: 'greater-body-rune', name: 'Greater Body Rune', category: 'runes' },
    'Metadata/Items/SoulCores/RuneStrengthPerfect': { id: 'perfect-body-rune', name: 'Perfect Body Rune', category: 'runes' }
  };

  function slugify(name) {
    return String(name || '')
      .trim()
      .toLowerCase()
      .replace(/['’]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function classifyEconomyItem({ id = '', name = '', rawCategory = '', metadataPath = '' } = {}) {
    const nm = String(name || '').trim();
    const lc = nm.toLowerCase();
    const cat = String(rawCategory || '').toLowerCase();
    const meta = String(metadataPath || '').toLowerCase();
    const idLc = String(id || '').toLowerCase();

    if (/^omen\b|\bomen of\b/.test(lc) || /omen/.test(meta)) return 'omens';
    if (/\bessence\b/.test(lc) || cat === 'essences' || /essence/.test(meta)) return 'essences';
    if (/jawbone|collarbone|rib\b|cranium|amanamu's gaze|abyssal/.test(lc) || cat === 'abyss' || /jawbone|clavicle|ribs|cranium/.test(meta)) return 'abyss';
    if (cat === 'uncutgems' || cat === 'lineagesupportgems' || /\buncut (?:skill|spirit|support) gem\b|lineage|supportgem|skillgem/.test(lc + ' ' + meta)) return 'gems';
    if (/\bsoul core\b|thesis of|gaze\b/.test(lc) || cat === 'soulcores' || /soulcore/.test(meta)) return 'soul_cores';
    if (/\brune\b|hedrone|saqawal|farrul|aldur/.test(lc) || cat === 'runes' || /\/rune/.test(meta)) {
      return /\bsoul core\b/.test(lc) ? 'soul_cores' : 'runes';
    }
    if (/\bcatalyst\b/.test(lc)) return 'catalysts';
    if (/\bdistilled\b|\bliquid (?:isolation|suffering|greed|fear|despair|disgust|envy|paranoia|ire|guilt)\b|simulacrum/i.test(lc) || cat === 'delirium') return 'delirium';
    if (/\balloy\b|\bflux\b|\binfuser\b|destabiliser|cultivation orb|starlit ore|crest of|verisium/i.test(lc) || cat === 'verisium') {
      if (cat === 'expedition' && /\bartifact|coinage|logbook/i.test(lc)) return 'expedition';
      return 'crafting_materials';
    }
    if (cat === 'forgemarks' || /\b(?:crimson|sanguine|sovereign) iron\b|\b(?:scarlet|incurable|undying) hide\b|\bbloodvial\b|\bsanguar\b|\braw bloodstone\b|\b(?:auric|eternal|vermilion) gold\b/i.test(lc)) {
      return 'forgemarks';
    }
    if (cat === 'expedition' || /\blogbook\b|coinage|artifact\b/i.test(lc)) return 'expedition';
    if (cat === 'idols' || /\bidol\b|\btablet\b|\bsaga\b/i.test(lc)) return 'idols';
    if (cat === 'fragments' || /\bfragment\b|splinter\b|breachstone\b|reliquary key|audience with the king|\bcrisis\b|\bsac\b|\bcrest\b/i.test(lc)) return 'fragments';
    if (cat === 'currency' || /\borb\b|shard\b|scroll of wisdom|whetstone|scrap\b|etcher\b|bauble\b|mirror of kalandra|hinekora/i.test(lc) || /^divine$|^chaos$|^exalted$/.test(idLc)) {
      return 'currency';
    }
    if (cat === 'vaal' || cat === 'breach' || cat === 'ritual') {
      if (/\bcatalyst\b/.test(lc)) return 'catalysts';
      if (/\bsoul core\b/.test(lc)) return 'soul_cores';
      if (/\bsplinter\b|stone\b/.test(lc)) return 'fragments';
      return 'league_items';
    }
    return 'other';
  }

  function normAlphaKey(str) {
    return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function decodeStaticImageMeta(imageUrl) {
    const str = String(imageUrl || '');
    const m = str.match(/\/gen\/image\/([^/]+)\//);
    let fPath = '';
    if (m) {
      try {
        const parsed = JSON.parse(Buffer.from(m[1], 'base64').toString('utf8'));
        if (Array.isArray(parsed) && parsed[2]?.f) fPath = String(parsed[2].f);
      } catch {}
    }
    const leaf = str.split('/').pop()?.replace(/\.(?:png|webp)$/i, '') || '';
    return { fPath, leaf };
  }

  function buildStaticIndex(staticGroups = []) {
    const byMeta = new Map(Object.entries(GGG_METADATA_ALIAS));
    const byName = new Map();
    const byNormName = new Map();
    const byId = new Map();
    const byLeaf = new Map();

    for (const grp of (staticGroups || [])) {
      const grpId = grp?.id || 'other';
      for (const entry of (grp?.entries || [])) {
        if (!entry?.id || !entry?.text) continue;
        const { fPath, leaf } = decodeStaticImageMeta(entry.image);
        const category = classifyEconomyItem({ id: entry.id, name: entry.text, rawCategory: grpId, metadataPath: fPath });
        const imgUrl = entry.image && entry.image.startsWith('/') ? `https://web.poecdn.com${entry.image}` : (entry.image || '');
        const rec = {
          id: entry.id,
          name: entry.text,
          category,
          staticGroup: grpId,
          image: imgUrl,
          metadataLeaf: leaf
        };
        byId.set(entry.id, rec);
        byName.set(entry.text.toLowerCase(), rec);
        const nk = normAlphaKey(entry.text);
        if (nk && !byNormName.has(nk)) byNormName.set(nk, rec);
        const lk = normAlphaKey(leaf);
        if (lk && !byLeaf.has(lk)) byLeaf.set(lk, rec);
        if (fPath) {
          const normMeta = fPath.startsWith('Metadata/') ? fPath : `Metadata/Items/${fPath.replace(/^2DItems\//i, '')}`;
          if (!byMeta.has(normMeta)) byMeta.set(normMeta, rec);
        }
      }
    }
    return { byMeta, byName, byNormName, byId, byLeaf };
  }

  function resolveMetadataIdentity(metaPath, staticIndex = null) {
    if (!metaPath) return null;
    if (GGG_METADATA_ALIAS[metaPath]) {
      const alias = GGG_METADATA_ALIAS[metaPath];
      const hit = staticIndex?.byId?.get(alias.id) || staticIndex?.byName?.get(alias.name.toLowerCase());
      return hit ? { ...alias, image: hit.image || '' } : alias;
    }
    if (staticIndex?.byMeta?.has(metaPath)) return staticIndex.byMeta.get(metaPath);

    // Heuristic human-readable extraction ONLY for unmapped GGG Metadata leaves without inventing prices
    const leaf = String(metaPath).split('/').pop() || metaPath;
    if (/^SkillGemUncut(\d+)$/i.test(leaf)) {
      const lvl = RegExp.$1;
      const hit = staticIndex?.byId?.get(`uncut-skill-gem-${lvl}`) || staticIndex?.byName?.get(`uncut skill gem (level ${lvl})`);
      return hit || { id: `uncut-skill-gem-level-${lvl}`, name: `Uncut Skill Gem (Level ${lvl})`, category: 'gems' };
    }
    if (/^ReservationGemUncut(\d+)$/i.test(leaf)) {
      const lvl = RegExp.$1;
      const hit = staticIndex?.byId?.get(`uncut-spirit-gem-${lvl}`) || staticIndex?.byName?.get(`uncut spirit gem (level ${lvl})`);
      return hit || { id: `uncut-spirit-gem-level-${lvl}`, name: `Uncut Spirit Gem (Level ${lvl})`, category: 'gems' };
    }
    if (/^SupportGemUncut(\d+)$/i.test(leaf)) {
      const lvl = RegExp.$1;
      const hit = staticIndex?.byId?.get(`uncut-support-gem-${lvl}`) || staticIndex?.byName?.get(`uncut support gem (level ${lvl})`);
      return hit || { id: `uncut-support-gem-level-${lvl}`, name: `Uncut Support Gem (Level ${lvl})`, category: 'gems' };
    }

    const strippedLeaf = leaf.replace(/^(?:Currency|SoulCore|Rune|SupportGem|SkillGem)/, '');
    const normLeaf = normAlphaKey(strippedLeaf);
    if (normLeaf && staticIndex?.byNormName?.has(normLeaf)) {
      return staticIndex.byNormName.get(normLeaf);
    }
    const fullLeafNorm = normAlphaKey(leaf);
    if (fullLeafNorm && staticIndex?.byLeaf?.has(fullLeafNorm)) {
      return staticIndex.byLeaf.get(fullLeafNorm);
    }

    const spaced = strippedLeaf
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .trim() || leaf;
    return {
      id: slugify(leaf),
      name: spaced,
      category: classifyEconomyItem({ id: slugify(leaf), name: spaced, metadataPath: metaPath }),
      unresolvedMetadata: true
    };
  }

  return {
    ECONOMY_CATEGORIES,
    GGG_METADATA_ALIAS,
    slugify,
    normAlphaKey,
    classifyEconomyItem,
    buildStaticIndex,
    resolveMetadataIdentity
  };
});
