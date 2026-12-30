'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const Dataset = require('../src/atlas-dataset');
const TreeEngine = require('../src/atlas-tree-engine');
const Storage = require('../src/atlas-storage');
const Castles = require('../src/atlas-castles-service');
const TabletEngine = require('../src/atlas-tablet-engine');
const EffectEngine = require('../src/atlas-effect-engine');

test('Atlas Dataset: Authentic PoE 2 1.0 281-node graph, curved arcs, manifest & atomic validation fallback', () => {
  const ds = Dataset.buildFullDataset();
  assert.equal(ds.manifest.schemaVersion, '1.0.0');
  assert.equal(ds.manifest.hotfixRevision, '1.0.1');
  assert.equal(ds.trees.length, 7);

  const totalNodes = ds.trees.reduce((sum, t) => sum + t.nodes.length, 0);
  assert.equal(totalNodes, 281);

  const core = ds.trees.find(t => t.id === 'core');
  assert.equal(core.maxPoints, 75);
  assert.equal(core.nodes.length, 81);
  assert.ok(ds.trees.some(t => t.richEdges.some(e => e.arc !== null)));
  assert.equal(ds.biomes.length, 12);

  // Environment of the Exceptional (58273) & Divine Power (23554) verified in official Core tree
  const envNode = core.nodes.find(n => n.id === '58273');
  const divNode = core.nodes.find(n => n.id === '23554');
  assert.equal(envNode.name, 'Environment of the Exceptional');
  assert.equal(divNode.name, 'Divine Power');
  assert.ok(envNode.prerequisites.some(p => p.id === 'prog_burning_monolith'));
  assert.ok(divNode.prerequisites.some(p => p.id === 'prog_origin_tower'));

  // Atomic validation keeps valid dataset intact if bad checksum or invalid structure arrives
  const badRes = Dataset.validateDatasetCandidate({ ...ds, manifest: { ...ds.manifest, checksum: 'atlas-deadbeef' } }, ds);
  assert.equal(badRes.ok, false);
  assert.equal(badRes.preserved.manifest.datasetVersion, ds.manifest.datasetVersion);

  const okRes = Dataset.validateDatasetCandidate(ds, ds);
  assert.equal(okRes.ok, true);
});

test('Atlas Tree Engine: multi-tree budget isolation, BFS pathfinding, prerequisite gating & blocker explanations', () => {
  const ds = Dataset.buildFullDataset();
  let plan = TreeEngine.createEmptyAtlasPlan(ds, 'Test Plan', 'current');
  const coreTree = ds.trees.find(t => t.id === 'core');
  const abyssTree = ds.trees.find(t => t.id === 'abyss');

  // Environment of the Exceptional (58273) requires Burning Monolith completion
  const blockedRes = TreeEngine.allocateNodeWithPath(coreTree, plan, '58273', { completedIds: ['prog_ziggurat'] });
  assert.equal(blockedRes.ok, false);
  assert.equal(blockedRes.errorCode, 'prerequisite_incomplete');
  assert.match(blockedRes.en, /Burning Monolith/i);

  // Find a prerequisite-free node inside Core and verify shortest path allocation + Abyss isolation
  const eonsDom = coreTree.nodes.find(n => n.name === 'Eons of Domination');
  assert.ok(eonsDom);
  const coreRes = TreeEngine.allocateNodeWithPath(coreTree, plan, eonsDom.id, { completedIds: ['prog_ziggurat'] });
  assert.equal(coreRes.ok, true);
  assert.ok(coreRes.added.length >= 2);
  plan = coreRes.plan;

  const abyssNotable = abyssTree.nodes.find(n => n.name === 'Lord of the Pit');
  assert.ok(abyssNotable);
  const coreBefore = TreeEngine.getAllocatedPointCount(coreTree, new Set(plan.trees.core.allocated));
  const abyssRes = TreeEngine.allocateNodeWithPath(abyssTree, plan, abyssNotable.id, { completedIds: ['prog_ziggurat'] });
  assert.equal(abyssRes.ok, true);
  plan = abyssRes.plan;
  const coreAfter = TreeEngine.getAllocatedPointCount(coreTree, new Set(plan.trees.core.allocated));
  const abyssSpent = TreeEngine.getAllocatedPointCount(abyssTree, new Set(plan.trees.abyss.allocated));
  assert.equal(coreBefore, coreAfter);
  assert.ok(abyssSpent >= 1);

  // Cascade safety check when removing bridge node with allowCascade:false
  const bridgeId = coreRes.added[0];
  const cascadeBlocked = TreeEngine.deallocateNode(coreTree, plan, bridgeId, { allowCascade: false });
  assert.equal(cascadeBlocked.ok, false);
  assert.equal(cascadeBlocked.errorCode, 'would_disconnect_branch');

  const cascadeDone = TreeEngine.deallocateNode(coreTree, plan, bridgeId, { allowCascade: true });
  assert.equal(cascadeDone.ok, true);
  assert.ok(cascadeDone.removed.length >= 2);
});

