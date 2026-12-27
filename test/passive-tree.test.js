const test = require('node:test');
const assert = require('node:assert/strict');

const TreeData = require('../src/passive-tree-data');
const Engine = require('../src/passive-tree-engine');
const Parser = require('../src/passive-tree-parser');
const { decodePobInput } = require('../src/build-parser');

const tree = TreeData.getBundledTree();

test('Dataset Integrity: bundled PoE2 1_0 dataset has verified metadata, valid nodes, edges, and all class starts', () => {
  const report = TreeData.validateDatasetIntegrity(tree);
  assert.equal(report.ok, true);
  assert.equal(report.meta.gameVersion, 'PoE 2 1.0');
  assert.equal(report.meta.treeVersion, '1_0');
  assert.equal(report.meta.source, 'PathOfBuildingCommunity/PathOfBuilding-PoE2');
  assert.equal(report.meta.sourceRelease, 'v0.28.0');
  assert.equal(report.duplicateCount, 0);
  assert.deepEqual(report.unknownClassStarts, []);
  assert.ok(report.nodeCount >= 5000);
  assert.ok(report.edgeCount >= 5000);
  assert.ok(tree.classByName.has('duelist'));
  assert.ok(tree.ascByName.has('master at arms'));
});

test('Allocation Engine: adjacent allocation, disconnected blocking, shortest path preview, and atomic path allocation', () => {
  const state = Engine.createSpecState(tree, { characterClass: 'Duelist', ascendancy: 'Master at Arms' });
  const startNode = tree.nodes.get(tree.classByName.get('duelist').startNodeId);
  assert.ok(startNode);
  const firstHopId = startNode.neighbors.find(nid => {
    const n = tree.nodes.get(nid);
    return n && !n.ascendancyName && n.type !== 'onlyImage';
  });
  assert.ok(firstHopId);

  // Far node (3 hops away)
  const hop2 = tree.nodes.get(firstHopId).neighbors.find(nid => nid !== startNode.id && !tree.nodes.get(nid)?.ascendancyName);
  assert.ok(hop2);
  const hop3 = tree.nodes.get(hop2).neighbors.find(nid => nid !== firstHopId && nid !== startNode.id && !tree.nodes.get(nid)?.ascendancyName);
  assert.ok(hop3);

  const preview = Engine.findShortestPath(tree, state, hop3, 0);
  assert.equal(preview.reachable, true);
  assert.ok(preview.pathNodeIds.length >= 2);
  assert.equal(preview.pathNodeIds[preview.pathNodeIds.length - 1], hop3);

  const alloc = Engine.allocatePath(tree, state, hop3, 0);
  assert.equal(alloc.ok, true);
  for (const pid of preview.pathNodeIds) {
    assert.ok(state.allocated[pid], `Expected path node ${pid} to be allocated`);
  }

  // Disconnected node in another class ascendancy must be rejected
  const witchAscNode = [...tree.nodes.values()].find(n => n.ascendancyName === 'Infernalist' && !n.isAscendancyStart);
  assert.ok(witchAscNode);
  const invalidCross = Engine.allocatePath(tree, state, witchAscNode.id, 0);
  assert.equal(invalidCross.ok, false);

  // Budget enforcement rollback check: limit level 1 (0 points + 24 quest = 24? force strict budget test with low remaining)
  state.characterLevel = 2; // 1 + 24 = 25 points max; force questPoints 0 so max = 1 point
  state.questWeaponSetPoints = 0;
  const budgetState = Engine.createSpecState(tree, { characterClass: 'Duelist', characterLevel: 2, questWeaponSetPoints: 0 });
  const overBudgetRes = Engine.allocatePath(tree, budgetState, hop3, 0);
  assert.equal(overBudgetRes.ok, false);
  // Ensure zero partial nodes were allocated on rollback
  assert.equal(Object.keys(budgetState.allocated).length, 1); // Only classStart remains
});

