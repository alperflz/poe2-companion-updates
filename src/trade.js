const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const { parseItem, resolveBase, makeStatIndex, resolveMods, buildQuery, plainStat, statValues } = require('./trade-item');

const API = 'https://pathofexile2.com/api/trade';
const TRADE = 'https://www.pathofexile.com/trade2/search/poe2';
const DEFAULT_LEAGUE = 'Conquerors of Wraeclast';

function buildTradeWebUrl(league, { searchId, query } = {}) {
  const segment = encodeURIComponent((league || DEFAULT_LEAGUE).trim());
  if (typeof searchId === 'string' && searchId) return `${TRADE}/${segment}/${encodeURIComponent(searchId)}`;
  if (query && typeof query === 'object') return `${TRADE}/${segment}?q=${encodeURIComponent(JSON.stringify({ query }))}`;
  return `${TRADE}/${segment}`;
}
const DEFAULT_LEAGUES = [DEFAULT_LEAGUE, 'HC Conquerors of Wraeclast', 'Standard', 'Hardcore'];
const CATALOG_TTL = 60 * 60 * 1000;
const LISTING_LIMIT = 100;
const LISTING_BATCH = 10;
const CURRENCY_NAMES = {
  exalted: 'Exalted Orb', divine: 'Divine Orb', chaos: 'Chaos Orb', mirror: 'Mirror of Kalandra',
  transmute: 'Orb of Transmutation', aug: 'Orb of Augmentation', regal: 'Regal Orb',
  alch: 'Orb of Alchemy', chance: 'Orb of Chance', vaal: 'Vaal Orb', annul: 'Orb of Annulment'
};
const MOD_FIELDS = {
  implicitMods: 'implicit', explicitMods: 'explicit', runeMods: 'rune', enchantMods: 'enchant',
  craftedMods: 'crafted', fracturedMods: 'fractured', desecratedMods: 'desecrated', mutatedMods: 'mutated',
  bondedMods: 'bonded', sanctifiedMods: 'sanctified', veiledMods: 'veiled', augmentMods: 'augment'
};

function parseStatIdentity(rawId, explicitOption = null) {
  let clean = String(rawId || '').trim();
  if (clean.startsWith('stat.')) clean = clean.slice(5);
  const m = /^([a-z]+\.stat_\d+)(?:\|([^\s.]+))?$/.exec(clean);
  if (!m) return null;
  const baseId = m[1];
  const option = m[2] ?? (explicitOption != null && String(explicitOption).trim() !== '' ? String(explicitOption).trim() : null);
  return {
    baseId,
    option,
    fullId: option !== null ? `${baseId}|${option}` : baseId
  };
}

function extractExtendedHashIndexMap(item) {
  const byBucket = new Map();
  const hashes = item?.extended?.hashes;
  if (!hashes || typeof hashes !== 'object') return byBucket;
  for (const [bucket, pairs] of Object.entries(hashes)) {
    if (!Array.isArray(pairs)) continue;
    const idxMap = new Map();
    for (const pair of pairs) {
      if (!Array.isArray(pair) || typeof pair[0] !== 'string' || !Array.isArray(pair[1])) continue;
      const parsed = parseStatIdentity(pair[0]);
      if (!parsed) continue;
      for (const idx of pair[1]) {
        if (Number.isInteger(idx) && !idxMap.has(idx)) idxMap.set(idx, parsed.fullId);
      }
    }
    if (idxMap.size) byBucket.set(bucket.toLowerCase(), idxMap);
  }
  return byBucket;
}