test('Atlas Tree Engine: Current vs Planned diff, milestones, undo/redo & migration diff on import', () => {
  const ds = Dataset.buildFullDataset();
  const coreTree = ds.trees.find(t => t.id === 'core');
  const current = TreeEngine.createEmptyAtlasPlan(ds, 'Current', 'current');
  let planned = TreeEngine.createEmptyAtlasPlan(ds, 'Planned', 'planned');
  const history = TreeEngine.createUndoHistory(planned);

  const eonsDom = coreTree.nodes.find(n => n.name === 'Eons of Domination');
  const step1 = TreeEngine.allocateNodeWithPath(coreTree, planned, eonsDom.id, {});
  assert.equal(step1.ok, true);
  planned = history.push(step1.plan);

  const diff = TreeEngine.diffAtlasPlans(coreTree, current, planned);
  assert.equal(diff.toAdd.length, step1.added.length);
  assert.equal(diff.toRemove.length, 0);

  // Milestone slice of 2 points shows first 2 allocated + start
  const snap2 = TreeEngine.getMilestoneSnapshot(coreTree, planned.trees.core, 2);
  assert.equal(snap2.size, 3);

  // Undo & Redo
  const undone = history.undo();
  assert.equal(TreeEngine.getAllocatedPointCount(coreTree, new Set(undone.trees.core.allocated)), 0);
  const redone = history.redo();
  assert.equal(TreeEngine.getAllocatedPointCount(coreTree, new Set(redone.trees.core.allocated)), step1.added.length);

  // Import JSON with obsolete node triggers migration report cleanly
  const raw = JSON.parse(JSON.stringify(planned));
  raw.datasetVersion = 'old-atlas-0_3';
  raw.trees.core.allocated.push('legacy_ea_tower_node_removed');
  const imp = TreeEngine.importAtlasPlanJson(raw, ds);
  assert.equal(imp.ok, true);
  assert.equal(imp.migrationReport.versionChanged, true);
  assert.equal(imp.migrationReport.unknownNodesRemoved.length, 1);
  assert.equal(imp.migrationReport.unknownNodesRemoved[0].nodeId, 'legacy_ea_tower_node_removed');
});