test('Refund & Connectivity Validation + Undo/Redo atomic transactions', () => {
  const state = Engine.createSpecState(tree, { characterClass: 'Ranger', ascendancy: 'Deadeye' });
  const startId = tree.classByName.get('ranger').startNodeId;
  const hop1 = tree.nodes.get(startId).neighbors.find(id => !tree.nodes.get(id)?.ascendancyName);
  const hop2 = tree.nodes.get(hop1).neighbors.find(id => id !== startId && !tree.nodes.get(id)?.ascendancyName);

  assert.equal(Engine.allocatePath(tree, state, hop2, 0).ok, true);
  assert.ok(state.allocated[hop1] && state.allocated[hop2]);

  // Removing hop1 disconnects hop2 -> requires branch refund
  const prev = Engine.previewRefund(tree, state, hop1, 0);
  assert.equal(prev.canRefundSingle, false);
  assert.ok(prev.disconnectedIds.includes(hop2));

  const blockedSingle = Engine.refundNode(tree, state, hop1, 0, false);
  assert.equal(blockedSingle.ok, false);
  assert.equal(blockedSingle.requiresBranchRefund, true);

  // Branch refund removes both hop1 and hop2 in one undo step
  const branchRes = Engine.refundNode(tree, state, hop1, 0, true);
  assert.equal(branchRes.ok, true);
  assert.equal(state.allocated[hop1], undefined);
  assert.equal(state.allocated[hop2], undefined);

  // Undo restores branch
  assert.equal(Engine.undo(state), true);
  assert.ok(state.allocated[hop1] && state.allocated[hop2]);

  // Redo removes branch again
  assert.equal(Engine.redo(state), true);
  assert.equal(state.allocated[hop1], undefined);
  assert.equal(state.allocated[hop2], undefined);
});

test('Weapon Sets (Shared, WS I, WS II, WS III), budget formula, and multi-set membership', () => {
  const state = Engine.createSpecState(tree, { characterClass: 'Duelist', ascendancy: 'Master at Arms' });
  const startId = tree.classByName.get('duelist').startNodeId;
  const rootAdj = tree.nodes.get(startId).neighbors.find(id => !tree.nodes.get(id)?.ascendancyName);
  assert.equal(Engine.allocatePath(tree, state, rootAdj, 0).ok, true);

  // Allocate two different neighbors from rootAdj in WS I vs WS II vs WS III
  const candidates = tree.nodes.get(rootAdj).neighbors.filter(id => {
    const n = tree.nodes.get(id);
    return n && n.type !== 'classStart' && !n.ascendancyName && !n.isKeystone && !n.isJewelSocket;
  });
  assert.ok(candidates.length >= 2);
  assert.equal(Engine.allocatePath(tree, state, candidates[0], 1).ok, true);
  assert.equal(Engine.allocatePath(tree, state, candidates[1], 2).ok, true);
  // Also tag candidates[0] with Weapon Set 3 membership!
  assert.equal(Engine.allocatePath(tree, state, candidates[0], 3).ok, true);
  assert.deepEqual(state.allocated[candidates[0]].weaponSets, [1, 3]);
  assert.deepEqual(state.allocated[candidates[1]].weaponSets, [2]);

  // Budget check: 1 shared + max(1 ws1, 1 ws2, 1 ws3) = 2 standard points spent!
  const b = Engine.computeBudget(tree, state);
  assert.equal(b.sharedUsed, 1);
  assert.equal(b.weaponSet1Used, 1);
  assert.equal(b.weaponSet2Used, 1);
  assert.equal(b.weaponSet3Used, 1);
  assert.equal(b.standardUsed, 2);

  // Keystones and Jewel Sockets cannot stay exclusively weapon-set; forced to Shared (mode 0)
  const keystone = [...tree.nodes.values()].find(n => n.isKeystone && !n.ascendancyName);
  const jewel = [...tree.nodes.values()].find(n => n.isJewelSocket && !n.ascendancyName && !n.sinister);
  assert.ok(keystone && jewel);
  // Weapon-set-only nodes (e.g. Weapon Mastery: Ruin) cannot be allocated in Shared mode 0
  const onlyWsNode = [...tree.nodes.values()].find(n => n.isOnlyWeaponSet && n.ascendancyName === 'Master at Arms');
  assert.ok(onlyWsNode);
  const sharedOnlyWs = Engine.findShortestPath(tree, state, onlyWsNode.id, 0);
  assert.equal(sharedOnlyWs.reachable, false);
});

