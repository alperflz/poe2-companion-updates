(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./atlas-dataset'), require('./waystone-parser'));
  } else {
    root.PoeAtlasTabletEngine = factory(root.PoeAtlasDataset, root.PoeWaystoneParser);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Dataset, WaystoneParser) {
  'use strict';

  /**
   * Verified PoE 2 1.0 Map Device Tablet Slot Eligibility Rule:
   * - Waystone 0-2 explicit modifiers -> 1 Tablet slot
   * - Waystone 3-5 explicit modifiers -> 2 Tablet slots
   * - Waystone 6+ explicit modifiers  -> 3 Tablet slots
   */
  function getEligibleTabletSlots(waystoneModCount = 0) {
    const mods = Math.max(0, Number(waystoneModCount) || 0);
    if (mods >= 6) return { slots: 3, bracket: '6+', en: '3 Tablet Slots (6+ Waystone mods)', tr: '3 Tablet Slotu (6+ Waystone modu)' };
    if (mods >= 3) return { slots: 2, bracket: '3-5', en: '2 Tablet Slots (3–5 Waystone mods)', tr: '2 Tablet Slotu (3–5 Waystone modu)' };
    return { slots: 1, bracket: '0-2', en: '1 Tablet Slot (0–2 Waystone mods)', tr: '1 Tablet Slotu (0–2 Waystone modu)' };
  }

  function matchTabletModRule(line, modPool) {
    const text = String(line || '').replace(/\{[^}]+\}/g, '').trim();
    if (!text) return null;

    // Extract first numeric value in mod line
    const numMatch = text.match(/([+-]?\d+(?:\.\d+)?)/);
    const val = numMatch ? Number(numMatch[1]) : 1;

    for (const rule of (modPool || Dataset.VERIFIED_TABLET_MOD_POOL)) {
      const escaped = rule.pattern
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/#/g, '([+-]?\\d+(?:\\.\\d+)?)');
      const re = new RegExp(`^${escaped}$`, 'i');
      const m = text.match(re);
      if (m) {
        const parsedVal = m[1] !== undefined ? Number(m[1]) : val;
        const pctOfMax = rule.maxRoll > rule.minRoll
          ? Math.max(0, Math.min(100, Math.round(((parsedVal - rule.minRoll) / (rule.maxRoll - rule.minRoll)) * 100)))
          : null;
        return {
          raw: text,
          ruleId: rule.id,
          tradeStatId: rule.tradeStatId,
          affix: rule.affix,
          statId: rule.statId,
          unit: rule.unit,
          op: rule.op,
          scope: rule.scope,
          value: parsedVal,
          rollRange: [rule.minRoll, rule.maxRoll],
          rollPercentile: pctOfMax,
          verificationStatus: rule.verificationStatus
        };
      }
    }

    // Heuristic partial match for uncatalogued PoE2DB/game lines while clearly marking partial/unverified
    if (/waystones? found/i.test(text) && /quantity/i.test(text)) {
      return { raw: text, statId: 'waystone_qty', unit: 'pct', op: 'increased', scope: 'area', value: val, verificationStatus: 'partial_verified' };
    }
    if (/rarity of items found/i.test(text) && !/boss/i.test(text)) {
      return { raw: text, statId: 'item_rarity', unit: 'pct', op: 'increased', scope: 'area', value: val, verificationStatus: 'partial_verified' };
    }
    if (/quantity of items found/i.test(text) && !/boss/i.test(text)) {
      return { raw: text, statId: 'item_quantity', unit: 'pct', op: 'increased', scope: 'area', value: val, verificationStatus: 'partial_verified' };
    }
    if (/pack size/i.test(text)) {
      return { raw: text, statId: 'pack_size', unit: 'pct', op: 'increased', scope: 'area', value: val, verificationStatus: 'partial_verified' };
    }
    if (/by map bosses/i.test(text) && /rarity/i.test(text)) {
      return { raw: text, statId: 'boss_item_rarity', unit: 'pct', op: 'increased', scope: 'boss_only', value: val, verificationStatus: 'partial_verified' };
    }
    return {
      raw: text,
      statId: 'unmapped_tablet_mod',
      unit: 'raw',
      op: 'raw',
      scope: 'area',
      value: val,
      verificationStatus: 'unverified'
    };
  }

  /**
   * Parses raw Precursor Tablet item text into structured model reusing WaystoneParser header/rarity detection.
   */
  function parseTabletText(rawText, dataset) {
    const ds = dataset || Dataset.buildFullDataset();
    const raw = String(rawText || '').trim();
    if (!raw) return { ok: false, errorCode: 'empty_input', message: 'Tablet text is empty.' };

    const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const rarityLine = lines.find(l => /^Rarity:\s*/i.test(l));
    const rarity = rarityLine ? rarityLine.replace(/^Rarity:\s*/i, '').toLowerCase() : 'magic';

    let baseType = 'Precursor Tablet';
    for (const rawBase of (ds.tabletBases || [])) {
      const base = typeof rawBase === 'string' ? rawBase : (rawBase?.baseType || rawBase?.name || '');
      if (!base) continue;
      if (lines.some(l => l.toLowerCase() === base.toLowerCase() || l.toLowerCase().includes(base.toLowerCase()))) {
        baseType = base;
        break;
      }
    }

    const uniqueMatchObj = (ds.uniqueTablets || []).find(rawU => {
      const uName = typeof rawU === 'string' ? rawU : (rawU?.name || '');
      return uName && lines.some(l => l.toLowerCase() === uName.toLowerCase());
    });
    const matchedUnique = uniqueMatchObj ? (typeof uniqueMatchObj === 'string' ? uniqueMatchObj : uniqueMatchObj.name) : null;
    if (uniqueMatchObj && typeof uniqueMatchObj === 'object' && uniqueMatchObj.baseType && baseType === 'Precursor Tablet') {
      baseType = uniqueMatchObj.baseType;
    }
    const implicitRule = ds.tabletImplicits?.[baseType] || null;

    let usesRemaining = implicitRule?.defaultUses || 10;
    const usesLine = lines.find(l => /(\d+)\s+uses?\s+remaining/i.test(l) || /^Uses Remaining:\s*(\d+)/i.test(l));
    if (usesLine) {
      const m = usesLine.match(/(\d+)/);
      if (m) usesRemaining = Math.max(1, Number(m[1]));
    }

    const corrupted = lines.some(l => /^Corrupted$/i.test(l));
    const parsedWaystoneLike = WaystoneParser && typeof WaystoneParser.parseWaystone === 'function'
      ? WaystoneParser.parseWaystone(raw, { allowFallbackParse: true })
      : null;

    const candidateAffixes = parsedWaystoneLike?.sourceAffixes?.length
      ? parsedWaystoneLike.sourceAffixes.map(a => a.cleanedText)
      : lines.filter(l => !/^(Item Class|Rarity|---|Uses Remaining|Requires|Item Level)/i.test(l) && !/uses? remaining/i.test(l) && l !== baseType && (!matchedUnique || l !== matchedUnique));

    const implicits = [];
    const explicits = [];
    for (const line of candidateAffixes) {
      if (/^Adds .* to a Map$/i.test(line) || /^Empowers the Map Boss/i.test(line) || (implicitRule && line.toLowerCase().includes(implicitRule.text.toLowerCase()))) {
        implicits.push(line);
      } else {
        explicits.push(matchTabletModRule(line, ds.tabletModPool));
      }
    }

    const title = matchedUnique || (rarity === 'rare' && lines[2] && lines[2] !== baseType ? lines[2] : baseType);

    return {
      ok: true,
      tablet: {
        id: 'tab_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        name: title,
        baseType,
        uniqueName: matchedUnique || null,
        rarity: matchedUnique ? 'unique' : rarity,
        mechanic: implicitRule?.mechanic || 'general',
        usesRemaining,
        maxUses: usesRemaining,
        corrupted,
        implicits: implicits.length ? implicits : (implicitRule ? [implicitRule.text] : []),
        explicits,
        explicitCount: explicits.length,
        rawText: raw
      }
    };
  }

  function createCatalogTablet({ baseType = 'Abyss Tablet', rarity = 'magic', uniqueName = null, modIds = [], uses = 10, dataset = null }) {
    const ds = dataset || Dataset.buildFullDataset();
    const implicitRule = ds.tabletImplicits?.[baseType] || { text: 'Adds Mechanic to a Map', mechanic: 'general' };
    const pool = ds.tabletModPool || [];
    const explicits = modIds.map(id => pool.find(m => m.id === id)).filter(Boolean).map(rule => ({
      raw: rule.pattern.replace('#', String(rule.maxRoll)),
      ruleId: rule.id,
      tradeStatId: rule.tradeStatId,
      affix: rule.affix,
      statId: rule.statId,
      unit: rule.unit,
      op: rule.op,
      scope: rule.scope,
      value: rule.maxRoll,
      rollRange: [rule.minRoll, rule.maxRoll],
      rollPercentile: 100,
      verificationStatus: rule.verificationStatus
    }));

    return {
      id: 'tab_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      name: uniqueName || baseType,
      baseType,
      uniqueName: uniqueName || null,
      rarity: uniqueName ? 'unique' : rarity,
      mechanic: implicitRule.mechanic,
      usesRemaining: Math.max(1, Number(uses) || 10),
      maxUses: Math.max(1, Number(uses) || 10),
      corrupted: false,
      implicits: [implicitRule.text],
      explicits,
      explicitCount: explicits.length,
      rawText: [
        'Item Class: Tablets',
        `Rarity: ${uniqueName ? 'Unique' : (rarity.charAt(0).toUpperCase() + rarity.slice(1))}`,
        uniqueName || baseType,
        ...(uniqueName ? [baseType] : []),
        '--------',
        implicitRule.text,
        `${Math.max(1, Number(uses) || 10)} uses remaining`,
        '--------',
        ...explicits.map(e => e.raw)
      ].join('\n')
    };
  }

  /**
   * Computes Tablet cost & per-map use cost from Economy Hub rates without inventing prices.
   */
  function evaluateTabletMarketCost(tablet, economyState = null, opts = {}) {
    if (!tablet) return { status: 'missing', priceExalted: null, perUseExalted: null };
    const uses = Math.max(1, Number(tablet.usesRemaining) || 1);
    const preserveChancePct = Math.max(0, Math.min(95, Number(opts.preserveUseChancePct) || 0));
    const expectedTotalUses = uses / Math.max(0.05, 1 - preserveChancePct / 100);

    const lookupName = (tablet.uniqueName || tablet.baseType || '').toLowerCase();
    const items = Array.isArray(economyState?.items) ? economyState.items : [];
    const match = items.find(i =>
      String(i.name || '').toLowerCase() === lookupName ||
      String(i.id || '').toLowerCase() === lookupName
    );

    if (!match || !Number.isFinite(Number(match.exaltedValue))) {
      return {
        status: 'unpriced',
        priceExalted: null,
        perUseExalted: null,
        uses,
        expectedTotalUses: Math.round(expectedTotalUses * 10) / 10,
        note: 'No live Economy Hub price for this Tablet base/unique; use manual cost or sync Economy Hub.'
      };
    }

    const updatedAt = Number(economyState?.lastSyncedAt || match.updatedAt || 0);
    const stale = updatedAt > 0 && (Date.now() - updatedAt) > 6 * 3600 * 1000;
    const totalEx = Number(match.exaltedValue);
    const perUse = totalEx / expectedTotalUses;

    return {
      status: stale ? 'stale' : 'verified',
      priceExalted: Math.round(totalEx * 100) / 100,
      perUseExalted: Math.round(perUse * 100) / 100,
      uses,
      expectedTotalUses: Math.round(expectedTotalUses * 10) / 10,
      stale,
      league: economyState?.league || ''
    };
  }

  /**
   * Formats raw PoE 2 item text compatible with Crafting Laboratory so crafting mechanics stay in Crafting Lab.
   */
  function buildCraftingLabPayload(tablet) {
    if (!tablet) return '';
    if (tablet.rawText && tablet.rawText.includes('Item Class:')) return tablet.rawText;
    return [
      'Item Class: Tablets',
      `Rarity: ${(tablet.rarity || 'magic').replace(/^./, c => c.toUpperCase())}`,
      tablet.name || tablet.baseType || 'Precursor Tablet',
      ...(tablet.uniqueName ? [tablet.baseType] : []),
      '--------',
      ...(tablet.implicits || []),
      `${tablet.usesRemaining || 10} uses remaining`,
      '--------',
      ...(tablet.explicits || []).map(e => e.raw || String(e))
    ].join('\n');
  }

  /**
   * Determines allowed max explicit modifier cap on crafted Rare Tablets based on Atlas nodes
   * (Base Rare cap = 3? or upgraded via Environment of the Exceptional (+1) + Divine Power (+1 -> up to 4)).
   */
  function getTabletCraftingCapability(atlasPlan, progressionState = {}) {
    const allocCore = new Set(atlasPlan?.trees?.core?.allocated || []);
    const envExceptional = allocCore.has('58273') || allocCore.has('core_not_env_exceptional');
    const divinePower = allocCore.has('23554') || allocCore.has('core_not_divine_power');
    const maxRareMods = 2 + (envExceptional ? 1 : 0) + (divinePower ? 1 : 0);
    return {
      canUpgradeToRare: envExceptional || divinePower,
      maxRareMods,
      envExceptionalActive: envExceptional,
      divinePowerActive: divinePower,
      burnMonolithCleared: (progressionState.completedIds || []).includes('prog_burning_monolith'),
      originTowerCleared: (progressionState.completedIds || []).includes('prog_origin_tower')
    };
  }

  return {
    getEligibleTabletSlots,
    matchTabletModRule,
    parseTabletText,
    createCatalogTablet,
    evaluateTabletMarketCost,
    buildCraftingLabPayload,
    getTabletCraftingCapability
  };
});
