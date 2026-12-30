(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./waystone-data'), require('./waystone-modifier-registry'));
  } else {
    root.PoeWaystoneParser = factory(root.PoeWaystoneData, root.PoeWaystoneRegistry);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Data, Registry) {
  'use strict';

  const RARITIES = new Set(['normal', 'magic', 'rare', 'unique']);
  const ITEM_CLASS_LINE_RE = /^Item Class:\s*(.+)$/im;
  const CLASS_WAYSTONE_RE = /^Item Class:\s*Waystones?\b/im;
  const CLASS_TABLET_RE = /^Item Class:\s*(?:Precursor\s+)?Tablets?\b/im;
  const CLASS_MAP_RE = /^Item Class:\s*Maps?\b/im;
  const WAYSTONE_BASE_RE = /\bWaystone\s*\(\s*Tier\s+(\d+)\s*\)/i;
  const WAYSTONE_TIER_PREFIX_RE = /\bTier\s+(\d+)\s+Waystone\b/i;
  const WAYSTONE_PROP_RE = /^Waystone Tier:\s*(\d+)/im;
  const TABLET_BASE_RE = /\b(?:Abyss|Breach|Delirium|Expedition|Irradiated|Overseer|Ritual|Temple|Precursor)\s+Tablet\b/i;

  function cleanLine(text) {
    return String(text || '')
      .normalize('NFKC')
      .replace(/\[[^\[\]|]+\|([^\[\]]+)\]/g, '$1')
      .replace(/\[([a-z][a-z\d_ ]*)\]/gi, '$1')
      .replace(/<[^>\n]*>/g, '')
      .replace(/[−–—]/g, '-')
      .trim();
  }

  function isWaystoneOrTabletText(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return false;
    if (CLASS_WAYSTONE_RE.test(raw) || CLASS_TABLET_RE.test(raw)) return true;
    if (CLASS_MAP_RE.test(raw) && (WAYSTONE_BASE_RE.test(raw) || WAYSTONE_TIER_PREFIX_RE.test(raw) || WAYSTONE_PROP_RE.test(raw) || TABLET_BASE_RE.test(raw))) return true;
    // Reject explicit non-Waystone/non-Tablet Item Classes (e.g. Two Hand Swords, Rings)
    const explicitClass = ITEM_CLASS_LINE_RE.exec(raw);
    if (explicitClass) return false;
    // Support snippets copied without an Item Class line (e.g. Trade / PoB / partial clipboard)
    return WAYSTONE_BASE_RE.test(raw) || WAYSTONE_TIER_PREFIX_RE.test(raw) || WAYSTONE_PROP_RE.test(raw) || TABLET_BASE_RE.test(raw);
  }

  function isWaystoneText(raw) {
    if (!isWaystoneOrTabletText(raw)) return false;
    if (CLASS_TABLET_RE.test(raw) || (TABLET_BASE_RE.test(raw) && !CLASS_WAYSTONE_RE.test(raw) && !WAYSTONE_BASE_RE.test(raw) && !WAYSTONE_TIER_PREFIX_RE.test(raw))) return false;
    return true;
  }

  function splitSections(raw) {
    return String(raw || '')
      .split(/^\s*-{5,}\s*$/m)
      .map(block => block.split(/\r?\n/).map(cleanLine).filter(Boolean))
      .filter(lines => lines.length > 0);
  }

  function extractSignedNumber(line) {
    const m = /([+-]?\d+(?:\.\d+)?)\s*%?/.exec(String(line || ''));
    return m ? Number(m[1]) : null;
  }

  const HEADER_PROP_PATTERNS = [
    { key: 'waystoneTier', re: /^Waystone Tier:\s*(\d+)/i },
    { key: 'areaLevel', re: /^(?:Area Level|Monster Level):\s*(\d+)/i },
    { key: 'waystoneDropChance', re: /^Waystone Drop Chance:\s*([+-]?\d+(?:\.\d+)?)\s*%/i },
    { key: 'itemRarity', re: /^Item Rarity:\s*([+-]?\d+(?:\.\d+)?)\s*%/i },
    { key: 'monsterRarity', re: /^Monster Rarity:\s*([+-]?\d+(?:\.\d+)?)\s*%/i },
    { key: 'itemQuantity', re: /^Item Quantity:\s*([+-]?\d+(?:\.\d+)?)\s*%/i },
    { key: 'packSize', re: /^(?:Monster )?Pack Size:\s*([+-]?\d+(?:\.\d+)?)\s*%/i },
    { key: 'magicMonsters', re: /^Magic Monsters:\s*([+-]?\d+(?:\.\d+)?)\s*%/i },
    { key: 'rareMonsters', re: /^Rare Monsters:\s*([+-]?\d+(?:\.\d+)?)\s*%/i },
    { key: 'monsterEffectiveness', re: /^Monster Effectiveness:\s*([+-]?\d+(?:\.\d+)?)\s*%/i },
    { key: 'revivesAvailable', re: /^Revives(?:\s+Available)?:\s*(\d+)/i },
    { key: 'deliriumPercent', re: /^Delirium:\s*(\d+(?:\.\d+)?)\s*%/i },
    { key: 'usesRemaining', re: /^(?:Uses Remaining|Uses):\s*(\d+)/i },
    { key: 'quality', re: /^Quality:\s*\+?(\d+(?:\.\d+)?)\s*%/i }
  ];

  const IGNORED_META_RE = /^(?:Requires|Requirements|Item Level|Flavour Text|Place this item into|Insert this into|Right click this|Can be used in (?:the|a)\b|Waystones can only be used|Precursor Tablets can|Note:|Stack Size:)/i;

  function parseModifierHeader(line) {
    // Ctrl+Alt+C header format: { Prefix Modifier "Burning" (Tier: 1) — Damage, Elemental, Fire }
    const m = /^\{\s*(Prefix|Suffix|Implicit|Enchant|Desecrated|Fractured|Crafted|Corrupted|Unique|Special)?\s*(?:Modifier)?\s*(?:"([^"]*)")?(?:\s*\(Tier:\s*(\d+)\))?[^}]*\}$/i.exec(line);
    if (!m) return null;
    return {
      sourceTag: m[1] ? m[1].toLowerCase() : 'explicit',
      affixName: m[2] || '',
      modTier: m[3] ? Number(m[3]) : null
    };
  }

  // Split PoE2 compound modifier clause into atomic effect clauses without losing single-affix identity
  function decomposeCompoundClauses(line) {
    const cleaned = String(line || '').trim();
    if (!cleaned) return [];
    // Multi-line or inline comma/period compound clauses seen in PoE2DB/clipboard
    // Preserve full phrase if single sentence; split only when containing distinct reward clauses like ", 10% more Pack size" or "\n"
    const byNewline = cleaned.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const out = [];
    for (const part of byNewline) {
      // Split PoE2DB comma compounds such as:
      // "Monsters deal 15% of Damage as Extra Fire, 8% more Pack size, 15% more Waystones found in Area"
      if (/,\s*(?:\+?\d+(?:\.\d+)?%\s+(?:more|increased)\s+(?:Pack\s*size|Waystones|Rarity|Magic|Rare|Monster|Tablet)|Rare Monsters have)/i.test(part)) {
        for (const piece of part.split(/\s*,\s*/).map(s => s.trim()).filter(Boolean)) {
          out.push(piece);
        }
      } else {
        out.push(part);
      }
    }
    return out;
  }

  function parseWaystone(raw, options = {}) {
    if (typeof raw !== 'string' || !raw.trim()) {
      throw new Error('Paste a valid English PoE 2 Waystone or Precursor Tablet item block.');
    }
    if (raw.length > 32000) {
      throw new Error('Input text is too long to be a valid PoE 2 item.');
    }

    const sections = splitSections(raw);
    if (!sections.length) {
      throw new Error('No readable sections found in item text.');
    }

    const headerLines = sections[0];
    const classLine = headerLines.find(l => /^Item Class:\s*/i.test(l)) || '';
    const rarityLine = headerLines.find(l => /^Rarity:\s*/i.test(l)) || '';
    const itemClass = classLine ? classLine.replace(/^Item Class:\s*/i, '').trim() : '';
    const rarityRaw = rarityLine ? rarityLine.replace(/^Rarity:\s*/i, '').trim().toLowerCase() : 'normal';
    const rarity = RARITIES.has(rarityRaw) ? rarityRaw : 'normal';

    const rarityIdx = headerLines.findIndex(l => /^Rarity:\s*/i.test(l));
    const identityLines = rarityIdx >= 0 ? headerLines.slice(rarityIdx + 1) : headerLines.filter(l => !/^Item Class:/i.test(l));

    let name = '';
    let baseType = '';
    if ((rarity === 'rare' || rarity === 'unique') && identityLines.length >= 2) {
      name = identityLines[0];
      baseType = identityLines[1];
    } else if (identityLines.length >= 1) {
      baseType = identityLines[0];
    }

    // Validate Waystone vs Tablet vs Other
    const isTablet = CLASS_TABLET_RE.test(classLine) || (TABLET_BASE_RE.test(baseType) && !CLASS_WAYSTONE_RE.test(classLine));
    const isWaystone = CLASS_WAYSTONE_RE.test(classLine)
      || WAYSTONE_BASE_RE.test(baseType)
      || WAYSTONE_TIER_PREFIX_RE.test(baseType)
      || (CLASS_MAP_RE.test(classLine) && (WAYSTONE_PROP_RE.test(raw) || WAYSTONE_BASE_RE.test(baseType) || WAYSTONE_TIER_PREFIX_RE.test(baseType)))
      || (!itemClass && (WAYSTONE_BASE_RE.test(baseType) || WAYSTONE_TIER_PREFIX_RE.test(baseType) || WAYSTONE_PROP_RE.test(raw)));

    if (!isWaystone && !isTablet && !options.allowFallbackParse) {
      throw new Error(
        itemClass
          ? `Expected a Waystone or Tablet, got Item Class "${itemClass}". Equipment items should use the Trade Overlay or Upgrade Finder.`
          : 'Could not detect Waystone or Tablet item header. Hover over a Waystone in English PoE 2 and copy with Ctrl+C.'
      );
    }

    // Extract tier
    let tier = null;
    const baseTierMatch = WAYSTONE_BASE_RE.exec(baseType || identityLines.join(' '))
      || WAYSTONE_TIER_PREFIX_RE.exec(baseType || identityLines.join(' '));
    if (baseTierMatch) tier = Number(baseTierMatch[1]);

    // Extract properties, flags, and sections
    let itemLevel = null;
    let corrupted = false;
    let unidentified = false;
    let mirrored = false;
    let split = false;
    const headerStats = {
      waystoneDropChance: null,
      itemRarity: null,
      monsterRarity: null,
      itemQuantity: null,
      packSize: null,
      magicMonsters: null,
      rareMonsters: null,
      monsterEffectiveness: null,
      quality: null,
      areaLevel: null,
      revivesAvailable: null,
      deliriumPercent: null,
      usesRemaining: null
    };

    const rawSections = [];
    for (let sIdx = 1; sIdx < sections.length; sIdx++) {
      const lines = sections[sIdx];
      let sectionMatchedAnyProp = false;
      const modCandidateLines = [];

      for (const line of lines) {
        if (/^Corrupted$/i.test(line)) { corrupted = true; sectionMatchedAnyProp = true; continue; }
        if (/^Unidentified$/i.test(line)) { unidentified = true; sectionMatchedAnyProp = true; continue; }
        if (/^Mirrored$/i.test(line)) { mirrored = true; sectionMatchedAnyProp = true; continue; }
        if (/^Split$/i.test(line)) { split = true; sectionMatchedAnyProp = true; continue; }
        const ilvlMatch = /^Item Level:\s*(\d+)/i.exec(line);
        if (ilvlMatch) { itemLevel = Number(ilvlMatch[1]); sectionMatchedAnyProp = true; continue; }

        let matchedProp = false;
        for (const pat of HEADER_PROP_PATTERNS) {
          const m = pat.re.exec(line);
          if (m) {
            if (pat.key === 'waystoneTier') {
              tier = tier || Number(m[1]);
            } else {
              headerStats[pat.key] = Number(m[1]);
            }
            matchedProp = true;
            sectionMatchedAnyProp = true;
            break;
          }
        }
        if (matchedProp) continue;
        if (IGNORED_META_RE.test(line)) { sectionMatchedAnyProp = true; continue; }

        // Special Tablet/Delirium descriptive lines inside property section or implicit section
        if (/^Can be used at a Map Device/i.test(line) || /^Adds a Mirror of Delirium|^Adds an? .*Breach|^Adds Ritual Altars|^Adds a Kalguuran Expedition|^Adds Abysses|^Empowers the Map Boss/i.test(line)) {
          modCandidateLines.push(line);
          continue;
        }
        if (/^#?\d+\s+uses?\s+remaining$/i.test(line)) {
          headerStats.usesRemaining = extractSignedNumber(line);
          continue;
        }
        modCandidateLines.push(line);
      }

      // Preserve non-header modifier blocks; ignore pure flavour text blocks on uniques unless mod lines exist
      if (modCandidateLines.length && !sectionMatchedAnyProp) {
        rawSections.push(modCandidateLines);
      } else if (modCandidateLines.length && sectionMatchedAnyProp) {
        // Mixed lines (rarely e.g. Delirium line next to Uses Remaining on Tablets)
        const realMods = modCandidateLines.filter(l => !/^Uses Remaining/i.test(l));
        if (realMods.length) rawSections.push(realMods);
      }
    }

    const tierInfo = tier ? Data.getTierInfo(tier) : null;
    const tierBracket = tierInfo ? tierInfo.bracket : (tier ? (tier <= 5 ? 'low' : tier <= 10 ? 'mid' : 'top') : 'top');
    const areaLevel = headerStats.areaLevel || (tierInfo ? tierInfo.areaLevel : null);

    // Parse sourceAffixes preserving Ctrl+Alt+C headers or plain section lines
    const sourceAffixes = [];
    const unknownModifiers = [];

    for (let secIdx = 0; secIdx < rawSections.length; secIdx++) {
      const secLines = rawSections[secIdx];
      let pendingHeader = null;

      for (let lineIdx = 0; lineIdx < secLines.length; lineIdx++) {
        const line = secLines[lineIdx];
        const headerMeta = parseModifierHeader(line);
        if (headerMeta) {
          pendingHeader = headerMeta;
          continue;
        }

        // Check explicit suffix tags like "(implicit)", "(enchant)", "(desecrated)", "(fractured)", "(corrupted)"
        let sourceTag = pendingHeader?.sourceTag || null;
        let cleanModLine = line;
        const tagSuffix = /\(\s*(implicit|enchant|desecrated|fractured|crafted|corrupted|augmented|special)\s*\)$/i.exec(cleanModLine);
        if (tagSuffix) {
          const detected = tagSuffix[1].toLowerCase();
          if (detected !== 'augmented') sourceTag = detected;
          cleanModLine = cleanModLine.slice(0, tagSuffix.index).trim();
        }
        if (!sourceTag) {
          if (/\bDelirious$/i.test(cleanModLine) || /^#?\d*%?\s*increased Tablets found/i.test(cleanModLine)) {
            sourceTag = 'enchant';
          } else if (/Tablet/i.test(baseType) && /^Adds /i.test(cleanModLine)) {
            sourceTag = 'implicit';
          } else {
            sourceTag = 'explicit';
          }
        }

        // Detect multi-line Tablet implicit ("Adds an Otherworldy Breach to a Map\n10 uses remaining")
        if (/^Adds /i.test(cleanModLine) && secLines[lineIdx + 1] && /^\d+\s+uses?\s+remaining$/i.test(secLines[lineIdx + 1])) {
          headerStats.usesRemaining = extractSignedNumber(secLines[lineIdx + 1]);
          lineIdx++;
        }

        const clauses = decomposeCompoundClauses(cleanModLine);
        const effects = clauses.map(clause => {
          const match = Registry.matchSingleEffectLine(clause, sourceTag);
          if (match) {
            match.rollQuality = Registry.evaluateRollQuality(match, tierBracket);
          }
          return match;
        }).filter(Boolean);

        // Determine resolved affixType from header or matched registry entry
        let resolvedAffixType = (sourceTag === 'prefix' || sourceTag === 'suffix')
          ? sourceTag
          : (pendingHeader?.sourceTag && pendingHeader.sourceTag !== 'explicit' ? pendingHeader.sourceTag : null);
        const firstMatched = effects.find(e => e.matched);
        if (!resolvedAffixType) {
          resolvedAffixType = (sourceTag === 'explicit' && firstMatched?.registryAffixType)
            ? firstMatched.registryAffixType
            : sourceTag;
        }

        const displayModText = effects.map(e => e.cleanedLine).join(', ') || Registry.stripRangeAnnotations(cleanModLine);

        const isCompound = effects.length > 1;
        const allMatched = effects.length > 0 && effects.every(e => e.matched);
        const anyMatched = effects.some(e => e.matched);

        const affix = {
          index: sourceAffixes.length,
          rawText: line,
          cleanedText: displayModText,
          sourceTag: (sourceTag === 'prefix' || sourceTag === 'suffix') ? 'explicit' : (sourceTag || 'explicit'),
          affixType: resolvedAffixType || 'unknown',
          affixName: pendingHeader?.affixName || firstMatched?.name || null,
          modTier: pendingHeader?.modTier || null,
          isCompound,
          matched: allMatched,
          partiallyMatched: !allMatched && anyMatched,
          effects,
          tags: [...new Set(effects.flatMap(e => e.tags || []))],
          verificationStatus: allMatched
            ? (effects[0]?.verificationStatus || 'verified_primary')
            : anyMatched
              ? 'partial_compound'
              : 'unverified_unknown'
        };

        // Detect Delirium enchant percentage from mod line if not in header
        const delMatch = effects.find(e => e.modId === 'ws_deliriousness_enchant');
        if (delMatch && Number.isFinite(delMatch.value)) {
          headerStats.deliriumPercent = Math.max(headerStats.deliriumPercent || 0, delMatch.value);
        }

        sourceAffixes.push(affix);
        if (!allMatched) {
          for (const ef of effects) {
            if (!ef.matched) {
              unknownModifiers.push({
                rawText: ef.rawLine,
                cleanedText: ef.cleanedLine,
                sourceTag: affix.sourceTag,
                reason: 'No exact match in current PoE 2 Waystone registry'
              });
            }
          }
        }
        // Keep pendingHeader sticky across multi-line effects within the same { ... Modifier } block
      }
    }

    // Separate affix counts for rules checks (include prefix/suffix tagged explicit modifiers)
    const explicitAffixes = sourceAffixes.filter(a => ['explicit', 'desecrated', 'fractured', 'prefix', 'suffix'].includes(a.sourceTag));
    const uniqueExplicitBlocks = new Set();
    let prefixCount = 0;
    let suffixCount = 0;
    for (const a of explicitAffixes) {
      // Avoid double-counting multi-line sub-effects belonging to the same Ctrl+Alt+C affix block if affixName exists
      const blockKey = a.affixName ? `${a.affixType}:${a.affixName}` : `idx:${a.index}`;
      if (uniqueExplicitBlocks.has(blockKey)) continue;
      uniqueExplicitBlocks.add(blockKey);
      if (a.affixType === 'prefix') prefixCount++;
      else if (a.affixType === 'suffix') suffixCount++;
    }
    const explicitModCount = Math.max(prefixCount + suffixCount, uniqueExplicitBlocks.size);

    // Revive status: prefer explicit clipboard Revives; never falsely claim verified when absent
    let reviveStatus = {
      explicitValue: headerStats.revivesAvailable,
      estimatedValue: null,
      source: headerStats.revivesAvailable !== null ? 'item_clipboard' : 'estimated_from_mod_count',
      note: ''
    };
    if (headerStats.revivesAvailable === null && isWaystone && !unidentified) {
      if (explicitModCount === 0) reviveStatus.estimatedValue = 5;
      else if (explicitModCount <= 2) reviveStatus.estimatedValue = 4;
      else if (explicitModCount <= 5) reviveStatus.estimatedValue = 2;
      else reviveStatus.estimatedValue = 0;
      reviveStatus.note = `Estimated (${reviveStatus.estimatedValue}) from ${explicitModCount} explicit modifier(s); check Map Device tooltip in-game as Atlas/patch changes may alter revives.`;
    } else if (headerStats.revivesAvailable !== null) {
      reviveStatus.note = 'Explicitly reported by item clipboard.';
    }

    // Tablet slot estimate on Map Device (PoE2 1-2 -> 1, 3-5 -> 2, 6+ -> 3)
    const estimatedTabletSlots = isWaystone
      ? (explicitModCount >= 6 ? 3 : explicitModCount >= 3 ? 2 : explicitModCount >= 1 ? 1 : 0)
      : null;

    // Aggregate decomposed effects carefully without double counting header stats
    const allEffects = sourceAffixes.flatMap(a => a.effects || []);

    // Display titles (Build Planner V3 style): BaseType primary for Normal/Magic/Rare Waystones; Unique Name primary for Unique Tablets
    const canonicalBase = baseType || (tier ? `Waystone (Tier ${tier})` : (itemClass || 'Waystone'));
    const displayPrimaryTitle = rarity === 'unique' && name ? name : canonicalBase;
    const displaySecondaryTitle = rarity === 'unique' && name
      ? canonicalBase
      : (name || `${rarity.charAt(0).toUpperCase() + rarity.slice(1)}${tier ? ` · Tier ${tier} (${tierInfo?.bracketLabel || ''})` : ''}`);

    return {
      rawText: raw,
      itemClass: itemClass || (isTablet ? 'Tablets' : 'Waystones'),
      isWaystone,
      isTablet,
      rarity,
      name,
      baseType: canonicalBase,
      displayPrimaryTitle,
      displaySecondaryTitle,
      tier,
      tierBracket,
      tierBracketLabel: tierInfo?.bracketLabel || (tier ? `Tier ${tier}` : 'Unknown Tier'),
      areaLevel,
      itemLevel,
      corrupted,
      unidentified,
      mirrored,
      split,
      headerStats,
      reviveStatus,
      estimatedTabletSlots,
      sourceAffixes,
      explicitAffixes,
      prefixCount,
      suffixCount,
      explicitModCount,
      allEffects,
      unknownModifiers,
      parseSummary: {
        totalAffixes: sourceAffixes.length,
        recognizedAffixes: sourceAffixes.filter(a => a.matched || a.partiallyMatched).length,
        unknownEffects: unknownModifiers.length,
        deliriumPercent: headerStats.deliriumPercent || 0
      }
    };
  }

  return {
    isWaystoneOrTabletText,
    isWaystoneText,
    parseWaystone,
    decomposeCompoundClauses
  };
});
