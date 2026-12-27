(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PoeGearEditor = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TWO_HAND_BASE_RX = /\b(?:greatsword|greathammer|greatmace|greatstaff|quarterstaff|warstaff|staff|crossbow|longbow|shortbow|bow|two[\s-]hand)\b/i;
  const OFFHAND_ARMOUR_RX = /\b(?:shield|buckler|targe|focus|foci|quiver|defender|fortress)\b/i;
  const HELM_RX = /\b(?:helm|hood|cap|crown|tiara|circlet|mask|visor|coif|barbute|bascinet|greathelm|veil|brow|horn|skullcap|visage)\b/i;
  const BODY_RX = /\b(?:vest|coat|jacket|garb|robe|raiment|mantle|cuirass|plate|armour|mail|brigandine|doublet|regalia|tunic|leather|fur|jerkin|lamellar|harness|shroud|garment|markings)\b/i;
  const GLOVES_RX = /\b(?:glove|gauntlet|mitt|wrap|bracer|grip|cuff|manchette|bands)\b/i;
  const BOOTS_RX = /\b(?:boot|greave|shoe|slipper|sandal|leg|sabaton|stride|sole|step|cuisses)\b/i;

  function classifySlotFromCategoryAndBase(catId, baseType) {
    const b = String(baseType || '').trim();
    if (!b) return 'Gear';
    if (catId === 'weapon') return 'Weapon 1';
    if (catId === 'jewel') return 'Jewel';
    if (catId === 'flask') return /\bcharm\b/i.test(b) ? 'Charm' : 'Flask';
    if (catId === 'accessory') {
      if (/\bring\b/i.test(b)) return 'Ring';
      if (/\bamulet|talisman\b/i.test(b)) return 'Amulet';
      if (/\bbelt|sash\b/i.test(b)) return 'Belt';
      return 'Accessory';
    }
    if (catId === 'armour') {
      if (OFFHAND_ARMOUR_RX.test(b)) return 'Weapon 2';
      if (HELM_RX.test(b)) return 'Helmet';
      if (GLOVES_RX.test(b)) return 'Gloves';
      if (BOOTS_RX.test(b)) return 'Boots';
      if (BODY_RX.test(b)) return 'Body Armour';
    }
    return 'Gear';
  }

  function flattenTradeCatalogue(categories) {
    const out = [];
    const seen = new Set();
    const keepIds = new Set(['weapon', 'armour', 'accessory', 'flask', 'jewel']);
    for (const cat of Array.isArray(categories) ? categories : []) {
      if (!keepIds.has(cat?.id)) continue;
      for (const e of cat.entries || []) {
        const baseType = String(e?.type || '').trim();
        if (!baseType) continue;
        const isUnique = Boolean(e?.flags?.unique && e?.name);
        const name = isUnique ? String(e.name).trim() : '';
        if (/^INCOMPLETE$/i.test(name) || /^INCOMPLETE$/i.test(baseType)) continue;
        const key = `${isUnique ? 'u' : 'b'}:${(name || baseType).toLowerCase()}:${baseType.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const slotHint = classifySlotFromCategoryAndBase(cat.id, baseType);
        const isRuneforged = /^(?:Runeforged|Runemastered)\s+/i.test(baseType);
        out.push({
          category: cat.id,
          name,
          baseType,
          rarity: isUnique ? 'unique' : 'rare',
          slotHint,
          isTwoHanded: cat.id === 'weapon' && TWO_HAND_BASE_RX.test(baseType),
          isRuneforged,
          displayLabel: isUnique ? `${name} (${baseType})` : baseType
        });
      }
    }
    return out;
  }

  function entryMatchesSlot(entry, slotKey) {
    const sk = String(slotKey || '').trim();
    if (!sk || sk === 'Gear') return true;
    if (sk.startsWith('utility:')) return entry.slotHint === 'Flask' || entry.slotHint === 'Charm';
    if (sk.startsWith('jewel:') || sk === 'Jewel') return entry.slotHint === 'Jewel';
    if (/^Flask/i.test(sk)) return entry.slotHint === 'Flask';
    if (/^Charm/i.test(sk)) return entry.slotHint === 'Charm';
    if (sk === 'Weapon 1') return entry.category === 'weapon';
    if (sk === 'Weapon 2') return entry.slotHint === 'Weapon 2' || (entry.category === 'weapon' && !entry.isTwoHanded);
    if (sk === 'Ring 1' || sk === 'Ring 2' || sk === 'Ring') return entry.slotHint === 'Ring';
    return entry.slotHint === sk;
  }

  function filterCatalogueForSlot(flatEntries, slotKey, { query = '', rarity = 'all', limit = 60 } = {}) {
    const q = String(query || '').trim().toLowerCase();
    const list = (flatEntries || []).filter(e => {
      if (!entryMatchesSlot(e, slotKey)) return false;
      if (rarity === 'unique' && e.rarity !== 'unique') return false;
      if (rarity === 'base' && e.rarity === 'unique') return false;
      if (!q && e.isRuneforged) return false;
      if (q && !e.displayLabel.toLowerCase().includes(q) && !e.baseType.toLowerCase().includes(q)) return false;
      return true;
    });
    list.sort((a, b) => {
      if (a.isRuneforged !== b.isRuneforged) return a.isRuneforged ? 1 : -1;
      if (q) {
        const aExact = a.baseType.toLowerCase().startsWith(q) || a.name.toLowerCase().startsWith(q);
        const bExact = b.baseType.toLowerCase().startsWith(q) || b.name.toLowerCase().startsWith(q);
        if (aExact !== bExact) return aExact ? -1 : 1;
      }
      if (a.rarity !== b.rarity) return a.rarity === 'unique' ? -1 : 1;
      return (a.name || a.baseType).localeCompare(b.name || b.baseType);
    });
    return list.slice(0, limit);
  }

  function inferItemClassForSlot(slotKey, baseType = '') {
    const b = String(baseType || '').toLowerCase();
    if (/quiver/.test(b)) return 'Quivers';
    if (/focus|foci/.test(b)) return 'Foci';
    if (/buckler/.test(b)) return 'Bucklers';
    if (/shield|targe|defender|fortress/.test(b)) return 'Shields';
    if (/greatsword/.test(b)) return 'Two Hand Swords';
    if (/sword/.test(b)) return 'One Hand Swords';
    if (/greatmace|greathammer/.test(b)) return 'Two Hand Maces';
    if (/mace|hammer/.test(b)) return 'One Hand Maces';
    if (/quarterstaff|warstaff/.test(b)) return 'Quarterstaves';
    if (/staff/.test(b)) return 'Staves';
    if (/crossbow/.test(b)) return 'Crossbows';
    if (/bow/.test(b)) return 'Bows';
    if (/wand/.test(b)) return 'Wands';
    if (/sceptre/.test(b)) return 'Sceptres';
    if (/spear/.test(b)) return 'Spears';
    if (/dagger/.test(b)) return 'Daggers';
    if (/axe/.test(b)) return /great|two/i.test(b) ? 'Two Hand Axes' : 'One Hand Axes';
    if (/flail/.test(b)) return 'Flails';
    if (/charm/.test(b) || /^Charm/i.test(slotKey)) return 'Charms';
    if (/flask/.test(b) || /^Flask/i.test(slotKey)) return 'Flasks';
    if (/jewel|diamond|sapphire|emerald|ruby/.test(b) || /^jewel/i.test(slotKey)) return 'Jewels';
    const map = {
      'Weapon 1': 'Weapons',
      'Weapon 2': 'Shields',
      Helmet: 'Helmets',
      'Body Armour': 'Body Armours',
      Gloves: 'Gloves',
      Boots: 'Boots',
      'Ring 1': 'Rings',
      'Ring 2': 'Rings',
      Amulet: 'Amulets',
      Belt: 'Belts'
    };
    return map[slotKey] || '';
  }

  function scaleNumberToken(numStr, factor) {
    const val = Number(numStr);
    if (!Number.isFinite(val) || val === 0) return numStr;
    const isFloat = String(numStr).includes('.');
    const scaled = val * factor;
    if (isFloat) {
      const decimals = Math.min(2, (String(numStr).split('.')[1] || '').length);
      return scaled.toFixed(decimals);
    }
    const rounded = factor >= 1
      ? Math.max(val + 1, Math.round(scaled))
      : Math.max(1, Math.round(scaled));
    return String(val < 0 ? -Math.abs(Math.round(scaled)) : rounded);
  }

  function scaleStatLine(line, percentDelta) {
    const txt = String(line || '').trim();
    if (!txt) return txt;
    // Do not scale skill grant levels or flat socket counts
    if (/^Grants Skill:/i.test(txt)) return txt;
    const factor = 1 + (Number(percentDelta) || 0) / 100;
    if (!Number.isFinite(factor) || factor <= 0.05) return txt;
    return txt.replace(/([+-]?)(\d+(?:\.\d+)?)(%?)/g, (full, sign, num, pct, offset) => {
      // Skip tier/level references like "Level 20 Skill" or "+2 to Level of..." unless small skill mod
      const before = txt.slice(Math.max(0, offset - 12), offset);
      if (/\bLevel\s*$/i.test(before)) return full;
      const nextNum = scaleNumberToken(num, factor);
      return `${sign}${nextNum}${pct}`;
    });
  }

  function scaleModifierList(lines, percentDelta) {
    return (Array.isArray(lines) ? lines : [])
      .map(l => scaleStatLine(l, percentDelta))
      .filter(Boolean);
  }

  function buildSlotItemFromEditor(prevItem, edits, slotKey) {
    const baseType = String(edits?.baseType || prevItem?.baseType || '').trim();
    const rarity = String(edits?.rarity || prevItem?.rarity || 'rare').toLowerCase();
    const rawName = String(edits?.name || '').trim();
    const keepStats = edits?.keepStats !== false;
    const implicits = Array.isArray(edits?.implicits)
      ? edits.implicits.map(s => String(s || '').trim()).filter(Boolean)
      : (keepStats ? [...(prevItem?.implicits || [])] : []);
    const explicits = Array.isArray(edits?.explicits)
      ? edits.explicits.map(s => String(s || '').trim()).filter(Boolean)
      : (keepStats ? [...(prevItem?.explicits || prevItem?.mods || [])] : []);
    const augments = Array.isArray(edits?.augments)
      ? edits.augments.map(s => String(s || '').trim()).filter(Boolean)
      : (keepStats ? [...(prevItem?.runeNames || prevItem?.augments || [])] : []);
    const itemClass = edits?.itemClass || inferItemClassForSlot(slotKey, baseType) || prevItem?.itemClass || '';
    const isTwoHanded = edits?.isTwoHanded !== undefined
      ? Boolean(edits.isTwoHanded)
      : TWO_HAND_BASE_RX.test(`${baseType} ${itemClass}`);
    const quality = Number.isFinite(Number(edits?.quality)) ? Math.max(0, Math.min(30, Number(edits.quality))) : (prevItem?.quality || 0);
    const itemLevel = Number.isFinite(Number(edits?.itemLevel)) ? Math.max(0, Math.min(100, Number(edits.itemLevel))) : (prevItem?.itemLevel || 0);
    const corrupted = edits?.corrupted !== undefined ? Boolean(edits.corrupted) : Boolean(prevItem?.flags?.corrupted);

    const prevModMeta = keepStats && Array.isArray(prevItem?.modifierMeta) ? prevItem.modifierMeta : [];
    const customMeta = [
      ...implicits.map((line, i) => prevModMeta.find(m => m.line === line) || { line, source: 'implicit', index: i }),
      ...explicits.map((line, i) => prevModMeta.find(m => m.line === line) || { line, source: 'explicit', index: i })
    ];

    const slotName = prevItem?.slot || (slotKey?.includes(':') ? '' : slotKey) || 'Gear';
    return {
      ...(keepStats && prevItem ? prevItem : {}),
      slot: slotName,
      set: prevItem?.set || 1,
      rarity,
      name: rarity === 'unique' ? (rawName || baseType) : (rarity === 'rare' ? rawName : ''),
      baseType,
      itemClass,
      isTwoHanded,
      itemLevel,
      quality,
      implicits,
      explicits,
      mods: [...implicits, ...explicits],
      augments,
      runeNames: augments,
      modifierMeta: customMeta,
      flags: {
        ...(prevItem?.flags || {}),
        corrupted,
        mirrored: Boolean(prevItem?.flags?.mirrored)
      },
      isBaseOnly: implicits.length === 0 && explicits.length === 0 && rarity !== 'unique'
    };
  }

  function applySlotItemToModel({
    sets = [],
    gearItems = [],
    jewels = [],
    activeEquipmentSetId = '1',
    activeWeaponSetId = 1,
    slotKey,
    nextItem
  }) {
    const nextSets = Array.isArray(sets) && sets.length
      ? sets.map(s => ({
          ...s,
          primary: { ...(s.primary || {}) },
          utility: [...(s.utility || [])],
          jewels: [...(s.jewels || [])],
          weaponSets: Array.isArray(s.weaponSets)
            ? s.weaponSets.map(ws => ({ ...ws, slots: { ...(ws.slots || {}) } }))
            : [],
          unresolved: [...(s.unresolved || [])]
        }))
      : [{ id: '1', title: 'Active Equipment', activeWeaponSet: 1, primary: {}, weaponSets: [], utility: [], jewels: [...jewels], unresolved: [] }];

    const targetSet = nextSets.find(s => String(s.id) === String(activeEquipmentSetId)) || nextSets[0];

    if (String(slotKey || '').startsWith('utility:')) {
      const idx = Number(slotKey.split(':')[1]);
      if (nextItem) {
        if (idx >= 0 && idx < targetSet.utility.length) targetSet.utility[idx] = nextItem;
        else targetSet.utility.push(nextItem);
      } else if (idx >= 0 && idx < targetSet.utility.length) {
        targetSet.utility.splice(idx, 1);
      }
    } else if (String(slotKey || '').startsWith('jewel:')) {
      const idx = Number(slotKey.split(':')[1]);
      const list = targetSet.jewels.length ? targetSet.jewels : [...jewels];
      if (nextItem) {
        if (idx >= 0 && idx < list.length) list[idx] = nextItem;
        else list.push(nextItem);
      } else if (idx >= 0 && idx < list.length) {
        list.splice(idx, 1);
      }
      targetSet.jewels = list;
      jewels = list;
    } else if (slotKey) {
      const hasExtraWs = targetSet.weaponSets.some(ws => ws.id > 1 && (ws.slots?.['Weapon 1'] || ws.slots?.['Weapon 2']));
      if ((slotKey === 'Weapon 1' || slotKey === 'Weapon 2') && hasExtraWs) {
        let ws = targetSet.weaponSets.find(w => w.id === activeWeaponSetId);
        if (!ws) {
          ws = { id: activeWeaponSetId, label: `Weapon Set ${activeWeaponSetId}`, slots: {} };
          targetSet.weaponSets.push(ws);
        }
        if (nextItem) {
          ws.slots[slotKey] = nextItem;
          if (slotKey === 'Weapon 1' && nextItem.isTwoHanded && ws.slots['Weapon 2']) {
            // Do not delete special offhand unless explicitly cleared, but mirror active primary for WS1
          }
        } else {
          delete ws.slots[slotKey];
        }
        if (activeWeaponSetId === 1) {
          if (nextItem) targetSet.primary[slotKey] = nextItem;
          else delete targetSet.primary[slotKey];
        }
      } else {
        if (nextItem) targetSet.primary[slotKey] = nextItem;
        else delete targetSet.primary[slotKey];
        const ws1 = targetSet.weaponSets.find(w => w.id === 1);
        if (ws1 && (slotKey === 'Weapon 1' || slotKey === 'Weapon 2')) {
          if (nextItem) ws1.slots[slotKey] = nextItem;
          else delete ws1.slots[slotKey];
        }
      }
      if (nextItem) {
        targetSet.unresolved = targetSet.unresolved.filter(u => u?.slot !== slotKey);
      }
    }

    // Rebuild flat gearItems cleanly from active set + other sets
    const flatItems = [];
    for (const s of nextSets) {
      for (const it of Object.values(s.primary || {})) {
        if (it) flatItems.push(it);
      }
      for (const it of (s.utility || [])) {
        if (it) flatItems.push(it);
      }
    }

    return {
      equipmentSets: nextSets,
      gearItems: flatItems.length ? flatItems : gearItems,
      jewels: targetSet.jewels.length ? targetSet.jewels : jewels
    };
  }

  function recordPriceHistoryEntry(history, entry, maxEntries = 80) {
    const clean = Array.isArray(history) ? [...history] : [];
    const raw = String(entry?.raw || '').trim();
    const title = String(entry?.title || entry?.name || entry?.baseType || '').trim();
    if (!raw && !title) return clean;
    const key = raw ? raw.replace(/\r?\n/g, '\n') : `${title}::${entry?.league || ''}`;
    const existingIdx = clean.findIndex(x => (x.raw ? x.raw.replace(/\r?\n/g, '\n') : `${x.title}::${x.league || ''}`) === key);
    const prev = existingIdx >= 0 ? clean[existingIdx] : null;
    const nextItem = {
      id: prev?.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      raw: raw || prev?.raw || '',
      title: title || prev?.title || 'Unknown Item',
      baseType: String(entry?.baseType || prev?.baseType || ''),
      rarity: String(entry?.rarity || prev?.rarity || 'rare').toLowerCase(),
      itemClass: String(entry?.itemClass || prev?.itemClass || ''),
      icon: String(entry?.icon || prev?.icon || ''),
      league: String(entry?.league || prev?.league || 'Conquerors of Wraeclast'),
      mods: Array.isArray(entry?.mods) && entry.mods.length ? entry.mods.slice(0, 8) : (prev?.mods || []),
      priceSummary: entry?.priceSummary || prev?.priceSummary || '',
      totalListings: Number.isFinite(entry?.totalListings) ? entry.totalListings : (prev?.totalListings ?? null),
      updatedAt: Number(entry?.updatedAt) || Date.now()
    };
    if (existingIdx >= 0) clean.splice(existingIdx, 1);
    clean.unshift(nextItem);
    return clean.slice(0, maxEntries);
  }

  function filterPriceHistory(history, query) {
    const q = String(query || '').trim().toLowerCase();
    const list = Array.isArray(history) ? history : [];
    if (!q) return list;
    return list.filter(item => {
      const hay = [item.title, item.baseType, item.itemClass, item.league, item.priceSummary, ...(item.mods || [])]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }

  function flattenTradeStats(rawGroups) {
    const out = [];
    const seen = new Set();
    const allow = new Set(['explicit', 'implicit', 'rune', 'enchant']);
    for (const g of Array.isArray(rawGroups) ? rawGroups : []) {
      const gid = String(g?.id || '').toLowerCase();
      if (!allow.has(gid)) continue;
      for (const e of g.entries || []) {
        const rawText = String(e?.text || '').replace(/\s*\n\s*/g, ' ').trim();
        if (!rawText || !e?.id) continue;
        const cleanText = rawText.replace(/\s*\((?:Local|Global)\)\s*$/i, '').trim();
        const kind = gid === 'implicit' ? 'implicit' : (gid === 'rune' || gid === 'enchant') ? 'augment' : 'explicit';
        const key = `${kind}:${cleanText.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const placeholders = (cleanText.match(/#/g) || []).length;
        out.push({
          id: e.id,
          kind,
          sourceLabel: gid === 'implicit' ? 'Implicit' : gid === 'rune' ? 'Rune / Augment' : gid === 'enchant' ? 'Enchant' : 'Explicit',
          template: cleanText,
          placeholders
        });
      }
    }
    return out;
  }

  function filterTradeStats(flatStats, { query = '', kind = 'all', limit = 40 } = {}) {
    const q = String(query || '').trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const matches = (flatStats || []).filter(s => {
      if (kind !== 'all' && s.kind !== kind) return false;
      if (!tokens.length) return s.kind === 'explicit';
      const hay = `${s.template} ${s.sourceLabel}`.toLowerCase();
      return tokens.every(t => hay.includes(t));
    });
    if (tokens.length) {
      matches.sort((a, b) => {
        if ((a.placeholders > 0) !== (b.placeholders > 0)) return a.placeholders > 0 ? -1 : 1;
        const aNorm = a.template.replace(/^[+#%\s]+/, '').toLowerCase();
        const bNorm = b.template.replace(/^[+#%\s]+/, '').toLowerCase();
        const aStarts = aNorm.startsWith(tokens[0]);
        const bStarts = bNorm.startsWith(tokens[0]);
        if (aStarts !== bStarts) return aStarts ? -1 : 1;
        if (a.kind !== b.kind) return a.kind === 'explicit' ? -1 : 1;
        return a.template.length - b.template.length;
      });
    }
    return matches.slice(0, limit);
  }

  function instantiateStatTemplate(template, v1 = '', v2 = '') {
    let idx = 0;
    const vals = [String(v1 ?? '').trim(), String(v2 ?? '').trim()];
    let res = String(template || '').replace(/#/g, () => {
      const v = vals[idx] || (idx === 0 ? '25' : '50');
      idx++;
      return v;
    });
    // Prefix '+' if numeric flat/percentage bonus starts cleanly with a digit
    if (/^\d+(?:\.\d+)?%?\s+(?:to|increased|more|reduced|less)/i.test(res)) {
      res = `+${res}`;
    }
    return res.trim();
  }

  return {
    classifySlotFromCategoryAndBase,
    flattenTradeCatalogue,
    entryMatchesSlot,
    filterCatalogueForSlot,
    inferItemClassForSlot,
    scaleNumberToken,
    scaleStatLine,
    scaleModifierList,
    buildSlotItemFromEditor,
    applySlotItemToModel,
    recordPriceHistoryEntry,
    filterPriceHistory,
    flattenTradeStats,
    filterTradeStats,
    instantiateStatTemplate
  };
});
