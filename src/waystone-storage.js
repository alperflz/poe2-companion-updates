(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PoeWaystoneStorage = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const KEYS = {
    history: 'poe2-waystone-history-v1',
    compare: 'poe2-waystone-compare-v1',
    settings: 'poe2-waystone-settings-v1',
    datasetStatus: 'poe2-waystone-dataset-v1'
  };

  function safeRead(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function safeWrite(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function loadSettings() {
    const def = {
      profileId: 'balanced',
      customWeights: { loot: 25, density: 25, monsterQuality: 15, sustain: 20, safety: 15 },
      buildMode: 'generic',
      targetBuildName: '',
      manualProfile: {
        label: 'Custom Character',
        defenseStyle: 'armour',
        chaosImmune: false,
        overcapResMargin: 20,
        curseProtected: false,
        ailmentProtected: false,
        recoveryReliant: false,
        critBased: false,
        cooldownReliant: false,
        comfortTier: 15
      },
      scope: 'waystone', // 'waystone' | 'full_setup'
      setup: {
        atlasNotableIds: ['valuable_paths', 'pathkeepers'],
        smallPackNodes: 4,
        smallRarityNodes: 3,
        tablets: [],
        liquidEmotionId: ''
      }
    };
    const saved = safeRead(KEYS.settings, null);
    if (!saved || typeof saved !== 'object') return def;
    return {
      ...def,
      ...saved,
      customWeights: { ...def.customWeights, ...(saved.customWeights || {}) },
      manualProfile: { ...def.manualProfile, ...(saved.manualProfile || {}) },
      setup: { ...def.setup, ...(saved.setup || {}) }
    };
  }

  function saveSettings(settings) {
    return safeWrite(KEYS.settings, settings);
  }

  function loadHistory() {
    const arr = safeRead(KEYS.history, []);
    return Array.isArray(arr) ? arr : [];
  }

  function pushHistory(analysis) {
    if (!analysis?.parsed?.rawText) return loadHistory();
    const list = loadHistory();
    const rawTrimmed = analysis.parsed.rawText.trim();
    const entry = {
      id: 'ws_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      savedAt: Date.now(),
      title: analysis.parsed.displayPrimaryTitle,
      subtitle: analysis.parsed.displaySecondaryTitle,
      tier: analysis.parsed.tier,
      rarity: analysis.parsed.rarity,
      corrupted: analysis.parsed.corrupted,
      unidentified: analysis.parsed.unidentified,
      profileId: analysis.profile?.id || 'balanced',
      scores: analysis.scores,
      verdict: analysis.recommendation?.action || '',
      rawText: rawTrimmed
    };
    const filtered = list.filter(x => x.rawText !== rawTrimmed);
    const updated = [entry, ...filtered].slice(0, 60);
    safeWrite(KEYS.history, updated);
    return updated;
  }

  function deleteHistoryItem(id) {
    const updated = loadHistory().filter(x => x.id !== id);
    safeWrite(KEYS.history, updated);
    return updated;
  }

  function clearHistory() {
    safeWrite(KEYS.history, []);
    return [];
  }

  function loadCompareList() {
    const arr = safeRead(KEYS.compare, []);
    return Array.isArray(arr) ? arr : [];
  }

  function addToCompare(analysis) {
    if (!analysis?.parsed?.rawText) return loadCompareList();
    const list = loadCompareList();
    const rawTrimmed = analysis.parsed.rawText.trim();
    if (list.some(x => x.rawText === rawTrimmed)) return list;
    const item = {
      id: 'cmp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      addedAt: Date.now(),
      title: analysis.parsed.displayPrimaryTitle,
      subtitle: analysis.parsed.displaySecondaryTitle,
      tier: analysis.parsed.tier,
      rawText: rawTrimmed
    };
    const updated = [item, ...list].slice(0, 6);
    safeWrite(KEYS.compare, updated);
    return updated;
  }

  function removeCompareItem(id) {
    const updated = loadCompareList().filter(x => x.id !== id);
    safeWrite(KEYS.compare, updated);
    return updated;
  }

  function clearCompareList() {
    safeWrite(KEYS.compare, []);
    return [];
  }

  return {
    loadSettings,
    saveSettings,
    loadHistory,
    pushHistory,
    deleteHistoryItem,
    clearHistory,
    loadCompareList,
    addToCompare,
    removeCompareItem,
    clearCompareList
  };
});