function listingMods(item) {
  const extHashes = extractExtendedHashIndexMap(item);
  return Object.entries(MOD_FIELDS).flatMap(([field, kind]) => {
    const values = Array.isArray(item?.[field]) ? item[field] : [];
    const extBucket = extHashes.get(kind) || extHashes.get(field.replace(/Mods$/, '').toLowerCase());
    return values.flatMap((value, idx) => {
      const description = typeof value === 'string' ? value : value?.description;
      const text = typeof description === 'string' ? plainStat(description) : '';
      if (!text) return [];
      const modMeta = Array.isArray(value?.mods) ? value.mods[0] : null;
      const rawOpt = value?.option ?? modMeta?.option ?? null;
      const parsedHash = parseStatIdentity(value?.hash, rawOpt);
      const extId = extBucket?.get(idx);
      const id = (parsedHash?.option !== null && parsedHash?.fullId)
        ? parsedHash.fullId
        : (extId && parseStatIdentity(extId)?.baseId === parsedHash?.baseId ? extId : (parsedHash?.fullId || extId));
      const rawTier = typeof modMeta?.tier === 'string' ? modMeta.tier.trim().toUpperCase() : '';
      const affixName = typeof modMeta?.name === 'string' ? modMeta.name.trim() : '';
      const modLevel = Number.isFinite(Number(modMeta?.level)) ? Number(modMeta.level) : undefined;
      const magnitudes = Array.isArray(modMeta?.magnitudes) && modMeta.magnitudes.length ? modMeta.magnitudes : undefined;
      return [{
        text,
        kind: typeof value?.domain === 'string' ? value.domain : kind,
        ...(id ? { id } : {}),
        ...(rawOpt != null && String(rawOpt).trim() !== '' ? { option: String(rawOpt).trim() } : {}),
        ...(rawTier ? { tier: rawTier } : {}),
        ...(affixName ? { affixName } : {}),
        ...(modLevel ? { modLevel } : {}),
        ...(magnitudes ? { magnitudes } : {})
      }];
    });
  });
}

function compareListingStats(mods, filters, itemStats) {
  return filters.map(({ id, altIds, option, text, value, negated }) => {
    const target = itemStats.get(id);
    const isNegated = Boolean(negated ?? target?.negated);
    const reqList = (Array.isArray(altIds) && altIds.length ? altIds : [id])
      .map(raw => parseStatIdentity(raw, option ?? target?.option) || { fullId: raw, baseId: raw, option: null });
    const reqFullSet = new Set(reqList.map(r => r.fullId));
    const displayRange = isNegated && value
      ? {
          ...(Number.isFinite(value.max) ? { min: -value.max } : {}),
          ...(Number.isFinite(value.min) ? { max: -value.min } : {})
        }
      : value;

    const candidates = mods.filter(mod => {
      const mp = parseStatIdentity(mod.id, mod.option);
      if (mp) return reqFullSet.has(mp.fullId);
      return mod.id ? reqFullSet.has(mod.id) : false;
    });
    const range = Number.isFinite(value?.min) || Number.isFinite(value?.max);
    const rolls = candidates.map(mod => statValues(target.template, mod.text));
    const known = rolls.filter(numbers => numbers?.length === 1).map(([number]) => number);
    const combinedRoll = known.length > 1 ? Number(known.reduce((acc, n) => acc + n, 0).toPrecision(12)) : known[0];
    const matching = range
      ? known.find(roll => !(roll < value.min || roll > value.max))
        ?? (known.length > 1 && !(combinedRoll < value.min || combinedRoll > value.max) ? combinedRoll : undefined)
      : undefined;
    const toDisplayRoll = r => (r === undefined ? undefined : (isNegated ? -r : r));
    if (range ? matching !== undefined : candidates.length) {
      return { id, text, range: displayRange, state: 'matched', roll: toDisplayRoll(matching ?? combinedRoll), ...(isNegated ? { negated: true } : {}) };
    }
    if (!candidates.length) {
      // Distinguish bare-base option ambiguity (unverified) from verified wrong option or missing stat
      const reqWithOption = reqList.filter(r => r.option !== null);
      const optionAmbiguous = reqWithOption.length > 0 && mods.some(mod => {
        const mp = parseStatIdentity(mod.id, mod.option);
        return mp && mp.option === null && reqWithOption.some(r => r.baseId === mp.baseId);
      });
      const targetKind = target?.kind || id?.split('.')[0];
      const unhashed = mods.some(mod => !mod.id && (!targetKind || mod.kind === targetKind) && statValues(target.template, mod.text));
      return { id, text, range: displayRange, state: (optionAmbiguous || unhashed) ? 'unverified' : 'missing', ...(isNegated ? { negated: true } : {}) };
    }
    return {
      id,
      text,
      range: displayRange,
      state: known.length === candidates.length ? 'outside' : 'unverified',
      roll: toDisplayRoll(combinedRoll),
      ...(isNegated ? { negated: true } : {})
    };
  });
}

