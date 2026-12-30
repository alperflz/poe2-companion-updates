(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./atlas-dataset'), require('./atlas-tree-engine'));
  } else {
    root.PoeAtlasStorage = factory(root.PoeAtlasDataset, root.PoeAtlasTreeEngine);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Dataset, TreeEngine) {
  'use strict';

  const STORAGE_KEY = 'poe2-atlas-studio-v1';
  const SCHEMA_VERSION = 1;

  function createDefaultProgression() {
    return {
      setupCompleted: false,
      highestWaystoneTier: 1,
      completedIds: ['prog_ziggurat'],
      conquerorsQuestStage: 'active',
      citadelStates: {
        iron: 'undiscovered',
        copper: 'undiscovered',
        stone: 'undiscovered'
      },
      customNotes: ''
    };
  }

  function createDefaultState(dataset) {
    const ds = dataset || Dataset.buildFullDataset();
    const currentAtlas = TreeEngine.createEmptyAtlasPlan(ds, 'Current Atlas (Live)', 'current');
    const planned1 = TreeEngine.createEmptyAtlasPlan(ds, 'Balanced Core & Tablet Plan', 'planned');
    return {
      schemaVersion: SCHEMA_VERSION,
      datasetVersion: ds.manifest.datasetVersion,
      league: ds.manifest.defaultLeague || 'Conquerors of Wraeclast',
      activeView: 'overview',
      activeTreeId: 'core',
      treeComparisonMode: 'current_vs_planned',
      activeMilestone: 'complete',
      currentAtlas,
      plannedAtlases: [planned1],
      activePlannedId: planned1.id,
      editingTarget: 'planned', // 'current' | 'planned'
      buildBasis: 'current_gear', // 'current_gear' | 'target_build'
      progression: createDefaultProgression(),
      mapUserData: {
        favorites: [],
        notes: {},
        clearTimesSec: {},
        userRoutes: [] // strictly user-entered personal map graph edges; never auto-generated
      },
      tabletInventory: [],
      farmStrategies: [
        {
          id: 'strat_default_core',
          name: 'T15 Precursor Sustain & Boss',
          atlasPlanId: planned1.id,
          masterId: 'doryani',
          focusId: 'waystone_sustain',
          mapId: 'map_anomaly_standard_cluster',
          biomeId: 'ezomyte_city',
          waystoneModCount: 6,
          waystoneSampleText: '',
          tabletIds: [],
          estimatedRunCostEx: 0,
          estimatedRunCostStatus: 'unknown',
          notes: '',
          createdAt: Date.now(),
          // Prepared hooks for future Farming Tracker
          trackerStats: { runsRecorded: 0, totalCostEx: 0, realizedRevenueEx: 0, lastRunAt: null }
        }
      ],
      activeStrategyId: 'strat_default_core',
      castleSnapshotsByLeague: {}, // { [league]: Snapshot[] }
      commanderTimers: [] // manual user commander/siege timers
    };
  }

  function getMemoryFallback() {
    if (typeof localStorage === 'undefined') {
      if (!globalThis.__atlasMemoryStore) globalThis.__atlasMemoryStore = {};
      return {
        getItem: k => globalThis.__atlasMemoryStore[k] || null,
        setItem: (k, v) => { globalThis.__atlasMemoryStore[k] = String(v); }
      };
    }
    return localStorage;
  }

  function loadState(dataset, storage = getMemoryFallback()) {
    const ds = dataset || Dataset.buildFullDataset();
    const defaults = createDefaultState(ds);
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return defaults;

      const merged = {
        ...defaults,
        ...parsed,
        progression: { ...defaults.progression, ...(parsed.progression || {}) },
        mapUserData: {
          favorites: Array.isArray(parsed.mapUserData?.favorites) ? parsed.mapUserData.favorites : [],
          notes: parsed.mapUserData?.notes && typeof parsed.mapUserData.notes === 'object' ? parsed.mapUserData.notes : {},
          clearTimesSec: parsed.mapUserData?.clearTimesSec && typeof parsed.mapUserData.clearTimesSec === 'object' ? parsed.mapUserData.clearTimesSec : {},
          userRoutes: Array.isArray(parsed.mapUserData?.userRoutes) ? parsed.mapUserData.userRoutes : []
        },
        tabletInventory: Array.isArray(parsed.tabletInventory) ? parsed.tabletInventory : [],
        farmStrategies: Array.isArray(parsed.farmStrategies) && parsed.farmStrategies.length ? parsed.farmStrategies : defaults.farmStrategies,
        castleSnapshotsByLeague: parsed.castleSnapshotsByLeague && typeof parsed.castleSnapshotsByLeague === 'object' ? parsed.castleSnapshotsByLeague : {},
        commanderTimers: Array.isArray(parsed.commanderTimers) ? parsed.commanderTimers : []
      };

      // Validate active plans via migration/import sanitizer
      if (parsed.currentAtlas) {
        const resCur = TreeEngine.importAtlasPlanJson(parsed.currentAtlas, ds);
        if (resCur.ok) {
          resCur.plan.id = parsed.currentAtlas.id || defaults.currentAtlas.id;
          merged.currentAtlas = resCur.plan;
        }
      }
      if (Array.isArray(parsed.plannedAtlases) && parsed.plannedAtlases.length) {
        const migrated = [];
        for (const p of parsed.plannedAtlases) {
          const res = TreeEngine.importAtlasPlanJson(p, ds);
          if (res.ok) {
            res.plan.id = p.id || res.plan.id;
            migrated.push(res.plan);
          }
        }
        merged.plannedAtlases = migrated.length ? migrated : defaults.plannedAtlases;
      }
      if (!merged.plannedAtlases.some(p => p.id === merged.activePlannedId)) {
        merged.activePlannedId = merged.plannedAtlases[0]?.id || null;
      }
      return merged;
    } catch {
      return defaults;
    }
  }

  function saveState(state, storage = getMemoryFallback()) {
    try {
      const payload = {
        ...state,
        schemaVersion: SCHEMA_VERSION,
        savedAt: Date.now()
      };
      storage.setItem(STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Appends a Castle snapshot to the league-isolated history bucket if it differs from the latest snapshot.
   */
  function recordCastleSnapshot(state, league, summary, maxSnapshots = 120) {
    if (!league || !summary || !summary.ok) return { state, recorded: false };
    const existing = Array.isArray(state.castleSnapshotsByLeague?.[league])
      ? state.castleSnapshotsByLeague[league]
      : [];
    const latest = existing[existing.length - 1];
    if (latest && latest.signature && latest.signature === summary.signature) {
      return { state, recorded: false };
    }
    const snap = {
      capturedAt: summary.fetchedAt || Date.now(),
      league,
      signature: summary.signature,
      totalCastles: summary.totalCastles,
      totalCommanders: summary.totalCommanders,
      totalStrength: summary.totalStrength,
      factions: summary.factions,
      chokeIndices: summary.chokeIndices || [],
      castlesCompact: (summary.castles || []).map(c => ({
        index: c.index,
        faction: c.faction,
        commanders: c.commanders,
        relative_strength: c.relative_strength
      }))
    };
    const nextList = [...existing, snap].slice(-maxSnapshots);
    return {
      recorded: true,
      snapshot: snap,
      state: {
        ...state,
        castleSnapshotsByLeague: {
          ...(state.castleSnapshotsByLeague || {}),
          [league]: nextList
        }
      }
    };
  }

  return {
    STORAGE_KEY,
    SCHEMA_VERSION,
    createDefaultProgression,
    createDefaultState,
    loadState,
    saveState,
    recordCastleSnapshot
  };
});
