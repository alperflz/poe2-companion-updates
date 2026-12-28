(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    let aug = null;
    try { aug = require('./augments-data'); } catch {}
    module.exports = factory(aug);
  } else {
    root.PoeItemPresentation = factory(root.PoeAugmentsData);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (AugData) {
  const SOCKETABLE_TYPE_RX = /\b(Soul Core|Rune|Idol|Talisman)\b/i;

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

  function augmentSlug(str) {
    return String(str || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function isBareSocketableName(line) {
    const clean = String(line || '').trim();
    if (!clean) return false;
    // Bare augment item names do not start with numeric stat prefixes or stat verbs
    if (/^[+\-\d%]|\b(?:adds|increased|reduced|more|less|to maximum|to all|grants|bonded:|while|when|per second|regenerate|recover)\b/i.test(clean)) {
      return false;
    }
    if (AugData?.AUGMENTS_BY_NAME?.[augmentSlug(clean)]) return true;
    return SOCKETABLE_TYPE_RX.test(clean);
  }

  function detectAugmentType(name) {
    const rec = AugData?.AUGMENTS_BY_NAME?.[augmentSlug(name)];
    if (rec?.kind) return rec.kind;
    const s = String(name || '').toLowerCase();
    if (/soul core|thesis/.test(s)) return 'soul_core';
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

  function resolveAugmentSlotTags(item) {
    const cls = String(item?.itemClass || '').toLowerCase();
    const base = String(item?.baseType || '').toLowerCase();
    const slot = String(item?.slot || '').toLowerCase();
    const tags = ['all equipment'];
    if (/wand|staff|staves/.test(cls) && !/quarterstaff/.test(cls + ' ' + base)) {
      tags.push('wand or staff', 'wands', 'staves', 'caster');
    } else if (/sceptre/.test(cls + ' ' + base)) {
      tags.push('sceptres', 'caster');
    } else if (/shield|buckler|targe/.test(cls + ' ' + base)) {
      if (/buckler|parry/.test(cls + ' ' + base)) tags.push('parrying shields', 'bucklers', 'shield');
      else tags.push('other shields', 'shields', 'shield');
    } else if (/focus|foci/.test(cls + ' ' + base)) {
      tags.push('foci', 'focus');
    } else if (/quiver/.test(cls + ' ' + base)) {
      tags.push('quivers');
    } else if (/sword|axe|mace|bow|crossbow|dagger|claw|quarterstaff|spear|flail|talon/.test(cls + ' ' + base) || /weapon/.test(slot)) {
      tags.push('martial weapon', 'weapons');
      if (/bow/.test(cls + ' ' + base) && !/crossbow/.test(cls)) tags.push('bows');
      if (/crossbow/.test(cls + ' ' + base)) tags.push('crossbows');
      if (/spear/.test(cls + ' ' + base)) tags.push('spears');
      if (/quarterstaff/.test(cls + ' ' + base)) tags.push('quarterstaves');
      if (/one hand|dagger|claw|talon/.test(cls + ' ' + base)) tags.push('one handed');
      if (/two hand|great|warstaff|quarterstaff|bow|crossbow/.test(cls + ' ' + base)) tags.push('two handed');
    }
    if (/body armour|cuirass|plate|robe|jacket|coat|vest|mail|jerkin/.test(cls + ' ' + base) || /body/.test(slot)) {
      tags.push('body armours', 'armour');
    } else if (/helmet|helm|crown|hood|circlet|mask|cap|visage/.test(cls + ' ' + base) || /helm/.test(slot)) {
      tags.push('helmets', 'armour');
    } else if (/glove|gauntlet|mitts|wrap|bracer/.test(cls + ' ' + base) || /glove/.test(slot)) {
      tags.push('gloves', 'armour');
    } else if (/boot|greave|shoe|sabaton|slipper/.test(cls + ' ' + base) || /boot/.test(slot)) {
      tags.push('boots', 'armour');
    }
    return tags;
  }

  function resolveAugmentDetails(name, item = null) {
    const cleanName = String(name || '').trim();
    if (!cleanName) return null;
    const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const rec = AugData?.AUGMENTS_BY_NAME?.[slug] || null;
    if (!rec) return null;
    const mods = Array.isArray(rec.mods) ? rec.mods : [];
    const enchants = Array.isArray(rec.enchants) ? rec.enchants : [];
    let slotEffects = [];
    if (item && mods.length) {
      const tags = resolveAugmentSlotTags(item);
      slotEffects = mods.filter(line => {
        const colon = line.indexOf(':');
        if (colon < 0) return true;
        const prefix = line.slice(0, colon).trim().toLowerCase();
        return tags.some(t => prefix === t || prefix.includes(t) || t.includes(prefix));
      });
    }
    if (!slotEffects.length && mods.length) slotEffects = [mods[0]];
    const primaryLine = slotEffects[0] || mods[0] || enchants[0] || '';
    const primaryEffect = primaryLine.includes(':') ? primaryLine.slice(primaryLine.indexOf(':') + 1).trim() : primaryLine;
    return {
      name: rec.name,
      kind: rec.kind,
      icon: rec.icon || '',
      enchants,
      allEffects: mods,
      slotEffects,
      primaryEffect
    };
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
        const augDet = resolveAugmentDetails(aug.name, item);
        const existingEffects = Array.isArray(aug.effects) ? aug.effects : [];
        const resolvedEffects = existingEffects.length ? existingEffects : (augDet?.slotEffects || []);
        sockets.push({
          index: i + 1,
          state: 'occupied',
          name: aug.name,
          augmentType: aug.augmentType || augDet?.kind || detectAugmentType(aug.name),
          typeLabel: aug.typeLabel || formatAugmentTypeLabel(aug.augmentType || augDet?.kind || detectAugmentType(aug.name)),
          effects: resolvedEffects,
          allEffects: augDet?.allEffects || resolvedEffects,
          primaryEffect: existingEffects[0] || augDet?.primaryEffect || '',
          enchants: augDet?.enchants || [],
          icon: augDet?.icon || '',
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
          allEffects: [],
          primaryEffect: '',
          enchants: [],
          icon: '',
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
    resolveAugmentDetails,
    buildSocketSummary,
    classifyUtilityKind,
    buildModifierDisplayGroups
  };
});