function createTradeClient(fetch, userAgent) {
  const catalogues = new Map();
  const localCatalogues = new Map();
  const retryUntil = new Map();

  async function request(path, { body, signal } = {}) {
    const route = path.split('/')[0];
    const wait = Math.ceil(((retryUntil.get(route) || 0) - Date.now()) / 1000);
    if (wait > 0) throw new Error(`Trade rate limit reached. Try again in ${wait}s.`);
    const headers = { Accept: 'application/json', 'Accept-Language': 'en', 'User-Agent': userAgent };
    if (body) headers['Content-Type'] = 'application/json';
    const timeout = AbortSignal.timeout(route === 'data' ? 5000 : 15000);
    let response;
    try {
      response = await fetch(`${API}/${path}`, {
        method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers,
        signal: signal ? AbortSignal.any([timeout, signal]) : timeout
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw Object.assign(new Error('Unable to connect to Trade. Check your connection and try again.'), { transient: true });
    }
    if (response.status === 429) {
      const retryAfter = response.headers.get('Retry-After');
      const seconds = Number(retryAfter) || (Date.parse(retryAfter) - Date.now()) / 1000 || 30;
      const delay = Math.max(1, Math.ceil(seconds));
      retryUntil.set(route, Date.now() + delay * 1000);
      throw new Error(`Trade rate limit reached. Try again in ${delay}s.`);
    }
    if ([401, 403].includes(response.status)) throw new Error('Trade refused the request. You can open the same filters on the official site.');
    const data = await response.json().catch(() => null);
    if (!response.ok) throw Object.assign(
      new Error(`Trade HTTP ${response.status}${data?.error?.message ? ` · ${data.error.message}` : ''}`),
      { transient: [502, 503, 504].includes(response.status) && !response.headers.get('Retry-After') }
    );
    if (!data || data.error) throw new Error(data?.error?.message || 'Trade returned an invalid response.');
    return data;
  }

  async function tradeRequest(route, options) {
    try { return await request(route, options); }
    catch (error) {
      if (!error.transient || options.signal?.aborted) throw error;
      return request(route, options);
    }
  }

  function catalogue(name, transform) {
    const cached = catalogues.get(name);
    if (cached && cached.until > Date.now()) return cached;
    const entry = { until: Date.now() + CATALOG_TTL, data: cached?.data };
    entry.pending = request(`data/${name}`).then(data => {
      if (!Array.isArray(data.result) || !data.result.length) throw new Error('The Trade catalogue is empty.');
      entry.data = transform(data.result);
      return entry.data;
    }).catch(() => {
      entry.until = Date.now() + 5 * 60 * 1000;
      return entry.data;
    });
    catalogues.set(name, entry);
    return entry;
  }

  function loadBundled(name, transform) {
    if (!localCatalogues.has(name)) {
      const pending = readFile(path.join(__dirname, '..', 'assets', `trade-${name}.json.gz`))
        .then(bytes => transform(JSON.parse(gunzipSync(bytes))))
        .catch(() => undefined);
      localCatalogues.set(name, pending);
    }
    return localCatalogues.get(name);
  }

  function listLeagues() {
    return catalogue('leagues', rows => rows.filter(row => row.id && (!row.realm || row.realm === 'poe2'))
      .map(row => ({ id: row.id, text: row.text || row.id })));
  }

  async function leagues() {
    const entry = listLeagues();
    return entry.data || await entry.pending || DEFAULT_LEAGUES.map(id => ({ id, text: id }));
  }

  function statIndex(rows) {
    const index = makeStatIndex(rows);
    if (!index.size) throw new Error('The Trade stat catalogue is empty.');
    return index;
  }

  function warm() {
    catalogue('items', rows => rows);
    catalogue('stats', statIndex);
    listLeagues();
    loadBundled('items', rows => rows);
    loadBundled('stats', statIndex);
  }

  async function prepare(raw, savedLeague) {
    const item = parseItem(raw);
    const liveItems = catalogue('items', rows => rows);
    const liveStats = catalogue('stats', statIndex);
    const [items, stats] = await Promise.all([
      liveItems.data || loadBundled('items', rows => rows),
      liveStats.data || loadBundled('stats', statIndex)
    ]);
    const itemData = liveItems.data || items;
    const statsData = liveStats.data || stats;
    if (item.rarity === 'magic' && !itemData) throw new Error('The Trade item catalogue is required to identify a Magic item base.');
    const base = itemData ? resolveBase(item, itemData) : { type: item.type };
    const options = [...(listLeagues().data || DEFAULT_LEAGUES.map(id => ({ id, text: id })))];
    const requested = (savedLeague || DEFAULT_LEAGUE).trim();
    const league = options.find(row => [row.id, row.text].some(value => value.toLowerCase() === requested.toLowerCase()))?.id || requested;
    if (!options.some(row => row.id === league)) options.unshift({ id: league, text: league });
    return {
      ...item, ...base, modSections: undefined, league, leagues: options,
      stats: resolveMods(item, statsData || new Map()),
      warning: !statsData && item.modSections.length ? 'Could not load the stat catalogue. Reload the item text to retry.' : '',
      bundledStats: !liveStats.data && Boolean(statsData) && item.modSections.length > 0
    };
  }

  async function search(item, league, options, signal) {
    if (!league || typeof league !== 'string' || league.length > 100) throw new Error('Choose a valid league.');
    const body = buildQuery(item, options);
    const byId = new Map(item.stats.map(stat => [stat.id, stat]));
    const eqFilters = body.query.filters.equipment_filters?.filters || {};
    const dpsFilterKey = ['dps', 'pdps', 'edps'].find(k => Number.isFinite(eqFilters[k]?.min) || Number.isFinite(eqFilters[k]?.max));
    const dpsFilter = dpsFilterKey
      ? {
          kind: dpsFilterKey,
          ...(Number.isFinite(eqFilters[dpsFilterKey].min) ? { min: eqFilters[dpsFilterKey].min } : {}),
          ...(Number.isFinite(eqFilters[dpsFilterKey].max) ? { max: eqFilters[dpsFilterKey].max } : {})
        }
      : null;

    // Collect selected stat filters whether packed in single and/count or expanded OR count groups
    const singleGroup = body.query.stats.length === 1 ? body.query.stats[0] : null;
    const appliedFilters = [];
    let requiredMinimum = 0;
    if (singleGroup && (!singleGroup.filters?.every(f => byId.get(singleGroup.filters[0]?.id)?.altIds?.includes(f.id)) || options.minimum < (options.stats?.length || 0))) {
      for (const f of (singleGroup.filters || [])) {
        const st = byId.get(f.id);
        appliedFilters.push({ text: st?.text, components: st?.components, ...(st?.negated ? { negated: true } : {}), ...(st?.altIds ? { altIds: st.altIds } : {}), ...f });
      }
      requiredMinimum = singleGroup.value?.min ?? singleGroup.filters.length ?? 0;
    } else {
      for (const g of body.query.stats) {
        if (g.type === 'and') {
          for (const f of (g.filters || [])) {
            const st = byId.get(f.id);
            appliedFilters.push({ text: st?.text, components: st?.components, ...(st?.negated ? { negated: true } : {}), ...f });
          }
        } else if (g.type === 'count' && g.filters?.length) {
          const primary = g.filters.find(f => byId.has(f.id)) || g.filters[0];
          const st = byId.get(primary.id);
          appliedFilters.push({ text: st?.text, components: st?.components, ...(st?.negated ? { negated: true } : {}), altIds: g.filters.map(f => f.id), ...primary });
        }
      }
      requiredMinimum = appliedFilters.length;
    }

    const applied = {
      league, type: item.type, name: item.rarity === 'unique' ? item.name : '',
      rarity: body.query.filters.type_filters?.filters.rarity.option,
      corruption: body.query.filters.misc_filters?.filters.corrupted?.option,
      level: body.query.filters.misc_filters?.filters.ilvl?.min,
      sockets: eqFilters.rune_sockets?.min,
      dpsFilter,
      currency: CURRENCY_NAMES[body.query.filters.trade_filters?.filters.price.option],
      priceOrder: body.sort.price,
      market: body.query.status.option,
      minimum: requiredMinimum,
      stats: appliedFilters
    };
    function buildPaginatedSearchResult(data, tradeUrl, applied, byId) {
      const ids = [...new Set(data.result.filter(id => typeof id === 'string' && id))].slice(0, LISTING_LIMIT);
      const constrained = data.inexact === true || Number(data.total) > ids.length;
      let offset = 0;
      async function nextPage(pageSignal) {
        const batch = ids.slice(offset, offset + LISTING_BATCH);
        const results = batch.length ? await tradeRequest(`fetch/${batch.map(encodeURIComponent).join(',')}?query=${encodeURIComponent(data.id)}&realm=poe2`, { signal: pageSignal }) : { result: [] };
        if (!Array.isArray(results.result)) throw new Error('Trade returned incomplete listing details.');
        const rows = results.result.filter(Boolean);
        const identified = rows.some(row => typeof row.id === 'string');
        const byListingId = new Map(rows.map(row => [row.id, row]));
        const ordered = identified ? batch.map(id => byListingId.get(id)).filter(Boolean) : rows;
        const listings = ordered.map(row => {
          const { listing, item: result } = row;
          const price = listing?.price;
          if (!Number.isFinite(price?.amount) || price.amount <= 0 || !price.currency) return null;
          const mods = listingMods(result);
          return {
            id: typeof row.id === 'string' ? row.id : '',
            amount: price.amount,
            currencyId: price.currency,
            currency: CURRENCY_NAMES[price.currency] || price.currency,
            type: result?.baseType || result?.typeLine || applied?.type || '',
            name: result?.name,
            rarity: result?.rarity || '',
            frameType: result?.frameType,
            icon: typeof result?.icon === 'string'
              ? (result.icon.startsWith('//') ? `https:${result.icon}`
                : /^https?:\/\//i.test(result.icon) ? result.icon.replace(/^http:\/\//i, 'https://') : '')
              : '',
            account: listing.account?.name,
            whisper: listing.whisper,
            indexed: listing.indexed,
            level: result?.ilvl,
            corrupted: result?.corrupted,
            duplicated: Boolean(result?.duplicated),
            fractured: Boolean(result?.fractured),
            split: Boolean(result?.split),
            properties: Array.isArray(result?.properties) ? result.properties : undefined,
            requirements: Array.isArray(result?.requirements) ? result.requirements : undefined,
            sockets: Array.isArray(result?.sockets) ? result.sockets : undefined,
            socketedItems: Array.isArray(result?.socketedItems) ? result.socketedItems : undefined,
            extended: result?.extended && typeof result.extended === 'object' ? result.extended : undefined,
            mods,
            ...(applied?.stats?.length && byId ? { statMatches: compareListingStats(mods, applied.stats, byId) } : {})
          };
        }).filter(Boolean);
        if (pageSignal?.aborted) throw pageSignal.reason;
        offset += batch.length;
        return { ok: true, listings, hasMore: offset < ids.length };
      }
      return { ok: true, tradeUrl, applied, available: ids.length, constrained, nextPage };
    }

    const segment = encodeURIComponent(league);
    let tradeUrl = buildTradeWebUrl(league, { query: body.query });
    let data;
    try {
      data = await tradeRequest(`search/poe2/${segment}`, { body, signal });
      if (typeof data.id === 'string' && data.id) tradeUrl = buildTradeWebUrl(league, { searchId: data.id });
      if (!Array.isArray(data.result)) throw new Error('Trade did not return listings for this session. Open the search on the official site.');
      if (data.result.length && (typeof data.id !== 'string' || !data.id)) throw new Error('Trade returned listings without a search ID.');
    } catch (error) {
      if (signal?.aborted) throw error;
      return { ok: false, message: 'Search · ' + error.message, tradeUrl, applied };
    }
    const searchResult = buildPaginatedSearchResult(data, tradeUrl, applied, byId);
    try {
      return { ...searchResult, ...await searchResult.nextPage(signal) };
    } catch (error) {
      if (signal?.aborted) throw error;
      return { ...searchResult, listings: [], hasMore: searchResult.available > 0, message: 'Listing details · ' + error.message };
    }
  }

  /**
   * Execute an explicit validated Trade API query for Equipment Upgrade Finder.
   * Reuses the same rate-limiter, 429 Retry-After handler, and paginated listing fetcher.
   */
  async function searchUpgradeQuery(body, league, signal) {
    if (!league || typeof league !== 'string' || league.length > 100) throw new Error('Select a valid league.');
    if (!body || typeof body !== 'object' || !body.query || typeof body.query !== 'object') {
      throw new Error('Invalid search query.');
    }
    const segment = encodeURIComponent(league);
    let tradeUrl = buildTradeWebUrl(league, { query: body.query });
    let data;
    try {
      data = await tradeRequest(`search/poe2/${segment}`, { body, signal });
      if (typeof data.id === 'string' && data.id) tradeUrl = buildTradeWebUrl(league, { searchId: data.id });
      if (!Array.isArray(data.result)) throw new Error('Trade did not return results for this session.');
      if (data.result.length && (typeof data.id !== 'string' || !data.id)) throw new Error('Trade returned an invalid session ID.');
    } catch (error) {
      if (signal?.aborted) throw error;
      return { ok: false, message: error.message, tradeUrl };
    }
    const ids = [...new Set(data.result.filter(id => typeof id === 'string' && id))].slice(0, LISTING_LIMIT);
    const constrained = data.inexact === true || Number(data.total) > ids.length;
    let offset = 0;
    async function nextPage(pageSignal) {
      const batch = ids.slice(offset, offset + LISTING_BATCH);
      const results = batch.length ? await tradeRequest(`fetch/${batch.map(encodeURIComponent).join(',')}?query=${encodeURIComponent(data.id)}&realm=poe2`, { signal: pageSignal }) : { result: [] };
      if (!Array.isArray(results.result)) throw new Error('Trade returned incomplete listing details.');
      const rows = results.result.filter(Boolean);
      const byListingId = new Map(rows.map(row => [row.id, row]));
      const ordered = rows.some(row => typeof row.id === 'string') ? batch.map(id => byListingId.get(id)).filter(Boolean) : rows;
      const listings = ordered.map(row => {
        const { listing, item: result } = row;
        const price = listing?.price;
        if (!Number.isFinite(price?.amount) || price.amount <= 0 || !price.currency) return null;
        return {
          id: typeof row.id === 'string' ? row.id : '',
          amount: price.amount,
          currencyId: price.currency,
          currency: CURRENCY_NAMES[price.currency] || price.currency,
          type: result?.baseType || result?.typeLine || '',
          name: result?.name || '',
          rarity: result?.rarity || '',
          frameType: result?.frameType,
          icon: typeof result?.icon === 'string' && /^https:\/\//i.test(result.icon) ? result.icon : '',
          account: listing.account?.name || '',
          whisper: listing.whisper || '',
          indexed: listing.indexed || '',
          level: result?.ilvl,
          corrupted: Boolean(result?.corrupted),
          duplicated: Boolean(result?.duplicated),
          fractured: Boolean(result?.fractured),
          split: Boolean(result?.split),
          properties: Array.isArray(result?.properties) ? result.properties : undefined,
          requirements: Array.isArray(result?.requirements) ? result.requirements : undefined,
          sockets: Array.isArray(result?.sockets) ? result.sockets : undefined,
          socketedItems: Array.isArray(result?.socketedItems) ? result.socketedItems : undefined,
          extended: result?.extended && typeof result.extended === 'object' ? result.extended : undefined,
          mods: listingMods(result)
        };
      }).filter(Boolean);
      if (pageSignal?.aborted) throw pageSignal.reason;
      offset += batch.length;
      return { ok: true, listings, hasMore: offset < ids.length };
    }
    const base = { ok: true, tradeUrl, available: ids.length, constrained, total: Number(data.total || ids.length), nextPage };
    try {
      return { ...base, ...await nextPage(signal) };
    } catch (error) {
      if (signal?.aborted) throw error;
      return { ...base, listings: [], hasMore: ids.length > 0, message: error.message };
    }
  }

  function buildOverlayUrl(item, league, options) {
    const body = buildQuery(item, options);
    return buildTradeWebUrl(league, { query: body.query });
  }

  return { leagues, prepare, search, searchUpgradeQuery, buildOverlayUrl, warm };
}

module.exports = { createTradeClient, buildTradeWebUrl, DEFAULT_LEAGUE, TRADE };
