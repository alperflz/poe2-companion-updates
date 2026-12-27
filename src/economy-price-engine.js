(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PoeEconomyPriceEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const LOW_VOLUME_EXALTED_THRESHOLD = 150;
  const STALE_AGE_MS = 6 * 3600 * 1000;

  /**
   * Computes volume-weighted direct & derived Exalted/Divine/Chaos prices without mixing providers silently.
   */
  function resolveBaseRatesFromGggEdges(edges = []) {
    let bestDivEx = null;
    let bestDivCh = null;
    let bestChEx = null;

    for (const e of (edges || [])) {
      if (!e || e.zeroVolume || !Number.isFinite(e.referencePrice)) continue;
      if (e.baseId === 'divine' && e.quoteId === 'exalted') {
        if (!bestDivEx || e.quoteVolume > bestDivEx.quoteVolume) bestDivEx = e;
      } else if (e.baseId === 'divine' && e.quoteId === 'chaos') {
        if (!bestDivCh || e.quoteVolume > bestDivCh.quoteVolume) bestDivCh = e;
      } else if (e.baseId === 'chaos' && e.quoteId === 'exalted') {
        if (!bestChEx || e.quoteVolume > bestChEx.quoteVolume) bestChEx = e;
      }
    }

    const divineExalted = bestDivEx?.referencePrice || (bestDivCh && bestChEx ? bestDivCh.referencePrice * bestChEx.referencePrice : null);
    const chaosExalted = bestChEx?.referencePrice || (divineExalted && bestDivCh ? divineExalted / bestDivCh.referencePrice : null);
    const divineChaos = bestDivCh?.referencePrice || (divineExalted && chaosExalted ? divineExalted / chaosExalted : null);

    return {
      divineExalted: divineExalted && divineExalted > 0 ? divineExalted : null,
      chaosExalted: chaosExalted && chaosExalted > 0 ? chaosExalted : null,
      divineChaos: divineChaos && divineChaos > 0 ? divineChaos : null,
      source: bestDivEx ? 'direct_ggg' : (divineExalted ? 'derived_ggg' : 'unavailable')
    };
  }

  /**
   * Solves item price in Exalted with provenance (direct vs derived cross rate) using exact volume weighting.
   */
  function computeGggItemPrices(edges = [], ratios = {}) {
    const byBase = new Map();
    for (const e of (edges || [])) {
      if (!e || e.zeroVolume || !Number.isFinite(e.referencePrice)) continue;
      if (!byBase.has(e.baseId)) byBase.set(e.baseId, []);
      byBase.get(e.baseId).push(e);
    }

    const divEx = Number(ratios.divineExalted) || null;
    const chEx = Number(ratios.chaosExalted) || null;
    const out = new Map();

    for (const [baseId, list] of byBase.entries()) {
      if (baseId === 'exalted') {
        const vol = list.reduce((a, b) => a + (b.baseVolume || 0), 0);
        out.set('exalted', { exaltedValue: 1, divineValue: divEx ? 1 / divEx : null, volumeExalted: vol, rateKind: 'direct_market', pairs: list });
        continue;
      }
      if (baseId === 'divine' && divEx) {
        const vol = list.reduce((a, b) => a + (b.baseVolume || 0) * divEx, 0);
        out.set('divine', { exaltedValue: divEx, divineValue: 1, volumeExalted: vol, rateKind: 'direct_market', pairs: list });
        continue;
      }

      // Prefer direct Exalted market first, else Divine cross, else Chaos cross — weighted by Exalted-equivalent liquidity
      const directEx = list.find(e => e.quoteId === 'exalted');
      const directDiv = divEx ? list.find(e => e.quoteId === 'divine') : null;
      const directCh = chEx ? list.find(e => e.quoteId === 'chaos') : null;

      let chosenEx = null;
      let rateKind = 'unavailable';
      if (directEx && (!directDiv || directEx.quoteVolume >= (directDiv.quoteVolume * divEx * 0.5))) {
        chosenEx = directEx.referencePrice;
        rateKind = 'direct_market';
      } else if (directDiv) {
        chosenEx = directDiv.referencePrice * divEx;
        rateKind = 'derived_cross';
      } else if (directEx) {
        chosenEx = directEx.referencePrice;
        rateKind = 'direct_market';
      } else if (directCh) {
        chosenEx = directCh.referencePrice * chEx;
        rateKind = 'derived_cross';
      }

      const totalVolEx = list.reduce((sum, e) => {
        if (e.quoteId === 'exalted') return sum + e.quoteVolume;
        if (e.quoteId === 'divine' && divEx) return sum + e.quoteVolume * divEx;
        if (e.quoteId === 'chaos' && chEx) return sum + e.quoteVolume * chEx;
        return sum;
      }, 0);

      if (chosenEx && Number.isFinite(chosenEx)) {
        out.set(baseId, {
          exaltedValue: chosenEx,
          divineValue: divEx ? chosenEx / divEx : null,
          volumeExalted: totalVolEx,
          rateKind,
          pairs: list
        });
      }
    }
    return out;
  }

  /**
   * Computes exact net delta & percentage delta over a timeframe.
   * Crucially: never substitutes 0 or -100% for missing/zero-volume buckets,
   * and converts historical points using each observation's own historical quote rate when available.
   */
  function computePriceChange({ currentPrice = null, series = [], windowMs = 24 * 3600 * 1000, nowMs = Date.now(), toleranceMs = 6 * 3600 * 1000, quoteCurrency = 'exalted' } = {}) {
    if (!Number.isFinite(currentPrice) || currentPrice <= 0) {
      return { available: false, netDelta: null, pctDelta: null, reason: 'unavailable_current' };
    }
    const valid = (series || [])
      .filter(p => Number.isFinite(p?.tsMs) && Number.isFinite(p?.price) && p.price > 0 && !p.zeroVolume)
      .sort((a, b) => a.tsMs - b.tsMs);

    if (!valid.length) {
      return { available: false, netDelta: null, pctDelta: null, reason: 'missing_history' };
    }

    const targetTs = nowMs - windowMs;
    // Find closest valid point within targetTs ± toleranceMs
    let best = null;
    let bestDist = Infinity;
    for (const pt of valid) {
      const dist = Math.abs(pt.tsMs - targetTs);
      if (dist <= toleranceMs && dist < bestDist) {
        best = pt;
        bestDist = dist;
      }
    }

    if (!best) {
      return { available: false, netDelta: null, pctDelta: null, reason: 'missing_reference_bucket' };
    }

    // If series supplies historical conversion rate for target quoteCurrency, apply THAT point's rate (Section 11)
    let refPrice = best.price;
    if (quoteCurrency === 'divine' && Number.isFinite(best.priceInDivine) && best.priceInDivine > 0) {
      refPrice = best.priceInDivine;
    } else if (quoteCurrency === 'chaos' && Number.isFinite(best.priceInChaos) && best.priceInChaos > 0) {
      refPrice = best.priceInChaos;
    }

    const netDelta = currentPrice - refPrice;
    const pctDelta = refPrice > 0 ? ((currentPrice - refPrice) / refPrice) * 100 : null;
    return {
      available: Number.isFinite(pctDelta),
      referencePrice: refPrice,
      referenceTimestamp: best.tsMs,
      toleranceUsedSec: Math.round(bestDist / 1000),
      netDelta,
      pctDelta
    };
  }

  /**
   * Daily aggregation using true volume-weighted ratio sum(quoteVol) / sum(baseVol) instead of naive average.
   */
  function aggregateDailyVolumeWeighted(hourlyEdges = []) {
    const byDayPair = new Map();
    for (const e of (hourlyEdges || [])) {
      if (!e || !Number.isFinite(e.bucketTimestamp)) continue;
      const dayIso = new Date(e.bucketTimestamp * 1000).toISOString().slice(0, 10);
      const key = `${dayIso}|${e.league}|${e.marketPair}`;
      if (!byDayPair.has(key)) {
        byDayPair.set(key, {
          day: dayIso,
          league: e.league,
          marketPair: e.marketPair,
          baseId: e.baseId,
          quoteId: e.quoteId,
          totalBaseVolume: 0,
          totalQuoteVolume: 0,
          hoursWithTrades: 0,
          minRatio: null,
          maxRatio: null
        });
      }
      const agg = byDayPair.get(key);
      if (!e.zeroVolume && e.baseVolume > 0 && e.quoteVolume > 0) {
        agg.totalBaseVolume += e.baseVolume;
        agg.totalQuoteVolume += e.quoteVolume;
        agg.hoursWithTrades++;
        if (Number.isFinite(e.minRatio)) agg.minRatio = agg.minRatio === null ? e.minRatio : Math.min(agg.minRatio, e.minRatio);
        if (Number.isFinite(e.maxRatio)) agg.maxRatio = agg.maxRatio === null ? e.maxRatio : Math.max(agg.maxRatio, e.maxRatio);
      }
    }

    return [...byDayPair.values()].map(a => ({
      ...a,
      referencePrice: a.totalBaseVolume > 0 && a.totalQuoteVolume > 0 ? (a.totalQuoteVolume / a.totalBaseVolume) : null,
      coveragePct: Number(((a.hoursWithTrades / 24) * 100).toFixed(1)),
      incompleteCoverage: a.hoursWithTrades < 20
    }));
  }

  /**
   * Full-precision bidirectional currency converter; preserves tiny decimals without rounding to 0.
   */
  function convertCurrency(fromItem, toItem, amount) {
    const qty = Number(amount);
    if (!fromItem || !toItem || !Number.isFinite(qty) || qty < 0) {
      return { ok: false, reason: 'Invalid amount or currency selection.' };
    }
    const fromEx = Number(fromItem.exaltedValue);
    const toEx = Number(toItem.exaltedValue);
    if (!Number.isFinite(fromEx) || fromEx <= 0 || !Number.isFinite(toEx) || toEx <= 0) {
      return { ok: false, reason: 'Missing verified exchange price for selected item(s).' };
    }
    const unitRate = fromEx / toEx;
    const inverseRate = toEx / fromEx;
    const total = qty * unitRate;
    const direct = (fromItem.id === 'exalted' || toItem.id === 'exalted')
      ? (fromItem.rateKind === 'direct_market' || toItem.rateKind === 'direct_market')
      : false;
    return {
      ok: true,
      from: fromItem,
      to: toItem,
      amount: qty,
      unitRate,
      inverseRate,
      total,
      pathKind: fromItem.id === toItem.id ? 'identity' : (direct ? 'direct' : 'derived_via_exalted'),
      stale: Boolean(fromItem.stale || toItem.stale)
    };
  }

  function formatPreciseNumber(val) {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
    const n = Number(val);
    if (n === 0) return '0';
    const abs = Math.abs(n);
    if (abs >= 1000) return Math.round(n).toLocaleString('en-US');
    if (abs >= 10) return Number(n.toFixed(2)).toString();
    if (abs >= 0.1) return Number(n.toFixed(3)).toString();
    if (abs >= 0.001) return Number(n.toFixed(4)).toString();
    return Number(n.toPrecision(3)).toString();
  }

  function formatAdaptivePrice(exaltedValue, ratios = {}, mode = 'adaptive') {
    if (!Number.isFinite(exaltedValue) || exaltedValue <= 0) {
      return { text: '—', unit: 'unknown', numeric: null };
    }
    const divEx = Number(ratios?.divineExalted) || null;
    const chEx = Number(ratios?.chaosExalted) || null;

    if (mode === 'divine' && divEx) {
      const v = exaltedValue / divEx;
      return { text: `${formatPreciseNumber(v)} Div`, value: v, unit: 'divine', normalizedExalted: exaltedValue };
    }
    if (mode === 'chaos' && chEx) {
      const v = exaltedValue / chEx;
      return { text: `${formatPreciseNumber(v)} Chaos`, value: v, unit: 'chaos', normalizedExalted: exaltedValue };
    }
    if (mode === 'exalted') {
      return { text: `${formatPreciseNumber(exaltedValue)} Ex`, value: exaltedValue, unit: 'exalted', normalizedExalted: exaltedValue };
    }

    // Adaptive display while sorting STRICTLY by normalizedExalted
    if (divEx && exaltedValue >= divEx * 0.9) {
      const v = exaltedValue / divEx;
      return { text: `${formatPreciseNumber(v)} Div`, value: v, unit: 'divine', normalizedExalted: exaltedValue };
    }
    if (chEx && exaltedValue >= chEx * 1.4 && Math.abs(exaltedValue - chEx) < divEx * 0.9) {
      const v = exaltedValue / chEx;
      return { text: `${formatPreciseNumber(v)} Chaos`, value: v, unit: 'chaos', normalizedExalted: exaltedValue };
    }
    return { text: `${formatPreciseNumber(exaltedValue)} Ex`, value: exaltedValue, unit: 'exalted', normalizedExalted: exaltedValue };
  }

  /**
   * Computes market movers fairly: isolates tiny-volume spikes so thin 1-item markets don't spoof Top Gainers.
   */
  function computeMarketMovers(items = [], { timeframe = '24h', minVolumeExalted = LOW_VOLUME_EXALTED_THRESHOLD, category = 'all' } = {}) {
    const field = timeframe === '1h' ? 'change1hPct' : (timeframe === '7d' ? 'change7dPct' : 'change24hPct');
    const pool = items.filter(it => (category === 'all' || it.category === category) && Number.isFinite(it.exaltedValue) && it.exaltedValue > 0);
    const liquid = pool.filter(it => (it.volumeExalted || 0) >= minVolumeExalted && !it.newlyObserved);

    const topGainers = [...liquid].filter(it => Number.isFinite(it[field]) && it[field] > 0).sort((a, b) => b[field] - a[field]).slice(0, 12);
    const topLosers = [...liquid].filter(it => Number.isFinite(it[field]) && it[field] < 0).sort((a, b) => a[field] - b[field]).slice(0, 12);
    const mostTraded = [...pool].sort((a, b) => (b.volumeExalted || 0) - (a.volumeExalted || 0)).slice(0, 15);
    const highestValue = [...pool].sort((a, b) => (b.exaltedValue || 0) - (a.exaltedValue || 0)).slice(0, 15);
    const volatileItems = [...liquid].filter(it => Number.isFinite(it.volatilityPct)).sort((a, b) => b.volatilityPct - a.volatilityPct).slice(0, 12);
    const lowVolumeSpikes = [...pool].filter(it => (it.volumeExalted || 0) < minVolumeExalted && Number.isFinite(it[field]) && Math.abs(it[field]) >= 40).slice(0, 10);
    const newlyObserved = [...pool].filter(it => it.newlyObserved).slice(0, 12);

    return {
      timeframe,
      minVolumeExalted,
      topGainers,
      topLosers,
      mostTraded,
      highestValue,
      volatileItems,
      lowVolumeSpikes,
      newlyObserved
    };
  }

  return {
    LOW_VOLUME_EXALTED_THRESHOLD,
    STALE_AGE_MS,
    resolveBaseRatesFromGggEdges,
    computeGggItemPrices,
    computePriceChange,
    aggregateDailyVolumeWeighted,
    convertCurrency,
    formatPreciseNumber,
    formatAdaptivePrice,
    computeMarketMovers
  };
});
