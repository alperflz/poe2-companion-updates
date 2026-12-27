(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require);
  else root.PoePassiveTreeData = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function (nodeRequire) {
  'use strict';

  const DEFAULT_ACTS = [
    { level: 1, questPoints: 0 },
    { level: 16, questPoints: 4 },
    { level: 33, questPoints: 8 },
    { level: 46, questPoints: 12 },
    { level: 54, questPoints: 16 },
    { level: 61, questPoints: 20 },
    { level: 65, questPoints: 24 }
  ];

  const MAX_ASCENDANCY_POINTS = 8;

  function loadBundledRawDataset() {
    if (typeof nodeRequire !== 'function') {
      throw new Error('Bundled dataset loader is only available in Node/Electron main process.');
    }
    const fs = nodeRequire('node:fs');
    const path = nodeRequire('node:path');
    const zlib = nodeRequire('node:zlib');
    const gzPath = path.join(__dirname, '..', 'assets', 'tree-data-1_0.json.gz');
    const raw = zlib.gunzipSync(fs.readFileSync(gzPath)).toString('utf8');
    return JSON.parse(raw);
  }

  function classifyNodeType(n) {
    if (n.isOnlyImage) return 'onlyImage';
    if (Array.isArray(n.classesStart) && n.classesStart.length) return 'classStart';
    if (n.isAscendancyStart) return 'ascStart';
    if (n.isJewelSocket || n.containJewelSocket) return 'jewelSocket';
    if (n.isKeystone) return 'keystone';
    if (n.isMultipleChoiceVariant) return 'choiceVariant';
    if (n.isMultipleChoice) return 'choiceParent';
    if (n.isMultipleChoiceOption) return 'choiceOption';
    if (n.isNotable) return 'notable';
    if (n.isAttribute) return 'attribute';
    return 'small';
  }

  function computeNodePosition(node, grp, constants) {
    if (!grp) return { x: 0, y: 0, angle: 0 };
    const orbit = Number(node.orbit || 0);
    const orbitIdx = Number(node.orbitIndex || 0);
    const angles = constants?.orbitAnglesByOrbit?.[orbit] || [];
    const angle = angles[orbitIdx] ?? 0;
    const radius = constants?.orbitRadii?.[orbit] ?? 0;
    const x = Number(grp.x || 0) + Math.sin(angle) * radius;
    const y = Number(grp.y || 0) - Math.cos(angle) * radius;
    return { x, y, angle };
  }

  /**
   * Build an immutable, indexed passive tree runtime model from raw tree.json dataset.
   */
  function buildTreeIndex(raw) {
    if (!raw || typeof raw !== 'object' || !raw.nodes || !raw.groups || !raw.constants) {
      throw new Error('Invalid passive tree dataset: missing nodes, groups, or constants.');
    }

    const meta = raw.meta ? { ...raw.meta } : {
      gameVersion: 'PoE 2',
      treeVersion: '1_0',
      schemaVersion: 1,
      source: 'unknown'
    };

    const rawNodes = raw.nodes;
    const groups = raw.groups;
    const constants = raw.constants;

    // Canonical node -> group lookup (PoB2 tree.json uses 0-based `groups` keys vs 1-based `node.group`)
    const groupByNodeId = new Map();
    for (const [gKey, grp] of Object.entries(groups)) {
      if (!grp || !Array.isArray(grp.nodes)) continue;
      for (const nid of grp.nodes) {
        groupByNodeId.set(String(nid), { groupKey: gKey, group: grp });
      }
    }
    const resolveGroup = (nodeId, rawGroupId) => {
      const hit = groupByNodeId.get(String(nodeId));
      if (hit) return hit;
      const g1 = groups[String(rawGroupId)];
      if (g1 && (!g1.nodes || g1.nodes.includes(Number(nodeId)))) return { groupKey: String(rawGroupId), group: g1 };
      const g0 = groups[String(Number(rawGroupId) - 1)];
      if (g0) return { groupKey: String(Number(rawGroupId) - 1), group: g0 };
      return g1 ? { groupKey: String(rawGroupId), group: g1 } : null;
    };

    const nodes = new Map();
    const edges = [];
    const edgeSeen = new Set();
    const issues = { duplicateIds: [], missingConnectionTargets: [], unknownClassStarts: [] };

    const classByName = new Map();
    const classByIntegerId = new Map();
    const classStartByName = new Map();
    const ascByName = new Map();
    const ascByInternalId = new Map();
    const ascStartByName = new Map();

    // Index nodes and positions
    for (const [keyId, n] of Object.entries(rawNodes)) {
      const id = String(n.skill ?? keyId);
      if (nodes.has(id)) {
        issues.duplicateIds.push(id);
        continue;
      }
      const grpEntry = resolveGroup(id, n.group);
      const pos = computeNodePosition(n, grpEntry?.group, constants);
      const nodeType = classifyNodeType(n);
      const stats = Array.isArray(n.stats) ? n.stats.slice() : [];
      const options = Array.isArray(n.options) ? n.options.map(o => ({ ...o })) : [];

      const recipe = Array.isArray(n.recipe) ? n.recipe.slice() : [];
      const stringId = String(n.stringId || '');
      const searchParts = [
        n.name || '',
        nodeType,
        n.ascendancyName || '',
        ...recipe,
        ...stats,
        ...options.flatMap(o => [o.name || '', ...(Array.isArray(o.stats) ? o.stats : [])]),
        ...(Array.isArray(n.classesStart) ? n.classesStart : [])
      ];

      const rec = {
        id,
        skill: n.skill ?? Number(id),
        name: String(n.name || ''),
        type: nodeType,
        group: grpEntry?.groupKey ?? (n.group ?? null),
        orbit: Number(n.orbit || 0),
        orbitIndex: Number(n.orbitIndex || 0),
        x: pos.x,
        y: pos.y,
        angle: pos.angle,
        stats,
        recipe,
        stringId,
        flavourText: n.flavourText || '',
        icon: n.icon || '',
        ascendancyName: n.ascendancyName || '',
        isAnointOnly: /^DeliriumAnoint_/i.test(stringId),
        isNotable: Boolean(n.isNotable),
        isKeystone: Boolean(n.isKeystone),
        isJewelSocket: Boolean(n.isJewelSocket || n.containJewelSocket),
        isAscendancyStart: Boolean(n.isAscendancyStart),
        isAttribute: Boolean(n.isAttribute),
        isSwitchable: Boolean(n.isSwitchable),
        isMultipleChoice: Boolean(n.isMultipleChoice),
        isMultipleChoiceOption: Boolean(n.isMultipleChoiceOption),
        isMultipleChoiceVariant: Boolean(n.isMultipleChoiceVariant),
        isOnlyWeaponSet: Boolean(n.isOnlyWeaponSet),
        isFreeAllocate: Boolean(n.isFreeAllocate),
        isQuestReward: Boolean(n.isQuestReward),
        isOnlyImage: Boolean(n.isOnlyImage),
        noRadius: Boolean(n.noRadius),
        unlockConstraint: n.unlockConstraint ? { ...n.unlockConstraint } : null,
        variantRequirement: n.variantRequirement ? { ...n.variantRequirement } : null,
        classesStart: Array.isArray(n.classesStart) ? n.classesStart.slice() : null,
        options,
        rawConnections: Array.isArray(n.connections) ? n.connections.map(c => ({ id: String(c.id), orbit: Number(c.orbit || 0) })) : [],
        neighbors: [],
        searchText: searchParts.join(' ').toLowerCase()
      };
      nodes.set(id, rec);

      if (rec.classesStart) {
        for (const clsName of rec.classesStart) {
          classStartByName.set(String(clsName).toLowerCase(), id);
        }
      }
      if (rec.isAscendancyStart && rec.ascendancyName) {
        ascStartByName.set(rec.ascendancyName.toLowerCase(), id);
      }
    }

    // Build bidirectional adjacency and edge list cleanly
    for (const node of nodes.values()) {
      for (const conn of node.rawConnections) {
        const other = nodes.get(conn.id);
        if (!other) {
          issues.missingConnectionTargets.push({ from: node.id, to: conn.id });
          continue;
        }
        if (node.id === other.id || node.type === 'onlyImage' || other.type === 'onlyImage') continue;

        if (!node.neighbors.includes(other.id)) node.neighbors.push(other.id);
        if (!other.neighbors.includes(node.id)) other.neighbors.push(node.id);

        if (node.ascendancyName !== other.ascendancyName) continue;
        if (node.type === 'classStart' || other.type === 'classStart') continue;

        const a = node.id < other.id ? node.id : other.id;
        const b = node.id < other.id ? other.id : node.id;
        const edgeKey = `${a}:${b}`;
        if (edgeSeen.has(edgeKey)) continue;
        edgeSeen.add(edgeKey);

        const isCurved = conn.orbit !== 0 && node.group === other.group && node.orbit === other.orbit;
        const radius = isCurved ? (constants.orbitRadii?.[node.orbit] || 0) : 0;
        const grp = isCurved && node.group !== null ? groups[String(node.group)] : null;

        edges.push({
          from: node.id,
          to: other.id,
          a,
          b,
          ascendancyName: node.ascendancyName || '',
          isCurved: Boolean(isCurved && grp && radius > 0),
          orbit: conn.orbit,
          cx: grp ? grp.x : 0,
          cy: grp ? grp.y : 0,
          radius
        });
      }
    }

    // Also record classStart & ascStart visual spokes for start-adjacent rendering if helpful
    const classes = (Array.isArray(raw.classes) ? raw.classes : []).map((cls, idx) => {
      const startNodeId = classStartByName.get(String(cls.name || '').toLowerCase()) || null;
      if (!startNodeId) issues.unknownClassStarts.push(cls.name);
      const ascendancies = (Array.isArray(cls.ascendancies) ? cls.ascendancies : []).map((asc, aIdx) => {
        const ascName = asc.id || asc.name;
        const ascStartNodeId = ascStartByName.get(String(ascName || '').toLowerCase()) || null;
        const rec = {
          index: aIdx + 1,
          id: asc.id || asc.name,
          name: asc.name || asc.id,
          internalId: asc.internalId || '',
          startNodeId: ascStartNodeId,
          className: cls.name
        };
        if (ascName) ascByName.set(ascName.toLowerCase(), { className: cls.name, classIntegerId: cls.integerId, ...rec });
        if (asc.internalId) ascByInternalId.set(asc.internalId, { className: cls.name, classIntegerId: cls.integerId, ...rec });
        return rec;
      });
      const clsRec = {
        index: idx,
        name: cls.name,
        integerId: cls.integerId,
        startNodeId,
        ascendancies
      };
      classByName.set(String(cls.name || '').toLowerCase(), clsRec);
      if (cls.integerId !== undefined && cls.integerId !== null) classByIntegerId.set(Number(cls.integerId), clsRec);
      return clsRec;
    });

    // Ascendancy group centers for clean UI anchoring
    // Ascendancy group centers & Main Tree tight bounds for clean camera/minimap scaling
    const ascendancyGroups = new Map();
    let mainMinX = Infinity, mainMaxX = -Infinity, mainMinY = Infinity, mainMaxY = -Infinity;
    for (const node of nodes.values()) {
      if (node.type === 'onlyImage') continue;
      if (node.neighbors.length === 0 && node.type !== 'classStart' && node.type !== 'ascStart') {
        node.isAnointOnly = node.isAnointOnly || Boolean(node.recipe?.length);
      }
      if (!node.ascendancyName) {
        if (node.x < mainMinX) mainMinX = node.x;
        if (node.x > mainMaxX) mainMaxX = node.x;
        if (node.y < mainMinY) mainMinY = node.y;
        if (node.y > mainMaxY) mainMaxY = node.y;
        continue;
      }
      if (!ascendancyGroups.has(node.ascendancyName)) {
        ascendancyGroups.set(node.ascendancyName, { minX: node.x, maxX: node.x, minY: node.y, maxY: node.y, nodeIds: [] });
      }
      const box = ascendancyGroups.get(node.ascendancyName);
      if (node.x < box.minX) box.minX = node.x;
      if (node.x > box.maxX) box.maxX = node.x;
      if (node.y < box.minY) box.minY = node.y;
      if (node.y > box.maxY) box.maxY = node.y;
      box.nodeIds.push(node.id);
    }

    const jewelSockets = [];
    for (const node of nodes.values()) {
      if (node.isJewelSocket) jewelSockets.push(node.id);
    }

    const mainBounds = Number.isFinite(mainMinX)
      ? { minX: mainMinX - 350, maxX: mainMaxX + 350, minY: mainMinY - 350, maxY: mainMaxY + 350 }
      : { minX: -13200, maxX: 13200, minY: -13200, maxY: 13200 };

    return {
      meta,
      bounds: { minX: Number(raw.min_x || -24500), maxX: Number(raw.max_x || 24500), minY: Number(raw.min_y || -24500), maxY: Number(raw.max_y || 24500) },
      mainBounds,
      constants,
      acts: DEFAULT_ACTS,
      maxAscendancyPoints: MAX_ASCENDANCY_POINTS,
      classes,
      classByName,
      classByIntegerId,
      ascByName,
      ascByInternalId,
      ascendancyGroups,
      jewelSockets,
      nodes,
      edges,
      issues
    };
  }

  let bundledIndex = null;
  function getBundledTree() {
    if (bundledIndex) return bundledIndex;
    bundledIndex = buildTreeIndex(loadBundledRawDataset());
    return bundledIndex;
  }

  function validateDatasetIntegrity(treeIndex) {
    const t = treeIndex;
    return {
      ok: Boolean(
        t &&
        t.nodes instanceof Map &&
        t.nodes.size > 0 &&
        t.edges.length > 0 &&
        t.issues.duplicateIds.length === 0 &&
        t.issues.unknownClassStarts.length === 0
      ),
      nodeCount: t?.nodes?.size || 0,
      edgeCount: t?.edges?.length || 0,
      duplicateCount: t?.issues?.duplicateIds?.length || 0,
      missingEdgeTargetCount: t?.issues?.missingConnectionTargets?.length || 0,
      unknownClassStarts: t?.issues?.unknownClassStarts || [],
      meta: t?.meta || null
    };
  }

  return {
    DEFAULT_ACTS,
    MAX_ASCENDANCY_POINTS,
    loadBundledRawDataset,
    buildTreeIndex,
    getBundledTree,
    validateDatasetIntegrity
  };
});
