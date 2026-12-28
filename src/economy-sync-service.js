(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./economy-market-registry'),
      require('./economy-provider-ggg'),
      require('./economy-provider-ninja'),
      require('./economy-price-engine'),
      require('./economy-history-store')
    );
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Registry, Ggg, Ninja, PriceEngine, Store) {
  'use strict';

  function createEconomyService({ userDataDir, defaultLeague = 'Conquerors of Wraeclast', craftingData = null, onNotify = null } = {}) {
    const store = Store.createEconomyStore(userDataDir);
    let cachedStaticIndex = null;
    let cachedLeagues = { ts: 0, list: [] };
    const cachedItemDetails = new Map(); // `${league}|${type}|${id}` -> { ts, payload }
    const lastNinjaFetchByLeague = new Map();
    let syncAbortController = null;
    let syncStatus = { running: false, progress: 0, message: '', lastError: '' };

    async function ensureStaticIndex() {
      if (cachedStaticIndex) return cachedStaticIndex;
      try {
        const res = await Ggg.fetchStaticRegistry();
        cachedStaticIndex = res.staticIndex;
        return cachedStaticIndex;
      } catch {
        return Registry.buildStaticIndex([]);
      }
    }

    async function getLeagues(force = false) {
      if (!force && cachedLeagues.list.length && Date.now() - cachedLeagues.ts < 60 * 60 * 1000) {
        return cachedLeagues.list;
      }
      try {
        const list = await Ninja.fetchLeagues();
        if (list.length) {
          cachedLeagues = { ts: Date.now(), list };
          return list;
        }
      } catch {}
      return cachedLeagues.list.length ? cachedLeagues.list : [
        { name: defaultLeague, displayName: defaultLeague, hardcore: false, indexed: true },
        { name: `HC ${defaultLeague}`, displayName: `HC ${defaultLeague}`, hardcore: true, indexed: false },
        { name: 'Standard', displayName: 'Standard', hardcore: false, indexed: false },
        { name: 'Hardcore', displayName: 'Hardcore', hardcore: true, indexed: false }
      ];
    }

    /**
     * Builds unified, league-isolated normalized market state from GGG hourly snapshots + poe.ninja overview.
     */
    function buildUnifiedLeagueView(league) {
      const data = store.readLeagueData(league);
      const allHourlyEdges = Object.values(data.hourlySnapshots || {}).filter(e => e.league === league);

      // Find latest closed bucket timestamp present in local cache
      const bucketTsList = [...new Set(allHourlyEdges.map(e => e.bucketTimestamp))].sort((a, b) => a - b);
      const latestBucketTs = bucketTsList.length ? bucketTsList[bucketTsList.length - 1] : null;
      const latestEdges = latestBucketTs ? allHourlyEdges.filter(e => e.bucketTimestamp === latestBucketTs) : [];

      const gggRatios = latestEdges.length ? PriceEngine.resolveBaseRatesFromGggEdges(latestEdges) : null;
      const gggPricesMap = latestEdges.length && gggRatios?.divineExalted
        ? PriceEngine.computeGggItemPrices(latestEdges, gggRatios)
        : new Map();

      const ninjaItems = data.ninjaSnapshot?.items || [];
      const ninjaRatios = data.ninjaSnapshot?.ratios || null;

      const effectiveRatios = {
        divineExalted: gggRatios?.divineExalted || ninjaRatios?.divineExalted || data.ratios?.divineExalted || null,
        chaosExalted: gggRatios?.chaosExalted || ninjaRatios?.chaosExalted || data.ratios?.chaosExalted || null,
        divineChaos: gggRatios?.divineChaos || ninjaRatios?.divineChaos || data.ratios?.divineChaos || null,
        primarySource: gggRatios?.divineExalted ? 'GGG Official Currency Exchange (Hourly Aggregate)'
          : (ninjaRatios?.divineExalted ? 'poe.ninja PoE 2 Exchange' : 'Offline Cache / Unavailable')
      };

      // Index hourly series per item ID cleanly from GGG buckets
      const gggSeriesByBase = new Map();
      for (const bTs of bucketTsList) {
        const bEdges = allHourlyEdges.filter(e => e.bucketTimestamp === bTs);
        const bRatio = data.bucketRatios?.[bTs] || PriceEngine.resolveBaseRatesFromGggEdges(bEdges);
        const bPrices = bRatio?.divineExalted ? PriceEngine.computeGggItemPrices(bEdges, bRatio) : new Map();
        for (const [itemId, pInfo] of bPrices.entries()) {
          if (!gggSeriesByBase.has(itemId)) gggSeriesByBase.set(itemId, []);
          gggSeriesByBase.get(itemId).push({
            tsMs: bTs * 1000,
            bucketTimestamp: bTs,
            price: pInfo.exaltedValue,
            priceInDivine: bRatio.divineExalted ? pInfo.exaltedValue / bRatio.divineExalted : null,
            priceInChaos: bRatio.chaosExalted ? pInfo.exaltedValue / bRatio.chaosExalted : null,
            volumeExalted: pInfo.volumeExalted,
            zeroVolume: pInfo.volumeExalted <= 0
          });
        }
      }

      const mergedById = new Map();
      const mergedByNormName = new Map();
      const nowMs = Date.now();
      const lastUpdatedMs = data.lastSyncIso ? Date.parse(data.lastSyncIso) : 0;
      const isStale = !lastUpdatedMs || (nowMs - lastUpdatedMs) > PriceEngine.STALE_AGE_MS;

      const gggPricesByNorm = new Map();
      for (const [gid, gInfo] of gggPricesMap.entries()) {
        gggPricesByNorm.set(Registry.normAlphaKey(gid), gInfo);
        const sBase = gInfo.pairs?.[0]?.baseName;
        if (sBase) gggPricesByNorm.set(Registry.normAlphaKey(sBase), gInfo);
      }

      const findStaticAsset = (id, name, metaPath = '') => {
        if (!cachedStaticIndex) return null;
        return cachedStaticIndex.byId?.get(id)
          || cachedStaticIndex.byName?.get(String(name || '').toLowerCase())
          || cachedStaticIndex.byNormName?.get(Registry.normAlphaKey(name))
          || cachedStaticIndex.byNormName?.get(Registry.normAlphaKey(id))
          || (metaPath ? cachedStaticIndex.byLeaf?.get(Registry.normAlphaKey(String(metaPath).split('/').pop() || '')) : null)
          || null;
      };

      // Seed from poe.ninja rich 13-category catalogue first
      for (const n of ninjaItems) {
        const nk = Registry.normAlphaKey(n.name);
        const gggNow = gggPricesMap.get(n.id) || gggPricesByNorm.get(nk);
        const gggHist = gggSeriesByBase.get(n.id) || gggSeriesByBase.get(gggNow?.pairs?.[0]?.baseId) || [];
        const exVal = gggNow?.exaltedValue || n.exaltedValue;
        const divVal = effectiveRatios.divineExalted && exVal ? exVal / effectiveRatios.divineExalted : n.divineValue;
        const volEx = gggNow ? Math.max(gggNow.volumeExalted, n.volumeExalted || 0) : (n.volumeExalted || 0);

        // Compute true 1h/24h from GGG hourly series; convert poe.ninja cumulative sparkline to true day-over-day % delta (never < -100%)
        const c1h = gggHist.length >= 2 && exVal
          ? PriceEngine.computePriceChange({ currentPrice: exVal, series: gggHist, windowMs: 3600 * 1000, nowMs: latestBucketTs * 1000, toleranceMs: 2 * 3600 * 1000 })
          : { available: false, pctDelta: null, netDelta: null };
        let c24h = { available: false, pctDelta: null, netDelta: null };
        if (gggHist.length >= 2 && exVal) {
          c24h = PriceEngine.computePriceChange({ currentPrice: exVal, series: gggHist, windowMs: 24 * 3600 * 1000, nowMs: latestBucketTs * 1000, toleranceMs: 6 * 3600 * 1000 });
        } else if (Array.isArray(n.sparkline7d) && n.sparkline7d.length >= 2) {
          const prevFactor = 1 + (Number(n.sparkline7d[n.sparkline7d.length - 2]) / 100);
          const lastFactor = 1 + (Number(n.sparkline7d[n.sparkline7d.length - 1]) / 100);
          if (Number.isFinite(prevFactor) && prevFactor > 0.001 && Number.isFinite(lastFactor) && lastFactor >= 0) {
            const relPct = Math.max(-99.9, Math.min(9999, ((lastFactor / prevFactor) - 1) * 100));
            c24h = { available: true, pctDelta: Number(relPct.toFixed(2)), netDelta: null, estimatedFromDailySparkline: true };
          }
        }

        const spark = n.sparkline7d?.length ? n.sparkline7d : [];
        let volSpread = null;
        if (spark.length >= 2) {
          volSpread = Number((Math.max(...spark) - Math.min(...spark)).toFixed(2));
        }

        const staticRec = findStaticAsset(n.id, n.name);
        const key = `${n.category}:${n.id}`;
        const rec = {
          id: n.id,
          key,
          detailsId: n.detailsId || n.id,
          ninjaType: n.ninjaType,
          name: n.name,
          category: n.category,
          image: n.image || staticRec?.image || '',
          fallbackImage: staticRec?.image || '',
          exaltedValue: exVal,
          divineValue: divVal,
          chaosValue: effectiveRatios.chaosExalted && exVal ? exVal / effectiveRatios.chaosExalted : null,
          volumeExalted: volEx,
          volumePrimaryDivine: effectiveRatios.divineExalted ? volEx / effectiveRatios.divineExalted : (n.volumePrimaryDivine || 0),
          rateKind: gggNow ? gggNow.rateKind : 'listing_aggregate_ninja',
          provider: gggNow ? 'ggg_currency_exchange' : 'poe_ninja_exchange',
          lowVolume: volEx < PriceEngine.LOW_VOLUME_EXALTED_THRESHOLD,
          stale: isStale,
          change1hPct: c1h.available ? Number(c1h.pctDelta.toFixed(2)) : null,
          change24hPct: c24h.available ? Number(c24h.pctDelta.toFixed(2)) : null,
          change7dPct: n.change7dPct,
          sparkline7d: spark,
          volatilityPct: volSpread,
          newlyObserved: !n.sparkline7d?.length && gggHist.length <= 1,
          observedBuckets: gggHist.length,
          lastObservedIso: latestBucketTs ? new Date(latestBucketTs * 1000).toISOString() : (n.fetchedAt || data.lastSyncIso),
          hasGggHourly: gggHist.length > 0
        };
        mergedById.set(key, rec);
        if (nk) mergedByNormName.set(nk, rec);
      }

      // Include any GGG-discovered items not yet in poe.ninja categories cleanly (deduped by apostrophe/case-stripped key)
      for (const [itemId, gggInfo] of gggPricesMap.entries()) {
        const sampleEdge = gggInfo.pairs[0];
        const rawName = sampleEdge?.baseName || itemId;
        const normNameKey = Registry.normAlphaKey(rawName);
        const normIdKey = Registry.normAlphaKey(itemId);
        const already = mergedByNormName.has(normNameKey)
          || mergedByNormName.has(normIdKey)
          || [...mergedById.values()].some(x => x.id === itemId || Registry.normAlphaKey(x.name) === normNameKey);
        if (already) continue;
        const staticRec = findStaticAsset(itemId, rawName, sampleEdge?.baseMeta);
        const gggHist = gggSeriesByBase.get(itemId) || [];
        const cat = staticRec?.category || sampleEdge?.baseCategory || Registry.classifyEconomyItem({ id: itemId, name: rawName, metadataPath: sampleEdge?.baseMeta });
        const key = `${cat}:${itemId}`;
        const rec = {
          id: itemId,
          key,
          detailsId: itemId,
          ninjaType: null,
          name: staticRec?.name || rawName,
          category: cat,
          image: staticRec?.image || '',
          fallbackImage: staticRec?.image || '',
          exaltedValue: gggInfo.exaltedValue,
          divineValue: gggInfo.divineValue,
          chaosValue: effectiveRatios.chaosExalted ? gggInfo.exaltedValue / effectiveRatios.chaosExalted : null,
          volumeExalted: gggInfo.volumeExalted,
          volumePrimaryDivine: effectiveRatios.divineExalted ? gggInfo.volumeExalted / effectiveRatios.divineExalted : 0,
          rateKind: gggInfo.rateKind,
          provider: 'ggg_currency_exchange',
          lowVolume: gggInfo.volumeExalted < PriceEngine.LOW_VOLUME_EXALTED_THRESHOLD,
          stale: isStale,
          change1hPct: null,
          change24hPct: null,
          change7dPct: null,
          sparkline7d: [],
          volatilityPct: null,
          newlyObserved: true,
          observedBuckets: gggHist.length,
          lastObservedIso: latestBucketTs ? new Date(latestBucketTs * 1000).toISOString() : data.lastSyncIso,
          hasGggHourly: true
        };
        mergedById.set(key, rec);
        if (normNameKey) mergedByNormName.set(normNameKey, rec);
      }

      const items = [...mergedById.values()].sort((a, b) => (b.exaltedValue || 0) - (a.exaltedValue || 0));
      const movers = PriceEngine.computeMarketMovers(items, { timeframe: '24h' });

      return {
        ok: true,
        league,
        lastSyncIso: data.lastSyncIso,
        coverageStartIso: data.coverageStartBucket ? new Date(data.coverageStartBucket * 1000).toISOString() : null,
        coverageEndIso: data.coverageEndBucket ? new Date(data.coverageEndBucket * 1000).toISOString() : null,
        hourlyBucketCount: bucketTsList.length,
        ratios: effectiveRatios,
        items,
        movers,
        stale: isStale,
        syncStatus: { ...syncStatus }
      };
    }

    /**
     * Synchronizes both poe.ninja Exchange overview & GGG Currency Exchange hourly buckets safely.
     * Enforces 10-min throttle on repeat ninja full sweeps unless cache empty, and controlled GGG backfill.
     */
    async function syncLeague(league, opts = {}) {
      const lg = String(league || defaultLeague).trim();
      const force = Boolean(opts.force);
      const syncGggHours = Math.min(24, Math.max(0, Number(opts.gggHours ?? 4)));
      const now = Date.now();
      const existingData = store.readLeagueData(lg);
      const lastNinjaTs = lastNinjaFetchByLeague.get(lg) || 0;

      // Respect cache TTL so manual refresh clicks don't spam upstream providers needlessly
      if (!force && existingData.ninjaSnapshot?.items?.length && (now - lastNinjaTs < 10 * 60 * 1000) && syncGggHours === 0) {
        return buildUnifiedLeagueView(lg);
      }
      // Do not allow passive background rate checks to abort an active user sync
      if (!force && syncGggHours === 0 && syncAbortController) {
        return buildUnifiedLeagueView(lg);
      }

      if (syncAbortController) syncAbortController.abort();
      const controller = new AbortController();
      syncAbortController = controller;
      syncStatus = { running: true, progress: 5, message: `Syncing ${lg} markets…`, lastError: '' };
      if (typeof opts.onProgress === 'function') opts.onProgress(syncStatus);

      let offlineFallback = false;
      let completedCleanly = false;
      try {
        const staticIndex = await ensureStaticIndex();

        // 1. Refresh poe.ninja overview if cache expired or empty (max once per 10 mins)
        if (!existingData.ninjaSnapshot?.items?.length || force || (now - lastNinjaTs > 10 * 60 * 1000)) {
          try {
            const ninjaSnap = await Ninja.fetchAllExchangeCategories(lg, {
              signal: controller.signal,
              onProgress: p => {
                syncStatus = {
                  running: true,
                  progress: Math.round(10 + (p.fetchedCount / p.totalPlanned) * 45),
                  message: `Exchange overview (${p.fetchedCount}/${p.totalPlanned})`,
                  lastError: ''
                };
                if (typeof opts.onProgress === 'function') opts.onProgress(syncStatus);
              }
            });
            if (!controller.signal.aborted && ninjaSnap.items.length) {
              store.saveNinjaSnapshot(lg, ninjaSnap);
              lastNinjaFetchByLeague.set(lg, Date.now());
            }
          } catch (err) {
            offlineFallback = true;
            syncStatus.lastError = err.message;
          }
        }

        // 2. Sync Official GGG Currency Exchange closed hourly buckets incrementally
        if (syncGggHours > 0 && !controller.signal.aborted) {
          try {
            const nextCursor = existingData.lastSyncedCursor ? (existingData.lastSyncedCursor + 3600) : null;
            const resGgg = await Ggg.syncHourlyBuckets({
              league: lg,
              fromBucket: nextCursor,
              maxBuckets: syncGggHours,
              staticIndex,
              signal: controller.signal,
              onProgress: p => {
                syncStatus = {
                  running: true,
                  progress: Math.round(55 + (p.fetchedCount / p.totalPlanned) * 40),
                  message: `GGG hourly exchange (${p.fetchedCount}/${p.totalPlanned})`,
                  lastError: ''
                };
                if (typeof opts.onProgress === 'function') opts.onProgress(syncStatus);
              }
            });
            if (!controller.signal.aborted && resGgg.fetchedBuckets.length) {
              const bucketRatiosMap = {};
              for (const b of resGgg.fetchedBuckets) {
                const br = PriceEngine.resolveBaseRatesFromGggEdges(b.edges);
                if (br.divineExalted) bucketRatiosMap[b.bucketTimestamp] = br;
              }
              store.upsertHourlyBuckets(lg, resGgg.fetchedBuckets, bucketRatiosMap);
            }
          } catch (err) {
            offlineFallback = true;
            if (!syncStatus.lastError) syncStatus.lastError = err.message;
          }
        }

        const view = buildUnifiedLeagueView(lg);
        // Evaluate user alerts strictly on new observation marker!
        const marker = `${view.lastSyncIso}|${view.hourlyBucketCount}`;
        const triggered = store.evaluateAlerts(lg, view.items, marker, view.ratios);
        if (triggered.length && typeof onNotify === 'function') {
          onNotify(triggered);
        }

        completedCleanly = !controller.signal.aborted;
        syncStatus = {
          running: false,
          progress: completedCleanly ? 100 : 0,
          message: controller.signal.aborted ? 'Cancelled' : (offlineFallback ? 'Using offline cache' : 'Synced'),
          lastError: syncStatus.lastError
        };
        return { ...view, offlineFallback, triggeredAlerts: triggered };
      } finally {
        if (syncAbortController === controller) syncAbortController = null;
        if (!completedCleanly && syncStatus.running) {
          syncStatus = {
            running: false,
            progress: controller.signal.aborted ? 0 : 100,
            message: controller.signal.aborted ? 'Cancelled' : 'Synced',
            lastError: syncStatus.lastError
          };
        }
        syncStatus.running = false;
        if (typeof opts.onProgress === 'function') opts.onProgress({ ...syncStatus });
      }
    }

    function cancelSync() {
      syncAbortController?.abort();
      syncAbortController = null;
      syncStatus = { running: false, progress: 0, message: 'Cancelled', lastError: '' };
      return true;
    }

    async function getItemDetail(league, itemMeta = {}) {
      const lg = String(league || defaultLeague).trim();
      const view = buildUnifiedLeagueView(lg);
      const item = view.items.find(x => x.id === itemMeta.id && (!itemMeta.category || x.category === itemMeta.category))
        || view.items.find(x => x.id === itemMeta.id || x.name.toLowerCase() === String(itemMeta.name || '').toLowerCase())
        || null;

      // 1. Extract GGG hourly series strictly from persisted league cache
      const data = store.readLeagueData(lg);
      const gggEdges = Object.values(data.hourlySnapshots || {}).filter(e => e.league === lg && e.baseId === (item?.id || itemMeta.id));
      const gggByPair = new Map();
      for (const e of gggEdges) {
        if (!gggByPair.has(e.marketPair)) gggByPair.set(e.marketPair, []);
        gggByPair.get(e.marketPair).push(e);
      }

      const gggHourlySeries = [];
      const bucketSet = [...new Set(gggEdges.map(e => e.bucketTimestamp))].sort((a, b) => a - b);
      for (const bTs of bucketSet) {
        const edgesAtB = gggEdges.filter(e => e.bucketTimestamp === bTs);
        const br = data.bucketRatios?.[bTs] || view.ratios;
        const pMap = PriceEngine.computeGggItemPrices(edgesAtB, br);
        const pInfo = pMap.get(item?.id || itemMeta.id);
        if (pInfo) {
          const primaryEdge = pInfo.pairs[0];
          const minBand = primaryEdge?.minRatio && primaryEdge.quoteId === 'exalted' ? primaryEdge.minRatio : null;
          const maxBand = primaryEdge?.maxRatio && primaryEdge.quoteId === 'exalted' ? primaryEdge.maxRatio : null;
          gggHourlySeries.push({
            tsMs: bTs * 1000,
            timestamp: new Date(bTs * 1000).toISOString(),
            priceExalted: pInfo.exaltedValue,
            priceDivine: br?.divineExalted ? pInfo.exaltedValue / br.divineExalted : null,
            volumeExalted: pInfo.volumeExalted,
            minRatioExalted: minBand,
            maxRatioExalted: maxBand,
            provider: 'ggg_currency_exchange',
            rateKind: pInfo.rateKind
          });
        }
      }

      // 2. Fetch poe.ninja details (cached 15 mins per item) for daily series & trading pairs
      let ninjaDetails = null;
      const cacheKey = `${lg}|${item?.ninjaType || itemMeta.ninjaType}|${item?.detailsId || itemMeta.detailsId}`;
      const cachedDet = cachedItemDetails.get(cacheKey);
      if (cachedDet && Date.now() - cachedDet.ts < 15 * 60 * 1000) {
        ninjaDetails = cachedDet.payload;
      } else if (item?.ninjaType && item?.detailsId) {
        try {
          ninjaDetails = await Ninja.fetchItemDetails(lg, item.ninjaType, item.detailsId);
          cachedItemDetails.set(cacheKey, { ts: Date.now(), payload: ninjaDetails });
        } catch {}
      }

      const ninjaDailySeries = [];
      const tradingPairs = [];
      const divExNow = Number(view.ratios?.divineExalted) || 340;
      for (const p of (ninjaDetails?.pairs || [])) {
        tradingPairs.push({
          pair: `${item?.name || p.quoteId} / ${p.quoteId}`,
          quoteId: p.quoteId,
          rate: p.rate,
          volumePrimaryDivine: p.volumePrimaryDivine,
          provider: 'poe_ninja_exchange_details',
          freshness: ninjaDetails.fetchedAt
        });
      }

      // Build daily chart series strictly from best available pair history (or item sparkline? No: use real pairs[].history only!)
      const prefPair = (ninjaDetails?.pairs || []).find(p => p.quoteId === 'exalted' && p.history.length)
        || (ninjaDetails?.pairs || []).find(p => p.quoteId === 'divine' && p.history.length)
        || (ninjaDetails?.pairs || []).find(p => p.history.length);

      if (prefPair) {
        for (const h of prefPair.history) {
          const isDiv = prefPair.quoteId === 'divine';
          const isCh = prefPair.quoteId === 'chaos';
          const priceEx = isDiv ? h.rate * divExNow : (isCh && view.ratios?.chaosExalted ? h.rate * view.ratios.chaosExalted : h.rate);
          const priceDiv = isDiv ? h.rate : (divExNow ? priceEx / divExNow : null);
          ninjaDailySeries.push({
            tsMs: h.tsMs,
            timestamp: h.timestamp,
            priceExalted: priceEx,
            priceDivine: priceDiv,
            rawPairQuote: prefPair.quoteId,
            rawPairRate: h.rate,
            volumePrimaryDivine: h.volumePrimaryDivine,
            volumeExalted: h.volumePrimaryDivine * divExNow,
            provider: 'poe_ninja_exchange_details'
          });
        }
      }

      // Also attach GGG pairs directly
      for (const [mp, edges] of gggByPair.entries()) {
        const latest = edges.sort((a, b) => b.bucketTimestamp - a.bucketTimestamp)[0];
        if (latest && !latest.zeroVolume) {
          tradingPairs.push({
            pair: mp,
            quoteId: latest.quoteId,
            rate: latest.referencePrice,
            baseVolume: latest.baseVolume,
            quoteVolume: latest.quoteVolume,
            minRatio: latest.minRatio,
            maxRatio: latest.maxRatio,
            provider: 'ggg_currency_exchange',
            freshness: new Date(latest.bucketTimestamp * 1000).toISOString()
          });
        }
      }

      // Compute clean Market Statistics over primary series without claiming full-league ATH unless covered
      const statsSource = ninjaDailySeries.length ? ninjaDailySeries : gggHourlySeries;
      const prices = statsSource.map(p => p.priceExalted).filter(v => Number.isFinite(v) && v > 0);
      const mean = prices.length ? prices.reduce((a, b) => a + b, 0) / prices.length : null;
      const variance = prices.length > 1 ? prices.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / (prices.length - 1) : null;
      const stdDevPct = mean && variance !== null ? (Math.sqrt(variance) / mean) * 100 : null;

      return {
        ok: true,
        league: lg,
        item,
        ratios: view.ratios,
        gggHourlySeries,
        ninjaDailySeries,
        tradingPairs,
        stats: {
          observationCount: statsSource.length,
          observedMaxExalted: prices.length ? Math.max(...prices) : null,
          observedMinExalted: prices.length ? Math.min(...prices) : null,
          avgSeriesExalted: mean,
          volatilityStdPct: stdDevPct !== null ? Number(stdDevPct.toFixed(2)) : null,
          firstObservedIso: statsSource[0]?.timestamp || null,
          lastObservedIso: statsSource[statsSource.length - 1]?.timestamp || item?.lastObservedIso || null,
          volume24hExalted: item?.volumeExalted || 0,
          fullLeagueHistoryCovered: ninjaDailySeries.length >= 14
        }
      };
    }

    /**
     * Generates Loot Filter Studio tier suggestions using high-volume Economy Hub prices.
     * NEVER mutates filters automatically; strictly returns advisory items for user review.
     */
    function computeFilterSuggestions(league, filterOverrides = {}) {
      const view = buildUnifiedLeagueView(league);
      const divEx = Number(view.ratios?.divineExalted) || 340;
      const suggestions = [];
      for (const it of view.items) {
        if (!Number.isFinite(it.exaltedValue) || it.lowVolume) continue;
        if (!['currency', 'omens', 'essences', 'abyss', 'catalysts', 'fragments', 'runes', 'soul_cores'].includes(it.category)) continue;

        let recommendedTier = null;
        if (it.exaltedValue >= divEx * 1.5) recommendedTier = 'S+';
        else if (it.exaltedValue >= Math.max(80, divEx * 0.25)) recommendedTier = 'S';
        else if (it.exaltedValue >= 20) recommendedTier = 'A';
        else if (it.exaltedValue >= 5) recommendedTier = 'B';

        if (!recommendedTier) continue;
        const current = filterOverrides?.[it.name]?.tier || null;
        const rank = { 'S+': 5, S: 4, A: 3, B: 2, C: 1, D: 0 };
        if (current && rank[current] >= rank[recommendedTier]) continue;

        suggestions.push({
          id: it.id,
          name: it.name,
          category: it.category,
          image: it.image,
          currentTier: current || 'Default',
          recommendedTier,
          exaltedValue: it.exaltedValue,
          divineValue: it.divineValue,
          change24hPct: it.change24hPct,
          volumeExalted: it.volumeExalted
        });
      }
      return suggestions.slice(0, 40);
    }

    /**
     * Builds unified exchange rate payload for Crafting Lab, Trade Overlay, and Upgrade Finder!
     */
    async function getExchangeRatesPayload(league) {
      const lg = String(league || defaultLeague).trim();
      const view = await syncLeague(lg, { force: false, gggHours: 0 });
      const divEx = Number(view.ratios?.divineExalted) || 340;
      const chEx = Number(view.ratios?.chaosExalted) || 14;
      const divCh = Number(view.ratios?.divineChaos) || (chEx > 0 ? divEx / chEx : 24);

      const parsedRates = {
        divine: Number(divEx.toFixed(2)),
        exalted: 1,
        chaos: Number(chEx.toFixed(2))
      };
      const icons = {};
      const byName = new Map(view.items.map(it => [it.name.toLowerCase(), it]));

      const registries = craftingData ? [
        ...(craftingData.CURRENCIES || []),
        ...(craftingData.OMENS || []),
        ...(craftingData.ESSENCES || []),
        ...(craftingData.DESECRATION_MATERIALS || []),
        ...(craftingData.SPECIAL_MATERIALS || [])
      ] : [];

      for (const entry of registries) {
        const hit = byName.get(String(entry.name || '').toLowerCase());
        if (hit) {
          if (Number.isFinite(hit.exaltedValue) && hit.exaltedValue > 0) {
            parsedRates[entry.id] = Number(hit.exaltedValue.toFixed(2));
          }
          if (hit.image) {
            icons[entry.id] = hit.image;
            icons[String(entry.name).toLowerCase()] = hit.image;
          }
        }
      }
      for (const it of view.items) {
        if (it.image && !icons[it.name.toLowerCase()]) icons[it.name.toLowerCase()] = it.image;
      }

      return {
        ok: view.items.length > 0,
        league: lg,
        source: view.ratios.primarySource,
        lastUpdated: view.lastSyncIso || new Date().toISOString(),
        ratios: {
          divineExalted: Number(divEx.toFixed(2)),
          chaosExalted: Number(chEx.toFixed(2)),
          divineChaos: Number(divCh.toFixed(2))
        },
        rates: parsedRates,
        icons
      };
    }

    return {
      store,
      getLeagues,
      buildUnifiedLeagueView,
      syncLeague,
      cancelSync,
      getItemDetail,
      computeFilterSuggestions,
      getExchangeRatesPayload,
      getSyncStatus: () => ({ ...syncStatus })
    };
  }

  return { createEconomyService };
});