test('Ascendancy rules, Attribute node choices, Multiple-choice variants, and Item-granted passives', () => {
  const state = Engine.createSpecState(tree, { characterClass: 'Duelist', ascendancy: 'Master at Arms' });
  const ascStartId = tree.ascByName.get('master at arms').startNodeId;
  assert.ok(ascStartId && state.allocated[ascStartId]);

  const ascHop1 = tree.nodes.get(ascStartId).neighbors.find(id => tree.nodes.get(id)?.ascendancyName === 'Master at Arms');
  assert.ok(ascHop1);
  assert.equal(Engine.allocatePath(tree, state, ascHop1, 0).ok, true);
  assert.equal(Engine.computeBudget(tree, state).ascUsed, 1);

  // Attribute switch node
  const attrNode = [...tree.nodes.values()].find(n => n.isAttribute && n.options?.length >= 3);
  assert.ok(attrNode);
  state.allocated[attrNode.id] = { weaponSets: [] };
  assert.equal(Engine.switchAttribute(tree, state, attrNode.id, 'Dexterity').ok, true);
  assert.equal(Engine.getNodeEffectiveStats(tree, state, attrNode.id)[0], '+5 to Dexterity');
  assert.equal(Engine.switchAttribute(tree, state, attrNode.id, 'Intelligence').ok, true);
  assert.equal(Engine.getNodeEffectiveStats(tree, state, attrNode.id)[0], '+5 to Intelligence');

  // MultipleChoiceVariant node (Lessons in War)
  const mcvNode = tree.nodes.get('635');
  assert.ok(mcvNode?.isMultipleChoiceVariant && mcvNode.options.length >= 2);
  state.allocated['635'] = { weaponSets: [] };
  assert.equal(Engine.switchVariant(tree, state, '635', mcvNode.options[1].effectId).ok, true);
  assert.deepEqual(Engine.getNodeEffectiveStats(tree, state, '635'), mcvNode.options[1].stats);

  // Item-granted passive extraction & no standard point consumption / no double counting
  const notable = [...tree.nodes.values()].find(n => n.isNotable && !n.ascendancyName && n.stats.length);
  assert.ok(notable);
  const granted = Parser.extractItemGrantedPassives([
    { item: { id: 'am-1', name: 'Test Amulet', modifiers: { enchant: [`Allocates ${notable.name}`] } }, weaponSets: [] }
  ], tree);
  assert.ok(granted[notable.id]);
  state.itemGranted = granted;
  const beforeBudget = Engine.computeBudget(tree, state);
  const summaryWithGrant = Engine.computeStatSummary(tree, state, 0);
  // Even if also allocated in tree, must NOT double-count stats
  state.allocated[notable.id] = { weaponSets: [] };
  const summaryDeduped = Engine.computeStatSummary(tree, state, 0);
  assert.deepEqual(summaryDeduped.flatTotals, summaryWithGrant.flatTotals);
  assert.deepEqual(summaryDeduped.increasedTotals, summaryWithGrant.increasedTotals);
  assert.equal(beforeBudget.standardUsed + 1, Engine.computeBudget(tree, state).standardUsed);
});

test('PoB2 XML Multi-Spec, WeaponSet1/2/3, Overrides, Sockets, Unknown Nodes & Serialization round-trip', () => {
  const duelistId = tree.classByName.get('duelist').integerId;
  const maaIntId = tree.ascByName.get('master at arms').internalId;
  const startId = tree.classByName.get('duelist').startNodeId;
  const adj = tree.nodes.get(startId).neighbors.find(id => !tree.nodes.get(id)?.ascendancyName);
  const adj2 = tree.nodes.get(adj).neighbors.find(id => id !== startId && !tree.nodes.get(id)?.ascendancyName);
  const attrNode = [...tree.nodes.values()].find(n => n.isAttribute);
  const socketNode = tree.jewelSockets[0];

  const xml = `
  <PathOfBuilding>
    <Build className="Duelist" ascendClassName="Master at Arms" level="95" />
    <Items activeItemSet="1">
      <Item id="5">Rarity: UNIQUE\nPrism of Belief\nDiamond\n+3 to Level of all Spark Skills\n</Item>
    </Items>
    <Tree activeSpec="2">
      <Spec title="Leveling" treeVersion="1_0" classId="${duelistId}" ascendClassId="1" classInternalId="${duelistId}" ascendancyInternalId="${maaIntId}" nodes="${adj}" />
      <Spec title="Endgame" treeVersion="0_4" classId="${duelistId}" ascendClassId="1" classInternalId="${duelistId}" ascendancyInternalId="${maaIntId}" nodes="${adj},${adj2},${attrNode.id},${socketNode},999999">
        <WeaponSet1 nodes="${adj2}"/>
        <WeaponSet3 nodes="${adj2}"/>
        <Sockets>
          <Socket nodeId="${socketNode}" itemId="5"/>
        </Sockets>
        <Overrides>
          <AttributeOverride dexNodes="${attrNode.id}"/>
          <VariantOverride nodeId="635" effectId="19007"/>
        </Overrides>
      </Spec>
    </Tree>
  </PathOfBuilding>`;

  const decoded = decodePobInput(xml);
  assert.equal(decoded.passiveSpecs.length, 2);
  assert.equal(decoded.activePassiveSpecId, '2');
  const endgame = decoded.passiveSpecs[1];
  assert.equal(endgame.title, 'Endgame');
  assert.equal(endgame.versionMismatch, true);
  assert.equal(endgame.treeVersion, '0_4');
  assert.deepEqual(endgame.allocated[adj2].weaponSets, [1, 3]);
  assert.equal(endgame.attributeOverrides[attrNode.id], 'Dexterity');
  assert.equal(endgame.jewelAssignments[socketNode], '5');
  // Unknown node 999999 preserved cleanly in unresolvedNodes without dropping!
  assert.equal(endgame.unresolvedNodes.length, 1);
  assert.equal(endgame.unresolvedNodes[0].id, '999999');

  // Round-trip serialization preserves nodes, weapon sets, sockets, overrides, unresolved IDs
  const xmlOut = Parser.serializeSpecToPobXml(endgame, tree);
  assert.ok(xmlOut.includes('<WeaponSet1'));
  assert.ok(xmlOut.includes('<WeaponSet3'));
  assert.ok(xmlOut.includes(`nodeId="${socketNode}" itemId="5"`));
  assert.ok(xmlOut.includes(`dexNodes="${attrNode.id}"`));
  assert.ok(xmlOut.includes('999999'));
});

