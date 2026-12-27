(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./economy-market-registry'));
  } else {
    root.PoeEconomyProviderGgg = factory(root.PoeEconomyRegistry);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Registry) {
  'use strict';

  const GGG_EXCHANGE_BASE = 'https://web.poecdn.com/api/currency-exchange/poe2';
  const GGG_STATIC_URL = 'https://www.pathofexile.com/api/trade2/data/static';

  function floorHourUnix(ms = Date.now()) {
    return Math.floor(ms / 3600000) * 3600;
  }

  /**
   * Computes normalized directed market quotes from one GGG aggregate record.
   * Never trusts API market_pair index order as base/quote; builds both directions cleanly
   * with volume-weighted realized exchange ratio (quoteVolume / baseVolume) and properly inverted min/max ratio bounds.
   */
  function normalizeGggMarketRecord(market, bucketTimestamp, staticIndex = null) {
    if (!market || typeof market !== 'object') return null;
    if (!Array.isArray(market.market_pair) || market.market_pair.length !== 2) return null;
    const [metaA, metaB] = market.market_pair;
    if (!metaA || !metaB || metaA === metaB) return null;

    const league = String(market.league || '').trim();
    if (!league) return null;

    const volA = Number(market.volume_traded?.[metaA]) || 0;
    const volB = Number(market.volume_traded?.[metaB]) || 0;
    const lowA = Number(market.lowest_ratio?.[metaA]) || 0;
    const lowB = Number(market.lowest_ratio?.[metaB]) || 0;
    const highA = Number(market.highest_ratio?.[metaA]) || 0;
    const highB = Number(market.highest_ratio?.[metaB]) || 0;

    const idA = Registry.resolveMetadataIdentity(metaA, staticIndex);
    const idB = Registry.resolveMetadataIdentity(metaB, staticIndex);

    const buildEdge = (baseMeta, quoteMeta, baseIdent, quoteIdent, baseVol, quoteVol) => {
      const weightedRatio = (baseVol > 0 && quoteVol > 0) ? (quoteVol / baseVol) : null;
      const cand1 = (lowA > 0 && lowB > 0)
        ? (baseMeta === metaA ? lowB / lowA : lowA / lowB)
        : null;
      const cand2 = (highA > 0 && highB > 0)
        ? (baseMeta === metaA ? highB / highA : highA / highB)
        : null;
      const finiteBounds = [cand1, cand2].filter(v => Number.isFinite(v) && v > 0);
      return {
        realm: 'poe2',
        league,
        marketId: market.market_id || `${metaA}|${metaB}`,
        marketPair: `${baseIdent.id}|${quoteIdent.id}`,
        baseId: baseIdent.id,
        baseName: baseIdent.name,
        baseCategory: baseIdent.category,
        baseMeta,
        quoteId: quoteIdent.id,
        quoteName: quoteIdent.name,
        quoteMeta,
        bucketTimestamp,
        baseVolume: baseVol,
        quoteVolume: quoteVol,
        referencePrice: weightedRatio,
        minRatio: finiteBounds.length ? Math.min(...finiteBounds) : null,
        maxRatio: finiteBounds.length ? Math.max(...finiteBounds) : null,
        lowestStock: Number(market.lowest_stock?.[baseMeta]) || 0,
        highestStock: Number(market.highest_stock?.[baseMeta]) || 0,
        zeroVolume: baseVol <= 0 || quoteVol <= 0,
        source: 'ggg_currency_exchange'
      };
    };

    return {
      league,
      bucketTimestamp,
      edges: [
        buildEdge(metaA, metaB, idA, idB, volA, volB),
        buildEdge(metaB, metaA, idB, idA, volB, volA)
      ]
    };
  }

  async function fetchStaticRegistry(opts = {}) {
    const fetchFn = opts.fetch || globalThis.fetch;
    const res = await fetchFn(GGG_STATIC_URL, {
      headers: { Accept: 'application/json', 'User-Agent': opts.userAgent || 'PoE2-Companion/0.8.7' },
      signal: opts.signal || AbortSignal.timeout(9000)
    });
    if (!res.ok) throw new Error(`GGG static catalogue HTTP ${res.status}`);
    const json = await res.json();
    return {
      groups: json?.result || [],
      staticIndex: Registry.buildStaticIndex(json?.result || [])
    };
  }

  async function fetchHourlyBucket(bucketTimestamp, opts = {}) {
    const fetchFn = opts.fetch || globalThis.fetch;
    const ts = Math.floor(Number(bucketTimestamp));
    if (!Number.isFinite(ts) || ts <= 0) throw new Error('Invalid GGG exchange bucket timestamp.');
    const url = `${GGG_EXCHANGE_BASE}/${ts}`;
    const res = await fetchFn(url, {
      headers: { Accept: 'application/json', 'User-Agent': opts.userAgent || 'PoE2-Companion/0.8.7' },
      signal: opts.signal || AbortSignal.timeout(9000)
    });
    if (!res.ok) throw new Error(`GGG Exchange HTTP ${res.status}`);
    const json = await res.json().catch(() => null);
    if (!json || !Array.isArray(json.markets)) {
      throw new Error('Malformed GGG Currency Exchange response schema.');
    }
    return {
      bucketTimestamp: ts,
      nextChangeId: Number(json.next_change_id) || (ts + 3600),
      markets: json.markets,
      fetchedAt: new Date().toISOString()
    };
  }

  /**
   * Synchronizes closed hourly buckets safely without spamming or fabricating history.
   * Respects cancellation signal and per-sync bucket limits.
   */
  async function syncHourlyBuckets({
    league,
    fromBucket = null,
    maxBuckets = 6,
    staticIndex = null,
    fetchFn = null,
    signal = null,
    onProgress = null
  } = {}) {
    const nowHour = floorHourUnix(Date.now());
    const lastClosedHour = nowHour - 3600;
    const cap = Math.min(24, Math.max(1, Number(maxBuckets) || 6));
    let cursor = Number.isFinite(fromBucket) && fromBucket > 1700000000
      ? Math.max(lastClosedHour - (cap - 1) * 3600, Math.floor(fromBucket))
      : (lastClosedHour - (cap - 1) * 3600);

    const normalizedByBucket = [];
    let fetchedCount = 0;
    let skippedEmpty = 0;

    while (cursor <= lastClosedHour && fetchedCount < cap) {
      if (signal?.aborted) break;
      const rawBucket = await fetchHourlyBucket(cursor, { fetch: fetchFn, signal });
      fetchedCount++;
      const edges = [];
      for (const m of rawBucket.markets) {
        if (league && m.league !== league) continue;
        const norm = normalizeGggMarketRecord(m, rawBucket.bucketTimestamp, staticIndex);
        if (norm?.edges) edges.push(...norm.edges);
      }
      if (!edges.length) skippedEmpty++;
      normalizedByBucket.push({
        bucketTimestamp: rawBucket.bucketTimestamp,
        nextChangeId: rawBucket.nextChangeId,
        fetchedAt: rawBucket.fetchedAt,
        edgeCount: edges.length,
        edges
      });
      if (typeof onProgress === 'function') {
        onProgress({ fetchedCount, totalPlanned: cap, bucketTimestamp: rawBucket.bucketTimestamp, edges: edges.length });
      }
      cursor = rawBucket.nextChangeId > cursor ? rawBucket.nextChangeId : (cursor + 3600);
    }

    return {
      league,
      lastClosedHour,
      fetchedBuckets: normalizedByBucket,
      skippedEmpty,
      aborted: Boolean(signal?.aborted)
    };
  }

  return {
    GGG_EXCHANGE_BASE,
    GGG_STATIC_URL,
    floorHourUnix,
    normalizeGggMarketRecord,
    fetchStaticRegistry,
    fetchHourlyBucket,
    syncHourlyBuckets
  };
});