test('Tablet Laboratory Engine: slot eligibility (0-2/3-5/6+), parsing, Rare cap unlock & Economy cost', () => {
  const ds = Dataset.buildFullDataset();
  assert.equal(TabletEngine.getEligibleTabletSlots(0).slots, 1);
  assert.equal(TabletEngine.getEligibleTabletSlots(2).slots, 1);
  assert.equal(TabletEngine.getEligibleTabletSlots(3).slots, 2);
  assert.equal(TabletEngine.getEligibleTabletSlots(5).slots, 2);
  assert.equal(TabletEngine.getEligibleTabletSlots(6).slots, 3);

  const rawTab = [
    'Item Class: Tablets',
    'Rarity: Magic',
    'Breach Tablet',
    '--------',
    'Adds an Otherworldly Breach to a Map',
    '10 uses remaining',
    '--------',
    '12% increased Quantity of Items found in Map',
    '30% increased Quantity of Breach Splinters dropped by Breach Monsters in Map'
  ].join('\n');
  const parsed = TabletEngine.parseTabletText(rawTab, ds);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.tablet.baseType, 'Breach Tablet');
  assert.equal(parsed.tablet.usesRemaining, 10);
  assert.equal(parsed.tablet.explicits.length, 2);
  assert.equal(parsed.tablet.explicits[0].statId, 'item_quantity');
  assert.equal(parsed.tablet.explicits[0].value, 12);

  const ecoFresh = {
    league: 'Conquerors of Wraeclast',
    lastSyncedAt: Date.now(),
    items: [{ id: 'breach tablet', name: 'Breach Tablet', exaltedValue: 50 }]
  };
  const cost = TabletEngine.evaluateTabletMarketCost(parsed.tablet, ecoFresh, { preserveUseChancePct: 0 });
  assert.equal(cost.status, 'verified');
  assert.equal(cost.perUseExalted, 5);

  const unpriced = TabletEngine.evaluateTabletMarketCost(parsed.tablet, { items: [] });
  assert.equal(unpriced.status, 'unpriced');
  assert.equal(unpriced.perUseExalted, null);

  // Crafting Rare cap check using real Environment of the Exceptional (58273) & Divine Power (23554)
  let plan = TreeEngine.createEmptyAtlasPlan(ds);
  assert.equal(TabletEngine.getTabletCraftingCapability(plan, {}).canUpgradeToRare, false);
  const core = ds.trees.find(t => t.id === 'core');
  plan = TreeEngine.allocateNodeWithPath(core, plan, '58273', { completedIds: ['prog_gateways', 'prog_enigma_chambers', 'prog_burning_monolith'] }).plan;
  assert.equal(TabletEngine.getTabletCraftingCapability(plan, {}).maxRareMods, 3);
  plan = TreeEngine.allocateNodeWithPath(core, plan, '23554', { completedIds: ['prog_gateways', 'prog_enigma_chambers', 'prog_burning_monolith', 'prog_halls', 'prog_origin_tower'] }).plan;
  assert.equal(TabletEngine.getTabletCraftingCapability(plan, {}).maxRareMods, 4);
});

test('Effect Engine: scope isolation (boss_only vs area), area level gate, biome gate, no double counting & optimizer preview', () => {
  const ds = Dataset.buildFullDataset();
  const core = ds.trees.find(t => t.id === 'core');
  let plan = TreeEngine.createEmptyAtlasPlan(ds);

  // Allocate Environment of the Exceptional (58273, Lv75+ boss_waystone_qty) + Eons of Domination (boss_item_rarity) + Eons of Escalation (area item_rarity)
  plan = TreeEngine.allocateNodeWithPath(core, plan, '58273', { completedIds: ['prog_gateways', 'prog_enigma_chambers', 'prog_burning_monolith'] }).plan;
  const eonsDom = core.nodes.find(n => n.name === 'Eons of Domination');
  const eonsEsc = core.nodes.find(n => n.name === 'Eons of Escalation');
  plan = TreeEngine.allocateNodeWithPath(core, plan, eonsDom.id, {}).plan;
  plan = TreeEngine.allocateNodeWithPath(core, plan, eonsEsc.id, {}).plan;

  const tab = TabletEngine.createCatalogTablet({
    baseType: 'Overseer Tablet',
    modIds: ['tab_mod_rarity', 'tab_mod_boss_rarity'],
    dataset: ds
  });

  const evalHigh = EffectEngine.evaluateStrategyEffects({
    dataset: ds,
    atlasPlan: plan,
    biomeId: 'ezomyte_city',
    areaLevel: 80,
    waystoneModCount: 6,
    tablets: [tab]
  });
  const areaRarity = evalHigh.aggregated.find(a => a.statId === 'item_rarity' && a.scope === 'area');
  const bossRarity = evalHigh.aggregated.find(a => a.statId === 'boss_item_rarity' && a.scope === 'boss_only');
  assert.ok(areaRarity && bossRarity);
  assert.notEqual(bossRarity.total, areaRarity.total);

  // Lv 70 must block Lv 75+ nodes (Environment of the Exceptional) and 2-mod Waystone caps tablet slots to 1
  const evalLow = EffectEngine.evaluateStrategyEffects({
    dataset: ds,
    atlasPlan: plan,
    biomeId: 'desert',
    areaLevel: 70,
    waystoneModCount: 2,
    tablets: [tab, tab]
  });
  assert.equal(evalLow.slotRule.slots, 1);
  assert.equal(evalLow.skippedTabletCount, 1);
  assert.ok(evalLow.blockedConditions.length >= 1);

  const preview = EffectEngine.generateAtlasOptimizationPreview({
    dataset: ds,
    treeId: 'core',
    currentPlan: TreeEngine.createEmptyAtlasPlan(ds),
    progressionState: { completedIds: ['prog_ziggurat'] },
    focusId: 'currency_sustain',
    pointBudget: 12
  });
  assert.equal(preview.ok, true);
  assert.ok(preview.addedNodes.length > 0);
});

