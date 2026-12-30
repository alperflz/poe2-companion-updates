(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./atlas-dataset'));
  } else {
    root.PoeAtlasTreeEngine = factory(root.PoeAtlasDataset);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Dataset) {
  'use strict';

  const MILESTONE_THRESHOLDS = [10, 20, 35, 50, 'complete'];

  function indexTree(treeDef) {
    const nodesById = new Map();
    const adj = new Map();
    for (const node of (treeDef?.nodes || [])) {
      nodesById.set(node.id, node);
      adj.set(node.id, new Set());
    }
    for (const edge of (treeDef?.edges || [])) {
      const [a, b] = Array.isArray(edge) ? edge : [];
      if (nodesById.has(a) && nodesById.has(b) && a !== b) {
        adj.get(a).add(b);
        adj.get(b).add(a);
      }
    }
    return {
      ...treeDef,
      nodesById,
      adj
    };
  }

  function createEmptyAtlasPlan(dataset, name = 'Planned Atlas 1', kind = 'planned') {
    const ds = dataset || Dataset.buildFullDataset();
    const treesState = {};
    const poolsEarned = {};
    for (const t of ds.trees) {
      treesState[t.id] = {
        allocated: [t.startNodeId],
        choices: {},
        order: [], // allocation sequence after startNodeId for 10/20/35/50/Complete milestones
        camera: { camX: 0, camY: -80, scale: 0.72 }
      };
      poolsEarned[t.id] = t.id === 'core' ? 40 : 12;
    }
    return {
      id: 'atlas_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      name,
      kind, // 'current' | 'planned'
      datasetVersion: ds.manifest.datasetVersion,
      updatedAt: Date.now(),
      poolsEarned,
      trees: treesState
    };
  }

  /**
   * Computes non-start allocated point count for one tree (multi-trees NEVER share points).
   */
  function getAllocatedPointCount(treeDef, allocatedSet) {
    let count = 0;
    for (const id of allocatedSet) {
      if (id !== treeDef.startNodeId) count++;
    }
    return count;
  }

  /**
   * Checks progression / quest / boss / exclusive group prerequisites on a node.
   * Returns { ok: boolean, reasons: Array<{ code, en, tr }> }
   */
  function checkNodePrerequisites(node, progressionState = {}, allocatedSet = new Set(), treeDef = null) {
    const reasons = [];
    const reqs = Array.isArray(node?.prerequisites) ? node.prerequisites : [];
    const completedSet = new Set(Array.isArray(progressionState.completedIds) ? progressionState.completedIds : []);

    for (const req of reqs) {
      if (!req || !req.id) continue;
      if (!completedSet.has(req.id)) {
        reasons.push({
          code: 'prerequisite_incomplete',
          reqId: req.id,
          en: `Prerequisite incomplete: ${req.label || req.id}`,
          tr: `Önkoşul tamamlanmadı: ${req.labelTr || req.label || req.id}`
        });
      }
    }

    if (node?.exclusiveGroup && treeDef) {
      for (const id of allocatedSet) {
        if (id === node.id) continue;
        const other = treeDef.nodesById.get(id);
        if (other && other.exclusiveGroup === node.exclusiveGroup) {
          reasons.push({
            code: 'exclusive_conflict',
            conflictNodeId: other.id,
            en: `Mutually exclusive with allocated node "${other.name}"`,
            tr: `Tahsis edilmiş "${other.nameTr || other.name}" düğümü ile çakışıyor (birbirini dışlar)`
          });
        }
      }
    }

    return { ok: reasons.length === 0, reasons };
  }

  /**
   * Shortest path (BFS) from any currently allocated node to targetId within the given tree.
   * Only traverses nodes whose prerequisites pass unless ignorePrerequisites=true (for diagnostics).
   */
  function findShortestPath(indexedTree, allocatedIds, targetId, progressionState = {}, { ignorePrerequisites = false } = {}) {
    const allocated = new Set(allocatedIds || []);
    if (!indexedTree.nodesById.has(targetId)) {
      return { reachable: false, path: [], neededCost: 0, blocker: { code: 'unknown_node', en: 'Node does not exist in this tree.', tr: 'Bu düğüm seçili ağaçta bulunamadı.' } };
    }
    if (allocated.has(targetId)) {
      return { reachable: true, path: [], neededCost: 0, blocker: null };
    }

    if (!ignorePrerequisites) {
      const targetNode = indexedTree.nodesById.get(targetId);
      const prereqCheck = checkNodePrerequisites(targetNode, progressionState, allocated, indexedTree);
      if (!prereqCheck.ok) {
        return {
          reachable: false,
          path: [],
          neededCost: 0,
          blocker: prereqCheck.reasons[0],
          reasons: prereqCheck.reasons
        };
      }
    }

    const queue = [];
    const parent = new Map();
    const visited = new Set();

    for (const id of allocated) {
      if (indexedTree.nodesById.has(id)) {
        queue.push(id);
        visited.add(id);
        parent.set(id, null);
      }
    }

    let found = false;
    while (queue.length > 0) {
      const curr = queue.shift();
      if (curr === targetId) {
        found = true;
        break;
      }
      for (const nextId of (indexedTree.adj.get(curr) || [])) {
        if (visited.has(nextId)) continue;
        const nextNode = indexedTree.nodesById.get(nextId);
        if (!ignorePrerequisites && nextNode) {
          const check = checkNodePrerequisites(nextNode, progressionState, allocated, indexedTree);
          if (!check.ok) continue;
        }
        visited.add(nextId);
        parent.set(nextId, curr);
        queue.push(nextId);
      }
    }

    if (!found) {
      return {
        reachable: false,
        path: [],
        neededCost: 0,
        blocker: {
          code: 'disconnected',
          en: 'No valid connected path from your allocated Atlas nodes (check locked gateways/boss nodes).',
          tr: 'Tahsisli düğümlerinizden bu noktaya geçerli bağlantı yolu yok (kilitli geçit/boss önkoşullarını kontrol edin).'
        }
      };
    }

    const path = [];
    let cur = targetId;
    while (cur !== null && !allocated.has(cur)) {
      path.push(cur);
      cur = parent.get(cur);
    }
    path.reverse();
    return { reachable: true, path, neededCost: path.length, blocker: null };
  }

  /**
   * Determines which nodes would become disconnected from startNodeId if `removeId` is removed.
   */
  function computeRemovableCascade(indexedTree, allocatedIds, removeId) {
    const allocated = new Set(allocatedIds || []);
    if (!allocated.has(removeId) || removeId === indexedTree.startNodeId) {
      return { removable: false, reason: removeId === indexedTree.startNodeId ? 'start_node' : 'not_allocated', cascadeRemoved: [] };
    }
    const remaining = new Set(allocated);
    remaining.delete(removeId);

    const visited = new Set([indexedTree.startNodeId]);
    const queue = [indexedTree.startNodeId];
    while (queue.length > 0) {
      const curr = queue.shift();
      for (const nxt of (indexedTree.adj.get(curr) || [])) {
        if (remaining.has(nxt) && !visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }

    const cascadeRemoved = [removeId];
    for (const id of remaining) {
      if (!visited.has(id)) cascadeRemoved.push(id);
    }
    return { removable: true, cascadeRemoved, kept: Array.from(visited) };
  }

  /**
   * Allocates a node (and shortest missing path) inside ONE tree cleanly without mutating other trees.
   */
  function allocateNodeWithPath(treeDef, plan, targetId, progressionState = {}, options = {}) {
    const indexed = treeDef.nodesById ? treeDef : indexTree(treeDef);
    const treeSlice = plan?.trees?.[indexed.id];
    if (!treeSlice) return { ok: false, errorCode: 'missing_tree', en: 'Tree slice missing.', tr: 'Ağaç verisi eksik.' };

    const allocated = new Set(treeSlice.allocated || [indexed.startNodeId]);
    if (allocated.has(targetId)) {
      return { ok: true, changed: false, plan, added: [] };
    }

    const targetNode = indexed.nodesById.get(targetId);
    if (!targetNode) {
      return { ok: false, errorCode: 'unknown_node', en: 'Node not found.', tr: 'Düğüm bulunamadı.' };
    }

    const pathRes = findShortestPath(indexed, allocated, targetId, progressionState);
    if (!pathRes.reachable) {
      return {
        ok: false,
        errorCode: pathRes.blocker?.code || 'unreachable',
        en: pathRes.blocker?.en || 'Node cannot be allocated.',
        tr: pathRes.blocker?.tr || 'Düğüm tahsis edilemiyor.',
        reasons: pathRes.reasons || [pathRes.blocker]
      };
    }

    const poolCap = Math.min(indexed.maxPoints, Number(options.respectEarnedCap ? (plan.poolsEarned?.[indexed.id] ?? indexed.maxPoints) : indexed.maxPoints));
    const currentSpent = getAllocatedPointCount(indexed, allocated);
    if (currentSpent + pathRes.neededCost > poolCap) {
      const remaining = Math.max(0, poolCap - currentSpent);
      return {
        ok: false,
        errorCode: 'budget_exceeded',
        needed: pathRes.neededCost,
        remaining,
        en: `Insufficient Atlas points in ${indexed.name}: need ${pathRes.neededCost}, available ${remaining} (cap ${poolCap}).`,
        tr: `${indexed.nameTr || indexed.name} ağacında yeterli puan yok: gereken ${pathRes.neededCost}, kalan ${remaining} (üst sınır ${poolCap}).`
      };
    }

    const nextAllocated = [...allocated, ...pathRes.path];
    const nextOrder = [...(treeSlice.order || []), ...pathRes.path];
    const nextPlan = {
      ...plan,
      updatedAt: Date.now(),
      trees: {
        ...plan.trees,
        [indexed.id]: {
          ...treeSlice,
          allocated: nextAllocated,
          order: nextOrder
        }
      }
    };
    return { ok: true, changed: true, added: pathRes.path, plan: nextPlan };
  }

  function deallocateNode(treeDef, plan, targetId, { allowCascade = true } = {}) {
    const indexed = treeDef.nodesById ? treeDef : indexTree(treeDef);
    const treeSlice = plan?.trees?.[indexed.id];
    if (!treeSlice) return { ok: false, errorCode: 'missing_tree', en: 'Tree slice missing.', tr: 'Ağaç verisi eksik.' };
    if (targetId === indexed.startNodeId) {
      return { ok: false, errorCode: 'cannot_remove_start', en: 'Cannot deallocate the Atlas start node.', tr: 'Atlas başlangıç düğümü kaldırılamaz.' };
    }

    const allocated = new Set(treeSlice.allocated || [indexed.startNodeId]);
    if (!allocated.has(targetId)) return { ok: true, changed: false, plan, removed: [] };

    const cascade = computeRemovableCascade(indexed, allocated, targetId);
    if (cascade.cascadeRemoved.length > 1 && !allowCascade) {
      return {
        ok: false,
        errorCode: 'would_disconnect_branch',
        cascadeCount: cascade.cascadeRemoved.length - 1,
        en: `Removing this node would disconnect ${cascade.cascadeRemoved.length - 1} dependent node(s).`,
        tr: `Bu düğümü kaldırmak bağlı ${cascade.cascadeRemoved.length - 1} düğümün bağlantısını koparır.`
      };
    }

    const removeSet = new Set(cascade.cascadeRemoved);
    const nextAllocated = (treeSlice.allocated || []).filter(id => !removeSet.has(id));
    const nextOrder = (treeSlice.order || []).filter(id => !removeSet.has(id));
    const nextChoices = { ...(treeSlice.choices || {}) };
    for (const rId of removeSet) delete nextChoices[rId];

    const nextPlan = {
      ...plan,
      updatedAt: Date.now(),
      trees: {
        ...plan.trees,
        [indexed.id]: {
          ...treeSlice,
          allocated: nextAllocated,
          order: nextOrder,
          choices: nextChoices
        }
      }
    };
    return { ok: true, changed: true, removed: cascade.cascadeRemoved, plan: nextPlan };
  }

  function setNodeChoice(treeDef, plan, nodeId, choiceId) {
    const indexed = treeDef.nodesById ? treeDef : indexTree(treeDef);
    const node = indexed.nodesById.get(nodeId);
    if (!node || !Array.isArray(node.choices) || !node.choices.includes(choiceId)) {
      return { ok: false, errorCode: 'invalid_choice', en: 'Unsupported specialization choice.', tr: 'Geçersiz uzmanlık seçimi.' };
    }
    const treeSlice = plan?.trees?.[indexed.id];
    if (!treeSlice) return { ok: false, errorCode: 'missing_tree', en: 'Tree slice missing.', tr: 'Ağaç verisi eksik.' };
    return {
      ok: true,
      plan: {
        ...plan,
        updatedAt: Date.now(),
        trees: {
          ...plan.trees,
          [indexed.id]: {
            ...treeSlice,
            choices: { ...(treeSlice.choices || {}), [nodeId]: choiceId }
          }
        }
      }
    };
  }

  /**
   * Computes deterministic milestone slices (10 / 20 / 35 / 50 / Complete) for a tree.
   */
  function getMilestoneSnapshot(treeDef, treeSlice, threshold) {
    const startId = treeDef.startNodeId;
    const allocatedAll = (treeSlice?.allocated || [startId]).filter(id => id !== startId);
    const ordered = (treeSlice?.order || []).filter(id => allocatedAll.includes(id));
    for (const id of allocatedAll) {
      if (!ordered.includes(id)) ordered.push(id);
    }
    if (threshold === 'complete') {
      return new Set([startId, ...ordered]);
    }
    const count = Math.max(0, Number(threshold) || 0);
    return new Set([startId, ...ordered.slice(0, count)]);
  }

  /**
   * Diffs Current Atlas vs Planned Atlas for a specific tree.
   */
  function diffAtlasPlans(treeDef, currentPlan, targetPlan) {
    const startId = treeDef.startNodeId;
    const curSet = new Set((currentPlan?.trees?.[treeDef.id]?.allocated || [startId]).filter(id => id !== startId));
    const tgtSet = new Set((targetPlan?.trees?.[treeDef.id]?.allocated || [startId]).filter(id => id !== startId));
    const toAdd = [...tgtSet].filter(id => !curSet.has(id));
    const toRemove = [...curSet].filter(id => !tgtSet.has(id));
    const unchanged = [...curSet].filter(id => tgtSet.has(id));
    return {
      treeId: treeDef.id,
      toAdd,
      toRemove,
      unchanged,
      pointDelta: tgtSet.size - curSet.size
    };
  }

  /**
   * Imports/validates an Atlas plan JSON and performs dataset version migration check cleanly.
   */
  function importAtlasPlanJson(rawJson, dataset) {
    const ds = dataset || Dataset.buildFullDataset();
    let parsed;
    try {
      parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
    } catch {
      return { ok: false, errorCode: 'invalid_json', en: 'Invalid Atlas JSON payload.', tr: 'Geçersiz Atlas JSON verisi.' };
    }
    if (!parsed || typeof parsed !== 'object' || !parsed.trees || typeof parsed.trees !== 'object') {
      return { ok: false, errorCode: 'invalid_schema', en: 'JSON does not contain valid Atlas tree structures.', tr: 'JSON geçerli Atlas ağaç yapısı içermiyor.' };
    }

    const basePlan = createEmptyAtlasPlan(ds, String(parsed.name || 'Imported Atlas').slice(0, 80), parsed.kind === 'current' ? 'current' : 'planned');
    const migrationReport = {
      sourceDatasetVersion: parsed.datasetVersion || 'unknown',
      targetDatasetVersion: ds.manifest.datasetVersion,
      versionChanged: Boolean(parsed.datasetVersion && parsed.datasetVersion !== ds.manifest.datasetVersion),
      unknownNodesRemoved: [],
      trimmedBudgetTrees: []
    };

    for (const treeDef of ds.trees) {
      const indexed = indexTree(treeDef);
      const srcSlice = parsed.trees[treeDef.id];
      if (!srcSlice) continue;

      const earnedVal = Number(parsed.poolsEarned?.[treeDef.id]);
      if (Number.isFinite(earnedVal) && earnedVal >= 0 && earnedVal <= treeDef.maxPoints) {
        basePlan.poolsEarned[treeDef.id] = earnedVal;
      }

      const rawAllocated = Array.isArray(srcSlice.allocated) ? srcSlice.allocated : [treeDef.startNodeId];
      const validSet = new Set([treeDef.startNodeId]);
      for (const nodeId of rawAllocated) {
        if (nodeId === treeDef.startNodeId) continue;
        if (!indexed.nodesById.has(nodeId)) {
          migrationReport.unknownNodesRemoved.push({ treeId: treeDef.id, nodeId });
          continue;
        }
        if (validSet.size - 1 >= treeDef.maxPoints) {
          migrationReport.trimmedBudgetTrees.push(treeDef.id);
          continue;
        }
        validSet.add(nodeId);
      }

      basePlan.trees[treeDef.id] = {
        allocated: Array.from(validSet),
        order: Array.isArray(srcSlice.order) ? srcSlice.order.filter(id => validSet.has(id) && id !== treeDef.startNodeId) : Array.from(validSet).filter(id => id !== treeDef.startNodeId),
        choices: srcSlice.choices && typeof srcSlice.choices === 'object' ? { ...srcSlice.choices } : {},
        camera: srcSlice.camera && typeof srcSlice.camera === 'object' ? srcSlice.camera : { camX: 0, camY: -80, scale: 0.72 }
      };
    }

    return { ok: true, plan: basePlan, migrationReport };
  }

  /**
   * Computes a route preview strictly targeting the Planned Atlas plan and its budget.
   * Never mutates any plan; reports lock/disconnect/budget blockers cleanly.
   */
  function previewRouteToNode(treeDef, plannedPlan, targetId, progressionState = {}, options = {}) {
    const indexed = treeDef?.nodesById ? treeDef : indexTree(treeDef);
    const treeSlice = plannedPlan?.trees?.[indexed.id];
    if (!treeSlice) {
      return {
        canApply: false,
        alreadyAllocated: false,
        pathIds: [],
        pathNodes: [],
        neededCost: 0,
        currentSpent: 0,
        budget: 0,
        treeMaxPoints: indexed?.maxPoints || 0,
        remainingAfter: 0,
        blocker: { code: 'missing_tree', en: 'Planned tree data missing.', tr: 'Planlanan ağaç verisi eksik.' }
      };
    }

    const allocated = new Set(treeSlice.allocated || [indexed.startNodeId]);
    const budget = Math.min(
      indexed.maxPoints,
      Math.max(0, Number(options.budget ?? plannedPlan.poolsEarned?.[indexed.id] ?? indexed.maxPoints))
    );
    const currentSpent = getAllocatedPointCount(indexed, allocated);

    if (allocated.has(targetId)) {
      return {
        canApply: false,
        alreadyAllocated: true,
        pathIds: [],
        pathNodes: [],
        neededCost: 0,
        currentSpent,
        budget,
        treeMaxPoints: indexed.maxPoints,
        remainingAfter: Math.max(0, budget - currentSpent),
        blocker: null
      };
    }

    const pathRes = findShortestPath(indexed, allocated, targetId, progressionState);
    if (!pathRes.reachable) {
      return {
        canApply: false,
        alreadyAllocated: false,
        pathIds: [],
        pathNodes: [],
        neededCost: 0,
        currentSpent,
        budget,
        treeMaxPoints: indexed.maxPoints,
        remainingAfter: Math.max(0, budget - currentSpent),
        blocker: pathRes.blocker
      };
    }

    const pathNodes = pathRes.path.map(id => indexed.nodesById.get(id)).filter(Boolean);
    if (currentSpent + pathRes.neededCost > budget) {
      const remaining = Math.max(0, budget - currentSpent);
      return {
        canApply: false,
        alreadyAllocated: false,
        pathIds: pathRes.path,
        pathNodes,
        neededCost: pathRes.neededCost,
        currentSpent,
        budget,
        treeMaxPoints: indexed.maxPoints,
        remainingAfter: remaining - pathRes.neededCost,
        blocker: {
          code: 'budget_exceeded',
          en: `Route exceeds Planned Atlas budget (+${pathRes.neededCost} pts needed, ${remaining} left under ${budget} budget / ${indexed.maxPoints} cap).`,
          tr: `Rota Planlanan Atlas bütçesini aşıyor (+${pathRes.neededCost} puan gerekir, ${budget} bütçe içinde ${remaining} kaldı / üst sınır ${indexed.maxPoints}).`
        }
      };
    }

    return {
      canApply: true,
      alreadyAllocated: false,
      pathIds: pathRes.path,
      pathNodes,
      neededCost: pathRes.neededCost,
      currentSpent,
      budget,
      treeMaxPoints: indexed.maxPoints,
      remainingAfter: budget - (currentSpent + pathRes.neededCost),
      blocker: null
    };
  }

  /**
   * Computes deterministic next progression & passive recommendations without speculation.
   * Never mutates completion state when inspected.
   */
  function getNextDeterministicObjectives(dataset, progressionState = {}, currentAtlasPlan = null, plannedAtlasPlan = null) {
    const ds = dataset || Dataset.buildFullDataset();
    const completed = new Set(Array.isArray(progressionState.completedIds) ? progressionState.completedIds : ['prog_ziggurat']);
    const tierCompleted = Number(progressionState.highestWaystoneTier || 1);
    const recommendations = [];

    const MILESTONE_TARGET_MAP = {
      prog_ziggurat: { treeId: 'core', nodeId: '25703', view: 'tree' },
      prog_precursor_towers: { treeId: 'core', nodeId: '25703', view: 'tree' },
      prog_gateways: { treeId: 'core', nodeId: '25703', view: 'tree' },
      prog_enigma_chambers: { treeId: 'core', nodeId: '58273', view: 'tree' },
      prog_citadels: { treeId: 'core', nodeId: '58273', view: 'explorer' },
      prog_burning_monolith: { treeId: 'core', nodeId: '58273', view: 'tree' },
      prog_halls: { treeId: 'core', nodeId: '23554', view: 'tree' },
      prog_origin_tower: { treeId: 'core', nodeId: '23554', view: 'tree' },
      prog_abyss_boss: { treeId: 'abyss', nodeId: '63227', view: 'tree' },
      prog_breach_boss: { treeId: 'breach', nodeId: '5477', view: 'tree' },
      prog_ritual_boss: { treeId: 'ritual', nodeId: '18887', view: 'tree' },
      prog_delirium_boss: { treeId: 'delirium', nodeId: '30679', view: 'tree' },
      prog_expedition_boss: { treeId: 'expedition', nodeId: '25844', view: 'tree' }
    };

    const milestoneById = new Map((ds.progression || []).map(x => [x.id, x]));

    for (const m of (ds.progression || [])) {
      if (completed.has(m.id)) continue;
      const prereqIds = Array.isArray(m.prerequisites) ? m.prerequisites : [];
      const prereqsMet = prereqIds.every(p => completed.has(p));
      if (!prereqsMet) continue;

      const routing = MILESTONE_TARGET_MAP[m.id] || { treeId: 'core', nodeId: null, view: 'tree' };
      const prereqDetails = prereqIds.map(pid => {
        const pm = milestoneById.get(pid);
        return {
          id: pid,
          en: pm ? pm.name : pid,
          tr: pm ? (pm.nameTr || pm.name) : pid,
          met: completed.has(pid)
        };
      });
      if (m.id === 'prog_citadels' && tierCompleted < 15) {
        prereqDetails.push({
          id: 'tier_15_req',
          en: `Reach Waystone Tier 15+ (current T${tierCompleted})`,
          tr: `Waystone Tier 15+ seviyesine ulaş (mevcut T${tierCompleted})`,
          met: false
        });
      }

      recommendations.push({
        id: `obj_${m.id}`,
        milestoneId: m.id,
        stage: m.stage || 1,
        priority: m.stage <= 4 ? 'high' : 'normal',
        title: m.name,
        titleTr: m.nameTr || m.name,
        reason: m.grants,
        reasonTr: m.grantsTr || m.grants,
        reward: m.grants,
        rewardTr: m.grantsTr || m.grants,
        prerequisites: prereqDetails,
        warning: m.lossRisk,
        warningTr: m.lossRiskTr || m.lossRisk,
        targetView: routing.view,
        targetTreeId: routing.treeId,
        targetNodeId: routing.nodeId
      });
    }

    if (currentAtlasPlan && ds.trees?.length) {
      const coreTree = ds.trees.find(t => t.id === 'core');
      if (coreTree) {
        const spent = (currentAtlasPlan.trees?.core?.allocated?.length || 1) - 1;
        const earned = Number(currentAtlasPlan.poolsEarned?.core ?? 0);
        const plannedSpent = plannedAtlasPlan
          ? ((plannedAtlasPlan.trees?.core?.allocated?.length || 1) - 1)
          : spent;
        if (earned > spent) {
          recommendations.unshift({
            id: 'obj_unspent_core',
            priority: 'high',
            title: `Allocate ${earned - spent} unspent Core Atlas Point(s)`,
            titleTr: `Harcanmamış ${earned - spent} Çekirdek Atlas Puanını dağıt`,
            reason: `You have ${earned - spent} available points out of ${earned} earned Core points (Planned: ${plannedSpent}, Tree cap ${coreTree.maxPoints}).`,
            reasonTr: `Kazanılan ${earned} Çekirdek puanının ${earned - spent} adedi boşta (Planlanan: ${plannedSpent}, Üst sınır ${coreTree.maxPoints}).`,
            reward: 'Immediate Core Atlas passive scaling & tablet bonuses',
            rewardTr: 'Anında Çekirdek Atlas pasifi ve tablet bonusları',
            prerequisites: [
              { id: 'earned_core', en: `${earned} Core Atlas points recorded`, tr: `${earned} Çekirdek Atlas puanı kayıtlı`, met: true }
            ],
            warning: '',
            warningTr: '',
            targetView: 'tree',
            targetTreeId: 'core',
            targetNodeId: coreTree.startNodeId
          });
        }
      }
    }

    if (tierCompleted < 15) {
      recommendations.push({
        id: 'obj_push_t15',
        priority: 'normal',
        title: `Push Waystones from T${tierCompleted} toward T15+`,
        titleTr: `Waystone seviyesini T${tierCompleted} -> T15+ seviyesine çıkar`,
        reason: 'Citadels (Iron, Copper, Stone) and Burning Monolith require T15+ Waystones to drop Crisis Fragments.',
        reasonTr: 'Citadel\'ler ve Burning Monolith Crisis Fragment düşürmek için T15+ Waystone gerektirir.',
        reward: 'Unlocks Citadel Crisis Fragments & Lv 79+ Tablet mod gates',
        rewardTr: 'Citadel Crisis Fragmentları ve Lv 79+ Tablet mod kilitlerini açar',
        prerequisites: [
          { id: 'tier_cur', en: `Current highest tier: T${tierCompleted}`, tr: `Mevcut en yüksek tier: T${tierCompleted}`, met: true }
        ],
        warning: '',
        warningTr: '',
        targetView: 'tree',
        targetTreeId: 'core',
        targetNodeId: '25703'
      });
    }

    return recommendations;
  }

  function getTopActionableGoal(dataset, progressionState = {}, currentAtlasPlan = null, plannedAtlasPlan = null) {
    const list = getNextDeterministicObjectives(dataset, progressionState, currentAtlasPlan, plannedAtlasPlan);
    return list[0] || null;
  }

  function createUndoHistory(initialState, limit = 50) {
    let past = [];
    let present = initialState;
    let future = [];
    return {
      get current() { return present; },
      canUndo() { return past.length > 0; },
      canRedo() { return future.length > 0; },
      push(next) {
        past.push(present);
        if (past.length > limit) past.shift();
        present = next;
        future = [];
        return present;
      },
      undo() {
        if (!past.length) return present;
        future.push(present);
        present = past.pop();
        return present;
      },
      redo() {
        if (!future.length) return present;
        past.push(present);
        present = future.pop();
        return present;
      },
      reset(state) {
        past = [];
        present = state;
        future = [];
      }
    };
  }

  return {
    MILESTONE_THRESHOLDS,
    indexTree,
    createEmptyAtlasPlan,
    getAllocatedPointCount,
    checkNodePrerequisites,
    findShortestPath,
    computeRemovableCascade,
    allocateNodeWithPath,
    deallocateNode,
    setNodeChoice,
    getMilestoneSnapshot,
    diffAtlasPlans,
    importAtlasPlanJson,
    previewRouteToNode,
    getNextDeterministicObjectives,
    getTopActionableGoal,
    createUndoHistory
  };
});
