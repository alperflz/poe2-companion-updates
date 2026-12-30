(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PoeBuildDiff = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PRIMARY_SLOTS = [
    'Weapon 1', 'Weapon 2', 'Helmet', 'Body Armour', 'Gloves', 'Boots',
    'Amulet', 'Ring 1', 'Ring 2', 'Belt'
  ];

  function normText(v) {
    return String(v || '').replace(/\s+/g, ' ').trim();
  }

  function normKey(v) {
    return normText(v).toLowerCase();
  }

  function itemDisplayLabel(item) {
    if (!item) return '';
    const name = normText(item.name);
    const base = normText(item.baseType);
    if (name && base && normKey(name) !== normKey(base)) return `${name} (${base})`;
    return name || base || 'Unknown Item';
  }

  function extractItemModLines(item) {
    if (!item) return [];
    const rawMods = []
      .concat(Array.isArray(item.implicits) ? item.implicits : [])
      .concat(Array.isArray(item.mods) ? item.mods : [])
      .concat(Array.isArray(item.explicits) ? item.explicits : []);
    const seen = new Set();
    const out = [];
    for (const m of rawMods) {
      const txt = normText(typeof m === 'string' ? m : (m?.text || m?.raw || ''));
      if (!txt) continue;
      const k = normKey(txt);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(txt);
    }
    return out;
  }

  function extractItemRuneNames(item) {
    if (!item) return [];
    const raw = []
      .concat(Array.isArray(item.runes) ? item.runes : [])
      .concat(Array.isArray(item.augments) ? item.augments : []);
    return raw
      .map(r => normText(typeof r === 'string' ? r : (r?.name || r?.label || '')))
      .filter(Boolean);
  }

  function diffStringLists(oldList, newList) {
    const oldCounts = new Map();
    const oldDisplay = new Map();
    for (const s of oldList) {
      const k = normKey(s);
      if (!k) continue;
      oldCounts.set(k, (oldCounts.get(k) || 0) + 1);
      if (!oldDisplay.has(k)) oldDisplay.set(k, s);
    }
    const newCounts = new Map();
    const newDisplay = new Map();
    for (const s of newList) {
      const k = normKey(s);
      if (!k) continue;
      newCounts.set(k, (newCounts.get(k) || 0) + 1);
      if (!newDisplay.has(k)) newDisplay.set(k, s);
    }
    const added = [];
    const removed = [];
    for (const [k, cnt] of newCounts.entries()) {
      const prev = oldCounts.get(k) || 0;
      for (let i = prev; i < cnt; i++) added.push(newDisplay.get(k));
    }
    for (const [k, cnt] of oldCounts.entries()) {
      const next = newCounts.get(k) || 0;
      for (let i = next; i < cnt; i++) removed.push(oldDisplay.get(k));
    }
    return { added, removed };
  }

  function itemStructuralIdentity(item) {
    if (!item) return '';
    const rarity = normKey(item.rarity || 'rare');
    const name = normKey(item.name);
    const base = normKey(item.baseType);
    return `${rarity}|${name}|${base}`;
  }

  function normalizeSlotBucket(planner = {}) {
    const eqSets = Array.isArray(planner.equipmentSets) ? planner.equipmentSets : [];
    const activeId = String(planner.activeEquipmentSetId || eqSets[0]?.id || '1');
    const activeSet = eqSets.find(s => String(s.id) === activeId) || eqSets[0] || null;
    if (activeSet) {
      return {
        setTitle: activeSet.title || 'Active Set',
        primary: activeSet.primary || {},
        utility: Array.isArray(activeSet.utility) ? activeSet.utility : [],
        jewels: Array.isArray(activeSet.jewels) ? activeSet.jewels : (Array.isArray(planner.jewels) ? planner.jewels : [])
      };
    }
    const primary = {};
    const utility = [];
    const jewels = Array.isArray(planner.jewels) ? [...planner.jewels] : [];
    const items = Array.isArray(planner.gearItems) ? planner.gearItems : [];
    for (const it of items) {
      const slot = normText(it?.slot || '');
      if (!slot) continue;
      if (/flask|charm/i.test(slot)) {
        utility.push(it);
      } else if (/jewel/i.test(slot)) {
        jewels.push(it);
      } else if (/^ring$/i.test(slot)) {
        if (!primary['Ring 1']) primary['Ring 1'] = it;
        else primary['Ring 2'] = it;
      } else if (PRIMARY_SLOTS.includes(slot)) {
        primary[slot] = it;
      } else {
        primary[slot] = it;
      }
    }
    return { setTitle: '', primary, utility, jewels };
  }

  function compareSingleItemSlot(slotLabel, oldItem, newItem, setTitle = '') {
    if (!oldItem && !newItem) return null;
    if (!oldItem && newItem) {
      return {
        slot: slotLabel,
        setTitle,
        changeType: 'added',
        oldItemLabel: '',
        newItemLabel: itemDisplayLabel(newItem),
        oldRarity: '',
        newRarity: normKey(newItem.rarity || 'rare'),
        addedMods: extractItemModLines(newItem),
        removedMods: [],
        addedRunes: extractItemRuneNames(newItem),
        removedRunes: []
      };
    }
    if (oldItem && !newItem) {
      return {
        slot: slotLabel,
        setTitle,
        changeType: 'removed',
        oldItemLabel: itemDisplayLabel(oldItem),
        newItemLabel: '',
        oldRarity: normKey(oldItem.rarity || 'rare'),
        newRarity: '',
        addedMods: [],
        removedMods: extractItemModLines(oldItem),
        addedRunes: [],
        removedRunes: extractItemRuneNames(oldItem)
      };
    }
    const oldId = itemStructuralIdentity(oldItem);
    const newId = itemStructuralIdentity(newItem);
    const oldMods = extractItemModLines(oldItem);
    const newMods = extractItemModLines(newItem);
    const modDiff = diffStringLists(oldMods, newMods);
    const oldRunes = extractItemRuneNames(oldItem);
    const newRunes = extractItemRuneNames(newItem);
    const runeDiff = diffStringLists(oldRunes, newRunes);
    const oldSockets = Number(oldItem.sockets || 0);
    const newSockets = Number(newItem.sockets || 0);

    if (oldId !== newId) {
      return {
        slot: slotLabel,
        setTitle,
        changeType: 'replaced',
        oldItemLabel: itemDisplayLabel(oldItem),
        newItemLabel: itemDisplayLabel(newItem),
        oldRarity: normKey(oldItem.rarity || 'rare'),
        newRarity: normKey(newItem.rarity || 'rare'),
        addedMods: modDiff.added,
        removedMods: modDiff.removed,
        addedRunes: runeDiff.added,
        removedRunes: runeDiff.removed
      };
    }
    if (
      modDiff.added.length ||
      modDiff.removed.length ||
      runeDiff.added.length ||
      runeDiff.removed.length ||
      oldSockets !== newSockets
    ) {
      return {
        slot: slotLabel,
        setTitle,
        changeType: 'modified',
        oldItemLabel: itemDisplayLabel(oldItem),
        newItemLabel: itemDisplayLabel(newItem),
        oldRarity: normKey(oldItem.rarity || 'rare'),
        newRarity: normKey(newItem.rarity || 'rare'),
        oldSockets,
        newSockets,
        addedMods: modDiff.added,
        removedMods: modDiff.removed,
        addedRunes: runeDiff.added,
        removedRunes: runeDiff.removed
      };
    }
    return null;
  }

  function parseSkillGroups(skillsText) {
    const lines = String(skillsText || '')
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);
    return lines.map((rawLine, idx) => {
      let role = 'ACTIVE';
      let clean = rawLine;
      if (/^\[(?:Ana|Main)\]\s*/i.test(clean)) {
        role = 'MAIN';
        clean = clean.replace(/^\[(?:Ana|Main)\]\s*/i, '');
      } else if (/^\[Spirit\]\s*/i.test(clean)) {
        role = 'SPIRIT';
        clean = clean.replace(/^\[Spirit\]\s*/i, '');
      }
      const parts = clean.split(/\s*\+\s*/).map(p => p.trim()).filter(Boolean);
      const first = parts[0] || '';
      const lvMatch = first.match(/\[Lv\.?\s*(\d+)\]/i);
      const activeName = normText(first.replace(/\s*\[Lv\.?\s*\d+\]/gi, ''));
      const supports = parts.slice(1).map(s => normText(s.replace(/\s*\[Lv\.?\s*\d+\]/gi, '')));
      return {
        idx,
        key: normKey(activeName || clean),
        activeName: activeName || clean,
        role,
        level: lvMatch ? Number(lvMatch[1]) : null,
        supports,
        raw: rawLine
      };
    });
  }

  function diffSkillText(oldSkillsText, newSkillsText) {
    const oldGroups = parseSkillGroups(oldSkillsText);
    const newGroups = parseSkillGroups(newSkillsText);
    const changes = [];

    const matchedOldIdx = new Set();
    const matchedNewIdx = new Set();

    // First pass: exact key match in order
    for (let ni = 0; ni < newGroups.length; ni++) {
      const ng = newGroups[ni];
      const oi = oldGroups.findIndex((og, idx) => !matchedOldIdx.has(idx) && og.key && og.key === ng.key);
      if (oi >= 0) {
        matchedOldIdx.add(oi);
        matchedNewIdx.add(ni);
        const og = oldGroups[oi];
        const supDiff = diffStringLists(og.supports, ng.supports);
        const roleChanged = og.role !== ng.role;
        const levelChanged = og.level !== ng.level && (og.level !== null || ng.level !== null);
        if (supDiff.added.length || supDiff.removed.length || roleChanged || levelChanged) {
          changes.push({
            groupName: ng.activeName,
            changeType: 'modified',
            oldRole: og.role,
            newRole: ng.role,
            oldLevel: og.level,
            newLevel: ng.level,
            addedSupports: supDiff.added,
            removedSupports: supDiff.removed,
            rawOld: og.raw,
            rawNew: ng.raw
          });
        }
      }
    }

    for (let ni = 0; ni < newGroups.length; ni++) {
      if (matchedNewIdx.has(ni)) continue;
      const ng = newGroups[ni];
      changes.push({
        groupName: ng.activeName,
        changeType: 'added',
        oldRole: '',
        newRole: ng.role,
        oldLevel: null,
        newLevel: ng.level,
        addedSupports: ng.supports,
        removedSupports: [],
        rawOld: '',
        rawNew: ng.raw
      });
    }

    for (let oi = 0; oi < oldGroups.length; oi++) {
      if (matchedOldIdx.has(oi)) continue;
      const og = oldGroups[oi];
      changes.push({
        groupName: og.activeName,
        changeType: 'removed',
        oldRole: og.role,
        newRole: '',
        oldLevel: og.level,
        newLevel: null,
        addedSupports: [],
        removedSupports: og.supports,
        rawOld: og.raw,
        rawNew: ''
      });
    }

    return changes;
  }

  function compareBucketGear(oldBucket, newBucket) {
    const changes = [];
    const slotKeys = [...new Set([...PRIMARY_SLOTS, ...Object.keys(oldBucket.primary || {}), ...Object.keys(newBucket.primary || {})])];
    for (const slot of slotKeys) {
      const c = compareSingleItemSlot(slot, oldBucket.primary?.[slot] || null, newBucket.primary?.[slot] || null, newBucket.setTitle || oldBucket.setTitle);
      if (c) changes.push(c);
    }

    const oldUtil = oldBucket.utility || [];
    const newUtil = newBucket.utility || [];
    const maxUtil = Math.max(oldUtil.length, newUtil.length);
    for (let i = 0; i < maxUtil; i++) {
      const o = oldUtil[i] || null;
      const n = newUtil[i] || null;
      const label = normText(n?.slot || o?.slot) || `Flask / Charm #${i + 1}`;
      const c = compareSingleItemSlot(label, o, n, newBucket.setTitle || oldBucket.setTitle);
      if (c) changes.push(c);
    }

    const oldJewels = oldBucket.jewels || [];
    const newJewels = newBucket.jewels || [];
    const maxJewels = Math.max(oldJewels.length, newJewels.length);
    for (let i = 0; i < maxJewels; i++) {
      const o = oldJewels[i] || null;
      const n = newJewels[i] || null;
      const c = compareSingleItemSlot(`Jewel #${i + 1}`, o, n, newBucket.setTitle || oldBucket.setTitle);
      if (c) changes.push(c);
    }

    return changes;
  }

  function diffPassiveSpecs(oldPlanner = {}, newPlanner = {}, resolveNodeLabel) {
    const oldSpecs = Array.isArray(oldPlanner.passiveSpecs) ? oldPlanner.passiveSpecs : [];
    const newSpecs = Array.isArray(newPlanner.passiveSpecs) ? newPlanner.passiveSpecs : [];
    const changes = [];

    if (!oldSpecs.length && !newSpecs.length) {
      const oldTxt = normText(oldPlanner.passives);
      const newTxt = normText(newPlanner.passives);
      if (oldTxt !== newTxt) {
        changes.push({
          specTitle: 'Passive Tree',
          changeType: 'modified',
          oldCount: 0,
          newCount: 0,
          addedNodeCount: 0,
          removedNodeCount: 0,
          addedNotableNames: [],
          removedNotableNames: [],
          textChanged: true,
          oldText: oldTxt,
          newText: newTxt
        });
      }
      return changes;
    }

    const matchedOld = new Set();
    const labelOf = id => {
      if (typeof resolveNodeLabel === 'function') {
        try {
          const info = resolveNodeLabel(String(id));
          if (info && info.name && (info.isKeystone || info.isNotable || info.isJewelSocket || info.ascendancyName)) {
            return info.name;
          }
        } catch {}
      }
      return '';
    };

    for (let ni = 0; ni < newSpecs.length; ni++) {
      const ns = newSpecs[ni];
      const oi = oldSpecs.findIndex((os, idx) =>
        !matchedOld.has(idx) &&
        ((ns.id && os.id && String(ns.id) === String(os.id)) ||
          (ns.title && os.title && normKey(ns.title) === normKey(os.title)) ||
          (newSpecs.length === 1 && oldSpecs.length === 1))
      );
      if (oi < 0) {
        const alloc = Object.keys(ns.allocated || {});
        changes.push({
          specTitle: ns.title || `Tree ${ni + 1}`,
          changeType: 'added_spec',
          oldCount: 0,
          newCount: alloc.length,
          addedNodeCount: alloc.length,
          removedNodeCount: 0,
          addedNotableNames: alloc.map(labelOf).filter(Boolean),
          removedNotableNames: [],
          textChanged: false
        });
        continue;
      }
      matchedOld.add(oi);
      const os = oldSpecs[oi];
      const oldIds = new Set(Object.keys(os.allocated || {}));
      const newIds = new Set(Object.keys(ns.allocated || {}));
      const addedIds = [...newIds].filter(id => !oldIds.has(id));
      const removedIds = [...oldIds].filter(id => !newIds.has(id));
      if (addedIds.length || removedIds.length) {
        changes.push({
          specTitle: ns.title || os.title || `Tree ${ni + 1}`,
          changeType: 'modified',
          oldCount: oldIds.size,
          newCount: newIds.size,
          addedNodeCount: addedIds.length,
          removedNodeCount: removedIds.length,
          addedNotableNames: addedIds.map(labelOf).filter(Boolean),
          removedNotableNames: removedIds.map(labelOf).filter(Boolean),
          textChanged: false
        });
      }
    }

    for (let oi = 0; oi < oldSpecs.length; oi++) {
      if (matchedOld.has(oi)) continue;
      const os = oldSpecs[oi];
      const alloc = Object.keys(os.allocated || {});
      changes.push({
        specTitle: os.title || `Tree ${oi + 1}`,
        changeType: 'removed_spec',
        oldCount: alloc.length,
        newCount: 0,
        addedNodeCount: 0,
        removedNodeCount: alloc.length,
        addedNotableNames: [],
        removedNotableNames: alloc.map(labelOf).filter(Boolean),
        textChanged: false
      });
    }

    return changes;
  }

  function simpleHash(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  function computeBuildFingerprint(entry = {}) {
    const profile = entry.profile || {};
    const planner = entry.planner || {};
    const payload = {
      className: normKey(profile.className),
      ascendancy: normKey(profile.ascendancy),
      skill: normKey(profile.skill),
      level: normText(profile.level),
      league: normKey(profile.league),
      skills: normText(planner.skills),
      gear: normText(planner.gear),
      passives: normText(planner.passives),
      ascOrder: normText(planner.ascendancy),
      eqSets: (planner.equipmentSets || []).map(s => ({
        id: String(s.id || ''),
        title: normText(s.title),
        skills: normText(s.skills),
        primary: Object.fromEntries(
          Object.entries(s.primary || {}).sort(([a], [b]) => a.localeCompare(b)).map(([slot, it]) => [
            slot,
            it ? [itemStructuralIdentity(it), extractItemModLines(it), extractItemRuneNames(it), Number(it.sockets || 0)] : null
          ])
        ),
        utility: (s.utility || []).map(it => [itemStructuralIdentity(it), extractItemModLines(it)]),
        jewels: (s.jewels || []).map(it => [itemStructuralIdentity(it), extractItemModLines(it)])
      })),
      flatGear: (planner.gearItems || []).map(it => [normKey(it.slot), itemStructuralIdentity(it), extractItemModLines(it), extractItemRuneNames(it)]),
      jewels: (planner.jewels || []).map(it => [itemStructuralIdentity(it), extractItemModLines(it)]),
      pSpecs: (planner.passiveSpecs || []).map(s => ({
        id: String(s.id || ''),
        title: normText(s.title),
        allocated: Object.keys(s.allocated || {}).sort()
      }))
    };
    return simpleHash(JSON.stringify(payload));
  }

  function diffBuilds(oldEntry = {}, newEntry = {}, options = {}) {
    const oldP = oldEntry.profile || {};
    const newP = newEntry.profile || {};
    const oldPl = oldEntry.planner || {};
    const newPl = newEntry.planner || {};

    // 1. Metadata
    const metaChanges = [];
    const metaFields = [
      { field: 'className', label: 'Class' },
      { field: 'ascendancy', label: 'Ascendancy' },
      { field: 'skill', label: 'Main Skill' },
      { field: 'level', label: 'Level' },
      { field: 'league', label: 'League' }
    ];
    for (const mf of metaFields) {
      const from = normText(oldP[mf.field]);
      const to = normText(newP[mf.field]);
      if (to && normKey(from) !== normKey(to)) {
        metaChanges.push({ field: mf.field, label: mf.label, from: from || '—', to });
      }
    }

    // 2. Equipment Sets
    const oldSets = Array.isArray(oldPl.equipmentSets) ? oldPl.equipmentSets : [];
    const newSets = Array.isArray(newPl.equipmentSets) ? newPl.equipmentSets : [];
    const oldSetKeys = new Map(oldSets.map((s, i) => [normKey(s.title || s.id || i), s]));
    const newSetKeys = new Map(newSets.map((s, i) => [normKey(s.title || s.id || i), s]));
    const addedSets = [];
    const removedSets = [];
    for (const [k, s] of newSetKeys.entries()) {
      if (!oldSetKeys.has(k) && oldSets.length > 0) addedSets.push(s.title || s.id || 'Set');
    }
    for (const [k, s] of oldSetKeys.entries()) {
      if (!newSetKeys.has(k) && newSets.length > 0) removedSets.push(s.title || s.id || 'Set');
    }

    // 3. Gear comparison (match active set or best matching set by title/id)
    const oldActiveId = String(oldPl.activeEquipmentSetId || oldSets[0]?.id || '1');
    const oldActiveSet = oldSets.find(s => String(s.id) === oldActiveId) || oldSets[0] || null;
    const matchedNewSet = oldActiveSet
      ? (newSets.find(s => String(s.id) === String(oldActiveSet.id) || (s.title && oldActiveSet.title && normKey(s.title) === normKey(oldActiveSet.title))) || newSets[0] || null)
      : (newSets[0] || null);

    const oldBucket = normalizeSlotBucket(oldPl);
    const newBucket = matchedNewSet
      ? normalizeSlotBucket({ ...newPl, activeEquipmentSetId: matchedNewSet.id })
      : normalizeSlotBucket(newPl);
    let gearChanges = compareBucketGear(oldBucket, newBucket);

    // Fallback text diff if both have no structured items
    if (!gearChanges.length && !oldSets.length && !newSets.length && !(oldPl.gearItems || []).length && !(newPl.gearItems || []).length) {
      const oldLines = String(oldPl.gear || '').split(/\r?\n/).map(normText).filter(Boolean);
      const newLines = String(newPl.gear || '').split(/\r?\n/).map(normText).filter(Boolean);
      const lineDiff = diffStringLists(oldLines, newLines);
      if (lineDiff.added.length || lineDiff.removed.length) {
        gearChanges.push({
          slot: 'Gear List',
          setTitle: '',
          changeType: 'modified',
          oldItemLabel: `${oldLines.length} lines`,
          newItemLabel: `${newLines.length} lines`,
          oldRarity: 'rare',
          newRarity: 'rare',
          addedMods: lineDiff.added,
          removedMods: lineDiff.removed,
          addedRunes: [],
          removedRunes: []
        });
      }
    }

    // 4. Skills / Gem Groups
    const oldSkillsSrc = oldActiveSet?.skills || oldPl.skills || '';
    const newSkillsSrc = matchedNewSet?.skills || newPl.skills || '';
    const gemChanges = diffSkillText(oldSkillsSrc, newSkillsSrc);

    // 5. Passive Tree & Ascendancy Order
    const passiveChanges = diffPassiveSpecs(oldPl, newPl, options.resolveNodeLabel);
    const ascendancyTextChanged = Boolean(normText(newPl.ascendancy) && normText(oldPl.ascendancy) !== normText(newPl.ascendancy));

    const counts = {
      meta: metaChanges.length,
      sets: addedSets.length + removedSets.length,
      gear: gearChanges.length,
      gems: gemChanges.length,
      passives: passiveChanges.length + (ascendancyTextChanged ? 1 : 0)
    };
    counts.total = counts.meta + counts.sets + counts.gear + counts.gems + counts.passives;

    // 6. Concise human-readable highlights for history/badges
    const highlights = [];
    for (const m of metaChanges) {
      highlights.push({ kind: 'meta', label: m.label, from: m.from, to: m.to });
    }
    for (const st of addedSets) {
      highlights.push({ kind: 'set_add', text: st });
    }
    for (const st of removedSets) {
      highlights.push({ kind: 'set_rem', text: st });
    }
    for (const g of gearChanges.slice(0, 6)) {
      highlights.push({
        kind: `gear_${g.changeType}`,
        slot: g.slot,
        from: g.oldItemLabel,
        to: g.newItemLabel
      });
    }
    for (const gm of gemChanges.slice(0, 5)) {
      highlights.push({
        kind: `gem_${gm.changeType}`,
        group: gm.groupName,
        addedSupports: gm.addedSupports,
        removedSupports: gm.removedSupports,
        oldLevel: gm.oldLevel,
        newLevel: gm.newLevel
      });
    }
    for (const pc of passiveChanges.slice(0, 3)) {
      highlights.push({
        kind: `passive_${pc.changeType}`,
        specTitle: pc.specTitle,
        addedNodeCount: pc.addedNodeCount,
        removedNodeCount: pc.removedNodeCount,
        addedNotableNames: pc.addedNotableNames,
        removedNotableNames: pc.removedNotableNames
      });
    }

    return {
      hasChanges: counts.total > 0,
      oldFingerprint: computeBuildFingerprint(oldEntry),
      fingerprint: computeBuildFingerprint(newEntry),
      counts,
      metaChanges,
      setChanges: { added: addedSets, removed: removedSets },
      gearChanges,
      gemChanges,
      passiveChanges,
      ascendancyTextChanged,
      highlights
    };
  }

  function mergeUpdatedBuild(oldEntry = {}, newDraft = {}, options = {}) {
    const oldP = oldEntry.profile || {};
    const oldPl = oldEntry.planner || {};
    const newP = newDraft.profile || {};
    const newPl = newDraft.planner || {};

    const preserveNotes = options.preserveNotes !== false;
    const preserveMilestones = options.preserveMilestones !== false;
    const preserveName = options.preserveName !== false;
    const now = options.now || new Date().toISOString();

    const diff = options.diff || diffBuilds(oldEntry, newDraft, options);

    // Try keeping user's selected equipment set & passive spec if matching set/spec still exists
    const newEqSets = Array.isArray(newPl.equipmentSets) ? newPl.equipmentSets : [];
    const oldActiveSet = (oldPl.equipmentSets || []).find(s => String(s.id) === String(oldPl.activeEquipmentSetId));
    const matchedEqSet = oldActiveSet
      ? newEqSets.find(s => String(s.id) === String(oldActiveSet.id) || (s.title && oldActiveSet.title && normKey(s.title) === normKey(oldActiveSet.title)))
      : null;
    const nextEqSetId = matchedEqSet?.id || newPl.activeEquipmentSetId || newEqSets[0]?.id || '1';

    const newPSpecs = Array.isArray(newPl.passiveSpecs) ? newPl.passiveSpecs : [];
    const oldActiveSpec = (oldPl.passiveSpecs || []).find(s => String(s.id) === String(oldPl.activePassiveSpecId));
    const matchedPSpec = oldActiveSpec
      ? newPSpecs.find(s => String(s.id) === String(oldActiveSpec.id) || (s.title && oldActiveSpec.title && normKey(s.title) === normKey(oldActiveSpec.title)))
      : null;
    const nextPSpecId = matchedPSpec?.id || newPl.activePassiveSpecId || newPSpecs[0]?.id || '1';

    const mergedIconMap = { ...(oldPl.iconMap || {}), ...(newPl.iconMap || {}) };
    const mergedNotes = preserveNotes && normText(oldP.notes) ? oldP.notes : (newP.notes || oldP.notes || '');

    const historyEntry = {
      at: now,
      source: newP.source || oldP.source || 'Link',
      url: newP.url || oldP.url || '',
      fingerprint: diff.fingerprint,
      counts: diff.counts,
      highlights: diff.highlights.slice(0, 12)
    };
    const prevHistory = Array.isArray(oldP.updateHistory) ? oldP.updateHistory : [];
    const updateHistory = diff.hasChanges
      ? [historyEntry, ...prevHistory].slice(0, 10)
      : prevHistory;

    const mergedProfile = {
      ...oldP,
      name: preserveName ? (oldP.name || newP.name) : (newP.name || oldP.name),
      sourceTitle: newP.name || oldP.sourceTitle || '',
      className: newP.className || oldP.className || 'Shadow',
      ascendancy: newP.ascendancy !== undefined && newP.ascendancy !== '' ? newP.ascendancy : (oldP.ascendancy || ''),
      skill: newP.skill || oldP.skill || '',
      league: newP.league || oldP.league || '',
      level: newP.level || oldP.level || '',
      notes: mergedNotes,
      url: options.overrideUrl || newP.url || oldP.url || '',
      source: newP.source || oldP.source || 'Link',
      buildText: newP.buildText || oldP.buildText || '',
      importedAt: oldP.importedAt || now,
      updatedAt: now,
      lastSyncedAt: now,
      lastSyncFingerprint: diff.fingerprint,
      dismissedSyncFingerprint: '',
      updateHistory
    };

    const chosenSet = newEqSets.find(s => String(s.id) === String(nextEqSetId)) || newEqSets[0] || null;
    const flatFromChosenSet = chosenSet
      ? [
          ...Object.values(chosenSet.primary || {}).filter(Boolean),
          ...(chosenSet.utility || []),
          ...(chosenSet.jewels || newPl.jewels || [])
        ]
      : null;

    const mergedPlanner = {
      passives: newPl.passives || oldPl.passives || '',
      skills: chosenSet?.skills || newPl.skills || oldPl.skills || '',
      ascendancy: newPl.ascendancy || oldPl.ascendancy || '',
      gear: newPl.gear || oldPl.gear || '',
      gearItems: flatFromChosenSet && flatFromChosenSet.length ? flatFromChosenSet : (Array.isArray(newPl.gearItems) && newPl.gearItems.length ? newPl.gearItems : (oldPl.gearItems || [])),
      equipmentSets: newEqSets.length ? newEqSets : (oldPl.equipmentSets || []),
      jewels: Array.isArray(chosenSet?.jewels) && chosenSet.jewels.length ? chosenSet.jewels : (Array.isArray(newPl.jewels) && newPl.jewels.length ? newPl.jewels : (oldPl.jewels || [])),
      activePassiveSpecId: nextPSpecId,
      passiveSpecs: newPSpecs.length ? newPSpecs : (oldPl.passiveSpecs || []),
      activeEquipmentSetId: nextEqSetId,
      activeWeaponSetId: [1, 2, 3].includes(Number(chosenSet?.activeWeaponSet))
        ? Number(chosenSet.activeWeaponSet)
        : (oldPl.activeWeaponSetId || newPl.activeWeaponSetId || 1),
      iconMap: mergedIconMap,
      milestones: preserveMilestones ? { ...(oldPl.milestones || {}) } : {},
      targetStats: preserveNotes ? (oldPl.targetStats || '') : (newPl.targetStats || oldPl.targetStats || '')
    };

    return {
      profile: mergedProfile,
      planner: mergedPlanner,
      diff,
      historyEntry
    };
  }

  return {
    computeBuildFingerprint,
    diffBuilds,
    mergeUpdatedBuild,
    parseSkillGroups
  };
});
