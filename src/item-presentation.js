(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PoeItemPresentation = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SOCKETABLE_TYPE_RX = /\b(Soul Core|Rune|Idol)\b/i;

  /**
   * Resolve consistent display naming without mutating real item identity, BaseType or Trade fields.
   * Rare/Magic/Normal -> BaseType primary, generated item name secondary.
   * Unique -> Unique name primary, verified BaseType secondary.
   */
  function resolveItemPresentation(item) {
    if (!item || typeof item !== 'object') {
      return {
        primaryName: 'Unknown Item',
        secondaryName: '',
        rarity: 'normal',
        isUnique: false,
        isCraftBase: false,
        baseType: '',
        itemName: '',
        tooltipTitle: 'Unknown Item'
      };
    }
    const rarity = String(item.rarity || (item.name ? 'unique' : 'rare')).toLowerCase();
    const isUnique = rarity === 'unique';
    const baseType = String(item.baseType || '').trim();
    const itemName = String(item.name || '').trim();
    const isCraftBase = Boolean(item.isBaseOnly);

    let primaryName = '';
    let secondaryName = '';

    if (isUnique) {
      primaryName = itemName || baseType || 'Unique Item';
      secondaryName = itemName && baseType && itemName.toLowerCase() !== baseType.toLowerCase() ? baseType : '';
    } else {
      // Rare, Magic, Normal, Craft Base: BaseType must take primary prominence
      primaryName = baseType || itemName || 'Bilinmeyen Taban';
      if (itemName && baseType && itemName.toLowerCase() !== baseType.toLowerCase()) {
        secondaryName = itemName;
      } else if (isCraftBase) {
        secondaryName = 'Craft Base';
      } else if (item.itemClass) {
        secondaryName = item.itemClass;
      }
    }

    const tooltipTitle = secondaryName ? `${primaryName} — ${secondaryName}` : primaryName;
    return {
      primaryName,
      secondaryName,
      rarity,
      isUnique,
      isCraftBase,
      baseType,
      itemName,
      tooltipTitle
    };
  }

  function isBareSocketableName(line) {
    const clean = String(line || '').trim();
    if (!clean || !SOCKETABLE_TYPE_RX.test(clean)) return false;
    // Bare augment item names do not start with numeric stat prefixes or stat verbs
    if (/^[+\-\d%]|\b(?:adds|increased|reduced|more|less|to maximum|to all|grants|bonded:|while|when|per second|regenerate|recover)\b/i.test(clean)) {
      return false;
    }
    return true;
  }

  function detectAugmentType(name) {
    const s = String(name || '').toLowerCase();
    if (/soul core/.test(s)) return 'soul_core';
    if (/idol/.test(s)) return 'idol';
    if (/talisman/.test(s)) return 'talisman';
    if (/rune/.test(s)) return 'rune';
    return 'augment';
  }

  function formatAugmentTypeLabel(type) {
    if (type === 'soul_core') return 'Soul Core';
    if (type === 'idol') return 'Idol';
    if (type === 'talisman') return 'Talisman';
    if (type === 'rune') return 'Rune';
    return 'Augment';
  }

  function buildSocketSummary(item) {
    const totalRaw = Number(item?.sockets || 0);
    const explicitAugments = Array.isArray(item?.socketedAugments) && item.socketedAugments.length
      ? item.socketedAugments
      : (Array.isArray(item?.runes) ? item.runes : [])
          .filter(r => isBareSocketableName(typeof r === 'string' ? r : r?.name))
          .map((r, i) => {
            const name = typeof r === 'string' ? r : r.name;
            const augmentType = typeof r === 'object' && r.augmentType ? r.augmentType : detectAugmentType(name);
            return {
              socketIndex: i + 1,
              name,
              augmentType,
              typeLabel: formatAugmentTypeLabel(augmentType),
              effects: Array.isArray(r?.effects) ? r.effects : [],
              unresolved: Boolean(r?.unresolved)
            };
          });

    const occupied = explicitAugments.length;
    const knownTotal = totalRaw > 0 ? Math.max(totalRaw, occupied) : occupied;
    const empty = Math.max(0, knownTotal - occupied);
    const sockets = [];
    for (let i = 0; i < knownTotal; i++) {
      const aug = explicitAugments[i];
      if (aug) {
        sockets.push({
          index: i + 1,
          state: 'occupied',
          name: aug.name,
          augmentType: aug.augmentType || detectAugmentType(aug.name),
          typeLabel: aug.typeLabel || formatAugmentTypeLabel(aug.augmentType || detectAugmentType(aug.name)),
          effects: Array.isArray(aug.effects) ? aug.effects : [],
          unresolved: Boolean(aug.unresolved)
        });
      } else {
        sockets.push({
          index: i + 1,
          state: 'empty',
          name: '',
          augmentType: '',
          typeLabel: 'Empty Socket',
          effects: [],
          unresolved: false
        });
      }
    }
    return {
      total: totalRaw,
      knownTotal,
      occupied,
      empty,
      sockets
    };
  }

  function classifyUtilityKind(item) {
    const slot = String(item?.slot || '').trim();
    const cls = String(item?.itemClass || '').trim();
    const base = String(item?.baseType || '').trim();
    if (/^Charm\b/i.test(slot) || /^Charms$/i.test(cls)) return 'charm';
    if (/^Flask\b/i.test(slot) || /^Flasks$/i.test(cls)) return 'flask';
    if (/\bCharm\b/i.test(base)) return 'charm';
    if (/\bFlask\b/i.test(base)) return 'flask';
    return 'unknown';
  }

  function buildModifierDisplayGroups(item) {
    const seen = new Set();
    const filterUnique = (arr, dropBareNames = false) => {
      const out = [];
      for (const raw of (Array.isArray(arr) ? arr : [])) {
        const line = String(raw || '').trim();
        if (!line) continue;
        if (dropBareNames && isBareSocketableName(line)) continue;
        const norm = line.replace(/\s+/g, ' ').toLowerCase();
        if (seen.has(norm)) continue;
        seen.add(norm);
        out.push(line);
      }
      return out;
    };

    const m = item?.modifiers;
    if (m && typeof m === 'object') {
      const order = [
        { key: 'enchant', label: 'Enchantments', lines: filterUnique(m.enchant) },
        { key: 'implicit', label: 'Implicit', lines: filterUnique(m.implicit) },
        { key: 'bonded', label: 'Bonded Effects', lines: filterUnique(m.bonded), isBonded: true },
        { key: 'rune', label: 'Augmentation Effects', lines: filterUnique(m.rune, true) },
        { key: 'fractured', label: 'Fractured', lines: filterUnique(m.fractured) },
        { key: 'desecrated', label: 'Desecrated', lines: filterUnique(m.desecrated) },
        { key: 'explicit', label: 'Explicit', lines: filterUnique(m.explicit) },
        { key: 'crafted', label: 'Crafted', lines: filterUnique(m.crafted) },
        { key: 'target', label: 'Target Modifiers', lines: filterUnique(m.target) }
      ].filter(g => g.lines.length > 0);
      return order;
    }

    const legacyLines = filterUnique(item?.mods, true);
    return legacyLines.length ? [{ key: 'explicit', label: 'Modifiers', lines: legacyLines }] : [];
  }

  return {
    resolveItemPresentation,
    isBareSocketableName,
    detectAugmentType,
    formatAugmentTypeLabel,
    buildSocketSummary,
    classifyUtilityKind,
    buildModifierDisplayGroups
  };
});
