(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PoeAtlasCastlesService = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CASTLES_BASE_URL = 'https://web.poecdn.com/api/endgame-castles/';
  const DEFAULT_COOLDOWN_MS = 12000;
  const REQUEST_TIMEOUT_MS = 9000;

  function buildCastlesUrl(league) {
    const clean = String(league || 'Conquerors of Wraeclast').trim() || 'Conquerors of Wraeclast';
    return CASTLES_BASE_URL + encodeURIComponent(clean);
  }

  function normalizeCastleNode(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const index = Number(raw.index);
    const blockX = Number(raw.block_x);
    const blockY = Number(raw.block_y);
    if (!Number.isFinite(index) || !Number.isFinite(blockX) || !Number.isFinite(blockY)) return null;
    return {
      index,
      block_x: blockX,
      block_y: blockY,
      captured: typeof raw.captured === 'string' ? raw.captured : null,
      faction: String(raw.faction || 'Unknown'),
      account: String(raw.account || ''),
      relative_strength: Number.isFinite(Number(raw.relative_strength)) ? Number(raw.relative_strength) : 0,
      commanders: Number.isFinite(Number(raw.commanders)) ? Number(raw.commanders) : 0,
      adjacent_castle_indices: Array.isArray(raw.adjacent_castle_indices)
        ? raw.adjacent_castle_indices.map(Number).filter(Number.isFinite)
        : [],
      flags: raw.flags && typeof raw.flags === 'object' ? raw.flags : {}
    };
  }

  /**
   * Computes graph topology, faction distribution, choke/frontline nodes & snapshot signature from raw API data.
   */
  function analyzeCastlesData(rawPayload, league, fetchedAt = Date.now()) {
    const arr = Array.isArray(rawPayload?.data) ? rawPayload.data : (Array.isArray(rawPayload) ? rawPayload : null);
    if (!arr) {
      return { ok: false, errorCode: 'malformed_payload', message: 'Unexpected Castles API structure: missing data array.' };
    }

    const castles = arr.map(normalizeCastleNode).filter(Boolean);
    if (!castles.length) {
      return {
        ok: true,
        league,
        fetchedAt,
        totalCastles: 0,
        castles: [],
        edges: [],
        factions: {},
        totalCommanders: 0,
        totalStrength: 0,
        chokeIndices: [],
        frontlineIndices: [],
        signature: `${league}:0`
      };
    }

    const byIndex = new Map(castles.map(c => [c.index, c]));
    const factions = {};
    let totalCommanders = 0;
    let totalStrength = 0;
    const edgeSet = new Set();
    const edges = [];
    const frontlineIndices = [];

    for (const c of castles) {
      if (!factions[c.faction]) {
        factions[c.faction] = { count: 0, commanders: 0, strength: 0 };
      }
      factions[c.faction].count += 1;
      factions[c.faction].commanders += c.commanders;
      factions[c.faction].strength += c.relative_strength;
      totalCommanders += c.commanders;
      totalStrength += c.relative_strength;

      let bordersEnemy = false;
      for (const nIdx of c.adjacent_castle_indices) {
        if (!byIndex.has(nIdx) || nIdx === c.index) continue;
        const a = Math.min(c.index, nIdx);
        const b = Math.max(c.index, nIdx);
        const key = `${a}:${b}`;
        if (!edgeSet.has(key)) {
          edgeSet.add(key);
          edges.push([a, b]);
        }
        const neighbor = byIndex.get(nIdx);
        if (neighbor && neighbor.faction !== c.faction) {
          bordersEnemy = true;
        }
      }
      if (bordersEnemy) frontlineIndices.push(c.index);
    }

    for (const fKey of Object.keys(factions)) {
      factions[fKey].strength = Math.round(factions[fKey].strength * 100) / 100;
    }

    // Detect articulation points (structural bridges / choke points) via Tarjan DFS on castle graph
    const chokeIndices = findArticulationPoints(castles, byIndex);

    // Deterministic signature for snapshot deduplication
    const sigParts = castles
      .slice()
      .sort((a, b) => a.index - b.index)
      .map(c => `${c.index}:${c.faction}:${c.commanders}:${c.relative_strength}`);
    const signature = `${league}|${sigParts.join(';')}`;

    return {
      ok: true,
      league,
      fetchedAt,
      totalCastles: castles.length,
      castles,
      edges,
      factions,
      totalCommanders,
      totalStrength: Math.round(totalStrength * 100) / 100,
      chokeIndices,
      frontlineIndices,
      signature
    };
  }

  function findArticulationPoints(castles, byIndex) {
    const disc = new Map();
    const low = new Map();
    const parent = new Map();
    const ap = new Set();
    let time = 0;

    function dfs(u) {
      disc.set(u, ++time);
      low.set(u, time);
      let children = 0;
      const node = byIndex.get(u);
      for (const v of (node?.adjacent_castle_indices || [])) {
        if (!byIndex.has(v)) continue;
        if (!disc.has(v)) {
          children++;
          parent.set(v, u);
          dfs(v);
          low.set(u, Math.min(low.get(u), low.get(v)));
          if (parent.get(u) == null && children > 1) ap.add(u);
          if (parent.get(u) != null && low.get(v) >= disc.get(u)) ap.add(u);
        } else if (v !== parent.get(u)) {
          low.set(u, Math.min(low.get(u), disc.get(v)));
        }
      }
    }

    for (const c of castles) {
      if (!disc.has(c.index)) {
        parent.set(c.index, null);
        dfs(c.index);
      }
    }
    return Array.from(ap).sort((a, b) => a - b);
  }

  /**
   * Compares two locally saved snapshots strictly without inventing fake history.
   */
  function compareCastleSnapshots(prevSnap, nextSnap) {
    if (!prevSnap || !nextSnap) return null;
    const prevMap = new Map((prevSnap.castlesCompact || []).map(c => [c.index, c]));
    const nextMap = new Map((nextSnap.castlesCompact || []).map(c => [c.index, c]));
    const ownerChanges = [];
    let strengthDelta = 0;
    let commanderDelta = 0;

    for (const [idx, nc] of nextMap.entries()) {
      const pc = prevMap.get(idx);
      if (!pc) continue;
      if (pc.faction !== nc.faction) {
        ownerChanges.push({ index: idx, from: pc.faction, to: nc.faction });
      }
      strengthDelta += (nc.relative_strength || 0) - (pc.relative_strength || 0);
      commanderDelta += (nc.commanders || 0) - (pc.commanders || 0);
    }

    return {
      fromAt: prevSnap.capturedAt,
      toAt: nextSnap.capturedAt,
      ownerChanges,
      strengthDelta,
      commanderDelta
    };
  }

  /**
   * Creates a rate-limited, offline-tolerant GGG Castles API client.
   */
  function createCastlesClient(fetchFn, options = {}) {
    const cooldownMs = Number(options.cooldownMs) || DEFAULT_COOLDOWN_MS;
    const timeoutMs = Number(options.timeoutMs) || REQUEST_TIMEOUT_MS;
    const lastFetchedByLeague = new Map();
    const lastResultByLeague = new Map();
    const retryAfterByLeague = new Map();

    async function fetchLeagueCastles(league = 'Conquerors of Wraeclast', opts = {}) {
      const cleanLeague = String(league || 'Conquerors of Wraeclast').trim() || 'Conquerors of Wraeclast';
      const now = Date.now();

      const retryUntil = retryAfterByLeague.get(cleanLeague) || 0;
      if (now < retryUntil && !opts.ignoreRateLimit) {
        const waitSec = Math.ceil((retryUntil - now) / 1000);
        const cached = lastResultByLeague.get(cleanLeague);
        return {
          ok: false,
          rateLimited: true,
          retryAfterSec: waitSec,
          cached: cached || null,
          message: `GGG Castles API rate-limited. Retry in ${waitSec}s.`
        };
      }

      const lastTime = lastFetchedByLeague.get(cleanLeague) || 0;
      if (!opts.force && now - lastTime < cooldownMs && lastResultByLeague.has(cleanLeague)) {
        return { ...lastResultByLeague.get(cleanLeague), fromCache: true };
      }

      if (typeof fetchFn !== 'function') {
        return {
          ok: false,
          errorCode: 'no_fetch',
          cached: lastResultByLeague.get(cleanLeague) || null,
          message: 'Network fetch implementation unavailable.'
        };
      }

      const url = buildCastlesUrl(cleanLeague);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const res = await fetchFn(url, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal
        });
        clearTimeout(timer);

        if (res.status === 429) {
          const retryHeader = Number(res.headers?.get?.('retry-after')) || 30;
          retryAfterByLeague.set(cleanLeague, Date.now() + retryHeader * 1000);
          return {
            ok: false,
            rateLimited: true,
            retryAfterSec: retryHeader,
            cached: lastResultByLeague.get(cleanLeague) || null,
            message: `HTTP 429 rate-limit from GGG API. Retry after ${retryHeader}s.`
          };
        }

        if (!res.ok) {
          return {
            ok: false,
            errorCode: 'http_error',
            status: res.status,
            cached: lastResultByLeague.get(cleanLeague) || null,
            message: `GGG Castles API returned HTTP ${res.status}.`
          };
        }

        let json;
        try {
          json = await res.json();
        } catch {
          return {
            ok: false,
            errorCode: 'invalid_json',
            cached: lastResultByLeague.get(cleanLeague) || null,
            message: 'Malformed JSON received from GGG Castles API.'
          };
        }

        const analyzed = analyzeCastlesData(json, cleanLeague, Date.now());
        if (!analyzed.ok) {
          return {
            ...analyzed,
            cached: lastResultByLeague.get(cleanLeague) || null
          };
        }

        lastFetchedByLeague.set(cleanLeague, Date.now());
        lastResultByLeague.set(cleanLeague, analyzed);
        return analyzed;
      } catch (err) {
        clearTimeout(timer);
        const isTimeout = err?.name === 'AbortError' || /abort/i.test(String(err?.message || ''));
        return {
          ok: false,
          errorCode: isTimeout ? 'timeout' : 'network_error',
          cached: lastResultByLeague.get(cleanLeague) || null,
          message: isTimeout ? `Request timed out after ${timeoutMs}ms.` : (err?.message || 'Network request failed.')
        };
      }
    }

    return {
      fetchLeagueCastles,
      getCached: league => lastResultByLeague.get(String(league || '').trim()) || null
    };
  }

  return {
    CASTLES_BASE_URL,
    buildCastlesUrl,
    normalizeCastleNode,
    analyzeCastlesData,
    findArticulationPoints,
    compareCastleSnapshots,
    createCastlesClient
  };
});