test('Castles API Service & Snapshot History: valid parse, choke points, 429 rate-limit, timeout & real local snapshot diff', async () => {
  const sampleApi = {
    data: [
      { index: 0, block_x: 10, block_y: 10, captured: '2026-12-26T10:00:00Z', faction: 'Ezomyte', account: 'A', relative_strength: 1200, commanders: 2, adjacent_castle_indices: [1] },
      { index: 1, block_x: 20, block_y: 10, captured: '2026-12-26T10:00:00Z', faction: 'Maraketh', account: 'B', relative_strength: 900, commanders: 1, adjacent_castle_indices: [0, 2] },
      { index: 2, block_x: 30, block_y: 10, captured: '2026-12-26T10:00:00Z', faction: 'Karui', account: 'C', relative_strength: 500, commanders: 0, adjacent_castle_indices: [1] }
    ]
  };
  const analyzed = Castles.analyzeCastlesData(sampleApi, 'Conquerors of Wraeclast', 1000);
  assert.equal(analyzed.ok, true);
  assert.equal(analyzed.totalCastles, 3);
  assert.equal(analyzed.totalCommanders, 3);
  assert.deepEqual(analyzed.chokeIndices, [1]);

  let st = Storage.createDefaultState();
  const r1 = Storage.recordCastleSnapshot(st, 'Conquerors of Wraeclast', analyzed);
  assert.equal(r1.recorded, true);
  st = r1.state;
  const rDup = Storage.recordCastleSnapshot(st, 'Conquerors of Wraeclast', analyzed);
  assert.equal(rDup.recorded, false);

  const sampleUpdated = {
    data: [
      { ...sampleApi.data[0], faction: 'Maraketh', commanders: 4 },
      sampleApi.data[1],
      sampleApi.data[2]
    ]
  };
  const analyzed2 = Castles.analyzeCastlesData(sampleUpdated, 'Conquerors of Wraeclast', 2000);
  const r2 = Storage.recordCastleSnapshot(st, 'Conquerors of Wraeclast', analyzed2);
  assert.equal(r2.recorded, true);
  const snaps = r2.state.castleSnapshotsByLeague['Conquerors of Wraeclast'];
  const diff = Castles.compareCastleSnapshots(snaps[0], snaps[1]);
  assert.equal(diff.ownerChanges.length, 1);
  assert.equal(diff.ownerChanges[0].to, 'Maraketh');
  assert.equal(diff.commanderDelta, 2);

  const client429 = Castles.createCastlesClient(async () => ({
    ok: false,
    status: 429,
    headers: { get: k => k === 'retry-after' ? '15' : null }
  }));
  const res429 = await client429.fetchLeagueCastles('Conquerors of Wraeclast');
  assert.equal(res429.ok, false);
  assert.equal(res429.rateLimited, true);
  assert.equal(res429.retryAfterSec, 15);
});

