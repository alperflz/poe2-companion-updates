(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PoePassiveTreeEngine = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MAX_WEAPON_SET_QUEST_POINTS = 24;
  const BASE_MAX_STANDARD_POINTS = 123; // Level 100 (99 points) + 24 Campaign Weapon Set/Passive quest points
  const MAX_ASCENDANCY_POINTS = 8;

  function cloneAllocMap(map) {
    const out = {};
    for (const [id, entry] of Object.entries(map || {})) {
      const ws = Array.isArray(entry?.weaponSets) ? [...new Set(entry.weaponSets.map(Number).filter(n => n >= 1 && n <= 3))].sort((a, b) => a - b) : [];
      out[String(id)] = { weaponSets: ws };
    }
    return out;
  }

  function snapshotEditable(state) {
    return {
      characterClass: state.characterClass,
      ascendancy: state.ascendancy,
      allocMode: state.allocMode,
      allocated: cloneAllocMap(state.allocated),
      attributeOverrides: { ...(state.attributeOverrides || {}) },
      variantOverrides: { ...(state.variantOverrides || {}) },
      jewelAssignments: { ...(state.jewelAssignments || {}) }
    };
  }

  function applySnapshot(state, snap) {
    state.characterClass = snap.characterClass;
    state.ascendancy = snap.ascendancy;
    state.allocMode = snap.allocMode;
    state.allocated = cloneAllocMap(snap.allocated);
    state.attributeOverrides = { ...(snap.attributeOverrides || {}) };
    state.variantOverrides = { ...(snap.variantOverrides || {}) };
    state.jewelAssignments = { ...(snap.jewelAssignments || {}) };
  }

  function pushUndo(state, label) {
    if (!Array.isArray(state.undoStack)) state.undoStack = [];
    state.undoStack.push({ label, snapshot: snapshotEditable(state) });
    if (state.undoStack.length > 60) state.undoStack.shift();
    state.redoStack = [];
  }

  function undo(state) {
    if (!state?.undoStack?.length) return false;
    const prev = state.undoStack.pop();
    if (!Array.isArray(state.redoStack)) state.redoStack = [];
    state.redoStack.push({ label: prev.label, snapshot: snapshotEditable(state) });
    applySnapshot(state, prev.snapshot);
    return true;
  }

  function redo(state) {
    if (!state?.redoStack?.length) return false;
    const next = state.redoStack.pop();
    if (!Array.isArray(state.undoStack)) state.undoStack = [];
    state.undoStack.push({ label: next.label, snapshot: snapshotEditable(state) });
    applySnapshot(state, next.snapshot);
    return true;
  }

  function resolveClassInfo(tree, className, ascendancyName) {
    const clsRec = className ? tree.classByName.get(String(className).trim().toLowerCase()) : null;
    let ascRec = ascendancyName ? tree.ascByName.get(String(ascendancyName).trim().toLowerCase()) : null;
    if (ascRec && clsRec && ascRec.className.toLowerCase() !== clsRec.name.toLowerCase()) {
      ascRec = null;
    }
    const finalCls = clsRec || (ascRec ? tree.classByName.get(ascRec.className.toLowerCase()) : null) || null;
    return {
      className: finalCls?.name || '',
      startNodeId: finalCls?.startNodeId || null,
      ascendancy: ascRec?.name || '',
      ascStartNodeId: ascRec?.startNodeId || null
    };
  }

  function ensureStartRoots(tree, state) {
    const info = resolveClassInfo(tree, state.characterClass, state.ascendancy);
    if (info.startNodeId) {
      state.allocated[info.startNodeId] = { weaponSets: [] };
    }
    if (info.ascStartNodeId) {
      state.allocated[info.ascStartNodeId] = { weaponSets: [] };
    }
    return info;
  }

  function createSpecState(tree, init = {}) {
    const info = resolveClassInfo(tree, init.characterClass, init.ascendancy);
    const allocated = {};
    const unresolvedNodes = Array.isArray(init.unresolvedNodes) ? init.unresolvedNodes.map(u => ({ ...u })) : [];
    const seenUnresolved = new Set(unresolvedNodes.map(u => String(u.id)));

    const rawAllocated = init.allocated || {};
    if (Array.isArray(init.nodeIds)) {
      for (const rawId of init.nodeIds) {
        const id = String(rawId);
        if (!tree.nodes.has(id)) {
          if (!seenUnresolved.has(id)) {
            seenUnresolved.add(id);
            unresolvedNodes.push({ id, weaponSets: [] });
          }
          continue;
        }
        const wsList = Array.isArray(init.weaponSetByNode?.[id])
          ? [...new Set(init.weaponSetByNode[id].map(Number).filter(w => w >= 1 && w <= 3))].sort((a, b) => a - b)
          : [];
        allocated[id] = { weaponSets: wsList };
      }
    } else {
      for (const [rawId, entry] of Object.entries(rawAllocated)) {
        const id = String(rawId);
        if (!tree.nodes.has(id)) {
          if (!seenUnresolved.has(id)) {
            seenUnresolved.add(id);
            unresolvedNodes.push({ id, weaponSets: Array.isArray(entry?.weaponSets) ? [...entry.weaponSets] : [] });
          }
          continue;
        }
        allocated[id] = { weaponSets: Array.isArray(entry?.weaponSets) ? [...entry.weaponSets] : [] };
      }
    }

    const state = {
      id: String(init.id || '1'),
      title: String(init.title || 'Main Plan'),
      treeVersion: String(init.treeVersion || tree.meta?.treeVersion || '1_0'),
      versionMismatch: Boolean(init.treeVersion && tree.meta?.treeVersion && init.treeVersion !== tree.meta.treeVersion),
      characterClass: info.className,
      ascendancy: info.ascendancy,
      characterLevel: init.characterLevel ? Number(init.characterLevel) : null,
      questWeaponSetPoints: init.questWeaponSetPoints !== undefined ? Number(init.questWeaponSetPoints) : MAX_WEAPON_SET_QUEST_POINTS,
      allocMode: [0, 1, 2, 3].includes(Number(init.allocMode)) ? Number(init.allocMode) : 0,
      allocated,
      attributeOverrides: { ...(init.attributeOverrides || {}) },
      variantOverrides: { ...(init.variantOverrides || {}) },
      jewelAssignments: { ...(init.jewelAssignments || {}) },
      itemGranted: { ...(init.itemGranted || {}) },
      unresolvedNodes,
      undoStack: [],
      redoStack: []
    };

    ensureStartRoots(tree, state);

    // Ensure attribute/variant defaults exist on allocated nodes when unspecified
    for (const id of Object.keys(state.allocated)) {
      const node = tree.nodes.get(id);
      if (node?.isAttribute && !state.attributeOverrides[id] && node.options?.[0]?.name) {
        state.attributeOverrides[id] = node.options[0].name;
      }
      if (node?.isMultipleChoiceVariant && !state.variantOverrides[id] && node.options?.[0]?.effectId !== undefined) {
        state.variantOverrides[id] = node.options[0].effectId;
      }
    }

    state.baseline = init.baseline ? JSON.parse(JSON.stringify(init.baseline)) : {
      ...snapshotEditable(state),
      treeVersion: state.treeVersion,
      unresolvedNodes: unresolvedNodes.map(u => ({ ...u }))
    };

    return state;
  }

  function isNodeGlobalOnly(node) {
    if (!node) return true;
    if (node.isOnlyWeaponSet) return false;
    return node.isKeystone || node.isJewelSocket || Boolean(node.ascendancyName);
  }

  function effectiveAllocModeForNode(node, requestedMode) {
    if (node.isOnlyWeaponSet) return requestedMode > 0 ? requestedMode : 0;
    if (isNodeGlobalOnly(node)) return 0;
    return requestedMode > 0 ? requestedMode : 0;
  }

  function isNodeActiveInMode(state, nodeId, mode) {
    const entry = state.allocated[nodeId];
    if (!entry) return false;
    if (entry.weaponSets.length === 0) return true; // Shared
    if (mode === 0) return false;
    return entry.weaponSets.includes(mode);
  }

  function canTraverseAllocatedInMode(tree, state, nodeId, mode) {
    const entry = state.allocated[nodeId];
    if (entry) {
      if (entry.weaponSets.length === 0) return true;
      return mode > 0 && entry.weaponSets.includes(mode);
    }
    const granted = state.itemGranted[nodeId];
    if (granted) {
      const gws = Array.isArray(granted.weaponSets) ? granted.weaponSets : [];
      if (gws.length === 0) return true;
      return mode > 0 && gws.includes(mode);
    }
    return false;
  }

  function isNodeVariantVisible(state, node) {
    if (!node?.variantRequirement) return true;
    const reqEff = node.variantRequirement.effectId;
    if (reqEff === undefined || reqEff === null) return false;
    return Object.values(state.variantOverrides || {}).some(v => String(v) === String(reqEff));
  }

  function meetsUnlockConstraint(state, node) {
    if (!node?.unlockConstraint?.nodes?.length) return true;
    return node.unlockConstraint.nodes.every(reqId => Boolean(state.allocated[String(reqId)]));
  }

  function computeBudget(tree, state) {
    let sharedUsed = 0;
    let ascUsed = 0;
    const wsUsed = { 1: 0, 2: 0, 3: 0 };
    let extraStandardPoints = 0;
    let extraWeaponSetPoints = 0;
    let socketsAllocated = 0;
    let freeCount = 0;

    for (const [id, entry] of Object.entries(state.allocated)) {
      const node = tree.nodes.get(id);
      if (!node) continue;
      for (const sLine of getNodeEffectiveStats(tree, state, id)) {
        const gPts = String(sLine).match(/^Grants\s+(\d+)\s+Passive Skill Points?/i);
        if (gPts) extraStandardPoints += Number(gPts[1]);
        const wsPts = String(sLine).match(/^(\d+)\s+Passive Skill Points?\s+become\s+Weapon Set Skill Points?/i);
        if (wsPts) extraWeaponSetPoints += Number(wsPts[1]);
      }
      if (node.type === 'classStart' || node.type === 'ascStart' || node.isFreeAllocate) {
        freeCount++;
        continue;
      }
      if (node.ascendancyName && !node.isOnlyWeaponSet) {
        if (!node.isMultipleChoiceOption) ascUsed++;
        continue;
      }
      if (node.isJewelSocket) socketsAllocated++;
      if (!entry.weaponSets.length) {
        sharedUsed++;
      } else {
        for (const w of entry.weaponSets) {
          if (wsUsed[w] !== undefined) wsUsed[w]++;
        }
      }
    }

    const weaponSetPointCost = Math.max(wsUsed[1], wsUsed[2], wsUsed[3]);
    const standardUsed = sharedUsed + weaponSetPointCost;
    const baseStandardMax = state.characterLevel
      ? (Math.max(1, Math.min(100, state.characterLevel)) - 1 + Number(state.questWeaponSetPoints ?? MAX_WEAPON_SET_QUEST_POINTS))
      : BASE_MAX_STANDARD_POINTS;
    const knownBudget = baseStandardMax + extraStandardPoints;
    const maxWeaponSetPoints = Number(state.questWeaponSetPoints ?? MAX_WEAPON_SET_QUEST_POINTS) + extraWeaponSetPoints;
    const maxAscPoints = tree.maxAscendancyPoints || MAX_ASCENDANCY_POINTS;

    return {
      sharedUsed,
      weaponSet1Used: wsUsed[1],
      weaponSet2Used: wsUsed[2],
      weaponSet3Used: wsUsed[3],
      weaponSetPointCost,
      standardUsed,
      standardMax: knownBudget,
      standardAvailable: knownBudget - standardUsed,
      budgetIsExact: Boolean(state.characterLevel),
      weaponSetMax: maxWeaponSetPoints,
      ascUsed,
      ascMax: maxAscPoints,
      ascAvailable: maxAscPoints - ascUsed,
      socketsAllocated,
      freeCount,
      unresolvedCount: state.unresolvedNodes?.length || 0,
      overBudget: standardUsed > knownBudget || ascUsed > maxAscPoints || wsUsed[1] > maxWeaponSetPoints || wsUsed[2] > maxWeaponSetPoints || wsUsed[3] > maxWeaponSetPoints
    };
  }

  function findShortestPath(tree, state, targetId, requestedMode = state.allocMode) {
    const tId = String(targetId);
    const target = tree.nodes.get(tId);
    if (!target || target.type === 'onlyImage') {
      return { reachable: false, pathNodeIds: [], reason: 'Invalid or unknown node.' };
    }
    if (target.type === 'classStart' || target.type === 'ascStart') {
      return { reachable: false, pathNodeIds: [], reason: 'Starting nodes cannot be modified.' };
    }
    if (target.isAnointOnly || target.neighbors.length === 0) {
      const oilText = target.recipe?.length ? ` (${target.recipe.join(' + ')})` : '';
      return {
        reachable: false,
        anointOnly: true,
        pathNodeIds: [],
        reason: `This node is not directly connected to the passive tree; it can only be allocated via Delirium Anoint${oilText} or an item.`
      };
    }
    if (!state.characterClass) {
      return { reachable: false, pathNodeIds: [], reason: 'A character class must be selected first.' };
    }
    if (target.ascendancyName && target.ascendancyName !== state.ascendancy) {
      return { reachable: false, pathNodeIds: [], reason: `This node can only be allocated for the ${target.ascendancyName} Ascendancy.` };
    }
    if (target.isOnlyWeaponSet && requestedMode === 0) {
      return { reachable: false, pathNodeIds: [], reason: 'This node can only be allocated in a Weapon Set (I/II/III) context.' };
    }
    if (state.allocated[tId] && (requestedMode === 0 ? state.allocated[tId].weaponSets.length === 0 : (state.allocated[tId].weaponSets.length === 0 || state.allocated[tId].weaponSets.includes(requestedMode)))) {
      return { reachable: false, alreadyAllocated: true, pathNodeIds: [], reason: 'This node is already allocated in the active context.' };
    }
    if (!meetsUnlockConstraint(state, target) || !isNodeVariantVisible(state, target)) {
      return { reachable: false, pathNodeIds: [], reason: 'Prerequisite node or variant is not active yet.' };
    }

    // Standard BFS from all valid roots already allocated in compatible mode
    const queue = [];
    const visited = new Set();
    const prev = new Map();

    for (const id of Object.keys(state.allocated)) {
      const node = tree.nodes.get(id);
      if (!node) continue;
      if (!canTraverseAllocatedInMode(tree, state, id, requestedMode)) continue;
      if (target.ascendancyName && node.ascendancyName !== target.ascendancyName) continue;
      if (!target.ascendancyName && node.ascendancyName) continue;
      visited.add(id);
      queue.push(id);
    }

    for (let head = 0; head < queue.length; head++) {
      const curId = queue[head];
      if (curId === tId) {
        const path = [];
        let p = tId;
        while (p && prev.has(p)) {
          path.push(p);
          p = prev.get(p);
        }
        path.reverse();
        const costStandard = path.filter(pid => {
          const pn = tree.nodes.get(pid);
          return pn && !pn.ascendancyName && !pn.isFreeAllocate && pn.type !== 'classStart' && pn.type !== 'ascStart';
        }).length;
        const costAsc = path.filter(pid => {
          const pn = tree.nodes.get(pid);
          return pn && pn.ascendancyName && !pn.isOnlyWeaponSet && !pn.isMultipleChoiceOption && !pn.isFreeAllocate && pn.type !== 'ascStart';
        }).length;
        return {
          reachable: true,
          pathNodeIds: path,
          rootNodeId: p,
          costStandard,
          costAscendancy: costAsc,
          reason: ''
        };
      }

      const curNode = tree.nodes.get(curId);
      for (const nextId of curNode.neighbors) {
        if (visited.has(nextId)) continue;
        const nextNode = tree.nodes.get(nextId);
        if (!nextNode || nextNode.type === 'onlyImage' || nextNode.type === 'classStart' || nextNode.type === 'ascStart') continue;
        if (curNode.ascendancyName !== nextNode.ascendancyName) continue;
        if (!meetsUnlockConstraint(state, nextNode) || !isNodeVariantVisible(state, nextNode)) continue;

        const isNextAlloc = Boolean(state.allocated[nextId]);
        if (isNextAlloc) {
          if (!canTraverseAllocatedInMode(tree, state, nextId, requestedMode)) {
            if (requestedMode !== 0 && nextId !== tId) continue;
            if (requestedMode > 0 && isNodeGlobalOnly(nextNode)) continue;
          }
        } else {
          if (requestedMode > 0 && isNodeGlobalOnly(nextNode)) continue;
          if (nextNode.isOnlyWeaponSet && nextId !== tId) continue;
          if (nextNode.isMultipleChoiceOption && nextId !== tId) continue;
        }

        visited.add(nextId);
        prev.set(nextId, curId);
        queue.push(nextId);
      }
    }

    return { reachable: false, pathNodeIds: [], reason: 'No valid path found from currently allocated nodes to this node.' };
  }

  function applySingleNodeAllocation(tree, state, nodeId, requestedMode) {
    const node = tree.nodes.get(nodeId);
    const effMode = effectiveAllocModeForNode(node, requestedMode);
    const existing = state.allocated[nodeId];

    if (effMode === 0) {
      state.allocated[nodeId] = { weaponSets: [] };
    } else if (existing && existing.weaponSets.length === 0 && !node.isOnlyWeaponSet) {
      // Already shared (skip unless it's a Weapon-Set-only Mastery replacing legacy [])
    } else {
      const wsSet = new Set(existing?.weaponSets || []);
      wsSet.add(effMode);
      state.allocated[nodeId] = { weaponSets: [...wsSet].sort((a, b) => a - b) };
    }

    if (node.isAttribute && !state.attributeOverrides[nodeId] && node.options?.[0]?.name) {
      state.attributeOverrides[nodeId] = node.options[0].name;
    }
    if (node.isMultipleChoiceVariant && !state.variantOverrides[nodeId] && node.options?.[0]?.effectId !== undefined) {
      state.variantOverrides[nodeId] = node.options[0].effectId;
    }

    // Enforce mutual exclusion on isMultipleChoiceOption siblings
    if (node.isMultipleChoiceOption) {
      for (const nId of node.neighbors) {
        const parent = tree.nodes.get(nId);
        if (parent?.isMultipleChoice && state.allocated[nId]) {
          for (const sibId of parent.neighbors) {
            if (sibId !== nodeId && tree.nodes.get(sibId)?.isMultipleChoiceOption) {
              delete state.allocated[sibId];
            }
          }
        }
      }
    }

    // Enforce mutual exclusion per weapon set on isOnlyWeaponSet siblings linked to the same parent
    if (node.isOnlyWeaponSet && effMode > 0) {
      for (const nId of node.neighbors) {
        if (!state.allocated[nId]) continue;
        for (const sibId of tree.nodes.get(nId).neighbors) {
          if (sibId !== nodeId && tree.nodes.get(sibId)?.isOnlyWeaponSet && state.allocated[sibId]) {
            const sibWs = state.allocated[sibId].weaponSets.filter(w => w !== effMode);
            if (sibWs.length === 0) delete state.allocated[sibId];
            else state.allocated[sibId] = { weaponSets: sibWs };
          }
        }
      }
    }
  }

  function allocatePath(tree, state, targetId, requestedMode = state.allocMode, options = {}) {
    const plan = findShortestPath(tree, state, targetId, requestedMode);
    if (!plan.reachable || !plan.pathNodeIds.length) {
      return { ok: false, reason: plan.reason || 'No path found.' };
    }

    const before = snapshotEditable(state);
    for (const pid of plan.pathNodeIds) {
      applySingleNodeAllocation(tree, state, pid, requestedMode);
    }

    const budget = computeBudget(tree, state);
    if (!options.ignoreBudget && budget.overBudget) {
      applySnapshot(state, before);
      return {
        ok: false,
        reason: budget.ascUsed > budget.ascMax
          ? `Insufficient Ascendancy points (${budget.ascUsed}/${budget.ascMax}).`
          : budget.standardUsed > budget.standardMax
            ? `Insufficient passive points (${budget.standardUsed}/${budget.standardMax}).`
            : `Weapon Set point limit exceeded (max ${budget.weaponSetMax}).`,
        budget
      };
    }

    // Roll back before and push official undo snapshot, then apply cleanly
    const after = snapshotEditable(state);
    applySnapshot(state, before);
    pushUndo(state, plan.pathNodeIds.length > 1 ? `Allocate Path (${plan.pathNodeIds.length} nodes)` : 'Allocate Node');
    applySnapshot(state, after);
    return { ok: true, allocatedIds: plan.pathNodeIds, budget };
  }

  function computeReachableAllocatedSet(tree, state, testAllocated, mode) {
    const info = resolveClassInfo(tree, state.characterClass, state.ascendancy);
    const roots = [];
    if (info.startNodeId && testAllocated[info.startNodeId]) roots.push(info.startNodeId);
    if (info.ascStartNodeId && testAllocated[info.ascStartNodeId]) roots.push(info.ascStartNodeId);

    const visited = new Set(roots);
    const queue = [...roots];
    for (let head = 0; head < queue.length; head++) {
      const curId = queue[head];
      const curNode = tree.nodes.get(curId);
      if (!curNode) continue;
      for (const nextId of curNode.neighbors) {
        if (visited.has(nextId)) continue;
        const entry = testAllocated[nextId];
        if (!entry) continue;
        const nextNode = tree.nodes.get(nextId);
        if (!nextNode) continue;
        if (curNode.ascendancyName !== nextNode.ascendancyName) continue;
        if (nextNode.type === 'classStart' || nextNode.type === 'ascStart') continue;
        const compat = entry.weaponSets.length === 0 || (mode > 0 && entry.weaponSets.includes(mode));
        if (!compat) continue;
        visited.add(nextId);
        queue.push(nextId);
      }
    }
    return visited;
  }

  function previewRefund(tree, state, nodeId, requestedMode = state.allocMode) {
    const id = String(nodeId);
    const node = tree.nodes.get(id);
    if (!node) return { canRefundSingle: false, disconnectedIds: [], reason: 'Invalid node.' };
    if (node.type === 'classStart' || node.type === 'ascStart') {
      return { canRefundSingle: false, disconnectedIds: [], reason: 'Class / Ascendancy starting node cannot be refunded.' };
    }
    if (!state.allocated[id]) {
      if (state.itemGranted[id]) {
        return { canRefundSingle: false, disconnectedIds: [], reason: 'Item-granted passives cannot be refunded normally.' };
      }
      return { canRefundSingle: false, disconnectedIds: [], reason: 'This node is not allocated.' };
    }

    const testAlloc = cloneAllocMap(state.allocated);
    const entry = testAlloc[id];
    if (requestedMode > 0 && entry.weaponSets.length > 0 && entry.weaponSets.includes(requestedMode)) {
      const nextWs = entry.weaponSets.filter(w => w !== requestedMode);
      if (nextWs.length === 0) delete testAlloc[id];
      else testAlloc[id] = { weaponSets: nextWs };
    } else {
      delete testAlloc[id];
    }

    // Check connectivity across Shared (0) and Weapon Sets (1, 2, 3)
    const reach0 = computeReachableAllocatedSet(tree, state, testAlloc, 0);
    const reach1 = computeReachableAllocatedSet(tree, state, testAlloc, 1);
    const reach2 = computeReachableAllocatedSet(tree, state, testAlloc, 2);
    const reach3 = computeReachableAllocatedSet(tree, state, testAlloc, 3);

    const disconnectedIds = [id];
    for (const [remId, remEntry] of Object.entries(testAlloc)) {
      const remNode = tree.nodes.get(remId);
      if (!remNode || remNode.type === 'classStart' || remNode.type === 'ascStart') continue;
      const ok = remEntry.weaponSets.length === 0
        ? reach0.has(remId)
        : remEntry.weaponSets.some(w => (w === 1 ? reach1 : w === 2 ? reach2 : reach3).has(remId));
      // Also check unlockConstraint dependencies
      const unlockBroken = remNode.unlockConstraint?.nodes?.some(req => !testAlloc[String(req)] && String(req) !== remId);
      if (!ok || unlockBroken) disconnectedIds.push(remId);
    }

    return {
      canRefundSingle: disconnectedIds.length === 1,
      disconnectedIds,
      refundCount: disconnectedIds.length,
      reason: disconnectedIds.length > 1
        ? `Refunding this node would disconnect ${disconnectedIds.length - 1} connected node(s).`
        : ''
    };
  }

  function refundNode(tree, state, nodeId, requestedMode = state.allocMode, allowBranch = false) {
    const id = String(nodeId);
    const preview = previewRefund(tree, state, id, requestedMode);
    if (!preview.disconnectedIds.length) return { ok: false, reason: preview.reason };
    if (!preview.canRefundSingle && !allowBranch) {
      return { ok: false, requiresBranchRefund: true, disconnectedIds: preview.disconnectedIds, reason: preview.reason };
    }

    pushUndo(state, allowBranch ? `Refund Branch (${preview.disconnectedIds.length})` : 'Refund Node');
    for (let i = 0; i < preview.disconnectedIds.length; i++) {
      const dropId = preview.disconnectedIds[i];
      if (i === 0 && requestedMode > 0 && state.allocated[dropId]?.weaponSets?.includes(requestedMode)) {
        const nextWs = state.allocated[dropId].weaponSets.filter(w => w !== requestedMode);
        if (nextWs.length === 0) delete state.allocated[dropId];
        else state.allocated[dropId] = { weaponSets: nextWs };
      } else {
        delete state.allocated[dropId];
      }
      if (!state.allocated[dropId]) {
        delete state.attributeOverrides[dropId];
        delete state.variantOverrides[dropId];
      }
    }
    return { ok: true, removedIds: preview.disconnectedIds, budget: computeBudget(tree, state) };
  }

  function switchAttribute(tree, state, nodeId, attrName) {
    const id = String(nodeId);
    const node = tree.nodes.get(id);
    if (!node || !node.isAttribute) return { ok: false, reason: 'Not an attribute node.' };
    const opt = (node.options || []).find(o => String(o.name).toLowerCase() === String(attrName).trim().toLowerCase());
    if (!opt) return { ok: false, reason: `Invalid attribute option: ${attrName}` };
    if (Array.isArray(opt.unlockedBy) && opt.unlockedBy.length) {
      const unlocked = opt.unlockedBy.some(u => Boolean(state.allocated[String(u)]));
      if (!unlocked) return { ok: false, reason: 'Required node for this attribute option is not unlocked.' };
    }
    pushUndo(state, `Attribute: ${opt.name}`);
    state.attributeOverrides[id] = opt.name;
    return { ok: true, selected: opt.name };
  }

  function switchVariant(tree, state, nodeId, effectIdOrName) {
    const id = String(nodeId);
    const node = tree.nodes.get(id);
    if (!node || !node.isMultipleChoiceVariant) return { ok: false, reason: 'Not a variant node.' };
    const opt = (node.options || []).find(o =>
      String(o.effectId) === String(effectIdOrName) || String(o.name).toLowerCase() === String(effectIdOrName).toLowerCase()
    );
    if (!opt) return { ok: false, reason: 'Invalid variant option.' };
    pushUndo(state, `Variant: ${opt.name}`);
    state.variantOverrides[id] = opt.effectId;
    return { ok: true, selected: opt };
  }

  function previewClassOrAscendancyChange(tree, state, nextClassName, nextAscName) {
    const info = resolveClassInfo(tree, nextClassName || state.characterClass, nextAscName);
    const lostAscIds = [];
    for (const id of Object.keys(state.allocated)) {
      const n = tree.nodes.get(id);
      if (n?.ascendancyName && n.ascendancyName !== info.ascendancy) lostAscIds.push(id);
    }
    return { ...info, lostAscIds };
  }

  function setClassAndAscendancy(tree, state, nextClassName, nextAscName) {
    const info = resolveClassInfo(tree, nextClassName || state.characterClass, nextAscName);
    if (!info.className) return { ok: false, reason: 'Invalid character class.' };
    pushUndo(state, 'Change Class / Ascendancy');

    // Remove old start nodes & incompatible ascendancy nodes cleanly
    for (const id of Object.keys(state.allocated)) {
      const n = tree.nodes.get(id);
      if (!n) continue;
      if (n.type === 'classStart' && id !== info.startNodeId) delete state.allocated[id];
      if (n.type === 'ascStart' && id !== info.ascStartNodeId) delete state.allocated[id];
      if (n.ascendancyName && n.ascendancyName !== info.ascendancy) {
        delete state.allocated[id];
        delete state.variantOverrides[id];
      }
    }
    state.characterClass = info.className;
    state.ascendancy = info.ascendancy;
    ensureStartRoots(tree, state);
    return { ok: true, info };
  }

  function assignJewel(tree, state, socketNodeId, itemId) {
    const id = String(socketNodeId);
    const node = tree.nodes.get(id);
    if (!node || !node.isJewelSocket) return { ok: false, reason: 'Invalid Jewel Socket node.' };
    pushUndo(state, itemId ? 'Socket Jewel' : 'Remove Jewel');
    if (itemId) state.jewelAssignments[id] = String(itemId);
    else delete state.jewelAssignments[id];
    return { ok: true };
  }

  function getNodeEffectiveStats(tree, state, nodeId) {
    const node = tree.nodes.get(String(nodeId));
    if (!node) return [];
    if (node.isAttribute) {
      const chosenName = state.attributeOverrides?.[node.id] || node.options?.[0]?.name;
      const opt = (node.options || []).find(o => o.name === chosenName) || node.options?.[0];
      return opt?.stats ? opt.stats.slice() : node.stats.slice();
    }
    if (node.isMultipleChoiceVariant) {
      const chosenEff = state.variantOverrides?.[node.id];
      const opt = (node.options || []).find(o => String(o.effectId) === String(chosenEff));
      return opt?.stats ? opt.stats.slice() : node.stats.slice();
    }
    return node.stats.slice();
  }

  const CONDITIONAL_RX = /\b(?:while|when|if|recently|on kill|on hit|per\s+\d+|every\s+\d+|against|chilled|frozen|ignited|shocked|poisoned|bleeding|in your presence|on full|on low)\b/i;

  function classifyStatLine(rawLine) {
    const line = String(rawLine || '').trim();
    if (!line) return { kind: 'empty', line };
    if (CONDITIONAL_RX.test(line)) return { kind: 'conditional', line };
    if (/\bconverted to\b/i.test(line)) return { kind: 'conversion', line };
    if (/\bgain\b.*\bas extra\b/i.test(line)) return { kind: 'gainAsExtra', line };
    const moreLess = line.match(/^(-?\d+(?:\.\d+)?)%\s+(more|less)\s+(.+)$/i);
    if (moreLess) {
      return { kind: moreLess[2].toLowerCase(), value: parseFloat(moreLess[1]), key: `% ${moreLess[2].toLowerCase()} ${moreLess[3]}`, line };
    }
    const incRed = line.match(/^(-?\d+(?:\.\d+)?)%\s+(increased|reduced)\s+(.+)$/i);
    if (incRed) {
      const sign = incRed[2].toLowerCase() === 'reduced' ? -1 : 1;
      return { kind: 'increased', value: parseFloat(incRed[1]) * sign, key: `% increased ${incRed[3]}`, line };
    }
    const flatPct = line.match(/^([+-]?\d+(?:\.\d+)?)%\s+to\s+(.+)$/i);
    if (flatPct) {
      return { kind: 'flatPct', value: parseFloat(flatPct[1]), key: `to ${flatPct[2]}`, line };
    }
    const flatPlus = line.match(/^([+-]?\d+(?:\.\d+)?)\s+to\s+(.+)$/i);
    if (flatPlus) {
      return { kind: 'flat', value: parseFloat(flatPlus[1]), key: `to ${flatPlus[2]}`, line };
    }
    return { kind: 'mechanic', line };
  }

  function computeStatSummary(tree, state, viewMode = state.allocMode) {
    const effectiveNodeIds = new Set();
    for (const id of Object.keys(state.allocated)) {
      if (isNodeActiveInMode(state, id, viewMode)) effectiveNodeIds.add(id);
    }
    for (const [id, granted] of Object.entries(state.itemGranted || {})) {
      const gws = Array.isArray(granted?.weaponSets) ? granted.weaponSets : [];
      if (gws.length === 0 || (viewMode > 0 && gws.includes(viewMode))) effectiveNodeIds.add(id);
    }

    const flatMap = new Map();
    const incMap = new Map();
    const moreList = [];
    const lessList = [];
    const conditionalList = [];
    const conversions = [];
    const gainAsExtra = [];
    const mechanics = [];

    for (const id of effectiveNodeIds) {
      const node = tree.nodes.get(id);
      if (!node || node.type === 'classStart' || node.type === 'ascStart') continue;
      for (const rawLine of getNodeEffectiveStats(tree, state, id)) {
        const c = classifyStatLine(rawLine);
        if (c.kind === 'flat' || c.kind === 'flatPct') {
          const prev = flatMap.get(c.key) || { key: c.key, value: 0, isPct: c.kind === 'flatPct' };
          prev.value = Number((prev.value + c.value).toFixed(2));
          flatMap.set(c.key, prev);
        } else if (c.kind === 'increased') {
          const prev = incMap.get(c.key) || { key: c.key, value: 0 };
          prev.value = Number((prev.value + c.value).toFixed(2));
          incMap.set(c.key, prev);
        } else if (c.kind === 'more') {
          moreList.push(c.line);
        } else if (c.kind === 'less') {
          lessList.push(c.line);
        } else if (c.kind === 'conditional') {
          conditionalList.push({ nodeName: node.name, line: c.line });
        } else if (c.kind === 'conversion') {
          conversions.push({ nodeName: node.name, line: c.line });
        } else if (c.kind === 'gainAsExtra') {
          gainAsExtra.push({ nodeName: node.name, line: c.line });
        } else if (c.kind === 'mechanic') {
          mechanics.push({ nodeName: node.name, isKeystone: node.isKeystone, line: c.line });
        }
      }
    }

    const flatTotals = [...flatMap.values()].filter(x => x.value !== 0).map(x => ({
      ...x,
      text: `${x.value > 0 ? '+' : ''}${x.value}${x.isPct ? '% ' : ' '}${x.key}`
    }));
    const increasedTotals = [...incMap.values()].filter(x => x.value !== 0).map(x => ({
      ...x,
      text: `${x.value > 0 ? `${x.value}% increased` : `${Math.abs(x.value)}% reduced`} ${x.key.replace(/^% increased /, '')}`
    }));

    return {
      effectiveNodeCount: effectiveNodeIds.size,
      flatTotals,
      increasedTotals,
      moreModifiers: moreList,
      lessModifiers: lessList,
      conditionalModifiers: conditionalList,
      conversions,
      gainAsExtra,
      mechanics
    };
  }

  function compareSpecs(tree, baseState, draftState) {
    if (baseState.treeVersion && draftState.treeVersion && baseState.treeVersion !== draftState.treeVersion) {
      return { compatible: false, reason: `Different Passive Tree versions (${baseState.treeVersion} vs ${draftState.treeVersion}) cannot be compared directly.` };
    }
    const baseIds = new Set(Object.keys(baseState.allocated || {}));
    const draftIds = new Set(Object.keys(draftState.allocated || {}));
    const added = [...draftIds].filter(id => !baseIds.has(id));
    const removed = [...baseIds].filter(id => !draftIds.has(id));
    const unchanged = [...draftIds].filter(id => baseIds.has(id));
    const weaponSetChanged = unchanged.filter(id =>
      JSON.stringify(baseState.allocated[id]?.weaponSets || []) !== JSON.stringify(draftState.allocated[id]?.weaponSets || [])
    );
    const attributeChanged = unchanged.filter(id =>
      (baseState.attributeOverrides?.[id] || '') !== (draftState.attributeOverrides?.[id] || '')
    );
    const variantChanged = unchanged.filter(id =>
      String(baseState.variantOverrides?.[id] || '') !== String(draftState.variantOverrides?.[id] || '')
    );

    const bBudget = computeBudget(tree, baseState);
    const dBudget = computeBudget(tree, draftState);
    const bSummary = computeStatSummary(tree, baseState, draftState.allocMode);
    const dSummary = computeStatSummary(tree, draftState, draftState.allocMode);

    const diffNumerics = (bList, dList) => {
      const m = new Map();
      for (const x of bList) m.set(x.key, { base: x.value, draft: 0, isPct: x.isPct });
      for (const x of dList) {
        const cur = m.get(x.key) || { base: 0, draft: 0, isPct: x.isPct };
        cur.draft = x.value;
        m.set(x.key, cur);
      }
      return [...m.entries()]
        .map(([key, v]) => ({ key, delta: Number((v.draft - v.base).toFixed(2)), base: v.base, draft: v.draft, isPct: v.isPct }))
        .filter(x => x.delta !== 0);
    };

    return {
      compatible: true,
      added,
      removed,
      unchangedCount: unchanged.length,
      weaponSetChanged,
      attributeChanged,
      variantChanged,
      pointDelta: dBudget.standardUsed - bBudget.standardUsed,
      ascPointDelta: dBudget.ascUsed - bBudget.ascUsed,
      flatDiffs: diffNumerics(bSummary.flatTotals, dSummary.flatTotals),
      increasedDiffs: diffNumerics(bSummary.increasedTotals, dSummary.increasedTotals)
    };
  }

  return {
    MAX_WEAPON_SET_QUEST_POINTS,
    BASE_MAX_STANDARD_POINTS,
    MAX_ASCENDANCY_POINTS,
    createSpecState,
    snapshotEditable,
    pushUndo,
    undo,
    redo,
    resolveClassInfo,
    isNodeActiveInMode,
    computeBudget,
    findShortestPath,
    allocatePath,
    previewRefund,
    refundNode,
    switchAttribute,
    switchVariant,
    previewClassOrAscendancyChange,
    setClassAndAscendancy,
    assignJewel,
    getNodeEffectiveStats,
    computeStatSummary,
    compareSpecs
  };
});
