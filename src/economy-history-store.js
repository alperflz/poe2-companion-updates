(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PoeEconomyStore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const fs = require('fs');
  const path = require('path');

  function safeSlug(str) {
    return String(str || 'standard').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'standard';
  }

  function atomicWriteJson(filePath, data) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
    fs.renameSync(tmp, filePath);
  }

  function readJsonSafe(filePath, fallback) {
    try {
      if (!fs.existsSync(filePath)) return fallback;
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  function createEconomyStore(baseDir) {
    const dir = path.join(baseDir, 'economy-hub');
    const watchlistPath = path.join(dir, 'watchlist.json');

    function leagueFile(league) {
      return path.join(dir, `market-${safeSlug(league)}.json`);
    }

    function readLeagueData(league) {
      return readJsonSafe(leagueFile(league), {
        schemaVersion: 1,
        realm: 'poe2',
        league,
        lastSyncedCursor: null,
        lastSyncIso: '',
        coverageStartBucket: null,
        coverageEndBucket: null,
        ratios: { divineExalted: null, chaosExalted: null, divineChaos: null },
        ninjaSnapshot: null,
        hourlySnapshots: {}, // keyed by `${realm}|${league}|${marketPair}|${bucketTimestamp}`
        bucketRatios: {}     // keyed by bucketTimestamp -> { divineExalted, chaosExalted }
      });
    }

    /**
     * Merges hourly GGG edges strictly keyed by `realm|league|marketPair|bucketTimestamp` to prevent duplicates.
     */
    function upsertHourlyBuckets(league, buckets = [], bucketRatiosMap = {}) {
      const data = readLeagueData(league);
      data.league = league;
      let inserted = 0;
      for (const b of (buckets || [])) {
        if (!b || !Number.isFinite(b.bucketTimestamp)) continue;
        if (!data.coverageStartBucket || b.bucketTimestamp < data.coverageStartBucket) data.coverageStartBucket = b.bucketTimestamp;
        if (!data.coverageEndBucket || b.bucketTimestamp > data.coverageEndBucket) data.coverageEndBucket = b.bucketTimestamp;
        if (!data.lastSyncedCursor || b.bucketTimestamp > data.lastSyncedCursor) data.lastSyncedCursor = b.bucketTimestamp;
        if (bucketRatiosMap[b.bucketTimestamp]) data.bucketRatios[b.bucketTimestamp] = bucketRatiosMap[b.bucketTimestamp];

        for (const e of (b.edges || [])) {
          const uniqueKey = `${e.realm || 'poe2'}|${e.league}|${e.marketPair}|${e.bucketTimestamp}`;
          if (!data.hourlySnapshots[uniqueKey]) inserted++;
          data.hourlySnapshots[uniqueKey] = e;
        }
      }

      // Prune hourly buckets older than 35 days cleanly to keep disk compact
      const cutoffSec = Math.floor(Date.now() / 1000) - 35 * 86400;
      for (const k of Object.keys(data.hourlySnapshots)) {
        const edge = data.hourlySnapshots[k];
        if (!edge || edge.bucketTimestamp < cutoffSec) delete data.hourlySnapshots[k];
      }
      data.lastSyncIso = new Date().toISOString();
      atomicWriteJson(leagueFile(league), data);
      return { inserted, totalRecords: Object.keys(data.hourlySnapshots).length, data };
    }

    function saveNinjaSnapshot(league, snapshot) {
      const data = readLeagueData(league);
      data.league = league;
      data.ninjaSnapshot = snapshot;
      if (snapshot?.ratios) data.ratios = { ...data.ratios, ...snapshot.ratios };
      data.lastSyncIso = snapshot?.fetchedAt || new Date().toISOString();
      atomicWriteJson(leagueFile(league), data);
      return data;
    }

    function readWatchlist() {
      return readJsonSafe(watchlistPath, {
        schemaVersion: 1,
        favorites: [],      // [{ id, name, category, group, order }]
        groups: ['Weapon Crafting', 'Armour Crafting', 'Omens', 'Essences', 'Farming Materials', 'Gems'],
        alerts: [],         // [{ id, league, itemId, itemName, quoteCurrency, condition, threshold, cooldownMinutes, enabled, lastTriggered, lastEvaluatedCursor }]
        alertHistory: [],   // [{ id, alertId, league, itemId, itemName, message, value, triggeredAt }]
        craftingBasket: []  // [{ id, name, category, qty }]
      });
    }

    function saveWatchlist(patch) {
      const cur = readWatchlist();
      const next = {
        ...cur,
        ...(patch || {}),
        favorites: Array.isArray(patch?.favorites) ? patch.favorites : cur.favorites,
        groups: Array.isArray(patch?.groups) ? patch.groups : cur.groups,
        alerts: Array.isArray(patch?.alerts) ? patch.alerts : cur.alerts,
        alertHistory: Array.isArray(patch?.alertHistory) ? patch.alertHistory.slice(0, 120) : cur.alertHistory,
        craftingBasket: Array.isArray(patch?.craftingBasket) ? patch.craftingBasket : cur.craftingBasket
      };
      atomicWriteJson(watchlistPath, next);
      return next;
    }

    /**
     * Evaluates active price alerts ONLY when a new observation snapshot marker advances.
     * Prevents alert spam when loading cached historical snapshots.
     */
    function evaluateAlerts(league, itemsIndex = [], snapshotMarker = '', ratios = {}) {
      if (!snapshotMarker) return [];
      const wl = readWatchlist();
      const nowMs = Date.now();
      const itemMap = new Map((itemsIndex || []).map(it => [it.id, it]));
      const divEx = Number(ratios?.divineExalted) || 340;
      const chEx = Number(ratios?.chaosExalted) || 14;
      const triggeredNow = [];
      let changed = false;

      for (const al of (wl.alerts || [])) {
        if (!al.enabled || (al.league && al.league !== league)) continue;
        if (al.lastEvaluatedCursor === snapshotMarker) continue;
        al.lastEvaluatedCursor = snapshotMarker;
        changed = true;

        const cdMs = (Number(al.cooldownMinutes) || 60) * 60 * 1000;
        if (al.lastTriggered && (nowMs - Date.parse(al.lastTriggered)) < cdMs) continue;

        const item = itemMap.get(al.itemId);
        if (!item || !Number.isFinite(item.exaltedValue) || item.exaltedValue <= 0) continue;

        const valQuote = al.quoteCurrency === 'divine'
          ? (item.exaltedValue / divEx)
          : (al.quoteCurrency === 'chaos' ? (item.exaltedValue / chEx) : item.exaltedValue);

        let hit = false;
        if (al.condition === 'above' && valQuote >= Number(al.threshold)) hit = true;
        else if (al.condition === 'below' && valQuote <= Number(al.threshold)) hit = true;
        else if (al.condition === 'change_24h_pct' && Math.abs(Number(item.change24hPct) || 0) >= Number(al.threshold)) hit = true;
        else if (al.condition === 'min_volume' && (item.volumeExalted || 0) >= Number(al.threshold)) hit = true;
        else if (al.condition === 'resumed_trading' && (item.volumeExalted || 0) > 0 && item.wasPaused) hit = true;

        if (hit) {
          al.lastTriggered = new Date(nowMs).toISOString();
          const entry = {
            id: `alhist_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
            alertId: al.id,
            league,
            itemId: item.id,
            itemName: item.name,
            condition: al.condition,
            threshold: al.threshold,
            quoteCurrency: al.quoteCurrency,
            observedValue: Number(valQuote.toFixed(4)),
            triggeredAt: al.lastTriggered
          };
          wl.alertHistory.unshift(entry);
          triggeredNow.push(entry);
        }
      }

      if (changed) saveWatchlist(wl);
      return triggeredNow;
    }

    return {
      dir,
      readLeagueData,
      upsertHourlyBuckets,
      saveNinjaSnapshot,
      readWatchlist,
      saveWatchlist,
      evaluateAlerts
    };
  }

  return {
    safeSlug,
    createEconomyStore
  };
});