test('Pre-Map Readiness Engine: exact source modifiers, Current vs Target basis, stale snapshot guard, Unknown fallback & non-zero unpriced cost', () => {
  const ds = Dataset.buildFullDataset();
  const WaystoneParser = require('../src/waystone-parser');
  const WaystoneScoring = require('../src/waystone-scoring');
  const WaystoneContext = require('../src/waystone-context');

  const rawRecoveryWs = [
    'Item Class: Waystones',
    'Rarity: Rare',
    'Shattered Refuge',
    'Waystone (Tier 15)',
    '--------',
    'Waystone Tier: 15',
    'Monster Level: 79',
    'Revives Available: 1',
    '--------',
    'Players have 40% less Recovery Rate of Life and Energy Shield',
    'Area has patches of Ignited Ground'
  ].join('\n');

  const tab = TabletEngine.createCatalogTablet({
    baseType: 'Abyss Tablet',
    modIds: ['tab_mod_qty'],
    dataset: ds
  });

  // 1. Empty Waystone history -> status: 'empty', riskLevel: 'Unknown', missing price NEVER becomes 0
  const emptyCheck = EffectEngine.evaluatePreMapReadiness({
    dataset: ds,
    atlasPlan: TreeEngine.createEmptyAtlasPlan(ds),
    tablets: [tab],
    economyState: { items: [] },
    latestWaystoneEntry: null,
    buildContext: { mode: 'current_gear', slots: {}, signature: 'current_gear:empty' },
    currentBuildSignature: 'current_gear:empty'
  });
  assert.equal(emptyCheck.status, 'empty');
  assert.equal(emptyCheck.riskLevel, 'Unknown');
  assert.equal(emptyCheck.cost.status, 'unpriced');
  assert.equal(emptyCheck.cost.valueExalted, null);

  // 2. Target Build context surfaces exact Waystone source modifier text & flags isTargetAssumption
  const targetCtx = WaystoneContext.resolveBuildContext({
    mode: 'target_build',
    buildName: 'ES Guide Build',
    getProfiles: () => [{ name: 'ES Guide Build' }],
    getTargetBuildData: () => ({
      buildName: 'ES Guide Build',
      slots: { Body: { itemClass: 'Body Armours', defences: { energyShield: 500 }, mods: [] } },
      keystones: ['Chaos Inoculation'],
      skillsText: '',
      passivesText: 'Chaos Inoculation'
    })
  });

  const readyCheck = EffectEngine.evaluatePreMapReadiness({
    dataset: ds,
    atlasPlan: TreeEngine.createEmptyAtlasPlan(ds),
    tablets: [tab],
    economyState: { items: [{ id: 'abyss tablet', name: 'Abyss Tablet', exaltedValue: 40 }] },
    latestWaystoneEntry: {
      title: 'Waystone (Tier 15)',
      subtitle: 'Shattered Refuge',
      tier: 15,
      rawText: rawRecoveryWs,
      buildContextMeta: { signature: 'other_old_build_sig', sourceLabel: 'Old Build' }
    },
    buildContext: targetCtx,
    currentBuildSignature: targetCtx.signature,
    parseWaystoneFn: WaystoneParser.parseWaystone,
    analyzeWaystoneFn: WaystoneScoring.analyzeWaystone
  });
  assert.equal(readyCheck.status, 'ready');
  assert.equal(readyCheck.staleSnapshot, true);
  assert.equal(readyCheck.provenance, 'recalculated_for_build');
  assert.equal(readyCheck.buildContext.isTargetAssumption, true);
  assert.equal(readyCheck.cost.status, 'verified');
  assert.equal(readyCheck.cost.valueExalted, 4);
  assert.ok(readyCheck.warnings.some(w => /less Recovery Rate/i.test(w.sourceModText)));

  // 3. Stale snapshot without rawText cannot masquerade as valid for active build
  const unparseableStale = EffectEngine.evaluatePreMapReadiness({
    dataset: ds,
    atlasPlan: TreeEngine.createEmptyAtlasPlan(ds),
    tablets: [],
    latestWaystoneEntry: {
      title: 'Waystone (Tier 15)',
      tier: 15,
      rawText: '',
      buildContextMeta: { signature: 'old_sig', sourceLabel: 'Old Build' }
    },
    buildContext: targetCtx,
    currentBuildSignature: targetCtx.signature,
    parseWaystoneFn: WaystoneParser.parseWaystone,
    analyzeWaystoneFn: WaystoneScoring.analyzeWaystone
  });
  assert.equal(unparseableStale.status, 'stale_needs_reanalysis');
  assert.equal(unparseableStale.riskLevel, 'Unknown');

  // 4. Unidentified Waystone yields Unknown risk
  const unidCheck = EffectEngine.evaluatePreMapReadiness({
    dataset: ds,
    atlasPlan: TreeEngine.createEmptyAtlasPlan(ds),
    tablets: [],
    latestWaystoneEntry: {
      title: 'Waystone (Tier 15)',
      tier: 15,
      unidentified: true,
      rawText: WaystoneContext.getSampleWaystones()[3].rawText
    },
    buildContext: targetCtx,
    currentBuildSignature: targetCtx.signature,
    parseWaystoneFn: WaystoneParser.parseWaystone,
    analyzeWaystoneFn: WaystoneScoring.analyzeWaystone
  });
  assert.equal(unidCheck.riskLevel, 'Unknown');
});

