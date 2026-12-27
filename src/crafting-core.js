(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./crafting-data'), require('./item-presentation'));
  } else {
    root.PoeCraftingCore = factory(root.PoeCraftingData, root.PoeItemPresentation);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Data, IP) {
  'use strict';

  const NON_MOD_LINE_RX = /^(?:Item Class|Rarity|Item Level|Quality|Sockets|Requires|Requirements|Level|Str|Dex|Int|Physical Damage|Fire Damage|Cold Damage|Lightning Damage|Chaos Damage|Elemental Damage|Attacks per Second|Critical Hit Chance|Armour|Evasion Rating|Energy Shield|Block Chance|Chance to Block|Charm Slots|Weapon Range|Stack Size|Note|Place into|Right click)\s*(?::|$)/i;
  const BASE_IMPLICIT_RX = /\b(?:Melee Strike Range with this weapon|chance to Maim|chance to Bleeding|Ignites per|Blind on Hit|Block chance|Implicit)\b/i;

  function pickLang(opts) {
    if (opts && opts.lang) return opts.lang === 'tr' ? 'tr' : 'en';
    try {
      if (typeof globalThis !== 'undefined' && globalThis.PoeI18n?.getLanguage?.() === 'tr') return 'tr';
    } catch {}
    return 'en';
  }
  const L = (lang, en, tr) => (lang === 'tr' ? tr : en);

  function stripInlineRanges(text) {
    return String(text || '')
      .normalize('NFKC')
      .replace(/[−–—]/g, '-')
      .replace(/(\d+(?:\.\d+)?)\s*\(\s*([+-]?\d+(?:\.\d+)?)\s*-\s*([+-]?\d+(?:\.\d+)?)\s*\)/g, '$1');
  }

  function extractInlineRanges(text) {
    const out = [];
    const rx = /\(\s*([+-]?\d+(?:\.\d+)?)\s*-\s*([+-]?\d+(?:\.\d+)?)\s*\)/g;
    let m;
    while ((m = rx.exec(String(text || ''))) !== null) {
      out.push([Number(m[1]), Number(m[2])]);
    }
    return out;
  }

  function extractNumbers(text) {
    const cleaned = stripInlineRanges(text).replace(/\((?:fractured|desecrated|implicit|rune|augment|enchant|crafted|sanctified|veiled|mutated|bonded)\)\s*$/ig, '');
    return (cleaned.match(/-?\d+(?:\.\d+)?/g) || []).map(Number).filter(n => !Number.isNaN(n));
  }

  function normalizeForMatch(text) {
    return stripInlineRanges(text)
      .replace(/\s*\((?:fractured|desecrated|implicit|rune|augment|enchant|crafted|sanctified|veiled|mutated|bonded)\)\s*$/ig, '')
      .replace(/[+-]?\d+(?:\.\d+)?/g, '#')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function inferAffixFromFallbackText(text) {
    const lc = String(text || '').toLowerCase();
    if (/maximum life|maximum mana|maximum energy shield|adds .* damage|increased physical damage|increased armour|increased evasion|increased movement speed|spell damage|increased elemental damage with attacks|to spirit/.test(lc)) {
      return 'prefix';
    }
    if (/resistance|attack speed|cast speed|critical hit|critical damage|level of all|accuracy|strength|dexterity|intelligence|all attributes|per enemy killed|attribute requirements|mana regeneration|life regeneration|stun|rarity of items found|leeches/.test(lc)) {
      return 'suffix';
    }
    return 'unknown';
  }

  function parseAdvancedHeaderMeta(line) {
    const trimmed = String(line || '').trim();
    if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return null;
    const inner = trimmed.slice(1, -1).trim();
    if (/^rune/i.test(inner) || /\bRune\b/i.test(inner)) {
      return { affixSide: 'rune', origin: 'Rune', tierNum: null, modLevel: null };
    }
    if (/^augment/i.test(inner)) {
      return { affixSide: 'rune', origin: 'Augment', tierNum: null, modLevel: null };
    }
    if (/^implicit/i.test(inner)) {
      return { affixSide: 'implicit', origin: 'Implicit', tierNum: null, modLevel: null };
    }
    if (/^enchant/i.test(inner)) {
      return { affixSide: 'enchant', origin: 'Enchant', tierNum: null, modLevel: null };
    }
    const isFrac = /\bFractured\b/i.test(inner);
    const isDesec = /\bDesecrated\b/i.test(inner);
    const isEss = /\bEssence\b/i.test(inner);
    const isPrefix = /\bPrefix\b/i.test(inner);
    const isSuffix = /\bSuffix\b/i.test(inner);
    const tierMatch = inner.match(/Tier:\s*(\d+)/i);
    const lvlMatch = inner.match(/(?:Level|ilvl|mLvl):\s*(\d+)/i);
    return {
      affixSide: isPrefix ? 'prefix' : (isSuffix ? 'suffix' : null),
      origin: isFrac ? 'Fractured' : (isDesec ? 'Desecrated' : (isEss ? 'Essence' : 'Explicit')),
      tierNum: tierMatch ? Number(tierMatch[1]) : null,
      modLevel: lvlMatch ? Number(lvlMatch[1]) : null
    };
  }

  function resolveModifierDetails(rawLine, itemClass = '', options = {}) {
    let text = String(rawLine || '').trim();
    if (!text || NON_MOD_LINE_RX.test(text) || /^\{.*\}$/.test(text)) return null;

    let origin = options.defaultOrigin || 'Explicit';
    const tagMatch = text.match(/\((fractured|desecrated|implicit|rune|augment|enchant|crafted|sanctified|veiled|mutated|bonded)\)\s*$/i);
    if (tagMatch) {
      const k = tagMatch[1].toLowerCase();
      origin = k.charAt(0).toUpperCase() + k.slice(1);
      text = text.slice(0, tagMatch.index).trim();
    }
    if (/unrevealed|desecrated modifier/i.test(text)) origin = 'Desecrated';
    if (origin === 'Explicit' && BASE_IMPLICIT_RX.test(text)) origin = 'Implicit';

    const isFractured = origin === 'Fractured' || Boolean(options.fractured);
    const isDesecrated = origin === 'Desecrated' || Boolean(options.desecrated);
    const isUnrevealed = /unrevealed/i.test(text);

    const probeSource = text.replace(
      /(?<!\d)\(\s*([+-]?\d+(?:\.\d+)?)\s*-\s*([+-]?\d+(?:\.\d+)?)\s*\)/g,
      (_, a, b) => String((Number(a) + Number(b)) / 2)
    );
    const nums = extractNumbers(probeSource);
    const inlineRanges = extractInlineRanges(text);
    const norm = normalizeForMatch(probeSource);
    const displayText = text.replace(/\s*\((?:fractured|desecrated|implicit|rune|augment|enchant|crafted|sanctified|veiled|mutated|bonded)\)\s*$/ig, '').trim();

    // Runes, Augments, Implicits and Enchants MUST NEVER enter Prefix/Suffix explicit slots!
    if (origin === 'Rune' || origin === 'Augment') {
      return {
        id: `mod_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36).slice(-3)}`,
        rawText: rawLine,
        text: displayText,
        values: nums,
        affixType: 'rune',
        familyId: null,
        modGroup: 'SocketedAugment',
        tier: origin,
        tierNum: null,
        modLevel: null,
        minIlvl: null,
        rollRanges: inlineRanges,
        tags: ['augment'],
        scope: 'local',
        isHybrid: false,
        origin,
        fractured: false,
        desecrated: false,
        unrevealed: false,
        plannerTag: 'keep_unset',
        verificationStatus: 'Verified'
      };
    }

    if (origin === 'Implicit' || origin === 'Enchant') {
      return {
        id: `mod_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36).slice(-3)}`,
        rawText: rawLine,
        text: displayText,
        values: nums,
        affixType: origin.toLowerCase(),
        familyId: null,
        modGroup: `${origin}Base`,
        tier: origin,
        tierNum: null,
        modLevel: null,
        minIlvl: null,
        rollRanges: inlineRanges,
        tags: [origin.toLowerCase()],
        scope: 'local',
        isHybrid: false,
        origin,
        fractured: false,
        desecrated: false,
        unrevealed: false,
        plannerTag: 'keep_unset',
        verificationStatus: 'Verified'
      };
    }

    const isHybrid = /\//.test(displayText) || /and accuracy rating/i.test(displayText);
    let matchedFamily = null;
    let matchedTier = null;

    for (const fam of Data.MODIFIER_FAMILIES) {
      const classOk = !itemClass || !fam.applicableClasses?.length || fam.applicableClasses.includes(itemClass);
      if (!classOk) continue;
      for (const t of fam.tiers) {
        const tNorm = t.template.toLowerCase().replace(/[+]/g, '').replace(/\s+/g, ' ').trim();
        const lineNorm = norm.replace(/[+]/g, '').replace(/\s+/g, ' ').trim();
        const exactMatch = tNorm === lineNorm;
        const hybridArmourMatch = fam.familyId === 'defences_pct' && /^#% increased (armour|evasion rating|energy shield|armour and evasion|armour and energy shield|evasion and energy shield)$/i.test(lineNorm);
        const attackFlatMatch = /^local_(?:phys|fire|cold|lightning)_flat$/.test(fam.familyId) && tNorm === lineNorm.replace(/ to attacks$/, '');
        const desecratedMatch = fam.familyId === 'desecrated_abyss_onslaught' && /onslaught.*kill/i.test(displayText) && isDesecrated;
        if (exactMatch || hybridArmourMatch || attackFlatMatch || desecratedMatch) {
          matchedFamily = fam;
          const primaryRoll = nums[0];
          const explicitTierNum = Number.isFinite(options.tierNum) ? Number(options.tierNum) : null;
          if (explicitTierNum) {
            matchedTier = fam.tiers.find(tt => tt.tier === explicitTierNum) || { tier: explicitTierNum, modLevel: options.modLevel || null, minIlvl: null, rolls: inlineRanges };
          } else if (inlineRanges.length) {
            const [rMin, rMax] = inlineRanges[0];
            matchedTier = fam.tiers.find(tt => {
              const [minR, maxR] = tt.rolls?.[0] || [0, 999999];
              return rMin >= minR && rMax <= maxR;
            }) || (Number.isFinite(primaryRoll) ? fam.tiers.find(tt => {
              const [minR, maxR] = tt.rolls?.[0] || [0, 999999];
              return primaryRoll >= minR && primaryRoll <= maxR;
            }) : null) || null;
          } else if (Number.isFinite(primaryRoll)) {
            matchedTier = fam.tiers.find(tt => {
              const [minR, maxR] = tt.rolls?.[0] || [0, 999999];
              return primaryRoll >= minR && primaryRoll <= maxR;
            }) || null; // Never fall back low rolls to T1!
          }
          break;
        }
      }
      if (matchedFamily) break;
    }

    const tierObj = matchedTier || null;
    const affixType = options.affixType || matchedFamily?.affixType || inferAffixFromFallbackText(displayText);
    const tierNum = options.tierNum || tierObj?.tier || null;
    const resolvedRanges = inlineRanges.length ? inlineRanges : (tierObj?.rolls || []);
    const tierLabel = tierNum ? `T${tierNum}` : (resolvedRanges.length ? `Range [${resolvedRanges[0][0]}–${resolvedRanges[0][1]}]` : 'Unverified Tier');

    return {
      id: `mod_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36).slice(-3)}`,
      rawText: rawLine,
      text: displayText,
      values: nums,
      affixType,
      familyId: matchedFamily?.familyId || null,
      modGroup: matchedFamily?.modGroup || `UnknownGroup_${norm.slice(0, 28)}`,
      tier: tierLabel,
      tierNum,
      modLevel: options.modLevel ?? tierObj?.modLevel ?? null,
      minIlvl: tierObj?.minIlvl ?? null,
      rollRanges: resolvedRanges,
      tags: matchedFamily?.tags ? [...matchedFamily.tags] : [],
      scope: matchedFamily?.scope || 'unknown',
      isHybrid: Boolean(matchedFamily?.isHybrid || isHybrid),
      origin: isUnrevealed ? 'Unrevealed' : (matchedFamily?.origin && origin === 'Explicit' ? matchedFamily.origin : origin),
      fractured: isFractured,
      desecrated: isDesecrated,
      unrevealed: isUnrevealed,
      plannerTag: options.plannerTag || (isFractured ? 'keep' : 'keep_unset'),
      verificationStatus: matchedFamily ? (matchedFamily.weightStatus === 'Verified' ? 'Verified' : 'Estimated') : (affixType !== 'unknown' ? 'Partial' : 'Unknown')
    };
  }

  function mergeHybridPhysAndAccuracyIfNeeded(itemState) {
    // PoE 2 Ctrl+C splits Hybrid "% Physical Damage / +Accuracy Rating" onto 2 lines; combine when Prefixes > maxPrefixes OR when Phys% <= 79% + flat Accuracy coexist
    const maxP = itemState.slotLimits?.maxPrefixes || 3;
    const physMods = itemState.prefixes.filter(m => m.familyId === 'local_phys_pct');
    const accIdx = itemState.suffixes.findIndex(m => m.familyId === 'local_accuracy' || /\baccuracy rating\b/i.test(m.text));
    if (accIdx >= 0 && (itemState.prefixes.length > maxP || physMods.length > 1 || physMods.some(m => (m.values[0] || 0) <= 80))) {
      const hybridLow = physMods.find(m => (m.values[0] || 0) <= 80) || physMods[physMods.length - 1];
      const accMod = itemState.suffixes[accIdx];
      if (hybridLow && accMod) {
        hybridLow.familyId = 'local_phys_hybrid_acc';
        hybridLow.modGroup = 'LocalPhysicalDamageAndAccuracy';
        hybridLow.isHybrid = true;
        hybridLow.origin = 'Hybrid';
        hybridLow.text = `${hybridLow.text} / ${accMod.text}`;
        const r = hybridLow.values[0] || 0;
        const hybridFam = Data.MODIFIER_FAMILIES.find(f => f.familyId === 'local_phys_hybrid_acc');
        const hitTier = hybridFam?.tiers.find(tt => r >= tt.rolls[0][0] && r <= tt.rolls[0][1]) || null;
        if (hitTier) {
          hybridLow.tier = `T${hitTier.tier}`;
          hybridLow.tierNum = hitTier.tier;
          hybridLow.modLevel = hitTier.modLevel;
          hybridLow.minIlvl = hitTier.minIlvl;
        }
        itemState.suffixes.splice(accIdx, 1);
      }
    }
  }

  function inferItemClassHeuristic(baseType = '', rawClass = '') {
    if (rawClass) return rawClass;
    const b = String(baseType || '').toLowerCase();
    if (/greatsword/.test(b)) return 'Two Hand Swords';
    if (/sword/.test(b)) return 'One Hand Swords';
    if (/greatmace|greathammer/.test(b)) return 'Two Hand Maces';
    if (/mace|hammer/.test(b)) return 'One Hand Maces';
    if (/greataxe/.test(b)) return 'Two Hand Axes';
    if (/axe/.test(b)) return 'One Hand Axes';
    if (/quarterstaff|warstaff/.test(b)) return 'Quarterstaves';
    if (/staff/.test(b)) return 'Staves';
    if (/crossbow/.test(b)) return 'Crossbows';
    if (/bow/.test(b)) return 'Bows';
    if (/wand/.test(b)) return 'Wands';
    if (/sceptre/.test(b)) return 'Sceptres';
    if (/dagger/.test(b)) return 'Daggers';
    if (/spear/.test(b)) return 'Spears';
    if (/quiver/.test(b)) return 'Quivers';
    if (/buckler/.test(b)) return 'Bucklers';
    if (/shield|targe/.test(b)) return 'Shields';
    if (/focus|foci/.test(b)) return 'Foci';
    if (/ring|signet/.test(b)) return 'Rings';
    if (/amulet|talisman/.test(b)) return 'Amulets';
    if (/belt|sash/.test(b)) return 'Belts';
    if (/jewel/.test(b)) return 'Jewels';
    if (/flask/.test(b)) return 'Flasks';
    if (/charm/.test(b)) return 'Charms';
    if (/waystone/.test(b)) return 'Waystones';
    if (/helm|crown|hood|circlet|mask|cap|greathelm|visage/.test(b)) return 'Helmets';
    if (/glove|gauntlet|mitts|wrap|bracer/.test(b)) return 'Gloves';
    if (/boot|greave|shoe|sabaton|slipper/.test(b)) return 'Boots';
    if (/cuirass|plate|robe|jacket|coat|vest|mail|brigandine|armour|jerkin/.test(b)) return 'Body Armours';
    return 'Two Hand Swords';
  }

  function assignAffixToSlot(itemState, modObj) {
    if (!modObj) return;
    if (modObj.affixType === 'implicit' || modObj.origin === 'Implicit') itemState.implicits.push(modObj);
    else if (modObj.affixType === 'enchant' || modObj.origin === 'Enchant') itemState.enchantments.push(modObj);
    else if (modObj.affixType === 'rune' || modObj.origin === 'Rune' || modObj.origin === 'Augment') itemState.runes.push(modObj);
    else if (modObj.affixType === 'prefix') itemState.prefixes.push(modObj);
    else if (modObj.affixType === 'suffix') itemState.suffixes.push(modObj);
    else itemState.unclassifiedMods.push(modObj);
  }

  function recomputeSlotCapacities(itemState) {
    const cap = Data.getCapacityForItemClass(itemState.itemClass);
    const r = String(itemState.rarity || 'rare').toLowerCase();
    let maxPrefixes = 0;
    let maxSuffixes = 0;
    if (r === 'magic') {
      maxPrefixes = cap.maxPrefixMagic;
      maxSuffixes = cap.maxSuffixMagic;
    } else if (r === 'rare') {
      maxPrefixes = cap.maxPrefixRare;
      maxSuffixes = cap.maxSuffixRare;
    }
    itemState.slotLimits = {
      maxPrefixes,
      maxSuffixes,
      maxExplicit: maxPrefixes + maxSuffixes,
      maxSockets: cap.maxSockets || 0,
      supportsRare: Boolean(cap.supportsRare),
      supportsDesecrate: Boolean(cap.supportsDesecrate)
    };
    itemState.openPrefixes = Math.max(0, maxPrefixes - itemState.prefixes.length);
    itemState.openSuffixes = Math.max(0, maxSuffixes - itemState.suffixes.length);
    itemState.openTotalSlots = Math.max(0, (maxPrefixes + maxSuffixes) - (itemState.prefixes.length + itemState.suffixes.length + itemState.unclassifiedMods.length));
    return itemState;
  }

  function parseCraftingItem(input, sourceType = 'clipboard') {
    const itemState = {
      id: `craft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sourceType,
      name: '',
      baseType: '',
      itemClass: '',
      rarity: 'rare',
      itemLevel: 82,
      quality: 0,
      sockets: 0,
      socketedAugments: [],
      baseProperties: {},
      states: {
        identified: true,
        corrupted: false,
        mirrored: false,
        sanctified: false,
        fractured: false,
        desecrated: false,
        unrevealed: false,
        foresightLocked: false
      },
      implicits: [],
      enchantments: [],
      runes: [],
      prefixes: [],
      suffixes: [],
      unclassifiedMods: [],
      rawText: typeof input === 'string' ? input : (input?.rawText || ''),
      historyNote: 'Derived strictly from pasted item snapshot.'
    };

    if (typeof input === 'string') {
      const sections = input.split(/^\s*-{5,}\s*$/m).map(s => s.split(/\r?\n/).map(l => l.trim()).filter(Boolean)).filter(s => s.length);
      const header = sections[0] || [];
      let itemClass = '';
      let rarity = '';
      const nameLines = [];
      for (const l of header) {
        if (/^Item Class:\s*/i.test(l)) itemClass = l.replace(/^Item Class:\s*/i, '').trim();
        else if (/^Rarity:\s*/i.test(l)) rarity = l.replace(/^Rarity:\s*/i, '').trim().toLowerCase();
        else nameLines.push(l);
      }
      if ((rarity === 'rare' || rarity === 'unique') && nameLines.length >= 2) {
        itemState.name = nameLines[0];
        itemState.baseType = nameLines[1];
      } else {
        itemState.baseType = nameLines[0] || 'Greatsword';
      }
      itemState.rarity = ['normal', 'magic', 'rare', 'unique'].includes(rarity) ? rarity : 'rare';
      itemState.itemClass = inferItemClassHeuristic(itemState.baseType, itemClass);

      for (let i = 1; i < sections.length; i++) {
        const sec = sections[i];
        const joined = sec.join('\n');
        if (/^Item Level:\s*\d+/mi.test(joined)) {
          const m = joined.match(/Item Level:\s*(\d+)/i);
          if (m) itemState.itemLevel = Number(m[1]) || 82;
        }
        if (/^Quality:\s*[+-]?\d+/mi.test(joined)) {
          const m = joined.match(/Quality:\s*[+-]?(\d+)/i);
          if (m) itemState.quality = Number(m[1]) || 0;
        }
        if (/^Sockets:/mi.test(joined)) {
          const m = joined.match(/Sockets:\s*(.+)/i);
          if (m) itemState.sockets = (m[1].match(/S/g) || []).length || 1;
        }
        // Skip metadata-only sections cleanly
        if (sec.every(l => NON_MOD_LINE_RX.test(l) || /^Level\s+\d+/i.test(l))) {
          for (const l of sec) {
            const pm = l.match(/^(Physical Damage|Fire Damage|Cold Damage|Lightning Damage|Attacks per Second|Critical Hit Chance|Armour|Evasion Rating|Energy Shield):\s*(.+)/i);
            if (pm) itemState.baseProperties[pm[1]] = pm[2].replace(/\s*\(augmented\)/i, '').trim();
          }
          continue;
        }
        if (sec.every(l => /^(?:Corrupted|Mirrored|Unidentified|Fractured Item|Sanctified|Desecrated)$/i.test(l))) {
          for (const l of sec) {
            if (/^Corrupted$/i.test(l)) itemState.states.corrupted = true;
            if (/^Mirrored$/i.test(l)) itemState.states.mirrored = true;
            if (/^Unidentified$/i.test(l)) itemState.states.identified = false;
            if (/^Fractured Item$/i.test(l)) itemState.states.fractured = true;
            if (/^Sanctified$/i.test(l)) itemState.states.sanctified = true;
          }
          continue;
        }

        let pendingMeta = null;
        for (const l of sec) {
          if (l.startsWith('{') && l.endsWith('}')) {
            pendingMeta = parseAdvancedHeaderMeta(l);
            continue;
          }
          if (NON_MOD_LINE_RX.test(l)) continue;
          const mObj = resolveModifierDetails(l, itemState.itemClass, {
            defaultOrigin: pendingMeta?.origin,
            affixType: pendingMeta?.affixSide || undefined,
            tierNum: pendingMeta?.tierNum,
            modLevel: pendingMeta?.modLevel
          });
          if (mObj) {
            if (mObj.fractured) itemState.states.fractured = true;
            if (mObj.desecrated) itemState.states.desecrated = true;
            if (mObj.unrevealed) itemState.states.unrevealed = true;
            assignAffixToSlot(itemState, mObj);
          }
          if (!/^Adds \d+/.test(l)) pendingMeta = null;
        }
      }
      mergeHybridPhysAndAccuracyIfNeeded(itemState);
    } else if (input && typeof input === 'object') {
      itemState.name = String(input.name || '').trim();
      itemState.baseType = String(input.baseType || input.type || input.name || 'Greatsword').trim();
      itemState.rarity = String(input.rarity || 'rare').toLowerCase();
      itemState.itemClass = inferItemClassHeuristic(itemState.baseType, input.itemClass);
      itemState.itemLevel = Number(input.itemLevel || input.level) || 82;
      itemState.quality = Number(input.quality) || 0;
      itemState.sockets = Number(input.sockets) || 0;
      itemState.states.corrupted = Boolean(input.corrupted || input.states?.corrupted);
      itemState.states.mirrored = Boolean(input.mirrored || input.states?.mirrored);
      itemState.states.fractured = Boolean(input.fractured || input.states?.fractured);
      itemState.states.sanctified = Boolean(input.sanctified || input.states?.sanctified);

      for (const l of (input.implicitMods || input.implicits || [])) {
        const txt = typeof l === 'string' ? l : l?.text;
        const m = resolveModifierDetails(txt, itemState.itemClass, { defaultOrigin: 'Implicit', affixType: 'implicit' });
        if (m) assignAffixToSlot(itemState, m);
      }
      for (const l of (input.runeMods || input.runes || [])) {
        const txt = typeof l === 'string' ? l : l?.text;
        const m = resolveModifierDetails(txt, itemState.itemClass, { defaultOrigin: 'Rune', affixType: 'rune' });
        if (m) assignAffixToSlot(itemState, m);
      }
      for (const l of (input.fracturedMods || [])) {
        const txt = typeof l === 'string' ? l : l?.text;
        const m = resolveModifierDetails(txt, itemState.itemClass, { defaultOrigin: 'Fractured', fractured: true });
        if (m) { itemState.states.fractured = true; assignAffixToSlot(itemState, m); }
      }
      for (const l of (input.desecratedMods || [])) {
        const txt = typeof l === 'string' ? l : l?.text;
        const m = resolveModifierDetails(txt, itemState.itemClass, { defaultOrigin: 'Desecrated', desecrated: true });
        if (m) { itemState.states.desecrated = true; assignAffixToSlot(itemState, m); }
      }
      for (const l of (input.explicitMods || input.mods || input.prefixes?.concat(input.suffixes || []) || [])) {
        if (!l) continue;
        if (typeof l === 'object' && l.affixType) {
          assignAffixToSlot(itemState, JSON.parse(JSON.stringify(l)));
        } else {
          const txt = typeof l === 'string' ? l : l?.text;
          const m = resolveModifierDetails(txt, itemState.itemClass);
          if (m) {
            if (m.fractured) itemState.states.fractured = true;
            if (m.desecrated) itemState.states.desecrated = true;
            assignAffixToSlot(itemState, m);
          }
        }
      }
      mergeHybridPhysAndAccuracyIfNeeded(itemState);
    }

    const pres = IP ? IP.resolveItemPresentation({ name: itemState.name, baseType: itemState.baseType, rarity: itemState.rarity, itemClass: itemState.itemClass }) : null;
    itemState.displayPrimary = pres?.primaryName || itemState.baseType;
    itemState.displaySecondary = pres?.secondaryName || itemState.name;
    return recomputeSlotCapacities(itemState);
  }

  function getAllExplicitMods(itemState) {
    return [...(itemState?.prefixes || []), ...(itemState?.suffixes || []), ...(itemState?.unclassifiedMods || [])];
  }

  function getRemovableExplicitMods(itemState, filterSide = 'any', originOnly = null) {
    return getAllExplicitMods(itemState).filter(m => {
      if (m.fractured) return false;
      if (originOnly && m.origin !== originOnly) return false;
      if (filterSide === 'prefix' && m.affixType !== 'prefix') return false;
      if (filterSide === 'suffix' && m.affixType !== 'suffix') return false;
      return true;
    });
  }

  function getWhittlingTargets(itemState, sideFilter = 'any') {
    const removable = getRemovableExplicitMods(itemState, sideFilter);
    const withLvl = removable.filter(m => Number.isFinite(m.modLevel));
    const unknownLvl = removable.filter(m => !Number.isFinite(m.modLevel));
    if (!withLvl.length) {
      return { deterministic: false, minModLevel: null, targets: removable, unknownLevelMods: unknownLvl, hasTie: removable.length > 1 };
    }
    const minLvl = Math.min(...withLvl.map(m => m.modLevel));
    const lowest = withLvl.filter(m => m.modLevel === minLvl);
    // Keep unknownLvl separate so deterministic Whittling target isn't polluted by unknown modifiers unless none are known!
    return {
      deterministic: unknownLvl.length === 0 && lowest.length === 1,
      minModLevel: minLvl,
      targets: lowest,
      unknownLevelMods: unknownLvl,
      hasTie: lowest.length > 1
    };
  }

  function computeModifierPool(itemState, options = {}) {
    const lang = pickLang(options);
    const showIncompatible = Boolean(options.showIncompatible);
    const minModLevel = Number(options.minModLevel) || 1;
    const targetAffixFilter = options.affixType || 'any';
    const existingMods = getAllExplicitMods(itemState);
    // Optionally ignore modifiers user explicitly tagged 'replace' so Target Finder previews what can land!
    const ignoredIds = new Set(options.ignoreModIds || []);
    if (options.assumeReplaceSlots) {
      for (const m of existingMods) {
        if (m.plannerTag === 'replace') ignoredIds.add(m.id);
      }
    }
    const activeMods = existingMods.filter(m => !ignoredIds.has(m.id));
    const activeGroups = new Set(activeMods.map(m => m.modGroup));
    const ilvl = Number(itemState?.itemLevel) || 82;
    const cap = Data.getCapacityForItemClass(itemState?.itemClass);
    const openPre = Math.max(0, (itemState?.slotLimits?.maxPrefixes || 0) - activeMods.filter(m => m.affixType === 'prefix').length);
    const openSuf = Math.max(0, (itemState?.slotLimits?.maxSuffixes || 0) - activeMods.filter(m => m.affixType === 'suffix').length);

    const out = [];
    for (const fam of Data.MODIFIER_FAMILIES) {
      const classOk = !itemState?.itemClass || fam.applicableClasses.includes(itemState.itemClass);
      if (!classOk && !showIncompatible) continue;
      if (targetAffixFilter !== 'any' && fam.affixType !== targetAffixFilter) continue;

      const eligibleTiers = (fam.tiers || []).filter(t => ilvl >= t.minIlvl && t.modLevel >= minModLevel);
      const allTiersByIlvl = (fam.tiers || []).filter(t => ilvl >= t.minIlvl);

      let status = 'eligible';
      let reason = '';
      if (!classOk) {
        status = 'incompatible_class';
        reason = L(lang, `Does not roll on ${itemState.itemClass}.`, `${itemState.itemClass} sınıfında gelmez.`);
      } else if (fam.restrictedMethod) {
        status = 'restricted';
        reason = L(lang, `Restricted to ${fam.restrictedMethod} crafting.`, `Yalnızca ${fam.restrictedMethod} ile eklenir.`);
      } else if (activeGroups.has(fam.modGroup)) {
        status = 'blocked_group';
        reason = L(lang, `Modifier group "${fam.modGroup}" already exists on item.`, `"${fam.modGroup}" grubu eşyada zaten mevcut.`);
      } else if (fam.affixType === 'prefix' && openPre <= 0 && !options.ignoreSlotCap) {
        status = 'blocked_slots';
        reason = L(lang, `No open Prefix slots (${cap.maxPrefixRare}/${cap.maxPrefixRare} used; remove/replace a Prefix first).`, `Boş Prefix yok (${cap.maxPrefixRare}/${cap.maxPrefixRare} dolu; önce bir Prefix silin/değiştirin).`);
      } else if (fam.affixType === 'suffix' && openSuf <= 0 && !options.ignoreSlotCap) {
        status = 'blocked_slots';
        reason = L(lang, `No open Suffix slots (${cap.maxSuffixRare}/${cap.maxSuffixRare} used; remove/replace a Suffix first).`, `Boş Suffix yok (${cap.maxSuffixRare}/${cap.maxSuffixRare} dolu; önce bir Suffix silin/değiştirin).`);
      } else if (!allTiersByIlvl.length) {
        status = 'insufficient_ilvl';
        const minReq = Math.min(...fam.tiers.map(t => t.minIlvl));
        reason = L(lang, `Requires Item Level >= ${minReq} (item is iLvl ${ilvl}).`, `Eşya Seviyesi >= ${minReq} gerektirir (eşya iLvl ${ilvl}).`);
      } else if (!eligibleTiers.length) {
        status = 'insufficient_ilvl';
        reason = L(lang, `No tiers >= modLevel ${minModLevel} available at iLvl ${ilvl}.`, `iLvl ${ilvl} için mLvl >= ${minModLevel} seviyesinde Tier yok.`);
      }

      if (options.homogeniseTags && status === 'eligible') {
        const existingTags = new Set(activeMods.flatMap(m => m.tags || []));
        if (!(fam.tags || []).some(t => existingTags.has(t))) {
          status = 'blocked_tags';
          reason = L(lang, 'Homogenising requires sharing a tag with existing modifiers.', 'Homogenising mevcut statlarla ortak bir etiket gerektirir.');
        }
      }

      out.push({
        familyId: fam.familyId,
        name: fam.name,
        affixType: fam.affixType,
        modGroup: fam.modGroup,
        scope: fam.scope,
        isHybrid: Boolean(fam.isHybrid),
        tags: fam.tags,
        origin: fam.origin,
        restrictedMethod: fam.restrictedMethod || null,
        weight: fam.weight,
        weightStatus: fam.weightStatus || 'Unknown',
        status,
        reason,
        allTiers: fam.tiers,
        eligibleTiers
      });
    }

    if (Array.isArray(options.tradeStats) && options.tradeStats.length && options.includeTradeStats) {
      const seenNorm = new Set(out.map(x => x.name.toLowerCase()));
      for (const st of options.tradeStats) {
        if (!st || (st.kind !== 'explicit' && st.kind !== 'desecrated')) continue;
        if (seenNorm.has(st.template.toLowerCase())) continue;
        out.push({
          familyId: `stat_${st.id}`,
          name: st.template,
          affixType: st.kind === 'desecrated' ? 'desecrated' : inferAffixFromFallbackText(st.template),
          modGroup: `TradeStat_${st.id}`,
          scope: st.local ? 'local' : 'global',
          isHybrid: false,
          tags: [],
          origin: st.kind === 'desecrated' ? 'Desecrated' : 'Explicit',
          restrictedMethod: st.kind === 'desecrated' ? 'Desecration' : null,
          weight: null,
          weightStatus: 'Unknown',
          status: st.kind === 'desecrated' ? 'restricted' : 'unknown',
          reason: L(lang, 'PoE 2 Trade stat entry; tier/weight metadata not yet curated.', 'PoE 2 Trade stat kaydı; tier/ağırlık verisi henüz doğrulanmadı.'),
          allTiers: [],
          eligibleTiers: []
        });
      }
    }

    return out;
  }

  function evaluateOperation(itemState, currencyOrOp, omens = [], opts = {}) {
    const lang = pickLang(opts);
    const cur = typeof currencyOrOp === 'string'
      ? Data.CURRENCIES.find(c => c.id === currencyOrOp || c.name === currencyOrOp)
      : currencyOrOp;
    if (!cur) return { eligibility: 'missing_info', reason: L(lang, 'Unknown currency/operation.', 'Bilinmeyen currency/işlem.'), riskLevel: 'inapplicable', protectedAtRisk: [] };

    const st = itemState?.states || {};
    const keepMods = getAllExplicitMods(itemState).filter(m => m.plannerTag === 'keep');
    const opOmenObjs = omens
      .map(o => (typeof o === 'string' ? Data.OMENS.find(x => x.id === o || x.name === o) : o))
      .filter(Boolean);

    if (st.corrupted && cur.family !== 'special') {
      return { operation: cur, omens: opOmenObjs, eligibility: 'invalid', reason: L(lang, 'Item is Corrupted; standard crafting currencies cannot modify it.', 'Eşya Corrupted; standart craft işlemleri uygulanamaz.'), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }
    if (st.mirrored) {
      return { operation: cur, omens: opOmenObjs, eligibility: 'invalid', reason: L(lang, 'Item is Mirrored and cannot be modified.', 'Eşya Mirrored; üzerinde hiçbir değişiklik yapılamaz.'), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }
    if (st.sanctified && cur.family !== 'quality' && cur.family !== 'socket') {
      return { operation: cur, omens: opOmenObjs, eligibility: 'invalid', reason: L(lang, 'Item is Sanctified and locked against standard currency rerolls.', 'Eşya Sanctified; standart currency ile değiştirilemez.'), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }
    if (!st.identified) {
      return { operation: cur, omens: opOmenObjs, eligibility: 'invalid', reason: L(lang, 'Unidentified items must be identified before crafting.', 'Tanımlanmamış (Unidentified) eşyalar önce Identify edilmelidir.'), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }

    const sideRemovals = new Set();
    const sideAdditions = new Set();
    for (const om of opOmenObjs) {
      const fam = cur.family === 'rarity_rare' ? 'rarity_rare' : cur.family;
      if (om.triggersOn && !om.triggersOn.includes(fam) && !om.triggersOn.includes(cur.id)) {
        return { operation: cur, omens: opOmenObjs, eligibility: 'invalid', reason: L(lang, `${om.name} does not trigger on ${cur.name}.`, `${om.name}, ${cur.name} ile tetiklenmez.`), riskLevel: 'inapplicable', protectedAtRisk: [] };
      }
      if (om.restrictAffixRemove) sideRemovals.add(om.restrictAffixRemove);
      if (om.restrictAffixAdd) sideAdditions.add(om.restrictAffixAdd);
    }
    if (sideRemovals.size > 1 || sideAdditions.size > 1) {
      return { operation: cur, omens: opOmenObjs, eligibility: 'invalid', reason: L(lang, 'Conflicting Sinistral (Prefix) and Dextral (Suffix) Omens cannot be active together.', 'Aynı anda hem Sinistral (Prefix) hem Dextral (Suffix) Omen aktif olamaz.'), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }

    const r = String(itemState.rarity || 'rare').toLowerCase();
    if (cur.supportedRarity && !cur.supportedRarity.includes(r)) {
      return { operation: cur, omens: opOmenObjs, eligibility: 'invalid', reason: L(lang, `Requires ${cur.supportedRarity.join(' or ')} rarity (item is ${r}).`, `${cur.supportedRarity.join(' veya ')} nadirlik gerektirir (mevcut: ${r}).`), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }

    const cap = Data.getCapacityForItemClass(itemState.itemClass);
    if ((cur.id === 'regal' || cur.family === 'rarity_rare' || cur.family === 'alch') && !cap.supportsRare) {
      return { operation: cur, omens: opOmenObjs, eligibility: 'invalid', reason: L(lang, `${itemState.itemClass} cannot be upgraded to Rare.`, `${itemState.itemClass} sınıfı Rare nadirliğine yükseltilemez.`), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }
    if (cur.id === 'whetstone' && !/Sword|Axe|Mace|Bow|Crossbow|Quarterstaff|Dagger|Spear|Flail/.test(itemState.itemClass)) {
      return { operation: cur, omens: opOmenObjs, eligibility: 'invalid', reason: L(lang, "Blacksmith's Whetstone only improves Martial Weapons.", "Blacksmith's Whetstone yalnızca dövüş/yay silahlarını geliştirir."), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }
    if (cur.id === 'etcher' && !/Wand|Staff|Staves|Sceptre/.test(itemState.itemClass)) {
      return { operation: cur, omens: opOmenObjs, eligibility: 'invalid', reason: L(lang, "Arcanist's Etcher only improves Wands, Staves, and Sceptres.", "Arcanist's Etcher yalnızca Wand, Staff ve Sceptre geliştirir."), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }
    if (cur.id === 'scrap' && !/Body Armour|Helmet|Gloves|Boots|Shield|Buckler|Foci/.test(itemState.itemClass)) {
      return { operation: cur, omens: opOmenObjs, eligibility: 'invalid', reason: L(lang, "Armourer's Scrap only improves Armours, Shields, and Foci.", "Armourer's Scrap yalnızca zırh, kalkan ve Focus geliştirir."), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }
    if (cur.id === 'bauble' && itemState.itemClass !== 'Flasks') {
      return { operation: cur, omens: opOmenObjs, eligibility: 'invalid', reason: L(lang, "Glassblower's Bauble only improves Flasks.", "Glassblower's Bauble yalnızca Flask (İksir) geliştirir."), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }

    if (cur.family === 'fracture') {
      if (st.fractured) return { operation: cur, omens: opOmenObjs, eligibility: 'invalid', reason: L(lang, 'Item already has a Fractured modifier.', 'Eşyada zaten Fractured (kilitli) bir stat var.'), riskLevel: 'inapplicable', protectedAtRisk: [] };
      if (getAllExplicitMods(itemState).length < 4) return { operation: cur, omens: opOmenObjs, eligibility: 'invalid', reason: L(lang, 'Fracturing Orb requires at least 4 explicit modifiers.', 'Fracturing Orb için en az 4 stat gereklidir.'), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }

    const addSide = [...sideAdditions][0] || 'any';
    if (cur.family === 'exalt') {
      if (addSide === 'prefix' && itemState.openPrefixes <= 0) {
        return { operation: cur, omens: opOmenObjs, eligibility: 'invalid', reason: L(lang, `Prefix slots are full (${itemState.prefixes.length}/${itemState.slotLimits.maxPrefixes}).`, `Prefix slotları tamamen dolu (${itemState.prefixes.length}/${itemState.slotLimits.maxPrefixes}).`), riskLevel: 'inapplicable', protectedAtRisk: [] };
      }
      if (addSide === 'suffix' && itemState.openSuffixes <= 0) {
        return { operation: cur, omens: opOmenObjs, eligibility: 'invalid', reason: L(lang, `Suffix slots are full (${itemState.suffixes.length}/${itemState.slotLimits.maxSuffixes}).`, `Suffix slotları tamamen dolu (${itemState.suffixes.length}/${itemState.slotLimits.maxSuffixes}).`), riskLevel: 'inapplicable', protectedAtRisk: [] };
      }
      if (itemState.openTotalSlots <= 0) {
        return { operation: cur, omens: opOmenObjs, eligibility: 'invalid', reason: L(lang, 'No open explicit modifier slots remaining.', 'Eşyada boş Prefix veya Suffix slotu kalmadı.'), riskLevel: 'inapplicable', protectedAtRisk: [] };
      }
    }
    if (cur.family === 'magic_add' && getAllExplicitMods(itemState).length >= 2) {
      return { operation: cur, omens: opOmenObjs, eligibility: 'invalid', reason: L(lang, 'Magic item already has maximum 2 explicit modifiers.', 'Magic eşya zaten maksimum 2 stata sahip.'), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }

    // Combined multi-omen removal resolution! (e.g. Dextral Erasure + Whittling narrows to Suffixes first, then picks lowest modLevel!)
    const remSide = [...sideRemovals][0] || 'any';
    const hasWhittle = opOmenObjs.some(o => o.targetLowestModLevel);
    const hasLight = opOmenObjs.some(o => o.targetOriginOnly === 'Desecrated');
    let removalPool = [];

    if (cur.removeCount > 0 || cur.family === 'perfect_essence') {
      if (hasLight) {
        removalPool = getRemovableExplicitMods(itemState, remSide, 'Desecrated');
        if (!removalPool.length) {
          return { operation: cur, omens: opOmenObjs, eligibility: 'invalid', reason: L(lang, 'Omen of Light requires a Desecrated modifier on the item.', 'Omen of Light için eşyada Desecrated bir stat olmalıdır.'), riskLevel: 'inapplicable', protectedAtRisk: [] };
        }
      } else if (hasWhittle) {
        const wt = getWhittlingTargets(itemState, remSide);
        removalPool = wt.targets;
      } else {
        removalPool = getRemovableExplicitMods(itemState, remSide);
      }
      if (!removalPool.length) {
        const sideTr = remSide === 'prefix' ? 'Prefix ' : (remSide === 'suffix' ? 'Suffix ' : '');
        return { operation: cur, omens: opOmenObjs, eligibility: 'invalid', reason: L(lang, `No removable ${remSide === 'any' ? '' : remSide + ' '}explicit modifiers available.`, `Silinebilir ${sideTr}stat bulunmuyor.`), riskLevel: 'inapplicable', protectedAtRisk: [] };
      }
    }

    const protectedAtRisk = removalPool.filter(m => m.plannerTag === 'keep');
    let riskLevel = 'safe';
    if (cur.irreversible || opOmenObjs.some(o => o.irreversible)) riskLevel = 'irreversible';
    else if (cur.verificationStatus === 'Partial' || opOmenObjs.some(o => o.verificationStatus === 'Partial')) riskLevel = 'uncertain';
    else if (protectedAtRisk.length > 0) {
      riskLevel = protectedAtRisk.length === removalPool.length ? 'high' : 'medium';
    } else if (cur.removeCount > 0) {
      const targetedSafe = (hasLight || hasWhittle || remSide !== 'any') && removalPool.every(m => m.plannerTag !== 'keep');
      riskLevel = targetedSafe ? 'safe' : (keepMods.length ? 'low' : 'safe');
    }

    if (protectedAtRisk.length > 0 && riskLevel === 'safe') riskLevel = 'medium';

    const verificationStatus = cur.verificationStatus || 'Verified';
    const safeSummary = Data.getLocalizedSummary ? Data.getLocalizedSummary(cur, lang) : (cur.summary || 'Eligible on current item state.');
    return {
      operation: cur,
      omens: opOmenObjs,
      eligibility: verificationStatus === 'Partial' ? 'conditional' : 'possible',
      reason: protectedAtRisk.length
        ? L(lang, `Risk: can remove protected modifier(s): ${protectedAtRisk.map(m => m.text).join('; ')}`, `Risk: Korumalı stat(lar) silinebilir: ${protectedAtRisk.map(m => m.text).join('; ')}`)
        : safeSummary,
      riskLevel,
      removalPool,
      protectedAtRisk,
      verificationStatus
    };
  }

  function evaluateEssence(itemState, essenceOrId, omens = [], opts = {}) {
    const lang = pickLang(opts);
    const ess = typeof essenceOrId === 'string' ? Data.ESSENCES.find(e => e.id === essenceOrId || e.name === essenceOrId) : essenceOrId;
    if (!ess) return { eligibility: 'missing_info', reason: L(lang, 'Unknown Essence.', 'Bilinmeyen Essence.'), riskLevel: 'inapplicable', protectedAtRisk: [] };
    if (itemState.states?.corrupted || itemState.states?.mirrored || itemState.states?.sanctified) {
      return { essence: ess, eligibility: 'invalid', reason: L(lang, 'Item state prevents Essence crafting.', 'Eşya durumu Essence kullanımını engelliyor.'), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }
    const r = String(itemState.rarity || 'rare').toLowerCase();
    if (!ess.supportedRarity.includes(r)) {
      return { essence: ess, eligibility: 'invalid', reason: L(lang, `${ess.name} requires ${ess.supportedRarity.join('/')} item (currently ${r}).`, `${ess.name} yalnızca ${ess.supportedRarity.join('/')} eşyalarda kullanılır (mevcut: ${r}).`), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }
    if (ess.applicableClasses?.length && !ess.applicableClasses.includes(itemState.itemClass)) {
      return { essence: ess, eligibility: 'invalid', reason: L(lang, `${ess.name} does not apply to ${itemState.itemClass}.`, `${ess.name}, ${itemState.itemClass} sınıfına uygulanamaz.`), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }
    const existingGroups = new Set(getAllExplicitMods(itemState).filter(m => !m.fractured).map(m => m.modGroup));
    const omObjs = omens.map(o => (typeof o === 'string' ? Data.OMENS.find(x => x.id === o) : o)).filter(Boolean);
    const sideRem = omObjs.find(o => o.restrictAffixRemove)?.restrictAffixRemove || 'any';
    const sideTr = sideRem === 'prefix' ? 'Prefix' : (sideRem === 'suffix' ? 'Suffix' : 'rastgele');
    if (ess.mode === 'replace_rare') {
      const remPool = getRemovableExplicitMods(itemState, sideRem);
      if (!remPool.length) {
        return { essence: ess, omens: omObjs, eligibility: 'invalid', reason: L(lang, `No removable ${sideRem} modifiers for ${ess.name}.`, `${ess.name} için silinebilir ${sideTr} stat bulunmuyor.`), riskLevel: 'inapplicable', protectedAtRisk: [] };
      }
      const atRisk = remPool.filter(m => m.plannerTag === 'keep');
      return {
        essence: ess,
        omens: omObjs,
        eligibility: 'possible',
        reason: atRisk.length
          ? L(lang, `Removes 1 ${sideRem} mod (protected mod(s) at risk!) -> adds ${ess.name}.`, `1 ${sideTr} statı siler (korumalı statlar risk altında!) → ${ess.name} statını ekler.`)
          : L(lang, `Safely removes 1 ${sideRem} mod -> adds guaranteed ${ess.name}.`, `Güvenle 1 ${sideTr} statını siler → garantili ${ess.name} statını ekler.`),
        riskLevel: atRisk.length ? 'high' : (sideRem !== 'any' ? 'safe' : 'low'),
        removalPool: remPool,
        protectedAtRisk: atRisk,
        verificationStatus: 'Verified'
      };
    }
    return {
      essence: ess,
      omens: omObjs,
      eligibility: existingGroups.has(ess.modGroup) ? 'conditional' : 'possible',
      reason: L(lang, `Upgrades Magic item -> Rare with guaranteed ${ess.name} (${ess.affixType}).`, `Magic eşyayı Rare yapar ve ${ess.name} (${ess.affixType}) statını garantiler.`),
      riskLevel: 'safe',
      removalPool: [],
      protectedAtRisk: [],
      verificationStatus: 'Verified'
    };
  }

  function evaluateDesecration(itemState, boneOrId, omens = [], opts = {}) {
    const lang = pickLang(opts);
    const bone = typeof boneOrId === 'string' ? Data.DESECRATION_MATERIALS.find(b => b.id === boneOrId || b.name === boneOrId) : boneOrId;
    if (!bone) return { eligibility: 'missing_info', reason: L(lang, 'Unknown Abyssal Bone material.', 'Bilinmeyen Abyssal Bone materyali.'), riskLevel: 'inapplicable', protectedAtRisk: [] };
    if (itemState.states?.corrupted || itemState.states?.mirrored || itemState.states?.sanctified) {
      return { bone, eligibility: 'invalid', reason: L(lang, 'Corrupted / Mirrored / Sanctified item cannot be desecrated.', 'Corrupted / Mirrored / Sanctified eşya Desecrate edilemez.'), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }
    if (String(itemState.rarity).toLowerCase() !== 'rare') {
      return { bone, eligibility: 'invalid', reason: L(lang, 'Desecration requires a Rare item.', 'Desecration yalnızca Rare eşyalara uygulanabilir.'), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }
    if (bone.applicableClasses?.length && !bone.applicableClasses.includes(itemState.itemClass)) {
      return { bone, eligibility: 'invalid', reason: L(lang, `${bone.name} does not apply to ${itemState.itemClass}.`, `${bone.name}, ${itemState.itemClass} sınıfına uygulanamaz.`), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }
    if (itemState.states?.desecrated || itemState.states?.unrevealed) {
      return { bone, eligibility: 'conditional', reason: L(lang, 'Item already carries a Desecrated modifier (use Omen of Light + Annul first).', 'Eşyada zaten Desecrated bir stat var (önce Omen of Light + Annul ile kaldırın).'), riskLevel: 'medium', protectedAtRisk: [] };
    }
    const omObjs = omens.map(o => (typeof o === 'string' ? Data.OMENS.find(x => x.id === o) : o)).filter(Boolean);
    const sideAdd = omObjs.find(o => o.restrictAffixAdd)?.restrictAffixAdd || 'any';
    if (sideAdd === 'prefix' && itemState.openPrefixes <= 0) {
      return { bone, omens: omObjs, eligibility: 'invalid', reason: L(lang, 'No open Prefix slot for Sinistral Necromancy.', 'Sinistral Necromancy için boş Prefix slotu yok.'), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }
    if (sideAdd === 'suffix' && itemState.openSuffixes <= 0) {
      return { bone, omens: omObjs, eligibility: 'invalid', reason: L(lang, 'No open Suffix slot for Dextral Necromancy.', 'Dextral Necromancy için boş Suffix slotu yok.'), riskLevel: 'inapplicable', protectedAtRisk: [] };
    }
    return {
      bone,
      omens: omObjs,
      eligibility: itemState.openTotalSlots > 0 ? 'possible' : 'conditional',
      reason: itemState.openTotalSlots > 0
        ? L(lang, `Applies an unrevealed Desecrated modifier (${sideAdd}); reveal at Well of Souls (3 options).`, `Gizli bir Desecrated (${sideAdd}) stat uygular; Well of Souls sunağında 3 seçenek arasından açılır.`)
        : L(lang, 'Item has full slots — Desecration replaces an existing modifier unless a slot is opened.', 'Eşya slotları dolu — önce bir slot açılmazsa mevcut bir statı değiştirir.'),
      riskLevel: itemState.openTotalSlots > 0 ? 'low' : 'high',
      protectedAtRisk: itemState.openTotalSlots > 0 ? [] : getAllExplicitMods(itemState).filter(m => m.plannerTag === 'keep'),
      verificationStatus: 'Verified'
    };
  }

  function evaluateCraftability(itemState) {
    const currencyMatrix = Data.CURRENCIES.map(cur => evaluateOperation(itemState, cur, []));
    const omenCombos = [];
    for (const om of Data.OMENS) {
      const trigCur = Data.CURRENCIES.find(c => (om.triggersOn || []).includes(c.family) || (om.triggersOn || []).includes(c.id));
      if (trigCur) omenCombos.push(evaluateOperation(itemState, trigCur, [om]));
    }
    const essences = Data.ESSENCES.filter(e => !e.applicableClasses?.length || e.applicableClasses.includes(itemState.itemClass))
      .map(e => evaluateEssence(itemState, e, []));
    const desecrations = Data.DESECRATION_MATERIALS.filter(b => !b.applicableClasses?.length || b.applicableClasses.includes(itemState.itemClass))
      .map(b => evaluateDesecration(itemState, b, []));

    return {
      canAddPrefix: !itemState.states?.corrupted && !itemState.states?.mirrored && itemState.openPrefixes > 0,
      canAddSuffix: !itemState.states?.corrupted && !itemState.states?.mirrored && itemState.openSuffixes > 0,
      canRemovePrefix: !itemState.states?.corrupted && !itemState.states?.mirrored && getRemovableExplicitMods(itemState, 'prefix').length > 0,
      canRemoveSuffix: !itemState.states?.corrupted && !itemState.states?.mirrored && getRemovableExplicitMods(itemState, 'suffix').length > 0,
      canDivine: !itemState.states?.corrupted && !itemState.states?.mirrored && itemState.rarity !== 'normal',
      canCorrupt: !itemState.states?.corrupted && !itemState.states?.mirrored,
      canDesecrate: Boolean(itemState.slotLimits?.supportsDesecrate) && !itemState.states?.corrupted && !itemState.states?.mirrored,
      currencies: currencyMatrix,
      omenCombos,
      essences,
      desecrations
    };
  }

  return {
    parseCraftingItem,
    recomputeSlotCapacities,
    resolveModifierDetails,
    getAllExplicitMods,
    getRemovableExplicitMods,
    getWhittlingTargets,
    computeModifierPool,
    evaluateOperation,
    evaluateEssence,
    evaluateDesecration,
    evaluateCraftability,
    inferItemClassHeuristic
  };
});