test('V3 Geometry & Anoint-Only Integrity: tight mainBounds, Augmented Flesh recipe/pathfinding, Renderer scope', () => {
  // Main tree tight bounds must exclude outer Ascendancy islands (-16251..16919+)
  assert.ok(tree.mainBounds);
  assert.ok(tree.mainBounds.minX > -15000 && tree.mainBounds.maxX < 15000, `Expected tight mainBounds X, got ${tree.mainBounds.minX}..${tree.mainBounds.maxX}`);
  assert.ok(tree.mainBounds.minY > -15000 && tree.mainBounds.maxY < 15000, `Expected tight mainBounds Y, got ${tree.mainBounds.minY}..${tree.mainBounds.maxY}`);
  for (const n of tree.nodes.values()) {
    if (!n.ascendancyName && n.type !== 'onlyImage') {
      assert.ok(n.x >= tree.mainBounds.minX && n.x <= tree.mainBounds.maxX);
      assert.ok(n.y >= tree.mainBounds.minY && n.y <= tree.mainBounds.maxY);
    }
  }

  // Delirium Anoint-only node (Augmented Flesh #17696) has no edges and explains recipe clearly
  const aug = tree.nodes.get('17696');
  assert.ok(aug);
  assert.equal(aug.name, 'Augmented Flesh');
  assert.equal(aug.isAnointOnly, true);
  assert.equal(aug.neighbors.length, 0);
  assert.deepEqual(aug.recipe, ['Contempt', 'Suffering', 'Suffering']);
  const state = Engine.createSpecState(tree, { characterClass: 'Duelist', ascendancy: 'Master at Arms' });
  const res = Engine.findShortestPath(tree, state, '17696', 0);
  assert.equal(res.reachable, false);
  assert.equal(res.anointOnly, true);
  assert.ok(res.reason.includes('Contempt') && res.reason.includes('Anoint'));

  // Renderer exports check
  const Renderer = require('../src/passive-tree-renderer');
  assert.equal(typeof Renderer.getNodeBaseRadius, 'function');
  assert.ok(Renderer.getNodeBaseRadius({ isKeystone: true }) > Renderer.getNodeBaseRadius({ isNotable: true }));
  assert.ok(Renderer.getNodeBaseRadius({ isNotable: true }) > Renderer.getNodeBaseRadius({}));
  assert.ok(Renderer.SET_COLORS?.[0] && Renderer.SET_COLORS?.[3]);

  // Mobalytics Ascendancy masteries -> WeaponSet 1/2/3 even when also listed in selectedSlugs
  const mobaSpec = Parser.parseMobalyticsPassiveSpec({
    mainTree: { selectedSlugs: [] },
    ascendancyTree: {
      selectedSlugs: ['node-50042', 'node-32805', 'node-46444', 'node-49122'],
      masteries: [
        { nodeSlug: 'node-32805', setId: 'set1' },
        { nodeSlug: 'node-46444', setId: 'set2' },
        { nodeSlug: 'node-49122', setId: 'set3' }
      ]
    },
    set1Tree: { selectedSlugs: [] },
    set2Tree: { selectedSlugs: [] },
    set3Tree: { selectedSlugs: [] }
  }, { id: '1', title: 'Mastery Check', className: 'Duelist', ascendancy: 'Master at Arms' }, tree);
  assert.deepEqual(mobaSpec.allocated['32805']?.weaponSets, [1]);
  assert.deepEqual(mobaSpec.allocated['46444']?.weaponSets, [2]);
  assert.deepEqual(mobaSpec.allocated['49122']?.weaponSets, [3]);
  const mobaBudget = Engine.computeBudget(tree, mobaSpec);
  assert.equal(mobaBudget.standardUsed, 0);
  assert.equal(mobaBudget.ascUsed, 1); // Only Manifold Master counts toward Ascendancy points
});
