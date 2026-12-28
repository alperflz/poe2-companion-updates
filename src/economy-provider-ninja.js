(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./economy-market-registry'));
  } else {
    root.PoeEconomyProviderNinja = factory(root.PoeEconomyRegistry);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Registry) {
  'use strict';

  const NINJA_BASE = 'https://poe.ninja/poe2/api';
  const NINJA_EXCHANGE_CATEGORIES = [
    'Currency',
    'Fragments',
    'Forgemarks',
    'Verisium',
    'Ritual',
    'Essences',
    'Abyss',
    'Delirium',
    'Runes',
    'SoulCores',
    'LineageSupportGems',
    'UncutGems',
    'Expedition',
    'Breach',
    'Idols'
  ];

  async function fetchLeagues(opts = {}) {
    const fetchFn = opts.fetch || globalThis.fetch;
    const res = await fetchFn(`${NINJA_BASE}/data/index-state`, {
      headers: { Accept: 'application/json', 'User-Agent': opts.userAgent || 'PoE2-Companion/0.8.7' },
      signal: opts.signal || AbortSignal.timeout(8000)
    });
    if (!res.ok) throw new Error(`poe.ninja index-state HTTP ${res.status}`);
    const json = await res.json();
    const list = Array.isArray(json?.economyLeagues) ? json.economyLeagues : [];
    return list.map(l => ({
      name: String(l.name || '').trim(),
      displayName: String(l.displayName || l.name || '').trim(),
      url: String(l.url || ''),
      hardcore: Boolean(l.hardcore),
      indexed: Boolean(l.indexed)
    })).filter(l => l.name);
  }

  async function fetchExchangeCategory(league, type, opts = {}) {
    const fetchFn = opts.fetch || globalThis.fetch;
    const url = `${NINJA_BASE}/economy/exchange/current/overview?league=${encodeURIComponent(league)}&type=${encodeURIComponent(type)}`;
    const res = await fetchFn(url, {
      headers: { Accept: 'application/json', 'User-Agent': opts.userAgent || 'PoE2-Companion/0.8.7' },
      signal: opts.signal || AbortSignal.timeout(9000)
    });
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    if (!json || !Array.isArray(json.items)) return null;
    return { type, data: json };
  }

  async function fetchAllExchangeCategories(league, opts = {}) {
    const categories = opts.categories || NINJA_EXCHANGE_CATEGORIES;
    const results = [];
    for (let i = 0; i < categories.length; i += 4) {
      if (opts.signal?.aborted) break;
      const chunk = categories.slice(i, i + 4);
      const fetched = await Promise.all(chunk.map(cat => fetchExchangeCategory(league, cat, opts).catch(() => null)));
      for (const item of fetched) {
        if (item) results.push(item);
      }
      if (typeof opts.onProgress === 'function') {
        opts.onProgress({ fetchedCount: Math.min(i + chunk.length, categories.length), totalPlanned: categories.length, category: chunk.join(', ') });
      }
    }

    let divineToExalted = 0;
    let divineToChaos = 0;
    const itemsMap = new Map();
    const fetchedAt = new Date().toISOString();

    for (const { type, data } of results) {
      if (Number(data.core?.rates?.exalted) > 0) divineToExalted = Number(data.core.rates.exalted);
      if (Number(data.core?.rates?.chaos) > 0) divineToChaos = Number(data.core.rates.chaos);
      const exPerDiv = Number(data.core?.rates?.exalted) || divineToExalted;
      const lineById = new Map((data.lines || []).map(l => [l.id, l]));

      for (const it of (data.items || [])) {
        if (!it?.id || !it?.name) continue;
        const ln = lineById.get(it.id);
        const primaryDiv = Number(ln?.primaryValue);
        const hasPrice = Number.isFinite(primaryDiv) && primaryDiv > 0;
        const exaltedValue = hasPrice && exPerDiv > 0 ? primaryDiv * exPerDiv : null;
        const category = Registry.classifyEconomyItem({
          id: it.id,
          name: it.name,
          rawCategory: it.category || type
        });
        const uniqueKey = `${category}:${it.id}`;
        const existing = itemsMap.get(uniqueKey);
        if (existing) continue;

        itemsMap.set(uniqueKey, {
          id: it.id,
          detailsId: it.detailsId || it.id,
          ninjaType: type,
          name: it.name,
          rawCategory: it.category || type,
          category,
          image: it.image || '',
          divineValue: hasPrice ? primaryDiv : null,
          exaltedValue,
          volumePrimaryDivine: Number(ln?.volumePrimaryValue) || 0,
          volumeExalted: (Number(ln?.volumePrimaryValue) || 0) * (exPerDiv || 0),
          maxVolumeCurrency: ln?.maxVolumeCurrency || null,
          maxVolumeRate: Number(ln?.maxVolumeRate) || null,
          sparkline7d: Array.isArray(ln?.sparkline?.data) ? ln.sparkline.data.map(Number) : [],
          change7dPct: Number.isFinite(Number(ln?.sparkline?.totalChange)) ? Number(ln.sparkline.totalChange) : null,
          source: 'poe_ninja_exchange',
          fetchedAt
        });
      }
    }

    const chaosToExalted = divineToExalted > 0 && divineToChaos > 0 ? divineToExalted / divineToChaos : 0;
    return {
      league,
      fetchedAt,
      ratios: {
        divineExalted: divineToExalted > 0 ? divineToExalted : null,
        divineChaos: divineToChaos > 0 ? divineToChaos : null,
        chaosExalted: chaosToExalted > 0 ? chaosToExalted : null
      },
      items: [...itemsMap.values()]
    };
  }

  async function fetchItemDetails(league, ninjaType, detailsId, opts = {}) {
    const fetchFn = opts.fetch || globalThis.fetch;
    if (!ninjaType || !detailsId) throw new Error('Missing item details parameters.');
    const url = `${NINJA_BASE}/economy/exchange/current/details?league=${encodeURIComponent(league)}&type=${encodeURIComponent(ninjaType)}&id=${encodeURIComponent(detailsId)}`;
    const res = await fetchFn(url, {
      headers: { Accept: 'application/json', 'User-Agent': opts.userAgent || 'PoE2-Companion/0.8.7' },
      signal: opts.signal || AbortSignal.timeout(9000)
    });
    if (!res.ok) throw new Error(`poe.ninja details HTTP ${res.status}`);
    const json = await res.json();
    const pairs = Array.isArray(json?.pairs) ? json.pairs.map(p => ({
      quoteId: p.id,
      rate: Number(p.rate),
      volumePrimaryDivine: Number(p.volumePrimaryValue) || 0,
      history: Array.isArray(p.history)
        ? p.history
            .map(h => ({
              timestamp: h.timestamp,
              tsMs: Date.parse(h.timestamp),
              rate: Number(h.rate),
              volumePrimaryDivine: Number(h.volumePrimaryValue) || 0
            }))
            .filter(h => Number.isFinite(h.tsMs) && Number.isFinite(h.rate))
            .sort((a, b) => a.tsMs - b.tsMs)
        : []
    })) : [];

    return {
      item: json?.item || null,
      core: json?.core || null,
      pairs,
      fetchedAt: new Date().toISOString(),
      source: 'poe_ninja_exchange_details'
    };
  }

  return {
    NINJA_BASE,
    NINJA_EXCHANGE_CATEGORIES,
    fetchLeagues,
    fetchExchangeCategory,
    fetchAllExchangeCategories,
    fetchItemDetails
  };
});