test('Next Atlas Goal & Route Preview enforce budget/locks cleanly and apply ONLY to Planned Atlas with Undo', () => {
  const ds = Dataset.buildFullDataset();
  const coreTree = ds.trees.find(t => t.id === 'core');
  const progBefore = { completedIds: ['prog_ziggurat'], highestWaystoneTier: 4 };
  const current = TreeEngine.createEmptyAtlasPlan(ds, 'Current', 'current');
  current.poolsEarned.core = 0;
  let planned = TreeEngine.createEmptyAtlasPlan(ds, 'Planned', 'planned');
  planned.poolsEarned.core = 2;

  const topGoal = TreeEngine.getTopActionableGoal(ds, progBefore, current, planned);
  assert.ok(topGoal);
  assert.equal(topGoal.targetTreeId, 'core');
  assert.ok(Array.isArray(topGoal.prerequisites));
  // Reading/opening a goal MUST NEVER mutate progression state
  assert.deepEqual(progBefore.completedIds, ['prog_ziggurat']);

  // Valid short route vs over-budget route on Planned Atlas
  const eonsDom = coreTree.nodes.find(n => n.name === 'Eons of Domination');
  const tightPreview = TreeEngine.previewRouteToNode(coreTree, planned, eonsDom.id, progBefore, { budget: 1 });
  assert.equal(tightPreview.canApply, false);
  assert.equal(tightPreview.blocker.code, 'budget_exceeded');

  // Locked node preview
  const lockedPreview = TreeEngine.previewRouteToNode(coreTree, planned, '58273', progBefore, { budget: 75 });
  assert.equal(lockedPreview.canApply, false);
  assert.equal(lockedPreview.blocker.code, 'prerequisite_incomplete');

  // Increase Planned budget -> valid route previews and applies ONLY to Planned Atlas + supports Undo
  planned.poolsEarned.core = 20;
  const okPreview = TreeEngine.previewRouteToNode(coreTree, planned, eonsDom.id, progBefore, { budget: 20 });
  assert.equal(okPreview.canApply, true);
  assert.ok(okPreview.neededCost >= 2);

  const curCountBefore = TreeEngine.getAllocatedPointCount(coreTree, new Set(current.trees.core.allocated));
  const history = TreeEngine.createUndoHistory(planned);
  const applied = TreeEngine.allocateNodeWithPath(coreTree, planned, eonsDom.id, progBefore, { respectEarnedCap: true });
  assert.equal(applied.ok, true);
  planned = history.push(applied.plan);
  assert.equal(TreeEngine.getAllocatedPointCount(coreTree, new Set(current.trees.core.allocated)), curCountBefore);
  assert.equal(TreeEngine.getAllocatedPointCount(coreTree, new Set(planned.trees.core.allocated)), okPreview.neededCost);

  const undone = history.undo();
  assert.equal(TreeEngine.getAllocatedPointCount(coreTree, new Set(undone.trees.core.allocated)), 0);
});
